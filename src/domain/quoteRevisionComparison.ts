import type { Quote, QuotePosition } from '@/services/api/quotes.api';
import { documentCommercialTotals, parseDocumentAdjustment } from '@/domain/documentAdjustment';
import { quoteDraftRowAmounts } from '@/domain/quoteDraft';
import { parseQuoteRevisionPositionLinks } from '../../backend/common/src/quoteRevisionLinks';

export type RevisionFieldChange = { field: string; before: string; after: string };
export type RevisionRowComparison = { key: string; status: 'added' | 'removed' | 'changed' | 'unchanged'; before?: QuotePosition; after?: QuotePosition; beforePosition?: number; afterPosition?: number; reordered: boolean; changes: RevisionFieldChange[] };
export class QuoteRevisionComparisonError extends Error {}
const fail = (code: string): never => { throw new QuoteRevisionComparisonError(code); };
const canonical = (value: unknown): string => {
  if (value == null) return 'null';
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (typeof value === 'object') return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(',')}}`;
  return JSON.stringify(value);
};
const decimal = (value: number, places: number) => value.toLocaleString('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: places });
const adjustmentText = (value: QuotePosition['priceAdjustment']) => value ? `${value.type === 'discount' ? 'Nachlass' : 'Zuschlag'} ${decimal(value.percent, 2)} % auf ${decimal(value.baseUnitPrice, 4)} € Basis-EP` : 'Keine';
const documentTermText = (value: Quote['documentAdjustment']) => value ? `${value.reason} · ${value.type === 'discount' ? 'Nachlass' : 'Zuschlag'} ${decimal(value.value, 2)} ${value.mode === 'percent' ? '%' : '€ netto'}` : 'Keine';
const cents = (value: string) => { const [whole, fraction] = value.split('.'); return BigInt(whole) * 100n + BigInt(fraction ?? '0'); };
const centText = (value: bigint) => { const absolute = value < 0n ? -value : value; return `${value < 0n ? '-' : ''}${absolute / 100n}.${String(absolute % 100n).padStart(2, '0')}`; };

function validatedTotals(quote: Quote) {
  if (quote.currency !== 'EUR' || !Array.isArray(quote.positions) || !quote.positions.length || quote.positions.length > 500 || !Number.isFinite(quote.amount)) return fail('revision_totals_invalid');
  const ids = new Set<string>();
  for (const row of quote.positions) {
    if (!row || typeof row.id !== 'string' || !row.id || ids.has(row.id) || !Number.isFinite(row.quantity) || !Number.isFinite(row.unitPrice) || (row.category != null && (typeof row.category !== 'string' || row.category.length > 64)) || typeof row.description !== 'string' || !row.description.trim() || row.description.length > 4000 || (row.title != null && (typeof row.title !== 'string' || row.title.length > 150)) || typeof row.unit !== 'string' || !row.unit.trim() || row.unit.length > 24) return fail('revision_totals_invalid');
    ids.add(row.id);
    if (row.priceAdjustment) {
      const price = row.priceAdjustment;
      if (Object.keys(price).some(key => !['type', 'baseUnitPrice', 'percent'].includes(key)) || !Number.isFinite(price.baseUnitPrice) || !Number.isFinite(price.percent)) return fail('revision_totals_invalid');
      const computed = quoteDraftRowAmounts({ quantity: '1', baseUnitPrice: String(price.baseUnitPrice), adjustmentType: price.type, percent: String(price.percent) });
      if (!computed || computed.unitPrice !== row.unitPrice) return fail('revision_totals_invalid');
    }
  }
  try {
    const totals = documentCommercialTotals(quote.positions, 0, quote.documentAdjustment);
    if (Number(totals.subtotalAmount) !== quote.amount || quote.positions.some((row, index) => !Number.isFinite(row.total) || row.total !== Number(totals.netAmounts[index]))) return fail('revision_totals_invalid');
    return totals;
  } catch { return fail('revision_totals_invalid'); }
}

/** Compares saved central records only. Never guesses identity from text or row number. */
export function compareQuoteRevision(original: Quote, revision: Quote) {
  for (const quote of [original, revision]) {
    if (!quote || ![quote.id, quote.customerId].every(value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value)) || typeof quote.number !== 'string' || !quote.number.trim() || quote.number.length > 128 || typeof quote.projectName !== 'string' || !quote.projectName.trim() || quote.projectName.length > 250 || typeof quote.updatedAt !== 'string' || !Number.isFinite(Date.parse(quote.updatedAt)) || new Date(quote.updatedAt).toISOString() !== quote.updatedAt || typeof quote.validUntil !== 'string' || (quote.validUntil && (!/^\d{4}-\d{2}-\d{2}$/.test(quote.validUntil) || !Number.isFinite(Date.parse(quote.validUntil)) || new Date(quote.validUntil).toISOString().slice(0, 10) !== quote.validUntil))) return fail('revision_link_invalid');
  }
  const receipt = revision.previousRevision;
  if (!receipt || original.id === revision.id || receipt.sourceQuoteId !== original.id || receipt.sourceNumber !== original.number || receipt.sourceVersion !== original.updatedAt || original.customerId !== revision.customerId || original.nextRevision?.targetQuoteId !== revision.id || original.nextRevision.targetNumber !== revision.number) return fail('revision_link_invalid');
  const links = parseQuoteRevisionPositionLinks(receipt.positionLinks);
  if (!links) return fail('revision_positions_unknown');
  const beforeTotals = validatedTotals(original); const afterTotals = validatedTotals(revision);
  const sourceById = new Map(original.positions.map((row, index) => [row.id, { row, index }]));
  const targetById = new Map(revision.positions.map((row, index) => [row.id, { row, index }]));
  if (links.length !== sourceById.size || links.some(link => !sourceById.has(link.sourceItemId)) || revision.positions.some(row => sourceById.has(row.id))) return fail('revision_link_invalid');
  const linkByTarget = new Map(links.map(link => [link.targetItemId, link]));
  const retainedBefore = original.positions.filter(row => links.some(link => link.sourceItemId === row.id && targetById.has(link.targetItemId))).map(row => row.id);
  const retainedAfter = revision.positions.flatMap(row => { const link = linkByTarget.get(row.id); return link ? [link.sourceItemId] : []; });
  const rows: RevisionRowComparison[] = revision.positions.map((after, index) => {
    const link = linkByTarget.get(after.id);
    if (!link) return { key: after.id, status: 'added', after, afterPosition: index + 1, reordered: false, changes: [] };
    const before = sourceById.get(link.sourceItemId)!;
    const changes: RevisionFieldChange[] = [];
    const field = (name: string, oldValue: string, newValue: string) => { if (oldValue !== newValue) changes.push({ field: name, before: oldValue || '—', after: newValue || '—' }); };
    field('Überschrift', before.row.title ?? '', after.title ?? ''); field('Leistungsbeschreibung', before.row.description, after.description);
    field('Menge', decimal(before.row.quantity, 8), decimal(after.quantity, 8)); field('Einheit', before.row.unit, after.unit);
    field('Abrechnungs-EP netto (€)', decimal(before.row.unitPrice, 4), decimal(after.unitPrice, 4));
    field('Kategorie', before.row.category || 'other', after.category || 'other');
    if (canonical(before.row.priceAdjustment) !== canonical(after.priceAdjustment)) changes.push({ field: 'Positionsanpassung', before: adjustmentText(before.row.priceAdjustment), after: adjustmentText(after.priceAdjustment) });
    const reordered = retainedBefore.indexOf(link.sourceItemId) !== retainedAfter.indexOf(link.sourceItemId);
    return { key: after.id, status: changes.length || reordered ? 'changed' : 'unchanged', before: before.row, after, beforePosition: before.index + 1, afterPosition: index + 1, reordered, changes };
  });
  for (const link of links) {
    if (targetById.has(link.targetItemId)) continue;
    const before = sourceById.get(link.sourceItemId)!;
    rows.push({ key: `removed:${before.row.id}`, status: 'removed', before: before.row, beforePosition: before.index + 1, reordered: false, changes: [] });
  }
  const headerChanges: RevisionFieldChange[] = [];
  if (original.projectName !== revision.projectName) headerChanges.push({ field: 'Bauvorhaben', before: original.projectName, after: revision.projectName });
  if (original.validUntil !== revision.validUntil) headerChanges.push({ field: 'Gültig bis', before: original.validUntil || 'Keine Frist', after: revision.validUntil || 'Keine Frist' });
  const originalTerm = parseDocumentAdjustment(original.documentAdjustment); const revisedTerm = parseDocumentAdjustment(revision.documentAdjustment);
  if (canonical(originalTerm) !== canonical(revisedTerm)) headerChanges.push({ field: 'Gesamtbeleg-Kondition', before: documentTermText(originalTerm), after: documentTermText(revisedTerm) });
  const templateChanged = canonical(original.documentTemplate) !== canonical(revision.documentTemplate);
  const counts = { added: 0, removed: 0, changed: 0, unchanged: 0 };
  rows.forEach(row => { counts[row.status]++; });
  const delta = cents(afterTotals.subtotalAmount) - cents(beforeTotals.subtotalAmount);
  return { rows, counts, headerChanges, templateChanged, beforeTotals, afterTotals, deltaNet: centText(delta), changed: counts.added + counts.removed + counts.changed > 0 || headerChanges.length > 0 || templateChanged || delta !== 0n };
}

export function quoteComparisonErrorText(error: unknown) {
  const code = error instanceof Error ? error.message : '';
  if (code === 'revision_positions_unknown') return 'Für diese ältere Revision fehlt die eindeutige Positionszuordnung. Die App ordnet Positionen nicht anhand ähnlicher Texte oder Nummern zu.';
  if (code === 'revision_totals_invalid') return 'Preise, Konditionen oder Währung konnten nicht eindeutig geprüft werden. Der Vergleich wird nicht als verlässlicher Stand angezeigt.';
  if (code === 'revision_link_invalid') return 'Original und Revision konnten nicht eindeutig miteinander verknüpft werden. Bitte den zentralen Stand prüfen.';
  return 'Original und Revision konnten nicht vollständig geladen werden. Es wurde nichts gespeichert oder freigegeben.';
}
