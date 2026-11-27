import type { DocumentTextSource } from './documentTextExtraction';

export type DeliveryNoteExtraction = {
  kind: 'SUPPLIER_DELIVERY_NOTE';
  format: DocumentTextSource;
  deliveryNoteNumber?: string;
  deliveryDate?: string;
  supplierName?: string;
  orderReferences: string[];
  positions: Array<{ lineNumber: number; description: string; deliveredQuantity: number; unit: string }>;
  reviewReasons: string[];
  confidence: number;
};

// Deliberately narrow first supported layout. Never infer delivered quantities from
// an unlabeled column, ordered quantities, prices, or outstanding quantities.
export const extractDeliveryNoteFromText = (
  input: string, format: DocumentTextSource, confidence: number,
): DeliveryNoteExtraction | null => {
  const text = input.replace(/\r/g, '').replace(/[\t\u00a0]/g, ' ');
  if (!/^\s*Lieferschein(?:\s*(?:Nr\.?|nummer)?\s*[:#]?\s*[A-Z0-9][A-Z0-9/._-]*)?\s*$/im.test(text)) return null;
  // Mixed documents require separate classification, not a delivery proposal.
  if (/^\s*(?:Rechnung|Gutschrift|Rechnungsnummer|Rechnungsnr\.?)(?:\s|:|$)/im.test(text)) return null;
  const capture = (pattern: RegExp) => pattern.exec(text)?.[1]?.trim();
  const deliveryNoteNumber = capture(/(?:Lieferschein(?:nummer|\s*-?\s*Nr\.?)?)\s*[:#]\s*([A-Z0-9][A-Z0-9/._-]*)/i);
  const supplierName = capture(/^\s*(?:Lieferant|Absender)\s*:\s*([^\n]+)/im);
  const rawDate = capture(/^\s*Lieferdatum\s*:\s*(\d{2}\.\d{2}\.\d{4})\s*$/im);
  const iso = rawDate?.split('.').reverse().join('-');
  const date = iso ? new Date(`${iso}T00:00:00Z`) : null;
  const deliveryDate = date && Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === iso ? iso : undefined;
  const orderReferences = [...new Set(Array.from(text.matchAll(/^\s*Bestell(?:nummer|nr\.?)\s*:\s*([A-Z0-9][A-Z0-9/._-]*)\s*$/gim), match => match[1]))];
  const positions: DeliveryNoteExtraction['positions'] = [];
  const reviewReasons: string[] = [];
  let inTable = false;
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim().replace(/ +/g, ' ');
    if (/^Pos\.?\s+Bezeichnung\s+Geliefert\s+Einheit$/i.test(line)) { inTable = true; continue; }
    if (/^Pos\.?\s+Bezeichnung\b/i.test(line)) {
      inTable = false; reviewReasons.push('UNSUPPORTED_QUANTITY_COLUMNS'); continue;
    }
    if (!inTable || !/^\d+\s/.test(line)) continue;
    const match = /^(\d+)\s+(.+?)\s+(\d+(?:,\d{1,3})?)\s+(Stk\.?|Stück|kg|m|m²|m³|t)$/i.exec(line);
    if (!match || /\s\d+(?:[.,]\d+)?(?:\s|$)/.test(match[2])) {
      reviewReasons.push('AMBIGUOUS_POSITION'); continue;
    }
    const deliveredQuantity = Number(match[3].replace(',', '.'));
    const lineNumber = Number(match[1]);
    if (!Number.isSafeInteger(lineNumber) || lineNumber <= 0 || !Number.isFinite(deliveredQuantity) || deliveredQuantity <= 0
      || positions.some(position => position.lineNumber === lineNumber)) {
      reviewReasons.push('INVALID_OR_DUPLICATE_POSITION'); continue;
    }
    positions.push({ lineNumber, description: match[2], deliveredQuantity, unit: match[4] });
  }
  if (!deliveryNoteNumber) reviewReasons.push('DELIVERY_NOTE_NUMBER_MISSING');
  if (!deliveryDate) reviewReasons.push('DELIVERY_DATE_MISSING_OR_INVALID');
  if (!supplierName) reviewReasons.push('SUPPLIER_MISSING');
  if (!orderReferences.length) reviewReasons.push('ORDER_REFERENCE_MISSING');
  if (!positions.length) reviewReasons.push('DELIVERED_POSITIONS_MISSING');
  if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1 || (format === 'OCR' && confidence < 0.85)) reviewReasons.push('TEXT_CONFIDENCE_REVIEW');
  // Multiple orders require explicit position-level allocation, not one shared total.
  if (orderReferences.length > 1) reviewReasons.push('MULTIPLE_ORDERS_REQUIRE_ALLOCATION');
  return { kind: 'SUPPLIER_DELIVERY_NOTE', format, deliveryNoteNumber, deliveryDate, supplierName,
    orderReferences, positions, reviewReasons: [...new Set(reviewReasons)], confidence };
};
