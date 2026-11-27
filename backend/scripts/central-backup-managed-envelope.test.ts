import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { encryptBackupArchive, MAX_BACKUP_ARCHIVE_BYTES } from './central-backup-envelope';
import {
  encryptManagedBackupArchive, decryptManagedBackupArchive, MAX_MANAGED_BACKUP_ENVELOPE_BYTES,
  type BackupKeyPolicy, type BackupKeyProvider,
} from './central-backup-managed-envelope';
import { laboratoryKeyProvider } from './central-backup-key-provider.fixture';

const deploymentId = '11111111-1111-4111-8111-111111111111';
const keyId = 'lab-key-old';
const newKeyId = 'lab-key-new';
const policy = (): BackupKeyPolicy => ({ deploymentId, allowedKeyIds: new Set([keyId, newKeyId]) });
const archive = Buffer.from('Synthetic private original, binary bytes \u0000\u00ff');
function metadata(envelope: Buffer) { return JSON.parse(envelope.subarray(9, 9 + envelope.readUInt32BE(5)).toString()); }
function replaceMetadata(envelope: Buffer, change: (value: any) => any) {
  return replaceRawMetadata(envelope, JSON.stringify(change(metadata(envelope))));
}
function replaceRawMetadata(envelope: Buffer, text: string) {
  const bytes = Buffer.from(text); const length = Buffer.alloc(4); length.writeUInt32BE(bytes.length);
  return Buffer.concat([envelope.subarray(0, 5), length, bytes, envelope.subarray(9 + envelope.readUInt32BE(5))]);
}
async function fixture(run: (roots: Map<string, Buffer>, provider: BackupKeyProvider) => Promise<void>) {
  const roots = new Map([[keyId, randomBytes(32)], [newKeyId, randomBytes(32)]]);
  const lab = laboratoryKeyProvider(roots);
  try { await run(roots, lab.provider); }
  finally { lab.dispose(); for (const root of roots.values()) root.fill(0); }
}

test('fresh provider recovers wrapped data key without retaining the writer plaintext key', () => fixture(async (roots, provider) => {
  let generatedKey: Buffer | undefined;
  const writer: BackupKeyProvider = { ...provider, async generateDataKey(...args) {
    const result = await provider.generateDataKey(...args); generatedKey = result.plaintextKey; return result;
  } };
  const encrypted = await encryptManagedBackupArchive(archive, writer, keyId, policy());
  assert(generatedKey?.equals(Buffer.alloc(32)), 'Transferred plaintext data key must be wiped');
  assert(!encrypted.includes(archive));
  const reader = laboratoryKeyProvider(roots);
  try { assert.deepEqual(await decryptManagedBackupArchive(encrypted, reader.provider, policy()), archive); }
  finally { reader.dispose(); }
}));

test('each archive gets a fresh wrapped key/backup ID; caller input and root keys remain unchanged', () => fixture(async (roots, provider) => {
  const input = Buffer.from(archive); const rootBefore = Buffer.from(roots.get(keyId)!);
  const first = await encryptManagedBackupArchive(input, provider, keyId, policy());
  const second = await encryptManagedBackupArchive(input, provider, keyId, policy());
  assert(!first.equals(second));
  assert.notEqual(metadata(first).wrappedKey, metadata(second).wrappedKey);
  assert.notEqual(metadata(first).backupId, metadata(second).backupId);
  assert.deepEqual(input, archive); assert.deepEqual(roots.get(keyId), rootBefore);
}));

test('unapproved key IDs and wrong deployment are refused before key-provider calls', () => fixture(async (_roots, provider) => {
  const encrypted = await encryptManagedBackupArchive(archive, provider, keyId, policy());
  let calls = 0;
  const guarded: BackupKeyProvider = {
    async generateDataKey() { calls++; throw new Error('unexpected'); },
    async unwrapDataKey() { calls++; throw new Error('unexpected'); },
  };
  await assert.rejects(encryptManagedBackupArchive(archive, guarded, 'unapproved', policy()), /backup_key_not_allowed/);
  await assert.rejects(decryptManagedBackupArchive(replaceMetadata(encrypted, value => ({ ...value, keyId: 'unapproved' })), guarded, policy()), /backup_key_not_allowed/);
  await assert.rejects(decryptManagedBackupArchive(encrypted, guarded, { ...policy(), deploymentId: '22222222-2222-4222-8222-222222222222' }), /backup_deployment_mismatch/);
  assert.equal(calls, 0);
}));

