import { apiClient } from '@/services/apiClient';
import { getBankEntrySource, getBankImport, getBankImportReconciliation, importBankStatement, listBankImports, previewBankStatement, validateBankImport, validateBankPreview } from './bankStatementApi';
import { bankEntrySourceFixture, bankImportFixture, bankPreviewFixture, bankSourceFixture } from './bankStatementApi.fixture';
import { bookCamtCustomerReceipt, bookCamtSupplierPayment, checkCamtSupplierDiscount, saveCamtDetailDecision, validateCamtDetailReview, type CamtDetailScope } from './bankCamtDetailApi';
jest.mock('@/services/apiClient', () => ({ apiClient: { get: jest.fn(), post: jest.fn() } }));
beforeEach(() => jest.clearAllMocks());
it('binds current reconciliation amounts to the original import and every entry', async () => {
  const saved = bankImportFixture();
  const row = { entryId: 'entry-1', confirmedAmount: '0.04', remainingAmount: '0.06' };
  const data = { schemaVersion: 1, organizationId: saved.organizationId, importId: saved.id, sourceSha256: saved.sourceSha256, rows: [row] };
  const get = jest.mocked(apiClient.get);
  get.mockResolvedValueOnce({ data });
  await expect(getBankImportReconciliation(saved)).resolves.toEqual([row]);
  expect(get).toHaveBeenLastCalledWith('/invoices/bank-statement-imports/import-1/reconciliation', { signal: undefined, retries: 0 });
  for (const patch of [
    { organizationId: 'other' }, { sourceSha256: 'b'.repeat(64) }, { rows: [] },
    { rows: [{ ...row, entryId: 'another' }] }, { rows: [{ ...row, remainingAmount: '0.07' }] },
    { rows: [{ ...row, confirmedAmount: '-0.01', remainingAmount: '0.11' }] },
  ]) {
    get.mockResolvedValueOnce({ data: { ...data, ...patch } });
    await expect(getBankImportReconciliation(saved)).rejects.toThrow('bank_response_invalid');
  }
});
it('loads only the selected booking and CAMT detail and checks signed amounts and the company', async () => {
  const data = bankEntrySourceFixture();
  const selection = { entryId: data.entryId, bookingId: data.bookingId, bookingDate: data.bookingDate, detailNumber: 2 };
  const get = jest.mocked(apiClient.get);
  get.mockResolvedValueOnce({ data });
  await expect(getBankEntrySource('company-a', selection)).resolves.toEqual(data);
  expect(get).toHaveBeenLastCalledWith('/invoices/bank-statement-entries/bank-entry-1/source', { params: { detailNumber: 2 }, retries: 0 });
  for (const patch of [
    { organizationId: 'company-b' }, { entryId: 'other' }, { bookingDate: '2026-03-16' },
    { detail: null }, { detail: { ...data.detail, number: 1 } }, { detail: { ...data.detail, amount: '116.62' } },
    { detail: { ...data.detail, amount: '-136.63' } }, { accountSuffix: 'DE89370400440532013000' },
  ]) {
    get.mockResolvedValueOnce({ data: { ...data, ...patch } });
    await expect(getBankEntrySource('company-a', selection)).rejects.toThrow('bank_response_invalid');
  }
});
it('reconciles exact signed cents and rejects foreign company, incomplete rows and invented totals', () => {
  const value = bankPreviewFixture(); expect(validateBankPreview(value, 'org-a')).toEqual(value);
  for (const patch of [{ organizationId: 'org-b' }, { creditsAmount: '0.11' }, { debitsAmount: '0.01' }, { rowCount: 2 }, { newCount: 0 }, { entries: [{ ...value.entries[0], amount: '0.001' }] }, { entries: [{ ...value.entries[0], currency: 'USD' }] }, { entries: [{ ...value.entries[0], bookingDate: '2026-02-30' }] }, { entries: [{ ...value.entries[0], duplicate: true }] }]) expect(() => validateBankPreview({ ...value, ...patch }, 'org-a')).toThrow('bank_response_invalid');
  const huge = '9999999999999999.99'; expect(validateBankPreview({ ...value, creditsAmount: huge, entries: [{ ...value.entries[0], amount: huge }] }, 'org-a').creditsAmount).toBe(huge);
});
it('requires stored IDs and provenance; a different requested import cannot masquerade as the selected one', () => {
  expect(validateBankImport(bankImportFixture(), 'org-a', 'import-1').id).toBe('import-1');
  expect(() => validateBankImport(bankPreviewFixture(), 'org-a')).toThrow();
  expect(() => validateBankImport(bankImportFixture(), 'org-a', 'other')).toThrow();
});
it('sends explicit hash-bound, idempotent imports without automatic write retries', async () => {
  (apiClient.post as jest.Mock).mockResolvedValueOnce({ data: bankPreviewFixture() }).mockResolvedValueOnce({ data: bankImportFixture(), replayed: false });
  const preview = await previewBankStatement('org-a', bankSourceFixture);
  await importBankStatement('org-a', bankSourceFixture, preview.sourceSha256, 'stable-key');
  expect(apiClient.post).toHaveBeenLastCalledWith('/invoices/bank-statement-imports', { ...bankSourceFixture, idempotencyKey: 'stable-key', expectedSourceSha256: preview.sourceSha256, confirmation: 'IMPORT_BANK_STATEMENT_FOR_REVIEW' }, { retries: 0 });
  (apiClient.post as jest.Mock).mockResolvedValueOnce({ data: { ...bankImportFixture(), sourceSha256: 'c'.repeat(64) }, replayed: true });
  await expect(importBankStatement('org-a', bankSourceFixture, preview.sourceSha256, 'stable-key')).rejects.toThrow();
});
it('validates selected account, pagination, metadata-only history and requested detail', async () => {
  (apiClient.post as jest.Mock).mockResolvedValue({ data: { ...bankPreviewFixture(), accountIban: 'DE12500105170648489890' } });
  await expect(previewBankStatement('org-a', bankSourceFixture)).rejects.toThrow();
  (apiClient.get as jest.Mock).mockResolvedValueOnce({ data: { schemaVersion: 1, organizationId: 'org-a', page: 0, total: 1, imports: [bankImportFixture()] } });
  expect((await listBankImports('org-a')).total).toBe(1);
  (apiClient.get as jest.Mock).mockResolvedValueOnce({ data: { schemaVersion: 1, organizationId: 'org-a', page: 0, total: 21, imports: [bankImportFixture()] } }); await expect(listBankImports('org-a')).rejects.toThrow();
  (apiClient.get as jest.Mock).mockResolvedValueOnce({ data: bankImportFixture() }); expect((await getBankImport('org-a', 'import-1')).entries[0].entryId).toBe('entry-1');
});
it('never accepts a silent fallback or a different CSV profile in preview or import replay', async () => {
  const profile = { id: 'profile-id', name: 'Labor', sha256: 'c'.repeat(64) }; const input = { ...bankSourceFixture, profileId: profile.id, expectedProfileSha256: profile.sha256 };
  (apiClient.post as jest.Mock).mockResolvedValueOnce({ data: { ...bankPreviewFixture(), profile } }); expect((await previewBankStatement('org-a', input)).profile).toEqual(profile);
  for (const wrong of [null, { ...profile, id: 'other' }, { ...profile, sha256: 'd'.repeat(64) }]) {
    (apiClient.post as jest.Mock).mockResolvedValueOnce({ data: { ...bankPreviewFixture(), profile: wrong } }); await expect(previewBankStatement('org-a', input)).rejects.toThrow();
    (apiClient.post as jest.Mock).mockResolvedValueOnce({ data: { ...bankImportFixture(), profile: wrong }, replayed: true }); await expect(importBankStatement('org-a', input, bankPreviewFixture().sourceSha256, 'key')).rejects.toThrow();
  }
  expect(() => validateBankPreview({ ...bankPreviewFixture(), profile: undefined }, 'org-a')).toThrow();
});

