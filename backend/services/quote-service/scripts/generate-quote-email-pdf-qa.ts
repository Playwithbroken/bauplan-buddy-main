import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { renderQuotePdf } from '../src/domain/quoteEmail';
import type { QuoteDispatchSnapshot } from '../src/domain/quoteDispatch';

const snapshot: QuoteDispatchSnapshot = {
  schemaVersion: 1, capturedAt: new Date().toISOString(),
  quote: { id: 'quote-qa', number: 'ANG-2026-0048', status: 'DRAFT', updatedAt: '2026-09-13T12:00:00.000Z', currency: 'EUR', issueDate: '2026-09-13T00:00:00.000Z', validUntil: '2026-10-13T00:00:00.000Z', projectName: 'Umbau Werkhalle Nord', netAmount: '3717.50', taxTreatment: 'STANDARD', taxRate: 19, taxAmount: '706.33', grossAmount: '4423.83', orientation: 'landscape' },
  issuer: { name: 'Muster Metallbau GmbH', legalName: 'Muster Metallbau GmbH', street: 'Werkstraße 7', postalCode: '34117', city: 'Kassel', countryCode: 'DE', taxNumber: '026/123/45678', vatId: 'DE123456789', iban: 'DE12345678901234567890', bic: 'MUSTDEFFXXX', email: 'angebote@muster-metallbau.de', phone: '+49 561 123456', website: null, logoUrl: null, primaryColor: '#7C3AED' },
  customer: { id: 'c1', number: 'K-1008', name: 'Habermann & Söhne GmbH', address: 'Schnurlos Straße 81\n34131 Kassel', contact: 'Max Habermann', email: 'einkauf@habermann.de', phone: null },
  lines: [{ position: 1, description: 'Werkstattfertigung Stahlgeländer, feuerverzinkt', quantity: '12.5', unit: 'm', unitPrice: '185.00', total: '2312.50' }, { position: 2, description: 'Montage Stahlgeländer auf der Baustelle', quantity: '16', unit: 'Std.', unitPrice: '72.50', total: '1160.00' }, { position: 3, description: 'Anfahrt und Baustelleneinrichtung', quantity: '1', unit: 'Psch.', unitPrice: '245.00', total: '245.00' }],
};
const main = async () => {
  const output = resolve(process.cwd(), 'output/pdf/Angebot-Versand-Muster.pdf');
  await mkdir(resolve(process.cwd(), 'output/pdf'), { recursive: true });
  await writeFile(output, await renderQuotePdf(snapshot));
};

void main();
