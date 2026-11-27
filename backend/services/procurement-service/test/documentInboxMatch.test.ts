import assert from 'node:assert/strict';
import test from 'node:test';
import { buildDocumentInboxMatchProposal } from '../src/domain/documentInboxMatch';

test('low or invalid OCR confidence requires review even when amounts and order match', () => {
  const order = { id: 'o1', number: 'BE-1', version: 1, supplierName: 'Metall GmbH', currency: 'EUR', totalAmount: 100,
    deliveryNoteNumbers: ['LS-1'], lines: [{ id: 'l1', description: 'Profil', unit: 'C62', quantity: 2, receivedQuantity: 2, alreadyInvoicedQuantity: 0, unitPrice: 50 }] };
  for (const confidence of [0, 0.84, 0.8499, Number.NaN, Infinity, -1, 1.01, undefined]) {
    const proposal = buildDocumentInboxMatchProposal({ format: 'OCR', supplierName: 'Metall GmbH', currency: 'EUR',
      netAmount: 100, taxAmount: 19, grossAmount: 119, taxRate: 19, orderReferences: ['BE-1'],
      positions: [{ lineNumber: 1, description: 'Profil', quantity: 2, unit: 'Stk.', unitPrice: 50, netAmount: 100 }],
      missingFields: [], confidence: confidence as number }, [order]);
    assert.equal(proposal.lineComparisons[0].status, 'MATCHED');
    assert.equal(proposal.documentChecks.find(check => check.code === 'OCR_CONFIDENCE_REVIEW')?.severity, 'REVIEW_REQUIRED');
  }
  for (const confidence of [0.85, 0.99, 1]) {
    const proposal = buildDocumentInboxMatchProposal({ format: 'OCR', orderReferences: [], positions: [], missingFields: [], confidence }, []);
    assert.equal(proposal.documentChecks.some(check => check.code === 'OCR_CONFIDENCE_REVIEW'), false);
  }
});

test('never marks missing quantities, invalid prices or incompatible units as matched', () => {
  const order = { id: 'o1', number: 'BE-1', version: 1, supplierName: 'Metall GmbH', currency: 'EUR', totalAmount: 100,
    deliveryNoteNumbers: [], lines: [{ id: 'l1', description: 'Profil', unit: 'C62', quantity: 1, receivedQuantity: 1, alreadyInvoicedQuantity: 0, unitPrice: 100 }] };
  const valid = { lineNumber: 1, description: 'Profil', quantity: 1, unit: 'C62', unitPrice: 100 };
  for (const change of [{ quantity: undefined }, { quantity: 0 }, { quantity: -1 }, { quantity: Number.NaN },
    { unitPrice: undefined }, { unitPrice: -1 }, { unitPrice: Number.POSITIVE_INFINITY }, { unit: undefined }, { unit: 'MTR' }]) {
    const proposal = buildDocumentInboxMatchProposal({ format: 'UBL', supplierName: 'Metall GmbH', currency: 'EUR',
      orderReferences: ['BE-1'], positions: [{ ...valid, ...change }], missingFields: [], confidence: 1 }, [order]);
    assert.equal(proposal.lineComparisons[0].status, 'REVIEW_REQUIRED', JSON.stringify(change));
  }
  for (const unit of ['C62', 'Stk.', 'Stück', 'pcs']) {
    const proposal = buildDocumentInboxMatchProposal({ format: 'UBL', supplierName: 'Metall GmbH', currency: 'EUR',
      orderReferences: ['BE-1'], positions: [{ ...valid, unit }], missingFields: [], confidence: 1 }, [order]);
    assert.equal(proposal.lineComparisons[0].status, 'MATCHED', unit);
  }
});

