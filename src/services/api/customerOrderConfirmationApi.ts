import type { DocumentTemplate, DocumentPaper } from '@/domain/documentTemplates';
import { apiClient, ApiError } from '@/services/apiClient';
import type { SameDayAdvanceEvidence } from '../../../backend/common/src/sameDayAdvanceEvidence';
const unwrap = <T>(response: { data: T } | T): T => (response as { data: T }).data ?? response as T;
export type ConfirmationAddress = { street?: string | null; additionalLine?: string | null; postalCode?: string | null; city?: string | null; countryCode?: string | null; legacyAddress?: string | null };
export type ConfirmationIssuer = ConfirmationAddress & { name: string; taxNumber?: string | null; vatId?: string | null; iban?: string | null; bic?: string | null; phone?: string | null; email?: string | null; website?: string | null; logoUrl?: string | null; primaryColor?: string | null; documentFooter?: string | null };
export type ConfirmationCustomer = { id: string; number: string; name: string; displayName?: string | null; vatId?: string | null; taxNumber?: string | null; email?: string | null; phone?: string | null; address: ConfirmationAddress };
export type CustomerConfirmation = {
  id: string; quoteId: string; customerId: string; projectId: string | null; number: string; version: number; status: 'DRAFT' | 'CONFIRMED' | 'INVOICED';
  createdAt: string; confirmedAt: string | null; snapshotHash: string;
  invoice: { id: string; number: string; status: string } | null;
  snapshot: { documentAdjustment?: import('@/domain/documentAdjustment').DocumentAdjustmentSummary; customerOrderNumber?: string; customerReference?: string; documentTemplate?: DocumentTemplate; schemaVersion: 1; quote: { id: string; number: string; updatedAt: string; projectName: string }; issuer: ConfirmationIssuer; customer: ConfirmationCustomer; deliveryAddress: ConfirmationAddress | null;
    issueDate: string; deliveryDate: string | null; paymentTerms: string; deliveryTerms: string; currency: string; taxTreatment: 'STANDARD' | 'REVERSE_CHARGE_13B'; taxRate: string; taxNote: string | null; subtotalAmount: string; taxAmount: string; totalAmount: string;
    lines: Array<{ title?: string; position: number; description: string; quantity: string; unit: string; unitPrice: string; taxRate: string; netAmount: string }> };
};
export type CreateCustomerConfirmation = { customerOrderNumber?: string; customerReference?: string; documentTemplate?: DocumentTemplate; quoteId: string; expectedQuoteUpdatedAt: string; issueDate: string; deliveryDate: string | null; projectId: string | null; paymentTerms: string; deliveryTerms: string; taxTreatment: 'STANDARD' | 'REVERSE_CHARGE_13B'; taxRate: number; taxNote: string | null; idempotencyKey: string; confirmation: 'CREATE_CUSTOMER_ORDER_CONFIRMATION' };
export type CreateOrderInvoice = { documentTemplate?: DocumentTemplate; expectedVersion: number; projectId: string; issueDate: string; dueDate: string; taxTreatment: 'STANDARD' | 'REVERSE_CHARGE_13B'; taxEvidence?: string; reverseChargeConfirmation?: 'CONFIRM_REVERSE_CHARGE_13B'; confirmation: 'CREATE_FULL_ORDER_INVOICE' };
export type CreateAdvanceOrderInvoice = {
  documentTemplate?: DocumentTemplate;
  expectedVersion: number;
  projectId: string;
  issueDate: string;
  dueDate: string;
  taxTreatment: 'STANDARD' | 'REVERSE_CHARGE_13B';
  taxEvidence?: string;
  reverseChargeConfirmation?: 'CONFIRM_REVERSE_CHARGE_13B';
  mode: 'PERCENTAGE' | 'FIXED_NET';
  percentage?: string | number;
  netAmount?: string | number;
  description?: string;
  idempotencyKey: string;
  confirmation: 'CREATE_ADVANCE_ORDER_INVOICE';
};
export type CreateFinalOrderInvoice = {
  documentTemplate?: DocumentTemplate;
  expectedVersion: number;
  projectId: string;
  issueDate: string;
  dueDate: string;
  serviceCompletedOn?: string;
  transferAdvanceBalances?: 'TRANSFER_UNPAID_ADVANCE_BALANCES';
  paymentReviewHash?: string;
  sameDayEvidence?: SameDayAdvanceEvidence;
  sameDayReviewHash?: string;
  taxTreatment: 'STANDARD' | 'REVERSE_CHARGE_13B';
  taxEvidence?: string;
  reverseChargeConfirmation?: 'CONFIRM_REVERSE_CHARGE_13B';
  idempotencyKey: string;
  confirmation: 'CREATE_FINAL_ORDER_INVOICE';
};
export type OrderBillingProgress = {
  currency: 'EUR';
  taxTreatment: 'STANDARD' | 'REVERSE_CHARGE_13B';
  taxRate: string;
  orderSubtotalAmount: string;
  orderTaxAmount: string;
  orderTotalAmount: string;
  billedAdvanceCount: number;
  billedAdvanceSubtotalAmount: string;
  billedAdvanceTaxAmount: string;
  billedAdvanceTotalAmount: string;
  remainingBillableNetAmount: string;
  hasFullOrFinalInvoice: boolean;
  canCreateFull: boolean;
  canCreateAdvance: boolean;
  canCreateFinal: boolean;
};
export type OrderBillingInvoiceRecord = {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  invoiceStatus: string;
  billingType: 'ADVANCE' | 'FINAL';
  sequenceNumber: number;
  percentage: string | null;
  subtotalAmount: string;
  taxAmount: string;
  totalAmount: string;
  deductedAdvanceNet: string;
  deductedAdvanceTax: string;
  deductedAdvanceTotal: string;
  issueDate: string;
  dueDate: string;
  createdAt: string;
};
export type OrderBillingProgressResponse = {
  progress: OrderBillingProgress;
  billingInvoices: OrderBillingInvoiceRecord[];
  advancePayments?: Array<{ invoiceId: string; number: string; state: 'OPEN' | 'PARTIAL' | 'PAID' | 'REVIEW' | 'CANCELLED'; receivedAmount: string; lastPaidOn: string | null }>;
  advancePaymentReviewHash?: string;
  receiptPreview?: {
    serviceCompletedOn: string;
    state: 'READY' | 'SAME_DAY_REVIEW' | 'REVIEW';
    advances: Array<{ invoiceId: string; number: string; receivedGross: string; outstandingGross: string;
      beforeService: { net: string; tax: string; gross: string } | null; onServiceDayGross: string; afterServiceGross: string; lastReceivedOn?: string }>;
    deducted: { net: string; tax: string; gross: string } | null;
    payable: { net: string; tax: string; gross: string } | null;
  };
};
type ConfirmationSearch = { search?: string; status?: CustomerConfirmation['status']; cursor?: string };
type ConfirmationSearchPage = { data: CustomerConfirmation[]; nextCursor: string | null };
export const customerOrderConfirmationApi = {
  list: async (quoteId?: string) => unwrap(await apiClient.get<{ data: CustomerConfirmation[] } | CustomerConfirmation[]>('/invoices/customer-order-confirmations', { params: { quoteId } })),
  search: async (params: ConfirmationSearch, signal: AbortSignal) => {
    const page = await apiClient.get<ConfirmationSearchPage>('/invoices/customer-order-confirmations/search', { params, signal, retries: 0 });
    if (!page || !Array.isArray(page.data) || page.data.length > 25
      || (page.nextCursor !== null && (typeof page.nextCursor !== 'string' || !/^[A-Za-z0-9_-]{1,240}$/.test(page.nextCursor)
        || !page.data.length || page.nextCursor === params.cursor))) {
      throw new ApiError('Die Belegsuche lieferte einen ungültigen Stand.', 502, 'order_confirmation_search_invalid');
    }
    return page;
  },
  create: async (input: CreateCustomerConfirmation) => unwrap(await apiClient.post<{ data: CustomerConfirmation } | CustomerConfirmation>('/invoices/customer-order-confirmations', input, { retries: 0 })),
  confirm: async (id: string, expectedVersion: number) => unwrap(await apiClient.post<{ data: CustomerConfirmation } | CustomerConfirmation>(`/invoices/customer-order-confirmations/${encodeURIComponent(id)}/confirm`, { expectedVersion, confirmation: 'CONFIRM_CUSTOMER_ORDER_CONFIRMATION' }, { retries: 0 })),
  invoice: async (id: string, input: CreateOrderInvoice) => unwrap(await apiClient.post<{ data: CustomerConfirmation } | CustomerConfirmation>(`/invoices/customer-order-confirmations/${encodeURIComponent(id)}/create-invoice`, input, { retries: 0 })),
  billingProgress: async (id: string, signal?: AbortSignal, serviceCompletedOn?: string) => unwrap(await apiClient.get<{ data: OrderBillingProgressResponse } | OrderBillingProgressResponse>(`/invoices/customer-order-confirmations/${encodeURIComponent(id)}/billing-progress`, { signal, retries: 0, ...(serviceCompletedOn ? { params: { serviceCompletedOn } } : {}) })),
  createAdvanceInvoice: async (id: string, input: CreateAdvanceOrderInvoice) => unwrap(await apiClient.post<{ data: OrderBillingInvoiceRecord } | OrderBillingInvoiceRecord>(`/invoices/customer-order-confirmations/${encodeURIComponent(id)}/advance-invoices`, input, { retries: 0 })),
  createFinalInvoice: async (id: string, input: CreateFinalOrderInvoice) => await apiClient.post<{ data: OrderBillingInvoiceRecord; orderConfirmation?: CustomerConfirmation | null }>(`/invoices/customer-order-confirmations/${encodeURIComponent(id)}/final-invoice`, input, { retries: 0 }),
  pdf: (id: string, orientation: 'portrait' | 'landscape', paper: DocumentPaper = 'digital') => apiClient.get<Blob>(`/invoices/customer-order-confirmations/${encodeURIComponent(id)}/pdf`, { params: { orientation, paper }, retries: 0 }),
};
const messages: Record<string, string> = {
    document_adjustment_invalid: 'Die gespeicherte Gesamtbeleg-Anpassung ist unvollständig oder widersprüchlich. Bitte den zentralen Belegstand prüfen; es wird nichts neu berechnet oder überschrieben.',
    quote_not_approved: 'Das Angebot muss zuerst als angenommen/freigegeben vorliegen.', quote_version_conflict: 'Das Angebot wurde inzwischen geändert. Bitte schließen, Angebote aktualisieren und neu öffnen.',
    quote_changed_before_confirmation: 'Das Angebot wurde seit der Übernahme geändert. Dieser Entwurf kann nicht freigegeben werden.',
    quote_already_has_order_confirmation: 'Für dieses Angebot gibt es bereits eine Auftragsbestätigung. Bitte den bestehenden Beleg verwenden.',
    quote_rounding_needs_review: 'Die Angebotssumme stimmt nicht mit den gerundeten Positionen überein. Bitte zuerst das Angebot prüfen.',
    quote_tax_context_conflict: 'Die Steuerbehandlung weicht vom bereits versendeten Angebot ab. Bitte den Angebotsstand prüfen.',
    quote_communicated_totals_conflict: 'Die Beträge weichen vom versendeten Angebot ab. Bitte stimmen Sie die korrigierte Summe mit dem Kunden ab, bevor Sie die Auftragsbestätigung erstellen.',
    order_invoice_tax_context_conflict: 'Die Rechnung muss die bestätigte Steuerbehandlung der Auftragsbestätigung übernehmen.',
    quote_project_mismatch: 'Bitte das zugehörige Projekt aus diesem Angebot verwenden.', project_already_billed_needs_reconciliation: 'Für dieses Projekt existiert bereits eine Rechnung. Eine vollständige erneute Abrechnung ist bis zum Abgleich gesperrt.',
    order_already_invoiced: 'Dieser Auftrag ist bereits abgerechnet. Bitte die vorhandene Rechnung verwenden.',
    order_confirmation_issuer_incomplete: 'Bitte die vollständigen Firmendaten mit Adresse und Steuerkennung hinterlegen.', customer_billing_address_missing: 'Beim Kunden fehlt eine vollständige Rechnungsadresse.',
    customer_not_active: 'Der Kunde ist nicht aktiv beziehungsweise nicht als Kunde freigegeben.',
    order_confirmation_version_conflict: 'Dieser Beleg wurde inzwischen weitergeführt. Bitte den zentralen Bestand aktualisieren.',
    order_confirmation_not_confirmed: 'Die aktuelle Auftragsbestätigung muss zuerst geprüft und freigegeben werden.',
    order_confirmation_input_invalid: 'Bitte Belegdatum, Termine, Konditionen, Kundenreferenzen und Steuerangaben prüfen.',
    order_invoice_input_invalid: 'Bitte Projekt, Datumsangaben und gegebenenfalls den §-13b-Nachweis prüfen.',
    quote_positions_need_review: 'Die Angebotspositionen benötigen eine Prüfung. Unterstützt werden EUR-Belege mit höchstens 500 Positionen.',
    quote_amount_invalid: 'Bitte Mengen und Einheitspreise prüfen: maximal acht beziehungsweise vier Nachkommastellen.',
    order_confirmation_concurrent_change: 'Ein anderer Vorgang war schneller. Bitte den zentralen Bestand aktualisieren.',
    order_has_billing_invoices: 'Für diesen Auftrag existieren bereits Abschlags- oder Schlussrechnungen. Bitte über die Schlussrechnung abrechnen.',
    order_billing_advance_exceeds_order: 'Der angegebene Abschlag überschreitet den noch abrechenbaren Netto-Auftragswert.',
    order_billing_advance_tax_exceeds_order: 'Durch die Cent-Rundung wäre die Umsatzsteuer aller Abschläge höher als die des gesamten Auftrags. Bitte den Abschlag verringern.',
    order_billing_final_negative_remainder: 'Die gespeicherten Abschläge überschreiten die Umsatzsteuer oder den Bruttobetrag des Auftrags. Bitte die Abschläge prüfen.',
    order_billing_advance_payment_open: 'Für die Schlussrechnung müssen offene oder teilweise bezahlte Abschläge zuerst mit den gebuchten Zahlungseingängen abgeglichen werden.',
    order_billing_advance_unissued: 'Mindestens ein Abschlag ist noch nicht versendet. Bitte zuerst den Abschlagsentwurf klären. Er kann nicht als offene Forderung übernommen werden.',
    order_billing_advance_payment_review: 'Bitte den Zahlungsstand und mögliche Stornos der betroffenen Abschläge prüfen.',
    order_billing_service_date_required: 'Bitte das Datum der Leistungsausführung angeben.',
    order_billing_service_date_invalid: 'Das Datum der Leistungsausführung muss spätestens am Rechnungsdatum liegen und darf nicht in der Zukunft liegen.',
    order_billing_advance_payment_date: 'Mindestens ein Abschlag wurde erst nach dem Leistungstag bezahlt. Bitte die zeitliche Zuordnung prüfen.',
    order_billing_payment_after_invoice_date: 'Ein Zahlungseingang liegt nach dem Rechnungsdatum. Bitte Rechnungsdatum und Zahlungsbeleg abgleichen.',
    order_billing_same_day_evidence_required: 'Bitte die Uhrzeiten und den Nachweis für die Zahlung am Leistungstag ergänzen.',
    order_billing_same_day_evidence_time: 'Die Uhrzeiten müssen eindeutig sein und der letzte Zahlungseingang muss vor der Leistungsausführung liegen.',
    order_billing_same_day_evidence_unused: 'Für diesen Zahlungsstand gibt es am Leistungstag keinen Abschlag, der einen Uhrzeitnachweis braucht.',
    order_billing_same_day_review_stale: 'Der Zahlungsstand hat sich geändert. Bitte den Zahlungsstand neu laden und den Nachweis erneut prüfen.',
    order_billing_already_finalized: 'Für diesen Auftrag liegt bereits eine Voll- oder Schlussrechnung vor.',
    order_billing_amount_invalid: 'Bitte einen gültigen positiven Prozentsatz (bis 100 %) oder Nettobetrag mit maximal zwei Nachkommastellen angeben.',
    order_billing_idempotency_conflict: 'Diese Anfragekennung wurde bereits mit anderen Rechnungsdaten verwendet. Bitte den Bestand prüfen.',
    order_advance_invoice_input_invalid: 'Bitte Projekt, Datumsangaben, Abschlagshöhe und gegebenenfalls den §-13b-Nachweis prüfen.',
    order_final_invoice_input_invalid: 'Bitte Projekt, Datumsangaben und gegebenenfalls den §-13b-Nachweis für die Schlussrechnung prüfen.',
    use_customer_order_confirmation_billing: 'Für dieses Projekt bitte die verknüpfte Auftragsbestätigung zur Rechnung weiterführen.',
};
export const customerConfirmationError = (cause: unknown) => {
  if (typeof cause === 'string' && Object.prototype.hasOwnProperty.call(messages, cause)) return messages[cause];
  if (cause instanceof ApiError) { const match = Object.keys(messages).find(code => cause.message.includes(code)); if (match) return messages[match]; if (cause.statusCode === 403) return 'Für diesen Vorgang fehlt die kaufmännische Berechtigung.'; }
  return 'Vorgang nicht bestätigt. Bitte den zentralen Bestand neu laden und prüfen. Es wird kein Ersatzbeleg lokal erstellt.';
};
