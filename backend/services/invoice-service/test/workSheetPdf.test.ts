import assert from 'node:assert/strict';
import test from 'node:test';
import { renderWorkSheetPdf, workSheetPdfFilename } from '../src/domain/workSheetPdf';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

test('renders a revisioned price-free work sheet with signature in both orientations', async () => {
  const snapshot = {
    issuer: { name: 'Muster Metallbau GmbH', street: 'Werkstraße 1', postalCode: '10115', city: 'Berlin', countryCode: 'DE' },
    customer: { number: 'K-100', name: 'Beispiel Bau GmbH', address: { street: 'Baustraße 8', postalCode: '10117', city: 'Berlin', countryCode: 'DE' } },
    workSheet: { number: 'AZ-2026-00001', version: 2, status: 'CONFIRMED', workDate: new Date('2026-09-11'), technicianName: 'Max Monteur',
      serviceLocation: 'Baustelle Nord', customerContact: 'Bauleitung', workDescription: 'Tür geprüft und Schließmechanismus instand gesetzt.',
      confirmedAt: new Date('2026-09-11T14:30:00Z'), customerConfirmedName: 'Erika Bauleitung', confirmationNote: 'Ohne Vorbehalt', customerSignature: png },
    project: { number: 'P-2026-17', name: 'Umbau Werkhalle' },
    lines: [
      { position: 1, type: 'LABOR', description: 'Monteurstunde', quantity: 2.5, unit: 'Std.' },
      { position: 2, type: 'MATERIAL', description: 'Ersatzteil Schließmechanismus', quantity: 1, unit: 'Stk.' },
    ],
  };
  const pdf = await renderWorkSheetPdf({ ...snapshot, orientation: 'portrait' });
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
  assert.ok(pdf.length > 2_000);
  assert.match(pdf.toString('latin1'), /MediaBox \[0 0 595\.28 841\.89\]/);
  const landscape = await renderWorkSheetPdf({ ...snapshot, orientation: 'landscape' });
  assert.match(landscape.toString('latin1'), /MediaBox \[0 0 841\.89 595\.28\]/);
  assert.equal(workSheetPdfFilename('AZ/2026/1', 2), 'Arbeitszettel-AZ-2026-1-R2.pdf');
});

test('long service notes and positions paginate safely without mutating the signed snapshot', async () => {
  const snapshot = { issuer: { name: 'Synthetic firm', primaryColor: '#0F766E', logoUrl: 'https://example.test/never-fetch.png', documentFooter: 'Frozen footer' },
    customer: { name: 'Synthetic customer', address: { legacyAddress: 'Street 1, 12345 City' } },
    workSheet: { number: 'AZ-LONG', version: 1, status: 'DRAFT', workDate: new Date('2026-10-08'), technicianName: 'Long name '.repeat(12), serviceLocation: null, customerContact: null,
      workDescription: 'Description '.repeat(80), confirmedAt: null, customerConfirmedName: null, confirmationNote: 'Reservation '.repeat(40), customerSignature: Buffer.from('broken image') },
    project: { number: 'P-1', name: 'Long project '.repeat(20) },
    lines: [{ position: 1, type: 'REPAIR', title: 'Repair', description: 'Long position '.repeat(280), quantity: 2.5, unit: 'Std.' }] };
  const before = JSON.stringify(snapshot);
  for (const orientation of ['portrait', 'landscape'] as const) for (const paper of ['digital', 'letterhead'] as const) {
    const pdf = await renderWorkSheetPdf({ ...snapshot, orientation, paper });
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    assert((pdf.toString('latin1').match(/\/Type \/Page\b/g) || []).length >= 2);
    assert.equal(JSON.stringify(snapshot), before);
  }
});
