import { getEnvVar } from '@/utils/env';

import { apiClient } from '@/services/apiClient';

const sanitizeBaseUrl = (value?: string) => {
  if (!value) return '';
  return value.endsWith('/') ? value.slice(0, -1) : value;
};

const baseInvoiceUrl =
  sanitizeBaseUrl(getEnvVar('VITE_INVOICE_SERVICE_URL')) || sanitizeBaseUrl(getEnvVar('VITE_API_URL'));

const resolvePath = (base: string, path: string) => {
  if (!base) return path;
  if (path.startsWith('http')) return path;
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
};

const handleResponse = async <T>(response: Response): Promise<T> => {
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    const message = text || `Request failed with status ${response.status}`;
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const json = await response.json().catch(() => ({ data: undefined }));
  return (json?.data ?? json) as T;
};

export type InvoiceStatus = 'draft' | 'released' | 'sent' | 'paid' | 'overdue' | 'cancelled';
export type InvoiceTaxTreatment = 'standard' | 'reverse_charge_13b';

export interface InvoiceEInvoicePreflight {
  schemaVersion: 1; invoiceId: string; invoiceNumber: string; profile: 'XRECHNUNG'; dataSource: 'SAVED_INVOICE';
  exportAvailable: false; validation: 'NOT_RUN';
  totals: { currency: 'EUR'; net: string; tax: string; gross: string } | null;
  checks: Array<{ code: string; area: 'invoice' | 'parties' | 'positions' | 'implementation'; state: 'present' | 'missing' | 'blocked'; message: string }>;
}

/** Read only; a preflight must never masquerade as a validated/exportable XML. */
export async function getInvoiceEInvoicePreflight(id: string, signal?: AbortSignal): Promise<InvoiceEInvoicePreflight> {
  const response=await apiClient.get<{ data:InvoiceEInvoicePreflight } | InvoiceEInvoicePreflight>(`/invoices/${encodeURIComponent(id)}/e-invoice-preflight`,{ retries:0,signal });
  const value=(response && 'data' in response ? response.data : response) as InvoiceEInvoicePreflight;
  const invalid=()=>{ throw new Error('invoice_einvoice_preflight_response_invalid'); };
  if(!value || value.schemaVersion!==1 || value.invoiceId!==id || typeof value.invoiceNumber!=='string' || !value.invoiceNumber.trim() || value.invoiceNumber.length>100
    || value.profile!=='XRECHNUNG' || value.dataSource!=='SAVED_INVOICE' || value.exportAvailable!==false || value.validation!=='NOT_RUN'
    || !Array.isArray(value.checks) || !value.checks.length || value.checks.length>30
    || value.checks.some(check=>!check || typeof check.code!=='string' || !/^[a-z][a-z0-9_]{0,63}$/.test(check.code) || !['invoice','parties','positions','implementation'].includes(check.area) || !['present','missing','blocked'].includes(check.state) || typeof check.message!=='string' || !check.message.trim() || check.message.length>2000)
    || new Set(value.checks.map(check=>check.code)).size!==value.checks.length || !value.checks.some(check=>check.code==='xml_validation' && check.state==='blocked')) return invalid();
  if(value.totals!==null) {
    const totals=value.totals;
    if(!totals || totals.currency!=='EUR' || ![totals.net,totals.tax,totals.gross].every(amount=>typeof amount==='string' && /^\d{1,13}\.\d{2}$/.test(amount))) return invalid();
    const cents=(amount:string)=>BigInt(amount.replace('.',''));
    if(cents(totals.net)+cents(totals.tax)!==cents(totals.gross) || cents(totals.gross)>100000000000000n) return invalid();
  }
  if(value.checks.some(check=>check.code==='saved_calculation'&&check.state==='present') !== Boolean(value.totals)) return invalid();
  return value;
}

export interface InvoiceLineItemRequest {
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  taxRate: number;
  sectionId?: string;
  sectionTitle?: string;
  sortOrder?: number;
  metadata?: Record<string, unknown>;
}

export interface CreateInvoiceRequest {
  /** Reuse for the same confirmed save attempt, never for changed inputs. */
  idempotencyKey: string;
  documentTemplate?: import('@/domain/documentTemplates').DocumentTemplate;
  customerId: string;
  issueDate: string;
  dueDate: string;
  currency?: string;
  lineItems: InvoiceLineItemRequest[];
  taxTreatment?: InvoiceTaxTreatment;
  taxNote?: string;
  taxEvidence?: string;
  reverseChargeConfirmation?: 'CONFIRM_REVERSE_CHARGE_13B';
}

export interface InvoiceLineItemRecord {
  netAmount?: number;
  title?: string;
  id: string;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  taxRate: number;
  sectionId?: string;
  sectionTitle?: string;
  sortOrder?: number;
  metadata?: Record<string, unknown>;
}