it('binds the CAMT preview and save to an explicit XML format and its original hash', async () => {
  const input = { accountIban: bankSourceFixture.accountIban, fileName: 'konto.xml', sourceXml: '\uFEFF<Document/>' };
  const data = { ...bankImportFixture(), sourceFormat: 'CAMT_053' as const, fileName: input.fileName };
  const post = jest.mocked(apiClient.post);
  post.mockResolvedValueOnce({ data }).mockResolvedValueOnce({ data, replayed: false });
  const result = await previewBankStatement('org-a', input);
  expect(result.sourceFormat).toBe('CAMT_053');
  await expect(importBankStatement('org-a', input, result.sourceSha256, 'stable-camt')).resolves.toEqual({ data, replayed: false });
  expect(post).toHaveBeenLastCalledWith('/invoices/bank-statement-imports', { ...input, expectedSourceSha256: result.sourceSha256, idempotencyKey: 'stable-camt', confirmation: 'IMPORT_BANK_STATEMENT_FOR_REVIEW' }, { retries: 0 });
  for (const patch of [{ sourceFormat: 'CSV' }, { sourceFormat: undefined }, { profile: { id: 'csv', name: 'CSV', sha256: 'c'.repeat(64) } }]) {
    post.mockResolvedValueOnce({ data: { ...data, ...patch } });
    await expect(previewBankStatement('org-a', input)).rejects.toThrow('bank_response_invalid');
  }
});

