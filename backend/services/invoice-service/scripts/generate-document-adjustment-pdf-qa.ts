import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { documentCommercialTotals } from '@bauplan/common';
import { renderQuotePdf } from '../../quote-service/src/domain/quoteEmail';
import { renderCustomerOrderConfirmationPdf } from '../src/domain/customerOrderConfirmationPdf';
import { renderInvoicePdf } from '../src/domain/invoiceEmail';
import type { QuoteDispatchSnapshot } from '../../quote-service/src/domain/quoteDispatch';
import type { ConfirmationSnapshot } from '../src/domain/customerOrderConfirmation';
import type { InvoiceDispatchSnapshot } from '../src/domain/invoiceDispatch';

async function main() {
  const directory = resolve(process.cwd(), '../../../output/pdf/gesamtbeleg-qa');
  await mkdir(directory, { recursive: true });
  const lines = Array.from({ length: 24 }, (_, index) => ({ position: index + 1, title: index % 3 === 0 ? `Stahlgeländer - Abschnitt ${index + 1}` : undefined,
    description: 'Werkstattfertigung nach freigegebener Zeichnung. Zuschnitt, Bohrungen und Endkontrolle sind enthalten.', quantity: '2.5', unit: 'm', unitPrice: index % 2 ? '90' : '112.5' }));
  const totals = documentCommercialTotals(lines, 19, { type: 'discount', mode: 'percent', value: 5, reason: 'Projekt-Nachlass auf sämtliche vereinbarten Lieferungen und Leistungen einschließlich Montage' });
  const issuer = { name: 'Muster Metallbau GmbH', legalName: 'Muster Metallbau GmbH', street: 'Werkstraße 7', postalCode: '34117', city: 'Kassel', countryCode: 'DE', taxNumber: 'SYNTHETISCH', vatId: null, iban: null, bic: null, email: 'muster@example.test', phone: '+49 561 123456', website: null, logoUrl: null, primaryColor: '#0f766e' };
  const customer = { id: 'synthetic-customer', number: 'K-MUSTER-1008', name: 'Beispiel Bau GmbH', email: 'kunde@example.test', phone: null, address: { street: 'Baustellenweg 12', postalCode: '34225', city: 'Baunatal', countryCode: 'DE' } };
  const confirmation: ConfirmationSnapshot = { schemaVersion: 1, quote: { id: 'synthetic-quote', number: 'ANG-MUSTER-0042', updatedAt: '2026-10-09T09:00:00.000Z', projectName: 'Werkhalle Nord' }, issuer, customer,
    deliveryAddress: null, issueDate: '2026-10-09', deliveryDate: '2026-10-30', paymentTerms: 'Zahlbar innerhalb von 14 Tagen ohne Abzug. Synthetischer Prüfbeleg, keine echte Forderung.', deliveryTerms: 'Lieferung nach Abstimmung mit der Bauleitung.', currency: 'EUR', taxTreatment: 'STANDARD', taxRate: '19', taxNote: null,
    subtotalAmount: totals.subtotalAmount, taxAmount: totals.taxAmount, totalAmount: totals.totalAmount, documentAdjustment: totals.documentAdjustment!, customerOrderNumber: 'K-BEST-0042', customerReference: 'Max Mustermann / Bauleitung',
    lines: lines.map((line, index) => ({ ...line, taxRate: '19', netAmount: totals.netAmounts[index] })) };
  for (const orientation of ['portrait', 'landscape'] as const) {
    const quote: QuoteDispatchSnapshot = { schemaVersion: 1, capturedAt: '2026-10-09T09:00:00.000Z', issuer, customer: { ...customer, address: 'Baustellenweg 12\n34225 Baunatal', contact: 'Max Mustermann' }, documentAdjustment: totals.documentAdjustment!,
      quote: { id: 'synthetic-quote', number: 'ANG-MUSTER-0042', status: 'DRAFT', updatedAt: '2026-10-09T09:00:00.000Z', currency: 'EUR', issueDate: '2026-10-09', validUntil: '2026-10-31', projectName: 'Werkhalle Nord - synthetischer Prüfbeleg', netAmount: totals.subtotalAmount, taxTreatment: 'STANDARD', taxRate: 19, taxAmount: totals.taxAmount, grossAmount: totals.totalAmount, orientation },
      lines: lines.map((line, index) => ({ ...line, total: totals.netAmounts[index] })) };
    const invoice: InvoiceDispatchSnapshot = { schemaVersion: 1, capturedAt: '2026-10-09T09:00:00.000Z', presentation: { orientation }, issuer, customer, documentAdjustment: totals.documentAdjustment!,
      invoice: { id: 'synthetic-invoice', number: 'INV-MUSTER-0042', status: 'DRAFT', issueDate: '2026-10-09', dueDate: '2026-10-23', currency: 'EUR', subtotalAmount: totals.subtotalAmount, taxTreatment: 'STANDARD', taxNote: null, taxAmount: totals.taxAmount, totalAmount: totals.totalAmount, projectName: 'Werkhalle Nord - synthetischer Prüfbeleg' },
      lines: lines.map((line, index) => ({ ...line, taxRate: '19', total: totals.netAmounts[index] })) };
    const documents = [
      ['Angebot', await renderQuotePdf(quote)],
      ['Auftragsbestaetigung', await renderCustomerOrderConfirmationPdf(confirmation, { number: 'AB-MUSTER-0042', version: 1, status: 'DRAFT', orientation })],
      ['Rechnung', await renderInvoicePdf(invoice)],
    ] as const;
    for (const [kind, buffer] of documents) { const path = resolve(directory, `${kind}-Nachlass-${orientation}.pdf`); await writeFile(path, buffer); console.log(`${kind} ${orientation}: ${path}`); }
  }
  console.log(JSON.stringify({ positionSubtotal: totals.positionSubtotalAmount, adjustment: totals.documentAdjustment?.amount, net: totals.subtotalAmount, tax: totals.taxAmount, gross: totals.totalAmount }));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