test('does not silently convert different dimensions or unit scales', () => {
  for (const [orderUnit, invoiceUnit] of [['m', 'm²'], ['kg', 't'], ['m', 'cm'], ['set', 'pcs']]) {
    const proposal = buildDocumentInboxMatchProposal({ format: 'PDF_TEXT', supplierName: 'Metall GmbH', currency: 'EUR',
      orderReferences: ['BE-1'], positions: [{ lineNumber: 1, description: 'Material', quantity: 1, unit: invoiceUnit, unitPrice: 100 }], missingFields: [], confidence: 1 },
    [{ id: 'o1', number: 'BE-1', version: 1, supplierName: 'Metall GmbH', currency: 'EUR', totalAmount: 100, deliveryNoteNumbers: [],
      lines: [{ id: 'l1', description: 'Material', unit: orderUnit, quantity: 1, receivedQuantity: 1, alreadyInvoicedQuantity: 0, unitPrice: 100 }] }]);
    assert.equal(proposal.lineComparisons[0].status, 'REVIEW_REQUIRED');
  }
});

test('matching reference and amount never substitute for a confirmed supplier identity', () => {
  const order = { id: 'o1', number: 'BE-1', version: 1, supplierName: 'Metall GmbH', currency: 'EUR', totalAmount: 100,
    deliveryNoteNumbers: [], lines: [{ id: 'l1', description: 'Profil', unit: 'C62', quantity: 1, receivedQuantity: 1, alreadyInvoicedQuantity: 0, unitPrice: 100 }] };
  for (const supplierName of [undefined, 'Anderer Lieferant GmbH', 'Metall GmbH Service']) {
    const proposal = buildDocumentInboxMatchProposal({ format: 'UBL', supplierName, currency: 'EUR', netAmount: 100,
      orderReferences: ['BE-1'], positions: [{ lineNumber: 1, description: 'Profil', quantity: 1, unitPrice: 100 }], missingFields: [], confidence: 1 }, [order]);
    assert.equal(proposal.decision, 'REVIEW_REQUIRED');
    assert.equal(proposal.documentChecks.find((check) => check.code === 'SUPPLIER_IDENTITY_REVIEW')?.severity, 'REVIEW_REQUIRED');
  }
});

test('collective invoices flag referenced orders belonging to another supplier', () => {
  const orders = ['Metall GmbH', 'Fremde GmbH'].map((supplierName, index) => ({ id: `o${index}`, number: `BE-${index}`, version: 1,
    supplierName, currency: 'EUR', totalAmount: 100, deliveryNoteNumbers: [], lines: [] }));
  const proposal = buildDocumentInboxMatchProposal({ format: 'UBL', supplierName: 'Metall GmbH', currency: 'EUR',
    orderReferences: ['BE-0', 'BE-1'], positions: [], missingFields: [], confidence: 1 }, orders);
  assert.equal(proposal.documentChecks.find((check) => check.code === 'SUPPLIER_IDENTITY_REVIEW')?.severity, 'REVIEW_REQUIRED');
});

test('recommends an exact referenced order and checks receipt and price facts', () => {
  const proposal = buildDocumentInboxMatchProposal({
    format: 'UBL', invoiceNumber: 'R-9', supplierName: 'Stahlbau Muster GmbH', currency: 'EUR', netAmount: 120, taxAmount: 22.8, grossAmount: 142.8, taxRate: 19,
    orderReferences: ['BE-100'], missingFields: [], confidence: 1,
    positions: [{ lineNumber: 1, description: 'Stahlteil S235', quantity: 2, unit: 'C62', unitPrice: 50, netAmount: 100 },
      { lineNumber: 2, description: 'Rüstkosten Pulverbeschichtung', quantity: 1, unit: 'C62', unitPrice: 20, netAmount: 20 }],
  }, [{
    id: 'o1', number: 'BE-100', version: 2, supplierName: 'Stahlbau Muster GmbH', currency: 'EUR', totalAmount: 120,
    projectId: 'p1', deliveryNoteNumbers: ['LS-1', 'LS-2'], lines: [
      { id: 'l1', description: 'Stahlteil S235', sku: 'S235', unit: 'C62', quantity: 2, receivedQuantity: 2, alreadyInvoicedQuantity: 0, unitPrice: 50 },
    ],
  }]);
  assert.equal(proposal.decision, 'LIKELY_MATCH');
  assert.equal(proposal.recommendedOrderId, 'o1');
  assert.equal(proposal.candidates[0].score, 100);
  assert.equal(proposal.lineComparisons[0].status, 'MATCHED');
  assert.equal(proposal.lineComparisons[1].status, 'UNASSIGNED');
  assert.match(proposal.lineComparisons[1].reason, /Rüst-/);
  assert.equal(proposal.documentChecks[0].code, 'TOTAL_ARITHMETIC_OK');
  assert.equal(proposal.ancillaryCostSuggestions[0].costType, 'SETUP');
  assert.equal(proposal.ancillaryCostSuggestions[0].recommendedMethod, 'DIRECT');
  assert.deepEqual(proposal.ancillaryCostSuggestions[0].options[0].allocations.map((allocation) => allocation.allocatedNetAmount), [20]);
});

