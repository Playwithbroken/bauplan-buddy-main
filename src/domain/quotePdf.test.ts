import { buildQuotePdfDocument } from "@/domain/quotePdf";
import type { BillingProfile, PrintSettings } from "@/components/settings/printSettingsTypes";
import { hexToHslValue } from "@/services/brandingService";
import { quoteRevisionPdfNotes, quoteRevisionPdfReference, QuoteRevisionReferenceError } from '../../backend/common/src/quoteRevisionPresentation';

const layout: PrintSettings = { logoDataUrl: "", logoName: "", logoSize: "medium", logoPlacement: "beside", letterhead: "Muster GmbH", footer: "", paperSize: "A4", orientation: "landscape", marginPreset: "normal" };
const billing: BillingProfile = { supplierName: "Muster GmbH", supplierAddress: "Werkstraße 7\n34117 Kassel", supplierPostalAddress: { street: "Werkstraße 7", postalCode: "34117", city: "Kassel", countryCode: "DE" }, supplierTaxId: "DE123", supplierPhone: "123", supplierElectronicAddress: "info@muster.de", supplierElectronicAddressScheme: "EM", bankName: "Bank", iban: "DE12", bic: "BIC", paymentMeansCode: "58", paymentNote: "14 Tage", defaultTaxRate: 19, defaultPaymentTermsDays: 14 };

test("builds a professional quote in the user-selected orientation", () => {
  const document = buildQuotePdfDocument({ number: "ANG-2026-42", customerNumber: "K-1008", customerName: "Kunde GmbH", customerAddress: "Hauptstraße 1, 34117 Kassel", projectName: "Geländer", issueDate: "2026-09-13", validUntil: "2026-10-13", lines: [{ description: "Stahlgeländer", quantity: 12, unit: "m", unitPrice: 185 }], baseAmount: 2220, totalAmount: 2220, paymentTermsDays: 14 }, layout, billing);
  expect(document.layout.orientation).toBe("landscape");
  expect(document.businessHeader?.recipientAddress).toBe("Hauptstraße 1\n34117 Kassel");
  expect(document.tables?.[0].rows[0].total).toBe("2.220,00 €");
  expect(document.trailingSections?.[0].rows[6].value).toContain("13.10.2026");
});

test("converts tenant CI colors into the design-system format", () => {
  expect(hexToHslValue("#0F766E")).toBe("175 77% 26%");
  expect(hexToHslValue("#FFFFFF")).toBe("0 0% 100%");
  expect(hexToHslValue("invalid")).toBeNull();
});

test('local quote PDF keeps an optional heading separate from the long description', () => {
  const document = buildQuotePdfDocument({ number: 'AN-1', customerName: 'Customer', issueDate: '2026-10-01', lines: [{ title: 'Steel railing', description: 'Detailed execution\nSecond line', quantity: 1, unit: 'm', unitPrice: 100 }], baseAmount: 100, totalAmount: 100, paymentTermsDays: 14 }, layout, billing);
  expect(document.tables?.[0].rows[0]).toMatchObject({ positionTitle: 'Steel railing', description: 'Detailed execution\nSecond line' });
  expect(document.tables?.[0].columns.find(column => column.key === 'description')?.headingKey).toBe('positionTitle');
});

test('local download shows document terms and the same taxable base as the central chain', () => {
  const input = { number: 'AN-1', customerName: 'Customer', issueDate: '2026-10-09', lines: [{ description: 'Montage', quantity: 2, unit: 'm', unitPrice: 90 }, { description: 'Transport', quantity: 1, unit: 'Psch.', unitPrice: 112.5 }], baseAmount: 277.87, totalAmount: 277.87, documentAdjustment: { type: 'discount' as const, mode: 'percent' as const, value: 5, reason: 'Projekt-Nachlass' } };
  const document = buildQuotePdfDocument(input, layout, billing);
  const rows = document.trailingSections![0].rows;
  expect(rows[0].value).toBe('292,50 €'); expect(rows[1]).toMatchObject({ label: 'Projekt-Nachlass (5 %)', value: '-14,63 €' });
  expect(rows[3].value).toBe('52,80 €'); expect(rows[4].value).toBe('330,67 €');
  expect(() => buildQuotePdfDocument({ ...input, totalAmount: 292.5 }, layout, billing)).toThrow('quote_totals_require_review');
});

