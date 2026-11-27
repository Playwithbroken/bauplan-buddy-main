// Called only inside the disposable real-JWT field-document rehearsal.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
export async function rehearseBankStatementImport({ db, request, user, other, today, payPath, reportPath, actorId }: {
  db: any; request: (path: string, method?: string, body?: unknown, token?: string) => Promise<any>;
  user: string; other: string; today: string; payPath: string; reportPath: string; actorId: string;
}) {
  const prefix = '/invoices/bank-statement-imports';
  const header = 'Buchungs-ID;Datum;Name;Verwendungszweck;Betrag;Währung';
  const csv = '\uFEFF' + header + `\r\nLAB-BANK-1;${today};Laborkunde;RE-ZAHLUNG-LAB;30,00;EUR\r\nLAB-BANK-2;${today};Laborlieferant;Material;-12,50;EUR\r\n`;
  const input = { accountIban: 'DE89 3704 0044 0532 0130 00', fileName: 'bank-labor.csv', sourceCsv: csv };
  const payload = (source = input, key = randomUUID()) => ({ ...source, confirmation: 'IMPORT_BANK_STATEMENT_FOR_REVIEW', expectedSourceSha256: createHash('sha256').update(source.sourceCsv).digest('hex'), idempotencyKey: key });
  const paymentBefore = (await request(payPath)).body.data; const reportBefore = (await request(reportPath)).body.data;
  assert.equal((await request(prefix, 'GET', undefined, user)).status, 403);
  assert.equal((await request(prefix + '/preview', 'POST', input, user)).status, 403);
  assert.equal((await request(prefix, 'POST', payload(), user)).status, 403);
  assert.equal((await request(prefix + '?organizationId=company-b')).status, 400);
  assert.equal((await request(prefix + '?page=01')).status, 400);
  const preview = await request(prefix + '/preview', 'POST', input); assert.equal(preview.status, 200); assert.equal(preview.cacheControl, 'private, no-store');
  assert.equal(preview.body.data.organizationId, 'company-a'); assert.equal(preview.body.data.newCount, 2); assert.equal(preview.body.data.creditsAmount, '30.00'); assert.equal(preview.body.data.debitsAmount, '-12.50');
  assert.equal(await db.bankStatementImport.count(), 0); assert.equal(await db.bankStatementEntry.count(), 0);
  assert.equal((await request(prefix, 'POST', input)).status, 400);
  assert.equal((await request(prefix, 'POST', { ...payload(), organizationId: 'company-b' })).status, 400);
  assert.equal((await request(prefix, 'POST', { ...payload(), expectedSourceSha256: 'a'.repeat(64) })).status, 400);
  assert.equal((await request(prefix + '/preview', 'POST', { ...input, sourceCsv: csv.replace('30,00', '30,001') })).status, 400);
  assert.equal((await request(prefix + '/preview', 'POST', { ...input, sourceCsv: csv.replace('EUR', 'USD') })).status, 400);
  const firstPayload = payload(); const first = await request(prefix, 'POST', firstPayload); assert.equal(first.status, 201); const id = first.body.data.id;
  assert.equal(first.body.data.importedBy, actorId); assert.equal(first.body.data.newCount, 2); assert(!('sourceCsv' in first.body.data));
  assert.equal((await request(prefix, 'POST', firstPayload)).status, 200);
  assert.equal((await request(prefix, 'POST', { ...firstPayload, fileName: 'other-name.csv' })).status, 409);
  assert.equal((await request(prefix, 'POST', payload({ ...input, fileName: 'another-name.csv' }))).body.data.id, id);
  assert.equal(await db.bankStatementImport.count({ where: { organizationId: 'company-a' } }), 1);
  const original = await db.bankStatementImport.findUnique({ where: { id } }); assert.equal(original.sourceCsv, csv); assert.equal(original.sourceSha256, firstPayload.expectedSourceSha256);
  const detail = await request(prefix + '/' + id); assert.equal(detail.status, 200); assert.equal(detail.body.data.entries.length, 2); assert.equal(detail.cacheControl, 'private, no-store');
  const entrySourcePath = `/invoices/bank-statement-entries/${detail.body.data.entries[0].entryId}/source`;
  const entrySource = await request(entrySourcePath);
  assert.equal(entrySource.status, 200);
  assert.equal(entrySource.cacheControl, 'private, no-store');
  assert.equal(entrySource.body.data.purpose, 'RE-ZAHLUNG-LAB');
  assert.equal(entrySource.body.data.accountSuffix, '3000');
  assert.equal(entrySource.body.data.sourceSha256, firstPayload.expectedSourceSha256);
  assert(!('accountIban' in entrySource.body.data) && !('entries' in entrySource.body.data) && !('sourceCsv' in entrySource.body.data));
  assert.equal((await request(entrySourcePath, 'GET', undefined, user)).status, 403);
  assert.equal((await request(entrySourcePath, 'GET', undefined, other)).status, 404);
  const reconciliationPath = `${prefix}/${id}/reconciliation`;
  const reconciliation = await request(reconciliationPath);
  assert.equal(reconciliation.status, 200);
  assert.equal(reconciliation.cacheControl, 'private, no-store');
  assert.deepEqual(reconciliation.body.data.rows, detail.body.data.entries.map((row: any) => ({
    entryId: row.entryId, confirmedAmount: '0.00', remainingAmount: row.amount.replace(/^-/, ''),
  })));
  assert.equal((await request(reconciliationPath, 'GET', undefined, user)).status, 403);
  assert.equal((await request(reconciliationPath, 'GET', undefined, other)).status, 404);
  assert.equal((await request(prefix + '/' + id, 'GET', undefined, other)).status, 404);
  assert.equal((await request(prefix + '/' + id, 'GET', undefined, user)).status, 403);
  assert.equal((await request(prefix + '/' + id + '?organizationId=company-b')).status, 400);
  assert.equal((await request(prefix, 'GET', undefined, other)).body.data.total, 0);
  assert.equal((await request(prefix, 'POST', payload(), other)).status, 201);
  assert.equal((await request(prefix, 'GET', undefined, other)).body.data.total, 1);
  const overlap = { ...input, fileName: 'bank-overlap.csv', sourceCsv: csv + `LAB-BANK-3;${today};Labor;Transport;-3,00;EUR\r\n` };
  const overlapPreview = (await request(prefix + '/preview', 'POST', overlap)).body.data; assert.equal(overlapPreview.newCount, 1); assert.equal(overlapPreview.duplicateCount, 2);
  const overlapSaved = await request(prefix, 'POST', payload(overlap)); assert.equal(overlapSaved.status, 201); assert.equal(overlapSaved.body.data.newCount, 1); assert.equal(overlapSaved.body.data.entries[0].entryId, first.body.data.entries[0].entryId);
  const conflict = { ...input, fileName: 'bank-conflict.csv', sourceCsv: overlap.sourceCsv.replace('30,00', '31,00') + `LAB-BANK-4;${today};Labor;No partial import;1,00;EUR` };
  assert.equal((await request(prefix, 'POST', payload(conflict))).status, 409); assert.equal(await db.bankStatementEntry.count({ where: { organizationId: 'company-a', bookingId: 'LAB-BANK-4' } }), 0);
  assert.equal(await db.bankStatementImport.count({ where: { organizationId: 'company-a' } }), 2);
  // Same amounts/names/purpose are not duplicates when the bank booking IDs differ.
  const twins = { ...input, fileName: 'bank-identical-values.csv', sourceCsv: header + `\nLAB-TWIN-1;${today};Labor;Same values;0,10;EUR\nLAB-TWIN-2;${today};Labor;Same values;0,10;EUR` };
  const twinsSaved = await request(prefix, 'POST', payload(twins)); assert.equal(twinsSaved.status, 201); assert.equal(twinsSaved.body.data.newCount, 2); assert.equal(twinsSaved.body.data.creditsAmount, '0.20');
  const concurrent = payload({ ...input, fileName: 'bank-concurrent.csv', sourceCsv: header + `\nLAB-CONCURRENT;${today};Labor;Concurrency;0,20;EUR` });
  const sameKey = await Promise.all([request(prefix, 'POST', concurrent), request(prefix, 'POST', concurrent)]); assert.deepEqual(sameKey.map(row => row.status).sort(), [200, 201]); assert.equal(sameKey[0].body.data.id, sameKey[1].body.data.id);
  const shared = header + `\nLAB-SHARED;${today};Labor;Overlapping files;0,30;EUR`;
  const simultaneous = await Promise.all([request(prefix, 'POST', payload({ ...input, fileName: 'shared-a.csv', sourceCsv: shared })), request(prefix, 'POST', payload({ ...input, fileName: 'shared-b.csv', sourceCsv: shared.replace(/\n/g, '\r\n') }))]);
  assert.deepEqual(simultaneous.map(row => row.status), [201, 201]); assert.deepEqual(simultaneous.map(row => row.body.data.newCount).sort(), [0, 1]);
  assert.equal((await request(prefix + '?page=1')).body.data.imports.length, 0);
  await assert.rejects(() => db.bankStatementImport.update({ where: { id }, data: { fileName: 'changed.csv' } }));
  await assert.rejects(() => db.bankStatementImport.delete({ where: { id } }));
  await assert.rejects(() => db.bankStatementEntry.update({ where: { id: first.body.data.entries[0].entryId }, data: { amount: '31.00' } }));
  await assert.rejects(() => db.bankStatementImportRow.deleteMany({ where: { importId: id } }));
  // A source without its complete parsed rows cannot commit, even via raw database writers.
  await assert.rejects(() => db.bankStatementImport.create({ data: { organizationId: 'company-a', accountIban: original.accountIban, fileName: 'incomplete.csv', sourceCsv: 'test-only', sourceSha256: 'b'.repeat(64), requestHash: 'c'.repeat(64), idempotencyKey: randomUUID(), rowCount: 1, newCount: 1, duplicateCount: 0, importedBy: actorId } }));
  // Deliberately corrupt only the disposable source; integrity failure must not look successful.
  await db.$executeRawUnsafe('ALTER TABLE "BankStatementImport" DISABLE TRIGGER "BankStatementImport_immutable"');
  try {
    await db.bankStatementImport.update({ where: { id }, data: { sourceCsv: csv.replace('30,00', '31,00') } });
    assert.equal((await request(prefix + '/' + id)).status, 503);
    assert.equal((await request(entrySourcePath)).status, 503);
    assert.equal((await request(reconciliationPath)).status, 503);
  } finally {
    await db.bankStatementImport.update({ where: { id }, data: { sourceCsv: csv } });
    await db.$executeRawUnsafe('ALTER TABLE "BankStatementImport" ENABLE TRIGGER "BankStatementImport_immutable"');
  }
  // Exercise the actual 5,000-row pilot capacity in the second synthetic firm.
  for (let batch = 0; batch < 10; batch++) {
    const current = await db.bankStatementEntry.count({ where: { organizationId: 'company-b' } }); const count = Math.min(500, 5000 - current);
    const source = { ...input, fileName: `capacity-${batch}.csv`, sourceCsv: header + Array.from({ length: count }, (_, index) => `\nLAB-CAP-${batch}-${index};${today};Labor;Capacity fixture;0,01;EUR`).join('') };
    assert.equal((await request(prefix, 'POST', payload(source), other)).status, 201);
  }
  assert.equal(await db.bankStatementEntry.count({ where: { organizationId: 'company-b' } }), 5000);
  const overflow = { ...input, fileName: 'capacity-overflow.csv', sourceCsv: header + `\nLAB-CAP-OVERFLOW;${today};Labor;Do not truncate;0,01;EUR` };
  const overflowResult = await request(prefix, 'POST', payload(overflow), other); assert.equal(overflowResult.status, 409); assert.equal(overflowResult.body.error, 'bank_storage_limit');
  assert.equal(await db.bankStatementEntry.count({ where: { organizationId: 'company-b' } }), 5000);
  assert.deepEqual((await request(payPath)).body.data, paymentBefore);
  const reportAfter = (await request(reportPath)).body.data;
  assert.deepEqual(reportAfter.bankPayments, reportBefore.bankPayments);
  assert.deepEqual(reportAfter.yearTotals, reportBefore.yearTotals); assert.deepEqual(reportAfter.currentOpenItems, reportBefore.currentOpenItems); assert.deepEqual(reportAfter.dueSchedule, reportBefore.dueSchedule);
  await db.$executeRawUnsafe('ALTER TABLE "BankStatementEntry" RENAME TO "UnavailableBankStatementEntry"');
  try { assert.equal((await request(prefix + '/' + id)).status, 503); assert.equal((await request(prefix + '/preview', 'POST', input)).status, 503); assert.equal((await request(prefix, 'POST', payload())).status, 503); }
  finally { await db.$executeRawUnsafe('ALTER TABLE "UnavailableBankStatementEntry" RENAME TO "BankStatementEntry"'); }
  console.log('PASS: central bank CSV preview/import, exact cents, original SHA-256/corruption refusal, stable-ID overlap/conflict protection, simultaneous replay, immutable complete evidence, actual 5,000-row capacity, real JWT roles/tenant isolation and missing source; invoice/report balances unchanged.');
  const { rehearseBankPaymentMatching } = await import('./rehearse-bank-payment-matching');
  await rehearseBankPaymentMatching({ db, request, user, other, today, payPath, reportPath, actorId, entryId: first.body.data.entries[0].entryId, negativeEntryId: first.body.data.entries[1].entryId });
  const { rehearseBankStatementCamt } = await import('./rehearse-bank-statement-camt');
  await rehearseBankStatementCamt({ db, request, today, user, other });
}
