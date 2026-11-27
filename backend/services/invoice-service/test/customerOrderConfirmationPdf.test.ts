import assert from 'node:assert/strict';
import test from 'node:test';
import { confirmationDecimalText, confirmationMoneyText, renderCustomerOrderConfirmationPdf } from '../src/domain/customerOrderConfirmationPdf';
import type { ConfirmationSnapshot } from '../src/domain/customerOrderConfirmation';
test('decimal quantity helper preserves precision without floating-point conversion', () => {
  assert.equal(confirmationDecimalText('1000000000000.0001'), '1.000.000.000.000,0001');
  assert.equal(confirmationDecimalText('1000000000000000000000.01'), '1.000.000.000.000.000.000.000,01');
  assert.equal(confirmationDecimalText('0.00000001', 0), '0,00000001'); assert.equal(confirmationDecimalText('45.0000'), '45,00');
});
test('monetary display rounds half-up to exactly two places without changing saved precision', () => {
  assert.equal(confirmationMoneyText('185.5678'), '185,57');
  assert.equal(confirmationMoneyText('185.5649'), '185,56');
  assert.equal(confirmationMoneyText('0.005'), '0,01');
  assert.equal(confirmationMoneyText('0.0049'), '0,00');
  assert.equal(confirmationMoneyText('999.9999'), '1.000,00');
  assert.equal(confirmationMoneyText('1000000000000000000000.015'), '1.000.000.000.000.000.000.000,02');
  assert.equal(confirmationMoneyText('45'), '45,00');
  assert.equal(confirmationMoneyText('72.50'), '72,50');
  assert.throws(() => confirmationMoneyText('185,5678'), /Invalid document decimal/);
});
test('renders immutable AB data, multi-page positions and exact A4 dimensions in both formats', async () => {
  const snapshot: ConfirmationSnapshot = { schemaVersion: 1, quote: { id: 'q', number: 'AN-1', updatedAt: '2026-10-01T12:00:00.000Z', projectName: 'Synthetic project' }, issuer: { name: 'Synthetic firm', street: 'Street 1', postalCode: '12345', city: 'City', primaryColor: '#0F766E' }, customer: { name: 'Synthetic customer', number: 'K-1', address: { street: 'Street 2', postalCode: '23456', city: 'City' } }, deliveryAddress: { street: 'Street 3', postalCode: '34567', city: 'City' }, issueDate: '2026-10-01', deliveryDate: null, paymentTerms: '14 days', deliveryTerms: 'Synthetic terms', currency: 'EUR', taxTreatment: 'STANDARD', taxRate: '19', taxNote: null, subtotalAmount: '34.20', taxAmount: '6.60', totalAmount: '40.80', lines: Array.from({ length: 30 }, (_, index) => ({ position: index + 1, description: 'Synthetic material position with a longer description and a custom unit', quantity: '2', unit: 'kg', unitPrice: '0.5678', taxRate: '19', netAmount: '1.14' })) };
  const savedSnapshot = JSON.stringify(snapshot);
  for (const orientation of ['portrait', 'landscape'] as const) {
    const pdf = await renderCustomerOrderConfirmationPdf(snapshot, { number: 'AB-2026-00001', version: 1, status: 'DRAFT', orientation });
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-'); assert(pdf.length > 2000);
    assert.match(pdf.toString('latin1'), orientation === 'portrait' ? /MediaBox \[0 0 595\.28 841\.89\]/ : /MediaBox \[0 0 841\.89 595\.28\]/);
    const pages = pdf.toString('latin1').match(/\/Type \/Page\b/g) || []; assert(pages.length >= 2);
    assert.equal(JSON.stringify(snapshot), savedSnapshot);
  }
});