it('validates batch details independently of the signed bank movement totals', () => {
  const fixture = bankPreviewFixture();
  const batch = {
    detailStatus: 'complete', transactionCount: 2,
    details: [{ amount: '-10.00', name: 'Stahl', purpose: 'RE-20' }, { amount: '-20.00', name: 'Lack', purpose: 'RE-21' }],
  };
  const row = { ...fixture.entries[0], amount: '-30.00' };
  const base = { ...fixture, sourceFormat: 'CAMT_053', fileName: 'konto.xml', creditsAmount: '0.00', debitsAmount: '-30.00' };
  const preview = (camtBatch: unknown) => ({ ...base, entries: [{ ...row, camtBatch }] });
  expect(validateBankPreview(preview(batch), 'org-a').debitsAmount).toBe('-30.00');
  expect(validateBankPreview(preview({ detailStatus: 'aggregate', transactionCount: 34, details: [] }), 'org-a').rowCount).toBe(1);
  expect(validateBankPreview(preview({ ...batch, detailStatus: 'partial', details: [{ ...batch.details[0], amount: null }] }), 'org-a').rowCount).toBe(1);
  for (const invalid of [
    { ...batch, transactionCount: 1 }, { ...batch, transactionCount: null }, { ...batch, detailStatus: 'aggregate' },
    { ...batch, details: [{ ...batch.details[0], amount: '10.00' }, batch.details[1]] },
    { ...batch, details: [{ ...batch.details[0], amount: '-9.99' }, batch.details[1]] },
  ]) expect(() => validateBankPreview(preview(invalid), 'org-a')).toThrow('bank_response_invalid');
  expect(() => validateBankPreview({ ...preview(batch), sourceFormat: 'CSV', fileName: 'konto.csv' }, 'org-a')).toThrow('bank_response_invalid');
});

it('binds a CAMT association response to the selected source row, revision and document', async () => {
  const scope: CamtDetailScope = { organizationId: 'org-a', entryId: 'entry-1', detailNumber: 2, contentSha256: 'a'.repeat(64), documentType: 'CUSTOMER' };
  const link = { id: 'link-1', revision: 1, kind: 'LINK', documentId: 'invoice-1', invoiceNumber: 'RE-1', partyName: 'Baupartner',
    reason: 'Beleg geprüft', recordedBy: 'manager-id', createdAt: '2026-11-12T09:00:00Z' };
  const data = { schemaVersion: 1, ...scope, revision: 1, candidates: [], candidatesTruncated: false, history: [link] };
  expect(validateCamtDetailReview(data, scope)).toEqual(data);
  expect(() => validateCamtDetailReview({ ...data, detailNumber: 1 }, scope)).toThrow('bank_camt_detail_response_invalid');
  expect(() => validateCamtDetailReview({ ...data, documentType: 'SUPPLIER' }, scope)).toThrow('bank_camt_detail_response_invalid');
  expect(() => validateCamtDetailReview({ ...data, revision: 2, history: [
    { ...link, id: 'unlink-1', revision: 2, kind: 'UNLINK', documentId: 'wrong' }, link,
  ] }, scope)).toThrow('bank_camt_detail_response_invalid');
  const decision = { confirmation: 'LINK_CAMT_DETAIL' as const, documentId: 'invoice-1', expectedTargetSha256: 'b'.repeat(64), reason: link.reason };
  jest.mocked(apiClient.post).mockResolvedValueOnce({ data }).mockResolvedValueOnce({ data: { ...data, history: [{ ...link, documentId: 'wrong' }] } });
  await expect(saveCamtDetailDecision(scope, 0, decision)).resolves.toEqual(data);
  expect(apiClient.post).toHaveBeenLastCalledWith('/invoices/bank-statement-entries/entry-1/camt-details/2/links',
    { ...decision, expectedRevision: 0, expectedContentSha256: scope.contentSha256 }, { retries: 0 });
  await expect(saveCamtDetailDecision(scope, 0, decision)).rejects.toThrow('bank_camt_detail_response_invalid');
});

