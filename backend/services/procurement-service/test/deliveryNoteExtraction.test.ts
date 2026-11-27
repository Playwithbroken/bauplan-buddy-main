import assert from 'node:assert/strict';
import test from 'node:test';
import { createCanvas } from '@napi-rs/canvas';
import { extractDocumentText } from '../src/domain/documentTextExtraction';
import { extractDeliveryNoteFromText } from '../src/domain/deliveryNoteExtraction';

const note = [
  'Lieferschein', 'Lieferschein-Nr.: LS-2026-42', 'Lieferdatum: 27.09.2026',
  'Lieferant: Muster Metallbau GmbH', 'Bestellnummer: BE-2026-42',
  'Pos. Bezeichnung Geliefert Einheit', '1 Stahlprofil 2,00 Stk.',
].join('\n');

test('extracts explicit delivered quantities without requiring prices', () => {
  const result = extractDeliveryNoteFromText(note, 'PDF_TEXT', 1)!;
  assert.equal(result.deliveryNoteNumber, 'LS-2026-42');
  assert.equal(result.deliveryDate, '2026-09-27');
  assert.equal(result.supplierName, 'Muster Metallbau GmbH');
  assert.deepEqual(result.orderReferences, ['BE-2026-42']);
  assert.deepEqual(result.positions, [{ lineNumber: 1, description: 'Stahlprofil', deliveredQuantity: 2, unit: 'Stk.' }]);
  assert.deepEqual(result.reviewReasons, []);
});

test('never treats invoice references or mixed invoice documents as delivery notes', () => {
  assert.equal(extractDeliveryNoteFromText('Rechnung\nLieferscheinnummer: LS-1', 'PDF_TEXT', 1), null);
  assert.equal(extractDeliveryNoteFromText(`${note}\nRechnungsnummer: RE-1`, 'PDF_TEXT', 1), null);
});

test('requires review for ordered/delivered/rest columns instead of guessing', () => {
  const result = extractDeliveryNoteFromText(note.replace('Geliefert Einheit', 'Bestellt Geliefert Rest Einheit')
    .replace('2,00 Stk.', '10 6 4 Stk.'), 'PDF_TEXT', 1)!;
  assert.equal(result.positions.length, 0);
  assert.ok(result.reviewReasons.includes('UNSUPPORTED_QUANTITY_COLUMNS'));
});

test('flags invalid dates, duplicate positions, ambiguous numbers, multiple orders and low OCR confidence', () => {
  for (const [text, reason] of [
    [note.replace('27.09.2026', '31.02.2026'), 'DELIVERY_DATE_MISSING_OR_INVALID'],
    [`${note}\n1 Stahlprofil 1,00 Stk.`, 'INVALID_OR_DUPLICATE_POSITION'],
    [note.replace('2,00 Stk.', '10 6 4 Stk.'), 'AMBIGUOUS_POSITION'],
    [`${note}\nBestellnummer: BE-2026-43`, 'MULTIPLE_ORDERS_REQUIRE_ALLOCATION'],
  ]) assert.ok(extractDeliveryNoteFromText(text, 'PDF_TEXT', 1)!.reviewReasons.includes(reason));
  assert.ok(extractDeliveryNoteFromText(note, 'OCR', 0.4)!.reviewReasons.includes('TEXT_CONFIDENCE_REVIEW'));
});

test('extracts a synthetic delivery-note image using real local OCR', { timeout: 30_000 }, async () => {
  const canvas = createCanvas(1700, 1000);
  const drawing = canvas.getContext('2d');
  drawing.fillStyle = '#ffffff'; drawing.fillRect(0, 0, canvas.width, canvas.height);
  drawing.fillStyle = '#000000'; drawing.font = '36px Arial';
  note.split('\n').forEach((line, index) => drawing.fillText(line, 90, 100 + index * 100));
  const recognized = await extractDocumentText(canvas.toBuffer('image/png'), 'image/png');
  const result = extractDeliveryNoteFromText(recognized.text, recognized.source, recognized.confidence)!;
  assert.ok(result);
  assert.equal(result.deliveryNoteNumber, 'LS-2026-42');
  assert.equal(result.deliveryDate, '2026-09-27');
  assert.equal(result.supplierName, 'Muster Metallbau GmbH');
  assert.deepEqual(result.orderReferences, ['BE-2026-42']);
  assert.equal(result.positions[0]?.deliveredQuantity, 2);
  assert.deepEqual(result.reviewReasons, []);
});
