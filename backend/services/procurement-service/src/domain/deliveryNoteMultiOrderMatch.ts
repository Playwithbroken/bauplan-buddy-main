import type { DeliveryNoteExtraction } from './deliveryNoteExtraction';
import { buildDeliveryNoteMatchProposal, type DeliveryOrderCandidate } from './deliveryNoteMatch';

export type DeliveryPositionAssignment = { deliveryLineNumber: number; orderId: string; orderLineId: string };
const key = (value: string) => value.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de-DE');

/** Explicit complete allocation only. No booking, no splitting or duplicating a delivery position. */
export const buildMultiOrderDeliveryProposal = (note: DeliveryNoteExtraction, organizationId: string,
  candidates: DeliveryOrderCandidate[], assignments: DeliveryPositionAssignment[]) => {
  const reasons = new Set(note.reviewReasons.filter(reason => reason !== 'MULTIPLE_ORDERS_REQUIRE_ALLOCATION'));
  const own = candidates.filter(order => organizationId.trim() && order.organizationId === organizationId);
  const references = [...new Set(note.orderReferences.map(key))];
  if (references.length < 2 || references.some(reference => !reference)) reasons.add('MULTIPLE_ORDER_REFERENCES_REQUIRED');
  const orders = references.flatMap(reference => {
    const matches = own.filter(order => key(order.number) === reference);
    if (matches.length !== 1) { reasons.add('ORDER_NOT_UNIQUE'); return []; }
    return matches;
  });
  if (new Set(orders.map(order => order.supplierId)).size !== 1) reasons.add('MULTIPLE_SUPPLIERS_NOT_ALLOWED');
  if (!note.positions.length) reasons.add('POSITIONS_MISSING');
  if (assignments.length !== note.positions.length) reasons.add('ALLOCATION_INCOMPLETE');
  if (new Set(note.positions.map(position => position.lineNumber)).size !== note.positions.length) reasons.add('DUPLICATE_OR_INVALID_POSITION');
  const seenLines = new Set<number>(); const seenTargets = new Set<string>(); const usedOrders = new Set<string>();
  const lines = assignments.flatMap(assignment => {
    if (seenLines.has(assignment.deliveryLineNumber)) reasons.add('DELIVERY_POSITION_REUSED');
    seenLines.add(assignment.deliveryLineNumber);
    const positions = note.positions.filter(position => position.lineNumber === assignment.deliveryLineNumber);
    const order = orders.find(candidate => candidate.id === assignment.orderId);
    const targetLines = order?.lines.filter(line => line.id === assignment.orderLineId) ?? [];
    if (positions.length !== 1 || !order || targetLines.length !== 1) {
      reasons.add('ALLOCATION_TARGET_INVALID'); return [];
    }
    const target = JSON.stringify([order.id, assignment.orderLineId]);
    if (seenTargets.has(target)) reasons.add('ORDER_LINE_REUSED');
    seenTargets.add(target); usedOrders.add(order.id);
    // Explicit selection resolves identical descriptions on different order lines,
    // but never overrides unit, quantity, supplier, status or original warnings.
    const proposal = buildDeliveryNoteMatchProposal({ ...note,
      orderReferences: [order.number], positions,
      reviewReasons: note.reviewReasons.filter(reason => reason !== 'MULTIPLE_ORDERS_REQUIRE_ALLOCATION'),
    }, organizationId, own.map(candidate => candidate.id === order.id ? { ...candidate, lines: targetLines } : candidate));
    proposal.reasons.forEach(reason => reasons.add(reason));
    return proposal.lines.map(line => ({ ...line, orderId: order.id, orderNumber: order.number }));
  });
  if (note.positions.some(position => !seenLines.has(position.lineNumber))) reasons.add('ALLOCATION_INCOMPLETE');
  if (orders.some(order => !usedOrders.has(order.id))) reasons.add('REFERENCED_ORDER_UNALLOCATED');
  return {
    decision: reasons.size ? 'REVIEW_REQUIRED' as const : 'READY_FOR_CONFIRMATION' as const,
    reasons: [...reasons], lines,
    expectedOrderVersions: orders.map(order => ({ orderId: order.id, version: order.version })),
  };
};