it('requires a reviewed open balance and checks the saved CAMT payment response', async () => {
  const scope: CamtDetailScope = { organizationId: 'org-a', entryId: 'entry-1', detailNumber: 1, contentSha256: 'a'.repeat(64), documentType: 'CUSTOMER' };
  const review = {
    linkId: 'link-1', invoiceId: 'invoice-1', amount: '25.00', bookingDate: '2026-11-12', balanceAmount: '50.00', balanceAfterAmount: '25.00',
    fingerprint: 'c'.repeat(64), blockedReason: null, activePaymentId: null, canReverse: false,
  };
  const data = { schemaVersion: 1, ...scope, revision: 1, candidates: [], candidatesTruncated: false, history: [
    { id: 'link-1', revision: 1, kind: 'LINK', documentId: 'invoice-1', invoiceNumber: 'RE-1', partyName: 'Baupartner',
      reason: 'Beleg geprüft', recordedBy: 'manager-id', createdAt: '2026-11-12T09:00:00Z' },
  ] };
  expect(() => validateCamtDetailReview({ ...data, receiptReview: { ...review, balanceAfterAmount: '24.99' } }, scope)).toThrow('bank_camt_detail_response_invalid');
  const booked = { ...data, receiptReview: { ...review, balanceAmount: '25.00', balanceAfterAmount: null,
    fingerprint: null, blockedReason: 'already_recorded', activePaymentId: 'receipt-1', canReverse: true } };
  jest.mocked(apiClient.post).mockResolvedValueOnce({ data: booked, replayed: false })
    .mockResolvedValueOnce({ data: { ...booked, receiptReview: { ...booked.receiptReview, balanceAmount: '0.00' } }, replayed: false });
  await expect(bookCamtCustomerReceipt(scope, review, 'Umsatz geprüft', 'unique-key')).resolves.toEqual(booked);
  expect(apiClient.post).toHaveBeenLastCalledWith('/invoices/bank-statement-entries/entry-1/camt-details/1/receipts', {
    confirmation: 'BOOK_CAMT_CUSTOMER_RECEIPT', linkId: review.linkId, fingerprint: review.fingerprint, reason: 'Umsatz geprüft', idempotencyKey: 'unique-key',
  }, { retries: 0 });
  await expect(bookCamtCustomerReceipt(scope, review, 'Umsatz geprüft', 'unique-key')).rejects.toThrow('bank_camt_detail_response_invalid');
});

it('accepts a supplier CAMT booking only for the reviewed detail and full payable amount', async () => {
  const scope: CamtDetailScope = { organizationId: 'org-a', entryId: 'entry-1', detailNumber: 2, contentSha256: 'a'.repeat(64), documentType: 'SUPPLIER' };
  const supplierReview = { linkId: 'link-1', invoiceId: 'invoice-1', amount: '119.00', bookingId: 'BATCH-1', bookingDate: '2026-11-12',
    payableAmount: '119.00', blockedReason: null, fingerprint: 'c'.repeat(64), activePaymentId: null, canReverse: false };
  const data = { schemaVersion: 1, ...scope, revision: 1, candidates: [], candidatesTruncated: false, history: [
    { id: 'link-1', revision: 1, kind: 'LINK', documentId: 'invoice-1', invoiceNumber: 'ER-1', partyName: 'Stahlhandel',
      reason: 'Beleg geprüft', recordedBy: 'manager-id', createdAt: '2026-11-12T09:00:00Z' },
  ] };
  expect(() => validateCamtDetailReview({ ...data, supplierReview: { ...supplierReview, payableAmount: '118.99' } }, scope)).toThrow('bank_camt_detail_response_invalid');
  const paid = { ...data, supplierReview: { ...supplierReview, blockedReason: 'already_recorded', fingerprint: null, activePaymentId: 'supplier-pay-1', canReverse: true } };
  jest.mocked(apiClient.post).mockResolvedValueOnce({ data: paid, replayed: false })
    .mockResolvedValueOnce({ data: { ...paid, supplierReview: { ...paid.supplierReview, bookingId: 'BATCH-2' } }, replayed: false });
  await expect(bookCamtSupplierPayment(scope, supplierReview, 'Umsatz geprüft', 'unique-key')).resolves.toEqual(paid);
  expect(apiClient.post).toHaveBeenLastCalledWith('/invoices/bank-statement-entries/entry-1/camt-details/2/supplier-payments', {
    confirmation: 'BOOK_CAMT_SUPPLIER_PAYMENT', linkId: 'link-1', fingerprint: supplierReview.fingerprint, reason: 'Umsatz geprüft', idempotencyKey: 'unique-key',
  }, { retries: 0 });
  await expect(bookCamtSupplierPayment(scope, supplierReview, 'Umsatz geprüft', 'unique-key')).rejects.toThrow('bank_camt_detail_response_invalid');
});

