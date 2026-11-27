import assert from 'node:assert/strict';
import test from 'node:test';
import { buildProjectProcurementCosts, purchaseLineUnitCost, type ProjectCostInvoice, type ProjectCostOrder } from '../src/domain/projectProcurementCosts';
import { buildPurchaseSections, purchaseSectionChange, verifyPurchaseSectionSplits } from '../src/domain/projectPurchaseSections';
import { buildPurchasePositions, readPurchasePositionChange, verifyPurchasePositionSplits } from '../src/domain/projectPurchasePositions';

test('derives an exact historical rate from the verified net and billed quantity', () => {
  const line = { quantity: '3', unitPrice: '3', netAmount: '10.00', adjustments: [{ kind: 'CHARGE', netAmount: '1.00' }] };
  assert.deepEqual(purchaseLineUnitCost(line), { quantity: '3', lineNet: '10.00', effectiveUnitNet: '3.3333' });
  assert.throws(() => purchaseLineUnitCost({ ...line, netAmount: '10.01' }), /project_cost_source_inconsistent/);
});

function fixture() {
  const orders: ProjectCostOrder[] = [
    { id: 'o1', organizationId: 'a', projectId: 'p1', number: 'BE-1', supplierId: 's1', currency: 'EUR', status: 'PARTIALLY_RECEIVED',
      lines: [{ id: 'l1', quantity: '100', receivedQuantity: '60', unitPrice: '20' }],
      goodsReceipts: [{ supplierDeliveryNoteNumber: 'LS-1', lines: [{ purchaseOrderLineId: 'l1' }] }] },
    { id: 'o2', organizationId: 'a', projectId: 'p2', number: 'BE-2', supplierId: 's1', currency: 'EUR', status: 'PARTIALLY_RECEIVED',
      lines: [{ id: 'l2', quantity: '50', receivedQuantity: '20', unitPrice: '10' }], goodsReceipts: [] },
  ];
  const invoices: ProjectCostInvoice[] = [{ id: 'i1', organizationId: 'a', purchaseOrderId: 'o1', supplierId: 's1', supplierName: 'Lieferant',
    number: 'ER-1', invoiceNumber: 'RE-1', invoiceDate: new Date('2026-10-01'), status: 'APPROVED', currency: 'EUR', netAmount: '600',
    approvedAt: new Date('2026-10-03T08:00:00Z'), approvedBy: 'manager', matchStatus: 'MATCHED',
    original: { id: 'd1', fileName: 'Rechnung.pdf', sha256: 'a'.repeat(64) },
    lines: [{ id: 'il1', purchaseOrderLineId: 'l1', description: 'Profil', unit: 'Stk.', quantity: '30', unitPrice: '20', netAmount: '600', adjustments: [] }],
    orderAllocations: [{ organizationId: 'a', purchaseOrderId: 'o1', allocatedNetAmount: '600' }], ancillaryCosts: [] }];
  return { organizationId: 'a', project: { id: 'p1', number: 'P1', name: 'Bauvorhaben' }, now: new Date('2026-10-04T12:00:00Z'), orders, invoices };
}

test('offer splits keep the project total intact and bind to the original and the current offer', () => {
  const input = fixture();
  const offer = { id: 'q1', number: 'ANG-1', positions: [
    { positionId: 'pos1', position: 1, title: 'Geländer', plannedNet: '550.00' },
    { positionId: 'pos2', position: 2, title: 'Sonderarbeiten', plannedNet: null },
  ] };
  const report = buildProjectProcurementCosts(input);
  const before = buildPurchasePositions(report, offer, [], true);
  const [entry] = before.entries;
  const splits = [{ positionId: 'pos1', net: '399.99' }, { positionId: 'pos2', net: '0.01' }];
  const saved = [{ ...entry, supplierInvoiceId: entry.invoiceId, version: 1, splits }];
  const after = buildPurchasePositions(report, offer, saved, true);
  assert.deepEqual(after.positions.map(row => row.actualNet), ['399.99', '0.01']);
  assert.equal(after.actualNet, '600.00');
  assert.equal(after.unassignedNet, '200.00');
  const replacement = buildPurchasePositions(report, { ...offer, id: 'q2' }, saved, true);
  assert.equal(replacement.entries[0].needsReview, true);
  assert.equal(replacement.unassignedNet, '600.00');
  input.invoices[0].original = null;
  const old = buildPurchasePositions(buildProjectProcurementCosts(input), offer, saved, true);
  assert.deepEqual(old.entries, []);
  assert.equal(old.unassignedNet, '600.00');
});

