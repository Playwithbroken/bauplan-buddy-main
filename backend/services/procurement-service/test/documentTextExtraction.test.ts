import assert from 'node:assert/strict';
import { test } from 'node:test';
import PDFDocument from 'pdfkit';
import { createCanvas } from '@napi-rs/canvas';
import { extractDocumentText, extractInvoiceFromText } from '../src/domain/documentTextExtraction';

test('reads labelled Bauvorhaben references from text and OCR without guessing from position descriptions', () => {
  const text = [
    'Rechnung Nr. RE-240', 'BV: BV-101', 'Bauvorhaben: Sporthalle Nord', 'Ihr Bauvorhaben: Sporthalle Nord',
    'BV-Nr. BV–2026–010 · Werkhalle', 'Projekt-Nr.: PR-2026-03', 'Bauprojekt – Werkstatt West',
    'Projektvorbereitung im Bestand', 'Projektbesprechung 2026-03-07', '3 Stahlträger für BV-900',
  ].join('\n');
  for (const source of ['PDF_TEXT', 'OCR'] as const) {
    assert.deepEqual(extractInvoiceFromText(text, source, 0.9)?.projectReferences,
      ['BV-101', 'Sporthalle Nord', 'BV–2026–010 · Werkhalle', 'PR-2026-03', 'Werkstatt West']);
  }
});

const invoiceText = [
  'Beispiel Metallbau GmbH',
  'Rechnung',
  'Rechnungsnummer: RE-2026-4711',
  'Rechnungsdatum: 15.09.2026',
  'Fällig: 29.09.2026',
  'Bestellnummer: BE-2026-0042',
  'BV-Nr. BV-2026-010',
  'Pos Bezeichnung Menge Einheit Einzelpreis Gesamt',
  '1 Stahlträger S235 2,00 Stk. 100,00 200,00 EUR',
  'Nettobetrag: 200,00 EUR',
  'MwSt. 19 % 38,00 EUR',
  'Gesamtbetrag: 238,00 EUR',
].join('\n');

const createPdf = (text: string) => new Promise<Buffer>((resolve) => {
  const document = new PDFDocument({ size: 'A4', margin: 40 });
  const chunks: Buffer[] = [];
  document.on('data', (chunk: Buffer) => chunks.push(chunk));
  document.on('end', () => resolve(Buffer.concat(chunks)));
  document.fontSize(11).text(text);
  document.end();
});

const createScannedPdf = () => new Promise<Buffer>((resolve) => {
  const canvas = createCanvas(1600, 700);
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#000000'; context.font = 'bold 54px Arial'; context.fillText('RECHNUNG', 70, 100);
  context.font = '42px Arial'; context.fillText('Rechnungsnummer: RE-2026-4711', 70, 200);
  context.fillText('Rechnungsdatum: 15.09.2026', 70, 280);
  context.fillText('Gesamtbetrag: 238,00 EUR', 70, 360);
  const document = new PDFDocument({ size: 'A4', margin: 0 });
  const chunks: Buffer[] = [];
  document.on('data', (chunk: Buffer) => chunks.push(chunk));
  document.on('end', () => resolve(Buffer.concat(chunks)));
  document.image(canvas.toBuffer('image/png'), 20, 20, { fit: [555, 250] });
  document.end();
});

test('extracts only conservative invoice facts and arithmetically valid positions', () => {
  const extraction = extractInvoiceFromText(invoiceText, 'OCR', 0.9);
  assert.ok(extraction);
  assert.equal(extraction.format, 'OCR');
  assert.equal(extraction.invoiceNumber, 'RE-2026-4711');
  assert.equal(extraction.invoiceDate, '2026-09-15');
  assert.equal(extraction.dueDate, '2026-09-29');
  assert.equal(extraction.supplierName, 'Beispiel Metallbau GmbH');
  assert.deepEqual(extraction.orderReferences, ['BE-2026-0042']);
  assert.deepEqual(extraction.positions, [{ lineNumber: 1, description: 'Stahlträger S235', quantity: 2, unit: 'Stk.', unitPrice: 100, netAmount: 200 }]);
  assert.equal(extraction.netAmount, 200);
  assert.equal(extraction.taxRate, 19);
  assert.equal(extraction.taxAmount, 38);
  assert.equal(extraction.grossAmount, 238);
});

test('refuses non-invoice text and drops positions with inconsistent line totals', () => {
  assert.equal(extractInvoiceFromText('Lieferschein LS-1 ohne Preisangaben', 'OCR', 0.9), null);
  const extraction = extractInvoiceFromText(invoiceText.replace('200,00 EUR\nNettobetrag', '250,00 EUR\nNettobetrag'), 'OCR', 0.9);
  assert.ok(extraction);
  assert.equal(extraction.positions.length, 0);
  assert.ok(extraction.missingFields.includes('positions'));
});