test('nonce/tag/ciphertext manipulation fails authentication; wrapped-key/context changes fail unwrap', () => fixture(async (_roots, provider) => {
  const encrypted = await encryptManagedBackupArchive(archive, provider, keyId, policy());
  const offset = 9 + encrypted.readUInt32BE(5);
  for (const position of [offset, offset + 12, encrypted.length - 1]) {
    const altered = Buffer.from(encrypted); altered[position] ^= 1;
    await assert.rejects(decryptManagedBackupArchive(altered, provider, policy()), /backup_authentication_failed/);
  }
  for (const changed of [
    replaceMetadata(encrypted, value => ({ ...value, backupId: '33333333-3333-4333-8333-333333333333' })),
    replaceMetadata(encrypted, value => ({ ...value, keyId: newKeyId })),
    replaceMetadata(encrypted, value => { const wrapped = Buffer.from(value.wrappedKey, 'base64'); wrapped[59] ^= 1; return { ...value, wrappedKey: wrapped.toString('base64') }; }),
  ]) await assert.rejects(decryptManagedBackupArchive(changed, provider, policy()), /backup_key_unwrap_failed/);
}));

test('AAD authenticates metadata even when a faulty provider ignores the context', async () => {
  const dataKey = randomBytes(32);
  const provider: BackupKeyProvider = {
    async generateDataKey(id) { return { keyId: id, plaintextKey: Buffer.from(dataKey), wrappedKey: Buffer.alloc(60, 1) }; },
    async unwrapDataKey(id) { return { keyId: id, plaintextKey: Buffer.from(dataKey) }; },
  };
  try {
    const encrypted = await encryptManagedBackupArchive(archive, provider, keyId, policy());
    const changed = replaceMetadata(encrypted, value => ({ ...value, backupId: '33333333-3333-4333-8333-333333333333' }));
    await assert.rejects(decryptManagedBackupArchive(changed, provider, policy()), /backup_authentication_failed/);
  } finally { dataKey.fill(0); }
});

test('unknown versions, truncated envelopes and malicious lengths fail closed; no v1 fallback', () => fixture(async (_roots, provider) => {
  const encrypted = await encryptManagedBackupArchive(archive, provider, keyId, policy());
  const version = Buffer.from(encrypted); version[4] = 99;
  await assert.rejects(decryptManagedBackupArchive(version, provider, policy()), /backup_envelope_format_unsupported/);
  await assert.rejects(decryptManagedBackupArchive(encryptBackupArchive(archive, randomBytes(32)), provider, policy()), /backup_envelope_format_unsupported/);
  for (const size of [0, 5, 9, 37]) await assert.rejects(decryptManagedBackupArchive(encrypted.subarray(0, size), provider, policy()), /backup_envelope_size_invalid/);
  for (const value of [0, 12289, 0xffffffff]) {
    const altered = Buffer.from(encrypted); altered.writeUInt32BE(value, 5);
    await assert.rejects(decryptManagedBackupArchive(altered, provider, policy()), /backup_envelope_size_invalid/);
  }
  await assert.rejects(decryptManagedBackupArchive(encrypted.subarray(0, encrypted.length - 1), provider, policy()), /backup_authentication_failed/);
}));

test('noncanonical/duplicate/unknown metadata and invalid base64 are rejected before unwrap', () => fixture(async (_roots, provider) => {
  const encrypted = await encryptManagedBackupArchive(archive, provider, keyId, policy());
  const value = metadata(encrypted);
  let calls = 0;
  const guarded: BackupKeyProvider = { ...provider, async unwrapDataKey() { calls++; throw new Error('unexpected'); } };
  for (const text of [
    JSON.stringify(value, null, 2),
    JSON.stringify({ ...value, unknown: true }),
    JSON.stringify({ ...value, wrappedKey: '###' }),
    JSON.stringify({ ...value, wrappedKey: 'AA' }),
    JSON.stringify(value).replace('{', '{"keyId":"duplicate",'),
    'null',
  ]) await assert.rejects(decryptManagedBackupArchive(replaceRawMetadata(encrypted, text), guarded, policy()), /backup_managed_metadata_invalid/);
  assert.equal(calls, 0);
}));