export interface InvoiceRecord {
  calculationPolicy?: string;
  taxBreakdown?: Array<{ rate: string; taxableAmount: string; taxAmount: string }>;
  documentAdjustment?: import('@/domain/documentAdjustment').DocumentAdjustmentSummary | null;
  customerOrderNumber?: string;
  customerReference?: string;
  documentTemplate?: import('@/domain/documentTemplates').DocumentTemplate;
  id: string;
  number: string;
  projectId: string;
  customerId: string;
  status: InvoiceStatus;
  released?: boolean;
  issueDate: string;
  dueDate: string;
  subtotalAmount: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  taxTreatment: InvoiceTaxTreatment;
  taxNote?: string | null;
  taxEvidence?: string | null;
  taxConfirmedAt?: string | null;
  taxConfirmedBy?: string | null;
  issuerSnapshot?: InvoiceIssuerSnapshot | null;
  customerSnapshot?: Record<string, unknown> | null;
  refundDueAmount?:string;outstandingRefundAmount?:string;
  createdAt?: string;
  updatedAt?: string;
  lineItems: InvoiceLineItemRecord[];
  customerName?: string;
  customerEmail?: string | null;
  projectName?: string;
}

export interface InvoiceEmailDispatch {
  id: string;
  invoiceId: string;
  recipient: string;
  status: 'QUEUED' | 'SENDING' | 'SENT' | 'FAILED' | 'UNCERTAIN';
  attempts: number;
  sentAt?: string | null;
  nextAttemptAt?: string | null;
  createdAt: string;
}

export type QueueInvoiceEmailRequest = {
  recipient: string;
  subject?: string;
  note?: string;
  idempotencyKey: string;
} & (
  | {confirmation:'SEND_INVOICE_EMAIL';orientation:'portrait'|'landscape'}
  | {confirmation:'SEND_RELEASED_INVOICE_EMAIL';orientation?:never}
  | {confirmation:'SEND_BOOKED_CANCELLATION_EMAIL'|'SEND_BOOKED_PARTIAL_CANCELLATION_EMAIL';number:string;orientation:'portrait'|'landscape'}
);

export interface InvoiceIssuerSnapshot {
  name: string;
  street: string;
  postalCode: string;
  city: string;
  countryCode: string;
  taxNumber?: string | null;
  vatId?: string | null;
  iban?: string | null;
  bic?: string | null;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
}

export interface InvoiceSuggestions {
  deliveryNotes: unknown[];
  milestones: unknown[];
  projectId: string;
}

export interface InvoiceIssuerProfile {
  name: string;
  legalName?: string | null;
  street?: string | null;
  postalCode?: string | null;
  city?: string | null;
  countryCode?: string | null;
  taxNumber?: string | null;
  vatId?: string | null;
  iban?: string | null;
  bic?: string | null;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
}

export const getInvoiceIssuerProfile = async (): Promise<InvoiceIssuerProfile> => {
  const response = await apiClient.get<{ data: InvoiceIssuerProfile } | InvoiceIssuerProfile>('/invoices/issuer-profile');
  return ('data' in response ? response.data : response) as InvoiceIssuerProfile;
};

export const createProjectInvoice = async (
  projectId: string,
  payload: CreateInvoiceRequest
): Promise<InvoiceRecord> => {
  const response = await apiClient.post<{ data: InvoiceRecord } | InvoiceRecord>('/invoices', {
      idempotencyKey: payload.idempotencyKey,
      projectId,
      customerId: payload.customerId,
      documentTemplate: payload.documentTemplate,
      issueDate: payload.issueDate,
      dueDate: payload.dueDate,
      currency: payload.currency ?? 'EUR',
      items: payload.lineItems,
      taxTreatment: payload.taxTreatment === 'reverse_charge_13b' ? 'REVERSE_CHARGE_13B' : 'STANDARD',
      taxNote: payload.taxNote,
      taxEvidence: payload.taxEvidence,
      reverseChargeConfirmation: payload.reverseChargeConfirmation
  }, { retries: 0 });
  return ('data' in response ? response.data : response) as InvoiceRecord;
};

export const downloadInvoicePdf = (id: string, orientation: 'portrait' | 'landscape', paper: 'digital' | 'letterhead' = 'digital') => apiClient.get<Blob>(`/invoices/${encodeURIComponent(id)}/pdf`, { params: { orientation, paper }, retries: 0 });

/** A 404 is inconclusive while the original POST may still be in flight. */
export const findInvoiceCreationAttempt = async (key: string, projectId: string, customerId: string): Promise<InvoiceRecord> => {
  const response = await apiClient.get<{ data: InvoiceRecord } | InvoiceRecord>(`/invoices/creation-attempts/${encodeURIComponent(key)}`, { params: { projectId, customerId }, retries: 0 });
  return ('data' in response ? response.data : response) as InvoiceRecord;
};

