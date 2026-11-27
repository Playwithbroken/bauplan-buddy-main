import { apiClient } from '@/services/apiClient';

export type DeliveryNoteStatus = 'draft' | 'sent' | 'delivered' | 'accepted' | 'cancelled';
export type DeliveryAcceptanceOutcome = 'accepted_without_reservation' | 'accepted_with_reservation';
const statuses: DeliveryNoteStatus[] = ['draft', 'sent', 'delivered', 'accepted', 'cancelled'];
const noRetry = { retries: 0 } as const;
type Envelope<T> = { data: T };

export interface DeliveryNoteItemInput {
  title?: string;
  description: string;
  quantity: number;
  unit?: string;
  deliveredQuantity?: number;
  quoteItemId?: string;
  articleNumber?: string;
  unitPriceSnapshot?: number;
  currencySnapshot?: string;
  metadata?: Record<string, unknown>;
}

export interface CreateDeliveryNoteRequest {
  documentTemplate?: import('@/domain/documentTemplates').DocumentTemplate;
  customerId: string;
  issueDate?: string;
  deliveryDate?: string;
  recipientName?: string;
  deliveryAddress?: string;
  orderReference?: string;
  notes?: string;
  items: DeliveryNoteItemInput[];
  confirmation: 'CREATE_DELIVERY_NOTE';
}

export interface UpdateDeliveryNoteDraftRequest {
  documentTemplate?: import('@/domain/documentTemplates').DocumentTemplate;
  expectedVersion: number;
  issueDate?: string;
  deliveryDate: string;
  recipientName?: string;
  deliveryAddress?: string;
  orderReference?: string;
  notes?: string;
  items: DeliveryNoteItemInput[];
  confirmation: 'UPDATE_DELIVERY_NOTE_DRAFT';
}

export interface DeliveryNoteItemRecord {
  id: string;
  title?: string;
  description: string;
  quantity: number | string;
  deliveredQuantity: number | string;
  acceptedQuantity?: number | string;
  acceptanceNote?: string;
  unit: string;
  quoteItemId?: string;
  articleNumber?: string;
  unitPriceSnapshot?: number | string;
  currencySnapshot?: string;
  metadata?: Record<string, unknown>;
}

export interface DeliveryNoteRecord {
  documentTemplate?: import('@/domain/documentTemplates').DocumentTemplate;
  id: string;
  number: string;
  projectId: string;
  customerId: string;
  status: DeliveryNoteStatus;
  issuedAt: string;
  signedAt?: string;
  notes?: string;
  recipientName?: string;
  deliveryAddress?: string;
  orderReference?: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  deliveryDate?: string;
  issuedBy: string;
  deliveredAt?: string;
  deliveredBy?: string;
  acceptedAt?: string;
  acceptedBy?: string;
  acceptanceRecipient?: string;
  acceptanceOutcome?: DeliveryAcceptanceOutcome;
  acceptanceNote?: string;
  hasAcceptanceSignature?: boolean;
  reservationResolvedAt?: string;
  reservationResolvedBy?: string;
  reservationResolutionNote?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  cancellationReason?: string;
  project?: { id: string; name: string; number: string };
  items: DeliveryNoteItemRecord[];
}

export interface DeliveryNoteProjectOption {
  id: string;
  title?: string;
  position: number;
  description: string;
  quantity: number | string;
  deliveredQuantity: number | string;
  remainingQuantity: number | string;
  unit: string;
  articleNumber?: string;
  unitPrice?: number | string;
  currency?: string;
}

export interface DeliveryNoteOptions {
  project: { id: string; number: string; name: string; customerId: string; quoteId?: string };
  items: DeliveryNoteProjectOption[];
}

export interface DeliveryNoteHistoryEntry {
  id: string;
  action: 'DELIVERY_NOTE_CREATED' | 'DELIVERY_NOTE_DRAFT_UPDATED' | 'DELIVERY_NOTE_STATUS_CHANGED' | 'DELIVERY_NOTE_RESERVATION_RESOLVED';
  actorId: string;
  actorRole: string;
  occurredAt: string;
  previousStatus: DeliveryNoteStatus | null;
  status: DeliveryNoteStatus | null;
  previousVersion: number | null;
  version: number | null;
  deliveryDate: string | null;
  itemCount: number | null;
  reason: string | null;
  acceptanceRecipient: string | null;
  acceptanceOutcome: DeliveryAcceptanceOutcome | null;
  acceptanceNote: string | null;
  disputedItemCount: number | null;
  resolutionNote: string | null;
}

export interface DeliveryNoteItemAcceptanceInput {
  id: string;
  acceptedQuantity: number;
  acceptanceNote?: string;
}

export interface DeliveryNoteHistory {
  entries: DeliveryNoteHistoryEntry[];
  nextCursor: string | null;
}

