import assert from 'node:assert/strict';
import test from 'node:test';
import { Prisma } from '@bauplan/database';
import { adjustedUnitPrice, assertDraftEditable, parseDraftEdit, prepareQuotePositions, quoteCommercialTotals, QuoteEditError, storedPriceAdjustment } from '../src/domain/quoteDraft';
import { confirmationTotals } from '../../invoice-service/src/domain/customerOrderConfirmation';
import { hasQuotePipelinePermission } from '../src/domain/quotePipelineAccess';
import { documentCommercialTotals, parseDocumentAdjustment, storedDocumentAdjustment, DocumentAdjustmentError, GROUPED_VAT_V1 } from '@bauplan/common';

test('global percentage and fixed terms preserve prices and agree across quote/AB calculations', () => {
  const rows = [{ quantity: 2, unitPrice: 90 }, { quantity: 1, unitPrice: 112.5 }];
  const discount = { type: 'discount', mode: 'percent', value: 5, reason: 'Projekt-Nachlass' };
  const totals = documentCommercialTotals(rows, 19, discount);
  assert.deepEqual(totals.netAmounts, ['180.00', '112.50']);
  assert.equal(totals.documentAdjustment?.amount, '14.63'); assert.equal(totals.subtotalAmount, '277.87'); assert.equal(totals.taxAmount, '52.80'); assert.equal(totals.totalAmount, '330.67');
  assert.deepEqual(quoteCommercialTotals(rows, 19, discount), confirmationTotals(rows, 19, discount));
  assert.equal(documentCommercialTotals(rows, 19, { ...discount, mode: 'fixed', value: 30 }).totalAmount, '312.38');
  assert.equal(documentCommercialTotals(rows, 19, { ...discount, type: 'surcharge', value: 10 }).totalAmount, '382.88');
  const zero = documentCommercialTotals(rows, 19, { ...discount, value: 100 });
  assert.equal(zero.subtotalAmount, '0.00'); assert.equal(zero.taxAmount, '0.00'); assert.equal(zero.totalAmount, '0.00');
  assert.equal(documentCommercialTotals(rows, 0, discount).taxAmount, '0.00');
  assert.equal(rows[0].unitPrice, 90);
});

test('new quote and confirmation calculations group VAT without changing rounded position amounts', () => {
  const rows = Array.from({ length: 300 }, () => ({ quantity: 1, unitPrice: '0.025' }));
  const offer = quoteCommercialTotals(rows, 19, null, GROUPED_VAT_V1);
  assert.deepEqual(offer, confirmationTotals(rows, 19, null, GROUPED_VAT_V1));
  assert.equal(offer.netAmounts.length, 300);
  assert(offer.netAmounts.every(net => net === '0.03'));
  assert.deepEqual([offer.subtotalAmount, offer.taxAmount, offer.totalAmount], ['9.00', '1.71', '10.71']);
});
test('global term input is bounded, explicit and never trusts client totals or ambiguous metadata', () => {
  const term = { type: 'discount', mode: 'fixed', value: 1, reason: 'Nachlass' };
  for (const patch of [{ value: -1 }, { value: '1' }, { value: true }, { value: 0.001 }, { type: 'none' }, { type: ['discount'] }, { mode: ['fixed'] }, { mode: 'gross' }, { amount: '1.00' }, { reason: '' }, { reason: 'x\ny' }, { reason: 'x\u0085y' }, { reason: 'A'.repeat(101) }]) assert.throws(() => parseDocumentAdjustment({ ...term, ...patch }), DocumentAdjustmentError);
  assert.equal(parseDocumentAdjustment({ ...term, value: 0 }), null);
  assert.throws(() => documentCommercialTotals([{ quantity: 1, unitPrice: 0.5 }], 19, term), DocumentAdjustmentError);
  assert.throws(() => documentCommercialTotals([{ quantity: 1, unitPrice: 0 }], 19, { ...term, type: 'surcharge' }), DocumentAdjustmentError);
  assert.throws(() => documentCommercialTotals([{ quantity: 1, unitPrice: 1e12 }], 19, { ...term, type: 'surcharge' }), DocumentAdjustmentError);
  assert.deepEqual(storedDocumentAdjustment([{ metadata: { documentAdjustment: term } }, { metadata: { documentAdjustment: { ...term } } }]), term);
  assert.throws(() => storedDocumentAdjustment([{ metadata: { documentAdjustment: term } }, { metadata: {} }]), DocumentAdjustmentError);
  assert.throws(() => parseDraftEdit({ ...payload, documentAdjustment: { ...term, amount: '999' } }), error('document_adjustment_invalid'));
  assert.equal(parseDraftEdit({ ...payload, documentAdjustment: null }).documentAdjustment, null);
  assert.equal(parseDraftEdit(payload).documentAdjustment, undefined); // old clients preserve a saved term.
});
test('cent allocation is deterministic, exact and VAT uses the adjusted category base', () => {
  const term = { type: 'discount', mode: 'fixed', value: 0.01, reason: 'Nachlass' };
  assert.deepEqual(documentCommercialTotals(Array.from({ length: 3 }, () => ({ quantity: 1, unitPrice: 0.01 })), 19, term).allocatedNetAmounts, ['0.01', '0.01', '0.00']);
  for (let count = 1; count <= 30; count++) {
    const rows = Array.from({ length: count }, (_, i) => ({ quantity: 1 + i / 10, unitPrice: 0.005 + i * 0.5678 }));
    // Avoid accidental binary arithmetic as a test-data precision source.
    rows.forEach(row => { row.unitPrice = Number(row.unitPrice.toFixed(4)); });
    for (const type of ['discount', 'surcharge'] as const) for (const value of [0.01, 5, 33.33, 100]) {
      const totals = documentCommercialTotals(rows, 19, { type, mode: 'percent', value, reason: 'Test' });
      assert.equal(totals.allocatedNetAmounts.reduce((sum, n) => sum.plus(n), new Prisma.Decimal(0)).toFixed(2), totals.subtotalAmount);
      assert.equal(new Prisma.Decimal(totals.subtotalAmount).times(0.19).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).toFixed(2), totals.taxAmount);
    }
  }
  assert.equal(documentCommercialTotals([{ quantity: 1e-8, unitPrice: 1e8 }], 19, { ...term, value: 0.1 }).subtotalAmount, '0.90');
});

