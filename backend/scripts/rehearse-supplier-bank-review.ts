import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';

export async function rehearseSupplierBankReview({ db, request, today, user, other, admin, foreignAdmin }: {
  db: any; request: (path: string, method?: string, body?: unknown, token?: string) => Promise<any>; today: string; user: string; other: string; admin?: string; foreignAdmin?: string;
}) {
  const createSupplier = async (organizationId: string, code: string, name: string) => {
    const partner = await db.businessPartner.create({ data: { organizationId, number: code, legalName: name, roles: ['SUPPLIER'] } });
    const supplier = await db.supplier.create({ data: { organizationId, businessPartnerId: partner.id, code, name } });
    const order = await db.purchaseOrder.create({ data: { organizationId, supplierId: supplier.id, number: `PO-${code}` } });
    return { organizationId, supplierId: supplier.id, purchaseOrderId: order.id };
  };
  const supplier = await createSupplier('company-a', 'LAB-BANK-SUP', 'Werkstoff GmbH');
  const differentSupplier = await createSupplier('company-a', 'LAB-BANK-ALT', 'Andere GmbH');
  const foreign = await createSupplier('company-b', 'LAB-BANK-SUP', 'Werkstoff GmbH');
  const invoice = (scope: typeof supplier, number: string, invoiceNumber: string, status = 'APPROVED', currency = 'EUR') => db.supplierInvoice.create({ data: {
    ...scope, number, invoiceNumber, status, currency, invoiceDate: new Date(today), dueDate: new Date(today), netAmount: '100.00', ...(status === 'PAID' ? { paidAt: new Date(today) } : {}),
  } });
  const expected = await invoice(supplier, 'ER-BANK-1', 'RE-42');
  const paid = await invoice(supplier, 'ER-BANK-2', 'RE-43', 'PAID');
  await invoice(supplier, 'ER-BANK-3', 'RE-420');
  await invoice(supplier, 'ER-BANK-4', 'RE_%42');
  await invoice(supplier, 'ER-BANK-5', 'RE-A42');
  await invoice(supplier, 'ER-BANK-6', 'RE-44', 'PENDING_REVIEW');
  await invoice(supplier, 'ER-BANK-7', 'RE-45', 'APPROVED', 'USD');
  const otherSupplierInvoice = await invoice(differentSupplier, 'ER-BANK-8', 'RE-42');
  const foreignInvoice = await invoice(foreign, 'ER-BANK-1', 'RE-42');
  const content = Buffer.from('synthetic supplier original');
  await db.supplierInvoiceOriginal.create({ data: { organizationId: 'company-a', supplierInvoiceId: expected.id, fileName: 'lieferant-original.pdf', mimeType: 'application/pdf',
    byteSize: content.length, sha256: createHash('sha256').update(content).digest('hex'), content, createdBy: 'bank-lab' } });
  const sourceCsv = 'Buchungs-ID;Datum;Name;Verwendungszweck;Betrag;Währung\n'
    + `SUP-BANK-A;${today};Werkstoff GmbH;Rechnungen RE-42 und RE-43 RE-44 RE-45;-119,00;EUR\n`
    + `SUP-BANK-B;${today};Werkstoff GmbH;Rechnung RE-42;119,00;EUR`;
  const hash = createHash('sha256').update(sourceCsv).digest('hex');
  const imported = await request('/invoices/bank-statement-imports','POST',{accountIban:'DE89370400440532013000',fileName:'supplier-bank-lab.csv',sourceCsv,expectedSourceSha256:hash,
    confirmation:'IMPORT_BANK_STATEMENT_FOR_REVIEW',idempotencyKey:randomUUID()});
  assert.equal(imported.status,201);
  const [outgoing,incoming] = imported.body.data.entries.map((row:any)=>row.entryId);
  const path = (id:string) => `/invoices/bank-statement-entries/${id}/supplier-invoice-review`;
  const snapshot = () => db.supplierInvoice.findMany({ where: { organizationId:'company-a' }, orderBy: { id:'asc' } });
  const before = await snapshot();
  const automatic = await request(path(outgoing));
  assert.equal(automatic.status,200); assert.equal(automatic.cacheControl,'private, no-store');
  assert.equal(automatic.body.data.entry.amount,'-119.00'); assert.equal(automatic.body.data.entry.sourceSha256,hash);
  const suggestions = automatic.body.data.candidates;
  assert.equal(suggestions.length,3);
  assert.equal(suggestions.find((row:any)=>row.id===expected.id).netAmount,'100.00');
  assert.equal(suggestions.find((row:any)=>row.id===expected.id).originalAvailable,true);
  assert.equal(suggestions.find((row:any)=>row.id===expected.id).recipientMatches,true);
  assert.equal(suggestions.find((row:any)=>row.id===paid.id).status,'PAID');
  assert.equal(suggestions.every((row:any)=>row.referenceInPurpose && !('grossAmount' in row)),true);
  const documentPath = `/invoices/management-report/documents/supplier_invoice/${expected.id}`;
  const document = await request(documentPath);
  assert.equal(document.status,200);
  assert.equal(document.body.data.grossAmount,null);
  assert.equal(document.body.data.original.fileName,'lieferant-original.pdf');
  const download = await request(documentPath + '/original');
  assert.equal(download.status,200); assert.equal(download.cacheControl,'private, no-store');
  assert.deepEqual(download.original,content);
  assert.equal((await request(documentPath + '/original','GET',undefined,other)).status,404);
  const filter = await request(path(outgoing)+'?invoiceNumber='+encodeURIComponent('RE_%42'));
  assert.deepEqual(filter.body.data.candidates.map((row:any)=>row.invoiceNumber),['RE_%42']);
  const paired = await request(path(outgoing)+'?invoiceNumber=re-42&supplierName='+encodeURIComponent('Werkstoff GmbH'));
  assert.deepEqual(paired.body.data.candidates.map((row:any)=>row.id),[expected.id]);
  assert.equal((await request(path(outgoing)+'?invoiceNumber=RE-44')).body.data.candidates.length,0);
  assert.equal((await request(path(outgoing)+'?invoiceNumber=RE-42&invoiceNumber=RE-43')).status,400);
  assert.equal((await request(path(outgoing),'GET',undefined,user)).status,403);
  assert.equal((await request(path(outgoing),'GET',undefined,other)).status,404);
  assert.equal((await request(path(incoming))).status,409);

  const confirmationPath = documentPath + '/payable-confirmation';
  const originalSha256 = createHash('sha256').update(content).digest('hex');
  const initial = { amount: '120.00', originalSha256, expectedRevision: 0, confirmation: 'CONFIRM_PAYABLE_FROM_ORIGINAL' };
  const confirm = (payload: unknown, token?: string) => request(confirmationPath, 'POST', payload, token);
  assert.equal(document.body.data.payableConfirmation, null);
  assert.equal(document.body.data.canConfirmPayable, true);
  assert.equal((await confirm(initial, user)).status, 403);
  assert.equal((await confirm(initial, other)).status, 404);
  assert.equal((await confirm({ ...initial, originalSha256: 'b'.repeat(64) })).status, 409);
  assert.equal((await confirm({ ...initial, amount: '120.001' })).status, 400);
  const first = await confirm(initial);
  assert.equal(first.status, 201);
  const retry = await confirm(initial);
  assert.equal(retry.status, 200); assert.deepEqual(retry.body.data, first.body.data);
  assert.equal((await request(path(outgoing))).body.data.candidates.find((row:any) => row.id === expected.id).payableAmount, '120.00');

  const correction = { ...initial, expectedRevision: 1, amount: '119.00', reason: 'Zahlbetrag im Original erneut verglichen' };
  assert.equal((await confirm({ ...correction, reason: undefined })).status, 400);
  const concurrent = await Promise.all([confirm(correction), confirm({ ...correction, amount: '121.00' })]);
  assert.deepEqual(concurrent.map(row => row.status).sort(), [201, 409]);
  const winner = concurrent.find(row => row.status === 201).body.data.confirmation;
  assert.equal(winner.revision, 2);
  assert.equal((await confirm(initial)).status, 409);
  const after = await request(documentPath);
  assert.deepEqual(after.body.data.payableConfirmation, winner);
  assert.equal(after.body.data.netAmount, '100.00'); assert.equal(after.body.data.grossAmount, null);
  assert.equal((await request(path(outgoing))).body.data.candidates.find((row:any) => row.id === expected.id).payableAmount, winner.amount);
  const where = { organizationId: 'company-a', supplierInvoiceId: expected.id };
  assert.deepEqual((await db.supplierInvoicePayableConfirmation.findMany({ where, orderBy: { revision: 'asc' } })).map((row:any) => [row.revision, row.amount.toFixed(2)]), [[1, '120.00'], [2, winner.amount]]);
  await assert.rejects(db.supplierInvoicePayableConfirmation.deleteMany({ where }), /supplier_invoice_payable_immutable/);
  assert.deepEqual(await snapshot(),before);
  console.log('PASS: supplier bank review, byte-exact original, payable confirmation and correction, safe replay and concurrent write protection, tenant and role isolation, unchanged invoice amounts and status.');

  const second = await invoice(supplier, 'ER-BANK-9', 'RE-46');
  const secondOriginal = Buffer.from('second synthetic supplier original');
  const secondHash = createHash('sha256').update(secondOriginal).digest('hex');
  await db.supplierInvoiceOriginal.create({ data: { organizationId: 'company-a', supplierInvoiceId: second.id, fileName: 'zweite-rechnung.pdf', mimeType: 'application/pdf',
    byteSize: secondOriginal.length, sha256: secondHash, content: secondOriginal, createdBy: 'bank-lab' } });
  const secondConfirmation = `/invoices/management-report/documents/supplier_invoice/${second.id}/payable-confirmation`;
  assert.equal((await request(secondConfirmation, 'POST', { ...initial, amount: '39.00', originalSha256: secondHash })).status, 201);
  const checkPath = path(outgoing) + '/allocation-review';
  const checkInput = { confirmation: 'CHECK_SUPPLIER_BANK_ALLOCATION', expectedSourceSha256: hash, allocations: [{ invoiceId: expected.id, amount: '100.00' }, { invoiceId: second.id, amount: '19.00' }] };
  const check = (allocations: { invoiceId: string; amount: string }[]) => request(checkPath, 'POST', { ...checkInput, allocations });
  const beforeReview = await snapshot();
  const paymentsBefore = await db.supplierBankPayment.count();
  const split = await request(checkPath, 'POST', checkInput);
  assert.equal(split.status, 200); assert.equal(split.cacheControl, 'private, no-store');
  assert.equal(split.body.data.bankDifference, '0.00'); assert.equal(split.body.data.allocatedAmount, '119.00');
  assert.deepEqual(split.body.data.rows.map((row: any) => [row.invoiceId, row.openAfterAmount, row.issue]),
    [[expected.id, winner.amount === '119.00' ? '19.00' : '21.00', null], [second.id, '20.00', null]]);
  const partial = (await check([{ invoiceId: expected.id, amount: '110.00' }])).body.data;
  assert.equal(partial.bankDifference, '9.00');
  const over = (await check([{ invoiceId: expected.id, amount: '122.00' }])).body.data;
  assert.equal(over.bankDifference, '-3.00'); assert.equal(over.rows[0].issue, 'exceeds_open');
  const mixed = (await check([{ invoiceId: expected.id, amount: '100.00' }, { invoiceId: otherSupplierInvoice.id, amount: '19.00' }])).body.data;
  assert.equal(mixed.sameSupplier, false); assert.equal(mixed.openAfterAmount, null); assert.equal(mixed.rows[1].issue, 'original_missing');
  const paidReview = (await check([{ invoiceId: paid.id, amount: '100.00' }])).body.data;
  assert.equal(paidReview.rows[0].issue, 'already_paid'); assert.equal(paidReview.rows[0].openAmount, '0.00');
  assert.equal((await check([{ invoiceId: foreignInvoice.id, amount: '19.00' }])).status, 404);
  assert.equal((await check([checkInput.allocations[0], checkInput.allocations[0]])).status, 400);
  assert.equal((await request(checkPath, 'POST', checkInput, user)).status, 403);
  assert.equal((await request(checkPath, 'POST', checkInput, other)).status, 404);
  assert.equal((await request(path(incoming) + '/allocation-review', 'POST', checkInput)).status, 409);
  assert.equal((await request(checkPath, 'POST', { ...checkInput, expectedSourceSha256: 'c'.repeat(64) })).status, 409);
  const discountTerms = { percent: '2.00', baseAmount: '100.00', deadline: today, confirmedOnOriginal: true };
  const discounted = winner.amount === '119.00' ? '117.00' : '119.00';
  const discountShares = [{ invoiceId: expected.id, amount: discounted, discount: discountTerms },
    ...(discounted === '117.00' ? [{ invoiceId: second.id, amount: '2.00' }] : [])];
  const discountPreview = await request(checkPath, 'POST', { ...checkInput, allocations: discountShares });
  assert.equal(discountPreview.status, 200); assert.equal(discountPreview.body.data.bankDifference, '0.00');
  assert.equal(discountPreview.body.data.bookAvailable, false);
  assert.deepEqual(discountPreview.body.data.rows[0].discount, { terms: discountTerms, status: 'matches', discountAmount: '2.00', expectedPayment: discounted, difference: '0.00' });
  assert.equal(discountPreview.body.data.rows[0].openAfterAmount, '2.00');
  assert.equal((await request(checkPath, 'POST', { ...checkInput, allocations: [{ ...discountShares[0], discount: { ...discountTerms, confirmedOnOriginal: false } }] })).status, 400);
  assert.deepEqual(await snapshot(), beforeReview);
  assert.equal(await db.supplierBankPayment.count(), paymentsBefore);
  console.log('PASS: read-only supplier split review, exact cent totals, remainder, over-allocation, payment status, supplier/tenant isolation and original binding.');

  if (!admin || !foreignAdmin) return;
  let reviewed = winner;
  if (winner.amount !== '119.00') {
    const updated = await confirm({ ...correction, expectedRevision: winner.revision });
    assert.equal(updated.status, 201);
    reviewed = updated.body.data.confirmation;
  }
  const paymentPath = `/invoices/bank-statement-entries/${outgoing}/supplier-payments`;
  const booking = { invoiceId: expected.id, invoiceVersion: expected.version, payableRevision: reviewed.revision, sourceSha256: hash,
    idempotencyKey: randomUUID(), confirmation: 'BOOK_SUPPLIER_BANK_PAYMENT' };
  const submit = (payload: unknown, token = admin) => request(paymentPath, 'POST', payload, token);
  assert.equal((await request(paymentPath, 'POST', booking)).status, 403);
  assert.equal((await submit(booking)).body.error, 'procurement_write_rollout_not_active');
  const now = new Date();
  await db.procurementImportReceipt.create({ data: { organizationId: 'company-a', schemaVersion: 1, sourceHash: 'a'.repeat(64), purchaseOrderCount: 0, goodsReceiptCount: 0,
    supplierInvoiceCount: 0, importedBy: 'bank-lab', rolloutAuthorizedAt: now, rolloutAuthorizedBy: 'bank-lab', writeAuthorizedAt: now, writeAuthorizedBy: 'bank-lab' } });
  const discountedAfterCorrection = [{ ...discountShares[0], amount: '117.00' }, { invoiceId: second.id, amount: '2.00' }];
  const adminDiscount = await request(checkPath, 'POST', { ...checkInput, allocations: discountedAfterCorrection }, admin);
  assert.equal(adminDiscount.body.data.bookAvailable, false);
  assert.equal(adminDiscount.body.data.rows[0].discount.status, 'matches');
  assert.equal((await request(checkPath, 'POST', { ...checkInput, allocations: discountedAfterCorrection, discountBooking: true }, admin)).body.data.bookAvailable, true);
  const allocationBooking = { expectedSourceSha256: hash, expectedFingerprint: adminDiscount.body.data.fingerprint, idempotencyKey: randomUUID(), confirmation: 'BOOK_SUPPLIER_BANK_ALLOCATION' };
  assert.equal((await request(path(outgoing) + '/allocations', 'POST', { ...allocationBooking, allocations: discountedAfterCorrection }, admin)).status, 400);
  assert.equal((await request(path(outgoing) + '/allocations', 'POST', { ...allocationBooking,
    allocations: discountedAfterCorrection.map(({ invoiceId, amount }) => ({ invoiceId, amount })) }, admin)).status, 409);
  const eligible = (await request(path(outgoing), 'GET', undefined, admin)).body.data.candidates.find((row:any) => row.id === expected.id);
  assert.deepEqual(eligible.bookingReview, { invoiceVersion: expected.version, payableRevision: reviewed.revision });
  assert.equal((await submit({ ...booking, payableRevision: reviewed.revision - 1 })).body.error, 'supplier_bank_payment_evidence_changed');
  assert.equal((await submit({ ...booking, sourceSha256: 'c'.repeat(64) })).body.error, 'supplier_bank_payment_evidence_changed');
  assert.equal((await submit({ ...booking, invoiceId: paid.id })).status, 409);
  const competing = { ...booking, idempotencyKey: randomUUID() };
  const paidTogether = await Promise.all([submit(booking), submit(competing)]);
  assert.deepEqual(paidTogether.map(row => row.status).sort(), [201, 409]);
  const firstRequestWon = paidTogether[0].status === 201;
  const payment = paidTogether.find(row => row.status === 201).body.data;
  const history = (await request(path(outgoing), 'GET', undefined, admin)).body.data;
  assert.deepEqual(history.payments, [payment]);
  assert.equal(history.canReversePayment, true);
  assert.equal(history.candidates.some((row:any) => row.bookingReview), false);
  assert.equal((await request(checkPath, 'POST', checkInput)).status, 409);
  const booked = await request(documentPath);
  assert.equal(booked.body.data.status, 'PAID');
  assert.deepEqual(booked.body.data.supplierPayments, [payment]);
  assert.equal(payment.amount, '119.00'); assert.equal(payment.paymentDate, today); assert.equal(payment.reversal, null);
  const refundPath = `/invoices/bank-statement-entries/${outgoing}/refund-matches`;
  const refund = (await request(refundPath)).body.data;
  assert.equal(refund.occupiedBySupplierPayment, true); assert.equal(refund.canLink, false);
  const storedPayment = await db.supplierBankPayment.findUniqueOrThrow({ where: { id: payment.id } });
  await assert.rejects(db.bankRefundAllocation.create({ data: { organizationId: 'company-a', entryId: outgoing, kind: 'BOOK', reason: 'Labor Gegenprobe',
    idempotencyKey: randomUUID(), sourceSha256: hash, reviewFingerprint: hash, requestHash: hash, recordedBy: storedPayment.bookedBy } }), /supplier_bank_payment_entry_occupied/);
  await assert.rejects(db.supplierBankPayment.delete({ where: { id: payment.id } }), /supplier_bank_payment_immutable/);
  assert.deepEqual((await submit(firstRequestWon ? booking : competing)).body, { organizationId: 'company-a', data: payment, replayed: true });

  await db.procurementImportReceipt.update({ where: { organizationId: 'company-a' }, data: { writeRevokedAt: new Date(), writeRevokedBy: 'bank-lab' } });
  const reversePath = `${paymentPath}/${payment.id}/reversals`;
  const reversal = { idempotencyKey: randomUUID(), reason: 'Zuordnung im Labor aufgehoben', confirmation: 'REVERSE_SUPPLIER_BANK_PAYMENT' };
  assert.equal((await request(reversePath, 'POST', reversal, foreignAdmin)).status, 404);
  assert.equal((await request(reversePath, 'POST', reversal)).status, 403);
  assert.equal((await request(reversePath, 'POST', { ...reversal, reason: ' ' }, admin)).status, 400);
  const reversed = await request(reversePath, 'POST', reversal, admin);
  assert.equal(reversed.status, 201); assert.equal(reversed.body.data.reversal.reason, reversal.reason);
  assert.deepEqual((await request(reversePath, 'POST', reversal, admin)).body.data, reversed.body.data);
  assert.equal((await request(reversePath, 'POST', { ...reversal, idempotencyKey: randomUUID() }, admin)).status, 409);
  assert.equal((await request(refundPath)).body.data.occupiedBySupplierPayment, false);
  const reopened = await request(documentPath);
  assert.equal(reopened.body.data.status, 'APPROVED');
  assert.deepEqual(reopened.body.data.supplierPayments, [reversed.body.data]);
  assert.equal(reopened.body.data.netAmount, '100.00'); assert.equal(reopened.body.data.payableConfirmation.amount, '119.00');
  const finalInvoice = await db.supplierInvoice.findUniqueOrThrow({ where: { id: expected.id } });
  assert.equal(finalInvoice.paidAt, null); assert.equal(finalInvoice.version, expected.version + 2);
  console.log('PASS: supplier payment booking and reversal, admin and rollout, stale evidence, concurrent submission, refund exclusion and histories.');

  await db.procurementImportReceipt.update({ where: { organizationId: 'company-a' }, data: { writeRevokedAt: null, writeRevokedBy: null } });
  const splitCsv = 'Buchungs-ID;Datum;Name;Verwendungszweck;Betrag;Währung\n'
    + `SUP-SPLIT-A;${today};Werkstoff GmbH;RE-42 und RE-46;-119,00;EUR\n`
    + `SUP-SPLIT-B;${today};Werkstoff GmbH;RE-42 und RE-46;-39,00;EUR`;
  const splitHash = createHash('sha256').update(splitCsv).digest('hex');
  const splitImport = await request('/invoices/bank-statement-imports', 'POST', { accountIban: 'DE89370400440532013000', fileName: 'supplier-allocation-lab.csv', sourceCsv: splitCsv,
    expectedSourceSha256: splitHash, confirmation: 'IMPORT_BANK_STATEMENT_FOR_REVIEW', idempotencyKey: randomUUID() });
  assert.equal(splitImport.status, 201);
  const [initialEntry, balanceEntry] = splitImport.body.data.entries.map((row:any) => row.entryId);
  const allocationsFor = (a: string, b: string) => [{ invoiceId: expected.id, amount: a }, { invoiceId: second.id, amount: b }];
  const splitReview = (id: string, allocations: ReturnType<typeof allocationsFor>, token = admin) => request(path(id) + '/allocation-review', 'POST',
    { allocations, expectedSourceSha256: splitHash, confirmation: 'CHECK_SUPPLIER_BANK_ALLOCATION' }, token);
  const prepare = (allocations: ReturnType<typeof allocationsFor>, fingerprint: string) => ({ allocations, expectedSourceSha256: splitHash,
    expectedFingerprint: fingerprint, idempotencyKey: randomUUID(), confirmation: 'BOOK_SUPPLIER_BANK_ALLOCATION' });
  const bookGroup = (entryId: string, payload: unknown, token = admin) => request(path(entryId) + '/allocations', 'POST', payload, token);
  const firstShares = allocationsFor('100.00', '19.00');
  const finalShares = allocationsFor('19.00', '20.00');
  const oldBalancePreview = (await splitReview(balanceEntry, finalShares)).body.data;
  const splitPreview = (await splitReview(initialEntry, firstShares)).body.data;
  assert.equal(splitPreview.bookAvailable, true);
  const adminActor = await db.user.findFirstOrThrow({ where: { organizationId: 'company-a', role: 'ADMIN', status: 'ACTIVE' } });
  await assert.rejects(db.supplierBankAllocation.create({ data: { organizationId: 'company-a', entryId: initialEntry, amount: '119.00', sourceSha256: splitHash,
    fingerprint: splitPreview.fingerprint, bookedBy: adminActor.id, bookingKey: randomUUID() } }), /supplier_bank_allocation_total_invalid/);
  assert.equal((await splitReview(initialEntry, firstShares, other)).status, 404);
  const firstGroupBody = prepare(firstShares, splitPreview.fingerprint);
  assert.equal((await request(path(initialEntry) + '/allocations', 'POST', firstGroupBody)).status, 403);
  const simultaneous = await Promise.all([bookGroup(initialEntry, firstGroupBody), bookGroup(initialEntry, firstGroupBody)]);
  assert.deepEqual(simultaneous.map(row => row.status).sort(), [200, 201]);
  const firstGroup = simultaneous[0].body.data;
  assert.deepEqual(simultaneous[1].body.data, firstGroup);
  const afterPartial = (await request(documentPath)).body.data;
  assert.equal(afterPartial.status, 'APPROVED'); assert.equal(afterPartial.supplierOpenAmount, '19.00');
  assert.equal(afterPartial.canConfirmPayable, false);
  assert.deepEqual(afterPartial.supplierAllocations, [firstGroup]);
  await assert.rejects(db.supplierInvoice.update({ where: { id: expected.id }, data: { status: 'PAID', paidAt: new Date() } }), /supplier_bank_allocation_balance_mismatch/);
  assert.equal((await request(`/invoices/bank-statement-entries/${initialEntry}/refund-matches`)).body.data.occupiedBySupplierPayment, true);
  assert.equal((await bookGroup(balanceEntry, prepare(finalShares, oldBalancePreview.fingerprint))).status, 409);
  const current = (await splitReview(balanceEntry, finalShares)).body.data;
  assert.equal(current.bookAvailable, true); assert.equal(current.openAfterAmount, '0.00');
  const sharesAfterPartial = [{ ...finalShares[0], discount: discountTerms }, finalShares[1]];
  const discountAfterPartial = await splitReview(balanceEntry, sharesAfterPartial);
  assert.equal(discountAfterPartial.body.data.rows[0].discount.status, 'previous_payment');
  const secondGroup = await bookGroup(balanceEntry, prepare(finalShares, current.fingerprint));
  assert.equal(secondGroup.status, 201);
  const settled = (await request(documentPath)).body.data;
  assert.equal(settled.status, 'PAID'); assert.equal(settled.supplierOpenAmount, '0.00');
  assert.equal(settled.supplierAllocations.length, 2);
  const undoPath = `${path(initialEntry)}/allocations/${firstGroup.id}/reversals`;
  const undo = { confirmation: 'REVERSE_SUPPLIER_BANK_PAYMENT', reason: 'Verteilung im Labor korrigiert', idempotencyKey: randomUUID() };
  assert.equal((await request(undoPath, 'POST', undo, foreignAdmin)).status, 404);
  const undone = await request(undoPath, 'POST', undo, admin);
  assert.equal(undone.status, 201); assert.equal(undone.body.data.reversal.reason, undo.reason);
  assert.equal((await request(undoPath, 'POST', undo, admin)).status, 200);
  const recalculated = (await request(documentPath)).body.data;
  assert.equal(recalculated.status, 'APPROVED'); assert.equal(recalculated.supplierOpenAmount, '100.00');
  assert.equal(recalculated.supplierAllocations.filter((row:any) => !row.reversal).length, 1);
  assert.equal((await request(secondConfirmation.replace('/payable-confirmation', ''))).body.data.supplierOpenAmount, '19.00');
  console.log('PASS: supplier allocation booking and reversal, concurrent replay, stale preview, actual remaining balances, complete settlement and history.');

  const discountInvoice = await invoice(supplier, 'ER-BANK-10', 'RE-47');
  const yesterday = new Date(Date.parse(today + 'T00:00:00Z') - 86_400_000);
  await db.supplierInvoice.update({ where: { id: discountInvoice.id }, data: { invoiceDate: yesterday } });
  const discountOriginal = Buffer.from('synthetic supplier original with discount terms');
  const discountOriginalHash = createHash('sha256').update(discountOriginal).digest('hex');
  await db.supplierInvoiceOriginal.create({ data: { organizationId: 'company-a', supplierInvoiceId: discountInvoice.id, fileName: 'lieferantenrechnung-mit-skonto.pdf',
    mimeType: 'application/pdf', byteSize: discountOriginal.length, sha256: discountOriginalHash, content: discountOriginal, createdBy: 'bank-lab' } });
  const discountDocument = `/invoices/management-report/documents/supplier_invoice/${discountInvoice.id}`;
  assert.equal((await request(discountDocument + '/payable-confirmation', 'POST', { ...initial, amount: '119.00', originalSha256: discountOriginalHash })).status, 201);
  const discountCsv = `Buchungs-ID;Datum;Name;Verwendungszweck;Betrag;Währung\nSUP-BANK-SKONTO;${today};Werkstoff GmbH;RE-47;-116,62;EUR`;
  const discountHash = createHash('sha256').update(discountCsv).digest('hex');
  const discountImport = await request('/invoices/bank-statement-imports', 'POST', { accountIban: 'DE89370400440532013000', fileName: 'supplier-discount-booking-lab.csv',
    sourceCsv: discountCsv, expectedSourceSha256: discountHash, confirmation: 'IMPORT_BANK_STATEMENT_FOR_REVIEW', idempotencyKey: randomUUID() });
  assert.equal(discountImport.status, 201);
  const discountEntry = discountImport.body.data.entries[0].entryId;
  const eligibleTerms = { ...discountTerms, baseAmount: '119.00' };
  const singleDiscount = [{ invoiceId: discountInvoice.id, amount: '116.62', discount: eligibleTerms }];
  const checkDiscount = { confirmation: 'CHECK_SUPPLIER_BANK_ALLOCATION', expectedSourceSha256: discountHash, discountBooking: true, allocations: singleDiscount };
  const exactDiscount = (await request(path(discountEntry) + '/allocation-review', 'POST', checkDiscount, admin)).body.data;
  assert.equal(exactDiscount.bookAvailable, true);
  const expired = (await request(path(discountEntry) + '/allocation-review', 'POST', { ...checkDiscount, allocations: [{ ...singleDiscount[0], discount: { ...eligibleTerms,
    deadline: yesterday.toISOString().slice(0, 10) } }] }, admin)).body.data;
  assert.equal(expired.bookAvailable, false); assert.equal(expired.rows[0].discount.status, 'expired');
  assert.equal((await request(path(discountEntry) + '/allocation-review', 'POST', checkDiscount)).body.data.bookAvailable, false);

  await assert.rejects(db.$transaction(async (tx: any) => {
    const header = await tx.supplierBankAllocation.create({ data: { organizationId: 'company-a', entryId: discountEntry, amount: '116.62', sourceSha256: discountHash,
      fingerprint: exactDiscount.fingerprint, bookedBy: adminActor.id, bookingKey: randomUUID() } });
    await tx.supplierBankAllocationLine.create({ data: { organizationId: 'company-a', allocationId: header.id, supplierInvoiceId: discountInvoice.id, payableRevision: 1,
      amount: '116.62', discountAmount: '2.37', discountPercent: '2.00', discountBase: '119.00', discountDeadline: new Date(today) } });
  }), /supplier_bank_discount_evidence_invalid/);
  const discountBooking = { confirmation: 'BOOK_SUPPLIER_BANK_ALLOCATION_WITH_DISCOUNT', expectedSourceSha256: discountHash, expectedFingerprint: exactDiscount.fingerprint,
    idempotencyKey: randomUUID(), allocations: singleDiscount };
  assert.equal((await bookGroup(discountEntry, { ...discountBooking, expectedFingerprint: expired.fingerprint })).status, 409);
  const discountResult = await Promise.all([bookGroup(discountEntry, discountBooking), bookGroup(discountEntry, discountBooking)]);
  assert.deepEqual(discountResult.map(row => row.status).sort(), [200, 201]);
  const discountGroup = discountResult[0].body.data;
  assert.deepEqual(discountResult[1].body.data, discountGroup);
  assert.equal(discountGroup.amount, '116.62');
  assert.deepEqual(discountGroup.lines[0].discount, { amount: '2.38', percent: '2.00', baseAmount: '119.00', deadline: today });
  assert.equal((await bookGroup(discountEntry, { ...discountBooking, allocations: [{ ...singleDiscount[0], discount: { ...eligibleTerms, percent: '3.00' } }] })).status, 409);
  const discountSettled = (await request(discountDocument)).body.data;
  assert.equal(discountSettled.status, 'PAID'); assert.equal(discountSettled.supplierOpenAmount, '0.00'); assert.equal(discountSettled.netAmount, '100.00');
  assert.deepEqual(discountSettled.supplierAllocations, [discountGroup]);
  const discountUndo = await request(`${path(discountEntry)}/allocations/${discountGroup.id}/reversals`, 'POST', { ...undo, idempotencyKey: randomUUID() }, admin);
  assert.equal(discountUndo.status, 201);
  const discountReopened = (await request(discountDocument)).body.data;
  assert.equal(discountReopened.supplierOpenAmount, '119.00'); assert.equal(discountReopened.status, 'APPROVED');
  assert.deepEqual(discountReopened.supplierAllocations[0].lines[0].discount, discountGroup.lines[0].discount);
  console.log('PASS: supplier discount booked and reversed with exact cash total and separate evidence, date and amount guards, safe replay and unchanged invoice net.');
}
