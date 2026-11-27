import { createHash } from 'node:crypto';
import type { DocumentTextSource } from './documentTextExtraction';
import { hashPurchaseOrderDispatchSnapshot, type PurchaseOrderDispatchSnapshot } from './purchaseOrderDispatch';

export type SupplierOrderDocument = {
  schemaVersion: 1;
  kind: 'PURCHASE_ORDER' | 'SUPPLIER_ORDER_CONFIRMATION';
  format: DocumentTextSource;
  documentNumber?: string;
  documentDate?: string;
  supplierName?: string;
  orderReferences: string[];
  expectedDate?: string;
  currency?: string;
  netAmount?: number;
  positions: Array<{ lineNumber: number; description: string; quantity: number; unit: string; unitPrice: number; netAmount: number; expectedDate?: string }>;
  confidence: number;
  reviewReasons: string[];
};
export const orderDocumentKey = (value: string) => value.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de-DE');
export const orderDocumentUnit = (value: string) => {
  const unit = orderDocumentKey(value).replace(/\.$/, '');
  return ['stk', 'stück', 'stueck', 'pcs', 'c62'].includes(unit) ? 'piece' : unit;
};
const dateOnly = (value?: string) => {
  if (!value) return undefined;
  const iso = /^\d{2}\.\d{2}\.\d{4}$/.test(value) ? value.split('.').reverse().join('-') : value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined;
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === iso ? iso : undefined;
};
// Explicit German decimals or ungrouped international decimals. Ambiguous 1.234 is never guessed.
const decimal = (value: string, digits: number) => {
  const german = new RegExp(`^(?:\\d+|\\d{1,3}(?:\\.\\d{3})+),\\d{1,${digits}}$`);
  const plain = new RegExp(`^\\d+(?:\\.\\d{1,${digits}})?$`);
  if (/^\d{1,3}\.\d{3}$/.test(value) || (!german.test(value) && !plain.test(value))) return undefined;
  const parsed = Number(value.includes(',') ? value.replaceAll('.', '').replace(',', '.') : value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed * 10 ** digits <= Number.MAX_SAFE_INTEGER ? parsed : undefined;
};
const capture = (text: string, expression: RegExp) => expression.exec(text)?.[1]?.trim();

/** Conservative, explicit-layout extraction. Unknown rows/columns block import, not silently disappear. */
export function extractSupplierOrderDocument(textInput: string, format: DocumentTextSource, confidence: number): SupplierOrderDocument | null {
  const text = textInput.replace(/\r/g, '').replace(/[\t\u00a0]/g, ' ');
  const ab = /^\s*Auftragsbest[aä]tigung(?:\s+(?:Nr\.?\s*[:#]?\s*)?[A-Z0-9][A-Z0-9/._-]*)?\s*$/im.test(text);
  const order = /^\s*Bestellung(?:\s+(?:Nr\.?\s*[:#]?\s*)?[A-Z0-9][A-Z0-9/._-]*)?\s*$/im.test(text);
  if (!ab && !order) return null;
  const reviewReasons: string[] = [];
  for (const label of ['Lieferant', '(?:Datum|Bestelldatum|Best[aä]tigungsdatum|AB[- ]Datum)', '(?:Best[aä]tigter Liefertermin|Gew[uü]nschter Liefertermin|Liefertermin|Lieferdatum)', '(?:AB[- ]?(?:Nr\\.?|Nummer)|Auftragsbest[aä]tigungs(?:nummer|nr\\.?)|Best[aä]tigungsnummer)', 'W[aä]hrung']) {
    if (Array.from(text.matchAll(new RegExp(`^\\s*${label}\\s*:`, 'gim'))).length > 1) reviewReasons.push('HEADER_NOT_UNIQUE');
  }
  if ((ab && order) || /^\s*(?:Rechnung|Gutschrift|Lieferschein)(?:\s|:|$)/im.test(text)) reviewReasons.push('MIXED_DOCUMENT');
  const kind = ab ? 'SUPPLIER_ORDER_CONFIRMATION' : 'PURCHASE_ORDER';
  const documentNumber = capture(text, ab
    ? /^\s*(?:AB[- ]?(?:Nr\.?|Nummer)|Auftragsbest[aä]tigungs(?:nummer|nr\.?)|Best[aä]tigungsnummer)\s*[:#]\s*([A-Z0-9][A-Z0-9/._-]{0,119})\s*$/im
    : /^\s*Bestell(?:nummer|nr\.?)\s*[:#]\s*([A-Z0-9][A-Z0-9/._-]{0,119})\s*$/im);
  const supplierName = capture(text, /^\s*Lieferant\s*:\s*([^\n]{1,200})\s*$/im);
  const rawDate = capture(text, /^\s*(?:Datum|Bestelldatum|Best[aä]tigungsdatum|AB[- ]Datum)\s*:\s*([^\n]+)\s*$/im);
  const documentDate = dateOnly(rawDate);
  const rawExpectedDate = capture(text, /^\s*(?:Best[aä]tigter Liefertermin|Gew[uü]nschter Liefertermin|Liefertermin|Lieferdatum)\s*:\s*([^\n]+)\s*$/im);
  const expectedDate = dateOnly(rawExpectedDate);
  const orderReferences = [...new Set(Array.from(text.matchAll(/^\s*(?:Ihre\s+)?Bestell(?:nummer|nr\.?)\s*[:#]\s*([A-Z0-9][A-Z0-9/._-]{0,119})\s*$/gim), match => match[1]))];
  const currencyLabel = capture(text, /^\s*W[aä]hrung\s*:\s*([A-Z]{3})\s*$/im)?.toUpperCase();
  const currencies = [...new Set(Array.from(text.matchAll(/\b(EUR|USD|GBP|CHF)\b|€/g), match => match[1] ?? 'EUR'))];
  if (currencyLabel) currencies.push(currencyLabel);
  const currency = new Set(currencies).size === 1 ? currencies[0] : undefined;
  const totals = Array.from(text.matchAll(/^\s*(?:Nettobetrag|Nettosumme|Gesamt\s+netto)\s*:\s*([\d.,]+)(?:\s*(?:EUR|USD|GBP|CHF|€))?\s*$/gim), match => decimal(match[1], 2));
  const netAmount = totals.length === 1 ? totals[0] : undefined;
  const positions: SupplierOrderDocument['positions'] = [];
  let table: 'without-date' | 'with-date' | null = null;
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim().replace(/ +/g, ' ');
    if (/^Pos\.? Bezeichnung Menge Einheit (?:Einzelpreis|E-Preis) (?:Gesamtpreis|Gesamt)(?: Liefertermin)?$/i.test(line)) {
      table = / Liefertermin$/i.test(line) ? 'with-date' : 'without-date'; continue;
    }
    if (/^Pos\.?\s/i.test(line)) { table = null; reviewReasons.push('UNSUPPORTED_POSITION_COLUMNS'); continue; }
    if (!table || !/^\d+\s/.test(line)) continue;
    const match = /^(\d+)\s+(.+?)\s+([\d.,]+)\s+(Stk\.?|Stück|stueck|pcs|kg|t|m|m²|m³|Std\.?|h|Psch\.?)\s+([\d.,]+)\s+([\d.,]+)(?:\s*(?:EUR|USD|GBP|CHF|€))?(?:\s+(\d{2}\.\d{2}\.\d{4}|\d{4}-\d{2}-\d{2}))?$/i.exec(line);
    if (!match) { reviewReasons.push('UNREADABLE_POSITION'); continue; }
    const lineNumber = Number(match[1]); const quantity = decimal(match[3], 3);
    const unitPrice = decimal(match[5], 4); const amount = decimal(match[6], 2); const expected = dateOnly(match[7]);
    if (!Number.isSafeInteger(lineNumber) || lineNumber <= 0 || positions.some(position => position.lineNumber === lineNumber)
      || quantity === undefined || quantity <= 0 || unitPrice === undefined || amount === undefined
      || Math.abs(Math.round(quantity * unitPrice * 100) / 100 - amount) > 0.011
      || (table === 'with-date' && !expected) || (table === 'without-date' && match[7])) {
      reviewReasons.push('INVALID_POSITION'); continue;
    }
    positions.push({ lineNumber, description: match[2], quantity, unit: match[4], unitPrice, netAmount: amount, ...(expected ? { expectedDate: expected } : {}) });
  }
  if (!documentNumber) reviewReasons.push('DOCUMENT_NUMBER_MISSING');
  if (!documentDate) reviewReasons.push('DOCUMENT_DATE_MISSING');
  if (!supplierName) reviewReasons.push('SUPPLIER_MISSING');
  if (!currency) reviewReasons.push('CURRENCY_UNCLEAR');
  if (netAmount === undefined) reviewReasons.push('NET_AMOUNT_MISSING');
  if (!positions.length || positions.length > 100) reviewReasons.push('POSITIONS_MISSING_OR_TOO_MANY');
  if (positions.length && netAmount !== undefined && Math.abs(positions.reduce((sum, position) => sum + Math.round(position.netAmount * 100), 0) - Math.round(netAmount * 100)) > 1) reviewReasons.push('TOTAL_MISMATCH');
  if (rawExpectedDate && !expectedDate) reviewReasons.push('DELIVERY_DATE_UNRESOLVED');
  if (ab && !expectedDate && positions.some(position => !position.expectedDate)) reviewReasons.push('DELIVERY_DATE_MISSING');
  if (!ab && orderReferences.length !== 1) reviewReasons.push('ORDER_REFERENCE_NOT_UNIQUE');
  if (ab && orderReferences.length !== 1) reviewReasons.push('ORDER_REFERENCE_NOT_UNIQUE');
  if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1 || (format === 'OCR' && confidence < 0.85)) reviewReasons.push('TEXT_CONFIDENCE_REVIEW');
  return { schemaVersion: 1, kind, format, documentNumber, documentDate, supplierName, orderReferences, expectedDate, currency, netAmount, positions, confidence, reviewReasons: [...new Set(reviewReasons)] };
}
export const hashSupplierOrderDocument = (document: SupplierOrderDocument) => createHash('sha256').update(JSON.stringify(document)).digest('hex');
export type ConfirmationOrderCandidate = {
  id: string; organizationId: string; number: string; supplierName: string; version: number; status: string;
  dispatches: Array<{ id: string; orderVersion: number; status: string; snapshotHash: string; snapshot: PurchaseOrderDispatchSnapshot; createdAt: string; commerciallyCurrent?: boolean }>;
};
export function buildSupplierConfirmationProposal(document: SupplierOrderDocument, organizationId: string, orders: ConfirmationOrderCandidate[]) {
  const reasons = new Set(document.reviewReasons);
  if (document.kind !== 'SUPPLIER_ORDER_CONFIRMATION') reasons.add('NOT_SUPPLIER_CONFIRMATION');
  const matches = orders.filter(order => order.organizationId === organizationId && document.orderReferences.length === 1
    && orderDocumentKey(order.number) === orderDocumentKey(document.orderReferences[0]));
  const order = matches.length === 1 ? matches[0] : undefined;
  if (!order) reasons.add('ORDER_NOT_UNIQUE');
  if (order && orderDocumentKey(order.supplierName) !== orderDocumentKey(document.supplierName ?? '')) reasons.add('SUPPLIER_MISMATCH');
  if (order && !['ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED'].includes(order.status)) reasons.add('ORDER_NOT_DISPATCHED');
  const dispatches = order?.dispatches.filter(dispatch => ['SENT', 'RECORDED'].includes(dispatch.status)).sort((a, b) => b.orderVersion - a.orderVersion || b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id)) ?? [];
  const dispatch = dispatches[0]; const snapshot = dispatch?.snapshot;
  if (!dispatch) reasons.add('DISPATCH_MISSING');
  if (snapshot && (snapshot.schemaVersion !== 1 || snapshot.order.id !== order?.id || snapshot.order.number !== order?.number
    || snapshot.order.version !== dispatch.orderVersion || hashPurchaseOrderDispatchSnapshot(snapshot) !== dispatch.snapshotHash)) reasons.add('DISPATCH_EVIDENCE_INVALID');
  if (dispatch && !(dispatch.commerciallyCurrent ?? dispatch.orderVersion === order?.version)) reasons.add('DISPATCH_REVISION_NOT_CURRENT');
  const assigned = new Set<string>();
  const lines = document.positions.map(position => {
    const candidates = snapshot?.lines.filter(line => orderDocumentKey(line.name) === orderDocumentKey(position.description)
      && orderDocumentUnit(line.unit) === orderDocumentUnit(position.unit)) ?? [];
    const line = candidates.length === 1 ? candidates[0] : undefined;
    const deviations: string[] = [];
    if (!line || assigned.has(line.id)) reasons.add('POSITION_NOT_UNIQUE');
    if (line) {
      assigned.add(line.id);
      if (Number(line.quantity) !== position.quantity) deviations.push('QUANTITY_CHANGED');
      if (Math.abs(Number(line.unitPrice) - position.unitPrice) > 0.00005) deviations.push('PRICE_CHANGED');
      if ((snapshot?.order.expectedDate?.slice(0, 10) ?? null) !== (position.expectedDate ?? document.expectedDate ?? null)) deviations.push('DELIVERY_DATE_CHANGED');
    }
    return { ...position, orderLineId: line?.id ?? null, orderedQuantity: line ? Number(line.quantity) : null,
      orderedUnitPrice: line ? Number(line.unitPrice) : null, confirmedExpectedDate: position.expectedDate ?? document.expectedDate ?? null, deviations };
  });
  if (snapshot && assigned.size !== snapshot.lines.length) reasons.add('ORDER_POSITIONS_MISSING');
  const deviations = [...new Set(lines.flatMap(line => line.deviations))];
  if (snapshot && document.currency !== snapshot.order.currency) deviations.push('CURRENCY_CHANGED');
  if (snapshot && document.netAmount !== undefined && Math.abs(document.netAmount - Number(snapshot.order.totalAmount)) > 0.011) deviations.push('TOTAL_CHANGED');
  return { decision: reasons.size ? 'REVIEW_REQUIRED' as const : 'READY_FOR_CONFIRMATION' as const,
    orderId: order?.id ?? null, orderNumber: order?.number ?? null, expectedOrderVersion: order?.version ?? null,
    dispatchId: dispatch?.id ?? null, dispatchOrderVersion: dispatch?.orderVersion ?? null,
    status: deviations.length ? 'DEVIATION' as const : 'CONFIRMED' as const,
    reasons: [...reasons], deviations, lines };
}
