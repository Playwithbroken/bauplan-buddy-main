import { createHash } from 'node:crypto';
import { Prisma } from '@bauplan/database';
import { parseDocumentTemplate, positionTitleFields } from '@bauplan/common';
import { parseCustomerDocumentReferences } from './customerDocumentReferences';
import { invoiceDocumentAdjustment } from './invoiceDocumentAdjustment';
import { savedInvoiceCalculation } from './invoiceCalculation';
import { readInvoiceEInvoiceDetails } from './invoiceEInvoiceDetails';
import type { XmlCalculationRead } from './invoiceXmlCalculation';
import { xmlArtifactBytesHash } from './invoiceXmlArtifact';
import { partialCancellationNumberPattern } from './invoicePartialCancellation';
import { finalAdvanceTotals, lateAdvanceTotals } from './orderAdvancePayments';
import { advanceTransferNotes } from './orderAdvanceTransfer';

export type InvoiceDispatchSnapshot = {
  eInvoiceDetails?: { version: number; details: import('@bauplan/common').InvoiceEInvoiceDetails; hash: string };
  calculationPolicy?: NonNullable<import('./invoiceXmlCalculation').XmlCalculationRead['calculation']>['policy'];
  taxBreakdown?: import('@bauplan/common').InvoiceCalculation['taxBreakdown'];
  documentAdjustment?: import('@bauplan/common').DocumentAdjustmentSummary;
  prepaidBilling?: { orderSubtotalAmount: string; orderTotalAmount: string; prepaidAmount: string; paid?: { netAmount: string; taxAmount: string; serviceCompletedOn: string }; transferNotes?: string[];
    afterService?: { beforeGross: string; gross: string; sources: Array<{ number: string; gross: string }> } };
  documentTemplate?: import('@bauplan/common').DocumentTemplate;
  schemaVersion: 1;
  capturedAt: string;
  presentation: { orientation: 'portrait' | 'landscape'; invoiceDetailsVersion?: 1 };
  invoice: { id: string; number: string; status: string; issueDate: string; dueDate: string; currency: string; subtotalAmount: string; taxTreatment: 'STANDARD' | 'REVERSE_CHARGE_13B'; taxNote: string | null; taxAmount: string; totalAmount: string; projectName: string };
  issuer: { name: string; street: string; postalCode: string; city: string; countryCode: string; taxNumber: string | null; vatId: string | null; iban: string | null; bic: string | null; email: string | null; phone: string | null; website: string | null; logoUrl?: string | null; primaryColor?: string | null; documentFooter?: string | null };
  customer: import('./customerDocumentReferences').CustomerDocumentReferences & { id: string; number: string | null; name: string; email: string | null; address: { street?: string; additionalLine?: string | null; postalCode?: string; city?: string; countryCode?: string; legacyAddress?: string } };
  lines: Array<{ title?: string; position: number; description: string; quantity: string; unit: string; unitPrice: string; taxRate: string; total: string }>;
};