test('does not claim a safe match without a unique strong candidate', () => {
  const invoice = { format: 'CII' as const, supplierName: 'Gleicher Lieferant', currency: 'EUR', orderReferences: [], positions: [], missingFields: ['invoiceNumber'], confidence: 0.8 };
  const orders = ['o1', 'o2'].map((id) => ({ id, number: id, version: 1, supplierName: 'Gleicher Lieferant', currency: 'EUR', totalAmount: 100, deliveryNoteNumbers: [], lines: [] }));
  assert.equal(buildDocumentInboxMatchProposal(invoice, orders).decision, 'NO_SAFE_MATCH');
});

test('blocks an invoice position above available received quantity', () => {
  const proposal = buildDocumentInboxMatchProposal({
    format: 'UBL', supplierName: 'A GmbH', currency: 'EUR', orderReferences: ['B-1'], positions: [{ lineNumber: 1, description: 'Profil', quantity: 5, unitPrice: 10 }], missingFields: [], confidence: 1,
  }, [{ id: 'o', number: 'B-1', version: 1, supplierName: 'A GmbH', currency: 'EUR', totalAmount: 50, deliveryNoteNumbers: ['LS-7'], lines: [{ id: 'l', description: 'Profil', unit: 'C62', quantity: 5, receivedQuantity: 3, alreadyInvoicedQuantity: 1, unitPrice: 10 }] }]);
  assert.equal(proposal.lineComparisons[0].status, 'BLOCKED');
  assert.equal('availableQuantity' in proposal.lineComparisons[0] ? proposal.lineComparisons[0].availableQuantity : null, 2);
});

test('requires a tax review for zero percent and possible section 13b', () => {
  const proposal = buildDocumentInboxMatchProposal({
    format: 'CII', netAmount: 100, taxAmount: 0, grossAmount: 100, taxRate: 0,
    orderReferences: [], positions: [], missingFields: [], confidence: 1,
  }, []);
  assert.equal(proposal.documentChecks.find((check) => check.code === 'ZERO_TAX_REVIEW')?.severity, 'REVIEW_REQUIRED');
});

test('blocks structured invoices without a passed standard validation', () => {
  const invoice = { format: 'UBL' as const, orderReferences: [], positions: [], missingFields: [], confidence: 1 };
  const missing = buildDocumentInboxMatchProposal(invoice, []);
  assert.equal(missing.documentChecks.find((check) => check.code === 'EINVOICE_STANDARD_VALIDATION_MISSING')?.severity, 'BLOCKED');
  const passed = buildDocumentInboxMatchProposal({ ...invoice, standardValidation: {
    accepted: true, standard: 'EN16931', documentSha256: 'a'.repeat(64), reportXmlSha256: 'b'.repeat(64), reportHtmlSha256: 'c'.repeat(64), validatedAt: new Date().toISOString(), policy: {},
  } }, []);
  assert.equal(passed.documentChecks.find((check) => check.code === 'EINVOICE_STANDARD_VALIDATION_PASSED')?.severity, 'INFO');
});

