export const purchaseOrderHistoryActions = ['ORDER_CREATED', 'ORDER_APPROVED', 'ORDER_REJECTED', 'ORDER_CANCELLED', 'ORDER_EXPECTED_DATE_CHANGED', 'ORDER_COMMERCIAL_AMENDED', 'ORDER_FOLLOW_UP_CREATED', 'ORDER_DISPATCHED', 'ORDER_EMAIL_QUEUED', 'ORDER_EMAIL_SENT', 'ORDER_EMAIL_FAILED', 'SUPPLIER_ORDER_CONFIRMATION_RECORDED'] as const;
type HistoryAction = typeof purchaseOrderHistoryActions[number];
type AuditEvent = { id: string; action: string; actorId: string; actorRole: string; occurredAt: Date; payload: unknown };
const record = (value: unknown): Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
const text = (value: unknown) => typeof value === 'string' ? value : null;
const integer = (value: unknown) => typeof value === 'number' && Number.isInteger(value) ? value : null;
const lineChanges = (value: unknown) => Array.isArray(value) ? value.slice(0, 100).map(record).map((change) => ({
  purchaseOrderLineId: text(change.purchaseOrderLineId),
  inventoryItemId: text(change.inventoryItemId),
  sku: text(change.sku),
  itemName: text(change.itemName),
  previousQuantity: text(change.previousQuantity),
  quantity: text(change.quantity),
  previousUnitPrice: text(change.previousUnitPrice),
  unitPrice: text(change.unitPrice),
  previousTotalPrice: text(change.previousTotalPrice),
  totalPrice: text(change.totalPrice),
})).filter((change) => change.purchaseOrderLineId !== null && change.inventoryItemId !== null) : [];

export const projectPurchaseOrderHistory = (event: AuditEvent) => {
  if (!purchaseOrderHistoryActions.includes(event.action as HistoryAction)) throw new Error('purchase_order_history_action_invalid');
  const payload = record(event.payload);
  const action = event.action as HistoryAction;
  const inferred = action === 'ORDER_APPROVED'
    ? { from: 'PENDING_APPROVAL', to: 'ORDERED' }
    : { from: null, to: null };
  return {
    id: event.id,
    action,
    actorId: event.actorId,
    actorRole: event.actorRole,
    occurredAt: event.occurredAt.toISOString(),
    fromStatus: text(payload.previousStatus) ?? inferred.from,
    toStatus: text(payload.status) ?? inferred.to,
    previousVersion: integer(payload.previousVersion),
    version: integer(payload.version),
    reason: text(payload.reason),
    previousExpectedDate: text(payload.previousExpectedDate),
    expectedDate: text(payload.expectedDate),
    previousTotalAmount: text(payload.previousTotalAmount),
    totalAmount: text(payload.totalAmount),
    lineChanges: lineChanges(payload.lineChanges),
    parentOrderId: text(payload.parentOrderId),
    parentOrderNumber: text(payload.parentOrderNumber),
    followUpOrderId: text(payload.followUpOrderId),
    followUpOrderNumber: text(payload.followUpOrderNumber),
    dispatchId: text(payload.dispatchId),
    dispatchChannel: text(payload.channel),
    recipient: text(payload.recipient),
    snapshotHash: text(payload.snapshotHash),
    orderVersion: integer(payload.orderVersion),
    confirmationId: text(payload.confirmationId),
    confirmationNumber: text(payload.confirmationNumber),
    confirmationStatus: text(payload.confirmationStatus),
    isCurrentRevision: typeof payload.isCurrentRevision === 'boolean' ? payload.isCurrentRevision : null,
    ...(action.startsWith('ORDER_EMAIL_') ? {
      deliveryStatus: text(payload.deliveryStatus) ?? (action === 'ORDER_EMAIL_QUEUED' ? 'QUEUED' : action === 'ORDER_EMAIL_SENT' ? 'SENT' : 'FAILED'),
      deliveryAttempt: integer(payload.attempt),
      deliveryError: text(payload.error),
      providerMessageId: text(payload.providerMessageId),
    } : {}),
  };
};
