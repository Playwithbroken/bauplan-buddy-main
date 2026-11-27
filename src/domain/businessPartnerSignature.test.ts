import { findPossibleContactDuplicates, previewBusinessPartnerSignature, type LoadedContactForReview } from './businessPartnerSignature';

const signature = ['Muster Metallbau GmbH', 'Werkstraße 7', '12345 Berlin', 'Deutschland', 'E-Mail: kontakt@example.test', 'Tel.: +49 30 123456-0', 'www.example.test'].join('\n');

const existingContact = (patch: Partial<LoadedContactForReview> = {}): LoadedContactForReview => ({ id:'partner:1',kind:'partner',number:'K-1',name:'Muster GmbH',status:'ACTIVE',revision:'1',emails:['kontakt@example.test'],addresses:['Werkstraße 7\n12345 Berlin\nDE'],...patch });

it('finds exact company/contact emails across record kinds without treating a shared domain or plus aliases as identity', () => {
  const records=[existingContact(),existingContact({id:'supplier:1',kind:'supplier',number:'L-1',name:'Andere Firma',emails:['weitere@example.test','kontakt@example.test']})];
  expect(findPossibleContactDuplicates({name:'',emails:[' KONTAKT@example.test '],address:''},records).map(hint=>hint.record.id)).toEqual(['partner:1','supplier:1']);
  expect(findPossibleContactDuplicates({name:'',emails:['andere@example.test','kontakt+projekt@example.test'],address:''},records)).toEqual([]);
});
it('distinguishes a name-only hint from the same full name/address and ignores a shared building alone', () => {
  const records=[existingContact(),existingContact({id:'partner:2',name:'Andere GmbH'})];
  const exact=findPossibleContactDuplicates({name:' MUSTER   GmbH ',emails:[],address:'Werkstraße 7 12345 Berlin DE'},records);
  expect(exact).toHaveLength(1);expect(exact[0].reasons).toEqual(['name-address']);
  expect(findPossibleContactDuplicates({name:'Muster GmbH',emails:[],address:'Andere Straße 1 99999 Berlin DE'},records)[0].reasons).toEqual(['name']);
});
it('retains blocked/archived records and never changes loaded records or selects a winner', () => {
  const records=[existingContact({status:'BLOCKED'}),existingContact({id:'partner:2',status:'ARCHIVED'})];const before=JSON.stringify(records);
  const hints=findPossibleContactDuplicates({name:'Muster GmbH',emails:['kontakt@example.test'],address:''},records);
  expect(hints).toHaveLength(2);expect(hints.map(hint=>hint.record.status)).toEqual(['BLOCKED','ARCHIVED']);expect(JSON.stringify(records)).toBe(before);
});
it('returns no hints for an empty new draft rather than matching empty source fields', () => {
  expect(findPossibleContactDuplicates({name:' ',emails:['',' '],address:''},[existingContact({name:'',emails:[''],addresses:['']})])).toEqual([]);
});

it('extracts source-backed contact fields and one adjacent address block without adding bank/tax information', () => {
  const result = previewBusinessPartnerSignature(signature + '\nIBAN: DE02120300000000202051\nUSt-IdNr.: DE123456789');
  expect(result.fields.companyName[0].value).toBe('Muster Metallbau GmbH');
  expect(result.fields.email[0].value).toBe('kontakt@example.test');
  expect(result.fields.phone[0].value).toBe('+49 30 123456-0');
  expect(result.fields.website[0].value).toBe('www.example.test');
  expect(result.fields.address).toEqual([{ value: 'Werkstraße 7\n12345 Berlin\nDE', address: { street: 'Werkstraße 7', postalCode: '12345', city: 'Berlin', countryCode: 'DE' }, lines: [2, 3, 4], source: 'Werkstraße 7\n12345 Berlin\nDeutschland' }]);
  expect(JSON.stringify(result.fields)).not.toMatch(/DE021203|DE123456789/);
});

it('understands explicit firm/contact names and inline street/postcode segments while retaining the original source', () => {
  const result = previewBusinessPartnerSignature('Firma: Einzelbetrieb Muster\nAnsprechpartner: Anna von Muster\nWerkstraße 7 | DE-12345 Berlin\nMail: anna+bau@example.test');
  expect(result.fields.companyName[0].value).toBe('Einzelbetrieb Muster');
  expect(result.fields.contactName[0].value).toBe('Anna von Muster');
  expect(result.fields.address[0].source).toBe('Werkstraße 7 | DE-12345 Berlin');
  expect(result.fields.address[0].lines).toEqual([3]);
  expect(result.fields.email[0].value).toBe('anna+bau@example.test');
});

it('keeps multiple company/email/phone sources distinct and never stitches addresses across another company', () => {
  const result = previewBusinessPartnerSignature('Firma A GmbH\nWerkstraße 1\nFirma B GmbH\n12345 Berlin\na@firma.test\nb@firma.test\nTel: 030 123456\nMobil: 0171 1234567');
  expect(result.fields.companyName).toHaveLength(2); expect(result.fields.email).toHaveLength(2); expect(result.fields.phone).toHaveLength(2);
  expect(result.fields.address).toEqual([]); expect(result.warnings).toContain('Mehrere mögliche Angaben: Bitte je Feld die passende Quelle auswählen.');
});

it('does not infer a name, website, phone, country or address from an email, fax or bare numbers', () => {
  const result = previewBusinessPartnerSignature('anna@www.example.test\nAnna Muster\nFax: +49 30 123456\nHRB 12345\n123456789');
  expect(result.fields.email).toHaveLength(1); expect(result.fields.companyName).toEqual([]); expect(result.fields.phone).toEqual([]); expect(result.fields.address).toEqual([]); expect(result.fields.website).toEqual([]);
});

it('leaves an unproven address country unknown and unsupported four-digit addresses for manual entry', () => {
  const result = previewBusinessPartnerSignature('Werkstraße 7\n12345 Berlin\nWeitere Straße 8\n8000 Zürich');
  expect(result.fields.address).toHaveLength(1); expect(result.fields.address[0].address?.countryCode).toBeUndefined();
  expect(result.warnings).toContain('Das Land ist in einer Anschrift nicht belegt. Vor dem Speichern im Formular prüfen.');
});

it('ignores quoted mail, credential URLs and unsupported values instead of fabricating missing contact data', () => {
  const result = previewBusinessPartnerSignature('> alte-firma@example.test\nhttps://user:pass@private.example.test/\njavascript:alert(1)\nIBAN: DE02120300000000202051');
  expect(result.fields.email).toEqual([]); expect(result.fields.website).toEqual([]); expect(Object.values(result.fields).flat()).toEqual([]);
});

it('deduplicates repeated text but bounds large inputs, long lines and excessive candidates', () => {
  expect(previewBusinessPartnerSignature('a@example.test\na@example.test').fields.email).toHaveLength(1);
  expect(() => previewBusinessPartnerSignature(' ')).toThrow('Textsignatur');
  expect(() => previewBusinessPartnerSignature('a'.repeat(12001))).toThrow('12.000');
  expect(() => previewBusinessPartnerSignature('x\n'.repeat(121))).toThrow('120 Zeilen');
  expect(previewBusinessPartnerSignature('x'.repeat(501) + ' a@example.test').fields.email).toEqual([]);
  const many = previewBusinessPartnerSignature(Array.from({ length: 12 }, (_, i) => `adresse${i}@example.test`).join('\n'));
  expect(many.fields.email).toHaveLength(10); expect(many.warnings).toContain('Viele mögliche Angaben gefunden. Bitte die Signatur auf den gewünschten Kontakt kürzen.');
});
