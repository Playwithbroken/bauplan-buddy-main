import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, copyFile, mkdir, readFile, writeFile, rm, realpath } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { TEST_MAIL_ACK, SERVICE_FIELDS, parseBackendEnvironment, validateTopologyInventory, inspectStagingTopology } from './topology.mjs';
import { ISOLATED_DATA_ACK, infrastructureDirectory, validateHostingConfiguration,
  hostingConfigurationFingerprint, labSettings, frontendEnvironment, artifactFingerprint } from './staging.mjs';

const publicKey = `sb_publishable_${'a'.repeat(32)}`;
const privateKey = `sb_secret_${'b'.repeat(32)}`;
const settings = () => ({ appUrl: 'https://app.staging-unit.dev', apiUrl: 'https://api.staging-unit.dev/api',
  supabaseUrl: 'https://auth.staging-unit.dev', supabaseAnonKey: publicKey, isolatedDataAcknowledgement: ISOLATED_DATA_ACK });
const inventory = () => ({ schemaVersion: 1, production: {
  appOrigins: ['https://web.production-unit.dev'], apiOrigins: ['https://api.production-unit.dev'],
  authOrigins: ['https://auth.production-unit.dev'], databaseHosts: ['db.production-unit.dev'],
  messagingHosts: ['broker.production-unit.dev'], serviceOrigins: ['http://service.production-unit.dev:4001'],
  mailHosts: ['mail.production-unit.dev'],
}, testMail: { smtpSinkHost: 'mail-sink.staging-unit.dev', imapHost: 'imap.staging-unit.dev',
  imapUser: 'test@staging-unit.dev', captureOnlyAcknowledgement: TEST_MAIL_ACK } });
const backend = () => ({ NODE_ENV: 'production', APP_URL: settings().appUrl, GATEWAY_URL: 'https://api.staging-unit.dev',
  SUPABASE_URL: settings().supabaseUrl, SUPABASE_ANON_KEY: publicKey, SUPABASE_SERVICE_ROLE_KEY: privateKey,
  CORS_ORIGINS: settings().appUrl, TRUST_PROXY_HOPS: '1',
  DATABASE_URL: 'postgresql://staging:private-database-password@db.staging-unit.dev:5432/bauplan_staging?schema=public',
  RABBITMQ_URL: 'amqps://staging:private-broker-password@broker.staging-unit.dev/bauplan_staging',
  ...Object.fromEntries(SERVICE_FIELDS.map((field, index) => [field, `http://${field.toLowerCase().replace('_service_url', '')}.staging-unit.dev:${4001 + index}`])),
  PROCUREMENT_SMTP_HOST: inventory().testMail.smtpSinkHost, QUOTE_SMTP_HOST: inventory().testMail.smtpSinkHost,
  INVOICE_SMTP_HOST: inventory().testMail.smtpSinkHost, PROCUREMENT_IMAP_HOST: inventory().testMail.imapHost,
  PROCUREMENT_IMAP_USER: inventory().testMail.imapUser,
});
const inspect = values => inspectStagingTopology(settings(), { ...backend(), ...values }, inventory());
const jwt = (role, ref) => `${Buffer.from('{"alg":"HS256"}').toString('base64url')}.${Buffer.from(JSON.stringify({ role, ref })).toString('base64url')}.signature`;

test('accepts coherent explicitly isolated topology, but never reports live readiness or proven isolation', () => {
  const result = inspect({});
  assert.equal(result.configurationValid, true); assert.deepEqual(result.errors, []);
  assert.ok(Object.values(result.checks).every(Boolean));
  assert.match(result.topologyConfigurationSha256, /^[a-f0-9]{64}$/);
  for (const flag of ['backendIsolationVerified', 'runtimeReadinessVerified', 'deployed']) assert.equal(result[flag], false);
  for (const secret of [privateKey, 'private-database-password', 'private-broker-password', publicKey]) assert.ok(!JSON.stringify(result).includes(secret));
});

