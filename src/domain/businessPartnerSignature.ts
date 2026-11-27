export type SignatureField = 'companyName' | 'email' | 'phone' | 'website' | 'address' | 'contactName';
export interface SignatureCandidate {
  value: string;
  source: string;
  lines: number[];
  address?: { street: string; postalCode: string; city: string; countryCode?: string };
}
export type SignaturePreview = { fields: Record<SignatureField, SignatureCandidate[]>; warnings: string[] };

export const signatureFieldLabels: Record<SignatureField, string> = {
  companyName: 'Firmenname', email: 'E-Mail', phone: 'Telefon', website: 'Webseite', address: 'Anschrift', contactName: 'Ansprechpartner',
};

export interface LoadedContactForReview {
  id: string; kind: 'partner' | 'supplier'; number: string; name: string; status: string;
  revision: string; emails: string[]; addresses: string[];
  roleLabel?: string;
  roles?: Array<'CUSTOMER' | 'SUPPLIER'>;
}
export interface PossibleContactDuplicate {
  record: LoadedContactForReview;
  reasons: Array<'email' | 'name' | 'name-address'>;
}
const normalizedContactText = (value: string) => value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('de-DE');

/** Review hints from explicitly loaded own-company records, never an identity decision or merge. */
export function findPossibleContactDuplicates(input: { name: string; emails: string[]; address: string }, records: LoadedContactForReview[]): PossibleContactDuplicate[] {
  const name = normalizedContactText(input.name), address = normalizedContactText(input.address);
  const emails = new Set(input.emails.map(email => email.trim().toLowerCase()).filter(Boolean));
  return records.flatMap(record => {
    const reasons: PossibleContactDuplicate['reasons'] = [];
    if (record.emails.some(email => emails.has(email.trim().toLowerCase()))) reasons.push('email');
    if (name && normalizedContactText(record.name) === name) reasons.push(address && record.addresses.some(value => normalizedContactText(value) === address) ? 'name-address' : 'name');
    return reasons.length ? [{ record, reasons }] : [];
  }).sort((left, right) => Number(right.reasons.includes('email')) - Number(left.reasons.includes('email')) || left.record.id.localeCompare(right.record.id));
}
const countries: Record<string, string> = { deutschland: 'DE', germany: 'DE', österreich: 'AT', austria: 'AT', schweiz: 'CH', switzerland: 'CH', frankreich: 'FR', france: 'FR' };
const companyForm = /\b(?:GmbH(?:\s*&\s*Co\.?\s*KG)?|UG\s*\(haftungsbeschränkt\)|AG|KG|OHG|GbR|e\.?\s*K\.?|eG)\s*$/iu;
const streetSuffix = /(?:straße|strasse|str\.|weg|platz|allee|ring|gasse|chaussee|damm|ufer|steig|hof|markt|promenade)\s+\d{1,5}[a-z]?(?:\s*[-/]\s*\d{1,5}[a-z]?)?$/iu;