const record = (value: unknown): Record<string, any> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, any> : null;
export const buildInvoiceDispatchSnapshot = (invoice: any, requestedOrientation?: 'portrait' | 'landscape', verified?: XmlCalculationRead): InvoiceDispatchSnapshot | null => {
  const issuer = record(invoice.issuerSnapshot); const customer = record(invoice.customerSnapshot); const address = record(customer?.address);
  if (!issuer || !customer || !address || !issuer.name || !issuer.street || !issuer.postalCode || !issuer.city || !customer.name) return null;
  const references = parseCustomerDocumentReferences(customer); if (!references) return null;
  const organizationOrientation = invoice.organization?.defaultDocumentOrientation;
  const { items, calculation } = verified ?? savedInvoiceCalculation<any>(invoice);
  const documentAdjustment = verified ? verified.calculation?.documentAdjustment : invoiceDocumentAdjustment(invoice);
  const xmlCalculation = verified?.calculation;
  const paymentBasis = xmlCalculation?.advancePaymentBasis;
  const late = paymentBasis && lateAdvanceTotals(paymentBasis);
  const paid = paymentBasis && finalAdvanceTotals(paymentBasis);
  const prepaidBilling = xmlCalculation?.prepaidAmount
    ? { orderSubtotalAmount: xmlCalculation.subtotalAmount, orderTotalAmount: xmlCalculation.totalAmount, prepaidAmount: xmlCalculation.prepaidAmount,
      ...(paymentBasis && paid ? { paid: {
        netAmount: new Prisma.Decimal(paid.netAmount).minus(late?.net ?? 0).toFixed(2),
        taxAmount: new Prisma.Decimal(paid.taxAmount).minus(late?.tax ?? 0).toFixed(2),
        serviceCompletedOn: paymentBasis.serviceCompletedOn,
      } } : {}),
      ...(paymentBasis && late && late.gross !== '0.00' ? { afterService: {
        beforeGross: new Prisma.Decimal(xmlCalculation.prepaidAmount).minus(late.gross).toFixed(2),
        gross: late.gross,
        sources: paymentBasis.advances.flatMap(row => row.afterService ? [{number:row.number,gross:row.afterService.grossAmount}] : []),
      } } : {}),
      ...(xmlCalculation.advancePaymentBasis?.transfers?.length ? { transferNotes: advanceTransferNotes(xmlCalculation.advancePaymentBasis) } : {}) }
    : undefined;
  const eInvoiceDetails = readInvoiceEInvoiceDetails(invoice);
  const orientation = requestedOrientation ?? (organizationOrientation === 'landscape' ? 'landscape' : 'portrait');
  return {
    schemaVersion: 1,
    ...(eInvoiceDetails ? { eInvoiceDetails } : {}),
    ...(calculation ? { calculationPolicy: calculation.policy, taxBreakdown: calculation.taxBreakdown } : {}),
    ...(documentAdjustment ? { documentAdjustment } : {}),
    ...(prepaidBilling ? { prepaidBilling } : {}),
    capturedAt: new Date().toISOString(),
    presentation: { orientation, ...(eInvoiceDetails ? { invoiceDetailsVersion: 1 as const } : {}) },
    ...(invoice.documentTemplate ? { documentTemplate: parseDocumentTemplate(invoice.documentTemplate)! } : {}),
    invoice: { id: invoice.id, number: invoice.number, status: invoice.status, issueDate: invoice.issueDate.toISOString(), dueDate: invoice.dueDate.toISOString(), currency: invoice.currency, subtotalAmount: String(invoice.subtotalAmount), taxTreatment: invoice.taxTreatment, taxNote: invoice.taxNote, taxAmount: String(invoice.taxAmount), totalAmount: String(invoice.totalAmount), projectName: invoice.project.name },
    issuer: { logoUrl: issuer.logoUrl ?? null, primaryColor: issuer.primaryColor ?? null, documentFooter: issuer.documentFooter ?? null, name: String(issuer.name), street: String(issuer.street), postalCode: String(issuer.postalCode), city: String(issuer.city), countryCode: String(issuer.countryCode || 'DE'), taxNumber: issuer.taxNumber ?? null, vatId: issuer.vatId ?? null, iban: issuer.iban ?? null, bic: issuer.bic ?? null, email: issuer.email ?? null, phone: issuer.phone ?? null, website: issuer.website ?? null },
    customer: { ...references, id: invoice.customerId, number: customer.number ?? null, name: String(customer.name), email: customer.email ?? null, address: { street: address.street, additionalLine: address.additionalLine ?? null, postalCode: address.postalCode, city: address.city, countryCode: address.countryCode, legacyAddress: address.legacyAddress } },
    lines: items.map((item: any, index: number) => ({ ...positionTitleFields(item.metadata), position: index + 1, description: item.description, quantity: String(item.quantity), unit: item.unit, unitPrice: String(item.unitPrice), taxRate: String(item.taxRate), total: calculation?.lines[index].netAmount ?? new Prisma.Decimal(item.quantity).times(item.unitPrice).toFixed(2) })),
  };
};

