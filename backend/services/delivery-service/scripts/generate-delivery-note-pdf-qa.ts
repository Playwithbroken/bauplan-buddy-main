import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { renderDeliveryNotePdf } from '../src/domain/deliveryNotePdf';

const outputDirectory = resolve(process.cwd(), '../output/pdf');
const includePrices = process.env.INCLUDE_PRICES !== 'false';
const longMode = process.env.QA_LONG === 'true';
const outputPath = resolve(outputDirectory, longMode
  ? 'Lieferschein-Muster-Hochformat-Mehrseitig.pdf'
  : includePrices
  ? 'Lieferschein-Muster-Tabelle-mit-Preisen.pdf'
  : 'Lieferschein-Muster-Hochformat-ohne-Preise.pdf');
const logoCanvas = createCanvas(260, 120);
const logoContext = logoCanvas.getContext('2d');
logoContext.fillStyle = '#0f766e';
logoContext.fillRect(8, 24, 104, 72);
logoContext.fillStyle = '#ffffff';
logoContext.font = 'bold 42px sans-serif';
logoContext.fillText('MM', 20, 76);
const logoDataUrl = `data:image/png;base64,${logoCanvas.toBuffer('image/png').toString('base64')}`;
const signatureCanvas = createCanvas(500, 180);
const signatureContext = signatureCanvas.getContext('2d');
signatureContext.strokeStyle = '#111827';
signatureContext.lineWidth = 6;
signatureContext.lineCap = 'round';
signatureContext.beginPath();
signatureContext.moveTo(25, 120);
signatureContext.bezierCurveTo(85, 18, 115, 160, 158, 72);
signatureContext.bezierCurveTo(195, 5, 192, 158, 248, 90);
signatureContext.bezierCurveTo(300, 28, 330, 142, 382, 78);
signatureContext.bezierCurveTo(415, 42, 447, 104, 478, 62);
signatureContext.stroke();
const signature = signatureCanvas.toBuffer('image/png');

const main = async () => {
  const pdf = await renderDeliveryNotePdf({
    orientation: process.env.QA_ORIENTATION === 'landscape' ? 'landscape' : 'portrait',
    organizationName: 'Muster Metallbau GmbH',
    organization: {
      legalName: 'Muster Metallbau GmbH', street: 'Musterstrasse 51', postalCode: '12345', city: 'Stadt',
      phone: '0211 12345 67', email: 'info@muster-metallbau.de', website: 'www.muster-metallbau.de',
      taxNumber: '123/456/78901', vatId: 'DE123456789', iban: 'DE57 1234 5678 9999 9999 99', bic: 'ABCDEFGHXXX',
      logoUrl: logoDataUrl,
      primaryColor: '#7C3AED',
    },
    customer: { number: '1003', legalName: 'Beispiel Bau GmbH', displayName: 'Beispiel Bau GmbH' },
    includePrices,
    note: {
      number: 'LS-2026-0042',
      version: 3,
      status: 'ACCEPTED',
      issuedAt: new Date('2026-09-11T08:00:00Z'),
      deliveryDate: new Date('2026-09-12T08:00:00Z'),
      recipientName: 'Erika Bauleitung',
      deliveryAddress: 'Beispiel Bau GmbH, Baustelle Nord, Baustrasse 8, 10117 Berlin',
      orderReference: 'Bestellung PO-2026-0187',
      notes: 'Teillieferung gemäß freigegebener Ausführungsplanung. Die Restmenge wird automatisch ausgewiesen.',
      issuedBy: 'Projektleitung · Max Mustermann',
      deliveredAt: new Date('2026-09-12T09:15:00Z'),
      deliveredBy: 'Monteur · Lukas Beispiel',
      acceptedAt: new Date('2026-09-12T09:22:00Z'),
      acceptedBy: 'Monteur · Lukas Beispiel',
      acceptanceRecipient: 'Erika Bauleitung',
      acceptanceOutcome: 'ACCEPTED_WITHOUT_RESERVATION',
      acceptanceNote: 'Vollständig und ohne sichtbare Schäden übernommen.',
      acceptanceSignature: signature,
      acceptanceSignatureSha256: createHash('sha256').update(signature).digest('hex'),
      reservationResolvedAt: null,
      reservationResolvedBy: null,
      reservationResolutionNote: null,
    },
    project: { number: 'P-2026-17', name: 'Umbau Werkhalle Nord' },
    items: longMode ? Array.from({ length: 36 }, (_, index) => {
      const ordered = index % 4 === 0 ? 12 : 5;
      const delivered = index % 3 === 0 ? Math.max(1, ordered - 2) : ordered;
      return {
        articleNumber: `B-${String(3025000 + index).padStart(7, '0')}`,
        description: index % 5 === 0
          ? `Montagebaugruppe ${index + 1} mit Befestigungsmaterial und projektspezifischer Oberflächenbehandlung`
          : `Metallbauposition ${index + 1}`,
        quantity: ordered,
        deliveredQuantity: delivered,
        acceptedQuantity: delivered,
        acceptanceNote: null,
        unit: index % 6 === 0 ? 'Satz' : 'Stk.',
        unitPriceSnapshot: 45.5 + index,
        currencySnapshot: 'EUR',
      };
    }) : [
      { articleNumber: 'B-3025-078', description: 'Stahltür T30-RS inklusive Zarge', quantity: 5, deliveredQuantity: 2, acceptedQuantity: 2, acceptanceNote: null, unit: 'Stk.', unitPriceSnapshot: 1475, currencySnapshot: 'EUR' },
      { articleNumber: 'B-3025-050', description: 'Montagesatz und Befestigungsmaterial', quantity: 2, deliveredQuantity: 2, acceptedQuantity: 2, acceptanceNote: null, unit: 'Satz', unitPriceSnapshot: 86.5, currencySnapshot: 'EUR' },
      { articleNumber: 'B-0050-050', description: 'Dichtungsprofil EPDM, schwarz', quantity: 25, deliveredQuantity: 18, acceptedQuantity: 18, acceptanceNote: null, unit: 'm', unitPriceSnapshot: 12.4, currencySnapshot: 'EUR' },
    ],
  });

  await mkdir(outputDirectory, { recursive: true });
  await writeFile(outputPath, pdf);
  process.stdout.write(outputPath);
};

void main();
