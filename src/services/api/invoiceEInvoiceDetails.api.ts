import { ApiError, apiClient } from '@/services/apiClient';
import { normalizedIban, parseInvoiceEInvoiceDetails, validInvoiceServiceDate, type InvoiceEInvoiceDetails } from '@/domain/invoiceEInvoiceDetails';
export type EInvoiceDetailsView = { schemaVersion:1; invoiceId:string; invoiceNumber:string; version:number; details:InvoiceEInvoiceDetails|null; savedAt:string|null; editable:boolean; lockedReason:null|'not_draft'|'dispatch_exists'|'unsupported_currency'; savedIban:string|null; serviceCompletedOn?:string };
const invalid = () => new ApiError('Die Grunddaten konnten nicht sicher gelesen werden. Bitte den gespeicherten Stand prüfen.',502,'invoice_einvoice_details_response_invalid');
const changed = () => new ApiError('Die Firmensitzung hat gewechselt. Bitte den aktuellen Beleg neu öffnen.',409,'invoice_einvoice_session_changed');
const object = (value:unknown):value is Record<string,unknown> => Boolean(value&&typeof value==='object'&&!Array.isArray(value));
function parse(value: unknown, id:string): EInvoiceDetailsView {
  const row = object(value)&&'data' in value?value.data:value;
  if (!object(row) || row.schemaVersion!==1 || row.invoiceId!==id || typeof row.invoiceNumber!=='string' || !row.invoiceNumber.trim() || row.invoiceNumber.length>100 || typeof row.version!=='number' || !Number.isSafeInteger(row.version) || row.version<0 || row.version>1000000
    || typeof row.editable!=='boolean' || !(row.lockedReason===null || typeof row.lockedReason==='string'&&['not_draft','dispatch_exists','unsupported_currency'].includes(row.lockedReason)) || row.editable!==(row.lockedReason===null)
    || row.savedIban!==null && normalizedIban(row.savedIban)!==row.savedIban) throw invalid();
  const details = row.details===null ? null : parseInvoiceEInvoiceDetails(row.details);
  if (row.version===0 ? details!==null || row.details!==null || row.savedAt!==null : !details || typeof row.savedAt!=='string' || !Number.isFinite(Date.parse(row.savedAt)) || new Date(row.savedAt).toISOString()!==row.savedAt) throw invalid();
  if(details && details.payment.meansCode!=='10' && details.payment.iban!==row.savedIban) throw invalid();
  const serviceCompletedOn = row.serviceCompletedOn;
  if (serviceCompletedOn !== undefined && !validInvoiceServiceDate(serviceCompletedOn)) throw invalid();
  return {schemaVersion:1,invoiceId:id,invoiceNumber:row.invoiceNumber,version:row.version,details,savedAt:row.savedAt as string|null,editable:row.editable,lockedReason:row.lockedReason as EInvoiceDetailsView['lockedReason'],savedIban:row.savedIban as string|null,...(typeof serviceCompletedOn==='string'?{serviceCompletedOn}:{})};
}
export const invoiceEInvoiceDetailsApi = {
  get: async(id:string) => {
    const current=apiClient.captureIdentity(); const response=await apiClient.get(`/invoices/${encodeURIComponent(id)}/e-invoice-details`,{retries:0,timeout:10000});
    if(!current())throw changed(); return parse(response,id);
  },
  save: async(id:string,details:InvoiceEInvoiceDetails,expectedVersion:number,idempotencyKey:string) => {
    const prepared=parseInvoiceEInvoiceDetails(details);
    if(!prepared || !Number.isSafeInteger(expectedVersion) || expectedVersion<0 || expectedVersion>=1000000 || !/^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(idempotencyKey)) throw new ApiError('Bitte Leistungsangaben, Käuferreferenz und Zahlungsart prüfen.',400,'invoice_einvoice_details_input_invalid');
    const current=apiClient.captureIdentity(); const response=await apiClient.post(`/invoices/${encodeURIComponent(id)}/e-invoice-details`,{details:prepared,expectedVersion,idempotencyKey,confirmation:'SAVE_INVOICE_EINVOICE_DETAILS'},{retries:0,timeout:10000});
    if(!current())throw changed(); return parse(response,id);
  },
};
export function eInvoiceDetailsErrorMessage(error:unknown) {
  const message=error instanceof Error?error.message:'';
  if(message.includes('invoice_einvoice_version_conflict'))return 'Ein anderer Vorgang hat die Grunddaten geändert. Bitte den gespeicherten Stand prüfen.';
  if(message.includes('invoice_einvoice_details_locked'))return 'Der Beleg kann nicht mehr ergänzt werden. Bitte den gespeicherten Stand prüfen.';
  if(message.includes('invoice_einvoice_account_mismatch'))return 'Die IBAN passt nicht zum gespeicherten Rechnungsbeleg. Bitte die Belegangaben prüfen.';
  if(message.includes('invoice_einvoice_details_downgrade'))return 'Gespeicherte elektronische Kontaktdaten müssen erhalten bleiben. Bitte den gespeicherten Stand prüfen.';
  if(message.includes('final_service_date_mismatch'))return 'Das Leistungsdatum wurde beim Abgleich der Abschläge festgelegt. Bitte den gespeicherten Stand prüfen.';
  return 'Die Speicherung wurde nicht bestätigt. Bitte den gespeicherten Stand prüfen, bevor Sie weitere Änderungen vornehmen.';
}
