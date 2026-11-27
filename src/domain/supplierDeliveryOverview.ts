import type { ProcurementOrderRecord } from '@/services/api/procurement.api';

export type SupplierDeliveryRow = {
  id: string; orderId: string; orderNumber: string; supplierName: string; projectId: string | null;
  projectLabel: string | null;
  description: string; unit: string; ordered: number | null; confirmed: number | null; received: number | null; open: number | null;
  expectedDate: string | null; dateSource: 'confirmed' | 'requested' | 'unknown';
  overdue: boolean; quantityDeviation: boolean; confirmationStatus: string | null;
  status: 'not_ordered' | 'open' | 'partial' | 'complete' | 'invalid';
};
const quantity = (value: string | number | undefined) => {
  if (value === undefined || value === '') return null;
  const number = Number(value); const milli = Math.round(number * 1000);
  return Number.isFinite(number) && number >= 0 && Number.isSafeInteger(milli) && Math.abs(number * 1000 - milli) < 0.00001 ? milli / 1000 : null;
};
const dateOnly = (value: string | null | undefined) => {
  const date = value?.slice(0, 10);
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date ? date : null;
};
/** Received quantities come exclusively from booked goods receipts, never from an AB. */
export function buildSupplierDeliveryRows(orders: ProcurementOrderRecord[], today: string): SupplierDeliveryRow[] {
  return orders.filter(order => !['CANCELLED', 'REJECTED'].includes(order.status)).flatMap(order => {
    const confirmations = (order.dispatches ?? []).flatMap(dispatch => dispatch.confirmations)
      .filter(confirmation => confirmation.appliesToCurrentOrder ?? confirmation.isCurrentRevision)
      .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt) || b.id.localeCompare(a.id));
    const latest = confirmations[0];
    const accepted = latest?.status !== 'REJECTED' ? latest : undefined;
    const orderedState = ['ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED'].includes(order.status);
    return order.lines.map(line => {
      const evidenceLines = accepted?.confirmedLines?.filter(evidence => evidence.orderLineId === line.id) ?? [];
      const evidence = evidenceLines.length === 1 ? evidenceLines[0] : undefined;
      const ordered = quantity(line.quantity); const received = quantity(line.receivedQuantity);
      const confirmed = quantity(evidence?.quantity);
      const valid = ordered !== null && ordered > 0 && received !== null && received <= ordered;
      const open = valid ? (Math.round(ordered * 1000) - Math.round(received * 1000)) / 1000 : null;
      const confirmedDate = accepted ? dateOnly(evidence?.confirmedExpectedDate ?? accepted.confirmedExpectedDate) : null;
      const requestedDate = dateOnly(line.requiredDate ?? order.expectedDate);
      const expectedDate = confirmedDate ?? requestedDate;
      return { id: `${order.id}/${line.id}`, orderId: order.id, orderNumber: order.number, supplierName: order.supplier?.name ?? 'Lieferant nicht angegeben', projectId: order.projectId,
        projectLabel: order.projectId ? [order.projectNumber, order.projectName].filter(Boolean).join(' · ') || order.projectId : null,
        description: line.inventoryItem?.name ?? 'Position nicht angegeben', unit: line.inventoryItem?.unit ?? '', ordered, confirmed, received, open,
        expectedDate, dateSource: confirmedDate ? 'confirmed' : requestedDate ? 'requested' : 'unknown',
        overdue: orderedState && valid && open! > 0 && Boolean(dateOnly(today) && expectedDate && expectedDate < today),
        quantityDeviation: ordered !== null && confirmed !== null && ordered !== confirmed,
        confirmationStatus: latest?.status ?? null,
        status: !valid ? 'invalid' : !orderedState ? 'not_ordered' : open === 0 ? 'complete' : received! > 0 ? 'partial' : 'open',
      };
    });
  });
}
