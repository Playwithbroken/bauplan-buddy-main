// Native synthetic QA only: no production database or company information.
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { confirmationTotals, type ConfirmationSnapshot } from '../services/invoice-service/src/domain/customerOrderConfirmation';
import { renderCustomerOrderConfirmationPdf } from '../services/invoice-service/src/domain/customerOrderConfirmationPdf';
import { renderInvoicePdf } from '../services/invoice-service/src/domain/invoiceEmail';
import type { InvoiceDispatchSnapshot } from '../services/invoice-service/src/domain/invoiceDispatch';
import { renderQuotePdf } from '../services/quote-service/src/domain/quoteEmail';
import type { QuoteDispatchSnapshot } from '../services/quote-service/src/domain/quoteDispatch';

async function main() {
  const directory = resolve('../tmp/pdfs/position-text-qa'); await mkdir(directory, { recursive: true });
  for (const variant of ['short', 'long'] as const) {
    const description = variant === 'long' ? Array.from({ length: 55 }, (_, index) => `Langtext Abschnitt ${String(index + 1).padStart(2, '0')}: Zuschnitt und Bohrungen nach freigegebener Zeichnung; Montage erfolgt bauseits.`).join('\n').slice(0, 3980) + '\nENDE-LANGTEXT' : 'Zuschnitt und Bohrungen nach freigegebener Zeichnung.\nMontage erfolgt bauseits.';
    const title = variant === 'long' ? 'Stahlgeländer - Ausführung und Leistungsumfang '.repeat(4).slice(0, 150) : 'Stahlgeländer, feuerverzinkt';
    const lines = [{ position: 1, title, description, quantity: '2', unit: 'm', unitPrice: '19.8765', taxRate: '19', netAmount: '' }, { position: 2, description: 'Bestandsposition ohne Überschrift.', quantity: '1', unit: 'Stk.', unitPrice: '10.50', taxRate: '19', netAmount: '' }];
    const totals = confirmationTotals(lines, 19); lines.forEach((line, index) => { line.netAmount = totals.netAmounts[index]; });
    const snapshot: ConfirmationSnapshot = { schemaVersion: 1, quote: { id: 'synthetic-quote', number: 'AN-TEXT-MUSTER', updatedAt: '2026-10-01T12:00:00.000Z', projectName: 'Synthetische Positionsprüfung' },
      issuer: { name: 'Muster Metallbau GmbH', street: 'Werkstraße 7', postalCode: '34117', city: 'Kassel', countryCode: 'DE', email: 'muster@example.test', phone: '+49 561 123456', website: 'example.test', taxNumber: 'MUSTER - nicht gültig', primaryColor: '#0F766E', documentFooter: 'Synthetischer Testbeleg - keine echte Bestellung, Auftragsbestätigung oder Rechnung.' },
      customer: { id: 'synthetic-customer', number: 'K-MUSTER', name: 'Beispiel Bau GmbH', address: { street: 'Kundenstraße 81', postalCode: '34131', city: 'Kassel', countryCode: 'DE' } }, deliveryAddress: null,
      customerOrderNumber: 'K-BEST-2026-0042', customerReference: 'Max Mustermann / Bauleitung', issueDate: '2026-10-01', deliveryDate: null, paymentTerms: 'Zahlbar innerhalb von 14 Tagen.', deliveryTerms: 'Synthetischer Prüfbeleg.', currency: 'EUR', taxTreatment: 'STANDARD', taxRate: '19', taxNote: null, ...totals, lines };
    for (const orientation of ['portrait', 'landscape'] as const) {
      const invoice: InvoiceDispatchSnapshot = { schemaVersion: 1, capturedAt: '2026-10-01T12:00:00.000Z', presentation: { orientation },
        invoice: { id: 'synthetic-invoice', number: 'RE-TEXT-MUSTER', status: 'DRAFT', issueDate: snapshot.issueDate, dueDate: '2026-10-15', currency: 'EUR', subtotalAmount: snapshot.subtotalAmount, taxAmount: snapshot.taxAmount, totalAmount: snapshot.totalAmount, taxTreatment: 'STANDARD', taxNote: null, projectName: snapshot.quote.projectName },
        issuer: { ...snapshot.issuer, name: snapshot.issuer.name, street: snapshot.issuer.street, postalCode: snapshot.issuer.postalCode, city: snapshot.issuer.city, countryCode: 'DE', taxNumber: snapshot.issuer.taxNumber, vatId: null, iban: null, bic: null, email: snapshot.issuer.email, phone: snapshot.issuer.phone, website: snapshot.issuer.website },
        customer: { id: 'synthetic-customer', number: snapshot.customer.number, name: snapshot.customer.name, email: null, address: snapshot.customer.address }, lines: lines.map(line => ({ ...line, total: line.netAmount })) };
      for (const paper of ['digital', 'letterhead'] as const) {
        await writeFile(resolve(directory, `AB-${variant}-${orientation}-${paper}.pdf`), await renderCustomerOrderConfirmationPdf(snapshot, { number: 'AB-TEXT-MUSTER', version: 1, status: 'DRAFT', orientation, paper }));
        await writeFile(resolve(directory, `Rechnung-${variant}-${orientation}-${paper}.pdf`), await renderInvoicePdf(invoice, paper));
      }
      const quote: QuoteDispatchSnapshot = { schemaVersion: 1, capturedAt: invoice.capturedAt,
        quote: { id: 'synthetic-quote', number: 'AN-TEXT-MUSTER', status: 'DRAFT', updatedAt: invoice.capturedAt, currency: 'EUR', issueDate: snapshot.issueDate, validUntil: null, projectName: snapshot.quote.projectName, netAmount: snapshot.subtotalAmount, taxTreatment: 'STANDARD', taxRate: 19, taxAmount: snapshot.taxAmount, grossAmount: snapshot.totalAmount, orientation },
        issuer: { ...invoice.issuer, legalName: null, logoUrl: null }, customer: { id: 'synthetic-customer', number: snapshot.customer.number, name: snapshot.customer.name, address: 'Kundenstraße 81\n34131 Kassel', contact: null, email: null, phone: null }, lines: invoice.lines };
      await writeFile(resolve(directory, `Angebot-${variant}-${orientation}-digital.pdf`), await renderQuotePdf(quote));
    }
  }
  console.log('20 native synthetic position-text QA PDFs written (heading, long text, legacy line, both A4 formats and print papers).');
}
main().catch(() => { console.error('Position-text QA generation failed.'); process.exitCode = 1; });