test('reads embedded PDF text locally without OCR or an external service', async () => {
  const content = await createPdf(invoiceText);
  const result = await extractDocumentText(content, 'application/pdf');
  assert.equal(result.source, 'PDF_TEXT');
  assert.equal(result.pageCount, 1);
  assert.match(result.text, /RE-2026-4711/);
  assert.deepEqual(extractInvoiceFromText(result.text, result.source, result.confidence)?.projectReferences, ['BV-2026-010']);
});

test('uses the injected image recognizer and preserves its bounded confidence', async () => {
  const result = await extractDocumentText(Buffer.from('image'), 'image/png', async () => ({ text: invoiceText, confidence: 1.2 }));
  assert.equal(result.source, 'OCR');
  assert.equal(result.confidence, 1);
  assert.match(result.text, /Gesamtbetrag/);
});

test('recognizes scanned pages in a mixed PDF without duplicating embedded invoice positions', async () => {
  const content = await new Promise<Buffer>((resolve) => {
    const document = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];
    document.on('data', (chunk: Buffer) => chunks.push(chunk));
    document.on('end', () => resolve(Buffer.concat(chunks)));
    document.fontSize(11).text(invoiceText);
    document.addPage().text('Scan');
    document.end();
  });
  let calls = 0;
  const result = await extractDocumentText(content, 'application/pdf', async () => {
    calls += 1;
    return { text: '2 Montagewinkel 1,00 Stk. 50,00 50,00 EUR', confidence: 0.8 };
  });
  assert.equal(calls, 1);
  assert.equal(result.source, 'OCR');
  assert.equal(result.pageCount, 2);
  assert.equal(result.confidence, 0.9);
  assert.equal(result.text.match(/Stahlträger/g)?.length, 1);
  assert.match(result.text, /Montagewinkel/);
  assert.ok(result.text.indexOf('Stahlträger') < result.text.indexOf('Montagewinkel'));
  assert.doesNotMatch(result.text, /Scan/);
  assert.equal(extractInvoiceFromText(result.text, result.source, result.confidence)?.positions.length, 2);
  await assert.rejects(
    extractDocumentText(content, 'application/pdf', async () => ({ text: '', confidence: 0 })),
    /document_text_empty/,
    'An unreadable page must not silently disappear behind a valid text page',
  );
});

test('reads a scanned PDF locally with the bundled German OCR model', { timeout: 30_000 }, async () => {
  const result = await extractDocumentText(await createScannedPdf(), 'application/pdf');
  assert.equal(result.source, 'OCR');
  assert.match(result.text, /RECHNUNG/i);
  assert.match(result.text, /RE-2026-4711/i);
});

for (const variant of [{ name: 'slightly skewed', angle: 1.5, ink: '#111111' }, { name: 'low contrast', angle: 0, ink: '#aaaaaa' }]) {
  test(`reads invoice facts from a ${variant.name} synthetic scan with real OCR`, { timeout: 30_000 }, async () => {
    const canvas = createCanvas(1800, 1500);
    const drawing = canvas.getContext('2d');
    drawing.fillStyle = '#ffffff'; drawing.fillRect(0, 0, canvas.width, canvas.height);
    drawing.translate(100, 100); drawing.rotate(variant.angle * Math.PI / 180);
    drawing.fillStyle = variant.ink; drawing.font = '36px Arial';
    invoiceText.split('\n').forEach((line, index) => drawing.fillText(line, 0, 55 + index * 90));
    const result = await extractDocumentText(canvas.toBuffer('image/png'), 'image/png');
    assert.equal(result.source, 'OCR');
    const invoice = extractInvoiceFromText(result.text, result.source, result.confidence);
    assert.ok(invoice);
    assert.equal(invoice.invoiceNumber, 'RE-2026-4711');
    assert.equal(invoice.invoiceDate, '2026-09-15');
    assert.equal(invoice.dueDate, '2026-09-29');
    assert.equal(invoice.supplierName, 'Beispiel Metallbau GmbH');
    assert.deepEqual(invoice.orderReferences, ['BE-2026-0042']);
    assert.deepEqual(invoice.projectReferences, ['BV-2026-010']);
    assert.equal(invoice.netAmount, 200);
    assert.equal(invoice.taxAmount, 38);
    assert.equal(invoice.grossAmount, 238);
    assert.equal(invoice.positions.length, 1);
    assert.equal(invoice.positions[0].quantity, 2);
    assert.equal(invoice.positions[0].unitPrice, 100);
    assert.equal(invoice.positions[0].netAmount, 200);
  });
}