const position = { id: 'item-1', title: 'Geländer', description: 'Montage\ninklusive Befestigung.', quantity: 2, unit: 'm', unitPrice: 100, category: 'Stahl' };
const payload = { expectedUpdatedAt: '2026-10-08T12:00:00.000Z', projectName: 'Halle', validUntil: null, positions: [position] };
const error = (code: string) => (reason: unknown) => reason instanceof QuoteEditError && reason.code === code;

test('draft input preserves dates, text, IDs and computes its own rounded net total', () => {
  const result = parseDraftEdit({ ...payload, validUntil: '2026-10-31', positions: [{ ...position, quantity: 1, unitPrice: 1.005, total: 999999, metadata: { costPrice: 999 } }, { ...position, id: 'item-2', quantity: 1, unitPrice: 1.005 }] });
  assert.equal(result.validUntil?.toISOString(), '2026-10-31T00:00:00.000Z');
  assert.equal(result.totalAmount.toFixed(2), '2.02');
  assert.equal(result.positions[0].total.toFixed(2), '1.01');
  assert.equal(result.positions[0].id, 'item-1');
  assert.equal(result.positions[0].description, position.description);
  assert.equal('metadata' in result.positions[0], false);
});
test('percentage discount/surcharge is applied to the four-decimal EP, never twice', () => {
  assert.equal(adjustedUnitPrice({ type: 'discount', baseUnitPrice: 100, percent: 10 }).unitPrice.toFixed(4), '90.0000');
  assert.equal(adjustedUnitPrice({ type: 'surcharge', baseUnitPrice: 100, percent: 12.5 }).unitPrice.toFixed(4), '112.5000');
  assert.equal(adjustedUnitPrice({ type: 'discount', baseUnitPrice: 185.5678, percent: 3.25 }).unitPrice.toFixed(4), '179.5368');
  const row = { ...position, unitPrice: 90, priceAdjustment: { type: 'discount', baseUnitPrice: 100, percent: 10 } };
  const first = prepareQuotePositions([row]); const second = prepareQuotePositions([row]);
  assert.equal(first.totalAmount.toFixed(2), '180.00'); assert.equal(second.totalAmount.toFixed(2), '180.00');
  assert.deepEqual(storedPriceAdjustment({ priceAdjustment: row.priceAdjustment }, first.positions[0].unitPrice), row.priceAdjustment);
  assert.equal(storedPriceAdjustment({ priceAdjustment: row.priceAdjustment }, '80'), undefined);
  assert.throws(() => prepareQuotePositions([{ ...row, unitPrice: 100 }]), error('quote_price_adjustment_mismatch'));
});
test('exact net/tax totals match the existing AB -> invoice chain, including half cents and zero tax', () => {
  for (const rate of [0, 7, 19]) {
    const lines = [
      { quantity: '1', unitPrice: '1.005' }, { quantity: '1', unitPrice: '1.005' },
      { quantity: '12.5', unitPrice: adjustedUnitPrice({ type: 'surcharge', baseUnitPrice: 185.5678, percent: 12.5 }).unitPrice.toString() },
      { quantity: '2.25', unitPrice: adjustedUnitPrice({ type: 'discount', baseUnitPrice: 23.4567, percent: 3.25 }).unitPrice.toString() },
    ];
    assert.deepEqual(quoteCommercialTotals(lines, rate), confirmationTotals(lines, rate));
  }
});
test('a full 100% discount permits a zero EP but never a negative amount', () => {
  const adjustment = { type: 'discount', baseUnitPrice: 100, percent: 100 };
  assert.equal(prepareQuotePositions([{ ...position, unitPrice: 0, priceAdjustment: adjustment }]).totalAmount.toString(), '0');
  assert.throws(() => adjustedUnitPrice({ ...adjustment, percent: 100.01 }), error('quote_position_number_invalid'));
});
for (const [field, values] of Object.entries({ quantity: [0, -1, NaN, Infinity, 0.000000001, 1e10], unitPrice: [-1, NaN, Infinity, 0.00001, 1e13] })) {
  test(`invalid ${field} values fail closed`, () => { for (const value of values) assert.throws(() => prepareQuotePositions([{ ...position, [field]: value }]), error('quote_position_number_invalid')); });
}
test('percentage precision, bounds and type are checked server-side', () => {
  for (const adjustment of [{ type: 'discount', baseUnitPrice: 100, percent: -1 }, { type: 'discount', baseUnitPrice: 100, percent: 1.001 }, { type: 'surcharge', baseUnitPrice: 100, percent: 1001 }]) assert.throws(() => adjustedUnitPrice(adjustment), error('quote_position_number_invalid'));
  for (const adjustment of [{ type: 'margin', baseUnitPrice: 100, percent: 10 }, { type: 'discount', baseUnitPrice: 100, percent: 10, total: 90 }]) assert.throws(() => adjustedUnitPrice(adjustment), error('quote_price_adjustment_invalid'));
});
test('empty/duplicate positions and oversized inputs are rejected', () => {
  assert.throws(() => prepareQuotePositions([]), error('quote_positions_invalid'));
  assert.throws(() => prepareQuotePositions([position, position]), error('quote_position_id_invalid'));
  assert.throws(() => prepareQuotePositions(Array.from({ length: 501 }, () => position)), error('quote_positions_invalid'));
  assert.throws(() => prepareQuotePositions([{ ...position, title: 'x'.repeat(151) }]), error('quote_position_text_invalid'));
  assert.throws(() => prepareQuotePositions([{ ...position, description: 'x'.repeat(4001) }]), error('quote_position_text_invalid'));
  assert.throws(() => prepareQuotePositions([{ ...position, unit: '' }]), error('quote_position_unit_invalid'));
  assert.throws(() => prepareQuotePositions([{ ...position, unitPrice: 1e12 }]), error('quote_total_too_large'));
});
test('a valid revision and an actual calendar date are required; authority/source fields are not editable', () => {
  for (const revision of [undefined, 'garbage', '2026-10-08']) assert.throws(() => parseDraftEdit({ ...payload, expectedUpdatedAt: revision }), error('quote_revision_required'));
  for (const date of ['2026-02-30', '2026-10-32', '', '08.10.2026']) assert.throws(() => parseDraftEdit({ ...payload, validUntil: date }), error('quote_valid_until_invalid'));
  for (const field of ['status', 'customerId', 'documentTemplate', 'calculationRunId']) assert.throws(() => parseDraftEdit({ ...payload, [field]: 'overwrite' }), error('quote_edit_input_invalid'));
});
test('all communicated/linked/non-draft documents are immutable, and stale edits conflict', () => {
  const current = { status: 'DRAFT', updatedAt: new Date(payload.expectedUpdatedAt), projects: [], dispatches: [], customerOrderConfirmation: null };
  assert.doesNotThrow(() => assertDraftEditable(current, current.updatedAt));
  assert.throws(() => assertDraftEditable(current, new Date('2026-10-08T11:00:00Z')), error('quote_revision_conflict'));
  for (const patch of [{ status: 'SENT' }, { status: 'APPROVED' }, { status: 'REJECTED' }, { status: 'CONVERTED' }, { projects: [{ id: 'project' }] }, { dispatches: [{ id: 'failed-or-sent-snapshot' }] }, { customerOrderConfirmation: { id: 'ab' } }]) assert.throws(() => assertDraftEditable({ ...current, ...patch }, current.updatedAt), error('quote_document_locked'));
});
test('draft maintenance and binding status authority remain separate', () => {
  for (const role of ['ADMIN', 'MANAGER', 'USER']) assert.equal(hasQuotePipelinePermission(role, 'QUOTE_DRAFT_UPDATE'), true);
  for (const role of ['GUEST', undefined, 'unknown']) assert.equal(hasQuotePipelinePermission(role, 'QUOTE_DRAFT_UPDATE'), false);
  assert.equal(hasQuotePipelinePermission('USER', 'QUOTE_STATUS_UPDATE'), false);
  assert.equal(hasQuotePipelinePermission('MANAGER', 'QUOTE_STATUS_UPDATE'), true);
});