test('offer position writes reject duplicate targets, out-of-project targets and a one-cent overrun', () => {
  const line = { entryId: 'i1/line/l1', basis: 'a'.repeat(64), expectedVersion: 0, reason: 'Projektkosten geprüft' };
  const split = { positionId: 'pos1', net: '10.01' };
  assert.throws(() => readPurchasePositionChange({ ...line, splits: [split, split] }), /purchase_position_input_invalid/);
  assert.throws(() => verifyPurchasePositionSplits([split], [], '10.02'), /purchase_position_split_invalid/);
  const positions = [{ positionId: 'pos1', position: 1, title: 'Geländer', plannedNet: null }];
  assert.throws(() => verifyPurchasePositionSplits([split], positions, '10.00'), /purchase_position_split_invalid/);
  assert.doesNotThrow(() => verifyPurchasePositionSplits([split], positions, '10.01'));
});

test('approved invoices count exactly once; orders and receipts are separate estimates, not actuals', () => {
  const input = fixture(); const before = JSON.stringify(input); const report = buildProjectProcurementCosts(input);
  assert.equal(report.totals[0].approvedNet, '600.00'); assert.equal(report.totals[0].orderBasisNet, '600.00');
  assert.equal(report.totals[0].priceVarianceNet, '0.00'); assert.equal(report.totals[0].openCommitmentNet, '800.00');
  assert.equal(report.totals[0].receivedUninvoicedNet, '600.00'); assert.equal(report.totals[0].approvedInvoiceCount, 1);
  assert.deepEqual(report.entries[0].supplierDeliveryNoteNumbers, ['LS-1']); assert.equal(report.entries[0].fullInvoiceNet, '600.00');
  assert.equal(report.quality.fullProjectCostComplete, false); assert.equal(JSON.stringify(input), before);
  assert.deepEqual(buildProjectProcurementCosts(input), report);
  input.invoices[0].status = 'PAID'; assert.equal(buildProjectProcurementCosts(input).totals[0].approvedNet, '600.00');
});

test('direct project invoices count once after review and supply no order basis or ancillary amount', () => {
  const input = fixture();
  const direct: ProjectCostInvoice = { ...input.invoices[0], id: 'direct', purchaseOrderId: null,
    directProjectId: 'p1', lines: [], orderAllocations: [], ancillaryCosts: [], netAmount: '12.34', status: 'PENDING_REVIEW',
    approvedAt: null, approvedBy: null };
  input.invoices.push(direct);
  const pending = buildProjectProcurementCosts(input);
  assert.equal(pending.totals[0].approvedNet, '600.00');
  assert.equal(pending.totals[0].reviewNet, '12.34');
  direct.status = 'APPROVED';
  direct.approvedAt = new Date('2026-10-04');
  direct.approvedBy = 'manager';
  const report = buildProjectProcurementCosts(input);
  assert.equal(report.totals[0].approvedNet, '612.34');
  assert.equal(report.totals[0].ancillaryNet, '0.00');
  assert.equal(report.totals[0].orderBasisNet, '600.00');
  assert.equal(report.entries.find(entry => entry.invoiceId === direct.id)?.allocationMethod, 'DIRECT_PROJECT');
  assert.equal(buildPurchaseSections(report, [], [], true, 'manager').unassignedNet, '612.34');
  assert(!buildProjectProcurementCosts({ ...input, project: { ...input.project, id: 'p2' } }).entries.length);
  direct.original = null;
  assert.throws(() => buildProjectProcurementCosts(input), /inconsistent/);
});

