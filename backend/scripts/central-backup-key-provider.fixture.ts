// LOCAL LAB ONLY: synthetic in-memory wrapping provider. Not AWS/KMS, no storage.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { BackupKeyProvider, BackupKeyContext } from './central-backup-managed-envelope';

export function laboratoryKeyProvider(rootKeys: ReadonlyMap<string, Buffer>) {
  const roots = new Map([...rootKeys].map(([id, key]) => [id, Buffer.from(key)]));
  for (const key of roots.values()) if (key.length !== 32) throw new Error('lab_root_key_invalid');
  const aad = (keyId: string, context: BackupKeyContext) => Buffer.from(JSON.stringify({ keyId, ...context }));
  const provider: BackupKeyProvider = {
    async generateDataKey(keyId, context) {
      const root = roots.get(keyId); if (!root) throw new Error('lab_key_missing');
      const plaintextKey = randomBytes(32); const nonce = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', root, nonce); cipher.setAAD(aad(keyId, context));
      const ciphertext = Buffer.concat([cipher.update(plaintextKey), cipher.final()]);
      return { keyId, plaintextKey, wrappedKey: Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]) };
    },
    async unwrapDataKey(keyId, wrappedKey, context) {
      const root = roots.get(keyId); if (!root || wrappedKey.length !== 60) throw new Error('lab_key_missing');
      const decipher = createDecipheriv('aes-256-gcm', root, wrappedKey.subarray(0, 12));
      decipher.setAAD(aad(keyId, context)); decipher.setAuthTag(wrappedKey.subarray(12, 28));
      return { keyId, plaintextKey: Buffer.concat([decipher.update(wrappedKey.subarray(28)), decipher.final()]) };
    },
  };
  return { provider, dispose() { for (const key of roots.values()) key.fill(0); roots.clear(); } };
}
