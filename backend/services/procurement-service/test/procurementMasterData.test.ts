import assert from 'node:assert/strict';
import test from 'node:test';
import { parseBusinessPartnerInput, parseBusinessPartnerUpdateInput, parseSupplierInput, parseInventoryItemInput, parseSupplierStatusInput, parseInventoryPriceInput, projectMasterDataHistory } from '../src/domain/procurementMasterData';
import { hasProcurementPermission } from '../src/domain/procurementAccess';

test('master data creation is admin-only', () => {
  assert.equal(hasProcurementPermission('ADMIN', 'MASTER_DATA_MANAGE'), true);
  for (const role of ['MANAGER', 'USER', 'GUEST', undefined]) assert.equal(hasProcurementPermission(role, 'MASTER_DATA_MANAGE'), false);
});
test('business partner parser keeps only central customer and supplier master data', () => {
  assert.deepEqual(parseBusinessPartnerInput({
    number: ' K-100 ', legalName: ' Musterbau GmbH ', roles: ['CUSTOMER', 'SUPPLIER'], vatId: ' DE123 ', paymentTermsDays: 30,
    address: { street: ' Bauweg 1 ', postalCode: ' 12345 ', city: ' Berlin ', countryCode: 'de' },
    contact: { firstName: ' Ada ', lastName: ' Beispiel ', email: ' ada@example.test ' }, organizationId: 'foreign', status: 'BLOCKED',
  }), {
    number: 'K-100', legalName: 'Musterbau GmbH', displayName: undefined, roles: ['CUSTOMER', 'SUPPLIER'], vatId: 'DE123', taxNumber: undefined,
    email: undefined, phone: undefined, website: undefined, eInvoiceAddress: undefined, eInvoiceAddressScheme: undefined, leitwegId: undefined,
    paymentTermsDays: 30, paymentTermsText: undefined,
    addresses: [{ type: 'REGISTERED', label: undefined, street: 'Bauweg 1', additionalLine: undefined, postalCode: '12345', city: 'Berlin', region: undefined, countryCode: 'DE', isDefault: true }], addressesSupplied: true,
    contact: { firstName: 'Ada', lastName: 'Beispiel', role: undefined, email: 'ada@example.test', phone: undefined, isPrimary: true },
  });
});
test('business partner parser keeps billing and delivery addresses separate', () => {
  const result = parseBusinessPartnerInput({
    number: 'K-2', legalName: 'Baustellenkunde GmbH', roles: ['CUSTOMER'],
    addresses: [
      { type: 'BILLING', label: 'Zentrale', street: 'Bürostraße 1', postalCode: '10115', city: 'Berlin', countryCode: 'DE', isDefault: true },
      { type: 'DELIVERY', label: 'Baustelle Nord', street: 'Bauweg 9', postalCode: '14467', city: 'Potsdam', countryCode: 'DE', isDefault: false },
    ],
  });
  assert.equal(result.addresses[0].type, 'BILLING');
  assert.equal(result.addresses[1].type, 'DELIVERY');
  assert.equal(result.addresses[1].street, 'Bauweg 9');
  assert.equal(result.addressesSupplied, true);
});
test('business partner parser distinguishes omitted addresses from an intentional empty replacement', () => {
  const base = { number: 'K-3', legalName: 'Bestandskunde GmbH', roles: ['CUSTOMER'] };
  assert.equal(parseBusinessPartnerInput(base).addressesSupplied, false);
  assert.equal(parseBusinessPartnerInput({ ...base, addresses: [] }).addressesSupplied, true);
});
test('business partner parser rejects unsafe or incomplete commercial master data', () => {
  const valid = { number: 'K-1', legalName: 'Muster GmbH', roles: ['CUSTOMER'] };
  for (const patch of [
    { roles: [] }, { roles: ['ADMIN'] }, { number: '' }, { legalName: '' }, { email: 'broken' }, { paymentTermsDays: -1 }, { paymentTermsDays: 366 },
    { address: { street: 'Weg 1', postalCode: '', city: 'Berlin' } }, { address: { street: 'Weg 1', postalCode: '1', city: 'Berlin', countryCode: 'DEU' } },
    { contact: { lastName: '', email: 'broken' } },
  ]) assert.throws(() => parseBusinessPartnerInput({ ...valid, ...patch }));
});
test('business partner correction requires an optimistic revision and exact confirmation', () => {
  const valid = { number: 'K-1', legalName: 'Muster GmbH', roles: ['CUSTOMER'], expectedVersion: 2, confirmation: 'UPDATE_BUSINESS_PARTNER' };
  assert.equal(parseBusinessPartnerUpdateInput(valid).expectedVersion, 2);
  for (const patch of [{ expectedVersion: 0 }, { expectedVersion: 1.5 }, { expectedVersion: undefined }, { confirmation: 'yes' }]) assert.throws(() => parseBusinessPartnerUpdateInput({ ...valid, ...patch }));
});
test('history exposes only whitelisted facts without inventing missing values', () => {
  const base = { id: 'event-1', actorId: 'admin-1', actorRole: 'ADMIN', occurredAt: new Date('2026-09-03T10:00:00.000Z') };
  const projected = projectMasterDataHistory({ ...base, action: 'INVENTORY_PRICE_CHANGED', payload: { previousUnitPrice: '5', unitPrice: '0', reason: 'New list', privateField: 'do not expose' } });
  assert.deepEqual(projected, { ...base, action: 'INVENTORY_PRICE_CHANGED', fromValue: '5', toValue: '0', reason: 'New list' });
  assert.equal(projectMasterDataHistory({ ...base, action: 'SUPPLIER_STATUS_CHANGED', payload: {} }).fromValue, null);
  assert.equal(projectMasterDataHistory({ ...base, action: 'INVENTORY_ITEM_CREATED', payload: { unitPrice: '99' } }).toValue, null);
  assert.throws(() => projectMasterDataHistory({ ...base, action: 'INVOICE_PAID', payload: {} }));
});
test('price changes validate price, revision, reason and exact confirmation, ignoring unrelated fields', () => {
  const valid = { unitPrice: 6.1234, expectedUpdatedAt: '2026-09-03T10:00:00.000Z', reason: ' New list ', confirmation: 'CHANGE_INVENTORY_PRICE' };
  assert.deepEqual(parseInventoryPriceInput({ ...valid, name: 'Other name', onHand: 50 }), { unitPrice: 6.1234, expectedUpdatedAt: new Date(valid.expectedUpdatedAt), reason: 'New list' });
  assert.equal(parseInventoryPriceInput({ ...valid, unitPrice: 0 }).unitPrice, 0);
  for (const patch of [{ unitPrice: -1 }, { unitPrice: 0.00001 }, { unitPrice: '' }, { unitPrice: null }, { unitPrice: true }, { unitPrice: 'Infinity' }, { reason: '' }, { reason: 'x'.repeat(501) }, { confirmation: 'yes' }, { expectedUpdatedAt: 'invalid' }, { expectedUpdatedAt: '2026-02-30T00:00:00.000Z' }]) assert.throws(() => parseInventoryPriceInput({ ...valid, ...patch }));
});
test('supplier status changes require a revision, reason, allowed status and exact confirmation', () => {
  const valid = { status: 'BLOCKED', expectedUpdatedAt: '2026-09-03T10:00:00.000Z', reason: ' Review ', confirmation: 'CHANGE_SUPPLIER_STATUS' };
  assert.deepEqual(parseSupplierStatusInput(valid), { status: 'BLOCKED', expectedUpdatedAt: new Date(valid.expectedUpdatedAt), reason: 'Review' });
  for (const patch of [{ status: 'DELETED' }, { status: ['ACTIVE'] }, { reason: '' }, { reason: 'x'.repeat(501) }, { confirmation: 'yes' }, { expectedUpdatedAt: 'invalid' }, { expectedUpdatedAt: '2026-02-30T00:00:00.000Z' }, { expectedUpdatedAt: undefined }]) assert.throws(() => parseSupplierStatusInput({ ...valid, ...patch }));
});
test('supplier normalization whitelists editable fields and trims text', () => {
  assert.deepEqual(parseSupplierInput({ name: ' Supplier ', code: ' L-1 ', email: ' office@example.test ', status: 'BLOCKED', organizationId: 'foreign', phone: '' }), {
    name: 'Supplier', code: 'L-1', contactPerson: undefined, email: 'office@example.test', phone: undefined, address: undefined, paymentTerms: undefined,
  });
});
test('supplier parser rejects missing, overlong, malformed and control-character inputs', () => {
  for (const input of [null, [], { name: ' ', code: 'L' }, { name: 'N', code: 5 }, { name: 'N', code: 'x'.repeat(81) }, { name: 'N\u0000', code: 'L' }, { name: 'N', code: 'L', email: 'broken' }]) {
    assert.throws(() => parseSupplierInput(input));
  }
});
test('inventory normalization accepts four decimal prices, zero and optional supplier only', () => {
  assert.deepEqual(parseInventoryItemInput({ sku: ' A-1 ', name: ' Beam ', category: ' Steel ', unit: ' m ', unitPrice: '5.1234', supplierId: ' s1 ', onHand: 100, organizationId: 'foreign' }), {
    sku: 'A-1', name: 'Beam', category: 'Steel', unit: 'm', unitPrice: 5.1234, supplierId: 's1',
  });
  assert.equal(parseInventoryItemInput({ sku: 'A', name: 'N', category: 'C', unit: 'St', unitPrice: 0 }).unitPrice, 0);
});
test('inventory parser rejects invalid prices and required metadata', () => {
  const valid = { sku: 'A', name: 'N', category: 'C', unit: 'St', unitPrice: 1 };
  for (const price of [-1, NaN, Infinity, '', null, true, '1,2', '1.00001', '99999999999999999']) assert.throws(() => parseInventoryItemInput({ ...valid, unitPrice: price }));
  for (const key of ['sku', 'name', 'category', 'unit']) assert.throws(() => parseInventoryItemInput({ ...valid, [key]: '' }));
});
