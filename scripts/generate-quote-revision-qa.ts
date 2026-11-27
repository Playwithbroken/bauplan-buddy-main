import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { buildQuotePdfDocument, type QuotePdfRecord } from '../src/domain/quotePdf';
import { generateLocalPdfBlob } from '../src/domain/localPdfExport';
import type { QuoteDispatchSnapshot } from '../backend/services/quote-service/src/domain/quoteDispatch';
import type { BillingProfile, PrintSettings } from '../src/components/settings/printSettingsTypes';

// Native application renderers only, synthetic records only; no network, DB or mail.
const output = resolve('output/pdf');
const qaOutput = resolve('tmp/pdfs/quote-revision-qa-20261009');
const quoteRequire = createRequire(resolve('backend/services/quote-service/package.json'));
const { defaultDocumentTemplate, quoteRevisionPdfReference } = quoteRequire('@bauplan/common') as typeof import('../backend/common/src/index');
const { renderQuotePdf } = quoteRequire('./src/domain/quoteEmail.ts') as typeof import('../backend/services/quote-service/src/domain/quoteEmail');
const billing: BillingProfile = { supplierName: 'Muster Metallbau GmbH', supplierAddress: 'Werkstraße 7\n34117 Kassel', supplierPostalAddress: { street: 'Werkstraße 7', postalCode: '34117', city: 'Kassel', countryCode: 'DE' }, supplierTaxId: 'DE123456789', supplierPhone: '+49 561 123456', supplierElectronicAddress: 'angebote@example.test', supplierElectronicAddressScheme: 'EM', bankName: 'Musterbank', iban: 'DE12 3456 7890 1234 5678 90', bic: 'MUSTDEFFXXX', paymentMeansCode: '58', paymentNote: '14 Tage nach Rechnungsdatum.', defaultTaxRate: 19, defaultPaymentTermsDays: 14 };
const reference = { sourceNumber: 'ANG-2026-0042', createdAt: '2026-10-08T23:30:00.000Z', reason: 'INTERN-Preisuntergrenze', sourceQuoteId: 'SECRET-SOURCE-ID', createdBy: 'SECRET-ACTOR' };
const longNumber = 'ANG-2026-' + 'A'.repeat(119);
const longText = 'Werkstattfertigung nach freigegebener Zeichnung.\nInklusive Zuschnitt, Bohrungen und Montagepunkte. Maße bauseits prüfen.';
const shortLines = [{ title: 'Geländer Werkstattfertigung', description: longText, quantity: 2, unit: 'm', unitPrice: 90 }, { title: 'Montage', description: 'Montage auf der Baustelle nach Terminabstimmung.', quantity: 1, unit: 'Std.', unitPrice: 112.5 }];
const longLines = Array.from({ length: 24 }, (_, index) => ({ title: `Leistung ${index + 1} - Fertigung und Montage`, description: longText, quantity: 2, unit: 'm', unitPrice: 90 }));
const template = defaultDocumentTemplate('quote');

