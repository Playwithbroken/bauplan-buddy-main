import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defaultDocumentTemplate, parseDocumentTemplate } from '@bauplan/common';
import { renderQuotePdf } from '../services/quote-service/src/domain/quoteEmail';
import { renderInvoicePdf } from '../services/invoice-service/src/domain/invoiceEmail';
import { renderCustomerOrderConfirmationPdf } from '../services/invoice-service/src/domain/customerOrderConfirmationPdf';
import { renderDeliveryNotePdf } from '../services/delivery-service/src/domain/deliveryNotePdf';
import { renderWorkSheetPdf } from '../services/invoice-service/src/domain/workSheetPdf';
import { renderPurchaseOrderPdf } from '../services/procurement-service/src/domain/purchaseOrderEmail';
import { generateLocalPdfBlob } from '../../src/domain/localPdfExport';

async function main() {
  const root = resolve(__dirname, '../..');
  const output = resolve(root, 'output/pdf/hoefelmeyer'); const scratch = resolve(root, 'tmp/pdfs/company-letterhead');
  await mkdir(output, { recursive: true }); await mkdir(scratch, { recursive: true });
  const letterhead = { name: 'MB Metallbau Höfelmeyer GmbH', dataUrl: `data:image/jpeg;base64,${(await readFile(resolve(root, 'src/assets/letterheads/mb-hoefelmeyer.jpg'))).toString('base64')}`, widthMm: 210, heightMm: 297 };
  const template = (kind: Parameters<typeof defaultDocumentTemplate>[0]) => {
    const base = defaultDocumentTemplate(kind);
    const next = { ...base, letterhead, beforeText: `MUSTER - Layoutvorschau, kein gültiger Beleg.\n${base.beforeText}`, layout: { ...base.layout, letterheadFirstMm: 42, letterheadFollowMm: 42, letterheadBottomMm: 15 } };
    if (!parseDocumentTemplate(next)) throw new Error('Invalid stationery'); return next;
  };
  const issuer = { organizationId: 'synthetic', name: letterhead.name, legalName: letterhead.name, street: 'Industriestraße 32-34', postalCode: '49082', city: 'Osnabrück', countryCode: 'DE', taxNumber: null, vatId: null, iban: null, bic: null, email: 'muster@example.test', phone: null, website: null, logoUrl: null, primaryColor: '#b93d51' };
  const customer = { id: 'synthetic', number: 'K-MUSTER-001', name: 'Beispiel Bau GmbH', address: { street: 'Musterstraße 12', postalCode: '49074', city: 'Osnabrück', countryCode: 'DE' }, email: 'kunde@example.test' };
  const descriptions = ['Stahlgeländer - Werkstattfertigung nach Zeichnung', 'Montage und Befestigung auf der Baustelle', 'Anfahrt und Baustelleneinrichtung'];
  const buildLines = (count: number) => Array.from({ length: count }, (_, index) => ({ position: index + 1, title: descriptions[index % 3], description: 'Ausführung gemäß Abstimmung mit der Bauleitung, einschließlich der erforderlichen Nebenarbeiten.', quantity: '2', unit: 'Stk.', unitPrice: '100.00', taxRate: '19', netAmount: '200.00', total: '200.00' }));
  const totals = (count: number) => ({ subtotalAmount: `${count * 200}.00`, taxAmount: `${count * 38}.00`, totalAmount: `${count * 238}.00` });
  for (const orientation of ['portrait', 'landscape'] as const) for (const count of [3, 40]) {
    const lines = buildLines(count); const number = 'MUSTER-2026-001';
    const ab: any = { schemaVersion: 1, documentTemplate: template('orderConfirmation'), issuer, customer, quote: { id: 'synthetic', number: `AN-${number}`, updatedAt: '2026-10-27T12:00:00.000Z', projectName: 'Metallbauarbeiten Werkhalle' }, deliveryAddress: null, issueDate: '2026-10-27', deliveryDate: '2026-11-10', currency: 'EUR', taxTreatment: 'STANDARD', taxRate: '19', taxNote: null, paymentTerms: 'Zahlbar innerhalb von 14 Tagen ohne Abzug.', deliveryTerms: 'Ausführung nach Terminabstimmung.', ...totals(count), lines };
    const invoice: any = { schemaVersion: 1, capturedAt: '2026-10-27T12:00:00.000Z', documentTemplate: template('invoice'), presentation: { orientation }, issuer, customer, invoice: { id: 'synthetic', number: `RE-${number}`, status: 'DRAFT', issueDate: '2026-10-27', dueDate: '2026-11-10', currency: 'EUR', taxTreatment: 'STANDARD', taxNote: null, projectName: 'Metallbauarbeiten Werkhalle', ...totals(count) }, lines };
    const quote: any = { schemaVersion: 1, capturedAt: '2026-10-27T12:00:00.000Z', documentTemplate: template('quote'), issuer, customer: { ...customer, contact: null, phone: null, address: 'Musterstraße 12\n49074 Osnabrück' }, quote: { id: 'synthetic', number: `AN-${number}`, status: 'DRAFT', updatedAt: '2026-10-27T12:00:00.000Z', issueDate: '2026-10-27', validUntil: '2026-11-10', projectName: 'Metallbauarbeiten Werkhalle', currency: 'EUR', taxTreatment: 'STANDARD', taxRate: 19, netAmount: totals(count).subtotalAmount, taxAmount: totals(count).taxAmount, grossAmount: totals(count).totalAmount, orientation }, lines };
    const delivery: any = { documentTemplate: template('deliveryNote'), orientation, paper: 'digital', organizationName: issuer.name, organization: issuer, customer: { number: customer.number, legalName: customer.name }, includePrices: false, project: { number: 'P-MUSTER-001', name: 'Metallbauarbeiten Werkhalle' }, note: { number: `LS-${number}`, version: 1, status: 'DRAFT', issuedAt: new Date('2026-10-27'), deliveryDate: new Date('2026-11-10'), recipientName: customer.name, deliveryAddress: 'Musterstraße 12\n49074 Osnabrück', orderReference: `AB-${number}`, notes: 'MUSTER - Layoutvorschau.', issuedBy: 'synthetic', acceptanceSignature: null }, items: lines.map(line => ({ articleNumber: `ART-${line.position}`, ...line, deliveredQuantity: 2, acceptedQuantity: null, acceptanceNote: null })) };
    const workSheet: any = { documentTemplate: template('invoice'), orientation, issuer, customer, project: { number: 'P-MUSTER-001', name: 'Metallbauarbeiten Werkhalle' }, workSheet: { number: `AZ-${number}`, version: 1, status: 'DRAFT', workDate: new Date('2026-10-27'), technicianName: 'Max Mustermann', serviceLocation: 'Werkhalle', customerContact: 'Bauleitung', workDescription: 'MUSTER - Layoutvorschau. Montage und Funktionsprüfung der Geländeranlage.', confirmedAt: null, customerConfirmedName: null, confirmationNote: null, customerSignature: null }, lines: lines.map(line => ({ ...line, type: 'LABOR' })) };
    const order: any = { schemaVersion: 1, documentTemplate: template('quote'), issuer, supplier: { ...customer, code: 'L-MUSTER-001', contactPerson: null, phone: null, paymentTerms: null, address: 'Musterstraße 12\n49074 Osnabrück' }, order: { id: 'synthetic', number: `BE-${number}`, version: 1, status: 'DRAFT', projectId: 'P-MUSTER-001', orderDate: '2026-10-27', expectedDate: '2026-11-10', totalAmount: totals(count).subtotalAmount, currency: 'EUR', deliveryAddress: null, notes: 'MUSTER - Layoutvorschau, keine echte Bestellung.', orientation }, lines: lines.map(line => ({ id: String(line.position), inventoryItemId: 'synthetic', sku: `ART-${line.position}`, name: `${line.title}\n${line.description}`, unit: line.unit, quantity: line.quantity, unitPrice: line.unitPrice, totalPrice: line.total })) };
    const renderers = [
      ['Angebot', () => renderQuotePdf(quote)], ['Rechnung', () => renderInvoicePdf(invoice)],
      ['Auftragsbestaetigung', () => renderCustomerOrderConfirmationPdf(ab, { number: `AB-${number}`, version: 1, status: 'DRAFT', orientation })],
      ['Lieferschein', () => renderDeliveryNotePdf(delivery)], ['Arbeitszettel', () => renderWorkSheetPdf(workSheet)], ['Bestellung', () => renderPurchaseOrderPdf(order)],
    ] as const;
    for (const [name, render] of renderers) {
      const buffer = await render();
      await writeFile(resolve(scratch, `${name}-${orientation}-${count}.pdf`), buffer);
      if (orientation === 'portrait' && count === 3) await writeFile(resolve(output, `${name}-Briefpapier-Muster.pdf`), buffer);
    }
    for (const type of ['Angebot', 'Rechnung', 'Lieferschein', 'Bestellung'] as const) {
      const blob = await generateLocalPdfBlob({ type, id: `LOKAL-${number}`, title: 'MUSTER - Layoutvorschau', layout: { letterheadBackground: letterhead, logoDataUrl: '', logoSize: 'medium', logoPlacement: 'beside', letterhead: 'SHOULD NOT BE PRINTED', footer: 'SHOULD NOT BE PRINTED', paperSize: 'A4', orientation, marginPreset: 'normal' }, sections: [], businessHeader: { companyName: issuer.name, senderLine: issuer.name, recipientName: customer.name, recipientAddress: 'Musterstraße 12\n49074 Osnabrück', metadata: [{ label: 'Belegnummer', value: number }], intro: 'MUSTER - Layoutvorschau.' }, tables: [{ title: 'Positionen', columns: [{ key: 'position', label: 'Pos.', width: 0.1 }, { key: 'description', label: 'Bezeichnung', width: 0.65 }, { key: 'quantity', label: 'Menge', width: 0.25, align: 'right' }], rows: lines.map(line => ({ position: String(line.position), description: `${line.title}\n${line.description}`, quantity: '2 Stk.' })) }] });
      await writeFile(resolve(scratch, `${type}-local-${orientation}-${count}.pdf`), Buffer.from(await blob.arrayBuffer()));
    }
  }
  console.log('40 native PDF variants generated; six portrait samples in output/pdf/hoefelmeyer.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