/** Bounded plain-text suggestions, not identity verification. No network or inferred prices/tax/bank data. */
export function previewBusinessPartnerSignature(raw: string): SignaturePreview {
  if (typeof raw !== 'string' || !raw.trim()) throw new Error('Bitte eine Textsignatur einfügen.');
  if (raw.length > 12_000 || raw.split(/\r?\n/).length > 120) throw new Error('Bitte nur die Signatur einfügen: höchstens 12.000 Zeichen und 120 Zeilen.');
  const result: SignaturePreview = { fields: { companyName: [], email: [], phone: [], website: [], address: [], contactName: [] }, warnings: [] };
  const sourceLines = raw.replace(/\r\n?/g, '\n').split('\n');
  const segments = sourceLines.flatMap((source, index) => source.split(/\s+[|·]\s+/u).map(value => ({ source, line: index + 1, text: value.trim() })));
  const add = (field: SignatureField, candidate: SignatureCandidate) => {
    if (!candidate.value || result.fields[field].some(entry => entry.value.toLocaleLowerCase('de-DE') === candidate.value.toLocaleLowerCase('de-DE'))) return;
    if (result.fields[field].length < 10) result.fields[field].push(candidate);
    else if (!result.warnings.includes('Viele mögliche Angaben gefunden. Bitte die Signatur auf den gewünschten Kontakt kürzen.')) result.warnings.push('Viele mögliche Angaben gefunden. Bitte die Signatur auf den gewünschten Kontakt kürzen.');
  };
  for (let index = 0; index < segments.length; index++) {
    const segment = segments[index]; const { text, source, line } = segment;
    if (!text || text.length > 500 || /^[>]/u.test(text)) continue;
    const candidate = (value: string): SignatureCandidate => ({ value, source, lines: [line] });
    const labeledCompany = /^(?:Firma|Unternehmen|Firmenname)\s*:\s*(.{2,200})$/iu.exec(text);
    if (labeledCompany) add('companyName', candidate(labeledCompany[1].trim()));
    else if (text.length <= 200 && !/[:<>@]/u.test(text) && companyForm.test(text)) add('companyName', candidate(text));
    const contact = /^(?:Ansprechpartner(?:in)?|Kontaktperson)\s*:\s*(.{2,200})$/iu.exec(text);
    if (contact) add('contactName', candidate(contact[1].trim()));
    for (const match of text.matchAll(/[a-z0-9._%+-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}/giu)) if (match[0].length <= 254 && !/https?:\/\/\S*$/iu.test(text.slice(0, match.index))) add('email', candidate(match[0]));
    const phone = /^(?:Tel(?:efon)?\.?|Phone|Mobil(?:e)?|Fon)\s*:?\s*(\+?[\d][\d\s()/.-]{4,78}\d)\s*$/iu.exec(text);
    if (phone && phone[1].replace(/\D/g, '').length >= 6) add('phone', candidate(phone[1].trim()));
    for (const match of text.matchAll(/(?:https?:\/\/|www\.)[^\s<>"']+/giu)) {
      const value = match[0].replace(/[.,;)\]]+$/u, '');
      if (match.index && /[\p{L}\d@]/u.test(text[match.index - 1])) continue;
      try { const url = new URL(value.startsWith('www.') ? `https://${value}` : value); if (value.length <= 300 && ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password && /^[a-z\d-]+(?:\.[a-z\d-]+)+$/iu.test(url.hostname) && !/^\d+(?:\.\d+){3}$/u.test(url.hostname)) add('website', candidate(value)); } catch { /* Not a usable website suggestion. */ }
    }
    const labeledStreet = /^(?:Straße|Strasse|Street)\s*:\s*(.+)$/iu.exec(text);
    const street = labeledStreet ? labeledStreet[1].trim() : text;
    if (!street || street.length > 200 || !/^\p{L}/u.test(street) || !(labeledStreet ? /\s\d{1,5}[a-z]?(?:\s*[-/]\s*\d{1,5}[a-z]?)?$/iu.test(street) : streetSuffix.test(street))) continue;
    // Only a directly following postcode/city belongs to this street. Never stitch separated signatures.
    const next = segments[index + 1];
    if (!next || next.line > line + 1 || !next.text || next.text.length > 150) continue;
    const postal = /^(?:(DE|D|FR)[-\s])?(\d{5})\s+([\p{L}][\p{L} .’'()-]{1,119})$/iu.exec(next.text);
    if (!postal) continue;
    const after = segments[index + 2];
    const countryCode = postal[1] ? postal[1].toUpperCase() === 'D' ? 'DE' : postal[1].toUpperCase() : after && after.line <= next.line + 1 ? countries[after.text.toLocaleLowerCase('de-DE')] : undefined;
    const address = { street, postalCode: postal[2], city: postal[3].trim(), ...(countryCode ? { countryCode } : {}) };
    const lines = [...new Set([line, next.line, ...(countryCode && !postal[1] && after ? [after.line] : [])])];
    add('address', { value: [street, `${address.postalCode} ${address.city}`, countryCode].filter(Boolean).join('\n'), source: lines.map(number => sourceLines[number - 1]).join('\n'), lines, address });
  }
  if (!Object.values(result.fields).some(entries => entries.length)) result.warnings.push('Keine unterstützten Angaben erkannt. Bitte die Daten selbst eintragen.');
  if (result.fields.address.some(entry => !entry.address?.countryCode)) result.warnings.push('Das Land ist in einer Anschrift nicht belegt. Vor dem Speichern im Formular prüfen.');
  if (Object.values(result.fields).some(entries => entries.length > 1)) result.warnings.push('Mehrere mögliche Angaben: Bitte je Feld die passende Quelle auswählen.');
  return result;
}