for (const [field, value] of [
  ['NODE_ENV', 'development'], ['APP_URL', 'https://wrong.staging-unit.dev'], ['APP_URL', 'https://app.staging-unit.dev./'],
  ['APP_URL', 'https://secret-user:private-value@app.staging-unit.dev'], ['GATEWAY_URL', 'https://api.staging-unit.dev/api'],
  ['SUPABASE_URL', 'https://auth.production-unit.dev'], ['CORS_ORIGINS', '*'],
  ['CORS_ORIGINS', 'https://app.staging-unit.dev,https://web.production-unit.dev'],
  ['CORS_ORIGIN', 'https://web.production-unit.dev'], ['TRUST_PROXY_HOPS', '0'],
  ['SUPABASE_ANON_KEY', `sb_publishable_${'c'.repeat(32)}`], ['SUPABASE_SERVICE_ROLE_KEY', publicKey],
  ['SUPABASE_KEY', 'private-value'], ['DATABASE_URL', 'postgresql://user:private-value@db.production-unit.dev/bauplan'],
  ['DATABASE_URL', 'postgresql://user:private-value@db.production-unit.dev./bauplan'],
  ['DATABASE_URL', 'postgresql://user:private-value@127.0.0.1:55432/bauplan'],
  ['DATABASE_URL', 'postgresql://db.staging-unit.dev/bauplan?host=db.production-unit.dev'],
  ['DATABASE_URL', 'postgresql://db.staging-unit.dev/bauplan?password=private-value'],
  ['DATABASE_URL', 'https://db.staging-unit.dev/bauplan'], ['DATABASE_URL', 'postgresql://db.staging-unit.dev/'],
  ['RABBITMQ_URL', 'amqps://broker.production-unit.dev/bauplan'],
  ['RABBITMQ_URL', 'amqps://broker.staging-unit.dev/bauplan?host=broker.production-unit.dev'],
  ['QUOTE_SMTP_HOST', 'mail.production-unit.dev'], ['QUOTE_SMTP_HOST', 'mail-sink.staging-unit.dev:80'],
  ['PROCUREMENT_IMAP_HOST', 'mail.production-unit.dev'], ['PROCUREMENT_IMAP_USER', 'real-company@staging-unit.dev'],
  ['STRIPE_SECRET_KEY', 'sk_live_private-value'], ['STRIPE_SECRET_KEY', 'sk_test_private-value'],
  ['VITE_DATABASE_URL', 'private-value'],
]) {
  test(`blocks incorrect or unsafe ${field} (${value.split(':')[0]}) without leaking values`, () => {
    const result = inspect({ [field]: value });
    assert.equal(result.configurationValid, false); assert.ok(result.errors.length);
    assert.equal(result.topologyConfigurationSha256, undefined);
    assert.ok(!JSON.stringify(result).includes('private-value'));
    assert.ok(!JSON.stringify(result).includes(privateKey));
  });
}

for (const field of SERVICE_FIELDS) {
  test(`requires explicit separate ${field}, not an implicit localhost/production fallback`, () => {
    for (const value of [undefined, 'http://localhost:4001', 'http://service.production-unit.dev:4001']) {
      assert.equal(inspect({ [field]: value }).configurationValid, false);
    }
  });
}
test('additional production aliases block frontend URLs regardless of their staging-looking labels', () => {
  const declared = inventory(); declared.production.apiOrigins.push('https://api.staging-unit.dev');
  assert.equal(inspectStagingTopology(settings(), backend(), declared).configurationValid, false);
});
test('conservatively rejects shared production DB/broker hosts even with another database, user, port or vhost', () => {
  assert.equal(inspect({ DATABASE_URL: 'postgresql://different-user@db.production-unit.dev:6543/other_db' }).configurationValid, false);
  assert.equal(inspect({ RABBITMQ_URL: 'amqp://different-user@broker.production-unit.dev:5673/other_vhost' }).configurationValid, false);
});
test('inventory cannot label an already declared production mail server as the staging sink', () => {
  const declared = inventory(); declared.testMail.smtpSinkHost = 'mail.production-unit.dev';
  const environment = backend();
  for (const field of ['PROCUREMENT_SMTP_HOST', 'QUOTE_SMTP_HOST', 'INVOICE_SMTP_HOST']) environment[field] = declared.testMail.smtpSinkHost;
  assert.equal(inspectStagingTopology(settings(), environment, declared).configurationValid, false);
});
test('inventory must be complete, cannot contain credentials or unknown/private fields', () => {
  for (const field of Object.keys(inventory().production)) {
    const declared = inventory(); declared.production[field] = [];
    assert.ok(validateTopologyInventory(declared).length);
  }
  for (const declared of [null, [], { ...inventory(), secret: 'private-value' },
    { ...inventory(), production: { ...inventory().production, authOrigins: ['https://user:private-value@auth.production-unit.dev'] } },
    { ...inventory(), testMail: { ...inventory().testMail, captureOnlyAcknowledgement: '' } }]) {
    const errors = validateTopologyInventory(declared);
    assert.ok(errors.length); assert.ok(!errors.join('\n').includes('private-value'));
  }
});
test('valid service origins can use private network addresses; no external connection is required', () => {
  assert.equal(inspect({ QUOTE_SERVICE_URL: 'http://10.12.0.3:4001' }).configurationValid, true);
});
test('rejects legacy keys for another Supabase project and accepts matching role/project declarations', () => {
  const declared = { ...settings(), supabaseUrl: 'https://stagingref.supabase.co', supabaseAnonKey: jwt('anon', 'stagingref') };
  const environment = { ...backend(), SUPABASE_URL: declared.supabaseUrl, SUPABASE_ANON_KEY: declared.supabaseAnonKey,
    SUPABASE_SERVICE_ROLE_KEY: jwt('service_role', 'stagingref') };
  assert.equal(inspectStagingTopology(declared, environment, inventory()).configurationValid, true);
  environment.SUPABASE_SERVICE_ROLE_KEY = jwt('service_role', 'productionref');
  assert.equal(inspectStagingTopology(declared, environment, inventory()).configurationValid, false);
});
test('fingerprint changes with target database/port/vhost, but never incorporates private credentials', () => {
  const original = inspect({}).topologyConfigurationSha256;
  for (const values of [
    { DATABASE_URL: backend().DATABASE_URL.replace('private-database-password', 'rotated-private-secret') },
    { RABBITMQ_URL: backend().RABBITMQ_URL.replace('private-broker-password', 'rotated-private-secret') },
    { SUPABASE_SERVICE_ROLE_KEY: `sb_secret_${'z'.repeat(32)}` },
  ]) assert.equal(inspect(values).topologyConfigurationSha256, original);
  for (const values of [
    { DATABASE_URL: backend().DATABASE_URL.replace('/bauplan_staging', '/different_staging') },
    { DATABASE_URL: backend().DATABASE_URL.replace(':5432/', ':6543/') },
    { RABBITMQ_URL: backend().RABBITMQ_URL.replace('/bauplan_staging', '/other_staging') },
  ]) assert.notEqual(inspect(values).topologyConfigurationSha256, original);
});
test('dotenv parsing stays local, preserves quoted values and never changes process environment', () => {
  const before = process.env.CF_TEST_SECRET;
  const parsed = parseBackendEnvironment('# comment\r\nCF_TEST_SECRET="private#value"\r\nNODE_ENV=production\r\n');
  assert.equal(parsed.CF_TEST_SECRET, 'private#value');
  assert.equal(parsed.NODE_ENV, 'production'); assert.equal(process.env.CF_TEST_SECRET, before);
});
for (const source of ['TOKEN=private-value\nTOKEN=other', 'SECRET="private-value', 'SECRET="private\nvalue"',
  'SECRET=${PRIVATE_VALUE}', 'SECRET=$(private-value)', 'private-value', 'x'.repeat(65537), 'SECRET=private\u0000value']) {
  test(`refuses ambiguous dotenv input (${source.length} bytes) without echoing secrets`, () => {
    assert.throws(() => parseBackendEnvironment(source), error => !error.message.includes('private-value'));
  });
}

