import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defaultDocumentTemplate } from '../src/domain/documentTemplates';
import { buildQuotePdfDocument } from '../src/domain/quotePdf';
import { generateLocalPdfBlob } from '../src/domain/localPdfExport';
import type { BillingProfile, PrintSettings } from '../src/components/settings/printSettingsTypes';
const billing: BillingProfile = { supplierName: 'Muster Metallbau GmbH', supplierAddress: 'Werkstraße 7\n34117 Kassel', supplierPostalAddress: { street: 'Werkstraße 7', postalCode: '34117', city: 'Kassel', countryCode: 'DE' }, supplierTaxId: 'MUSTER - nicht gültig', supplierPhone: '+49 561 123456', supplierElectronicAddress: 'muster@example.test', supplierElectronicAddressScheme: 'EM', bankName: '', iban: '', bic: '', paymentMeansCode: '58', paymentNote: 'Synthetischer Musterbeleg - keine echte Rechnung.', defaultTaxRate: 19, defaultPaymentTermsDays: 14 };
const template = { ...defaultDocumentTemplate('quote'), beforeText: 'Guten Tag, Bauleitung,\nfür das besprochene Projekt bieten wir die nachfolgenden Leistungen an.', afterText: 'Vielen Dank für Ihre Anfrage.\nSynthetisches Testangebot für die Druckprüfung.', layout: { ...defaultDocumentTemplate('quote').layout, leftMm: 20, rightMm: 12, letterheadFirstMm: 45, letterheadFollowMm: 30, letterheadBottomMm: 22 } };
const directory = resolve('tmp/pdfs/document-template-qa'); await mkdir(directory, { recursive: true });
for (const orientation of ['portrait', 'landscape'] as const) {
  for (const paper of ['digital', 'letterhead'] as const) {
    const layout: PrintSettings = { logoDataUrl: '', logoName: '', logoSize: 'medium', logoPlacement: 'beside', letterhead: '', footer: '', paperSize: 'A4', orientation, marginPreset: 'normal', paper };
    const document = buildQuotePdfDocument({ documentTemplate: template, number: 'AN-MUSTER-0042', customerName: 'Beispiel Bau GmbH', customerAddress: 'Kundenstraße 81\n34131 Kassel', projectName: 'Umbau Werkhalle Nord', issueDate: '2026-10-01', validUntil: '2026-10-31', lines: Array.from({ length: 14 }, () => ({ description: 'Werkstattfertigung Stahlgeländer einschließlich Zuschnitt und Bohrungen nach freigegebener Zeichnung.', quantity: 2, unit: 'Stk.', unitPrice: 72.5 })), baseAmount: 2030, totalAmount: 2030 }, layout, billing);
    const blob = await generateLocalPdfBlob(document); await writeFile(resolve(directory, `quote-local-${orientation}-${paper}.pdf`), Buffer.from(await blob.arrayBuffer()));
  }
}
console.log('Four native local quote template PDFs written.');
