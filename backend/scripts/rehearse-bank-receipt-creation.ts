// Disposable loopback database only, invoked after the existing matching rehearsal.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
export async function rehearseBankReceiptCreation({ db, request, user, other, today, payPath, reportPath, actorId, entryId, negativeEntryId }: {
  db: any; request: (path: string, method?: string, body?: unknown, token?: string) => Promise<any>;
  user: string; other: string; today: string; payPath: string; reportPath: string; actorId: string; entryId: string; negativeEntryId: string;
}) {
  const path = (id: string) => `/invoices/bank-statement-entries/${id}/payment-matches`;
  const yesterday = new Date(new Date(today + 'T00:00:00Z').getTime() - 86400000).toISOString().slice(0, 10);
  const csv = 'Buchungs-ID;Datum;Name;Verwendungszweck;Betrag;Währung' + [
    `LAB-RECEIPT-PART;${today};Laborkunde;RE-BANK-PART-LAB;30,00;EUR`,
    `LAB-RECEIPT-TWIN;${today};Laborkunde;Duplicate review;30,00;EUR`,
    `LAB-RECEIPT-FULL;${today};Laborkunde;RE-BANK-FULL-LAB;119,00;EUR`,
    `LAB-RECEIPT-RACE;${today};Laborkunde;Competing invoices;11,00;EUR`,
    `LAB-RECEIPT-MANUAL;${today};Laborkunde;Manual versus bank;13,00;EUR`,
    `LAB-RECEIPT-DATE;${yesterday};Laborkunde;Before invoice date;3,00;EUR`,
    `LAB-RECEIPT-RAW;${today};Laborkunde;Atomic SQL proof;119,00;EUR`,
    `LAB-RECEIPT-REPLAY;${today};Laborkunde;Concurrent replay;17,00;EUR`,
    `LAB-RECEIPT-UI;${today};Laborkunde;RE-BANK-UI-LAB;7,00;EUR`,
  ].map(row => '\n' + row).join('');
  const hash = createHash('sha256').update(csv).digest('hex');
  const imported = await request('/invoices/bank-statement-imports', 'POST', { accountIban: 'DE89370400440532013000', fileName: 'bank-receipt-labor.csv', sourceCsv: csv, expectedSourceSha256: hash, confirmation: 'IMPORT_BANK_STATEMENT_FOR_REVIEW', idempotencyKey: randomUUID() }); assert.equal(imported.status, 201);
  const [part, twin, full, race, manualRace, wrongDate, rawBank, replayBank] = imported.body.data.entries.map((row: any) => row.entryId);
  const createInvoice = (number: string, status = 'SENT', currency = 'EUR') => db.invoice.create({ data: { organizationId: 'company-a', projectId: 'project-company-a', customerId: 'customer-company-a', number, issueDate: new Date(today), dueDate: new Date(yesterday), subtotalAmount: '100.00', taxAmount: '19.00', totalAmount: '119.00', status, currency } });
  const partialInvoice = await createInvoice('RE-BANK-PART-LAB'); const fullInvoice = await createInvoice('RE-BANK-FULL-LAB'); const secondInvoice = await createInvoice('RE-BANK-SECOND-LAB');
  const draft = await createInvoice('RE-BANK-DRAFT-LAB', 'DRAFT'); const usd = await createInvoice('RE-BANK-USD-LAB', 'SENT', 'USD'); const paid = await createInvoice('RE-BANK-LEGACY-LAB', 'PAID');
  const rawInvoice = await createInvoice('RE-BANK-RAW-LAB'); const replayInvoice = await createInvoice('RE-BANK-REPLAY-LAB'); const manualInvoice = await createInvoice('RE-BANK-MANUAL-LAB');
  await createInvoice('RE-BANK-UI-LAB'); // Deliberately unrecorded for the browser rehearsal.
  const targetPath = (bank: string, number: string) => path(bank) + '/receipt-target?invoiceNumber=' + encodeURIComponent(number);
  const input = (invoiceId = partialInvoice.id, balance = '119.00') => ({ invoiceId, reason: 'Bankoriginal, Kunde und neuen Eingang geprüft', idempotencyKey: randomUUID(), expectedBalanceAmount: balance, expectedSourceSha256: hash, confirmation: 'RECORD_AND_LINK_BANK_RECEIPT' });
  const partialPay = `/invoices/${partialInvoice.id}/payments`;
  const beforeCount = await db.invoicePayment.count(); const originalSample = (await request(payPath)).body.data;
  const firstTarget = await request(targetPath(part, partialInvoice.number)); assert.equal(firstTarget.status, 200); assert.equal(firstTarget.cacheControl, 'private, no-store'); assert.equal(firstTarget.body.data.balanceAfterAmount, '89.00'); assert(firstTarget.body.data.canRecord);
  assert.equal(await db.invoicePayment.count(), beforeCount); // Looking up a target never captures a receipt.
  assert.equal((await request(targetPath(part, partialInvoice.number), 'GET', undefined, user)).status, 403);
  assert.equal((await request(targetPath(part, partialInvoice.number), 'GET', undefined, other)).status, 404);
  assert.equal((await request(path(part) + '/receipts', 'POST', input(), user)).status, 403);
  assert.equal((await request(path(part) + '/receipts', 'POST', input(), other)).status, 404);
  assert.equal((await request(targetPath(part, partialInvoice.number) + '&organizationId=company-b')).status, 400);
  assert.equal((await request(targetPath(part, 'NOT-A-REAL-INVOICE'))).status, 404);
  for (const patch of [{ confirmation: null }, { amount: '30.00' }, { paymentDate: today }, { sourceBankEntryId: part }, { organizationId: 'company-b' }, { recordedBy: actorId }, { reason: 'abcd' }]) assert.equal((await request(path(part) + '/receipts', 'POST', { ...input(), ...patch })).status, 400);
  assert.equal((await request(path(part) + '/receipts', 'POST', { ...input(), invoiceId: 'foreign-invoice' })).status, 404);
  assert.equal((await request(path(part) + '/receipts', 'POST', input(partialInvoice.id, '118.00'))).status, 409);
  assert.equal((await request(path(part) + '/receipts', 'POST', { ...input(), expectedSourceSha256: 'b'.repeat(64) })).status, 409);
  for (const invoice of [draft, usd, paid]) { const result = await request(targetPath(part, invoice.number)); assert.equal(result.status, 200); assert.equal(result.body.data.blockedReason, 'invoice_not_recordable'); assert.equal((await request(path(part) + '/receipts', 'POST', input(invoice.id))).status, 409); }
  assert.equal((await request(targetPath(wrongDate, partialInvoice.number))).body.data.blockedReason, 'date_before_invoice'); assert.equal((await request(path(wrongDate) + '/receipts', 'POST', input())).status, 409);
  assert.equal((await request(targetPath(negativeEntryId, partialInvoice.number))).status, 409);
  const duplicateTarget = await request(targetPath(entryId, originalSample.number)); assert.equal(duplicateTarget.body.data.blockedReason, 'existing_receipt'); assert.equal(duplicateTarget.body.data.existingReceiptCount, 1);
  const originalHash = (await request(path(entryId))).body.data.entry.sourceSha256;
  assert.equal((await request(path(entryId) + '/receipts', 'POST', { ...input(originalSample.invoiceId, '29.00'), expectedSourceSha256: originalHash })).status, 409);
  assert.equal((await request(targetPath(full, originalSample.number))).body.data.blockedReason, 'exceeds_balance');
  assert.equal((await request(path(full) + '/receipts', 'POST', input(originalSample.invoiceId, '29.00'))).status, 409);
  assert.equal(await db.invoicePayment.count(), beforeCount);
  const beforeReport = (await request(reportPath)).body.data;
  const operation = input(); const saved = await request(path(part) + '/receipts', 'POST', operation); assert.equal(saved.status, 201); assert.equal(saved.body.payment.balanceAmount, '89.00'); assert.equal(saved.body.payment.status, 'OVERDUE'); assert.equal(saved.body.data.originReceiptId, saved.body.entryId); assert(!saved.body.data.canCreateReceipt);
  const receipt = await db.invoicePayment.findUniqueOrThrow({ where: { id: saved.body.entryId } }); assert.equal(receipt.sourceBankEntryId, part); assert.equal(receipt.recordedBy, actorId); assert.equal(receipt.reference, 'Bankimport LAB-RECEIPT-PART');
  const linked = await db.bankPaymentMatchEvent.findUniqueOrThrow({ where: { id: saved.body.data.activeMatchId } }); assert.equal(linked.idempotencyKey, receipt.idempotencyKey); assert.equal(linked.requestHash, receipt.requestHash);
  const replay = await request(path(part) + '/receipts', 'POST', operation); assert.equal(replay.status, 200); assert.equal(replay.body.entryId, saved.body.entryId); assert.equal(await db.invoicePayment.count(), beforeCount + 1);
  assert.equal((await request(path(part) + '/receipts', 'POST', { ...operation, reason: 'Changed reviewed facts' })).status, 409);
  assert.equal((await request(path(part) + '/receipts', 'POST', input(secondInvoice.id))).status, 409);
  assert.equal((await request(targetPath(twin, partialInvoice.number))).body.data.blockedReason, 'existing_receipt');
  const manualInput = (amount = '30.00') => ({ amount, paymentDate: today, method: 'BANK_TRANSFER', reference: 'Different manual reference', confirmation: 'RECORD_MANUAL_PAYMENT', idempotencyKey: randomUUID() });
  assert.equal((await request(partialPay, 'POST', manualInput())).status, 409);
  await assert.rejects(() => db.invoicePayment.create({ data: { organizationId: 'company-a', invoiceId: partialInvoice.id, kind: 'RECEIPT', amount: '30.00', paymentDate: new Date(today), method: 'BANK_TRANSFER', reference: 'Raw different reference', recordedBy: actorId, idempotencyKey: randomUUID(), requestHash: 'a'.repeat(64) } }));
  const afterReport = (await request(reportPath)).body.data; assert.deepEqual(afterReport.yearTotals, beforeReport.yearTotals);
  const cents = (value: string) => BigInt(value.replace('.', ''));
  assert.equal(cents(afterReport.bankPayments.yearTotals.customerReceipts) - cents(beforeReport.bankPayments.yearTotals.customerReceipts), 3000n);
  const month = Number(today.slice(5, 7)) - 1;
  assert.equal(cents(afterReport.bankPayments.months[month].customerReceipts) - cents(beforeReport.bankPayments.months[month].customerReceipts), 3000n);
  const bankEvidencePath = reportPath.replace('management-report?', 'management-report/bank-payments?') + `&kind=customerReceipts&month=${month + 1}`;
  const bankEvidence = await request(bankEvidencePath);
  assert.equal(bankEvidence.status, 200);
  assert.equal(bankEvidence.body.data.totalAmount, afterReport.bankPayments.months[month].customerReceipts);
  assert(bankEvidence.body.data.rows.some((row: any) => row.invoiceId === partialInvoice.id
    && row.entryId === part && row.amount === '30.00' && row.bookingId === 'LAB-RECEIPT-PART'));
  assert.equal(cents(beforeReport.currentOpenItems.openReceivablesGross) - cents(afterReport.currentOpenItems.openReceivablesGross), 3000n);
  const evidencePath = reportPath.replace('management-report?', 'management-report/documents?') + '&kind=open';
  const evidence = (await request(evidencePath)).body.data; assert.equal(evidence.rows.find((row: any) => row.id === partialInvoice.id).amount, '89.00'); assert.equal(evidence.totalAmount, afterReport.currentOpenItems.openReceivablesGross);
  const complete = await request(path(full) + '/receipts', 'POST', input(fullInvoice.id)); assert.equal(complete.status, 201); assert.equal(complete.body.payment.balanceAmount, '0.00'); assert.equal(complete.body.payment.receivedAmount, '119.00'); assert.equal(complete.body.payment.status, 'PAID');
  const sameOperation = input(replayInvoice.id); const concurrent = await Promise.all([request(path(replayBank) + '/receipts', 'POST', sameOperation), request(path(replayBank) + '/receipts', 'POST', sameOperation)]); assert.deepEqual(concurrent.map(row => row.status).sort(), [200, 201]); assert.equal(concurrent[0].body.entryId, concurrent[1].body.entryId);
  const competing = await Promise.all([request(path(race) + '/receipts', 'POST', input(secondInvoice.id)), request(path(race) + '/receipts', 'POST', input(replayInvoice.id, '102.00'))]); assert.deepEqual(competing.map(row => row.status).sort(), [201, 409]);
  const manualCompeting = await Promise.all([request(path(manualRace) + '/receipts', 'POST', input(manualInvoice.id)), request(`/invoices/${manualInvoice.id}/payments`, 'POST', manualInput('13.00'))]); assert.deepEqual(manualCompeting.map(row => row.status).sort(), [201, 409]);
  assert.equal((await request(`/invoices/${manualInvoice.id}/payments`)).body.data.receivedAmount, '13.00');
  // Unlinking preserves receipt origin and money; no second capture, nor another bank source for that receipt.
  const unlink = { reason: 'Falschen Bankbezug im Labor prüfen', idempotencyKey: randomUUID(), confirmation: 'UNLINK_BANK_RECEIPT' };
  const reverse = { reason: 'Falsche Zuordnung im Labor korrigieren', idempotencyKey: randomUUID(), confirmation: 'REVERSE_MANUAL_PAYMENT' };
  const undoPay = partialPay + `/${receipt.id}/reversals`;
  assert.equal((await request(undoPay, 'POST', reverse)).status, 409);
  const afterUnlink = await request(path(part) + `/${linked.id}/reversals`, 'POST', unlink); assert.equal(afterUnlink.status, 201); assert.equal(afterUnlink.body.data.originReceiptId, receipt.id); assert.equal(afterUnlink.body.data.canCreateReceipt, false); assert.equal(afterUnlink.body.data.candidates[0].paymentId, receipt.id);
  assert.equal((await request(partialPay)).body.data.balanceAmount, '89.00'); assert.equal((await request(path(part) + '/receipts', 'POST', input(secondInvoice.id))).status, 409);
  const relink = { invoiceId: partialInvoice.id, paymentId: receipt.id, reason: 'Ursprungsbeleg wieder verbunden', idempotencyKey: randomUUID(), confirmation: 'LINK_EXISTING_BANK_RECEIPT' };
  assert.equal((await request(path(twin), 'POST', relink)).status, 409);
  await assert.rejects(() => db.invoicePayment.update({ where: { id: receipt.id }, data: { sourceBankEntryId: twin } }));
  const replayUnlinked = await request(path(part) + '/receipts', 'POST', operation); assert.equal(replayUnlinked.status, 200); assert.equal(replayUnlinked.body.data.activeMatchId, null); assert.equal(replayUnlinked.body.payment.balanceAmount, '89.00');
  const again = await request(path(part), 'POST', relink); assert.equal(again.status, 201); assert.equal((await request(partialPay)).body.data.receivedAmount, '30.00');
  assert.equal((await request(path(part) + `/${again.body.data.activeMatchId}/reversals`, 'POST', { ...unlink, idempotencyKey: randomUUID() })).status, 201);
  assert.equal((await request(undoPay, 'POST', reverse)).status, 201); assert.equal((await request(path(part))).body.data.canCreateReceipt, true);
  const replayCorrected = await request(path(part) + '/receipts', 'POST', operation); assert.equal(replayCorrected.status, 200); assert.equal(replayCorrected.body.payment.balanceAmount, '119.00'); assert(replayCorrected.body.payment.entries.find((row: any) => row.id === receipt.id).reversed);
  const newBalance = (await request(`/invoices/${secondInvoice.id}/payments`)).body.data.balanceAmount;
  assert.equal((await request(path(part) + '/receipts', 'POST', input(secondInvoice.id, newBalance))).status, 201); // Explicit correction, not silent reassignment.
  // A raw writer must commit receipt, status AND matching proof, or roll all of them back.
  const rawData = () => ({ organizationId: 'company-a', invoiceId: rawInvoice.id, kind: 'RECEIPT', amount: '119.00', paymentDate: new Date(today), method: 'BANK_TRANSFER', reference: 'Bankimport LAB-RECEIPT-RAW', sourceBankEntryId: rawBank, note: 'Raw atomic test', recordedBy: actorId, idempotencyKey: randomUUID(), requestHash: 'a'.repeat(64) });
  const rawPay = `/invoices/${rawInvoice.id}/payments`;
  const beforeRaw = (await request(rawPay)).body.data;
  let deferredRejected = false;
  try { await db.$transaction(async (tx: any) => { await tx.invoicePayment.create({ data: rawData() }); await tx.invoice.update({ where: { id: rawInvoice.id }, data: { status: 'PAID' } }); }); }
  catch { deferredRejected = true; }
  const afterDeferred = (await request(rawPay)).body.data;
  console.log(`Synthetic deferred-proof check: rejected=${deferredRejected}; receiptCount=${afterDeferred.entries.length}; status=${afterDeferred.status}`);
  assert.deepEqual(afterDeferred, beforeRaw); // No receipt/status can survive a missing commit proof.
  await assert.rejects(() => db.$transaction(async (tx: any) => { await tx.invoicePayment.create({ data: rawData() }); await tx.invoice.update({ where: { id: rawInvoice.id }, data: { status: 'PAID' } }); await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE'); }));
  assert.deepEqual((await request(rawPay)).body.data, beforeRaw);
  for (const patch of [{ amount: '118.00' }, { paymentDate: new Date(yesterday) }, { sourceBankEntryId: negativeEntryId }, { recordedBy: 'forged-user' }]) await assert.rejects(() => db.invoicePayment.create({ data: { ...rawData(), ...patch } }));
  for (const wrongProof of [{ customerName: 'Forged customer' }, { idempotencyKey: randomUUID() }, { requestHash: 'b'.repeat(64) }]) {
    await assert.rejects(() => db.$transaction(async (tx: any) => {
      const p = await tx.invoicePayment.create({ data: rawData() }); await tx.invoice.update({ where: { id: rawInvoice.id }, data: { status: 'PAID' } });
      const customer = await tx.customer.findUniqueOrThrow({ where: { id: rawInvoice.customerId } });
      await tx.bankPaymentMatchEvent.create({ data: { organizationId: 'company-a', entryId: rawBank, invoiceId: rawInvoice.id, paymentId: p.id, kind: 'LINK', invoiceNumber: rawInvoice.number, customerName: customer.legalName, paymentReference: p.reference, reason: 'Raw proof rollback test', recordedBy: actorId, idempotencyKey: p.idempotencyKey, requestHash: p.requestHash, ...wrongProof } });
      await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');
    }));
    assert.deepEqual((await request(rawPay)).body.data, beforeRaw);
  }
  const rawCount = await db.invoicePayment.count();
  // Fail the actual API AFTER receipt/status writes and require an honest 503 plus rollback.
  const rollbackOperation = input(rawInvoice.id);
  await db.$executeRawUnsafe(`CREATE FUNCTION "labor_bank_receipt_failure"() RETURNS trigger AS $$ BEGIN IF NEW."invoiceNumber" = 'RE-BANK-RAW-LAB' THEN RAISE EXCEPTION 'labor_receipt_failure'; END IF; RETURN NEW; END; $$ LANGUAGE plpgsql`);
  await db.$executeRawUnsafe('CREATE TRIGGER "LaborBankReceiptFailure" BEFORE INSERT ON "BankPaymentMatchEvent" FOR EACH ROW EXECUTE FUNCTION "labor_bank_receipt_failure"()');
  try { assert.equal((await request(path(rawBank) + '/receipts', 'POST', rollbackOperation)).status, 503); assert.equal(await db.invoicePayment.count(), rawCount); assert.deepEqual((await request(rawPay)).body.data, beforeRaw); }
  finally { await db.$executeRawUnsafe('DROP TRIGGER "LaborBankReceiptFailure" ON "BankPaymentMatchEvent"'); await db.$executeRawUnsafe('DROP FUNCTION "labor_bank_receipt_failure"()'); }
  await db.$executeRawUnsafe('ALTER TABLE "BankPaymentMatchEvent" RENAME TO "UnavailableReceiptMatchEvent"');
  try { assert.equal((await request(targetPath(rawBank, rawInvoice.number))).status, 503); assert.equal((await request(path(rawBank) + '/receipts', 'POST', input(rawInvoice.id))).status, 503); }
  finally { await db.$executeRawUnsafe('ALTER TABLE "UnavailableReceiptMatchEvent" RENAME TO "BankPaymentMatchEvent"'); }
  const source = await db.bankStatementImport.findUniqueOrThrow({ where: { id: imported.body.data.id } });
  await db.$executeRawUnsafe('ALTER TABLE "BankStatementImport" DISABLE TRIGGER "BankStatementImport_immutable"');
  try { await db.bankStatementImport.update({ where: { id: source.id }, data: { sourceCsv: source.sourceCsv + '\nCORRUPTION' } }); assert.equal((await request(targetPath(rawBank, rawInvoice.number))).status, 503); assert.equal((await request(path(rawBank) + '/receipts', 'POST', input(rawInvoice.id))).status, 503); }
  finally { await db.bankStatementImport.update({ where: { id: source.id }, data: { sourceCsv: source.sourceCsv } }); await db.$executeRawUnsafe('ALTER TABLE "BankStatementImport" ENABLE TRIGGER "BankStatementImport_immutable"'); }
  assert.equal(await db.invoicePayment.count(), rawCount); assert.deepEqual((await request(rawPay)).body.data, beforeRaw);
  assert.equal((await request(path(rawBank) + '/receipts', 'POST', rollbackOperation)).status, 201);
  assert.deepEqual((await request(payPath)).body.data, originalSample);
  console.log('PASS: explicit new bank receipt + matching proof + invoice balance/status commit atomically; exact lookup, stale balance/hash refusal, duplicate/manual concurrency, same-key replay and competing invoices, immutable origin after unlink, correction-before-recapture, deferred SQL rollback, source corruption/missing-source refusal, real JWT role/tenant isolation and unchanged billed revenue. UI fixture RE-BANK-UI-LAB / LAB-RECEIPT-UI remains unrecorded.');
  await rehearseNearDateBankReceipt({ db, request, today });
  await rehearseBankReceiptAllocation({ db, request, today });
  await rehearsePartialBankReceiptAllocation({ db, request, today });
  const { rehearseSupplierBankReview } = await import('./rehearse-supplier-bank-review');
  await rehearseSupplierBankReview({ db, request, today, user, other });
  const { rehearseBankCsvProfiles } = await import('./rehearse-bank-csv-profiles');
  await rehearseBankCsvProfiles({ db, request, user, other, today, payPath, reportPath, actorId });
}

export async function rehearsePartialBankReceiptAllocation({ db, request, today }: {
  db: any; request: (path: string, method?: string, body?: unknown) => Promise<any>; today: string;
}) {
  const flags = ['BANK_RECEIPT_ALLOCATION_REVIEW_PILOT_ENABLED','BANK_RECEIPT_ALLOCATION_BOOKING_PILOT_ENABLED','BANK_RECEIPT_PARTIAL_BOOKING_PILOT_ENABLED'];
  const previous = flags.map(flag => process.env[flag]);
  const organizationId = 'company-a';
  try {
    process.env[flags[0]] = process.env[flags[1]] = 'true'; process.env[flags[2]] = 'false';
    const create = (number: string, customerId = 'customer-company-a') => db.invoice.create({data:{organizationId,projectId:'project-company-a',customerId,number,
      issueDate:new Date(today),dueDate:new Date(today),subtotalAmount:'100.00',taxAmount:'19.00',totalAmount:'119.00',status:'SENT',currency:'EUR'}});
    const a = await create('RE-PARTIAL-A'), b = await create('RE-PARTIAL-B'), c = await create('RE-PARTIAL-C');
    const other = await db.businessPartner.create({data:{organizationId,number:'K-PARTIAL-OTHER',legalName:'Zweiter Laborkunde',roles:['CUSTOMER']}});
    const d = await create('RE-PARTIAL-D', other.id);
    const sourceCsv = 'Buchungs-ID;Datum;Name;Verwendungszweck;Betrag;Währung\n' + `LAB-PARTIAL-BANK;${today};Laborkunde;Teilbeträge;100,00;EUR`;
    const expectedSourceSha256 = createHash('sha256').update(sourceCsv).digest('hex');
    const imported = await request('/invoices/bank-statement-imports','POST',{accountIban:'DE89370400440532013000',fileName:'partial-lab.csv',sourceCsv,expectedSourceSha256,confirmation:'IMPORT_BANK_STATEMENT_FOR_REVIEW',idempotencyKey:randomUUID()});
    assert.equal(imported.status,201);
    const entryId = imported.body.data.entries[0].entryId;
    const path = `/invoices/bank-statement-entries/${entryId}/payment-matches`;
    const reconciliation = async (confirmedAmount: string, remainingAmount: string) => {
      const state = await request(`/invoices/bank-statement-imports/${imported.body.data.id}/reconciliation`);
      assert.equal(state.status, 200);
      assert.equal(state.cacheControl, 'private, no-store');
      assert.deepEqual(state.body.data.rows, [{ entryId, confirmedAmount, remainingAmount }]);
    };
    await reconciliation('0.00', '100.00');
    const review = async (invoiceNumber:string,amount:string) => {
      const allocations = [{invoiceNumber,amount}];
      const result = await request(path+'/allocation-review','POST',{allocations,expectedSourceSha256,confirmation:'CHECK_BANK_RECEIPT_ALLOCATION'});
      assert.equal(result.status,200);
      return { data:result.body.data, book:{allocations,expectedSourceSha256,confirmation:'BOOK_BANK_RECEIPT_PARTIAL_ALLOCATION',expectedFingerprint:result.body.data.fingerprint,
        reason:'Teilbetrag des Bankeingangs geprüft',idempotencyKey:randomUUID()} };
    };
    const disabled = await review(a.number,'30.00');
    assert.equal(disabled.data.bookingMode,null); assert.equal((await request(path+'/allocations','POST',disabled.book)).status,403);
    process.env[flags[2]] = 'true';
    const first = await review(a.number,'30.00');
    assert.equal(first.data.bookingMode,'PARTIAL'); assert.equal(first.data.differenceAmount,'70.00');
    const attempts = await Promise.all([request(path+'/allocations','POST',first.book),request(path+'/allocations','POST',first.book)]);
    assert.deepEqual(attempts.map(row=>row.status).sort(),[200,201]);
    assert.equal(attempts[0].body.allocationId,attempts[1].body.allocationId);
    const firstGroup = attempts[0].body.data.receiptAllocations[0];
    await reconciliation('30.00', '70.00');
    assert.equal(firstGroup.totalAmount,'30.00'); assert.equal(attempts[0].body.data.receiptRemainingAmount,'70.00');
    assert.equal(attempts[0].body.data.canCreateReceipt,false); assert.equal(attempts[0].body.data.canReviewReceiptAllocation,true);
    assert.equal((await review(a.number,'20.00')).data.rows[0].blockedReason,'invoice_already_allocated');
    assert.equal((await review(d.number,'20.00')).data.blockedReason,'different_customers');
    const candidates = await Promise.all([review(b.number,'50.00'),review(c.number,'50.00')]);
    const competitors = await Promise.all(candidates.map(row=>request(path+'/allocations','POST',row.book)));
    assert.deepEqual(competitors.map(row=>row.status).sort(),[201,409]);
    const winner = competitors.find(row=>row.status===201)!;
    assert.equal(winner.body.data.receiptRemainingAmount,'20.00');
    const secondGroup = winner.body.data.receiptAllocations.find((row:any)=>row.id===winner.body.allocationId);
    const loser = secondGroup.rows[0].invoiceId === b.id ? c : b;
    const overdraw = await review(loser.number,'30.00');
    assert.equal(overdraw.data.differenceAmount,'-10.00'); assert.equal(overdraw.data.bookAvailable,false);
    const actor = await db.invoicePayment.findUniqueOrThrow({where:{id:firstGroup.rows[0].paymentId}});
    await assert.rejects(db.$transaction(async (tx:any) => {
      const proof = {organizationId,recordedBy:actor.recordedBy,requestHash:'a'.repeat(64)};
      const group = await tx.bankReceiptAllocation.create({data:{...proof,entryId,kind:'BOOK',sourceSha256:expectedSourceSha256,reviewFingerprint:'b'.repeat(64),reason:'SQL Test Restbetrag',idempotencyKey:randomUUID()}});
      await tx.invoicePayment.create({data:{...proof,allocationId:group.id,invoiceId:loser.id,kind:'RECEIPT',amount:'30.00',paymentDate:new Date(today),method:'BANK_TRANSFER',reference:'Bankimport LAB-PARTIAL-BANK',note:'SQL Test Restbetrag',idempotencyKey:randomUUID()}});
      await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');
    }), /bank_receipt_allocation_exceeds_bank_remainder/);
    const rest = await review(loser.number,'20.00');
    assert.equal(rest.data.bookingMode,'PARTIAL'); assert.equal(rest.data.ready,true);
    const finished = await request(path+'/allocations','POST',rest.book);
    assert.equal(finished.status,201); assert.equal(finished.body.data.receiptRemainingAmount,'0.00'); assert.equal(finished.body.data.canReviewReceiptAllocation,false);
    await reconciliation('100.00', '0.00');
    process.env[flags[2]] = 'false';
    const reversed = await request(path+`/allocations/${secondGroup.id}/reversals`,'POST',{reason:'Zweiten Teilbetrag aufheben',expectedFingerprint:secondGroup.fingerprint,idempotencyKey:randomUUID(),confirmation:'REVERSE_BANK_RECEIPT_ALLOCATION'});
    assert.equal(reversed.status,201); assert.equal(reversed.body.data.receiptRemainingAmount,'50.00'); assert.equal(reversed.body.data.canReviewReceiptAllocation,false);
    await reconciliation('50.00', '50.00');
    assert.equal(reversed.body.data.receiptAllocations.find((row:any)=>row.id===firstGroup.id).reversed,false);
    assert.equal((await request(`/invoices/${a.id}/payments`)).body.data.balanceAmount,'89.00');
    assert.equal((await request(`/invoices/${loser.id}/payments`)).body.data.balanceAmount,'99.00');
    assert.equal((await request(`/invoices/${secondGroup.rows[0].invoiceId}/payments`)).body.data.balanceAmount,'119.00');
    console.log('PASS: partial bank receipts preserve the remainder, reject concurrent overspend and wrong customer, and restore one group independently.');
  } finally {
    flags.forEach((flag,index) => { if(previous[index]===undefined) delete process.env[flag]; else process.env[flag]=previous[index]; });
  }
}

export async function rehearseBankReceiptAllocation({ db, request, today }: {
  db: any; request: (path: string, method?: string, body?: unknown) => Promise<any>; today: string;
}) {
  const yesterday = new Date(Date.parse(today + 'T00:00:00Z') - 86_400_000).toISOString().slice(0, 10);
  const create = (number: string, customerId = 'customer-company-a') => db.invoice.create({ data: { organizationId: 'company-a', projectId: 'project-company-a', customerId,
    number, issueDate: new Date(yesterday), dueDate: new Date(today), subtotalAmount: '100.00', taxAmount: '19.00', totalAmount: '119.00', status: 'SENT', currency: 'EUR' } });
  const a = await create('RE-SPLIT-A-LAB'), b = await create('RE-SPLIT-B-LAB');
  const otherCustomer = await db.businessPartner.create({ data: { organizationId: 'company-a', number: 'K-SPLIT-OTHER', legalName: 'Anderer Laborkunde', roles: ['CUSTOMER'] } });
  const other = await create('RE-SPLIT-OTHER-LAB', otherCustomer.id);
  const sourceCsv = 'Buchungs-ID;Datum;Name;Verwendungszweck;Betrag;Währung\n' + `LAB-SPLIT-RECEIPT;${today};Laborkunde;${a.number} und ${b.number};110,00;EUR`;
  const expectedSourceSha256 = createHash('sha256').update(sourceCsv).digest('hex');
  const imported = await request('/invoices/bank-statement-imports', 'POST', { accountIban: 'DE89370400440532013000', fileName: 'bank-split-labor.csv', sourceCsv, expectedSourceSha256, confirmation: 'IMPORT_BANK_STATEMENT_FOR_REVIEW', idempotencyKey: randomUUID() });
  assert.equal(imported.status, 201);
  const path = `/invoices/bank-statement-entries/${imported.body.data.entries[0].entryId}/payment-matches`;
  const payload = { expectedSourceSha256, confirmation: 'CHECK_BANK_RECEIPT_ALLOCATION', allocations: [{ invoiceNumber: a.number, amount: '30.00' }, { invoiceNumber: b.number, amount: '80.00' }] };
  const check = (input = payload) => request(path + '/allocation-review', 'POST', input);
  const draftPath = path + '/allocation-draft';
  const counts = () => Promise.all([db.invoicePayment.count(), db.bankPaymentMatchEvent.count()]);
  const before = await counts();
  const previous = process.env.BANK_RECEIPT_ALLOCATION_REVIEW_PILOT_ENABLED;
  const previousBooking = process.env.BANK_RECEIPT_ALLOCATION_BOOKING_PILOT_ENABLED;
  try {
    process.env.BANK_RECEIPT_ALLOCATION_REVIEW_PILOT_ENABLED = 'false';
    process.env.BANK_RECEIPT_ALLOCATION_BOOKING_PILOT_ENABLED = 'false';
    assert.equal((await request(path)).body.data.canReviewReceiptAllocation, false);
    assert.equal((await check()).status, 403);
    assert.equal((await request(draftPath)).status, 403);
    process.env.BANK_RECEIPT_ALLOCATION_REVIEW_PILOT_ENABLED = 'true';
    assert.equal((await request(path)).body.data.canReviewReceiptAllocation, true);
    const result = await check();
    assert.equal(result.status, 200); assert.equal(result.body.data.ready, true); assert.equal(result.body.data.writesPerformed, false); assert.equal(result.body.data.bookAvailable, false);
    assert.deepEqual(result.body.data.rows.map((row: any) => row.outstandingAfterAmount), ['89.00', '39.00']);
    assert.equal((await request(draftPath)).body.data, null);
    const draftInput = async (amount: string, expectedRevision: number | null) => {
      const allocations = [{ ...payload.allocations[0], amount }];
      const checked = (await check({ ...payload, allocations })).body.data;
      assert.equal(checked.canSaveDraft, true); assert.equal(checked.bookAvailable, false);
      return { allocations, expectedRevision, expectedFingerprint: checked.fingerprint, expectedSourceSha256, confirmation: 'SAVE_BANK_RECEIPT_ALLOCATION_DRAFT' };
    };
    const initialDraft = await draftInput('30.00', null);
    const identical = await Promise.all([request(draftPath, 'PUT', initialDraft), request(draftPath, 'PUT', initialDraft)]);
    assert.deepEqual(identical.map(row=>row.status), [200,200]);
    assert.deepEqual(identical[0].body.data, identical[1].body.data); assert.equal(identical[0].body.data.revision, 1);
    const alternatives = await Promise.all([draftInput('28.00', 1), draftInput('29.00', 1)]);
    const concurrentDrafts = await Promise.all(alternatives.map(row => request(draftPath, 'PUT', row)));
    assert.deepEqual(concurrentDrafts.map(row=>row.status).sort(), [200,409]);
    const persisted = (await request(draftPath)).body.data;
    assert.equal(persisted.revision, 2); assert.equal('expectedFingerprint' in persisted, false);
    assert.equal('fingerprint' in persisted, false);
    process.env.BANK_RECEIPT_ALLOCATION_BOOKING_PILOT_ENABLED = 'true';
    const outdatedByDraftOnly = await request(path + '/allocations', 'POST', { ...payload, confirmation: 'BOOK_BANK_RECEIPT_ALLOCATION',
      expectedFingerprint: result.body.data.fingerprint, idempotencyKey: randomUUID(), reason: 'Bankoriginal und Verteilung geprüft' });
    assert.equal(outdatedByDraftOnly.body.error, 'bank_receipt_allocation_stale');
    process.env.BANK_RECEIPT_ALLOCATION_BOOKING_PILOT_ENABLED = 'false';
    const staleDraft = await draftInput('30.00', 2);
    assert.equal((await check({ ...payload, expectedSourceSha256: 'b'.repeat(64) })).status, 409);
    assert.equal((await check({ ...payload, allocations: [payload.allocations[0], { invoiceNumber: 'UNBEKANNT', amount: '80.00' }] })).status, 404);
    assert.equal((await check({ ...payload, allocations: [payload.allocations[0], { invoiceNumber: other.number, amount: '80.00' }] })).body.data.blockedReason, 'different_customers');
    assert.equal((await check({ ...payload, allocations: [payload.allocations[0], { invoiceNumber: b.number, amount: '79.99' }] })).body.data.differenceAmount, '0.01');
    assert.deepEqual(await counts(), before);
    console.log('PASS: partial draft stores only editable rows, one revision on retry, concurrent updates conflict, and a changed draft invalidates an older booking preview.');
    const saved = await request(`/invoices/${a.id}/payments`, 'POST', { paymentDate: yesterday, amount: '30.00', method: 'BANK_TRANSFER', reference: 'Ähnlicher Eingang im Test', idempotencyKey: randomUUID(), confirmation: 'RECORD_MANUAL_PAYMENT' });
    assert.equal(saved.status, 201);
    assert.equal((await request(draftPath, 'PUT', staleDraft)).body.error, 'bank_receipt_allocation_stale');
    const updated = (await check()).body.data;
    assert.notEqual(updated.fingerprint, result.body.data.fingerprint);
    assert.equal(updated.ready, false); assert.equal(updated.rows[0].blockedReason, 'near_date_receipt');
    assert.deepEqual(await counts(), [before[0] + 1, before[1]]);
    console.log('PASS: incoming bank split review, exact cents, customer separation, stale source refusal, changed ledger, and zero writes from previews.');

    const book = { ...payload, reason: 'Bankoriginal und Verteilung geprüft', expectedFingerprint: result.body.data.fingerprint, idempotencyKey: randomUUID(), confirmation: 'BOOK_BANK_RECEIPT_ALLOCATION' };
    assert.equal((await request(path + '/allocations', 'POST', book)).status, 403);
    process.env.BANK_RECEIPT_ALLOCATION_BOOKING_PILOT_ENABLED = 'true';
    assert.equal((await request(path + '/allocations', 'POST', book)).body.error, 'bank_receipt_allocation_stale');
    const reverseManual = { reason: 'Testeingang vor der Sammelbuchung aufheben', idempotencyKey: randomUUID(), confirmation: 'REVERSE_MANUAL_PAYMENT' };
    assert.equal((await request(`/invoices/${a.id}/payments/${saved.body.entryId}/reversals`, 'POST', reverseManual)).status, 201);
    assert.equal((await request(`/invoices/${b.id}/payments`, 'POST', { paymentDate: yesterday, amount: '39.00', method: 'CASH', reference: 'Synthetische Barzahlung', idempotencyKey: randomUUID(), confirmation: 'RECORD_MANUAL_PAYMENT' })).status, 201);
    const current = (await check()).body.data;
    assert.equal(current.bookAvailable, true);
    assert.deepEqual(current.rows.map((row: any) => row.outstandingAfterAmount), ['89.00', '0.00']);
    const approved = { ...book, expectedFingerprint: current.fingerprint };
    const entryId = imported.body.data.entries[0].entryId;
    const actor = await db.invoicePayment.findUniqueOrThrow({where:{id:saved.body.entryId}});
    const groupCount = await db.bankReceiptAllocation.count();
    const ledgerBefore = await counts();
    await assert.rejects(db.$transaction(async (tx: any) => {
      await tx.bankReceiptAllocation.create({data:{organizationId:'company-a',entryId,kind:'BOOK',sourceSha256:expectedSourceSha256,reviewFingerprint:current.fingerprint,
        reason:book.reason,idempotencyKey:randomUUID(),requestHash:'a'.repeat(64),recordedBy:actor.recordedBy}});
      await tx.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');
    }), /bank_receipt_allocation_incomplete/);
    await db.$executeRawUnsafe(`CREATE FUNCTION lab_fail_second_split() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF NEW."allocationId" IS NOT NULL AND NEW."kind"='RECEIPT' AND NEW."amount"=80.00 THEN RAISE EXCEPTION 'lab_failure'; END IF;
      RETURN NEW; END $$`);
    await db.$executeRawUnsafe('CREATE TRIGGER "LabFailSecondSplit" BEFORE INSERT ON "InvoicePayment" FOR EACH ROW EXECUTE FUNCTION lab_fail_second_split()');
    try { assert.equal((await request(path + '/allocations', 'POST', approved)).status, 503); }
    finally { await db.$executeRawUnsafe('DROP TRIGGER "LabFailSecondSplit" ON "InvoicePayment"'); await db.$executeRawUnsafe('DROP FUNCTION lab_fail_second_split()'); }
    assert.deepEqual(await counts(), ledgerBefore); assert.equal(await db.bankReceiptAllocation.count(), groupCount);
    assert.deepEqual((await request(draftPath)).body.data, persisted);
    const parallel = await Promise.all([request(path + '/allocations', 'POST', approved), request(path + '/allocations', 'POST', approved)]);
    assert.deepEqual(parallel.map(row=>row.status).sort(), [200,201]);
    const group = parallel[0].body.data.receiptAllocations[0];
    assert.equal(parallel[0].body.allocationId, parallel[1].body.allocationId); assert.equal(parallel[0].body.data.activeReceiptAllocationId, group.id);
    assert.equal(parallel[0].body.data.canCreateReceipt, false); assert.equal(await db.bankReceiptAllocation.count(), groupCount+1);
    assert.equal(await db.bankReceiptAllocationDraft.count({ where: { organizationId: 'company-a', entryId } }), 0);
    assert.deepEqual(await counts(), [ledgerBefore[0]+2, ledgerBefore[1]]);
    const full = (await request(`/invoices/${b.id}/payments`)).body.data;
    assert.equal(full.status,'PAID'); assert.equal(full.balanceAmount,'0.00');
    const paymentId = group.rows.find((row:any)=>row.invoiceId===b.id).paymentId;
    assert.equal(full.entries.find((row:any)=>row.id===paymentId).allocation.id, group.id);
    assert.equal((await request(`/invoices/${b.id}/payments/${paymentId}/reversals`, 'POST', {...reverseManual,idempotencyKey:randomUUID()})).body.error,'invoice_payment_reverse_allocation_together');
    assert.equal((await request(path+'/allocations','POST',{...approved,idempotencyKey:randomUUID()})).status,409);
    process.env.BANK_RECEIPT_ALLOCATION_BOOKING_PILOT_ENABLED = 'false';
    process.env.BANK_RECEIPT_ALLOCATION_REVIEW_PILOT_ENABLED = 'false';
    const reversal = { reason:'Sammelzahlung im Labor aufheben',expectedFingerprint:group.fingerprint,idempotencyKey:randomUUID(),confirmation:'REVERSE_BANK_RECEIPT_ALLOCATION' };
    const undone = await request(path+`/allocations/${group.id}/reversals`,'POST',reversal);
    assert.equal(undone.status,201); assert.equal(undone.body.data.activeReceiptAllocationId,null);
    assert.equal(undone.body.data.receiptAllocations[0].reversal.id,undone.body.allocationId);
    assert.equal((await request(path+`/allocations/${group.id}/reversals`,'POST',reversal)).status,200);
    assert.equal((await request(path+'/allocations','POST',approved)).status,200);
    assert.deepEqual(await counts(),[ledgerBefore[0]+4,ledgerBefore[1]]);
    const reopened=(await request(`/invoices/${b.id}/payments`)).body.data;
    assert.equal(reopened.balanceAmount,'80.00'); assert.notEqual(reopened.status,'PAID');
    assert.equal(reopened.entries.find((row:any)=>row.reversalOfId===paymentId).allocation.id,group.id);
    console.log('PASS: incoming collective booking and reversal, rollback after second row fails, duplicate replay, ledger and paid status, booking disabled, and reversal with both switches off.');
  } finally {
    if (previous === undefined) delete process.env.BANK_RECEIPT_ALLOCATION_REVIEW_PILOT_ENABLED;
    else process.env.BANK_RECEIPT_ALLOCATION_REVIEW_PILOT_ENABLED = previous;
    if (previousBooking === undefined) delete process.env.BANK_RECEIPT_ALLOCATION_BOOKING_PILOT_ENABLED;
    else process.env.BANK_RECEIPT_ALLOCATION_BOOKING_PILOT_ENABLED = previousBooking;
  }
}

export async function rehearseNearDateBankReceipt({ db, request, today }: {
  db: any; request: (path: string, method?: string, body?: unknown) => Promise<any>; today: string;
}) {
  const yesterday = new Date(Date.parse(today + 'T00:00:00Z') - 86_400_000).toISOString().slice(0, 10);
  const invoice = await db.invoice.create({ data: { organizationId: 'company-a', projectId: 'project-company-a', customerId: 'customer-company-a', number: 'RE-BANK-NEAR-DATE-LAB', issueDate: new Date(yesterday), dueDate: new Date(today), subtotalAmount: '100.00', taxAmount: '19.00', totalAmount: '119.00', status: 'SENT', currency: 'EUR' } });
  const sourceCsv = 'Buchungs-ID;Datum;Name;Verwendungszweck;Betrag;Währung\n' + `LAB-NEAR-DATE;${today};Laborkunde;${invoice.number};30,00;EUR`;
  const hash = createHash('sha256').update(sourceCsv).digest('hex');
  const imported = await request('/invoices/bank-statement-imports', 'POST', { accountIban: 'DE89370400440532013000', fileName: 'bank-near-date-labor.csv', sourceCsv, expectedSourceSha256: hash, confirmation: 'IMPORT_BANK_STATEMENT_FOR_REVIEW', idempotencyKey: randomUUID() });
  assert.equal(imported.status, 201);
  const path = `/invoices/bank-statement-entries/${imported.body.data.entries[0].entryId}/payment-matches`;
  const targetPath = path + '/receipt-target?invoiceNumber=' + invoice.number;
  const paymentPath = `/invoices/${invoice.id}/payments`;
  const recordManual = (reference: string) => request(paymentPath, 'POST', { paymentDate: yesterday, amount: '30.00', method: 'BANK_TRANSFER', reference, idempotencyKey: randomUUID(), confirmation: 'RECORD_MANUAL_PAYMENT' });
  assert.equal((await request(targetPath)).body.data.nearDateReview, null);
  const oldPayment = await recordManual('Überweisung erster Eintrag');
  assert.equal(oldPayment.status, 201);
  const before = (await request(paymentPath)).body.data;
  const review = (await request(targetPath)).body.data.nearDateReview;
  assert.deepEqual(review.receipts, [{ id: oldPayment.body.entryId, paymentDate: yesterday, reference: 'Überweisung erster Eintrag' }]);
  assert.equal((await request(path)).body.data.candidates.length, 0);
  assert.equal((await request(path, 'POST', { invoiceId: invoice.id, paymentId: oldPayment.body.entryId, reason: 'Datumsabweichung im Labor', idempotencyKey: randomUUID(), confirmation: 'LINK_EXISTING_BANK_RECEIPT' })).status, 409);
  const filteredPath = path + '?invoiceNumber=' + invoice.number;
  const dateLink = { invoiceId: invoice.id, paymentId: oldPayment.body.entryId, reason: 'Kontoauszug und Zahlungsbezug geprüft', idempotencyKey: randomUUID(), confirmation: 'LINK_EXISTING_BANK_RECEIPT', reviewedPaymentDate: yesterday };
  const previousPilot = process.env.BANK_RECEIPT_DATE_MATCH_PILOT_ENABLED;
  try {
    process.env.BANK_RECEIPT_DATE_MATCH_PILOT_ENABLED = 'false';
    assert.equal((await request(filteredPath)).body.data.candidates.length, 0);
    assert.equal((await request(path, 'POST', dateLink)).status, 409);
    process.env.BANK_RECEIPT_DATE_MATCH_PILOT_ENABLED = 'true';
    assert.equal((await request(path)).body.data.candidates.length, 0);
    const candidates = (await request(filteredPath)).body.data.candidates;
    assert.deepEqual(candidates.map((row: any) => [row.paymentId, row.paymentDate]), [[oldPayment.body.entryId, yesterday]]);
    assert.equal((await request(path, 'POST', { ...dateLink, reviewedPaymentDate: today })).status, 409);
    const payment = await db.invoicePayment.findUniqueOrThrow({where:{id:oldPayment.body.entryId}});
    await assert.rejects(db.bankPaymentMatchEvent.create({data:{organizationId:'company-a',entryId:imported.body.data.entries[0].entryId,invoiceId:invoice.id,paymentId:payment.id,kind:'LINK',invoiceNumber:invoice.number,customerName:'Laborkunde company-a',paymentReference:payment.reference,reason:'Direkter SQL Versuch',recordedBy:payment.recordedBy,idempotencyKey:randomUUID(),requestHash:'a'.repeat(64)}}), /bank_match_date_review_invalid/);
    const linked = await Promise.all([request(path, 'POST', dateLink), request(path, 'POST', dateLink)]);
    assert.deepEqual(linked.map(result => result.status).sort(), [200, 201]);
    const active = linked[0].body.data.events[0];
    assert.equal(active.reviewedPaymentDate, yesterday);
    assert.deepEqual((await request(paymentPath)).body.data, before);
    process.env.BANK_RECEIPT_DATE_MATCH_PILOT_ENABLED = 'false';
    assert.equal((await request(path)).body.data.activeMatchId, active.id);
    const removed = await request(path + `/${active.id}/reversals`, 'POST', { reason: 'Zuordnung im Labor aufheben', idempotencyKey: randomUUID(), confirmation: 'UNLINK_BANK_RECEIPT' });
    assert.equal(removed.status, 201);
    assert.equal(removed.body.data.activeMatchId, null);
    assert.equal(removed.body.data.events.find((row: any) => row.kind === 'UNLINK').reviewedPaymentDate, yesterday);
    assert.deepEqual((await request(paymentPath)).body.data, before);
  } finally {
    if (previousPilot === undefined) delete process.env.BANK_RECEIPT_DATE_MATCH_PILOT_ENABLED;
    else process.env.BANK_RECEIPT_DATE_MATCH_PILOT_ENABLED = previousPilot;
  }
  const operation = { invoiceId: invoice.id, reason: 'Zwei eigene Eingänge im Bankoriginal geprüft', idempotencyKey: randomUUID(), expectedBalanceAmount: '89.00', expectedSourceSha256: hash, confirmation: 'RECORD_AND_LINK_BANK_RECEIPT' };
  assert.equal((await request(path + '/receipts', 'POST', operation)).body.error, 'bank_receipt_near_date_review_changed');
  assert.deepEqual((await request(paymentPath)).body.data, before);
  const corrected = await request(paymentPath + `/${oldPayment.body.entryId}/reversals`, 'POST', { reason: 'Falschen Bezug korrigieren', idempotencyKey: randomUUID(), confirmation: 'REVERSE_MANUAL_PAYMENT' });
  assert.equal(corrected.status, 201);
  assert.equal((await recordManual('Überweisung richtiger Beleg')).status, 201);
  const stale = await request(path + '/receipts', 'POST', { ...operation, reviewedNearDateFingerprint: review.fingerprint });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.error, 'bank_receipt_near_date_review_changed');
  const current = (await request(targetPath)).body.data;
  assert.equal(current.balanceAmount, '89.00');
  const approved = { ...operation, reviewedNearDateFingerprint: current.nearDateReview.fingerprint };
  const results = await Promise.all([request(path + '/receipts', 'POST', approved), request(path + '/receipts', 'POST', approved)]);
  assert.deepEqual(results.map(result => result.status).sort(), [200, 201]);
  assert.equal(results[0].body.entryId, results[1].body.entryId);
  assert.equal(results[0].body.payment.balanceAmount, '59.00');
  console.log('PASS: near-date matching pilot, explicit review in API and SQL, replay and unlink with pilot off; nearby duplicate warning, stale review refusal and one confirmed payment.');
}
