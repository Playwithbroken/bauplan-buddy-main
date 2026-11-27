import { validInvoiceServiceDate } from '@/domain/invoiceEInvoiceDetails';
import { ApiError, apiClient } from '@/services/apiClient';
import { customerConfirmationError } from './customerOrderConfirmationApi';
import type { SameDayAdvanceEvidence } from '../../../backend/common/src/sameDayAdvanceEvidence';

const states = ['OPEN', 'PARTIAL', 'PAID', 'REVIEW', 'CANCELLED'] as const;
type PaymentState = typeof states[number];
type Payment = { invoiceId: string; number: string; state: PaymentState; receivedAmount: string; lastPaidOn: string | null };
type Amounts = { net: string; tax: string; gross: string };
type Revision = { deduction: Amounts; payable: Amounts; reviewHash: string; serviceCompletedOn: string | null; afterServiceGross?: string };
export type AdvanceReconciliation = {
  invoiceId: string;
  invoiceNumber: string;
  reviewHash: string;
  current: boolean;
  issue: string | null;
  serviceCompletedOn: string | null;
  maxServiceDate: string;
  deduction: Amounts;
  payable?: Amounts;
  revision?: Revision;
  sameDayEvidenceRequired?: true;
  payments: Payment[];
};

const object = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const money = (value: unknown): value is string => typeof value === 'string' && /^\d{1,13}\.\d{2}$/.test(value);
const hash = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const amounts = (value: unknown) => object(value) && money(value.net) && money(value.tax) && money(value.gross);
const endpoint = (id: string) => `/invoices/${encodeURIComponent(id)}/final-advance-reconciliation`;
const invalid = () => new ApiError('Der Zahlungsabgleich konnte nicht sicher geladen werden.', 502, 'final_advance_reconciliation_response_invalid');

export const invoiceAdvanceReconciliationApi = {
  load: async (id: string, signal: AbortSignal, serviceCompletedOn?: string) => {
    const current = apiClient.captureIdentity();
    const response = await apiClient.get<{ data: unknown }>(endpoint(id), { signal, retries: 0, timeout: 10000, ...(serviceCompletedOn ? { params: { serviceCompletedOn } } : {}) });
    const row = response?.data;
    if (!current() || !object(row) || row.invoiceId !== id || typeof row.invoiceNumber !== 'string'
      || !hash(row.reviewHash) || typeof row.current !== 'boolean' || !(row.issue === null || typeof row.issue === 'string')
      || !(row.serviceCompletedOn === null || validInvoiceServiceDate(row.serviceCompletedOn)) || !validInvoiceServiceDate(row.maxServiceDate)
      || !amounts(row.deduction) || (row.payable !== undefined && !amounts(row.payable))
      || (row.sameDayEvidenceRequired !== undefined && row.sameDayEvidenceRequired !== true)
      || (row.revision !== undefined && (!amounts(row.payable) || !object(row.revision) || !amounts(row.revision.deduction) || !amounts(row.revision.payable)
        || (row.revision.afterServiceGross !== undefined && (!money(row.revision.afterServiceGross)
          || BigInt(row.revision.afterServiceGross.replace('.','')) > BigInt(String((row.revision.deduction as Amounts).gross).replace('.',''))))
        || !hash(row.revision.reviewHash) || !(row.revision.serviceCompletedOn === null || validInvoiceServiceDate(row.revision.serviceCompletedOn))))
      || !Array.isArray(row.payments) || row.payments.some(payment => !object(payment) || typeof payment.invoiceId !== 'string'
        || typeof payment.number !== 'string' || !states.includes(payment.state as PaymentState) || !money(payment.receivedAmount)
        || !(payment.lastPaidOn === null || validInvoiceServiceDate(payment.lastPaidOn)))) throw invalid();
    return row as unknown as AdvanceReconciliation;
  },
  save: async (id: string, reviewHash: string, serviceCompletedOn: string | null, signal: AbortSignal, revise = false, sameDayEvidence?: SameDayAdvanceEvidence) => {
    if (!hash(reviewHash) || !(revise && serviceCompletedOn === null || validInvoiceServiceDate(serviceCompletedOn))) throw invalid();
    const current = apiClient.captureIdentity();
    const response = await apiClient.post<{ data: unknown }>(endpoint(id), { reviewHash, serviceCompletedOn,
      ...(sameDayEvidence ? { sameDayEvidence } : {}), confirmation: revise ? 'RECALCULATE_FINAL_ADVANCES' : 'RECONCILE_FINAL_ADVANCES' }, { signal, retries: 0, timeout: 20000 });
    const row = response?.data;
    if (!current() || !object(row) || row.invoiceId !== id || typeof row.invoiceNumber !== 'string' || typeof row.changed !== 'boolean') throw invalid();
    return { invoiceNumber: row.invoiceNumber, changed: row.changed };
  },
};

const issueText: Record<string, string> = {
  final_advance_amounts_changed: 'Die belegten Abschläge passen betragsmäßig nicht zum Entwurf. Bitte die Abschläge und den Entwurf vor der Abrechnung korrigieren.',
  final_advance_reconciliation_stale: 'Seit dem Laden haben sich Zahlungen oder Belegdaten geändert. Bitte den Abgleich neu laden.',
  final_advance_reconciliation_locked: 'Der Abgleich kann nur bei einem bearbeitbaren Schlussrechnungsentwurf gespeichert werden.',
  final_advance_reconciliation_unavailable: 'Der Abschlagsabzug konnte im gespeicherten Beleg nicht eindeutig bestätigt werden.',
  final_service_date_mismatch: 'Das Datum der Leistungsausführung passt nicht zu den gespeicherten Belegdaten.',
  order_billing_tax_context_invalid: 'Die Steuerangaben eines Abschlags passen nicht zur Schlussrechnung. Bitte beide Belege prüfen.',
};

export function advanceReconciliationError(error: unknown) {
  const message = typeof error === 'string' ? error : error instanceof ApiError ? error.message : '';
  const code = Object.keys(issueText).find(key => message.includes(key));
  if (code) return issueText[code];
  const billingCode = /order_billing_[a-z_]+/.exec(message)?.[0];
  return billingCode ? customerConfirmationError(billingCode) : 'Der Zahlungsabgleich wurde nicht bestätigt. Bitte den gespeicherten Stand neu laden.';
}