test('hosting profile fails closed for new routes, bindings, custom build commands or output escapes', async () => {
  const config = JSON.parse(await readFile(path.join(infrastructureDirectory, 'wrangler.lab.jsonc'), 'utf8'));
  assert.deepEqual(validateHostingConfiguration(config, 'lab'), []);
  for (const changed of [
    { ...config, workers_dev: true }, { ...config, routes: ['app.bauplanbuddy.de/*'] },
    { ...config, vars: { private: 'private-value' } }, { ...config, env: {} },
    { ...config, build: { command: 'private-value' } }, { ...config, account_id: 'private-value' },
    { ...config, assets: { ...config.assets, directory: '../../dist' } },
    { ...config, assets: { ...config.assets, binding: 'ASSETS' } },
  ]) {
    const errors = validateHostingConfiguration(changed, 'lab');
    assert.ok(errors.length); assert.ok(!errors.join('\n').includes('private-value'));
  }
  assert.equal(validateHostingConfiguration(config, 'staging').length, 1);
  assert.match(await hostingConfigurationFingerprint('lab'), /^[a-f0-9]{64}$/);
});

async function withFixture(callback) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'bauplan-cf-topology-test-'));
  const owned = await realpath(directory);
  try {
    for (const file of ['prepare.mjs', 'staging.mjs', 'topology.mjs', 'wrangler.jsonc', 'wrangler.lab.jsonc']) {
      await copyFile(path.join(infrastructureDirectory, file), path.join(directory, file));
    }
    await writeFile(path.join(directory, 'staging.public.local.json'), JSON.stringify(settings()));
    await callback(directory);
  } finally {
    assert.equal(await realpath(directory), owned);
    assert.ok(path.basename(directory).startsWith('bauplan-cf-topology-test-'));
    await rm(directory, { recursive: true });
  }
}
const run = (directory, command, target = 'staging') => spawnSync(process.execPath,
  [path.join(directory, 'prepare.mjs'), command, target], { cwd: directory, encoding: 'utf8', windowsHide: true,
    env: { ...process.env, APP_URL: 'https://app.bauplanbuddy.de', VITE_DATABASE_URL: 'private-value' } });