test('collective invoice allocates setup only once to each project; validates the entire invoice', () => {
  const input = fixture(); const invoice = input.invoices[0]; invoice.lines[0].unitPrice = '21'; invoice.lines[0].netAmount = '630';
  invoice.lines.push({ ...invoice.lines[0], id: 'il2', purchaseOrderLineId: 'l2', quantity: '20', unitPrice: '10', netAmount: '200' });
  invoice.netAmount = '930'; invoice.orderAllocations[0].allocatedNetAmount = '690';
  invoice.orderAllocations.push({ organizationId: 'a', purchaseOrderId: 'o2', allocatedNetAmount: '240' });
  invoice.ancillaryCosts.push({ id: 'c1', organizationId: 'a', description: 'Gemeinsame Rüstkosten', costType: 'SETUP', netAmount: '100', allocationMethod: 'PROPORTIONAL_NET',
    allocations: [{ organizationId: 'a', purchaseOrderId: 'o1', projectId: 'p1', allocatedNetAmount: '60' }, { organizationId: 'a', purchaseOrderId: 'o2', projectId: 'p2', allocatedNetAmount: '40' }] });
  const p1 = buildProjectProcurementCosts(input); const p2 = buildProjectProcurementCosts({ ...input, project: { ...input.project, id: 'p2' } });
  assert.equal(p1.totals[0].approvedNet, '690.00'); assert.equal(p1.totals[0].ancillaryNet, '60.00'); assert.equal(p1.totals[0].priceVarianceNet, '30.00');
  assert.equal(p2.totals[0].approvedNet, '240.00'); assert.equal(p2.totals[0].ancillaryNet, '40.00');
  assert.equal(p1.entries.length, 2); assert(p1.entries.every(row => row.fullInvoiceNet === '930.00'));
  invoice.lines[1].netAmount = '201'; assert.throws(() => buildProjectProcurementCosts(input), /inconsistent/);
});

test('pending, rejected and future invoices are never silently added to actual costs', () => {
  const input = fixture(); const pending = structuredClone(input.invoices[0]); pending.id = 'i2'; pending.status = 'PENDING_REVIEW';
  pending.approvedAt = null; pending.approvedBy = null; pending.lines[0].id = 'il2'; pending.lines[0].quantity = '10'; pending.lines[0].netAmount = '200';
  pending.netAmount = '200'; pending.orderAllocations[0].allocatedNetAmount = '200'; input.invoices.push(pending);
  let report = buildProjectProcurementCosts(input); assert.equal(report.totals[0].approvedNet, '600.00'); assert.equal(report.totals[0].reviewNet, '200.00');
  assert.equal(report.totals[0].receivedUninvoicedNet, '600.00');
  pending.status = 'REJECTED'; report = buildProjectProcurementCosts(input); assert.equal(report.totals[0].reviewNet, '0.00'); assert.equal(report.entries.length, 1);
  pending.status = 'APPROVED'; pending.invoiceDate = new Date('2026-10-05'); report = buildProjectProcurementCosts(input);
  assert.equal(report.quality.futureInvoiceCount, 1); assert.equal(report.totals[0].approvedNet, '600.00');
});

test('a collective bill splits only the verified project share including shared setup costs', () => {
  const input = fixture();
  const invoice = input.invoices[0];
  invoice.lines.push({ ...invoice.lines[0], id: 'foreign-line', purchaseOrderLineId: 'l2', quantity: '10', unitPrice: '10', netAmount: '100' });
  invoice.netAmount = '740';
  invoice.orderAllocations[0].allocatedNetAmount = '620';
  invoice.orderAllocations.push({ organizationId: 'a', purchaseOrderId: 'o2', allocatedNetAmount: '120' });
  invoice.ancillaryCosts.push({ id: 'setup', organizationId: 'a', description: 'Rüsten', costType: 'SETUP', netAmount: '40', allocationMethod: 'EQUAL_ORDERS',
    allocations: [{ organizationId: 'a', purchaseOrderId: 'o1', projectId: 'p1', allocatedNetAmount: '20' },
      { organizationId: 'a', purchaseOrderId: 'o2', projectId: 'p2', allocatedNetAmount: '20' }] });
  const sections = [{ id: 'a1', name: 'Werkstatt' }, { id: 'a2', name: 'Montage' }];
  const view = (saved = [] as Parameters<typeof buildPurchaseSections>[2]) => buildPurchaseSections(buildProjectProcurementCosts(input), sections, saved, true, 'manager');
  const first = view();
  assert.equal(first.projectNet, '620.00');
  assert.equal(first.unassignedNet, '620.00');
  const change = purchaseSectionChange({ basis: first.invoices[0].basis, expectedVersion: 0, reason: 'Abgleich mit dem Bauleiter',
    splits: [{ sectionId: 'a2', net: '200.31' }, { sectionId: 'a1', net: '410.20' }] });
  verifyPurchaseSectionSplits(change.splits, sections, '620.00');
  const saved = [{ supplierInvoiceId: 'i1', version: 1, basis: change.basis, splits: change.splits }];
  invoice.status = 'PAID';
  const paid = view(saved);
  assert.deepEqual(paid.sections.map(section => section.net), ['410.20', '200.31']);
  assert.equal(paid.unassignedNet, '9.49');
  assert.equal(paid.projectNet, '620.00');
  invoice.approvedAt = new Date('2026-10-03T08:30:00Z');
  const changed = view(saved);
  assert.equal(changed.invoices[0].needsReview, true);
  assert.equal(changed.invoices[0].version, 1);
  assert.equal(changed.unassignedNet, '620.00');
  assert.deepEqual(changed.sections.map(section => section.net), ['0.00', '0.00']);
});

