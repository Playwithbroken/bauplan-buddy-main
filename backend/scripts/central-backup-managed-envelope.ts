import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import { MAX_BACKUP_ARCHIVE_BYTES } from './central-backup-envelope';

const HEADER = Buffer.from([0x42, 0x50, 0x43, 0x42, 2]);
const FIXED_BYTES = 9;
const MAX_METADATA_BYTES = 12288;
const MAX_WRAPPED_KEY_BYTES = 6144;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const KEY_ID = /^[A-Za-z0-9._:/-]{1,2048}$/;
export const MAX_MANAGED_BACKUP_ENVELOPE_BYTES = MAX_BACKUP_ARCHIVE_BYTES + MAX_METADATA_BYTES + FIXED_BYTES + 28;

export interface BackupKeyContext {
  purpose: 'bauplan-central-backup';
  format: 'bpcb-v2';
  deploymentId: string;
  backupId: string;
}
export interface BackupKeyPolicy {
  deploymentId: string;
  allowedKeyIds: ReadonlySet<string>;
}
// Provider transfers ownership of returned plaintext buffers. The caller wipes
// them. Implementations must enforce context and key identity, never cache keys.
// No real AWS adapter/credentials/default provider is configured by this module.
export interface BackupKeyProvider {
  generateDataKey(keyId: string, context: BackupKeyContext): Promise<{ keyId: string; plaintextKey: Buffer; wrappedKey: Buffer }>;
  unwrapDataKey(keyId: string, wrappedKey: Buffer, context: BackupKeyContext): Promise<{ keyId: string; plaintextKey: Buffer }>;
}

interface Metadata { keyId: string; deploymentId: string; backupId: string; wrappedKey: string }
export function copyBackupKeyPolicy(policy: BackupKeyPolicy): BackupKeyPolicy {
  if (!policy || !UUID.test(policy.deploymentId) || !(policy.allowedKeyIds instanceof Set)
    || !policy.allowedKeyIds.size || policy.allowedKeyIds.size > 100
    || [...policy.allowedKeyIds].some(id => typeof id !== 'string' || !KEY_ID.test(id))) throw new Error('backup_key_policy_invalid');
  return { deploymentId: policy.deploymentId, allowedKeyIds: new Set(policy.allowedKeyIds) };
}
function context(metadata: Pick<Metadata, 'deploymentId' | 'backupId'>): BackupKeyContext {
  return { purpose: 'bauplan-central-backup', format: 'bpcb-v2', deploymentId: metadata.deploymentId, backupId: metadata.backupId };
}
function metadataBytes(metadata: Metadata) { return Buffer.from(JSON.stringify({ keyId: metadata.keyId, deploymentId: metadata.deploymentId, backupId: metadata.backupId, wrappedKey: metadata.wrappedKey })); }
function parseMetadata(bytes: Buffer): Metadata {
  try {
    const value = JSON.parse(bytes.toString('utf8'));
    if (!value || Array.isArray(value) || Object.keys(value).length !== 4 || typeof value.keyId !== 'string' || !KEY_ID.test(value.keyId)
      || typeof value.deploymentId !== 'string' || !UUID.test(value.deploymentId) || typeof value.backupId !== 'string' || !UUID.test(value.backupId)
      || typeof value.wrappedKey !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(value.wrappedKey)) throw new Error();
    const wrapped = Buffer.from(value.wrappedKey, 'base64');
    if (!wrapped.length || wrapped.length > MAX_WRAPPED_KEY_BYTES || wrapped.toString('base64') !== value.wrappedKey
      || !metadataBytes(value).equals(bytes)) throw new Error();
    return value;
  } catch { throw new Error('backup_managed_metadata_invalid'); }
}

