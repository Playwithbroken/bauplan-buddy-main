import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { renderPurchaseOrderPdf } from '../src/domain/purchaseOrderEmail';
import type { PurchaseOrderDispatchSnapshot } from '../src/domain/purchaseOrderDispatch';

const logoCanvas = createCanvas(260, 120);
const logoContext = logoCanvas.getContext('2d');
logoContext.fillStyle = '#0f766e';
logoContext.fillRect(8, 24, 104, 72);
logoContext.fillStyle = '#ffffff';
logoContext.font = 'bold 42px sans-serif';
logoContext.fillText('MM', 20, 76);

const snapshot: PurchaseOrderDispatchSnapshot = {
  schemaVersion: 1,
  issuer: {
    organizationId: 'tenant-1', name: 'Muster Metallbau GmbH', legalName: 'Muster Metallbau GmbH',
    street: 'Musterstrasse 51', postalCode: '12345', city: 'Stadt', phone: '0211 12345 67',
    email: 'info@muster-metallbau.de', website: 'www.muster-metallbau.de', taxNumber: '123/456/78901',
    vatId: 'DE123456789', iban: 'DE57 1234 5678 9999 9999 99', bic: 'ABCDEFGHXXX',
    logoUrl: `data:image/png;base64,${logoCanvas.toBuffer('image/png').toString('base64')}`,
    primaryColor: '#7C3AED',
  },
  order: {
    id: 'o1', number: 'BE-2026-0187', version: 3, status: 'ORDERED', projectId: 'P-2026-17',
    orientation: 'landscape',
    orderDate: '2026-09-11T08:00:00.000Z', expectedDate: '2026-09-18T00:00:00.000Z',
    totalAmount: '6840.00', currency: 'EUR',
    deliveryAddress: 'Muster Metallbau GmbH, Baustelle Nord, Baustrasse 8, 10117 Berlin',
    notes: 'Bitte Liefertermin und vollständige Mengen schriftlich bestätigen.',
  },
  supplier: {
    id: 's1', code: 'L-1008', name: 'Stahlhandel Beispiel GmbH', contactPerson: 'Frau Erika Einkauf',
    email: 'auftrag@stahlhandel-beispiel.de', phone: '030 1234567',
    address: 'Stahlhandel Beispiel GmbH, Industriestrasse 12, 34131 Kassel', paymentTerms: '14 Tage netto',
  },
  lines: [
    { id: 'l1', inventoryItemId: 'i1', sku: 'ST-100-8', name: 'Stahlprofil S235JR, projektspezifischer Zuschnitt', unit: 'm', quantity: '40', unitPrice: '96.50', totalPrice: '3860.00' },
    { id: 'l2', inventoryItemId: 'i2', sku: 'BLECH-5', name: 'Stahlblech S235JR, 5 mm', unit: 'm²', quantity: '20', unitPrice: '124.00', totalPrice: '2480.00' },
    { id: 'l3', inventoryItemId: 'i3', sku: 'FRACHT', name: 'Anlieferung zur Baustelle Nord', unit: 'Psch.', quantity: '1', unitPrice: '500.00', totalPrice: '500.00' },
  ],
};

const main = async () => {
  const outputDirectory = resolve(process.cwd(), '../output/pdf');
  const outputPath = resolve(outputDirectory, 'Bestellung-Muster-Professionell.pdf');
  await mkdir(outputDirectory, { recursive: true });
  await writeFile(outputPath, await renderPurchaseOrderPdf(snapshot));
  process.stdout.write(outputPath);
};

void main();
