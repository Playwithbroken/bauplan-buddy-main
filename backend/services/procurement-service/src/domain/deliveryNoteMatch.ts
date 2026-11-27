import type { DeliveryNoteExtraction } from './deliveryNoteExtraction';
import { normalizeDeliveryNoteNumber } from './receiptDuplicate';

export type DeliveryOrderCandidate = {
  id: string; organizationId: string; number: string; version: number;
  supplierId: string; supplierName: string; status: string; deliveryNoteNumbers: string[];
  lines: Array<{ id: string; description: string; unit: string; quantity: number; receivedQuantity: number }>;
};

// Preserve punctuation and dimensions; "AB-12" is not "AB12", and m² is not m.
const normalized = (value: string) => value.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de-DE');
const unitKey = (value: string) => {
  const unit = normalized(value).replace(/\.$/, '');
  return ['stk', 'stück', 'stueck', 'c62', 'pcs'].includes(unit) ? 'piece' : unit;
};
const milli = (value: number) => {
  const scaled = value * 1000;
  const rounded = Math.round(scaled);
  return Number.isFinite(value) && value >= 0 && Number.isSafeInteger(rounded)
    && Math.abs(scaled - rounded) < 0.000001 ? rounded : null;
};

/** Pure proposal only. Caller must recheck tenant, versions and duplicates in the booking transaction. */
export const buildDeliveryNoteMatchProposal = (note: DeliveryNoteExtraction, organizationId: string, candidates: DeliveryOrderCandidate[]) => {
  const reasons = new Set(note.reviewReasons);
  if (!organizationId.trim()) reasons.add('TENANT_MISSING');
  if (!note.deliveryNoteNumber?.trim() || !note.supplierName?.trim() || !note.deliveryDate) reasons.add('HEADER_INCOMPLETE');
  const date = note.deliveryDate && /^\d{4}-\d{2}-\d{2}$/.test(note.deliveryDate) ? new Date(`${note.deliveryDate}T00:00:00Z`) : null;
  if (!date || !Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== note.deliveryDate) reasons.add('DELIVERY_DATE_INVALID');
  if (!Number.isFinite(note.confidence) || note.confidence < 0 || note.confidence > 1
    || (note.format === 'OCR' && note.confidence < 0.85)) reasons.add('TEXT_CONFIDENCE_REVIEW');
  const references = [...new Set(note.orderReferences.map(normalized))];
  if (references.length !== 1 || !references[0]) reasons.add('SINGLE_ORDER_REFERENCE_REQUIRED');
  const ownOrders = candidates.filter(order => Boolean(organizationId) && order.organizationId === organizationId);
  const matches = references.length === 1 ? ownOrders.filter(order => normalized(order.number) === references[0]) : [];
  const order = matches.length === 1 ? matches[0] : undefined;
  if (!order) reasons.add('ORDER_NOT_UNIQUE');
  if (order) {
    if (!note.supplierName || normalized(order.supplierName) !== normalized(note.supplierName)) reasons.add('SUPPLIER_MISMATCH');
    if (!['ORDERED', 'PARTIALLY_RECEIVED'].includes(order.status)) reasons.add('ORDER_NOT_RECEIVABLE');
    if (!Number.isSafeInteger(order.version) || order.version < 0) reasons.add('ORDER_VERSION_INVALID');
    if (note.deliveryNoteNumber && ownOrders.some(candidate => candidate.supplierId === order.supplierId
      && candidate.deliveryNoteNumbers.some(number => normalizeDeliveryNoteNumber(number) === normalizeDeliveryNoteNumber(note.deliveryNoteNumber!)))) reasons.add('DELIVERY_NOTE_ALREADY_RECEIVED');
  }
  if (!note.positions.length) reasons.add('POSITIONS_MISSING');
  const assigned = new Set<string>();
  const lineNumbers = new Set<number>();
  const lines = note.positions.map(position => {
    const issues: string[] = [];
    if (!Number.isSafeInteger(position.lineNumber) || position.lineNumber <= 0 || lineNumbers.has(position.lineNumber)) issues.push('DUPLICATE_OR_INVALID_POSITION');
    lineNumbers.add(position.lineNumber);
    const possible = order?.lines.filter(line => Boolean(position.description.trim()) && normalized(line.description) === normalized(position.description)) ?? [];
    const line = possible.length === 1 ? possible[0] : undefined;
    if (!line) issues.push('POSITION_NOT_UNIQUE');
    let remainingQuantity: number | null = null;
    if (line) {
      if (assigned.has(line.id)) issues.push('ORDER_LINE_REUSED');
      assigned.add(line.id);
      if (!position.unit.trim() || unitKey(line.unit) !== unitKey(position.unit)) issues.push('UNIT_MISMATCH');
      const ordered = milli(line.quantity); const received = milli(line.receivedQuantity); const delivered = milli(position.deliveredQuantity);
      if (ordered === null || received === null || delivered === null || delivered <= 0 || received > ordered) issues.push('QUANTITY_INVALID');
      else if (delivered > ordered - received) issues.push('QUANTITY_EXCEEDS_OPEN');
      else remainingQuantity = (ordered - received - delivered) / 1000;
    }
    issues.forEach(issue => reasons.add(issue));
    return { deliveryLineNumber: position.lineNumber, orderLineId: line?.id ?? null,
      deliveredQuantity: position.deliveredQuantity, remainingQuantity, issues };
  });
  return { decision: reasons.size ? 'REVIEW_REQUIRED' as const : 'READY_FOR_CONFIRMATION' as const,
    orderId: order?.id ?? null, expectedOrderVersion: order?.version ?? null,
    reasons: [...reasons], lines };
};
