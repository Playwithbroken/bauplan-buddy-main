import { Prisma } from '@bauplan/database';

export const priceClarificationAction = 'SUPPLIER_INVOICE_PRICE_CLARIFICATION';

type Event = { id: string; occurredAt: Date; payload: Prisma.JsonValue };

export function projectPriceClarification(event: Event) {
  const { lineId, status, reason, actorName } = (event.payload ?? {}) as Record<string, unknown>;
  if (typeof lineId !== 'string' || (status !== 'OPEN' && status !== 'RESOLVED') ||
    typeof reason !== 'string' || typeof actorName !== 'string') throw new Error('supplier_invoice_price_clarification_invalid');
  return { id: event.id, lineId, status, note: reason, actorName, updatedAt: event.occurredAt.toISOString() };
}

export function parsePriceClarification(input: unknown) {
  const payload = (input ?? {}) as Record<string, unknown>;
  const { expectedVersion, expectedClarificationId, status } = payload;
  const note = typeof payload.note === 'string' ? payload.note.replace(/\r\n/g, '\n').trim() : '';
  if (typeof expectedVersion !== 'number' || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1 ||
    !(expectedClarificationId === null || (typeof expectedClarificationId === 'string' && /^[a-z0-9-]{1,128}$/i.test(expectedClarificationId))) ||
    (status !== 'OPEN' && status !== 'RESOLVED') || !note || note.length > 500 || /[\x00-\x09\x0b-\x1f\x7f]/.test(note)) {
    throw new Error('supplier_invoice_price_clarification_invalid');
  }
  return { expectedVersion, expectedClarificationId, status, note };
}

export async function readPriceClarifications(tx: Prisma.TransactionClient, organizationId: string, invoiceId: string, lineId?: string) {
  const lineFilter = lineId === undefined ? Prisma.empty : Prisma.sql`AND "payload"->>'lineId' = ${lineId}`;
  const rows = await tx.$queryRaw<Event[]>`
    SELECT DISTINCT ON ("payload"->>'lineId') "id", "occurredAt", "payload"
    FROM "ProcurementAuditEvent"
    WHERE "organizationId" = ${organizationId} AND "entityType" = 'SupplierInvoice'
      AND "entityId" = ${invoiceId} AND "action" = ${priceClarificationAction} ${lineFilter}
    ORDER BY "payload"->>'lineId', "occurredAt" DESC, "id" DESC
  `;
  return new Map(rows.map(row => {
    const note = projectPriceClarification(row);
    return [note.lineId, note];
  }));
}
