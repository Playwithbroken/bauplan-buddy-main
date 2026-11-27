import { apiClient } from '@/services/apiClient';

const unwrap = <T>(response: { data: T } | T): T => (response as { data: T }).data ?? response as T;

export type PositionType = 'labor' | 'material' | 'travel' | 'flat_rate' | 'repair' | 'other';

export interface PositionTemplateRecord {
  id: string;
  code: string;
  name: string;
  title?: string | null;
  description: string;
  type: PositionType;
  category?: string | null;
  unit: string;
  unitPrice?: number;
  costPrice?: number | null;
  costNote?: string | null;
  canManagePricing?: boolean;
  taxRate?: number;
  active: boolean;
  version: number;
}

export interface WorkSheetLineInput {
  positionTemplateId?: string;
  title?: string;
  type: PositionType;
  description: string;
  quantity: number;
  unit: string;
  unitPrice?: number;
  taxRate?: number;
}

export interface WorkSheetRecord {
  id: string;
  number: string;
  projectId: string;
  projectName: string;
  customerId: string;
  customerName: string;
  status: 'draft' | 'confirmed' | 'invoiced' | 'cancelled';
  workDate: string;
  technicianName: string;
  serviceLocation?: string | null;
  customerContact?: string | null;
  workDescription?: string | null;
  notes?: string | null;
  customerConfirmedName?: string | null;
  hasCustomerSignature?: boolean;
  confirmationNote?: string | null;
  invoice?: { id: string; number: string } | null;
  pricedAt?: string | null;
  pricedBy?: string | null;
  canManagePricing?: boolean;
  version: number;
  lines: Array<WorkSheetLineInput & { id: string; position: number; netAmount?: number }>;
  netAmount?: number;
}

export const fieldServiceApi = {
  getTemplates: async (includeInactive = false) => unwrap(await apiClient.get<{ data: PositionTemplateRecord[] } | PositionTemplateRecord[]>('/invoices/position-templates', { params: { includeInactive } })),
  createTemplate: async (payload: Omit<PositionTemplateRecord, 'id' | 'active' | 'version'>) =>
    unwrap(await apiClient.post<{ data: PositionTemplateRecord } | PositionTemplateRecord>('/invoices/position-templates', payload, { retries: 0 })),
  updateTemplate: async (id: string, payload: Partial<Pick<PositionTemplateRecord, 'name' | 'title' | 'description' | 'type' | 'category' | 'unit' | 'unitPrice' | 'taxRate' | 'costPrice' | 'costNote' | 'active'>> & { expectedVersion: number }) =>
    unwrap(await apiClient.patch<{ data: PositionTemplateRecord } | PositionTemplateRecord>(`/invoices/position-templates/${encodeURIComponent(id)}`, payload, { retries: 0 })),
  getWorkSheets: async () => unwrap(await apiClient.get<{ data: WorkSheetRecord[] } | WorkSheetRecord[]>('/invoices/work-sheets')),
  createWorkSheet: async (payload: { projectId: string; workDate: string; technicianName: string; serviceLocation?: string; customerContact?: string; workDescription?: string; notes?: string; lines: WorkSheetLineInput[] }) =>
    unwrap(await apiClient.post<{ data: WorkSheetRecord } | WorkSheetRecord>('/invoices/work-sheets', payload)),
  confirmWorkSheet: async (id: string, payload: { expectedVersion: number; customerConfirmedName: string; confirmationNote?: string; signatureDataUrl: string }) =>
    unwrap(await apiClient.post<{ data: WorkSheetRecord } | WorkSheetRecord>(`/invoices/work-sheets/${id}/confirm`, payload)),
  priceWorkSheet: async (id: string, payload: { expectedVersion: number; lines: Array<{ id: string; unitPrice: number; taxRate: number }> }) =>
    unwrap(await apiClient.patch<{ data: WorkSheetRecord } | WorkSheetRecord>(`/invoices/work-sheets/${id}/pricing`, payload)),
  downloadPdf: async (id: string, orientation: 'portrait' | 'landscape', paper: 'digital' | 'letterhead' = 'digital') => apiClient.get<Blob>(`/invoices/work-sheets/${id}/pdf?orientation=${orientation}&paper=${paper}`, { retries: 1 }),
  createInvoice: async (id: string, payload: { expectedVersion: number; issueDate: string; dueDate: string; taxTreatment: 'STANDARD' | 'REVERSE_CHARGE_13B'; taxEvidence?: string; reverseChargeConfirmation?: 'CONFIRM_REVERSE_CHARGE_13B' }) =>
    unwrap(await apiClient.post<{ data: { id: string; number: string } } | { id: string; number: string }>(`/invoices/work-sheets/${id}/create-invoice`, payload)),
};
