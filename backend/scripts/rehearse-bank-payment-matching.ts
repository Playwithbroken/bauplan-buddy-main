// Only called with the disposable loopback database and real synthetic JWTs.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
export async function rehearseBankPaymentMatching({ db, request, user, other, today, payPath, reportPath, actorId, entryId, negativeEntryId }: {
  db: any; request: (path: string, method?: string, body?: unknown, token?: string) => Promise<any>;
  user: string; other: string; today: string; payPath: string; reportPath: string; actorId: string; entryId: string; negativeEntryId: string;
}) {
  const path = (id = entryId) => `/invoices/bank-statement-entries/${id}/payment-matches`;
  const before = (await request(payPath)).body.data; const report = (await request(reportPath)).body.data; const paymentCount = await db.invoicePayment.count();
  const receipt = before.entries.find((row: any) => row.kind === 'RECEIPT' && row.amount === '30.00' && !row.reversed); assert(receipt);
  const link = (key = randomUUID(), payment = receipt, invoiceId = before.invoiceId) => ({ invoiceId, paymentId: payment.id, reason: 'Bankoriginal mit Rechnung und Belegbezug geprüft', idempotencyKey: key, confirmation: 'LINK_EXISTING_BANK_RECEIPT' });
  const unlink = () => ({ reason: 'Falsche Zuordnung im Labor berichtigt', idempotencyKey: randomUUID(), confirmation: 'UNLINK_BANK_RECEIPT' });
  const receiptUndo = { reason: 'Falschen Zahlungseingang korrigieren', idempotencyKey: randomUUID(), confirmation: 'REVERSE_MANUAL_PAYMENT' };
  const undoPath = `${payPath}/${receipt.id}/reversals`;
  const firstRead = await request(path()); assert.equal(firstRead.status, 200); assert.equal(firstRead.cacheControl, 'private, no-store');
  assert(firstRead.body.data.canLink); assert.equal(firstRead.body.data.activeMatchId, null); assert.equal(firstRead.body.data.candidates[0].paymentId, receipt.id);
  assert.equal((await request(path() + '?invoiceNumber=NOT-A-REAL-INVOICE')).body.data.candidates.length, 0);
  assert.equal((await request(path() + '?invoiceNumber=' + before.number)).body.data.candidates.length, 1);
  assert.equal((await request(path(), 'GET', undefined, user)).status, 403); assert.equal((await request(path(), 'GET', undefined, other)).status, 404);
  assert.equal((await request(path(), 'POST', link(), user)).status, 403); assert.equal((await request(path(), 'POST', link(), other)).status, 404);
  assert.equal((await request(path() + '?organizationId=company-b')).status, 400);
  for (const patch of [{ confirmation: null }, { reason: 'abcd' }, { organizationId: 'company-b' }, { recordedBy: 'forged' }, { amount: '30.00' }]) assert.equal((await request(path(), 'POST', { ...link(), ...patch })).status, 400);
  const wrongAmount = before.entries.find((row: any) => row.amount === '20.00'); assert.equal((await request(path(), 'POST', link(randomUUID(), wrongAmount))).status, 409);
  assert.equal((await request(path(), 'POST', link(randomUUID(), receipt, 'foreign-invoice'))).status, 404);
  assert.equal((await request(path(negativeEntryId))).body.data.canLink, false); assert.equal((await request(path(negativeEntryId), 'POST', link())).status, 409);
  const firstInput = link(); const first = await request(path(), 'POST', firstInput); assert.equal(first.status, 201); const matchId = first.body.data.activeMatchId; assert(matchId);
  assert.equal(first.body.data.candidates.length, 0); assert.equal(first.body.data.events[0].recordedBy, actorId); assert.equal(first.body.data.events[0].invoiceNumber, before.number);
  assert.equal((await request(path(), 'POST', firstInput)).status, 200);
  assert.equal((await request(path(), 'POST', { ...firstInput, reason: 'Changed reason' })).status, 409); assert.equal((await request(path(), 'POST', link())).status, 409);
  assert.deepEqual((await request(payPath)).body.data, before); assert.equal(await db.invoicePayment.count(), paymentCount);
  const blocked = await request(undoPath, 'POST', receiptUndo); assert.equal(blocked.status, 409); assert.equal(blocked.body.error, 'invoice_payment_unlink_bank_match_first');
  await assert.rejects(() => db.invoicePayment.create({ data: { organizationId: 'company-a', invoiceId: before.invoiceId, kind: 'REVERSAL', amount: receipt.amount, paymentDate: new Date(today), method: receipt.method, reference: receipt.reference, note: 'Direct SQL correction must fail', reversalOfId: receipt.id, recordedBy: actorId, idempotencyKey: randomUUID(), requestHash: 'test-only' } }));
  await assert.rejects(() => db.bankPaymentMatchEvent.update({ where: { id: matchId }, data: { reason: 'Changed after the fact' } }));
  await assert.rejects(() => db.bankPaymentMatchEvent.delete({ where: { id: matchId } }));
  const originalEvent = await db.bankPaymentMatchEvent.findUniqueOrThrow({ where: { id: matchId } });
  const rawLink = (bankEntry = entryId) => ({ organizationId: 'company-a', entryId: bankEntry, invoiceId: before.invoiceId, paymentId: receipt.id, kind: 'LINK', invoiceNumber: before.number, customerName: originalEvent.customerName, paymentReference: receipt.reference, reason: 'Raw guarded labor writer', recordedBy: actorId, idempotencyKey: randomUUID(), requestHash: 'a'.repeat(64) });
  await assert.rejects(() => db.bankPaymentMatchEvent.create({ data: rawLink() }));
  const undoUrl = path() + `/${matchId}/reversals`; const firstUndo = unlink();
  assert.equal((await request(undoUrl, 'POST', firstUndo, user)).status, 403); assert.equal((await request(undoUrl, 'POST', firstUndo, other)).status, 404);
  assert.equal((await request(undoUrl, 'POST', { ...firstUndo, paymentId: receipt.id })).status, 400);
  const undone = await request(undoUrl, 'POST', firstUndo); assert.equal(undone.status, 201); assert.equal(undone.body.data.activeMatchId, null); assert.equal(undone.body.data.events.length, 2);
  assert.equal((await request(undoUrl, 'POST', firstUndo)).status, 200); assert.equal((await request(undoUrl, 'POST', unlink())).status, 409);
  assert.deepEqual((await request(payPath)).body.data, before);
  const rawActor = await db.user.findFirst({ where: { organizationId: 'company-a', role: 'USER' } });
  await assert.rejects(() => db.bankPaymentMatchEvent.create({ data: { ...rawLink(), recordedBy: rawActor.id } }));
  await assert.rejects(() => db.bankPaymentMatchEvent.create({ data: { ...rawLink(), customerName: 'Forged customer' } }));
  await assert.rejects(() => db.bankPaymentMatchEvent.create({ data: { ...rawLink(), paymentId: wrongAmount.id } }));
  // Independent bank entries may never claim the same receipt, even concurrently.
  const yesterday = new Date(new Date(today + 'T00:00:00Z').getTime() - 86400000).toISOString().slice(0, 10);
  const sourceCsv = 'Buchungs-ID;Datum;Name;Verwendungszweck;Betrag;Währung' + [
    `LAB-MATCH-A;${today};Laborkunde;Parallel A;30,00;EUR`, `LAB-MATCH-B;${today};Laborkunde;Parallel B;30,00;EUR`,
    `LAB-MATCH-CAP;${today};Laborkunde;Correction capacity;30,00;EUR`, `LAB-MATCH-DATE;${yesterday};Laborkunde;Wrong date;30,00;EUR`,
    `LAB-MATCH-CORRECTION;${today};Laborkunde;Correction scenario;5,00;EUR`, `LAB-MATCH-REVERSED;${today};Laborkunde;Reversed receipt;29,00;EUR`,
  ].map(row => '\n' + row).join('');
  const imported = await request('/invoices/bank-statement-imports', 'POST', { accountIban: 'DE89370400440532013000', fileName: 'bank-match-labor.csv', sourceCsv, expectedSourceSha256: createHash('sha256').update(sourceCsv).digest('hex'), confirmation: 'IMPORT_BANK_STATEMENT_FOR_REVIEW', idempotencyKey: randomUUID() }); assert.equal(imported.status, 201);
  const [a, b, capacity, wrongDate, correction, reversedEntry] = imported.body.data.entries.map((row: any) => row.entryId);
  assert.equal((await request(path(wrongDate))).body.data.candidates.length, 0); assert.equal((await request(path(wrongDate), 'POST', link())).status, 409);
  assert.equal((await request(path(reversedEntry))).body.data.candidates.length, 0);
  const reversedReceipt = before.entries.find((row: any) => row.kind === 'RECEIPT' && row.reversed); assert.equal((await request(path(reversedEntry), 'POST', link(randomUUID(), reversedReceipt))).status, 409);
  const identical = link(); const same = await Promise.all([request(path(a), 'POST', identical), request(path(a), 'POST', identical)]); assert.deepEqual(same.map(row => row.status).sort(), [200, 201]); assert.equal(same[0].body.data.activeMatchId, same[1].body.data.activeMatchId);
  assert.equal((await request(path(b))).body.data.candidates.length, 0); assert.equal((await request(path(b), 'POST', link())).status, 409);
  assert.equal((await request(path(a) + `/${same[0].body.data.activeMatchId}/reversals`, 'POST', unlink())).status, 201);
  const racing = await Promise.all([request(path(a), 'POST', link()), request(path(b), 'POST', link())]); assert.deepEqual(racing.map(row => row.status).sort(), [201, 409]);
  const winner = racing.findIndex(row => row.status === 201); assert.equal((await request(path([a, b][winner]) + `/${racing[winner].body.data.activeMatchId}/reversals`, 'POST', unlink())).status, 201);
  // Exercise all 100 LINKs and the reserved final correction in the migrated database.
  await db.$transaction(async (tx: any) => {
    for (let i = 0; i < 99; i++) {
      const saved = await tx.bankPaymentMatchEvent.create({ data: rawLink(capacity) });
      await tx.bankPaymentMatchEvent.create({ data: { ...rawLink(capacity), kind: 'UNLINK', reversalOfId: saved.id } });
    }
  }, { timeout: 30000 });
  const hundredth = await request(path(capacity), 'POST', link()); assert.equal(hundredth.status, 201); assert.equal(hundredth.body.data.events.length, 199); assert(hundredth.body.data.linkLimitReached);
  assert.equal((await request(path(capacity), 'POST', link())).status, 409);
  const finalUndo = await request(path(capacity) + `/${hundredth.body.data.activeMatchId}/reversals`, 'POST', unlink()); assert.equal(finalUndo.status, 201); assert.equal(finalUndo.body.data.events.length, 200); assert.equal(finalUndo.body.data.activeMatchId, null);
  assert.equal((await request(path(capacity), 'POST', link())).status, 409); await assert.rejects(() => db.bankPaymentMatchEvent.create({ data: rawLink(capacity) }));
  assert.equal(await db.invoicePayment.count(), paymentCount); assert.deepEqual((await request(payPath)).body.data, before);
  const after = (await request(reportPath)).body.data; assert.deepEqual(after.yearTotals, report.yearTotals); assert.deepEqual(after.currentOpenItems, report.currentOpenItems); assert.deepEqual(after.dueSchedule, report.dueSchedule);
  // A missing match source is unavailable, not an empty ledger or permission to reverse blindly.
  await db.$executeRawUnsafe('ALTER TABLE "BankPaymentMatchEvent" RENAME TO "UnavailableBankPaymentMatchEvent"');
  try { assert.equal((await request(path())).status, 503); assert.equal((await request(path(), 'POST', link())).status, 503); assert.equal((await request(undoPath, 'POST', receiptUndo)).status, 503); }
  finally { await db.$executeRawUnsafe('ALTER TABLE "UnavailableBankPaymentMatchEvent" RENAME TO "BankPaymentMatchEvent"'); }
  const source = await db.bankStatementImport.findUniqueOrThrow({ where: { id: firstRead.body.data.entry.sourceImportId } });
  await db.$executeRawUnsafe('ALTER TABLE "BankStatementImport" DISABLE TRIGGER "BankStatementImport_immutable"');
  try { await db.bankStatementImport.update({ where: { id: source.id }, data: { sourceCsv: source.sourceCsv + '\nCORRUPTION' } }); assert.equal((await request(path())).status, 503); assert.equal((await request(path(), 'POST', link())).status, 503); }
  finally { await db.bankStatementImport.update({ where: { id: source.id }, data: { sourceCsv: source.sourceCsv } }); await db.$executeRawUnsafe('ALTER TABLE "BankStatementImport" ENABLE TRIGGER "BankStatementImport_immutable"'); }
  // A separate synthetic invoice proves unlink-before-payment-correction, without changing the UI sample.
  const invoice = await db.invoice.create({ data: { organizationId: 'company-a', projectId: 'project-company-a', customerId: 'customer-company-a', number: 'RE-MATCH-CORRECTION-LAB', issueDate: new Date(today), dueDate: new Date(today), subtotalAmount: '100.00', taxAmount: '19.00', totalAmount: '119.00', status: 'SENT', currency: 'EUR' } });
  const separatePay = `/invoices/${invoice.id}/payments`;
  const paid = await request(separatePay, 'POST', { amount: '5.00', paymentDate: today, method: 'BANK_TRANSFER', reference: 'LAB matching correction', confirmation: 'RECORD_MANUAL_PAYMENT', idempotencyKey: randomUUID() }); assert.equal(paid.status, 201);
  const separateReceipt = { id: paid.body.entryId }; const connected = await request(path(correction), 'POST', link(randomUUID(), separateReceipt, invoice.id)); assert.equal(connected.status, 201);
  const separateUndoPath = separatePay + `/${separateReceipt.id}/reversals`; assert.equal((await request(separateUndoPath, 'POST', { ...receiptUndo, idempotencyKey: randomUUID() })).status, 409);
  assert.equal((await request(path(correction) + `/${connected.body.data.activeMatchId}/reversals`, 'POST', unlink())).status, 201);
  assert.equal((await request(separateUndoPath, 'POST', { ...receiptUndo, idempotencyKey: randomUUID() })).status, 201);
  const corrected = (await request(separatePay)).body.data; assert.equal(corrected.receivedAmount, '0.00'); assert.equal(corrected.balanceAmount, '119.00');
  assert.equal((await request(path(correction))).body.data.events.length, 2); assert.equal((await request(path(correction))).body.data.candidates.length, 0);
  assert.deepEqual((await request(payPath)).body.data, before);
  console.log('PASS: existing-receipt bank matching, append-only unlink, actor/tenant/role isolation, exact date/amount, immutable SQL guards, simultaneous replay and competing entries, actual 100-link/200-event correction capacity, unlink-before-payment-reversal, corrupted/missing source refusal; no duplicate payments or changed report figures.');
  const { rehearseBankReceiptCreation } = await import('./rehearse-bank-receipt-creation');
  await rehearseBankReceiptCreation({ db, request, user, other, today, payPath, reportPath, actorId, entryId, negativeEntryId });
}
