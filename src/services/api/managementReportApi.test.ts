import { apiClient } from '@/services/apiClient';
import { confirmSupplierPayable, getManagementReport, getManagementEvidence, getManagementDocument, getManagementBankEvidence } from './managementReportApi';
import { managementReportFixture, managementDocumentFixture, managementBankPaymentFixture, managementBankEvidenceFixture } from './managementReport.fixture';
import { formatReportMoney } from '@/domain/reportMoney';
jest.mock('@/services/apiClient', () => ({ apiClient: { get: jest.fn(), post: jest.fn() } }));
const get = apiClient.get as jest.Mock;
const evidenceFixture = () => ({ schemaVersion: 1, source: 'central_documents', organizationId: 'company-a', year: 2026, month: 3, kind: 'billed', dueBucket: null as string | null, basis: 'net', currency: 'EUR', asOfDate: '2026-10-03', generatedAt: '2026-10-03T12:00:00Z', page: 0, pageSize: 50, totalCount: 1, totalAmount: '10.01', rows: [{ id: 'r1', number: 'R-1', reference: null, partnerName: 'Kunde', date: '2026-03-01', dueDate: '2026-04-01', status: 'PAID', amount: '10.01' }] });
beforeEach(() => get.mockReset());
it('accepts an explained transfer without interpreting it as additional customer cash',async()=>{
  const value={...managementDocumentFixture('invoice'),status:'SENT',grossAmount:'357.00',netAmount:'300.00',taxAmount:'57.00',balanceAmount:'0.00',receivedAmount:'120.00',transferToFinal:{invoiceId:'final-1',number:'RE-FINAL-1',amount:'237.00'}};
  get.mockResolvedValueOnce({data:value});
  await expect(getManagementDocument('invoice',value.id)).resolves.toEqual(value);
  for(const patch of [{amount:'236.99'},{invoiceId:value.id},{number:''}]){
    get.mockResolvedValueOnce({data:{...value,transferToFinal:{...value.transferToFinal,...patch}}});
    await expect(getManagementDocument('invoice',value.id)).rejects.toThrow('management_document_invalid');
  }
});
it('ties payment evidence to the company, date window and actual discount totals', async () => {
  const data = managementBankEvidenceFixture();
  const query = { year: 2026, month: 3, period: 'current' as const, kind: 'supplierDiscounts' as const, page: 0 };
  get.mockResolvedValueOnce({ data });
  await expect(getManagementBankEvidence(query, 'company-a')).resolves.toEqual(data);
  expect(get).toHaveBeenLastCalledWith('/invoices/management-report/bank-payments', { params: query, retries: 0 });
  for (const patch of [
    { organizationId: 'company-b' }, { totalAmount: '116.62' }, { through: '2026-04-01' }, { period: 'previous' },
    { rows: [{ ...data.rows[0], discountAmount: '0.00' }] }, { rows: [{ ...data.rows[0], bookingDate: '2026-04-01' }] },
  ]) {
    get.mockResolvedValueOnce({ data: { ...data, ...patch } });
    await expect(getManagementBankEvidence(query, 'company-a')).rejects.toThrow('management_bank_evidence_invalid');
  }
});
it('checks bank month identities, cutoff and exact annual totals independently of document figures', async () => {
  const report = managementReportFixture();
  const bankPayments = managementBankPaymentFixture();
  const data = { ...report, bankPayments };
  get.mockResolvedValueOnce({ data });
  await expect(getManagementReport(2026)).resolves.toEqual(data);
  const future = bankPayments.months.map((row, index) => index === 11 ? { ...row, customerReceipts: '1.00' } : row);
  for (const patch of [
    { yearTotals: { ...bankPayments.yearTotals, supplierPayments: '119.00' } },
    { months: bankPayments.months.slice(1) },
    { previousMonths: bankPayments.months },
    { months: future, yearTotals: { ...bankPayments.yearTotals, customerReceipts: '1621.25' } },
  ]) {
    get.mockResolvedValueOnce({ data: { ...data, bankPayments: { ...bankPayments, ...patch } } });
    await expect(getManagementReport(2026)).rejects.toThrow('management_report_invalid');
  }
});
it('accepts explicit customer credits and rejects partial or contradictory refund totals',async()=>{
  const report=managementReportFixture();
  get.mockResolvedValue({data:{...report,customerCredits:{grossAmount:'119.00',count:1}}});
  expect((await getManagementReport(2026)).customerCredits).toEqual({grossAmount:'119.00',count:1});
  for(const customerCredits of [{grossAmount:'119.00'},{grossAmount:'-1.00',count:1},{grossAmount:'0.00',count:1},{grossAmount:'119.00',count:0}]){
    get.mockResolvedValue({data:{...report,customerCredits}});
    await expect(getManagementReport(2026)).rejects.toThrow('management_report_invalid');
  }
});
it('shows a paid cancellation credit only when it matches the preserved receipt balance',async()=>{
  const data={...managementDocumentFixture(),status:'CANCELLED',cancellationBooked:true,grossAmount:'119.00',
    balanceAmount:'0.00',receivedAmount:'19.00',refundDueAmount:'19.00'};
  get.mockResolvedValue({data});
  expect((await getManagementDocument('invoice','r1')).refundDueAmount).toBe('19.00');
  for(const patch of [{refundDueAmount:undefined},{refundDueAmount:'20.00'},{cancellationBooked:undefined},{receivedAmount:'120.00',refundDueAmount:'120.00'}]){
    get.mockResolvedValue({data:{...data,...patch}});
    await expect(getManagementDocument('invoice','r1')).rejects.toThrow('management_document_invalid');
  }
});
it('reconciles refund evidence to the original claim without changing the original receipt balance',async()=>{
  const data={...managementDocumentFixture(),status:'CANCELLED',cancellationBooked:true,grossAmount:'119.00',balanceAmount:'0.00',receivedAmount:'19.00',refundDueAmount:'19.00',refundedAmount:'5.00',outstandingRefundAmount:'14.00'};
  get.mockResolvedValue({data});expect((await getManagementDocument('invoice','r1')).outstandingRefundAmount).toBe('14.00');
  for(const patch of [{refundedAmount:'6.00'},{outstandingRefundAmount:'-1.00'},{refundedAmount:undefined},{cancellationBooked:undefined}]){
    get.mockResolvedValue({data:{...data,...patch}});await expect(getManagementDocument('invoice','r1')).rejects.toThrow('management_document_invalid');
  }
});

