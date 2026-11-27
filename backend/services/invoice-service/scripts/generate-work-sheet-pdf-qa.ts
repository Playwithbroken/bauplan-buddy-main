import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { renderWorkSheetPdf, type WorkSheetPdfSnapshot } from '../src/domain/workSheetPdf';
import { createCanvas } from '@napi-rs/canvas';

const outputDirectory = resolve(process.cwd(), '../../../output/pdf');
const outputPath = resolve(outputDirectory, 'Arbeitszettel-Muster-QA.pdf');
const signatureCanvas = createCanvas(500, 180);
const signatureContext = signatureCanvas.getContext('2d');
signatureContext.strokeStyle = '#111827';
signatureContext.lineWidth = 6;
signatureContext.lineCap = 'round';
signatureContext.beginPath();
signatureContext.moveTo(30, 125);
signatureContext.bezierCurveTo(80, 20, 105, 160, 145, 75);
signatureContext.bezierCurveTo(185, 5, 170, 160, 225, 92);
signatureContext.bezierCurveTo(275, 32, 300, 145, 350, 82);
signatureContext.bezierCurveTo(385, 42, 415, 105, 470, 66);
signatureContext.stroke();
const signature = signatureCanvas.toBuffer('image/png');
const logoCanvas = createCanvas(96, 64); const logoContext = logoCanvas.getContext('2d');
logoContext.fillStyle = '#0F766E';
logoContext.fillRect(8, 30, 70, 27); logoContext.fillRect(16, 18, 18, 20); logoContext.fillRect(39, 11, 18, 27); logoContext.fillRect(62, 4, 16, 34);
const logoDataUrl = `data:image/png;base64,${logoCanvas.toBuffer('image/png').toString('base64')}`;

const main = async () => {
const sample: WorkSheetPdfSnapshot = {
  issuer: { name: 'Muster Metallbau GmbH', street: 'Werkstraße 7', postalCode: '34117', city: 'Kassel', countryCode: 'DE', phone: '+49 561 123456', email: 'muster@example.test', website: 'example.test', primaryColor: '#0F766E', documentFooter: 'Muster Metallbau GmbH | Werkstraße 7 | 34117 Kassel\nSynthetischer Musterbeleg - kein echter Leistungsnachweis. Unterschrift nur zur Layoutprüfung.' },
  customer: { number: 'K-100', name: 'Beispiel Bau GmbH', address: { street: 'Baustrasse 8', postalCode: '10117', city: 'Berlin', countryCode: 'DE' } },
  workSheet: { number: 'AZ-2026-MUSTER', version: 2, status: 'CONFIRMED', workDate: new Date('2026-10-08'), technicianName: 'Max Monteur',
    serviceLocation: 'Werkhalle Nord - Tor 3', customerContact: 'Erika Beispiel / Bauleitung', workDescription: 'Türanlage geprüft und instand gesetzt. Funktionsprüfung gemeinsam mit der Bauleitung durchgeführt.',
    confirmedAt: new Date('2026-10-08T14:30:00Z'),
    customerConfirmedName: 'Erika Beispiel', confirmationNote: 'Funktionsprüfung durchgeführt; Beschädigung am Türblatt nicht Bestandteil dieses Auftrags.', customerSignature: signature },
  project: { number: 'P-2026-17', name: 'Umbau Werkhalle' },
  lines: [
    { position: 1, type: 'REPAIR', title: 'Türreparatur und Funktionsprüfung', description: 'Fehler eingegrenzt, Schließmechanismus eingestellt und geprüft.', quantity: 2.5, unit: 'Std.' },
    { position: 2, type: 'MATERIAL', title: 'Ersatzteil Schließmechanismus', description: 'Inklusive Befestigungsmaterial eingebaut.', quantity: 1, unit: 'Stk.' },
    { position: 3, type: 'TRAVEL', description: 'An- und Abfahrt Baustelle', quantity: 24, unit: 'km' },
  ],
};
const pdf = await renderWorkSheetPdf(sample);

await mkdir(outputDirectory, { recursive: true });
await writeFile(outputPath, pdf);
const draft: WorkSheetPdfSnapshot = { ...sample, workSheet: { ...sample.workSheet, status: 'DRAFT', version: 1, confirmedAt: null, customerConfirmedName: null, customerSignature: null, confirmationNote: null } };
for (const [name, document] of [
  ['Arbeitszettel-Professionell-Hochformat.pdf', { ...draft, orientation: 'portrait' }],
  ['Arbeitszettel-Professionell-Querformat.pdf', { ...sample, orientation: 'landscape' }],
  ['Arbeitszettel-Professionell-Briefpapier.pdf', { ...draft, orientation: 'portrait', paper: 'letterhead' }],
] as Array<[string, WorkSheetPdfSnapshot]>) await writeFile(resolve(outputDirectory, name), await renderWorkSheetPdf(document));
const scratch = resolve(outputDirectory, '../../tmp/pdfs/worksheet-layout-qa'); await mkdir(scratch, { recursive: true });
const long: WorkSheetPdfSnapshot = { ...sample,
  workSheet: { ...sample.workSheet, technicianName: 'Mitarbeiter mit langem Namen '.repeat(5).slice(0, 120), customerContact: 'Bauleitung mit langem Ansprechpartner '.repeat(4).slice(0, 120), serviceLocation: 'Werkhalle Nord mit ergänzendem Einsatzort '.repeat(7).slice(0, 250),
    workDescription: 'BESCHREIBUNG-START\n'.padEnd(980, 'W') + '\nBESCHREIBUNG-ENDE', customerConfirmedName: 'Kundenname mit langem Namen '.repeat(5).slice(0, 120), confirmationNote: 'VORBEHALT-START\n'.padEnd(480, 'V') + '\nVORBEHALT-ENDE' },
  lines: [{ ...sample.lines[0], title: 'Türreparatur und detaillierter Leistungsumfang '.repeat(4).slice(0, 150), description: 'LANGTEXT-START\n'.padEnd(3980, 'L') + '\nLANGTEXT-ENDE', unit: 'Sondereinheit mit Langbezeichnung'.slice(0, 30), quantity: 1000000000 }, ...sample.lines.slice(1)] };
for (const [variant, source] of [['draft', draft], ['signed', sample], ['long', long], ['logo', { ...sample, issuer: { ...sample.issuer, logoUrl: logoDataUrl, primaryColor: '#174A72' } }], ['broken-signature', { ...sample, issuer: { ...sample.issuer, logoUrl: 'https://example.test/never-fetch.png', primaryColor: 'invalid' }, workSheet: { ...sample.workSheet, customerSignature: Buffer.from('invalid image') } }]] as Array<[string, WorkSheetPdfSnapshot]>) {
  for (const orientation of ['portrait', 'landscape'] as const) for (const paper of ['digital', 'letterhead'] as const)
    await writeFile(resolve(scratch, `Arbeitszettel-${variant}-${orientation}-${paper}.pdf`), await renderWorkSheetPdf({ ...source, orientation, paper }));
}
console.log('Generated 3 professional worksheet samples and 20 layout stress PDFs; synthetic data only.');
};

void main();
