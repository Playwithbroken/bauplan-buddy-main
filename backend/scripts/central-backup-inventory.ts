import { lstat, opendir, realpath } from 'node:fs/promises';
import { resolve } from 'node:path';
import { MAX_MANAGED_BACKUP_ENVELOPE_BYTES } from './central-backup-managed-envelope';

export const MAX_BACKUP_INVENTORY_ENTRIES = 1000;
const OLD_PENDING_MS = 24 * 60 * 60 * 1000;
const ARCHIVE_NAME = /^[a-z0-9][a-z0-9_-]{0,95}\.bpcb$/;
const PENDING_NAME = /^\.pending-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

type EntryKind = 'archive-candidate' | 'pending-recent' | 'pending-old' | 'invalid-archive-size'
  | 'unexpected' | 'non-regular' | 'disappeared' | 'future-timestamp';
export interface BackupInventoryEntry {
  filename: string;
  kind: EntryKind;
  byteSize?: string;
  modifiedAt?: string;
}

// Metadata-only snapshot of an operator-selected trusted directory. Never read
// contents, follow entry symlinks, recurse, decrypt, or remove anything. Age is
// advisory, NOT proof that a pending file is orphaned or safe to delete.
export async function inspectBackupDirectory(directory: string, nowMs = Date.now()) {
  if (!Number.isFinite(nowMs) || !Number.isFinite(new Date(nowMs).getTime())) throw new Error('backup_inventory_clock_invalid');
  const root = await realpath(directory);
  const entries: BackupInventoryEntry[] = [];
  const handle = await opendir(root);
  for await (const entry of handle) {
    if (entries.length >= MAX_BACKUP_INVENTORY_ENTRIES) throw new Error('backup_inventory_limit_exceeded');
    let stat;
    try { stat = await lstat(resolve(root, entry.name), { bigint: true }); }
    catch (error: any) {
      if (error.code !== 'ENOENT') throw error;
      entries.push({ filename: entry.name, kind: 'disappeared' });
      continue;
    }
    const modifiedMs = Number(stat.mtimeMs);
    let kind: EntryKind;
    if (!stat.isFile() || stat.isSymbolicLink()) kind = 'non-regular';
    else if (PENDING_NAME.test(entry.name)) {
      kind = modifiedMs > nowMs ? 'future-timestamp' : nowMs - modifiedMs >= OLD_PENDING_MS ? 'pending-old' : 'pending-recent';
    } else if (ARCHIVE_NAME.test(entry.name)) {
      // Metadata does not identify v1/v2. Use the largest supported envelope;
      // actual format-specific bounds are checked during authenticated reading.
      kind = stat.size >= 34n && stat.size <= BigInt(MAX_MANAGED_BACKUP_ENVELOPE_BYTES) ? 'archive-candidate' : 'invalid-archive-size';
    } else kind = 'unexpected';
    entries.push({ filename: entry.name, kind, byteSize: stat.size.toString(), modifiedAt: new Date(modifiedMs).toISOString() });
  }
  entries.sort((a, b) => a.filename < b.filename ? -1 : a.filename > b.filename ? 1 : 0);
  return {
    scope: 'metadata-only' as const,
    authenticationVerified: false as const,
    archiveCandidates: entries.filter(entry => entry.kind === 'archive-candidate').length,
    attentionEntries: entries.filter(entry => entry.kind !== 'archive-candidate').length,
    entries,
  };
}