it.each(['invoice', 'supplier_invoice'] as const)('validates %s details without inventing missing gross values', async type => {
  const data = managementDocumentFixture(type); get.mockResolvedValue({ data });
  expect(await getManagementDocument(type, 'r1')).toEqual(data);
  expect(get).toHaveBeenCalledWith(`/invoices/management-report/documents/${type}/r1`, { retries: 0 });
});
it('accepts a payable confirmation only for the submitted tenant, invoice, original, amount and revision', async () => {
  const signal = new AbortController().signal;
  const input = { amount: '119.00', expectedRevision: 0, originalSha256: 'a'.repeat(64) };
  const confirmation = { amount: input.amount, revision: 1, confirmedAt: '2026-10-03T12:00:00.000Z', reason: null };
  const data = { organizationId: 'company-a', supplierInvoiceId: 'r1', originalSha256: input.originalSha256, confirmation };
  const post = jest.mocked(apiClient.post);
  post.mockResolvedValueOnce({ data });
  await expect(confirmSupplierPayable('company-a', 'r1', input, signal)).resolves.toEqual(confirmation);
  expect(post).toHaveBeenLastCalledWith('/invoices/management-report/documents/supplier_invoice/r1/payable-confirmation',
    { ...input, confirmation: 'CONFIRM_PAYABLE_FROM_ORIGINAL' }, { retries: 0, signal });
  for (const patch of [{ organizationId: 'company-b' }, { supplierInvoiceId: 'r2' }, { originalSha256: 'b'.repeat(64) },
    { confirmation: { ...confirmation, revision: 2, reason: 'Korrektur' } }, { confirmation: { ...confirmation, amount: '118.00' } }]) {
    post.mockResolvedValueOnce({ data: { ...data, ...patch } });
    await expect(confirmSupplierPayable('company-a', 'r1', input, signal)).rejects.toThrow('supplier_payable_response_invalid');
  }
});
it.each(['id', 'amount', 'date', 'line', 'original'])('rejects malformed document %s', async field => {
  const data = managementDocumentFixture();
  if (field === 'id') data.id = 'other';
  if (field === 'amount') data.netAmount = 'NaN';
  if (field === 'date') data.date = '2026-02-30';
  if (field === 'line') data.lines[0].quantity = '2e3';
  if (field === 'original') data.original = { fileName: 'Unexpected invoice original', byteSize: 4 };
  get.mockResolvedValue({ data });
  await expect(getManagementDocument('invoice', 'r1')).rejects.toThrow('management_document_invalid');
});
it('checks the remaining balance against saved gross and recorded receipts, with explicit legacy paid allowance', async () => {
  const data = { ...managementDocumentFixture(), status: 'SENT', grossAmount: '119.00', receivedAmount: '19.00', balanceAmount: '100.00' };
  get.mockResolvedValue({ data }); expect((await getManagementDocument('invoice', 'r1')).balanceAmount).toBe('100.00');
  for (const patch of [{ balanceAmount: '100.01' }, { receivedAmount: '-19.00' }, { receivedAmount: undefined }, { status: 'PAID' }]) {
    get.mockResolvedValue({ data: { ...data, ...patch } }); await expect(getManagementDocument('invoice', 'r1')).rejects.toThrow('management_document_invalid');
  }
  get.mockResolvedValue({ data: { ...data, status: 'PAID', receivedAmount: '0.00', balanceAmount: '0.00' } });
  expect((await getManagementDocument('invoice', 'r1')).balanceAmount).toBe('0.00');
});