export async function encryptManagedBackupArchive(archive: Buffer, provider: BackupKeyProvider, activeKeyId: string, policy: BackupKeyPolicy): Promise<Buffer> {
  const trusted = copyBackupKeyPolicy(policy);
  if (!trusted.allowedKeyIds.has(activeKeyId)) throw new Error('backup_key_not_allowed');
  if (!Buffer.isBuffer(archive) || !archive.length || archive.length > MAX_BACKUP_ARCHIVE_BYTES) throw new Error('backup_archive_size_invalid');
  const original = Buffer.from(archive);
  let dataKey: Buffer | undefined;
  try {
    const identity = { deploymentId: trusted.deploymentId, backupId: randomUUID() };
    let generated;
    try { generated = await provider.generateDataKey(activeKeyId, context(identity)); }
    catch { throw new Error('backup_key_provider_unavailable'); }
    dataKey = generated?.plaintextKey;
    if (generated?.keyId !== activeKeyId || !Buffer.isBuffer(dataKey) || dataKey.length !== 32
      || !Buffer.isBuffer(generated.wrappedKey) || !generated.wrappedKey.length || generated.wrappedKey.length > MAX_WRAPPED_KEY_BYTES
      || generated.wrappedKey.includes(dataKey)) throw new Error('backup_key_provider_response_invalid');
    const metadata = metadataBytes({ ...identity, keyId: activeKeyId, wrappedKey: generated.wrappedKey.toString('base64') });
    if (metadata.length > MAX_METADATA_BYTES) throw new Error('backup_managed_metadata_invalid');
    const length = Buffer.alloc(4); length.writeUInt32BE(metadata.length);
    const aad = Buffer.concat([HEADER, length, metadata]);
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', dataKey, nonce, { authTagLength: 16 });
    cipher.setAAD(aad);
    const ciphertext = Buffer.concat([cipher.update(original), cipher.final()]);
    return Buffer.concat([aad, nonce, cipher.getAuthTag(), ciphertext]);
  } finally { if (Buffer.isBuffer(dataKey)) dataKey.fill(0); original.fill(0); }
}

export async function decryptManagedBackupArchive(envelope: Buffer, provider: BackupKeyProvider, policy: BackupKeyPolicy): Promise<Buffer> {
  const trusted = copyBackupKeyPolicy(policy);
  if (!Buffer.isBuffer(envelope) || envelope.length < FIXED_BYTES + 29 || envelope.length > MAX_MANAGED_BACKUP_ENVELOPE_BYTES) throw new Error('backup_envelope_size_invalid');
  // Stable copy before asynchronous provider call; caller cannot change AAD/data meanwhile.
  const stable = Buffer.from(envelope);
  if (!stable.subarray(0, 5).equals(HEADER)) throw new Error('backup_envelope_format_unsupported');
  const metadataLength = stable.readUInt32BE(5);
  const offset = FIXED_BYTES + metadataLength;
  if (!metadataLength || metadataLength > MAX_METADATA_BYTES || stable.length <= offset + 28
    || stable.length - offset - 28 > MAX_BACKUP_ARCHIVE_BYTES) throw new Error('backup_envelope_size_invalid');
  const metadata = parseMetadata(stable.subarray(FIXED_BYTES, offset));
  if (metadata.deploymentId !== trusted.deploymentId) throw new Error('backup_deployment_mismatch');
  if (!trusted.allowedKeyIds.has(metadata.keyId)) throw new Error('backup_key_not_allowed');
  let dataKey: Buffer | undefined;
  let partial: Buffer | undefined;
  let final: Buffer | undefined;
  try {
    let recovered;
    try { recovered = await provider.unwrapDataKey(metadata.keyId, Buffer.from(metadata.wrappedKey, 'base64'), context(metadata)); }
    catch { throw new Error('backup_key_unwrap_failed'); }
    dataKey = recovered?.plaintextKey;
    if (recovered?.keyId !== metadata.keyId || !Buffer.isBuffer(dataKey) || dataKey.length !== 32) throw new Error('backup_key_provider_response_invalid');
    try {
      const decipher = createDecipheriv('aes-256-gcm', dataKey, stable.subarray(offset, offset + 12), { authTagLength: 16 });
      decipher.setAAD(stable.subarray(0, offset));
      decipher.setAuthTag(stable.subarray(offset + 12, offset + 28));
      partial = decipher.update(stable.subarray(offset + 28));
      final = decipher.final();
      return Buffer.concat([partial, final]);
    } catch { throw new Error('backup_authentication_failed'); }
  } finally {
    if (Buffer.isBuffer(dataKey)) dataKey.fill(0);
    partial?.fill(0); final?.fill(0);
  }
}
