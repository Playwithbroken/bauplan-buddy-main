// Native print QA on synthetic data only. Never connects to a database or sends a document.
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { renderWorkSheetPdf, type WorkSheetPdfSnapshot } from '../services/invoice-service/src/domain/workSheetPdf';
import { renderDeliveryNotePdf, type DeliveryNotePdfSnapshot } from '../services/delivery-service/src/domain/deliveryNotePdf';

async function main() {
  const directory = resolve('../tmp/pdfs/field-position-text-qa');
  const output = resolve('../output/pdf'); await mkdir(directory, { recursive: true }); await mkdir(output, { recursive: true });
  for (const variant of ['short', 'long'] as const) {
    const description = variant === 'long' ? 'Zuschnitt und Montage nach freigegebener Zeichnung.\n'.repeat(90).slice(0, 3986) + '\nENDE-LANGTEXT' : 'Schließmechanismus geprüft und instand gesetzt.\nFunktionsprüfung gemeinsam mit der Bauleitung durchgeführt.';
    const title = variant === 'long' ? 'Türreparatur - Ausführung und Leistungsumfang '.repeat(4).slice(0, 150) : 'Türreparatur und Funktionsprüfung';
    const worksheet: WorkSheetPdfSnapshot = {
      issuer: { name: 'Muster Metallbau GmbH', street: 'Werkstraße 7', postalCode: '34117', city: 'Kassel', countryCode: 'DE', phone: '+49 561 123456', email: 'muster@example.test' },
      customer: { name: 'Beispiel Bau GmbH', number: 'K-MUSTER-1008', address: { street: 'Kundenstraße 81', postalCode: '34131', city: 'Kassel', countryCode: 'DE' } },
      workSheet: { number: 'AZ-POS-MUSTER', version: 1, status: 'DRAFT', workDate: new Date('2026-10-02T00:00:00Z'), technicianName: 'Max Mustermann', serviceLocation: 'Baustellenweg 12, Werkhalle Nord, 34225 Baunatal', customerContact: 'Erika Beispiel / Bauleitung', workDescription: 'Synthetischer Musterbeleg - kein echter Leistungsnachweis.', confirmedAt: null, customerConfirmedName: null, confirmationNote: null, customerSignature: null },
      project: { number: 'P-MUSTER-42', name: 'Reparatur Werkhalle Nord' },
      lines: [{ position: 1, type: 'REPAIR', title, description, quantity: 2.5, unit: 'Std.' }, { position: 2, type: 'MATERIAL', description: 'Bestandsposition ohne Überschrift.', quantity: 1, unit: 'Stk.' }],
    };
    const delivery: DeliveryNotePdfSnapshot = {
      organizationName: 'Muster Metallbau GmbH', organization: { legalName: 'Muster Metallbau GmbH', street: 'Werkstraße 7', postalCode: '34117', city: 'Kassel', phone: '+49 561 123456', email: 'muster@example.test', website: 'example.test', primaryColor: '#0f766e' },
      customer: { number: 'K-MUSTER-1008', legalName: 'Beispiel Bau GmbH' }, project: worksheet.project,
      note: { number: 'LS-POS-MUSTER', version: 1, status: 'DRAFT', issuedAt: new Date('2026-10-02T00:00:00Z'), deliveryDate: new Date('2026-10-05T00:00:00Z'), recipientName: 'Erika Beispiel / Bauleitung', deliveryAddress: 'Baustellenweg 12\nWerkhalle Nord - Tor 3\n34225 Baunatal', orderReference: 'K-BEST-MUSTER-42', notes: 'Synthetischer Musterbeleg - keine echte Lieferung.', issuedBy: 'synthetic-actor', deliveredAt: null, deliveredBy: null, acceptedAt: null, acceptedBy: null, acceptanceRecipient: null, acceptanceOutcome: null, acceptanceNote: null, acceptanceSignature: null, acceptanceSignatureSha256: null, reservationResolvedAt: null, reservationResolvedBy: null, reservationResolutionNote: null },
      items: [{ articleNumber: 'ART-MUSTER-1', title, description, quantity: 8, deliveredQuantity: 5, acceptedQuantity: null, acceptanceNote: null, unit: 'Stk.', unitPriceSnapshot: 185.5678, currencySnapshot: 'EUR' }, { articleNumber: 'ART-MUSTER-2', description: 'Bestandsposition ohne Überschrift.', quantity: 2, deliveredQuantity: 2, acceptedQuantity: null, acceptanceNote: null, unit: 'Stk.', unitPriceSnapshot: 25, currencySnapshot: 'EUR' }],
    };
    for (const orientation of ['portrait', 'landscape'] as const) {
      await writeFile(resolve(directory, `Arbeitszettel-${variant}-${orientation}.pdf`), await renderWorkSheetPdf({ ...worksheet, orientation }));
      for (const includePrices of [false, true]) await writeFile(resolve(directory, `Lieferschein-${variant}-${orientation}-${includePrices ? 'prices' : 'pricefree'}.pdf`), await renderDeliveryNotePdf({ ...delivery, orientation, includePrices }));
      if (variant === 'long') await writeFile(resolve(directory, `Lieferschein-long-${orientation}-letterhead.pdf`), await renderDeliveryNotePdf({ ...delivery, orientation, paper: 'letterhead' }));
      if (variant === 'short' && orientation === 'portrait') {
        await writeFile(resolve(output, 'Arbeitszettel-Positionsmuster-portrait.pdf'), await renderWorkSheetPdf({ ...worksheet, orientation }));
        await writeFile(resolve(output, 'Lieferschein-Positionsmuster-portrait.pdf'), await renderDeliveryNotePdf({ ...delivery, orientation }));
      }
    }
  }
  console.log('14 synthetic native QA PDFs and 2 portrait position samples generated.');
}
main().catch(() => { console.error('Field position PDF generation failed.'); process.exitCode = 1; });
