/** Explicit preparation data only. No XML/profile validation or inferred fields. */
type InvoiceEInvoiceBase = {
  service: { kind: 'date'; date: string } | { kind: 'period'; from: string; to: string };
  buyerReference: string;
  payment: { meansCode: '10' | '30' | '58'; iban: string | null };
};
export type InvoiceElectronicDetails = {
  sellerEndpoint: { scheme: 'EM'; value: string };
  buyerEndpoint: { scheme: 'EM'; value: string };
  sellerContact: { name: string; phone: string; email: string };
};
export type InvoiceEInvoiceDetails = InvoiceEInvoiceBase & (
  { schemaVersion: 1 } | { schemaVersion: 2; electronic: InvoiceElectronicDetails }
);
export function normalizedIban(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 64) return null;
  const iban = value.replace(/\s/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return null;
  let remainder = 0;
  for (const char of iban.slice(4) + iban.slice(0,4)) for (const digit of char >= 'A' ? String(char.charCodeAt(0)-55) : char) remainder = (remainder*10+Number(digit))%97;
  return remainder === 1 ? iban : null;
}
const object = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const keys = (value: Record<string,unknown>, expected: string[]) => Object.keys(value).length === expected.length && Object.keys(value).every(key => expected.includes(key));
const singleLine = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max && Boolean(value.trim()) && !/[\u0000-\u001f\u007f\u0085\u2028\u2029]/.test(value);
/** Bounded ASCII mailbox plausibility only, never deliverability or Peppol registration. */
export function normalizedInvoiceEmail(value: unknown): string | null {
  if (!singleLine(value,254)) return null;
  const email=value.trim(), parts=email.split('@');
  if (parts.length!==2) return null;
  const [local,domain]=parts, labels=domain.split('.');
  if (!local || local.length>64 || !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local) || local.startsWith('.') || local.endsWith('.') || local.includes('..')
    || labels.length<2 || labels.some(label=>!label || label.length>63 || !/^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/.test(label))) return null;
  return `${local}@${domain.toLowerCase()}`;
}
export function parseInvoiceElectronicDetails(value: unknown): InvoiceElectronicDetails | null {
  if (!object(value) || !keys(value,['sellerEndpoint','buyerEndpoint','sellerContact'])) return null;
  const endpoint=(raw:unknown) => {
    if (!object(raw) || !keys(raw,['scheme','value']) || raw.scheme!=='EM') return null;
    const email=normalizedInvoiceEmail(raw.value);
    return email ? {scheme:'EM' as const,value:email} : null;
  };
  const sellerEndpoint=endpoint(value.sellerEndpoint),buyerEndpoint=endpoint(value.buyerEndpoint),contact=value.sellerContact;
  if (!sellerEndpoint || !buyerEndpoint || !object(contact) || !keys(contact,['name','phone','email'])
    || !singleLine(contact.name,200) || !singleLine(contact.phone,50) || !/^[+\d ()/.-]+$/.test(contact.phone.trim()) || contact.phone.replace(/\D/g,'').length<3) return null;
  const email=normalizedInvoiceEmail(contact.email);
  return email ? {sellerEndpoint,buyerEndpoint,sellerContact:{name:contact.name.trim(),phone:contact.phone.trim(),email}} : null;
}
export const validInvoiceServiceDate = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
};
export function parseInvoiceEInvoiceDetails(value: unknown): InvoiceEInvoiceDetails | null {
  if (!object(value) || ![1,2].includes(value.schemaVersion as number) || !keys(value,value.schemaVersion===1?['schemaVersion','service','buyerReference','payment']:['schemaVersion','service','buyerReference','payment','electronic']) || !object(value.service) || !object(value.payment)) return null;
  const electronic = value.schemaVersion===2 ? parseInvoiceElectronicDetails(value.electronic) : null;
  if (value.schemaVersion===2 && !electronic) return null;
  const service = value.service;
  if (service.kind === 'date') { if (!keys(service,['kind','date']) || !validInvoiceServiceDate(service.date)) return null; }
  else if (service.kind === 'period') { if (!keys(service,['kind','from','to']) || !validInvoiceServiceDate(service.from) || !validInvoiceServiceDate(service.to) || service.to < service.from) return null; }
  else return null;
  if (typeof value.buyerReference !== 'string' || !value.buyerReference.trim() || value.buyerReference.length > 200 || /[\u0000-\u001f\u007f\u0085\u2028\u2029]/.test(value.buyerReference)) return null;
  const payment = value.payment;
  if (!keys(payment,['meansCode','iban']) || typeof payment.meansCode !== 'string' || !['10','30','58'].includes(payment.meansCode)) return null;
  const iban = payment.meansCode === '10' ? null : normalizedIban(payment.iban);
  if (payment.meansCode === '10' ? payment.iban !== null : !iban) return null;
  const base:InvoiceEInvoiceBase={service: service.kind === 'date' ? { kind:'date',date:service.date as string } : { kind:'period',from:service.from as string,to:service.to as string },
    buyerReference:value.buyerReference.trim(),payment:{ meansCode:payment.meansCode as '10'|'30'|'58',iban } };
  return value.schemaVersion===1 ? {schemaVersion:1,...base} : {schemaVersion:2,...base,electronic:electronic!};
}