const canonicalize = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${canonicalize(item)}`).join(',')}}`;
  return JSON.stringify(value);
};

export type ReleasedDispatchSnapshot = {
  schemaVersion: 2;
  invoiceId: string;
  invoiceNumber: string;
  pdfSha256: string;
  xmlSha256: string;
  recipient: string;
  subject: string | null;
  note: string | null;
};

export type CancellationDispatchSnapshot = Omit<ReleasedDispatchSnapshot,'schemaVersion'> & {
  schemaVersion:3|4; cancellationNumber:string; orientation:'portrait'|'landscape';
};
export const hashInvoiceDispatchSnapshot = (snapshot: InvoiceDispatchSnapshot | ReleasedDispatchSnapshot | CancellationDispatchSnapshot) => createHash('sha256').update(canonicalize(snapshot)).digest('hex');
export const isValidInvoiceRecipient = (value: unknown) => typeof value === 'string' && value.trim().length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
const singleMailbox = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}$/;
export const releasedInvoiceEmailEnabled = () => process.env.INVOICE_RELEASE_PILOT_ENABLED === 'true' && process.env.INVOICE_RELEASE_EMAIL_PILOT_ENABLED === 'true';
export const cancellationInvoiceEmailEnabled = () => process.env.INVOICE_CANCELLATION_EXPORT_PILOT_ENABLED==='true'
  && process.env.INVOICE_CANCELLATION_EMAIL_PILOT_ENABLED==='true';
export const partialCancellationEmailEnabled = () => process.env.INVOICE_CANCELLATION_EXPORT_PILOT_ENABLED==='true'
  && process.env.INVOICE_PARTIAL_CANCELLATION_EMAIL_PILOT_ENABLED==='true';
export const releasedDispatchSelect={id:true,invoiceId:true,recipient:true,status:true,attempts:true,nextAttemptAt:true,sentAt:true,createdAt:true} as const;
export const sanitizeInvoiceEmailError = (error: unknown) => (error instanceof Error ? error.message : 'email_delivery_failed').replace(/[\r\n]+/g, ' ').slice(0, 500);
export const getInvoiceEmailRetryDelayMs = (attempt: number) => [60_000, 300_000, 900_000, 3_600_000][Math.min(Math.max(attempt - 1, 0), 3)];
export const canRetryInvoiceDispatch = (status: string, attempts: number, maxAttempts: number) => status === 'FAILED' && Number.isInteger(attempts) && Number.isInteger(maxAttempts) && attempts >= maxAttempts && maxAttempts > 0;

export const parseInvoiceDispatchInput = (value: unknown) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  const allowed = new Set(['recipient', 'subject', 'note', 'orientation', 'idempotencyKey', 'confirmation']);
  const released = body.confirmation === 'SEND_RELEASED_INVOICE_EMAIL';
  if (Object.keys(body).some((key) => !allowed.has(key)) || (!released && body.confirmation !== 'SEND_INVOICE_EMAIL')) return null;
  const recipient = typeof body.recipient === 'string' ? body.recipient.trim().toLowerCase() : '';
  const subject = typeof body.subject === 'string' ? body.subject.trim() : undefined;
  const note = typeof body.note === 'string' ? body.note.trim() : undefined;
  const orientation = body.orientation === undefined ? undefined : body.orientation;
  const idempotencyKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
  if (!isValidInvoiceRecipient(recipient) || !/^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(idempotencyKey) || (subject && subject.length > 200) || (note && note.length > 2_000) || (orientation !== undefined && orientation !== 'portrait' && orientation !== 'landscape')) return null;
  if (released && (orientation !== undefined || !singleMailbox.test(recipient) || (subject && /[\r\n]/.test(subject)))) return null;
  return { recipient, subject: subject || undefined, note: note || undefined, orientation: orientation as 'portrait' | 'landscape' | undefined, idempotencyKey, ...(released ? { released:true as const } : {}) };
};

