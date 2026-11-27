import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { buildQuotePdfDocument } from '../src/domain/quotePdf';
import { generateLocalPdfBlob } from '../src/domain/localPdfExport';
import type { BillingProfile, PrintSettings } from '../src/components/settings/printSettingsTypes';
const directory = resolve('tmp/pdfs/position-text-qa'); await mkdir(directory, { recursive: true });
const billing: BillingProfile = { supplierName: 'Muster Metallbau GmbH', supplierAddress: 'Werkstraße 7\n34117 Kassel', supplierPostalAddress: { street: 'Werkstraße 7', postalCode: '34117', city: 'Kassel', countryCode: 'DE' }, supplierTaxId: 'MUSTER - nicht gültig', supplierPhone: '', supplierElectronicAddress: 'muster@example.test', supplierElectronicAddressScheme: 'EM', bankName: '', iban: '', bic: '', paymentMeansCode: '58', paymentNote: 'Synthetischer Testbeleg.', defaultTaxRate: 19, defaultPaymentTermsDays: 14 };
for (const orientation of ['portrait', 'landscape'] as const) for (const paper of ['digital', 'letterhead'] as const) {
  const layout: PrintSettings = { logoDataUrl: '', logoName: '', logoSize: 'medium', logoPlacement: 'beside', letterhead: '', footer: '', paperSize: 'A4', orientation, marginPreset: 'normal', paper };
  const document = buildQuotePdfDocument({ number: 'AN-LOCAL-TEXT-MUSTER', customerName: 'Beispiel Bau GmbH', customerAddress: 'Kundenstraße 81\n34131 Kassel', projectName: 'Synthetische Positionsprüfung', issueDate: '2026-10-01', lines: [{ title: 'Stahlgeländer, feuerverzinkt', description: Array.from({ length: 55 }, (_, index) => `Langtext Abschnitt ${String(index + 1).padStart(2, '0')}: Zuschnitt und Bohrungen nach freigegebener Zeichnung; Montage erfolgt bauseits.`).join('\n').slice(0, 3980) + '\nENDE-LANGTEXT', quantity: 2, unit: 'm', unitPrice: 19.8765 }, { description: 'Bestandsposition ohne Überschrift.', quantity: 1, unit: 'Stk.', unitPrice: 10.5 }], baseAmount: 50.25, totalAmount: 50.25 }, layout, billing);
  const blob = await generateLocalPdfBlob(document); await writeFile(resolve(directory, `Angebot-local-long-${orientation}-${paper}.pdf`), Buffer.from(await blob.arrayBuffer()));
}
console.log('Four native local position-text PDF regressions written.');
