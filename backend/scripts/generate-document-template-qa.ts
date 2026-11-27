// Only synthetic document data. Native app renderers are used, not an unrelated PDF implementation.
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defaultDocumentTemplate } from '../common/src/documentTemplates';
import { renderCustomerOrderConfirmationPdf } from '../services/invoice-service/src/domain/customerOrderConfirmationPdf';
import { confirmationTotals, type ConfirmationSnapshot } from '../services/invoice-service/src/domain/customerOrderConfirmation';
import { renderInvoicePdf } from '../services/invoice-service/src/domain/invoiceEmail';
import type { InvoiceDispatchSnapshot } from '../services/invoice-service/src/domain/invoiceDispatch';
import { renderDeliveryNotePdf, type DeliveryNotePdfSnapshot } from '../services/delivery-service/src/domain/deliveryNotePdf';
import { renderQuotePdf } from '../services/quote-service/src/domain/quoteEmail';
import type { QuoteDispatchSnapshot } from '../services/quote-service/src/domain/quoteDispatch';

async function main() {
  const scratch = resolve('../tmp/pdfs/document-template-qa'); const output = resolve('../output/pdf');
  await mkdir(scratch, { recursive: true }); await mkdir(output, { recursive: true });
  const issuer = { name: 'Muster Metallbau GmbH', legalName: 'Muster Metallbau GmbH', street: 'Werkstraße 7', postalCode: '34117', city: 'Kassel', countryCode: 'DE', taxNumber: 'MUSTER - nicht gültig', vatId: null, iban: null, bic: null, email: 'muster@example.test', phone: '+49 561 123456', website: 'www.example.test', logoUrl: null, primaryColor: '#0F766E', documentFooter: 'Muster Metallbau GmbH | Werkstraße 7 | 34117 Kassel\nSynthetischer Musterbeleg - keine echte Rechnung. Steuer- und Bankdaten sind nicht gültig.' };
  const customer = { id: 'synthetic-customer', number: 'K-MUSTER-1008', name: 'Beispiel Bau GmbH', email: 'kunde@example.test', address: { street: 'Kundenstraße 81', postalCode: '34131', city: 'Kassel', countryCode: 'DE' } };
  const lines = Array.from({ length: 14 }, (_, index) => ({ position: index + 1, description: index % 3 === 0 ? 'Werkstattfertigung Stahlgeländer einschließlich Zuschnitt und Bohrungen nach freigegebener Zeichnung.' : index % 3 === 1 ? 'Montageleistung auf der Baustelle - Facharbeiterstunden' : 'Anfahrt, Transport und Baustelleneinrichtung', quantity: '2', unit: index % 3 === 1 ? 'Std.' : 'Stk.', unitPrice: '72.50', taxRate: '19', netAmount: '145.00', total: '145.00' }));
  const totals = confirmationTotals(lines, 19);
  const template = { ...defaultDocumentTemplate('invoice'), beforeText: 'Guten Tag, Bauleitung,\nwie gemeinsam abgestimmt, berücksichtigen wir für dieses Bauvorhaben die nachstehenden Leistungen.\nBitte verwenden Sie die Belegnummer bei Rückfragen.', afterText: 'Vielen Dank für die angenehme Zusammenarbeit.\nBitte stimmen Sie Anlieferungen mit dem Ansprechpartner vor Ort ab.\nDieser Text wurde für den einzelnen Kunden angepasst.', layout: { ...defaultDocumentTemplate('invoice').layout, leftMm: 20, rightMm: 12, letterheadFirstMm: 45, letterheadFollowMm: 30, letterheadBottomMm: 22, beforeTableMm: 7, afterTableMm: 6 } };
  const ab: ConfirmationSnapshot = { schemaVersion: 1, documentTemplate: template, quote: { id: 'synthetic-quote', number: 'AN-MUSTER-0042', updatedAt: '2026-10-01T12:00:00.000Z', projectName: 'Umbau Werkhalle Nord' }, issuer, customer, deliveryAddress: { street: 'Baustellenweg 12', postalCode: '34225', city: 'Baunatal' }, issueDate: '2026-10-01', deliveryDate: '2026-10-15', paymentTerms: 'Zahlbar innerhalb von 14 Tagen nach Rechnungsdatum ohne Abzug.', deliveryTerms: 'Anlieferung und Entladung sind mit der Bauleitung abzustimmen.', currency: 'EUR', taxTreatment: 'STANDARD', taxRate: '19', taxNote: null, ...totals, lines };
  const invoice: InvoiceDispatchSnapshot = { schemaVersion: 1, capturedAt: '2026-10-01T12:00:00.000Z', documentTemplate: template, presentation: { orientation: 'portrait' }, issuer, customer,
    invoice: { id: 'synthetic-invoice', number: 'RE-MUSTER-0042', status: 'DRAFT', issueDate: '2026-10-01T00:00:00.000Z', dueDate: '2026-10-15T00:00:00.000Z', currency: 'EUR', taxTreatment: 'STANDARD', taxNote: null, projectName: 'Umbau Werkhalle Nord', ...totals }, lines };
  const delivery: DeliveryNotePdfSnapshot = { documentTemplate: template, organizationName: issuer.name, organization: issuer, customer: { number: customer.number, legalName: customer.name }, includePrices: false, project: { number: 'PR-MUSTER-0042', name: 'Umbau Werkhalle Nord' },
    note: { number: 'LS-MUSTER-0042', version: 2, status: 'DELIVERED', issuedAt: new Date('2026-10-01'), deliveryDate: new Date('2026-10-15'), recipientName: 'Bauleitung', deliveryAddress: 'Baustellenweg 12\n34225 Baunatal', orderReference: 'AB-MUSTER-0042', notes: 'Lieferadresse weicht von der Rechnungsadresse ab.', issuedBy: 'synthetic', deliveredAt: null, deliveredBy: null, acceptedAt: null, acceptedBy: null, acceptanceRecipient: null, acceptanceOutcome: null, acceptanceNote: null, acceptanceSignature: null, acceptanceSignatureSha256: null, reservationResolvedAt: null, reservationResolvedBy: null, reservationResolutionNote: null }, items: lines.map(line => ({ description: line.description, articleNumber: `MAT-${line.position}`, quantity: 3, deliveredQuantity: 2, acceptedQuantity: null, acceptanceNote: null, unit: line.unit, unitPriceSnapshot: 72.5 })) };
  const quote: QuoteDispatchSnapshot = { schemaVersion: 1, capturedAt: '2026-10-01T12:00:00.000Z', documentTemplate: template, issuer, customer: { ...customer, address: 'Kundenstraße 81\n34131 Kassel', contact: null, phone: null }, quote: { id: 'synthetic-quote', number: 'AN-MUSTER-0042', status: 'DRAFT', updatedAt: '2026-10-01T12:00:00.000Z', currency: 'EUR', issueDate: '2026-10-01T00:00:00.000Z', validUntil: '2026-10-31T00:00:00.000Z', projectName: 'Umbau Werkhalle Nord', netAmount: totals.subtotalAmount, taxTreatment: 'STANDARD', taxRate: 19, taxAmount: totals.taxAmount, grossAmount: totals.totalAmount }, lines };
  for (const orientation of ['portrait', 'landscape'] as const) {
    for (const paper of ['digital', 'letterhead'] as const) {
      const cases = {
        ab: await renderCustomerOrderConfirmationPdf(ab, { number: 'AB-MUSTER-0042', version: 1, status: 'DRAFT', orientation, paper }),
        invoice: await renderInvoicePdf({ ...invoice, presentation: { orientation } }, paper),
        delivery: await renderDeliveryNotePdf({ ...delivery, orientation, paper }),
      };
      for (const [kind, buffer] of Object.entries(cases)) {
        await writeFile(resolve(scratch, `${kind}-${orientation}-${paper}.pdf`), buffer);
        if (kind === 'invoice' && orientation === 'portrait' && paper === 'digital') await writeFile(resolve(output, 'Belegvorlage-Rechnung-Digital.pdf'), buffer);
        if (kind === 'delivery' && orientation === 'portrait' && paper === 'letterhead') await writeFile(resolve(output, 'Belegvorlage-Lieferschein-Briefpapier.pdf'), buffer);
      }
    }
    await writeFile(resolve(scratch, `quote-${orientation}-digital.pdf`), await renderQuotePdf({ ...quote, quote: { ...quote.quote, orientation } }));
  }
  console.log('14 native server PDF cases written; two representative synthetic outputs retained. No live company data or email used.');
}
main().catch(() => { console.error('Native document template QA failed.'); process.exitCode = 1; });
