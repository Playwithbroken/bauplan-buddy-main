import assert from 'node:assert/strict';
import test from 'node:test';
import { deliveryNotePdfFilename, formatPostalAddressBlock, parseOrganizationLogoDataUrl, renderDeliveryNotePdf } from '../src/domain/deliveryNotePdf';

const signature = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

test('accepts bounded embedded organization logos without fetching external URLs', () => {
  assert.deepEqual(parseOrganizationLogoDataUrl(`data:image/png;base64,${signature.toString('base64')}`), signature);
  assert.equal(parseOrganizationLogoDataUrl(`data:image/jpeg;base64,${signature.toString('base64')}`), null);
  assert.equal(parseOrganizationLogoDataUrl('https://example.invalid/logo.png'), null);
  assert.equal(parseOrganizationLogoDataUrl('data:image/png;base64,dGV4dA=='), null);
  assert.equal(parseOrganizationLogoDataUrl(`data:image/png;base64,${'A'.repeat(1_400_004)}`), null);
});

test('formats recipient addresses as postal lines without duplicating the company name', () => {
  assert.equal(
    formatPostalAddressBlock('Beispiel Bau GmbH, Baustelle Nord, Baustrasse 8, 10117 Berlin', 'Beispiel Bau GmbH'),
    'Baustelle Nord\nBaustrasse 8\n10117 Berlin',
  );
});

test('renders revisioned delivery notes in either user-selected orientation, also with prices', async () => {
  const snapshot = {
    organizationName: 'Bauplan Test GmbH',
    note: {
      number: 'LS-2026-00001', version: 2, status: 'DELIVERED', issuedAt: new Date('2026-09-08'),
      deliveryDate: new Date('2026-09-09'), recipientName: 'Bauleitung', deliveryAddress: 'Baustelle 1',
      orderReference: 'Auftrag 7', notes: 'Prüfen', issuedBy: 'user-1', deliveredAt: new Date('2026-09-09'),
      deliveredBy: 'user-2', acceptedAt: new Date('2026-09-09T14:00:00Z'), acceptedBy: 'user-3', acceptanceRecipient: 'Erika Bauleitung', acceptanceOutcome: 'ACCEPTED_WITHOUT_RESERVATION', acceptanceNote: null, acceptanceSignature: signature, acceptanceSignatureSha256: 'a'.repeat(64),
      reservationResolvedAt: null, reservationResolvedBy: null, reservationResolutionNote: null,
    },
    project: { number: 'P-7', name: 'Neubau' },
    items: [{ description: 'Fenster', quantity: '3', deliveredQuantity: '3', acceptedQuantity: null, acceptanceNote: null, unit: 'St' }],
  };
  const pdf = await renderDeliveryNotePdf(snapshot);
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
  assert.ok(pdf.length > 1_000);
  assert.match(pdf.toString('latin1'), /MediaBox \[0 0 595\.28 841\.89\]/);
  const portraitPricedPdf = await renderDeliveryNotePdf({ ...snapshot, includePrices: true, orientation: 'portrait' });
  assert.match(portraitPricedPdf.toString('latin1'), /MediaBox \[0 0 595\.28 841\.89\]/);
  const pricedPdf = await renderDeliveryNotePdf({ ...snapshot, includePrices: true, orientation: 'landscape' });
  assert.match(pricedPdf.toString('latin1'), /MediaBox \[0 0 841\.89 595\.28\]/);
  const landscapeWithoutPrices = await renderDeliveryNotePdf({ ...snapshot, orientation: 'landscape' });
  assert.match(landscapeWithoutPrices.toString('latin1'), /MediaBox \[0 0 841\.89 595\.28\]/);
  const multiPagePdf = await renderDeliveryNotePdf({
    ...snapshot,
    items: Array.from({ length: 36 }, (_, index) => ({
      ...snapshot.items[0],
      articleNumber: `ART-${index + 1}`,
      description: `Mehrseitige Prüfposition ${index + 1} mit ausführlicher Beschreibung`,
    })),
  });
  assert.ok((multiPagePdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length >= 2);
  assert.equal(deliveryNotePdfFilename('LS/7', 2), 'Lieferschein-LS-7-R2.pdf');
});
