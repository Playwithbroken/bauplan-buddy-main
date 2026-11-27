import assert from 'node:assert/strict';
import test from 'node:test';
import { confirmCompanyStorage, parseStorageConfirmation, storageBindingMatches, storageInstallation, storageSetupRequestAllowed, StorageSelectionError } from '../src/domain/companyStorage';

const environment = {
  DATA_STORAGE_INSTALLATION_ID: 'pilot-installation', DATA_STORAGE_MODE: 'cloud',
  DATA_STORAGE_OPERATOR: 'Testbetrieb', DATA_STORAGE_REGION: 'Deutschland – Testregion',
  DATA_STORAGE_DOCUMENTS: 'Private Testablage', DATA_STORAGE_AUTHENTICATION: 'Separater Test-Anmeldedienst',
};
const installation = storageInstallation(environment)!;
const input = { mode: 'cloud', installationId: installation.id, expectedInstallation: installation, confirmation: 'CONFIRM_COMPANY_STORAGE' };

test('requires all operator disclosures and rejects secrets/URLs as an installation identity', () => {
  assert.ok(installation);
  for (const key of Object.keys(environment)) assert.equal(storageInstallation({ ...environment, [key]: '' }), null);
  assert.equal(storageInstallation({ ...environment, DATA_STORAGE_MODE: 'local' }), null);
  assert.equal(storageInstallation({ ...environment, DATA_STORAGE_INSTALLATION_ID: 'https://user:password@example.test/db' }), null);
  assert.equal(storageInstallation({ ...environment, DATA_STORAGE_REGION: 'DE\nother' }), null);
  assert.equal(storageInstallation({ ...environment, DATA_STORAGE_MODE: 'self-hosted' })?.mode, 'self-hosted');
});

test('records the actual installation and keeps the original acknowledgement on retry', () => {
  const confirmed = confirmCompanyStorage(input, installation, null, 'ADMIN', new Date('2026-11-27T10:00:00Z'));
  assert.deepEqual(confirmed.installation, installation);
  assert.equal(confirmed.confirmedAt, '2026-11-27T10:00:00.000Z');
  assert.deepEqual(confirmCompanyStorage(input, installation, confirmed, 'ADMIN'), confirmed);
});

test('denies non-admin confirmation and never invents a default cloud location', () => {
  for (const role of ['MANAGER', 'USER', 'GUEST']) assert.throws(() => confirmCompanyStorage(input, installation, null, role), (e: unknown) => e instanceof StorageSelectionError && e.status === 403);
  assert.throws(() => confirmCompanyStorage(input, null, null, 'ADMIN'), (e: unknown) => e instanceof StorageSelectionError && e.status === 503);
});

test('rejects another destination, missing acknowledgement and overposted configuration', () => {
  for (const body of [null, [], {}, { ...input, mode: 'self-hosted' }, { ...input, installationId: 'other' }, { ...input, confirmation: false }, { ...input, databaseUrl: 'postgres://elsewhere' }, { ...input, expectedInstallation: { ...installation, region: 'old location' } }]) {
    assert.throws(() => confirmCompanyStorage(body, installation, null, 'ADMIN'), StorageSelectionError);
  }
});

test('blocks silent storage moves and malformed previous confirmations', () => {
  const previous = confirmCompanyStorage(input, installation, null, 'ADMIN');
  for (const key of ['id', 'mode', 'operator', 'region', 'documents', 'authentication'] as const) {
    assert.throws(() => confirmCompanyStorage(input, installation, { ...previous, installation: { ...installation, [key]: 'changed' } }, 'ADMIN'), (e: unknown) => e instanceof StorageSelectionError && e.code === 'storage_migration_required');
  }
  assert.throws(() => confirmCompanyStorage(input, installation, {}, 'ADMIN'), StorageSelectionError);
  assert.equal(parseStorageConfirmation({ ...previous, confirmedAt: 'invalid' }), null);
});

test('blocks an existing bound session on an unconfigured or changed installation without assigning legacy companies', () => {
  const confirmed = confirmCompanyStorage(input, installation, null, 'ADMIN');
  assert.equal(storageBindingMatches(null, null), true);
  assert.equal(storageBindingMatches(confirmed, installation), true);
  assert.equal(storageBindingMatches(confirmed, null), false);
  assert.equal(storageBindingMatches(confirmed, { ...installation, region: 'elsewhere' }), false);
  assert.equal(storageBindingMatches({}, installation), false);
});

test('permits only setup/session reads and explicit confirmation before initial company storage selection', () => {
  assert.equal(storageSetupRequestAllowed('POST', '/api/auth/session'), true);
  assert.equal(storageSetupRequestAllowed('GET', '/api/invoices/issuer-profile'), true);
  assert.equal(storageSetupRequestAllowed('POST', '/api/auth/storage/confirm'), true);
  for (const [method, path] of [['GET', '/api/projects'], ['POST', '/api/projects'], ['PATCH', '/api/invoices/issuer-profile'], ['GET', '/api/auth/team'], ['POST', '/api/auth/storage/confirm/extra']]) assert.equal(storageSetupRequestAllowed(method, path), false);
});