test('over-allocation, duplicate sections, fractional cents and unrelated sections are rejected', () => {
  const change = { basis: 'a'.repeat(64), expectedVersion: 1, reason: 'Korrektur', splits: [{ sectionId: 's1', net: '12.30' }] };
  assert.throws(() => purchaseSectionChange({ ...change, splits: [...change.splits, ...change.splits] }), { status: 400 });
  assert.throws(() => purchaseSectionChange({ ...change, splits: [{ sectionId: 's1', net: '12.301' }] }), { status: 400 });
  assert.throws(() => verifyPurchaseSectionSplits(change.splits, [{ id: 's1', name: 'Montage' }], '12.29'), { status: 422 });
  assert.throws(() => verifyPurchaseSectionSplits(change.splits, [{ id: 's2', name: 'Werkstatt' }], '12.30'), { status: 422 });
});

test('allowances and surcharges reconcile exactly and affect price variance, not extra cost entries', () => {
  const input = fixture(); const invoice = input.invoices[0]; invoice.lines[0].adjustments = [{ kind: 'ALLOWANCE', netAmount: '12' }, { kind: 'CHARGE', netAmount: '3' }];
  invoice.netAmount = invoice.lines[0].netAmount = invoice.orderAllocations[0].allocatedNetAmount = '591';
  const report = buildProjectProcurementCosts(input); assert.equal(report.totals[0].priceVarianceNet, '-9.00'); assert.equal(report.entries.length, 1);
});

test('legacy unallocated single-order invoices are explicitly disclosed, not duplicated', () => {
  const input = fixture(); input.invoices[0].orderAllocations = []; input.invoices[0].original = null;
  const report = buildProjectProcurementCosts(input); assert.equal(report.quality.legacyAllocationCount, 1); assert.equal(report.quality.missingOriginalCount, 1);
  assert.equal(report.totals[0].approvedNet, '600.00');
});

test('currencies remain separate and pending currency mismatch has no invented comparison', () => {
  const input = fixture(); input.orders[1].projectId = 'p1'; input.orders[1].currency = 'USD';
  assert.deepEqual(buildProjectProcurementCosts(input).totals.map(total => total.currency), ['EUR', 'USD']);
  input.invoices[0].status = 'PENDING_REVIEW'; input.invoices[0].currency = 'USD'; input.invoices[0].approvedAt = null;
  const report = buildProjectProcurementCosts(input); assert.equal(report.entries[0].orderBasisNet, null); assert.equal(report.entries[0].priceVarianceNet, null);
  assert.equal(report.totals.find(total => total.currency === 'USD')!.reviewNet, '600.00');
});

