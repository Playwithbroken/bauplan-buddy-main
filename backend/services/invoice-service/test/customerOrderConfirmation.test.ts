import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ChainError, chainHash, confirmationTotals, dateOnly, parseChainInvoice, parseCreateConfirmation, quoteContentHash } from '../src/domain/customerOrderConfirmation';
import { orderedInvoiceItems } from '../src/domain/orderPosition';
import { confirmationCustomerForInvoice } from '../src/domain/customerDocumentReferences';
const create = { quoteId: 'q1', expectedQuoteUpdatedAt: '2026-10-01T12:00:00.000Z', issueDate: '2026-10-01', deliveryDate: null, projectId: null, paymentTerms: '', deliveryTerms: '', taxTreatment: 'STANDARD', taxRate: 19, taxNote: null, idempotencyKey: 'creation-key-1', confirmation: 'CREATE_CUSTOMER_ORDER_CONFIRMATION' };
const invoice = { expectedVersion: 2, projectId: 'p1', issueDate: '2026-10-01', dueDate: '2026-10-15', taxTreatment: 'STANDARD', confirmation: 'CREATE_FULL_ORDER_INVOICE' };
test('optional order-specific customer references are single-line, bounded and hash protected', () => {
  const original = parseCreateConfirmation(create)!;
  assert.deepEqual(parseCreateConfirmation({ ...create, customerOrderNumber: '  ', customerReference: null }), original);
  const references = { customerOrderNumber: 'K-BEST-0042', customerReference: 'Max Mustermann / Bauleitung' };
  const parsed = parseCreateConfirmation({ ...create, customerOrderNumber: ` ${references.customerOrderNumber} `, customerReference: ` ${references.customerReference} ` })!;
  assert.equal(parsed.customerOrderNumber, references.customerOrderNumber); assert.equal(parsed.customerReference, references.customerReference);
  assert.notEqual(chainHash(parsed), chainHash(original));
  assert.notEqual(chainHash(parsed), chainHash({ ...parsed, customerReference: 'Different contact' }));
  assert.ok(parseCreateConfirmation({ ...create, customerOrderNumber: 'A'.repeat(100), customerReference: 'B'.repeat(150) }));
  for (const patch of [{ customerOrderNumber: 42 }, { customerReference: {} }, { customerOrderNumber: 'A'.repeat(101) }, { customerReference: 'B'.repeat(151) }, { customerReference: 'Name\nOther name' }, { customerOrderNumber: 'PO\r123' }, { customerReference: 'Name\u0000' }, { customerReference: 'Name\u2028Other' }]) assert.equal(parseCreateConfirmation({ ...create, ...patch }), null);
  const saved = { ...references, customer: { name: 'Saved customer', address: { street: 'Saved street' } } };
  const before = JSON.stringify(saved); assert.deepEqual(confirmationCustomerForInvoice(saved), { ...saved.customer, ...references }); assert.equal(JSON.stringify(saved), before);
  assert.deepEqual(confirmationCustomerForInvoice({ customer: saved.customer }), saved.customer);
  for (const field of Object.keys(references)) assert.equal(parseChainInvoice({ ...invoice, [field]: 'Late override' }), null);
});
test('strict creation rejects client prices, tenant, invalid dates and implicit confirmation', () => {
  assert.ok(parseCreateConfirmation(create));
  for (const patch of [{ organizationId: 'foreign' }, { totalAmount: 1 }, { lines: [] }, { confirmation: undefined }, { issueDate: '2026-02-30' }, { expectedQuoteUpdatedAt: '2026-02-30T12:00:00.000Z' }, { deliveryDate: '2026-09-30' }, { taxRate: true }, { taxRate: '1e2' }, { taxRate: 100.001 }, { projectId: '' }, { idempotencyKey: 'short' }]) assert.equal(parseCreateConfirmation({ ...create, ...patch }), null);
  assert.equal(dateOnly('2026-02-29'), null); assert.ok(dateOnly('2028-02-29')); assert.equal(dateOnly('2026-10-01T00:00Z'), null);
});
test('zero tax and reverse charge are distinct explicitly validated contexts', () => {
  assert.equal(parseCreateConfirmation({ ...create, taxRate: 0 }), null);
  assert.ok(parseCreateConfirmation({ ...create, taxRate: 0, taxNote: 'Synthetic zero-tax reason' }));
  assert.equal(parseCreateConfirmation({ ...create, taxTreatment: 'REVERSE_CHARGE_13B' }), null);
  assert.equal(parseCreateConfirmation({ ...create, taxTreatment: 'REVERSE_CHARGE_13B', taxRate: 0 })?.taxNote, 'Steuerschuldnerschaft des Leistungsempfängers');
  assert.ok(parseChainInvoice(invoice));
  for (const patch of [{ expectedVersion: true }, { expectedVersion: 0 }, { quantity: 1 }, { dueDate: '2026-09-30' }, { taxEvidence: 'Something' }, { confirmation: undefined }]) assert.equal(parseChainInvoice({ ...invoice, ...patch }), null);
  const reverse = { ...invoice, taxTreatment: 'REVERSE_CHARGE_13B' };
  assert.equal(parseChainInvoice(reverse), null); assert.equal(parseChainInvoice({ ...reverse, taxEvidence: 'Proof' }), null);
  assert.equal(parseChainInvoice({ ...reverse, taxEvidence: ' x ', reverseChargeConfirmation: 'CONFIRM_REVERSE_CHARGE_13B' }), null);
  assert.ok(parseChainInvoice({ ...reverse, taxEvidence: 'Synthetic proof', reverseChargeConfirmation: 'CONFIRM_REVERSE_CHARGE_13B' }));
});
test('explicit half-up cent rounding per position preserves four-decimal selling prices', () => {
  assert.deepEqual(confirmationTotals([{ quantity: '2', unitPrice: '45' }, { quantity: '1', unitPrice: '40.01' }], 19), { netAmounts: ['90.00', '40.01'], subtotalAmount: '130.01', taxAmount: '24.70', totalAmount: '154.71' });
  assert.deepEqual(confirmationTotals([{ quantity: '1', unitPrice: '0.005' }, { quantity: '1', unitPrice: '0.005' }], 19), { netAmounts: ['0.01', '0.01'], subtotalAmount: '0.02', taxAmount: '0.00', totalAmount: '0.02' });
  assert.equal(confirmationTotals([{ quantity: 2, unitPrice: '0.5678' }], 0).totalAmount, '1.14');
  for (const line of [{ quantity: 0, unitPrice: 1 }, { quantity: -1, unitPrice: 1 }, { quantity: 1, unitPrice: -1 }, { quantity: 1, unitPrice: '0.00001' }, { quantity: '0.000000001', unitPrice: 1 }]) assert.throws(() => confirmationTotals([line], 19), ChainError);
  assert.throws(() => confirmationTotals([{ quantity: 1, unitPrice: 1 }], 101), ChainError);
});
test('hash ignores object key order but freezes identities, prices and position metadata', () => {
  assert.equal(chainHash({ z: 1, a: { b: 2, a: 1 } }), chainHash({ a: { a: 1, b: 2 }, z: 1 }));
  const quote = { id: 'q', number: 'AN-1', customerId: 'c', currency: 'EUR', totalAmount: '100', validUntil: null, status: 'APPROVED', items: [{ id: 'i', position: 1, description: 'Material', quantity: '1', unit: 'kg', unitPrice: '100', category: null, metadata: null }] };
  assert.equal(quoteContentHash(quote), quoteContentHash({ ...quote, status: 'CONVERTED' }));
  assert.notEqual(quoteContentHash(quote), quoteContentHash({ ...quote, customerId: 'other' }));
  assert.notEqual(quoteContentHash(quote), quoteContentHash({ ...quote, items: [{ ...quote.items[0], unitPrice: '101' }] }));
  const titledQuote = { ...quote, items: [{ ...quote.items[0], metadata: { positionTitle: 'Stahlgeländer' } }] };
  assert.notEqual(quoteContentHash(titledQuote), quoteContentHash({ ...titledQuote, items: [{ ...titledQuote.items[0], metadata: { positionTitle: 'Montagearbeiten' } }] }));
  const snapshot = { lines: [{ title: 'Stahlgeländer', description: 'Zuschnitt nach Zeichnung.' }] };
  assert.notEqual(chainHash(snapshot), chainHash({ lines: [{ ...snapshot.lines[0], title: 'Montagearbeiten' }] }));
  assert.notEqual(chainHash(snapshot), chainHash({ lines: [{ ...snapshot.lines[0], description: 'Andere Leistung.' }] }));
});
test('additive migration protects snapshots, transitions and parent ownership', () => {
  const sql = readFileSync(resolve('../../prisma/migrations/20261001020000_customer_order_confirmation/migration.sql'), 'utf8');
  for (const guard of ['customer_order_confirmation_snapshot_immutable', 'customer_order_confirmation_delete_forbidden', 'customer_order_confirmation_transition_invalid', 'CustomerOrderConfirmation_project_source_guard', 'CustomerOrderConfirmation_invoice_source_guard']) assert(sql.includes(guard));
  assert.doesNotMatch(sql, /DROP TABLE|ON DELETE CASCADE/i);
});
test('invoice query order cannot reorder saved AB positions; legacy items are not guessed', () => {
  const lines = [{ id: 'second', metadata: { customerOrderPosition: 2 } }, { id: 'first', metadata: { customerOrderPosition: 1 } }];
  assert.deepEqual(orderedInvoiceItems(lines).map(item => item.id), ['first', 'second']); assert.equal(lines[0].id, 'second');
  const legacy = [{ id: 'second' }, { id: 'first' }]; assert.equal(orderedInvoiceItems(legacy), legacy);
});
