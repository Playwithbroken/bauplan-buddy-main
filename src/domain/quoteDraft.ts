import { documentCommercialTotals, type DocumentAdjustment } from './documentAdjustment';
export type DocumentAdjustmentDraft = { type: 'none' | 'discount' | 'surcharge'; mode: 'percent' | 'fixed'; value: string; reason: string };
export function quoteDraftCommercialTotals(rows: QuoteDraftRow[], draft: DocumentAdjustmentDraft) {
  const prepared = quoteDraftPositions(rows);
  if (!prepared || !['none', 'discount', 'surcharge'].includes(draft.type) || !['percent', 'fixed'].includes(draft.mode)) return null;
  if (draft.type !== 'none' && !/^\d{1,13}(?:[.,]\d{1,2})?$/.test(draft.value.trim())) return null;
  const documentAdjustment: DocumentAdjustment | null = draft.type === 'none' ? null : { type: draft.type, mode: draft.mode, value: Number(draft.value.trim().replace(',', '.')), reason: draft.reason };
  try {
    const totals = documentCommercialTotals(prepared.positions, 0, documentAdjustment);
    return { ...prepared, totals, documentAdjustment: totals.documentAdjustment ? { type: totals.documentAdjustment.type, mode: totals.documentAdjustment.mode, value: totals.documentAdjustment.value, reason: totals.documentAdjustment.reason } : null };
  }
  catch { return null; }
}

export type QuotePriceAdjustment = { type: 'discount' | 'surcharge'; baseUnitPrice: number; percent: number };
export type QuoteDraftRow = { id?: string; key: string; title: string; description: string; quantity: string; unit: string; baseUnitPrice: string; adjustmentType: 'none' | 'discount' | 'surcharge'; percent: string; category: string };

// Integer decimal arithmetic, matching the server's ROUND_HALF_UP (EP: 4, amount: 2).
const scaled = (value: string, places: number, max: bigint): bigint | null => {
  const text = value.trim().replace(',', '.');
  if (!new RegExp(`^\\d{1,20}(?:\\.\\d{1,${places}})?$`).test(text)) return null;
  const [whole, fraction = ''] = text.split('.');
  const scale = places === 8 ? 100000000n : places === 4 ? 10000n : 100n;
  const number = BigInt(whole) * scale + BigInt(fraction.padEnd(places, '0'));
  return number <= max ? number : null;
};
const halfUp = (value: bigint, divisor: bigint) => (value + divisor / 2n) / divisor;
export const quoteDecimalText = (value: number, places: number) => Number.isFinite(value) ? value.toFixed(places).replace(/\.?0+$/, '') || '0' : '';

export function quoteDraftRowAmounts(row: Pick<QuoteDraftRow, 'quantity' | 'baseUnitPrice' | 'adjustmentType' | 'percent'>) {
  const quantity = scaled(row.quantity, 8, 100000000000000000n);
  const base = scaled(row.baseUnitPrice, 4, 10000000000000000n);
  const percent = row.adjustmentType === 'none' ? 0n : scaled(row.percent, 2, row.adjustmentType === 'discount' ? 10000n : 100000n);
  if (quantity == null || quantity === 0n || base == null || percent == null || !['none', 'discount', 'surcharge'].includes(row.adjustmentType)) return null;
  const factor = 10000n + (row.adjustmentType === 'discount' ? -percent : percent);
  const price = halfUp(base * factor, 10000n);
  const cents = halfUp(quantity * price, 10000000000n);
  if (price > 10000000000000000n || cents > 100000000000000n) return null;
  const unitPrice = Number(price) / 10000; const baseUnitPrice = Number(base) / 10000;
  const quantityNumber = Number(quantity) / 100000000; const quantityText = String(quantityNumber);
  // The API currently uses JSON numbers. Refuse values that would lose digits
  // during that conversion rather than previewing a different server amount.
  if (scaled(String(unitPrice), 4, 10000000000000000n) !== price || scaled(String(baseUnitPrice), 4, 10000000000000000n) !== base || scaled(quantityText.includes('e') ? quoteDecimalText(quantityNumber, 8) : quantityText, 8, 100000000000000000n) !== quantity) return null;
  return { unitPrice, total: Number(cents) / 100, cents,
    priceAdjustment: row.adjustmentType === 'none' ? null : { type: row.adjustmentType, baseUnitPrice, percent: Number(percent) / 100 } as QuotePriceAdjustment };
}

export function quoteDraftPositions(rows: QuoteDraftRow[]) {
  if (!rows.length || rows.length > 500) return null;
  let cents = 0n;
  const positions = [];
  for (const row of rows) {
    const amount = quoteDraftRowAmounts(row);
    if (!amount || !row.description.trim() || row.description.length > 4000 || row.title.length > 150 || !row.unit.trim() || row.unit.length > 24 || row.category.length > 64) return null;
    cents += amount.cents;
    positions.push({ ...(row.id ? { id: row.id } : {}), title: row.title.trim() || undefined, description: row.description.trim(), quantity: Number(row.quantity.trim().replace(',', '.')), unit: row.unit.trim(), unitPrice: amount.unitPrice, total: amount.total, category: row.category || undefined, priceAdjustment: amount.priceAdjustment });
  }
  if (cents > 100000000000000n) return null;
  return { positions, total: Number(cents) / 100 };
}

export function quoteEditErrorText(error: unknown) {
  const value = error && typeof error === 'object' ? error as { code?: string; message?: string; statusCode?: number } : {};
  const code = `${value.code ?? ''} ${value.message ?? ''}`;
  if (code.includes('document_adjustment_invalid')) return 'Gesamtbeleg-Anpassung prüfen: Bezeichnung erforderlich, höchstens zwei Nachkommastellen und kein Nachlass über der Positionssumme.';
  if (code.includes('quote_revision_conflict')) return 'Das Angebot wurde zwischenzeitlich geändert. Ihre Eingaben bleiben erhalten. Bitte den aktuellen Stand separat prüfen; nichts wurde überschrieben.';
  if (code.includes('quote_document_locked') || code.includes('quote_dispatch_pending')) return 'Dieses Angebot ist bereits versendet, zur Versendung vorgemerkt oder weiterverwendet. Es kann nicht mehr als Entwurf überschrieben werden.';
  if (code.includes('customer_not_active')) return 'Der Kunde ist nicht mehr aktiv. Bitte die Stammdaten prüfen.';
  if (value.statusCode === 403) return 'Keine Berechtigung zum Bearbeiten dieses Angebots.';
  if (value.statusCode === 400) return 'Die Eingaben wurden nicht akzeptiert. Bitte Datum, Positionen und Preise prüfen.';
  return 'Speichern wurde nicht bestätigt. Ihre Eingaben bleiben erhalten. Vor erneutem Speichern bitte den zentralen Stand prüfen.';
}
