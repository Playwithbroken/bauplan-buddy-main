// Synthetic QA documents, never from a live company or database.
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { renderCustomerOrderConfirmationPdf } from '../services/invoice-service/src/domain/customerOrderConfirmationPdf';
import { confirmationTotals, type ConfirmationSnapshot } from '../services/invoice-service/src/domain/customerOrderConfirmation';
import { renderInvoicePdf } from '../services/invoice-service/src/domain/invoiceEmail';
import type { InvoiceDispatchSnapshot } from '../services/invoice-service/src/domain/invoiceDispatch';

async function main() {
  const orientationIndex = process.argv.indexOf('--orientation');
  const selectedOrientation = orientationIndex === -1 ? undefined : process.argv[orientationIndex + 1];
  if (orientationIndex !== -1 && selectedOrientation !== 'portrait' && selectedOrientation !== 'landscape') throw new Error('Invalid QA orientation');
  const orientations: Array<'portrait' | 'landscape'> = selectedOrientation ? [selectedOrientation] : ['portrait', 'landscape'];
  const lines = Array.from({ length: 18 }, (_, index) => ({ title: index % 3 === 0 ? 'Stahlgeländer, feuerverzinkt' : index % 3 === 1 ? 'Montagearbeiten' : 'Transport und Einrichtung', position: index + 1, description: index % 3 === 0 ? 'Werkstattfertigung einschließlich Zuschnitt und Bohrungen nach freigegebener Zeichnung.\nMontage erfolgt bauseits.' : index % 3 === 1 ? 'Montageleistung auf der Baustelle - Facharbeiterstunden' : 'Anfahrt, Transport und Baustelleneinrichtung', quantity: index % 3 === 0 ? '12.5' : '2', unit: index % 3 === 0 ? 'm' : index % 3 === 1 ? 'Std.' : 'Psch.', unitPrice: index % 3 === 0 ? '185.5678' : '72.50', taxRate: '19', netAmount: '' }));
  const totals = confirmationTotals(lines, 19); lines.forEach((line, index) => { line.netAmount = totals.netAmounts[index]; });
  const snapshot: ConfirmationSnapshot = { schemaVersion: 1, quote: { id: 'synthetic-quote', number: 'AN-MUSTER-0042', updatedAt: '2026-10-01T12:00:00.000Z', projectName: 'Umbau Werkhalle Nord - Musterbeleg zur Layoutprüfung' },
    issuer: { name: 'Muster Metallbau GmbH', street: 'Werkstraße 7', postalCode: '34117', city: 'Kassel', countryCode: 'DE', taxNumber: 'MUSTER - nicht gültig', phone: '+49 561 123456', email: 'muster@example.test', website: 'www.example.test', primaryColor: '#0F766E', documentFooter: 'Muster Metallbau GmbH | Werkstraße 7 | 34117 Kassel\nDies ist ein synthetischer Testbeleg, keine echte Auftragsbestätigung. Steuer- und Bankdaten sind nicht gültig.' },
    customer: { id: 'synthetic-customer', number: 'K-MUSTER-1008', name: 'Beispiel Bau GmbH', address: { street: 'Kundenstraße 81', postalCode: '34131', city: 'Kassel', countryCode: 'DE' } }, deliveryAddress: { street: 'Baustellenweg 12', additionalLine: 'Werkhalle Nord - Tor 3', postalCode: '34225', city: 'Baunatal', countryCode: 'DE' },
    customerOrderNumber: 'K-BEST-2026-0042', customerReference: 'Max Mustermann / Bauleitung',
    issueDate: '2026-10-01', deliveryDate: '2026-10-15', currency: 'EUR', taxTreatment: 'STANDARD', taxRate: '19', taxNote: null,
    paymentTerms: 'Zahlbar innerhalb von 14 Tagen nach Rechnungsdatum ohne Abzug. Die Rechnungsstellung erfolgt erst nach gesonderter Prüfung der erbrachten Leistungen.',
    deliveryTerms: 'Lieferung an die oben genannte Baustellenadresse. Anlieferung und Entladung sind mit der Bauleitung abzustimmen. Dieser Musterbeleg dient ausschließlich der Layoutprüfung.',
    subtotalAmount: totals.subtotalAmount, taxAmount: totals.taxAmount, totalAmount: totals.totalAmount, lines };
  const output = resolve('../output/pdf'); await mkdir(output, { recursive: true });
  for (const orientation of orientations) {
    const pdf = await renderCustomerOrderConfirmationPdf(snapshot, { number: 'AB-MUSTER-2026-00001', version: 1, status: 'DRAFT', orientation });
    // These two explicitly named synthetic outputs are owned by this QA builder.
    await writeFile(resolve(output, `Auftragsbestaetigung-Muster-${orientation}.pdf`), pdf);
  }
  console.log(`Synthetic AB QA PDF(s) written: ${orientations.join(', ')}.`);
  if (process.argv.includes('--references-qa')) {
    const scratch = resolve('../tmp/pdfs/customer-reference-qa'); await mkdir(scratch, { recursive: true });
    for (const variant of ['normal', 'long', 'empty'] as const) {
      const references = variant === 'empty' ? {} : variant === 'long' ? { customerOrderNumber: 'BESTELLNUMMER-'.padEnd(100, '9'), customerReference: 'Ansprechpartner '.repeat(9).trim().padEnd(150, 'x') } : { customerOrderNumber: snapshot.customerOrderNumber, customerReference: snapshot.customerReference };
      const { customerOrderNumber: _order, customerReference: _reference, ...withoutReferences } = snapshot;
      const sample: ConfirmationSnapshot = { ...withoutReferences, ...references };
      for (const orientation of ['portrait', 'landscape'] as const) for (const paper of ['digital', 'letterhead'] as const) {
        const confirmationPdf = await renderCustomerOrderConfirmationPdf(sample, { number: 'AB-MUSTER-2026-00001', version: 1, status: 'DRAFT', orientation, paper });
        await writeFile(resolve(scratch, `AB-${variant}-${orientation}-${paper}.pdf`), confirmationPdf);
        const invoice: InvoiceDispatchSnapshot = { schemaVersion: 1, capturedAt: '2026-10-01T12:00:00.000Z', presentation: { orientation },
          invoice: { id: 'synthetic-invoice', number: 'RE-MUSTER-2026-00001', status: 'DRAFT', issueDate: sample.issueDate, dueDate: '2026-10-15', currency: 'EUR', subtotalAmount: sample.subtotalAmount, taxAmount: sample.taxAmount, totalAmount: sample.totalAmount, taxTreatment: sample.taxTreatment, taxNote: null, projectName: 'Umbau Werkhalle Nord' },
          issuer: { ...sample.issuer, name: sample.issuer.name, street: sample.issuer.street, postalCode: sample.issuer.postalCode, city: sample.issuer.city, countryCode: 'DE', taxNumber: sample.issuer.taxNumber, vatId: null, iban: null, bic: null, email: sample.issuer.email, phone: sample.issuer.phone, website: sample.issuer.website },
          customer: { ...references, id: 'synthetic-customer', number: sample.customer.number, name: sample.customer.name, email: null, address: sample.customer.address },
          lines: sample.lines.map(line => ({ ...line, total: line.netAmount })) };
        await writeFile(resolve(scratch, `Rechnung-${variant}-${orientation}-${paper}.pdf`), await renderInvoicePdf(invoice, paper));
      }
    }
    console.log('24 synthetic reference QA PDFs written to owned scratch folder (AB/invoice, short/max-length/empty, portrait/landscape, digital/letterhead).');
  }
}
main().catch(() => { console.error('Synthetic AB PDF generation failed.'); process.exitCode = 1; });