test('Berlin report date, half-up price rounding and bigint money do not depend on JS float cents', () => {
  const input = fixture(); input.now = new Date('2026-10-03T23:00:00Z'); input.invoices[0].invoiceDate = new Date('2026-10-04');
  input.orders[0].lines[0].unitPrice = '0.3335'; input.invoices[0].lines[0].unitPrice = '0.3335';
  input.invoices[0].netAmount = input.invoices[0].lines[0].netAmount = input.invoices[0].orderAllocations[0].allocatedNetAmount = '10.01';
  assert.equal(buildProjectProcurementCosts(input).asOfDate, '2026-10-04'); assert.equal(buildProjectProcurementCosts(input).totals[0].approvedNet, '10.01');
  input.orders[0].lines[0] = { ...input.orders[0].lines[0], quantity: '1', receivedQuantity: '1', unitPrice: '9007199254740991.01' };
  input.invoices[0].lines[0].quantity = '1'; input.invoices[0].lines[0].unitPrice = '9007199254740991.01';
  input.invoices[0].netAmount = input.invoices[0].lines[0].netAmount = input.invoices[0].orderAllocations[0].allocatedNetAmount = '9007199254740991.01';
  assert.equal(buildProjectProcurementCosts(input).totals[0].approvedNet, '9007199254740991.01');
});

const corruptions: Array<[string, (input: ReturnType<typeof fixture>) => void]> = [
  ['foreign order', input => { input.orders[0].organizationId = 'b'; }],
  ['foreign invoice', input => { input.invoices[0].organizationId = 'b'; }],
  ['wrong supplier', input => { input.orders[0].supplierId = 's2'; }],
  ['duplicate invoice', input => { input.invoices.push(input.invoices[0]); }],
  ['duplicate order line', input => { input.orders[0].lines.push(input.orders[0].lines[0]); }],
  ['wrong invoice total', input => { input.invoices[0].netAmount = '601'; }],
  ['wrong allocation', input => { input.invoices[0].orderAllocations[0].allocatedNetAmount = '601'; }],
  ['foreign allocation', input => { input.invoices[0].orderAllocations[0].organizationId = 'b'; }],
  ['missing approval', input => { input.invoices[0].approvedBy = null; }],
  ['blocked approved invoice', input => { input.invoices[0].matchStatus = 'BLOCKED'; }],
  ['approved currency mismatch', input => { input.invoices[0].currency = 'USD'; }],
  ['excess invoiced quantity', input => { input.orders[0].lines[0].receivedQuantity = '20'; }],
  ['excess received quantity', input => { input.orders[0].lines[0].receivedQuantity = '101'; }],
  ['invalid precision', input => { input.invoices[0].lines[0].netAmount = '600.001'; }],
  ['nonfinite price', input => { input.orders[0].lines[0].unitPrice = NaN; }],
  ['zero quantity', input => { input.invoices[0].lines[0].quantity = '0'; }],
  ['missing target', input => { input.invoices[0].lines[0].purchaseOrderLineId = 'absent'; }],
  ['unknown adjustment', input => { input.invoices[0].lines[0].adjustments.push({ kind: 'DISCOUNT', netAmount: '0' }); }],
];
for (const [name, corrupt] of corruptions) test(`fails closed for ${name}`, () => { const input = fixture(); corrupt(input); assert.throws(() => buildProjectProcurementCosts(input), /inconsistent/); });

for (const name of ['project', 'sum', 'duplicate', 'foreign', 'method']) test(`fails closed for ancillary ${name}`, () => {
  const input = fixture(); const invoice = input.invoices[0]; invoice.netAmount = invoice.orderAllocations[0].allocatedNetAmount = '610';
  const cost: ProjectCostInvoice['ancillaryCosts'][number] = { id: 'c1', organizationId: 'a', costType: 'FREIGHT', description: 'Fracht', netAmount: '10', allocationMethod: 'DIRECT',
    allocations: [{ organizationId: 'a', purchaseOrderId: 'o1', projectId: 'p1', allocatedNetAmount: '10' }] };
  invoice.ancillaryCosts.push(cost);
  if (name === 'project') cost.allocations[0].projectId = 'p2'; if (name === 'sum') cost.netAmount = '11';
  if (name === 'duplicate') cost.allocations.push(cost.allocations[0]); if (name === 'foreign') cost.organizationId = 'b'; if (name === 'method') cost.allocationMethod = 'GUESS';
  assert.throws(() => buildProjectProcurementCosts(input), /inconsistent/);
});