const unwrap = async <T>(request: Promise<Envelope<T>>) => (await request).data;

export const getDeliveryNotes = () =>
  unwrap(apiClient.get<Envelope<DeliveryNoteRecord[]>>('/delivery', noRetry));

export const getProjectDeliveryNotes = (projectId: string) => {
  const id = projectId?.trim();
  if (!id) throw new Error('projectId is required to load delivery notes.');
  return unwrap(apiClient.get<Envelope<DeliveryNoteRecord[]>>(`/delivery/projects/${encodeURIComponent(id)}`, noRetry));
};

export const getDeliveryNoteOptions = (projectId: string) => {
  const id = projectId?.trim();
  if (!id) throw new Error('projectId is required to load delivery note options.');
  return unwrap(apiClient.get<Envelope<DeliveryNoteOptions>>(`/delivery/projects/${encodeURIComponent(id)}/options`, noRetry));
};

export const getDeliveryNoteHistory = (deliveryNoteId: string, cursor?: string) => {
  const id = deliveryNoteId?.trim();
  if (!id) throw new Error('deliveryNoteId is required to load delivery note history.');
  const suffix = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  return unwrap(apiClient.get<Envelope<DeliveryNoteHistory>>(`/delivery/${encodeURIComponent(id)}/history${suffix}`, noRetry));
};

export const createDeliveryNote = (projectId: string, payload: CreateDeliveryNoteRequest) => {
  const id = projectId?.trim();
  if (!id || !payload.customerId?.trim() || !payload.items?.length || payload.confirmation !== 'CREATE_DELIVERY_NOTE') {
    throw new Error('Project, customer, item and explicit confirmation are required.');
  }
  return unwrap(apiClient.post<Envelope<DeliveryNoteRecord>>(
    `/delivery/projects/${encodeURIComponent(id)}`,
    { ...payload, customerId: payload.customerId.trim() },
    noRetry,
  ));
};

export const updateDeliveryNoteDraft = (deliveryNoteId: string, payload: UpdateDeliveryNoteDraftRequest) => {
  const id = deliveryNoteId?.trim();
  if (!id || !Number.isInteger(payload.expectedVersion) || !payload.deliveryDate || !payload.items?.length || payload.confirmation !== 'UPDATE_DELIVERY_NOTE_DRAFT') {
    throw new Error('Delivery note, version, date, item and explicit confirmation are required.');
  }
  return unwrap(apiClient.patch<Envelope<DeliveryNoteRecord>>(
    `/delivery/${encodeURIComponent(id)}`,
    payload,
    noRetry,
  ));
};

export const updateDeliveryNoteStatus = (
  deliveryNoteId: string,
  status: DeliveryNoteStatus,
  expectedVersion: number,
  reason?: string,
  acceptanceRecipient?: string,
  acceptanceOutcome?: DeliveryAcceptanceOutcome,
  acceptanceNote?: string,
  acceptanceItems?: DeliveryNoteItemAcceptanceInput[],
  signatureDataUrl?: string,
) => {
  const id = deliveryNoteId?.trim();
  if (!id || !statuses.includes(status) || !Number.isInteger(expectedVersion)) {
    throw new Error('Delivery note, status and version are required.');
  }
  return unwrap(apiClient.patch<Envelope<DeliveryNoteRecord>>(
    `/delivery/${encodeURIComponent(id)}/status`,
    { status, expectedVersion, reason, acceptanceRecipient, acceptanceOutcome, acceptanceNote, acceptanceItems, signatureDataUrl, confirmation: `SET_DELIVERY_NOTE_${status.toUpperCase()}` },
    noRetry,
  ));
};

export const resolveDeliveryNoteReservation = (deliveryNoteId: string, expectedVersion: number, resolutionNote: string) => {
  const id = deliveryNoteId?.trim();
  const note = resolutionNote?.trim();
  if (!id || !Number.isInteger(expectedVersion) || !note) throw new Error('Delivery note, version and resolution note are required.');
  return unwrap(apiClient.patch<Envelope<DeliveryNoteRecord>>(
    `/delivery/${encodeURIComponent(id)}/reservation`,
    { expectedVersion, resolutionNote: note, confirmation: 'RESOLVE_DELIVERY_NOTE_RESERVATION' },
    noRetry,
  ));
};

export const downloadDeliveryNotePdf = (deliveryNoteId: string, includePrices = false, orientation: 'portrait' | 'landscape' = 'portrait', paper: 'digital' | 'letterhead' = 'digital') => {
  const id = deliveryNoteId?.trim();
  if (!id) throw new Error('deliveryNoteId is required.');
  const params = new URLSearchParams({ orientation, paper });
  if (includePrices) params.set('includePrices', 'true');
  return apiClient.get<Blob>(`/delivery/${encodeURIComponent(id)}/pdf?${params.toString()}`, noRetry);
};