export const getProjectInvoices = async (
  projectId: string
): Promise<InvoiceRecord[]> => {
  const response = await apiClient.get<{ data: InvoiceRecord[] } | InvoiceRecord[]>('/invoices', { params: { projectId } });
  return (Array.isArray(response) ? response : response.data) as InvoiceRecord[];
};

export const getInvoices = async (): Promise<InvoiceRecord[]> => {
  const response = await apiClient.get<{ data: InvoiceRecord[] } | InvoiceRecord[]>('/invoices');
  return (Array.isArray(response) ? response : response.data) as InvoiceRecord[];
};

export const searchInvoiceSuggestions = async (query: string) => {
  const response = await apiClient.get<{ data: Array<{ id: string; number: string; customer: string; project: string }> }>(
    '/invoices/search-suggestions', { params: { q: query }, retries: 0 });
  return response.data;
};

export const queueInvoiceEmail = async (invoiceId: string, payload: QueueInvoiceEmailRequest): Promise<InvoiceEmailDispatch> => {
  if(payload.confirmation==='SEND_RELEASED_INVOICE_EMAIL'||payload.confirmation==='SEND_BOOKED_CANCELLATION_EMAIL'
    ||payload.confirmation==='SEND_BOOKED_PARTIAL_CANCELLATION_EMAIL'){
    const current=apiClient.captureIdentity();
    const path=payload.confirmation==='SEND_BOOKED_PARTIAL_CANCELLATION_EMAIL'?'cancellation-draft/partial-draft/email':
      payload.confirmation==='SEND_BOOKED_CANCELLATION_EMAIL'?'cancellation-draft/email':'email-dispatches';
    const response=await apiClient.post<{data:InvoiceEmailDispatch}>(`/invoices/${encodeURIComponent(invoiceId)}/${path}`,payload,{retries:0});
    if(!current()||!validReleasedDispatch(response?.data,invoiceId))throw new Error('Der Versandauftrag konnte nicht bestätigt werden.');
    return response.data;
  }
  const response = await apiClient.post<{ data: InvoiceEmailDispatch } | InvoiceEmailDispatch>(`/invoices/${encodeURIComponent(invoiceId)}/email-dispatches`, payload);
  return ('data' in response ? response.data : response) as InvoiceEmailDispatch;
};

const validReleasedDispatch=(value:InvoiceEmailDispatch|null|undefined,invoiceId:string):value is InvoiceEmailDispatch=>{
  const date=(input:unknown)=>typeof input==='string'&&Number.isFinite(Date.parse(input));
  return Boolean(value&&value.invoiceId===invoiceId&&typeof value.id==='string'&&value.id
    &&typeof value.recipient==='string'&&value.recipient.length<=254&&value.recipient.includes('@')
    &&['QUEUED','SENDING','SENT','FAILED','UNCERTAIN'].includes(value.status)
    &&Number.isSafeInteger(value.attempts)&&value.attempts>=0&&date(value.createdAt)
    &&(value.status==='SENT'?date(value.sentAt):value.sentAt===null)
    &&(value.nextAttemptAt===null||(value.status==='FAILED'&&date(value.nextAttemptAt))));
};

export const getReleasedInvoiceEmail=async(invoiceId:string,signal?:AbortSignal,cancellationNumber?:string)=>{
  const current=apiClient.captureIdentity();
  const path=cancellationNumber?.startsWith('ST-TEIL-')?'cancellation-draft/partial-draft/email':
    cancellationNumber?'cancellation-draft/email':'release-email';
  const response=await apiClient.get<{data:{invoiceId:string;number?:string;available:boolean;dispatch:InvoiceEmailDispatch|null}}>(
    `/invoices/${encodeURIComponent(invoiceId)}/${path}`,{signal,retries:0,...(cancellationNumber?{params:{number:cancellationNumber}}:{})},
  );
  const data=response?.data;
  if(!current()||data?.invoiceId!==invoiceId||data.number!==cancellationNumber||typeof data.available!=='boolean'
    ||(data.dispatch!==null&&!validReleasedDispatch(data.dispatch,invoiceId)))throw new Error('Der Versandstand konnte nicht bestätigt werden.');
  return data;
};

export const getInvoiceSuggestions = async (
  projectId: string
): Promise<InvoiceSuggestions> => {
  const url = resolvePath(baseInvoiceUrl || '', `/invoices/projects/${projectId}/suggestions`);
  const response = await fetch(url, { method: 'GET' });
  return handleResponse<InvoiceSuggestions>(response);
};