it('validates cent-exact supplier partial and discount balances before and after booking', async () => {
  const scope: CamtDetailScope = { organizationId: 'org-a', entryId: 'entry-1', detailNumber: 2, contentSha256: 'a'.repeat(64), documentType: 'SUPPLIER' };
  const partial = { linkId: 'link-1', invoiceId: 'invoice-1', amount: '116.62', bookingId: 'BATCH-1', bookingDate: '2026-11-12', payableAmount: '119.00',
    openAmount: '119.00', openAfterAmount: '2.38', blockedReason: null, fingerprint: 'c'.repeat(64), activePaymentId: null, activeAllocationId: null, canReverse: false };
  const data = { schemaVersion: 1, ...scope, revision: 1, candidates: [], candidatesTruncated: false, history: [
    { id: 'link-1', revision: 1, kind: 'LINK', documentId: 'invoice-1', invoiceNumber: 'ER-1', partyName: 'Stahlhandel',
      reason: 'Beleg geprüft', recordedBy: 'manager-id', createdAt: '2026-11-12T09:00:00Z' },
  ], supplierReview: partial };
  expect(validateCamtDetailReview(data, scope)).toEqual(data);
  expect(() => validateCamtDetailReview({ ...data, supplierReview: { ...partial, openAfterAmount: '2.39' } }, scope)).toThrow('bank_camt_detail_response_invalid');
  const terms = { percent: '2.00', baseAmount: '119.00', deadline: '2026-11-12', confirmedOnOriginal: true as const };
  const discount = { terms, status: 'matches' as const, discountAmount: '2.38', expectedPayment: '116.62', difference: '0.00' };
  const reviewed = { ...data, supplierReview: { ...partial, discount, openAfterAmount: '0.00', fingerprint: 'd'.repeat(64) } };
  const paid = { ...data, supplierReview: { ...partial, openAmount: '0.00', openAfterAmount: null, fingerprint: null, blockedReason: 'already_recorded',
    bookedDiscountAmount: '2.38', activeAllocationId: 'alloc-1', canReverse: true } };
  jest.mocked(apiClient.post).mockResolvedValueOnce({ data: reviewed })
    .mockResolvedValueOnce({ data: paid, replayed: false })
    .mockResolvedValueOnce({ data: { ...paid, supplierReview: { ...paid.supplierReview, bookedDiscountAmount: '2.39' } }, replayed: false });
  await expect(checkCamtSupplierDiscount(scope, partial, terms)).resolves.toEqual(reviewed);
  await expect(bookCamtSupplierPayment(scope, reviewed.supplierReview, 'Umsatz geprüft', 'unique-key')).resolves.toEqual(paid);
  expect(apiClient.post).toHaveBeenLastCalledWith('/invoices/bank-statement-entries/entry-1/camt-details/2/supplier-payments', {
    confirmation: 'BOOK_CAMT_SUPPLIER_PAYMENT', linkId: 'link-1', fingerprint: reviewed.supplierReview.fingerprint, reason: 'Umsatz geprüft', idempotencyKey: 'unique-key', discount: terms,
  }, { retries: 0 });
  await expect(bookCamtSupplierPayment(scope, reviewed.supplierReview, 'Umsatz geprüft', 'unique-key')).rejects.toThrow('bank_camt_detail_response_invalid');
});
