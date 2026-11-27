import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { probeEInvoiceStandardValidator, readEInvoiceValidatorConfiguration, validateEInvoiceXml } from '../src/security/eInvoiceStandardValidator';

const fixtures = resolve(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const modulePath = resolve(fixtures, 'fakeEinvoiceValidator.cjs');

test('production requires explicit validator runtime paths', () => {
  const missing = readEInvoiceValidatorConfiguration({ NODE_ENV: 'production' }, 'C:/empty');
  assert.equal(missing.required, true);
  assert.equal(missing.configured, false);
  const configured = readEInvoiceValidatorConfiguration({
    NODE_ENV: 'production', EINVOICE_VALIDATOR_RUNTIME_DIR: 'C:/runtime',
    EINVOICE_VALIDATOR_MANIFEST_PATH: 'C:/manifest.json', EINVOICE_VALIDATOR_MODULE_PATH: modulePath,
  }, 'C:/empty');
  assert.equal(configured.configured, true);
});

test('development discovers the shared desktop validator from the service directory', () => {
  const serviceDirectory = resolve(fixtures, '../..');
  const configuration = readEInvoiceValidatorConfiguration({ NODE_ENV: 'development' }, serviceDirectory);
  assert.equal(configuration.configured, true);
  assert.match(configuration.runtimeDir ?? '', /\.cache[\\/]einvoice-validator[\\/]runtime$/);
  assert.match(configuration.modulePath ?? '', /electron[\\/]einvoice-validator\.cjs$/);
});

test('returns bounded validation evidence and removes temporary reports', async () => {
  const workRoot = await mkdtemp(resolve(tmpdir(), 'bauplan-validator-test-'));
  const environment = {
    NODE_ENV: 'production', EINVOICE_VALIDATOR_RUNTIME_DIR: 'C:/runtime', EINVOICE_VALIDATOR_MANIFEST_PATH: 'C:/manifest.json',
    EINVOICE_VALIDATOR_MODULE_PATH: modulePath, EINVOICE_VALIDATOR_WORK_DIR: workRoot,
  };
  try {
    const probe = await probeEInvoiceStandardValidator(environment);
    assert.equal(probe.ready, true);
    const evidence = await validateEInvoiceXml(Buffer.from('<Invoice/>'), environment);
    assert.equal(evidence.accepted, true);
    assert.equal(evidence.reportXml.toString(), '<report valid="true"/>');
    assert.equal(evidence.reportHtml.toString(), '<html>valid</html>');
    assert.deepEqual(await readdir(workRoot), []);
  } finally {
    await rm(workRoot, { recursive: true, force: true });
  }
});

test('rejects validator evidence whose report hash does not match the bytes', async () => {
  const workRoot = await mkdtemp(resolve(tmpdir(), 'bauplan-validator-hash-test-'));
  const environment = {
    NODE_ENV: 'production', EINVOICE_VALIDATOR_RUNTIME_DIR: 'C:/runtime', EINVOICE_VALIDATOR_MANIFEST_PATH: 'C:/manifest.json',
    EINVOICE_VALIDATOR_MODULE_PATH: modulePath, EINVOICE_VALIDATOR_WORK_DIR: workRoot,
  };
  try {
    await assert.rejects(() => validateEInvoiceXml(Buffer.from('<Tamper/>'), environment), /evidence_hash_mismatch/);
    assert.deepEqual(await readdir(workRoot), []);
  } finally {
    await rm(workRoot, { recursive: true, force: true });
  }
});