test('all staging CLI paths require the private explicit backend export and inventory before build/upload', async () => {
  await withFixture(async directory => {
    for (const command of ['check', 'build', 'check-artifact']) {
      const result = run(directory, command);
      assert.equal(result.status, 1); assert.ok(result.stderr.includes('staging.topology.local.json'));
      assert.ok(!result.stderr.includes('private-value'));
    }
    await writeFile(path.join(directory, 'staging.topology.local.json'), JSON.stringify(inventory()));
    const missing = run(directory, 'check'); assert.equal(missing.status, 1);
    assert.ok(missing.stderr.includes('backend.staging.local.env'));
    await writeFile(path.join(directory, 'backend.staging.local.env'), Object.entries(backend()).map(([key, value]) => `${key}=${value}`).join('\n'));
    const result = run(directory, 'check');
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).topology.configurationValid, true);
    for (const secret of [privateKey, 'private-database-password', 'private-broker-password']) assert.ok(!result.stdout.includes(secret));
  });
});
test('artifact verification rejects Wrangler config edits even when asset bytes and frontend config match', async () => {
  await withFixture(async directory => {
    const output = path.join(directory, '.build', 'lab'); await mkdir(output, { recursive: true });
    await writeFile(path.join(output, 'index.html'), '<html>synthetic fixture</html>');
    const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
    const report = { target: 'lab', artifact: await artifactFingerprint(output), configurationSha256: digest(labSettings()),
      frontendEnvironmentSha256: digest(frontendEnvironment(labSettings(), 'lab')),
      wranglerConfigurationSha256: createHash('sha256').update(await readFile(path.join(directory, 'wrangler.lab.jsonc'))).digest('hex'),
      topologyConfigurationSha256: null };
    await writeFile(path.join(directory, '.build', 'lab-report.json'), JSON.stringify(report));
    assert.equal(run(directory, 'check-artifact', 'lab').status, 0);
    const filename = path.join(directory, 'wrangler.lab.jsonc');
    const config = JSON.parse(await readFile(filename, 'utf8'));
    config.observability.traces.head_sampling_rate = 0.02;
    await writeFile(filename, JSON.stringify(config));
    const result = run(directory, 'check-artifact', 'lab');
    assert.equal(result.status, 1); assert.ok(result.stderr.includes('neu bauen'));
  });
});

test('staging artifact check revalidates backend configuration and detects changed database targets', async () => {
  await withFixture(async directory => {
    const output = path.join(directory, '.build', 'staging'); await mkdir(output, { recursive: true });
    await writeFile(path.join(output, 'index.html'), '<html>synthetic fixture</html>');
    await writeFile(path.join(directory, 'staging.topology.local.json'), JSON.stringify(inventory()));
    const filename = path.join(directory, 'backend.staging.local.env');
    const exportEnvironment = environment => Object.entries(environment).map(([key, value]) => `${key}=${value}`).join('\n');
    await writeFile(filename, exportEnvironment(backend()));
    const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
    const report = { target: 'staging', artifact: await artifactFingerprint(output), configurationSha256: digest(settings()),
      frontendEnvironmentSha256: digest(frontendEnvironment(settings(), 'staging')),
      wranglerConfigurationSha256: createHash('sha256').update(await readFile(path.join(directory, 'wrangler.jsonc'))).digest('hex'),
      topologyConfigurationSha256: inspect({}).topologyConfigurationSha256 };
    await writeFile(path.join(directory, '.build', 'staging-report.json'), JSON.stringify(report));
    assert.equal(run(directory, 'check-artifact').status, 0);
    await writeFile(filename, exportEnvironment({ ...backend(), DATABASE_URL: backend().DATABASE_URL.replace('/bauplan_staging', '/different_staging') }));
    const changed = run(directory, 'check-artifact');
    assert.equal(changed.status, 1); assert.ok(changed.stderr.includes('neu bauen'));
    await writeFile(filename, exportEnvironment({ ...backend(), QUOTE_SMTP_HOST: 'mail.production-unit.dev' }));
    const unsafe = run(directory, 'check-artifact');
    assert.equal(unsafe.status, 1); assert.ok(unsafe.stderr.includes('QUOTE_SMTP_HOST'));
    assert.ok(!unsafe.stderr.includes('private-database-password'));
  });
});

for (const filename of ['backend.staging.local.env', 'staging.topology.local.json', 'backend.staging.example.env']) {
  test(`refuses accidental public exposure of ${filename}`, async () => {
    await withFixture(async directory => {
      const output = path.join(directory, '.build', 'lab'); await mkdir(output, { recursive: true });
      await writeFile(path.join(output, filename), 'synthetic fixture, not a real credential');
      await assert.rejects(artifactFingerprint(output), /Nichtöffentliche Datei/);
    });
  });
}
