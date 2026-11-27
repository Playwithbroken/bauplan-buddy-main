import { apiClient } from '@/services/apiClient';
import { getProjectCostReport, getProjectInvoiceCostEvidence, isProjectCostReport, searchCalculationPurchasePrices, type ProjectCostReport } from './projectCosts.api';
import { projectCostFixture, projectInvoiceCostEvidenceFixture } from './projectCosts.api.fixture';
jest.mock('@/services/apiClient', () => ({ apiClient: { get: jest.fn() } }));
const get = apiClient.get as jest.Mock;
beforeEach(() => get.mockReset());
it('checks purchase price arithmetic, source, date and organization before exposing a result', async () => {
  const entry = { id: 'line-1', description: 'Träger', unit: 'm', quantity: '3', lineNet: '10.00', effectiveUnitNet: '3.3333',
    invoiceId: 'i1', invoiceNumber: 'ER-1', supplierInvoiceNumber: 'RE-1', supplierName: 'Testlieferant',
    invoiceDate: '2026-10-01', originalSha256: 'a'.repeat(64), item: { sku: 'A101', name: 'Träger' }, project: null };
  const data = { schemaVersion: 1, organizationId: 'org-a', asOfDate: '2026-11-23', search: 'A101', hasMore: false, entries: [entry] };
  get.mockResolvedValueOnce({ data });
  expect(await searchCalculationPurchasePrices('org-a', ' A101 ')).toEqual({ asOfDate: data.asOfDate, hasMore: false, entries: [entry] });
  for (const invalid of [{ effectiveUnitNet: '3.3334' }, { originalSha256: 'unknown' }, { invoiceDate: '2027-01-01' }]) {
    get.mockResolvedValueOnce({ data: { ...data, entries: [{ ...entry, ...invalid }] } });
    await expect(searchCalculationPurchasePrices('org-a', 'A101')).rejects.toThrow('calculation_purchase_prices_invalid');
  }
});
it('binds an invoice to the selected project, row and company and verifies the category sum', async () => {
  const data = projectInvoiceCostEvidenceFixture();
  get.mockResolvedValue({ data });
  const signal = new AbortController().signal;
  expect(await getProjectInvoiceCostEvidence('p1', 'org-a', 'i1', 'il1', { signal })).toEqual(data);
  expect(get).toHaveBeenLastCalledWith('/procurement/projects/p1/costs/invoices/i1', { params: { entryId: 'il1' }, retries: 0, signal });
  for (const corrupt of [{ projectNet: '30.01' }, { organizationId: 'other' }, { invoiceId: 'i2' },
    { selectedEntry: { ...data.selectedEntry, id: 'foreign' } }]) {
    get.mockResolvedValueOnce({ data: { ...data, ...corrupt } });
    await expect(getProjectInvoiceCostEvidence('p1', 'org-a', 'i1', 'il1')).rejects.toThrow('project_invoice_cost_evidence_invalid');
  }
});
it('validates exact project and firm, with cancellation and no automatic retries', async () => {
  const data = projectCostFixture(); get.mockResolvedValue({ data }); const signal = new AbortController().signal;
  expect(await getProjectCostReport('p1', 'org-a', { signal })).toEqual(data);
  expect(get).toHaveBeenCalledWith('/procurement/projects/p1/costs', { signal, retries: 0 });
  expect(isProjectCostReport(data, 'other', 'org-a')).toBe(false); expect(isProjectCostReport(data, 'p1', 'other')).toBe(false);
});
it('uses exact cents beyond floating-point precision and permits separated estimate-only currencies', () => {
  const data = projectCostFixture(); data.entries = [data.entries[0]]; data.entries[0].actualNet = data.entries[0].fullInvoiceNet = '9007199254740991.01';
  data.entries[0].orderBasisNet = '9007199254740991.00'; data.entries[0].priceVarianceNet = '0.01';
  Object.assign(data.totals[0], { approvedNet: '9007199254740991.01', orderBasisNet: '9007199254740991.00', priceVarianceNet: '0.01', ancillaryNet: '0.00', reviewNet: '0.00', reviewInvoiceCount: 0 });
  data.totals[0].categories.forEach(row => { row.netAmount = row.category === 'PURCHASE_POSITION' ? '9007199254740991.01' : '0.00'; });
  data.totals.push({ ...data.totals[0], currency: 'USD', approvedNet: '0.00', orderBasisNet: '0.00', priceVarianceNet: '0.00', approvedInvoiceCount: 0,
    categories: data.totals[0].categories.map(row => ({ ...row, netAmount: '0.00' })) });
  expect(isProjectCostReport(data, 'p1', 'org-a')).toBe(true);
});
const corruptions: Array<[string, (data: ProjectCostReport) => void]> = [
  ['total', data => { data.totals[0].approvedNet = '30.01'; }], ['category', data => { data.totals[0].categories[0].netAmount = '30.00'; }],
  ['count', data => { data.totals[0].approvedInvoiceCount = 2; }], ['variance', data => { data.entries[0].priceVarianceNet = '5.01'; }],
  ['duplicate', data => { data.entries.push(data.entries[0]); }], ['currency', data => { data.entries[0].currency = 'USD'; }],
  ['date', data => { data.entries[0].date = '2026-02-30'; }], ['future date', data => { data.entries[0].date = '2026-10-05'; }],
  ['approval proof', data => { data.entries[0].approvedAt = null; }], ['original hash', data => { data.entries[0].original!.sha256 = 'x'; }],
  ['zero quantity', data => { data.entries[0].quantity = '0'; }], ['invented full costs', data => { Object.assign(data.quality, { fullProjectCostComplete: true }); }],
  ['full invoice amount', data => { data.entries[0].fullInvoiceNet = '24.00'; }], ['same invoice status', data => { data.entries[1].status = 'PAID'; }],
  ['same invoice total', data => { data.entries[1].fullInvoiceNet = '71.00'; }], ['ancillary invented basis', data => { data.entries[1].orderBasisNet = '0.00'; }],
];
it.each(corruptions)('fails closed for %s instead of accepting partial costs', async (_name, corrupt) => {
  const data = projectCostFixture(); corrupt(data); get.mockResolvedValue({ data });
  await expect(getProjectCostReport('p1', 'org-a')).rejects.toThrow('project_cost_report_invalid');
});
it('distinguishes authoritative empty data from a network failure', async () => {
  const data = projectCostFixture(); data.entries = []; data.totals = []; get.mockResolvedValue({ data }); expect(await getProjectCostReport('p1', 'org-a')).toEqual(data);
  get.mockRejectedValue(new Error('503')); await expect(getProjectCostReport('p1', 'org-a')).rejects.toThrow('503');
});
