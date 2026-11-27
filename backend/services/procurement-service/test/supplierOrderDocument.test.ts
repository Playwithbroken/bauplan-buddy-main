import assert from 'node:assert/strict';
import { test } from 'node:test';
import PDFDocument from 'pdfkit';
import { extractDocumentText } from '../src/domain/documentTextExtraction';
import { buildSupplierConfirmationProposal, extractSupplierOrderDocument, hashSupplierOrderDocument, type ConfirmationOrderCandidate } from '../src/domain/supplierOrderDocument';
import { hashPurchaseOrderDispatchSnapshot, type PurchaseOrderDispatchSnapshot } from '../src/domain/purchaseOrderDispatch';

const text = ['Auftragsbestätigung', 'AB-Nummer: AB-4711', 'Bestellnummer: BE-2026-0001', 'Datum: 04.10.2026',
  'Lieferant: Muster Metall GmbH', 'Liefertermin: 15.10.2026', 'Währung: EUR',
  'Pos. Bezeichnung Menge Einheit Einzelpreis Gesamtpreis', '1 Träger HEA 100 10,00 Stk. 20,00 200,00', 'Nettobetrag: 200,00 EUR'].join('\n');
const snapshot: PurchaseOrderDispatchSnapshot = {
  schemaVersion: 1,
  order: { id: 'o1', number: 'BE-2026-0001', version: 4, status: 'ORDERED', projectId: 'p1', orderDate: '2026-10-01T00:00:00Z', expectedDate: '2026-10-15T00:00:00Z', totalAmount: '200', currency: 'EUR', deliveryAddress: null, notes: null },
  supplier: { id: 's1', code: 'L1', name: 'Muster Metall GmbH', contactPerson: null, email: null, phone: null, address: null, paymentTerms: null },
  lines: [{ id: 'l1', inventoryItemId: 'i1', sku: 'HEA100', name: 'Träger HEA 100', unit: 'Stk.', quantity: '10', unitPrice: '20', totalPrice: '200' }],
};
const candidate = (): ConfirmationOrderCandidate => ({ id: 'o1', number: snapshot.order.number, supplierName: snapshot.supplier.name, organizationId: 'a', version: 4, status: 'ORDERED',
  dispatches: [{ id: 'd1', orderVersion: 4, status: 'SENT', snapshotHash: hashPurchaseOrderDispatchSnapshot(snapshot), snapshot, createdAt: '2026-10-01T09:00:00Z' }] });
const extract = (input = text) => { const document = extractSupplierOrderDocument(input, 'PDF_TEXT', 1); assert(document); return document; };