export function releasedDispatchSnapshot(
  invoice: { id:string; number:string },
  release: { pdfSha256:string; xmlSha256:string; pdf:Buffer; artifact:{document:Buffer} },
  envelope: { recipient:string; subject?:string|null; note?:string|null },
): ReleasedDispatchSnapshot {
  if (!singleMailbox.test(envelope.recipient) || !release.pdf.length || !release.artifact.document.length
    || xmlArtifactBytesHash(release.pdf)!==release.pdfSha256 || xmlArtifactBytesHash(release.artifact.document)!==release.xmlSha256) {
    throw new Error('invoice_released_dispatch_files_invalid');
  }
  return {
    schemaVersion:2,invoiceId:invoice.id,invoiceNumber:invoice.number,pdfSha256:release.pdfSha256,xmlSha256:release.xmlSha256,
    recipient:envelope.recipient,subject:envelope.subject??null,note:envelope.note??null,
  };
}

const cancellationNumberPattern=(partial:boolean)=>partial?partialCancellationNumberPattern:/^ST-[0-9a-f-]{36}$/;
export function parseCancellationDispatchInput(value:unknown,partial=false){
  const input=record(value);
  if(!input)return null;
  const {number,orientation,confirmation,...envelope}=input;
  if(confirmation!==(partial?'SEND_BOOKED_PARTIAL_CANCELLATION_EMAIL':'SEND_BOOKED_CANCELLATION_EMAIL')
    ||typeof number!=='string'||!cancellationNumberPattern(partial).test(number)
    ||(orientation!=='portrait'&&orientation!=='landscape')
    ||(envelope.subject!==undefined&&typeof envelope.subject!=='string')
    ||(envelope.note!==undefined&&typeof envelope.note!=='string'))return null;
  const parsed=parseInvoiceDispatchInput({...envelope,confirmation:'SEND_RELEASED_INVOICE_EMAIL'});
  return parsed?{...parsed,number,orientation}:null;
}

export function cancellationDispatchSnapshot(
  invoice:{id:string;number:string},
  number:string,
  orientation:CancellationDispatchSnapshot['orientation'],
  pdf:Buffer,
  xmlSha256:string,
  envelope:{recipient:string;subject?:string|null;note?:string|null},
  partial=false,
):CancellationDispatchSnapshot {
  if(!singleMailbox.test(envelope.recipient)||!cancellationNumberPattern(partial).test(number)
    ||(orientation!=='portrait'&&orientation!=='landscape')||!(/^[0-9a-f]{64}$/.test(xmlSha256))
    ||pdf.length>20*1024*1024||pdf.subarray(0,5).toString()!=='%PDF-')throw new Error('invoice_cancellation_dispatch_files_invalid');
  return {schemaVersion:partial?4:3,invoiceId:invoice.id,invoiceNumber:invoice.number,cancellationNumber:number,orientation,
    pdfSha256:xmlArtifactBytesHash(pdf),xmlSha256,recipient:envelope.recipient,subject:envelope.subject??null,note:envelope.note??null};
}

export function releasedSmtpFailure(error:unknown):'temporary'|'rejected'|'uncertain' {
  if (!error || typeof error!=='object' || !('responseCode' in error) || !('command' in error)
    || !['MAIL FROM','RCPT TO','DATA'].includes(String(error.command))
    || typeof error.responseCode!=='number' || !Number.isInteger(error.responseCode)) return 'uncertain';
  if (error.responseCode>=400 && error.responseCode<500) return 'temporary';
  if (error.responseCode>=500 && error.responseCode<600) return 'rejected';
  return 'uncertain';
}