it('requests and validates the evidence for the exact period', async () => {
  const data = evidenceFixture(); get.mockResolvedValue({ data });
  const query = { year: 2026, month: 3, kind: 'billed' as const, page: 0 };
  expect(await getManagementEvidence(query)).toEqual(data);
  expect(get).toHaveBeenCalledWith('/invoices/management-report/documents', { params: query, retries: 0 });
});
it('accepts a cancelled original with zero outstanding only when the booking is identified',async()=>{
  const data={...managementDocumentFixture(),status:'CANCELLED',cancellationBooked:true,grossAmount:'119.00',receivedAmount:'0.00',balanceAmount:'0.00'};
  get.mockResolvedValue({data});expect((await getManagementDocument('invoice','r1')).balanceAmount).toBe('0.00');
  get.mockResolvedValue({data:{...data,cancellationBooked:undefined}});await expect(getManagementDocument('invoice','r1')).rejects.toThrow();
});
it.each(['basis', 'page', 'count', 'amount', 'status', 'date', 'duplicate'])('refuses invalid evidence %s', async kind => {
  const data = evidenceFixture();
  if (kind === 'basis') data.basis = 'gross';
  if (kind === 'page') data.page = 1;
  if (kind === 'count') data.totalCount = 2;
  if (kind === 'amount') data.rows[0].amount = '10.001';
  if (kind === 'status') data.rows[0].status = 'DRAFT';
  if (kind === 'date') data.rows[0].date = '2026-02-30';
  if (kind === 'duplicate') { data.rows.push(data.rows[0]); data.totalCount = 2; }
  get.mockResolvedValue({ data });
  await expect(getManagementEvidence({ year: 2026, month: 3, kind: 'billed', page: 0 })).rejects.toThrow('management_evidence_invalid');
});

it('uses the central, authenticated endpoint with cancellation and without automatic retries', async () => {
  const data = managementReportFixture(); get.mockResolvedValue({ data });
  const signal = new AbortController().signal;
  expect(await getManagementReport(2026, { signal })).toEqual(data);
  expect(get).toHaveBeenCalledWith('/invoices/management-report', { params: { year: 2026 }, signal, retries: 0 });
});

it.each(['money', 'month', 'partial', 'year', 'source', 'quality', 'date'])('refuses malformed %s responses', async kind => {
  const data = managementReportFixture();
  if (kind === 'money') data.yearTotals.billedNet = 'NaN';
  if (kind === 'month') data.months[1].month = '2026-01';
  if (kind === 'partial') data.previousMonths.pop();
  if (kind === 'year') data.year = 2025;
  if (kind === 'source') (data as unknown as Record<string, unknown>).source = 'local_example';
  if (kind === 'quality') (data.quality as unknown as Record<string, unknown>).accountingComplete = true;
  if (kind === 'date') data.asOfDate = '2026-02-30';
  get.mockResolvedValue({ data });
  await expect(getManagementReport(2026)).rejects.toThrow('management_report_invalid');
});

it('does not replace a failed source with a successful zero report', async () => {
  get.mockRejectedValue(new Error('Service unavailable'));
  await expect(getManagementReport(2026)).rejects.toThrow('Service unavailable');
});

it.each(['missing', 'duplicate', 'amount', 'count', 'overdue'])('rejects a non-reconciling due schedule: %s', async kind => {
  const data = managementReportFixture();
  if (kind === 'missing') data.dueSchedule.pop();
  if (kind === 'duplicate') data.dueSchedule[1].key = data.dueSchedule[0].key;
  if (kind === 'amount') data.dueSchedule[0].receivablesGross = '999.99';
  if (kind === 'count') data.dueSchedule[0].supplierCount = 1;
  if (kind === 'overdue') data.currentOpenItems.overdueReceivablesGross = '0.00';
  get.mockResolvedValue({ data });
  await expect(getManagementReport(2026)).rejects.toThrow('management_report_invalid');
});
it('checks supplier due evidence scope, approved status and actual due dates', async () => {
  const data = { ...evidenceFixture(), month: null, kind: 'supplier_open', dueBucket: 'next_7', rows: [{ ...evidenceFixture().rows[0], dueDate: '2026-10-10', status: 'APPROVED' }] };
  const query = { year: 2026, kind: 'supplier_open' as const, dueBucket: 'next_7' as const, page: 0 };
  get.mockResolvedValue({ data });
  expect(await getManagementEvidence(query)).toEqual(data);
  for (const patch of [{ dueBucket: 'today' }, { rows: [{ ...data.rows[0], status: 'PAID' }] }, { rows: [{ ...data.rows[0], dueDate: '2026-10-11' }] }]) {
    get.mockResolvedValue({ data: { ...data, ...patch } });
    await expect(getManagementEvidence(query)).rejects.toThrow('management_evidence_invalid');
  }
});

it('retains large cent strings and signed cents exactly when displaying money', () => {
  expect(formatReportMoney('9999999999999999.99')).toBe('9.999.999.999.999.999,99\u00a0€');
  expect(formatReportMoney('-0.01')).toBe('-0,01\u00a0€');
  expect(formatReportMoney('0.00')).toBe('0,00\u00a0€');
});
