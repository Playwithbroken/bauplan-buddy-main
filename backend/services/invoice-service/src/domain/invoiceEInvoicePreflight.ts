import { invoiceXmlCalculation,InvoiceXmlCalculationError } from './invoiceXmlCalculation';
import { readInvoiceEInvoiceDetails } from './invoiceEInvoiceDetails';

type Check = { code: string; area: 'invoice' | 'parties' | 'positions' | 'implementation'; state: 'present' | 'missing' | 'blocked'; message: string };
const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const text = (value: unknown) => typeof value === 'string' && value.trim().length > 0 && value.length <= 2000;
const address = (value: unknown) => { const v = object(value); return ['street','postalCode','city'].every(key => text(v[key])) && typeof v.countryCode === 'string' && /^[A-Z]{2}$/.test(v.countryCode); };
const units: Record<string,string> = { stk:'C62',stuck:'C62',st:'C62',m:'MTR',meter:'MTR',m2:'MTK',qm:'MTK',m3:'MTQ',kg:'KGM',t:'TNE',std:'HUR',h:'HUR',pauschal:'LS',pausch:'LS',psch:'LS' };
export function invoiceUnitCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (['C62','MTR','MTK','MTQ','KGM','TNE','HUR','LS'].includes(value)) return value;
  const key=value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/²/g,'2').replace(/³/g,'3').replace(/[.\s]/g,'');
  return Object.prototype.hasOwnProperty.call(units,key)?units[key]:null;
}
function ibanValid(value: unknown) {
  if (typeof value !== 'string' || value.length > 64) return false;
  const compact = value.replace(/\s+/g,'').toUpperCase(); if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(compact)) return false;
  let remainder=0;
  for (const character of compact.slice(4)+compact.slice(0,4)) for (const digit of character >= 'A' ? String(character.charCodeAt(0)-55) : character) remainder=(remainder*10+Number(digit))%97;
  return remainder===1;
}
function dateOnly(value: unknown): string | null {
  if(value instanceof Date) return Number.isFinite(value.getTime())?value.toISOString().slice(0,10):null;
  const raw=typeof value==='string'?value:null;
  if(!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const date=raw.slice(0,10),parsed=new Date(`${date}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===date?date:null;
}

/** Read-only data inventory, NOT XML generation, finalization or a validator
 * result. Never borrow live master data or guess BT-10 from a PO/contact name.
 * Unsupported central fields stay explicitly missing even on a paid invoice.
 */
export function invoiceEInvoicePreflight(invoice: any) {
  const checks: Check[]=[];
  const add=(code:string,area:Check['area'],present:boolean,message:string,missing:string) => checks.push({ code,area,state:present?'present':'missing',message:present?message:missing });
  let totals: { currency:'EUR';net:string;tax:string;gross:string } | null=null;
  let ordered=Array.isArray(invoice.items)?invoice.items:[];
  const issued=dateOnly(invoice.issueDate),due=dateOnly(invoice.dueDate);
  add('invoice_header','invoice',text(invoice.number)&&Boolean(issued&&due&&due>=issued)&&invoice.currency==='EUR','Nummer, gültige Belegdaten und EUR-Währung sind gespeichert.','Rechnungsnummer, Datum, Fälligkeit oder unterstützte EUR-Währung fehlen bzw. sind ungültig.');
  try {
    const saved=invoiceXmlCalculation({ ...invoice,items:ordered }); ordered=saved.items;
    if (saved.calculation) totals={ currency:'EUR',net:saved.calculation.subtotalAmount,tax:saved.calculation.taxAmount,gross:saved.calculation.totalAmount };
    checks.push({ code:'saved_calculation',area:'invoice',state:totals?'present':'blocked',message:totals?saved.source==='ORDER_CONFIRMATION_V1'?saved.calculation?.documentAdjustment?'Positionen, gespeicherter Nachlass oder Zuschlag und Summen passen zur bestätigten Auftragsbestätigung. Die ursprünglichen Preise und ihre angepasste Steuerbasis bleiben erhalten.':'Positionen und Summen passen zur gespeicherten bestätigten Auftragsbestätigung. Ihre ursprüngliche zeilenweise Steuer-Rundung bleibt erhalten.':'Gespeicherte V1-Positionen, Steuergruppen und Summen stimmen exakt überein.':'Für diesen Altbeleg liegt keine unterstützte Rechenversion vor. Er wird nicht nachberechnet.' });
  } catch(error) { checks.push({ code:'saved_calculation',area:'invoice',state:'blocked',message:error instanceof InvoiceXmlCalculationError?error.message:'Die gespeicherte Rechenversion oder Positionsbindung ist widersprüchlich. Keine Ausgabe freigeben.' }); }
  add('invoice_status','invoice',!['DRAFT','CANCELLED'].includes(invoice.status) && ['SENT','PAID','OVERDUE'].includes(invoice.status),'Beleg ist kein Entwurf und nicht storniert; das ist noch keine XML-Freigabe.',invoice.status==='CANCELLED'?'Der Beleg ist storniert.':'Der Beleg ist ein Entwurf oder hat keinen unterstützten Status.');
  const seller=object(invoice.issuerSnapshot),buyer=object(invoice.customerSnapshot);
  add('seller_address','parties',text(seller.name)&&address(seller),'Strukturierte Firmenanschrift ist im Beleg gespeichert.','Strukturierte Firmenanschrift fehlt im gespeicherten Beleg. Keine aktuellen Stammdaten einsetzen.');
  add('seller_tax_id','parties',text(seller.vatId)||text(seller.taxNumber),'Steuerkennung ist gespeichert; Art und Format müssen im XML korrekt zugeordnet und validiert werden.','Steuernummer oder USt-ID fehlt im gespeicherten Absender.');
  add('buyer_address','parties',text(buyer.name)&&address(buyer.address),'Strukturierte Kundenanschrift ist im Beleg gespeichert.','Strukturierte Kundenanschrift fehlt. Ein freier Adresstext wird nicht automatisch zerlegt.');
  let details: ReturnType<typeof readInvoiceEInvoiceDetails> = null;
  try { details = readInvoiceEInvoiceDetails(invoice); }
  catch { checks.push({code:'e_invoice_details',area:'invoice',state:'blocked',message:'Die gespeicherte Grunddaten-Version ist widersprüchlich. Keine Ausgabe freigeben.'}); }
  const cash = details?.details.payment.meansCode === '10';
  add('payment_account','invoice',cash||ibanValid(seller.iban),cash?'Für die ausdrücklich gewählte Barzahlung wird hier keine IBAN benötigt.':'Gespeicherte IBAN ist rechnerisch plausibel; keine Prüfung des Kontoinhabers.','Gültige gespeicherte IBAN für eine spätere Überweisung fehlt.');
  const badUnits=ordered.map((item:any,index:number)=>invoiceUnitCode(item.unit)?0:index+1).filter(Boolean);
  add('unit_codes','positions',ordered.length>0&&ordered.length<=500&&!badUnits.length,'Alle Positionseinheiten besitzen eine bekannte UNECE-Zuordnung.',badUnits.length?`Einheit klären bei Position ${badUnits.slice(0,10).join(', ')}${badUnits.length>10?' (weitere Positionen betroffen)':''}. Keine Einheit raten.`:'Keine unterstützte Positionsliste vorhanden.');
  const reverse=invoice.taxTreatment==='REVERSE_CHARGE_13B';
  const taxSupported=reverse?ordered.length>0&&ordered.every((item:any)=>Number(item.taxRate)===0)&&text(invoice.taxEvidence)&&text(invoice.taxConfirmedBy)&&Boolean(invoice.taxConfirmedAt)&&text(invoice.taxNote)
    :invoice.taxTreatment==='STANDARD'&&ordered.length>0&&ordered.every((item:any)=>Number(item.taxRate)>0&&Number(item.taxRate)<=100);
  add('tax_category','positions',taxSupported,reverse?'§ 13b ist mit Nachweis und Bestätigung gespeichert. Keine erneute steuerliche Freigabe durch diese Datenprüfung.':'Positive Standardsteuersätze sind gespeichert. Die endgültige Kategorieprüfung folgt am XML.','Steuerkategorie ist nicht eindeutig belegt. Insbesondere 0 % ist nicht automatisch steuerfrei oder Reverse Charge.');
  if(reverse) add('reverse_charge_buyer_id','parties',text(buyer.vatId),'USt-ID des Kunden ist gespeichert; formale Prüfung folgt.','Für die Reverse-Charge-Ausgabe fehlt eine gespeicherte USt-ID des Kunden.');
  add('service_date','invoice',Boolean(details),'Leistungsdatum bzw. Leistungszeitraum ist ausdrücklich in einer gespeicherten Grunddaten-Version erfasst.','Ausdrückliches Leistungsdatum bzw. Leistungszeitraum fehlt. Kein Rechnungsdatum als Ersatz einsetzen.');
  add('buyer_reference','parties',Boolean(details),'Käuferreferenz ist ausdrücklich gespeichert. Keine automatische Ableitung aus Bestellnummer oder Ansprechpartner.','Ausdrückliche Käuferreferenz / Leitweg-ID fehlt. Bestellnummer oder Ansprechpartner ersetzen sie nicht automatisch.');
  add('payment_method','invoice',Boolean(details),'Zahlungsart ist ausdrücklich in den Grunddaten gespeichert. Keine Feststellung eines Zahlungseingangs.','Zahlungsart muss für die Ausgabe ausdrücklich festgelegt werden.');
  const electronic=details?.details.schemaVersion===2 ? details.details.electronic : null;
  add('electronic_addresses','parties',Boolean(electronic),'Elektronische Absender- und Empfängeradresse sind ausdrücklich als E-Mail-Kennung gespeichert. Keine Prüfung von Erreichbarkeit oder Peppol-Registrierung.','Elektronische Absender-/Empfängeradresse mit Kennungsschema muss ausdrücklich festgelegt werden. Kontakt-E-Mail ist nicht automatisch die Rechnungsadresse.');
  add('seller_contact','parties',Boolean(electronic),'Verantwortliche Kontaktstelle mit Name, Telefon und E-Mail ist ausdrücklich in der Grunddaten-Version gespeichert.','Verantwortliche Kontaktstelle mit Telefon und E-Mail muss für den Export ausdrücklich gespeichert werden.');
  checks.push({ code:'xml_validation',area:'implementation',state:'blocked',message:'Die endgültige XML-Ausgabe mit dauerhaft gespeichertem Prüfnachweis ist noch gesperrt. Ein separater Prüflauf kann die geladene Entwurfskopie extern prüfen.' });
  return { schemaVersion:1 as const,invoiceId:invoice.id,invoiceNumber:invoice.number,profile:'XRECHNUNG' as const,dataSource:'SAVED_INVOICE' as const,exportAvailable:false as const,validation:'NOT_RUN' as const,totals,checks };
}
