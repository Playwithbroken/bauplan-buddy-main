import type { Quote } from '@/services/api/quotes.api';
import { compareQuoteRevision, quoteComparisonErrorText } from './quoteRevisionComparison';
import { documentCommercialTotals } from './documentAdjustment';

const price = (quote: Quote) => {
  const totals = documentCommercialTotals(quote.positions, 0, quote.documentAdjustment); quote.amount = Number(totals.subtotalAmount);
  quote.positions.forEach((row, index) => { row.total = Number(totals.netAmounts[index]); }); return quote;
};
export function comparisonFixture() {
  const original: Quote = { id: 'original', number: 'ANG-001', customerId: 'customer-a', customerName: 'Muster GmbH', projectName: 'Halle A', amount: 270, currency: 'EUR', status: 'sent', date: '2026-10-08', validUntil: '2026-10-31', createdAt: '2026-10-08T10:00:00.000Z', updatedAt: '2026-10-08T11:00:00.000Z', nextRevision: { targetQuoteId: 'revision', targetNumber: 'ANG-002' }, positions: [
    { id: 'source-a', title: 'Geländer', description: 'Fertigung nach Zeichnung', quantity: 2, unit: 'm', unitPrice: 100, total: 200, category: 'Stahl' },
    { id: 'source-b', description: 'Montage', quantity: 1, unit: 'Std.', unitPrice: 50, total: 50 },
    { id: 'source-c', description: 'Transport', quantity: 1, unit: 'Psch.', unitPrice: 20, total: 20 },
  ] };
  const revision: Quote = { ...original, id: 'revision', number: 'ANG-002', status: 'draft', editable: true, nextRevision: null, updatedAt: '2026-10-09T10:00:00.000Z', positions: original.positions.map((row, index) => ({ ...row, id: `target-${index}` })), previousRevision: { sourceQuoteId: original.id, sourceNumber: original.number, sourceVersion: original.updatedAt, reason: 'Kundenwunsch', createdAt: '2026-10-09T09:00:00.000Z', positionLinks: original.positions.map((row, index) => ({ sourceItemId: row.id, targetItemId: `target-${index}` })) } };
  return { original, revision };
}
it('a copied draft has unchanged content despite its new IDs, number and status; comparison is pure', () => {
  const { original, revision } = comparisonFixture(); const before = JSON.stringify({ original, revision }); const result = compareQuoteRevision(original, revision);
  expect(result.changed).toBe(false); expect(result.counts).toEqual({ added: 0, removed: 0, changed: 0, unchanged: 3 }); expect(result.deltaNet).toBe('0.00'); expect(JSON.stringify({ original, revision })).toBe(before);
});
it('changed title/text/quantity/unit/EP/category are explicit and preserve original values', () => {
  const { original, revision } = comparisonFixture(); Object.assign(revision.positions[0], { title: 'Geändertes Geländer', description: 'Andere Fertigung', quantity: 3, unit: 'Stk.', unitPrice: 110, category: 'Edelstahl' }); price(revision);
  const result = compareQuoteRevision(original, revision); expect(result.counts.changed).toBe(1); expect(result.rows[0].changes.map(row => row.field)).toEqual(['Überschrift', 'Leistungsbeschreibung', 'Menge', 'Einheit', 'Abrechnungs-EP netto (€)', 'Kategorie']); expect(result.deltaNet).toBe('130.00'); expect(original.positions[0].unitPrice).toBe(100);
});
it('insertion/deletion do not falsely flag remaining positions as reordered', () => {
  const { original, revision } = comparisonFixture(); revision.positions.unshift({ id: 'new-a', description: 'Zusatz', quantity: 1, unit: 'Stk.', unitPrice: 10, total: 10 }); revision.positions = revision.positions.filter(row => row.id !== 'target-1'); price(revision);
  const result = compareQuoteRevision(original, revision); expect(result.counts).toEqual({ added: 1, removed: 1, changed: 0, unchanged: 2 }); expect(result.rows.every(row => !row.reordered)).toBe(true); expect(result.rows.find(row => row.status === 'removed')?.before?.id).toBe('source-b');
});
it('reordering uses retained identity, not description or ordinal matching', () => {
  const { original, revision } = comparisonFixture(); revision.positions = [revision.positions[1], revision.positions[0], revision.positions[2]];
  const result = compareQuoteRevision(original, revision); expect(result.counts.changed).toBe(2); expect(result.rows[0]).toMatchObject({ beforePosition: 2, afterPosition: 1, reordered: true }); expect(result.rows[2].status).toBe('unchanged');
});
it('identical descriptions remain distinct and editing only the second maps only that original', () => {
  const { original, revision } = comparisonFixture(); original.positions[0].description = original.positions[1].description = revision.positions[0].description = revision.positions[1].description = 'Identisch'; revision.positions[1].unitPrice = 45; price(revision);
  const result = compareQuoteRevision(original, revision); expect(result.rows[1].before?.id).toBe('source-b'); expect(result.rows[0].status).toBe('unchanged'); expect(result.counts.changed).toBe(1);
});
it('delete and re-add with the same text are shown as removal/addition, never guessed as an edit', () => {
  const { original, revision } = comparisonFixture(); revision.positions[0] = { ...revision.positions[0], id: 'new-unlinked-row' };
  const result = compareQuoteRevision(original, revision); expect(result.counts).toEqual({ added: 1, removed: 1, changed: 0, unchanged: 2 }); expect(result.deltaNet).toBe('0.00'); expect(result.changed).toBe(true);
});
it('global discount difference changes totals exactly once but not position EPs', () => {
  const { original, revision } = comparisonFixture(); original.documentAdjustment = { type: 'discount', mode: 'percent', value: 5, reason: 'Nachlass' }; revision.documentAdjustment = { ...original.documentAdjustment, value: 10 }; price(original); price(revision);
  const result = compareQuoteRevision(original, revision); expect(result.headerChanges[0].field).toBe('Gesamtbeleg-Kondition'); expect(result.deltaNet).toBe('-13.50'); expect(result.counts.unchanged).toBe(3); expect(result.beforeTotals.subtotalAmount).toBe('256.50'); expect(result.afterTotals.subtotalAmount).toBe('243.00');
});
it('fixed term and zero-net 100% discount remain valid; changing to a surcharge is explicit', () => {
  const { original, revision } = comparisonFixture(); original.documentAdjustment = { type: 'discount', mode: 'percent', value: 100, reason: 'Nachlass' }; revision.documentAdjustment = { type: 'surcharge', mode: 'fixed', value: 10.01, reason: 'Zuschlag' }; price(original); price(revision);
  const result = compareQuoteRevision(original, revision); expect(result.beforeTotals.subtotalAmount).toBe('0.00'); expect(result.deltaNet).toBe('280.01');
});
it('four-decimal EP changes are visible even if a row total is unchanged; delta uses cents', () => {
  const { original, revision } = comparisonFixture(); original.positions[1].unitPrice = 50.0041; revision.positions[1].unitPrice = 50.0044; price(original); price(revision);
  const result = compareQuoteRevision(original, revision); expect(result.rows[1].status).toBe('changed'); expect(result.rows[1].changes[0].before).toBe('50,0041'); expect(result.deltaNet).toBe('0.00');
  revision.positions[1].unitPrice = 50.005; price(revision); expect(compareQuoteRevision(original, revision).deltaNet).toBe('0.01');
});
it('header fields and structural template differences are separate from position changes', () => {
  const { original, revision } = comparisonFixture(); revision.projectName = 'Halle B'; revision.validUntil = ''; revision.documentTemplate = { beforeText: 'Neue Einleitung' } as never;
  const result = compareQuoteRevision(original, revision); expect(result.headerChanges.map(row => row.field)).toEqual(['Bauvorhaben', 'Gültig bis']); expect(result.templateChanged).toBe(true); expect(result.counts.changed).toBe(0); expect(result.changed).toBe(true);
});
it('missing legacy mappings and forged/duplicate/foreign mapping shapes fail without heuristics', () => {
  for (const links of [null, [], [{ sourceItemId: 'source-a', targetItemId: 'target-0' }, { sourceItemId: 'source-a', targetItemId: 'target-1' }], [{ sourceItemId: 'source-a', targetItemId: 'target-0', amount: 999 }]]) {
    const { original, revision } = comparisonFixture(); revision.previousRevision!.positionLinks = links as never; expect(() => compareQuoteRevision(original, revision)).toThrow('revision_positions_unknown');
  }
  const { original, revision } = comparisonFixture(); revision.previousRevision!.positionLinks![0].sourceItemId = 'foreign'; expect(() => compareQuoteRevision(original, revision)).toThrow('revision_link_invalid');
});
it('another customer, mismatched source version or wrong next-revision reference cannot be compared', () => {
  for (const patch of [{ customerId: 'foreign' }, { nextRevision: { targetQuoteId: 'foreign', targetNumber: 'ANG-002' } }, { updatedAt: '2026-10-08T12:00:00.000Z' }]) {
    const { original, revision } = comparisonFixture(); Object.assign(original, patch); expect(() => compareQuoteRevision(original, revision)).toThrow('revision_link_invalid');
  }
});
it('inconsistent totals, currency, precision, duplicate IDs and stale percentage metadata are rejected', () => {
  for (const mutate of [(q: Quote) => { q.amount = 271; }, (q: Quote) => { q.currency = 'USD'; }, (q: Quote) => { q.positions[0].total = 999; }, (q: Quote) => { q.positions[0].unitPrice = 100.00001; }, (q: Quote) => { q.positions[0].quantity = NaN; }, (q: Quote) => { q.positions[1].id = q.positions[0].id; }, (q: Quote) => { q.positions[0].priceAdjustment = { type: 'discount', baseUnitPrice: 100, percent: 10 }; }]) {
    const { original, revision } = comparisonFixture(); mutate(revision); expect(() => compareQuoteRevision(original, revision)).toThrow('revision_totals_invalid');
  }
});
it('errors distinguish unknown linkage, inconsistent figures and network failures', () => {
  expect(quoteComparisonErrorText(new Error('revision_positions_unknown'))).toMatch(/ältere Revision/); expect(quoteComparisonErrorText(new Error('revision_totals_invalid'))).toMatch(/nicht eindeutig geprüft/); expect(quoteComparisonErrorText(new Error('network'))).toMatch(/nichts gespeichert/);
});
