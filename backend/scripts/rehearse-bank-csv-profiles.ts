// Runs last, only inside the fresh loopback real-JWT rehearsal database.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
export async function rehearseBankCsvProfiles({ db, request, user, other, today, payPath, reportPath, actorId }: {
  db: any; request: (path: string, method?: string, body?: unknown, token?: string) => Promise<any>;
  user: string; other: string; today: string; payPath: string; reportPath: string; actorId: string;
}) {
  const prefix = '/invoices/bank-csv-profiles'; const imports = '/invoices/bank-statement-imports';
  const definition = { schemaVersion: 1, separator: ';', columns: { bookingId: 'Transaktionsreferenz', bookingDate: 'Buchungstag', name: 'Auftraggeber', purpose: 'Buchungstext', amount: 'Umsatz', currency: 'Devisen' }, ignoredHeaders: ['Valuta'] };
  const create = { name: 'Bankexport Labor', definition, confirmation: 'SAVE_BANK_CSV_PROFILE', idempotencyKey: randomUUID() };
  const beforePayments = await db.invoicePayment.count(); const sample = (await request(payPath)).body.data; const report = (await request(reportPath)).body.data;
  assert.equal((await request(prefix, 'GET', undefined, user)).status, 403); assert.equal((await request(prefix, 'POST', create, user)).status, 403);
  assert.equal((await request(prefix + '?organizationId=company-b')).status, 400);
  for (const patch of [{ organizationId: 'company-b' }, { createdBy: 'fake' }, { confirmation: null }, { definition: { ...definition, defaultCurrency: 'EUR' } }, { definition: { ...definition, ignoredHeaders: ['Umsatz'] } }]) assert.equal((await request(prefix, 'POST', { ...create, ...patch })).status, 400);
  const simultaneous = await Promise.all([request(prefix, 'POST', create), request(prefix, 'POST', create)]);
  assert.deepEqual(simultaneous.map(result => result.status).sort(), [200, 201]); const profile = simultaneous[0].body.data;
  assert.equal(profile.organizationId, 'company-a'); assert.equal(profile.createdBy, actorId); assert.equal(simultaneous[0].body.data.id, simultaneous[1].body.data.id);
  assert.equal((await request(prefix, 'POST', { ...create, name: 'Changed' })).status, 409);
  assert.equal((await request(prefix, 'POST', { ...create, idempotencyKey: randomUUID() })).status, 409);
  assert.equal((await request(prefix, 'GET', undefined, other)).body.data.profiles.length, 0);
  const foreign = await request(prefix, 'POST', create, other); assert.equal(foreign.status, 201); assert.notEqual(foreign.body.data.id, profile.id);
  const source = { accountIban: 'DE89370400440532013000', fileName: 'profile-labor.csv', sourceCsv: '\uFEFFTransaktionsreferenz;Buchungstag;Auftraggeber;Buchungstext;Umsatz;Devisen;Valuta' + `\r\nLAB-PROFILE-1;${today};Laborkunde;Profilnachweis;8,20;EUR;${today}\r\nLAB-PROFILE-2;${today};Laborlieferant;Material;-5,00;EUR;${today}\r\n`, profileId: profile.id, expectedProfileSha256: profile.sha256 };
  const payload = (input = source) => ({ ...input, expectedSourceSha256: createHash('sha256').update(input.sourceCsv).digest('hex'), confirmation: 'IMPORT_BANK_STATEMENT_FOR_REVIEW', idempotencyKey: randomUUID() });
  const count = await db.bankStatementImport.count(); const entryCount = await db.bankStatementEntry.count();
  assert.equal((await request(imports + '/preview', 'POST', { ...source, profileId: foreign.body.data.id, expectedProfileSha256: foreign.body.data.sha256 })).status, 404);
  assert.equal((await request(imports + '/preview', 'POST', { ...source, expectedProfileSha256: 'a'.repeat(64) })).status, 409);
  const preview = await request(imports + '/preview', 'POST', source); assert.equal(preview.status, 200); assert.equal(preview.body.data.profile.id, profile.id); assert.equal(preview.body.data.creditsAmount, '8.20'); assert.equal(preview.body.data.debitsAmount, '-5.00');
  assert.equal(await db.bankStatementImport.count(), count); assert.equal(await db.bankStatementEntry.count(), entryCount);
  for (const sourceCsv of [source.sourceCsv.replace('Valuta', 'Unbekannt'), source.sourceCsv.replace('8,20', '8,201'), source.sourceCsv.replace('EUR', 'USD')]) assert.equal((await request(imports, 'POST', payload({ ...source, sourceCsv }))).status, 400);
  const operation = payload(); const saved = await request(imports, 'POST', operation); assert.equal(saved.status, 201); assert.equal((await request(imports, 'POST', operation)).status, 200);
  const stored = await db.bankStatementImport.findUniqueOrThrow({ where: { id: saved.body.data.id } }); assert.equal(stored.sourceCsv, source.sourceCsv); assert.equal(stored.profileId, profile.id); assert.equal(stored.profileSha256, profile.sha256);
  assert.equal((await request(imports + '/' + stored.id)).body.data.profile.id, profile.id);
  assert.equal((await request(imports)).body.data.imports.find((item: any) => item.id === stored.id).profile.id, profile.id);
  const bankPath = `/invoices/bank-statement-entries/${saved.body.data.entries[0].entryId}/payment-matches`; assert.equal((await request(bankPath)).status, 200);
  const changed = await request(prefix, 'POST', { ...create, name: 'Laborprofil anders', definition: { ...definition, columns: { ...definition.columns, name: 'Buchungstext', purpose: 'Auftraggeber' } }, idempotencyKey: randomUUID() }); assert.equal(changed.status, 201);
  const reinterpreted = { ...source, profileId: changed.body.data.id, expectedProfileSha256: changed.body.data.sha256 };
  assert.equal((await request(imports + '/preview', 'POST', reinterpreted)).body.error, 'bank_source_profile_conflict'); assert.equal((await request(imports, 'POST', payload(reinterpreted))).body.error, 'bank_source_profile_conflict');
  await assert.rejects(() => db.bankCsvProfile.update({ where: { id: profile.id }, data: { name: 'Not allowed' } })); await assert.rejects(() => db.bankCsvProfile.delete({ where: { id: profile.id } }));
  const raw = { organizationId: 'company-a', name: 'Raw invalid', definition, definitionSha256: 'b'.repeat(64), idempotencyKey: randomUUID(), requestHash: 'c'.repeat(64), createdBy: actorId };
  await assert.rejects(() => db.bankCsvProfile.create({ data: { ...raw, definition: { ...definition, ignoredHeaders: ['Umsatz'] } } }));
  await assert.rejects(() => db.bankCsvProfile.create({ data: { ...raw, createdBy: foreign.body.data.createdBy } }));
  // Deliberately corrupt only this disposable mapping. All downstream bank evidence must refuse it.
  await db.$executeRawUnsafe('ALTER TABLE "BankCsvProfile" DISABLE TRIGGER "BankCsvProfile_immutable"');
  try {
    await db.bankCsvProfile.update({ where: { id: profile.id }, data: { definition: { ...definition, columns: { ...definition.columns, amount: 'Changed amount' } } } });
    assert.equal((await request(prefix)).status, 503); assert.equal((await request(imports + '/' + stored.id)).status, 503); assert.equal((await request(bankPath)).status, 503);
  } finally { await db.bankCsvProfile.update({ where: { id: profile.id }, data: { definition } }); await db.$executeRawUnsafe('ALTER TABLE "BankCsvProfile" ENABLE TRIGGER "BankCsvProfile_immutable"'); }
  // Failure at deferred completion after rows exist must be reported as failure, never false success.
  const rollbackSource = { ...source, fileName: 'profile-rollback.csv', sourceCsv: source.sourceCsv.replaceAll('LAB-PROFILE-', 'LAB-PROFILE-ROLLBACK-') }; const rollbackOperation = payload(rollbackSource); const beforeImports = await db.bankStatementImport.count(); const beforeEntries = await db.bankStatementEntry.count();
  await db.$executeRawUnsafe(`CREATE FUNCTION "labor_profile_deferred_failure"() RETURNS trigger AS $$ BEGIN IF NEW."fileName" = 'profile-rollback.csv' THEN RAISE EXCEPTION 'labor_profile_failure'; END IF; RETURN NULL; END; $$ LANGUAGE plpgsql`);
  await db.$executeRawUnsafe('CREATE CONSTRAINT TRIGGER "LaborProfileDeferredFailure" AFTER INSERT ON "BankStatementImport" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "labor_profile_deferred_failure"()');
  try { assert.equal((await request(imports, 'POST', rollbackOperation)).status, 503); assert.equal(await db.bankStatementImport.count(), beforeImports); assert.equal(await db.bankStatementEntry.count(), beforeEntries); }
  finally { await db.$executeRawUnsafe('DROP TRIGGER "LaborProfileDeferredFailure" ON "BankStatementImport"'); await db.$executeRawUnsafe('DROP FUNCTION "labor_profile_deferred_failure"()'); }
  assert.equal((await request(imports, 'POST', rollbackOperation)).status, 201);
  for (let i = 1; i < 50; i++) {
    const result = await request(prefix, 'POST', { ...create, name: 'Kapazität ' + i, definition: { ...definition, columns: { ...definition.columns, bookingId: 'Referenz ' + i } }, idempotencyKey: randomUUID() }, other); assert.equal(result.status, 201);
  }
  assert.equal((await request(prefix, 'GET', undefined, other)).body.data.profiles.length, 50); assert.equal((await request(prefix, 'POST', { ...create, name: 'Overflow', definition: { ...definition, columns: { ...definition.columns, bookingId: 'Overflow' } }, idempotencyKey: randomUUID() }, other)).body.error, 'bank_profile_limit');
  await db.$executeRawUnsafe('ALTER TABLE "BankCsvProfile" RENAME TO "UnavailableBankCsvProfile"');
  try { assert.equal((await request(prefix)).status, 503); assert.equal((await request(imports + '/preview', 'POST', source)).status, 503); assert.equal((await request(imports + '/' + stored.id)).status, 503); }
  finally { await db.$executeRawUnsafe('ALTER TABLE "UnavailableBankCsvProfile" RENAME TO "BankCsvProfile"'); }
  assert.equal(await db.invoicePayment.count(), beforePayments); assert.deepEqual((await request(payPath)).body.data, sample); const reportAfter = (await request(reportPath)).body.data; assert.deepEqual(reportAfter.yearTotals, report.yearTotals); assert.deepEqual(reportAfter.currentOpenItems, report.currentOpenItems); assert.deepEqual(reportAfter.dueSchedule, report.dueSchedule);
  console.log('PASS: reusable immutable same-company CSV profiles; real JWT roles, strict exact headers/extra columns, hash-bound preview without writing, source/profile identity replay, foreign-tenant refusal, profile/source corruption refusal in downstream matching, SQL immutability/schema/actor guards, actual 50-profile capacity, deferred API failure + complete rollback, missing profile source refusal; payments and reporting unchanged.');
}