test('extracts explicit AB facts including dimension numbers without inventing received quantities', () => {
  const document = extract(); assert.deepEqual(document.reviewReasons, []); assert.equal(document.kind, 'SUPPLIER_ORDER_CONFIRMATION');
  assert.equal(document.positions[0].description, 'Träger HEA 100'); assert.equal(document.positions[0].quantity, 10);
  assert.equal(document.expectedDate, '2026-10-15'); assert(!('receivedQuantity' in document.positions[0]));
  const result = buildSupplierConfirmationProposal(document, 'a', [candidate()]);
  assert.equal(result.decision, 'READY_FOR_CONFIRMATION'); assert.equal(result.status, 'CONFIRMED'); assert.equal(result.lines[0].orderLineId, 'l1');
});
test('recognizes a purchase order without turning it into an accepted or sent order', () => {
  const document = extract(text.replace('Auftragsbestätigung\nAB-Nummer: AB-4711\n', 'Bestellung\n').replace('Liefertermin: 15.10.2026\n', ''));
  assert.equal(document.kind, 'PURCHASE_ORDER'); assert.equal(document.documentNumber, 'BE-2026-0001'); assert.equal(document.expectedDate, undefined);
  assert.deepEqual(document.reviewReasons, []);
});
test('records quantity, price and date deviations separately from blocking recognition errors', () => {
  const document = extract(text.replace('10,00 Stk. 20,00 200,00', '8,00 Stk. 25,00 200,00').replace('15.10.2026', '20.10.2026'));
  const result = buildSupplierConfirmationProposal(document, 'a', [candidate()]);
  assert.equal(result.decision, 'READY_FOR_CONFIRMATION'); assert.equal(result.status, 'DEVIATION');
  assert.deepEqual(result.deviations, ['QUANTITY_CHANGED', 'PRICE_CHANGED', 'DELIVERY_DATE_CHANGED']);
  assert.equal(snapshot.lines[0].quantity, '10'); assert.equal(snapshot.order.expectedDate, '2026-10-15T00:00:00Z');
});
test('preserves different position delivery dates instead of inferring a whole-order date', () => {
  const document = extract(text.replace('Liefertermin: 15.10.2026\n', '').replace('Gesamtpreis\n', 'Gesamtpreis Liefertermin\n').replace('200,00\n', '200,00 15.10.2026\n'));
  assert.deepEqual(document.reviewReasons, []); assert.equal(document.expectedDate, undefined); assert.equal(document.positions[0].expectedDate, '2026-10-15');
});
test('refuses to read an invoice as a supplier order document', () => assert.equal(extractSupplierOrderDocument(text.replace('Auftragsbestätigung', 'Rechnung'), 'PDF_TEXT', 1), null));
for (const [name, changed, reason] of [
  ['unknown header columns', text.replace('Menge Einheit', 'Bestellt Geliefert Einheit'), 'UNSUPPORTED_POSITION_COLUMNS'],
  ['unreadable numeric row', text.replace('200,00\nNettobetrag', 'unlesbar\nNettobetrag'), 'UNREADABLE_POSITION'],
  ['invalid arithmetic', text.replace('20,00 200,00', '20,00 201,00'), 'INVALID_POSITION'],
  ['different totals', text.replace('Nettobetrag: 200,00', 'Nettobetrag: 220,00'), 'TOTAL_MISMATCH'],
  ['calendar week', text.replace('Liefertermin: 15.10.2026', 'Liefertermin: KW 42/2026'), 'DELIVERY_DATE_UNRESOLVED'],
  ['impossible date', text.replace('Datum: 04.10.2026', 'Datum: 31.02.2026'), 'DOCUMENT_DATE_MISSING'],
  ['mixed invoice', text + '\nRechnung: RE-1', 'MIXED_DOCUMENT'],
  ['duplicate header', text + '\nLieferant: Fremd GmbH', 'HEADER_NOT_UNIQUE'],
  ['multiple currencies', text + '\nUSD', 'CURRENCY_UNCLEAR'],
  ['ambiguous number', text.replace('10,00 Stk.', '1.234 Stk.'), 'INVALID_POSITION'],
] as const) test(`blocks ${name}`, () => {
  const document = extract(changed); assert(document.reviewReasons.includes(reason));
  assert.equal(buildSupplierConfirmationProposal(document, 'a', [candidate()]).decision, 'REVIEW_REQUIRED');
});
test('does not treat OCR score as permission to import incomplete documents', () => {
  assert(extractSupplierOrderDocument(text, 'OCR', 0.84)?.reviewReasons.includes('TEXT_CONFIDENCE_REVIEW'));
  assert(extractSupplierOrderDocument(text, 'OCR', NaN)?.reviewReasons.includes('TEXT_CONFIDENCE_REVIEW'));
});
test('blocks foreign firms, wrong suppliers, units, duplicate targets and missing order positions', () => {
  assert.equal(buildSupplierConfirmationProposal(extract(), 'b', [candidate()]).decision, 'REVIEW_REQUIRED');
  assert(buildSupplierConfirmationProposal(extract(text.replace('Muster Metall GmbH', 'Fremd GmbH')), 'a', [candidate()]).reasons.includes('SUPPLIER_MISMATCH'));
  assert(buildSupplierConfirmationProposal(extract(text.replace('Stk.', 'kg')), 'a', [candidate()]).reasons.includes('POSITION_NOT_UNIQUE'));
  const extra = extract(text.replace('Nettobetrag: 200,00', '2 Träger HEA 100 10,00 Stk. 20,00 200,00\nNettobetrag: 400,00'));
  assert(buildSupplierConfirmationProposal(extra, 'a', [candidate()]).reasons.includes('POSITION_NOT_UNIQUE'));
});
test('blocks old commercial revisions and tampered or unsent dispatch evidence', () => {
  const changed = candidate(); changed.version = 5;
  assert(buildSupplierConfirmationProposal(extract(), 'a', [changed]).reasons.includes('DISPATCH_REVISION_NOT_CURRENT'));
  changed.dispatches[0].commerciallyCurrent = true; // A receipt version can change without changing commercial terms.
  assert.equal(buildSupplierConfirmationProposal(extract(), 'a', [changed]).decision, 'READY_FOR_CONFIRMATION');
  changed.dispatches[0].snapshotHash = 'forged'; assert(buildSupplierConfirmationProposal(extract(), 'a', [changed]).reasons.includes('DISPATCH_EVIDENCE_INVALID'));
  changed.dispatches[0].status = 'QUEUED'; assert(buildSupplierConfirmationProposal(extract(), 'a', [changed]).reasons.includes('DISPATCH_MISSING'));
});
test('binds review hashes to recognized values', () => {
  assert.equal(hashSupplierOrderDocument(extract()), hashSupplierOrderDocument(extract()));
  assert.notEqual(hashSupplierOrderDocument(extract()), hashSupplierOrderDocument(extract(text.replace('15.10.2026', '16.10.2026'))));
});
test('reads a real PDF through the shared local text extraction', async () => {
  const pdf = await new Promise<Buffer>(resolve => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 }); const chunks: Buffer[] = [];
    doc.on('data', chunk => chunks.push(chunk)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.fontSize(10).text(text); doc.end();
  });
  const result = await extractDocumentText(pdf, 'application/pdf');
  const document = extractSupplierOrderDocument(result.text, result.source, result.confidence);
  assert(document); assert.deepEqual(document.reviewReasons, []); assert.equal(document.documentNumber, 'AB-4711');
});