test('provider errors are sanitized; invalid returned keys are wiped and never persisted', () => fixture(async (_roots, provider) => {
  const unavailable: BackupKeyProvider = {
    async generateDataKey() { throw new Error('SECRET_ACCESS_KEY and private URL'); },
    async unwrapDataKey() { throw new Error('SECRET_ACCESS_KEY and private URL'); },
  };
  await assert.rejects(encryptManagedBackupArchive(archive, unavailable, keyId, policy()), /^Error: backup_key_provider_unavailable$/);
  const encrypted = await encryptManagedBackupArchive(archive, provider, keyId, policy());
  await assert.rejects(decryptManagedBackupArchive(encrypted, unavailable, policy()), /^Error: backup_key_unwrap_failed$/);
  const invalidKey = randomBytes(31);
  const invalid: BackupKeyProvider = { ...provider, async generateDataKey(id) { return { keyId: id, plaintextKey: invalidKey, wrappedKey: Buffer.alloc(60, 1) }; } };
  await assert.rejects(encryptManagedBackupArchive(archive, invalid, keyId, policy()), /backup_key_provider_response_invalid/);
  assert(invalidKey.equals(Buffer.alloc(31)));
  const plaintext = randomBytes(32);
  const leaky: BackupKeyProvider = { ...provider, async generateDataKey(id) { return { keyId: id, plaintextKey: plaintext, wrappedKey: Buffer.from(plaintext) }; } };
  await assert.rejects(encryptManagedBackupArchive(archive, leaky, keyId, policy()), /backup_key_provider_response_invalid/);
  assert(plaintext.equals(Buffer.alloc(32)));
}));

test('old archives remain readable across rotation only while their key is explicitly approved/available', () => fixture(async (roots, provider) => {
  const oldArchive = await encryptManagedBackupArchive(archive, provider, keyId, policy());
  const newArchive = await encryptManagedBackupArchive(archive, provider, newKeyId, policy());
  const fresh = laboratoryKeyProvider(roots);
  try {
    assert.deepEqual(await decryptManagedBackupArchive(oldArchive, fresh.provider, policy()), archive);
    assert.deepEqual(await decryptManagedBackupArchive(newArchive, fresh.provider, policy()), archive);
    await assert.rejects(decryptManagedBackupArchive(oldArchive, fresh.provider, { deploymentId, allowedKeyIds: new Set([newKeyId]) }), /backup_key_not_allowed/);
  } finally { fresh.dispose(); }
  const onlyNew = laboratoryKeyProvider(new Map([[newKeyId, roots.get(newKeyId)!]]));
  try { await assert.rejects(decryptManagedBackupArchive(oldArchive, onlyNew.provider, policy()), /backup_key_unwrap_failed/); }
  finally { onlyNew.dispose(); }
}));

test('asynchronous key recovery uses a stable copy of ciphertext despite caller mutation', () => fixture(async (_roots, provider) => {
  const encrypted = await encryptManagedBackupArchive(archive, provider, keyId, policy());
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const delayed: BackupKeyProvider = { ...provider, async unwrapDataKey(...args) { await gate; return provider.unwrapDataKey(...args); } };
  const reading = decryptManagedBackupArchive(encrypted, delayed, policy());
  encrypted.fill(0); release();
  assert.deepEqual(await reading, archive);
}));

test('invalid policies and archive/envelope size bounds fail before provider calls', async () => {
  let calls = 0;
  const provider: BackupKeyProvider = {
    async generateDataKey() { calls++; throw new Error('unexpected'); },
    async unwrapDataKey() { calls++; throw new Error('unexpected'); },
  };
  for (const invalid of [{ deploymentId: 'company name', allowedKeyIds: new Set([keyId]) }, { deploymentId, allowedKeyIds: new Set<string>() }]) {
    await assert.rejects(encryptManagedBackupArchive(archive, provider, keyId, invalid), /backup_key_policy_invalid/);
  }
  for (const bytes of [Buffer.alloc(0), Buffer.alloc(MAX_BACKUP_ARCHIVE_BYTES + 1)]) await assert.rejects(encryptManagedBackupArchive(bytes, provider, keyId, policy()), /backup_archive_size_invalid/);
  await assert.rejects(decryptManagedBackupArchive(Buffer.alloc(MAX_MANAGED_BACKUP_ENVELOPE_BYTES + 1), provider, policy()), /backup_envelope_size_invalid/);
  assert.equal(calls, 0);
});
