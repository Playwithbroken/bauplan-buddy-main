import assert from 'node:assert/strict';
import test from 'node:test';
import { documentCommercialTotals, DocumentAdjustmentError } from '@bauplan/common';
import { invoiceDocumentAdjustment } from '../src/domain/invoiceDocumentAdjustment';
const term = { type: 'discount', mode: 'percent', value: 5, reason: 'Projekt-Nachlass' };
const items = [{ quantity: '2', unitPrice: '90', taxRate: '19', metadata: { documentAdjustment: term } }, { quantity: '1', unitPrice: '112.5', taxRate: '19', metadata: { documentAdjustment: term } }];
const invoice = { items, taxTreatment: 'STANDARD', subtotalAmount: '277.87', taxAmount: '52.80', totalAmount: '330.67' };
test('adjusted invoice read/PDF/mail totals must match its saved document terms exactly', () => {
  assert.deepEqual(invoiceDocumentAdjustment(invoice), documentCommercialTotals(items, 19, term).documentAdjustment);
  assert.equal(invoiceDocumentAdjustment({ ...invoice, items: items.map(line => ({ ...line, metadata: {} })) }), null);
  for (const field of ['subtotalAmount', 'taxAmount', 'totalAmount']) assert.throws(() => invoiceDocumentAdjustment({ ...invoice, [field]: '999.00' }), /invoice_adjustment_needs_review/);
  assert.throws(() => invoiceDocumentAdjustment({ ...invoice, items: [items[0], { ...items[1], taxRate: '7' }] }), /invoice_adjustment_needs_review/);
  assert.throws(() => invoiceDocumentAdjustment({ ...invoice, items: [items[0], { ...items[1], metadata: {} }] }), DocumentAdjustmentError);
  assert.throws(() => invoiceDocumentAdjustment({ ...invoice, taxTreatment: 'REVERSE_CHARGE_13B' }), /invoice_adjustment_needs_review/);
  assert.equal(invoiceDocumentAdjustment({ ...invoice, items: items.map(line => ({ ...line, taxRate: '0' })), taxTreatment: 'REVERSE_CHARGE_13B', taxAmount: '0.00', totalAmount: '277.87' })?.amount, '14.63');
});