const revisionInput = { number: 'ANG-002', customerName: 'Customer', issueDate: '2026-10-09', status: 'sent', lines: [{ description: 'Montage', quantity: 1, unit: 'm', unitPrice: 100 }], baseAmount: 100, totalAmount: 100, previousRevision: { sourceNumber: 'ANG-001', createdAt: '2026-10-08T23:30:00.000Z', reason: 'INTERN-Preisuntergrenze', createdBy: 'secret-actor', sourceQuoteId: 'secret-id' } };
test('revised quote PDFs identify their immediate original without disclosing internal reasons or IDs', () => {
  const original = JSON.stringify(revisionInput); const document = buildQuotePdfDocument(revisionInput, layout, billing);
  expect(document.businessHeader?.referenceNotes).toEqual([{ title: 'Überarbeitetes Angebot', text: 'Dieses Angebot ersetzt Angebot ANG-001. Revision angelegt am 9.10.2026.' }]);
  expect(document.continuationLabel).toBe('Angebotsrevision'); expect(document.notice).toBeUndefined(); expect(JSON.stringify(document)).not.toMatch(/INTERN|secret/); expect(JSON.stringify(revisionInput)).toBe(original);
});
test('a revised draft stays clearly marked as a draft and never gets an invented revision counter', () => {
  const document = buildQuotePdfDocument({ ...revisionInput, status: 'draft' }, layout, billing);
  expect(document.businessHeader?.referenceNotes?.[0].title).toBe('ENTWURF - Überarbeitetes Angebot'); expect(document.continuationLabel).toBe('ENTWURF - Angebotsrevision'); expect(document.notice).toContain('ENTWURF'); expect(JSON.stringify(document)).not.toContain('Revision 1');
});
test('superseded originals and intermediate revisions show the replacement prominently without changing totals', () => {
  const document = buildQuotePdfDocument({ ...revisionInput, nextRevision: { targetNumber: 'ANG-003' } }, layout, billing);
  expect(document.businessHeader?.referenceNotes).toHaveLength(2); expect(document.businessHeader?.referenceNotes?.[0].title).toContain('ERSETZTES ORIGINAL'); expect(document.notice).toContain('ANG-003'); expect(document.continuationLabel).toBe('ERSETZTES ANGEBOT');
  expect(document.trailingSections?.[0].rows[2].value).toBe('100,00 €');
  expect(document.businessHeader?.projectLine).toContain('Status: Ersetzt');
  const dated = buildQuotePdfDocument({ ...revisionInput, validUntil: '2026-10-31', nextRevision: { targetNumber: 'ANG-003' } }, layout, billing);
  expect(dated.trailingSections?.[0].rows[6]).toEqual({ label: 'Ursprüngliche Bindefrist', value: 'Im Original: bis 31.10.2026.' });
});
test('legacy offers remain ordinary offers; malformed, multiline and self references fail closed', () => {
  const document = buildQuotePdfDocument({ ...revisionInput, previousRevision: null }, layout, billing); expect(document.businessHeader?.referenceNotes).toBeUndefined(); expect(document.continuationLabel).toBeUndefined();
  for (const previousRevision of [{ sourceNumber: 'ANG-002', createdAt: revisionInput.previousRevision.createdAt }, { sourceNumber: 'bad\nreference', createdAt: revisionInput.previousRevision.createdAt }, { sourceNumber: 'bad\u2028reference', createdAt: revisionInput.previousRevision.createdAt }, { sourceNumber: 'x'.repeat(129), createdAt: revisionInput.previousRevision.createdAt }, { sourceNumber: 'ANG-001', createdAt: '2026-10-09' }]) expect(() => buildQuotePdfDocument({ ...revisionInput, previousRevision }, layout, billing)).toThrow(QuoteRevisionReferenceError);
  expect(() => quoteRevisionPdfNotes('ANG-002', null, { targetNumber: 'ANG-002' })).toThrow(QuoteRevisionReferenceError); expect(() => quoteRevisionPdfReference({ sourceNumber: 'ANG-001', createdAt: new Date('invalid') })).toThrow(QuoteRevisionReferenceError);
});