const main = async () => {
  await mkdir(output, { recursive: true }); await mkdir(qaOutput, { recursive: true });
  for (const orientation of ['portrait', 'landscape'] as const) {
    const layout: PrintSettings = { logoDataUrl: '', logoName: '', logoSize: 'medium', logoPlacement: 'beside', letterhead: 'Muster Metallbau GmbH\nWerkstraße 7\n34117 Kassel', footer: '', paperSize: 'A4', orientation, marginPreset: 'normal', paper: 'digital' };
    const input: QuotePdfRecord = { number: 'ANG-2026-0043', previousRevision: reference, customerNumber: 'K-1008', customerName: 'Habermann & Söhne GmbH', customerAddress: 'Schnurlos Straße 81\n34131 Kassel', customerContact: 'Max Habermann', projectName: 'Umbau Werkhalle Nord', issueDate: '2026-10-09', validUntil: '2026-10-31', status: 'sent', documentTemplate: template, lines: shortLines, baseAmount: 292.5, totalAmount: 277.87, documentAdjustment: { type: 'discount', mode: 'percent', value: 5, reason: 'Projekt-Nachlass' }, paymentTermsDays: 14 };
    const cases: Array<[string, QuotePdfRecord, PrintSettings]> = [
      ['revision-local-short', input, layout],
      ['revision-local-draft-long', { ...input, status: 'draft', lines: longLines, baseAmount: 4320, totalAmount: 4104 }, layout],
      ['replaced-local-short', { ...input, number: 'ANG-2026-0042', previousRevision: null, nextRevision: { targetNumber: 'ANG-2026-0043' } }, layout],
      ['chain-local-letterhead-long', { ...input, previousRevision: { ...reference, sourceNumber: longNumber }, nextRevision: { targetNumber: 'ANG-2026-' + 'B'.repeat(119) }, lines: longLines, baseAmount: 4320, totalAmount: 4104 }, { ...layout, paper: 'letterhead' }],
    ];
    for (const [name, record, paper] of cases) {
      const before = JSON.stringify(record); const blob = await generateLocalPdfBlob(buildQuotePdfDocument(record, paper, billing));
      if (JSON.stringify(record) !== before) throw new Error('QA input mutation');
      const buffer = Buffer.from(await blob.arrayBuffer()); await writeFile(resolve(qaOutput, `${name}-${orientation}.pdf`), buffer);
    }
    for (const long of [false, true]) {
      const lines = long ? longLines : shortLines; const total = long ? '4104.00' : '277.87';
      const snapshot: QuoteDispatchSnapshot = { schemaVersion: 1, capturedAt: '2026-10-09T10:00:00.000Z', revisionReference: quoteRevisionPdfReference({ ...reference, sourceNumber: long ? longNumber : reference.sourceNumber }), documentTemplate: template,
        documentAdjustment: { ...input.documentAdjustment!, baseAmount: long ? '4320.00' : '292.50', amount: long ? '216.00' : '14.63' },
        quote: { id: 'SYNTHETIC-QUOTE-ID', number: input.number, status: 'DRAFT', updatedAt: '2026-10-09T10:00:00.000Z', currency: 'EUR', issueDate: '2026-10-09T00:00:00.000Z', validUntil: '2026-10-31T00:00:00.000Z', projectName: input.projectName!, netAmount: total, taxTreatment: 'STANDARD', taxRate: 19, taxAmount: long ? '779.76' : '52.80', grossAmount: long ? '4883.76' : '330.67', orientation },
        issuer: { name: billing.supplierName, legalName: billing.supplierName, street: 'Werkstraße 7', postalCode: '34117', city: 'Kassel', countryCode: 'DE', taxNumber: '026/123/45678', vatId: 'DE123456789', iban: billing.iban, bic: billing.bic, email: billing.supplierElectronicAddress, phone: billing.supplierPhone, website: null, logoUrl: null, primaryColor: '#0f766e' },
        customer: { id: 'SYNTHETIC-CUSTOMER-ID', number: input.customerNumber!, name: input.customerName, address: input.customerAddress!, contact: 'Max Habermann', email: 'kunde@example.test', phone: null },
        lines: lines.map((line, index) => ({ position: index + 1, title: line.title, description: line.description, quantity: String(line.quantity), unit: line.unit, unitPrice: String(line.unitPrice), total: (line.quantity * line.unitPrice).toFixed(2) })),
      };
      const before = JSON.stringify(snapshot); const buffer = await renderQuotePdf(snapshot);
      await writeFile(resolve(qaOutput, `revision-central-${long ? 'long' : 'short'}-${orientation}.pdf`), buffer);
      if (!long) await writeFile(resolve(output, `Angebot-Revision-Muster-${orientation}.pdf`), buffer);
      if (JSON.stringify(snapshot) !== before) throw new Error('QA snapshot mutation');
      if (!long) { delete snapshot.revisionReference; await writeFile(resolve(qaOutput, `legacy-central-short-${orientation}.pdf`), await renderQuotePdf(snapshot)); }
    }
  }
  console.log('PASS: 14 native synthetic QA PDFs and 2 sample copies generated. No DB/SMTP/application data written.');
};
main().catch(error => { console.error(error); process.exitCode = 1; });