test('never assigns two invoice positions silently to the same order line', () => {
  const proposal = buildDocumentInboxMatchProposal({
    format: 'UBL', supplierName: 'A GmbH', currency: 'EUR', orderReferences: ['B-1'],
    positions: [{ lineNumber: 1, description: 'Profil', quantity: 1, unit: 'C62', unitPrice: 10 }, { lineNumber: 2, description: 'Profil', quantity: 1, unit: 'C62', unitPrice: 10 }],
    missingFields: [], confidence: 1,
  }, [{ id: 'o', number: 'B-1', version: 1, supplierName: 'A GmbH', currency: 'EUR', totalAmount: 20, deliveryNoteNumbers: [], lines: [{ id: 'l', description: 'Profil', unit: 'C62', quantity: 2, receivedQuantity: 2, alreadyInvoicedQuantity: 0, unitPrice: 10 }] }]);
  assert.equal(proposal.lineComparisons[0].status, 'MATCHED');
  assert.equal(proposal.lineComparisons[1].status, 'UNASSIGNED');
});

test('splits a referenced collective invoice across two orders by position', () => {
  const proposal = buildDocumentInboxMatchProposal({
    format: 'UBL', supplierName: 'Metall GmbH', currency: 'EUR', netAmount: 312, taxAmount: 59.28, grossAmount: 371.28, taxRate: 19,
    orderReferences: ['BE-1', 'BE-2'], missingFields: [], confidence: 1,
    positions: [
      { lineNumber: 1, description: 'Stahlprofil', quantity: 1, unit: 'C62', unitPrice: 100, netAmount: 100 },
      { lineNumber: 2, description: 'Aluminiumblech', quantity: 1, unit: 'C62', unitPrice: 200, netAmount: 200 },
      { lineNumber: 3, description: 'Fracht und Verpackung', quantity: 1, unitPrice: 12, netAmount: 12 },
    ],
  }, [
    { id: 'o1', number: 'BE-1', version: 2, supplierName: 'Metall GmbH', currency: 'EUR', totalAmount: 100, deliveryNoteNumbers: ['LS-1'], lines: [{ id: 'l1', description: 'Stahlprofil', unit: 'C62', quantity: 1, receivedQuantity: 1, alreadyInvoicedQuantity: 0, unitPrice: 100 }] },
    { id: 'o2', number: 'BE-2', version: 4, supplierName: 'Metall GmbH', currency: 'EUR', totalAmount: 200, deliveryNoteNumbers: ['LS-2'], lines: [{ id: 'l2', description: 'Aluminiumblech', unit: 'C62', quantity: 1, receivedQuantity: 1, alreadyInvoicedQuantity: 0, unitPrice: 200 }] },
  ]);
  assert.equal(proposal.decision, 'LIKELY_MULTI_MATCH');
  assert.deepEqual(proposal.lineComparisons.map((line) => line.status), ['MATCHED', 'MATCHED', 'UNASSIGNED']);
  assert.deepEqual(proposal.lineComparisons.map((line) => 'orderId' in line ? line.orderId : null), ['o1', 'o2', null]);
  assert.deepEqual(proposal.orderAllocations, [
    { orderId: 'o1', orderNumber: 'BE-1', allocatedNetAmount: 100, lineCount: 1 },
    { orderId: 'o2', orderNumber: 'BE-2', allocatedNetAmount: 200, lineCount: 1 },
  ]);
  assert.equal(proposal.ancillaryCostSuggestions[0].costType, 'FREIGHT');
  assert.equal(proposal.ancillaryCostSuggestions[0].recommendedMethod, 'PROPORTIONAL_NET');
  assert.deepEqual(proposal.ancillaryCostSuggestions[0].options.find((option) => option.method === 'PROPORTIONAL_NET')?.allocations.map((allocation) => allocation.allocatedNetAmount), [4, 8]);
  assert.deepEqual(proposal.ancillaryCostSuggestions[0].options.find((option) => option.method === 'EQUAL_ORDERS')?.allocations.map((allocation) => allocation.allocatedNetAmount), [6, 6]);
  assert.equal(proposal.documentChecks.find((check) => check.code === 'ANCILLARY_COST_ALLOCATION_REQUIRED')?.severity, 'REVIEW_REQUIRED');
});
