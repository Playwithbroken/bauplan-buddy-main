const fs = require("fs/promises");
const path = require("path");

const ANCHOR_VERSION = 1;
const MAX_ANCHOR_FILE_BYTES = 16 * 1024;
const HASH_PATTERN = /^(?:sha256-v2-[a-f0-9]{64}|fnv1a-[a-f0-9]{8})$/;

function normalizeSnapshot(value) {
  if (!value || typeof value !== "object") return null;
  const entryCount = value.entryCount;
  const headHash = value.headHash;
  if (!Number.isSafeInteger(entryCount) || entryCount < 0) return null;
  if (entryCount === 0 && (headHash === null || headHash === undefined || headHash === "")) {
    return { entryCount: 0, headHash: null };
  }
  if (entryCount > 0 && typeof headHash === "string" && HASH_PATTERN.test(headHash)) {
    return { entryCount, headHash };
  }
  return null;
}

function snapshotsEqual(left, right) {
  return (
    left.entryCount === right.entryCount && left.headHash === right.headHash
  );
}

function createAuditAnchorStore({ filePath, encryption }) {
  if (!path.isAbsolute(filePath)) {
    throw new Error("Audit anchor path must be absolute");
  }

  const encryptionAvailable = () =>
    Boolean(
      encryption &&
        typeof encryption.isEncryptionAvailable === "function" &&
        encryption.isEncryptionAvailable(),
    );

  async function readStoredAnchor() {
    if (!encryptionAvailable()) {
      return { ok: false, reason: "encryption_unavailable" };
    }
    try {
      const stat = await fs.lstat(filePath);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_ANCHOR_FILE_BYTES) {
        return { ok: false, reason: "invalid_anchor_file" };
      }
      const encrypted = await fs.readFile(filePath);
      const decrypted = encryption.decryptString(encrypted);
      const parsed = JSON.parse(decrypted);
      const snapshot = normalizeSnapshot(parsed?.snapshot);
      if (parsed?.version !== ANCHOR_VERSION || !snapshot) {
        return { ok: false, reason: "invalid_anchor_data" };
      }
      return { ok: true, snapshot, updatedAt: parsed.updatedAt };
    } catch (error) {
      if (error?.code === "ENOENT") return { ok: true, snapshot: null };
      return { ok: false, reason: "anchor_read_failed" };
    }
  }

  async function writeStoredAnchor(snapshot) {
    if (!encryptionAvailable()) {
      return { ok: false, reason: "encryption_unavailable" };
    }
    const payload = JSON.stringify({
      version: ANCHOR_VERSION,
      updatedAt: new Date().toISOString(),
      snapshot,
    });
    const encrypted = encryption.encryptString(payload);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const temporaryPath = `${filePath}.${process.pid}.tmp`;
    try {
      await fs.writeFile(temporaryPath, encrypted, { flag: "wx", mode: 0o600 });
      await fs.rename(temporaryPath, filePath);
    } catch (error) {
      await fs.rm(temporaryPath, { force: true }).catch(() => undefined);
      return { ok: false, reason: "anchor_write_failed" };
    }
    return { ok: true, snapshot };
  }

  return {
    async inspect(candidateValue) {
      const candidate = normalizeSnapshot(candidateValue);
      if (!candidate) return { ok: false, reason: "invalid_snapshot" };
      const stored = await readStoredAnchor();
      if (!stored.ok) return stored;
      if (!stored.snapshot) {
        return { ok: true, status: "uninitialized", candidate };
      }
      return {
        ok: true,
        status: snapshotsEqual(stored.snapshot, candidate) ? "match" : "mismatch",
        candidate,
      };
    },

    async initialize(candidateValue) {
      const candidate = normalizeSnapshot(candidateValue);
      if (!candidate) return { ok: false, reason: "invalid_snapshot" };
      const stored = await readStoredAnchor();
      if (!stored.ok) return stored;
      if (stored.snapshot) {
        return {
          ok: true,
          status: snapshotsEqual(stored.snapshot, candidate) ? "match" : "mismatch",
        };
      }
      const written = await writeStoredAnchor(candidate);
      return written.ok ? { ...written, status: "initialized" } : written;
    },

    async advance(previousValue, nextValue) {
      const previous = normalizeSnapshot(previousValue);
      const next = normalizeSnapshot(nextValue);
      if (!previous || !next) return { ok: false, reason: "invalid_snapshot" };
      if (next.entryCount <= previous.entryCount) {
        return { ok: false, reason: "non_monotonic_snapshot" };
      }
      const stored = await readStoredAnchor();
      if (!stored.ok) return stored;
      if (!stored.snapshot || !snapshotsEqual(stored.snapshot, previous)) {
        return { ok: false, reason: "anchor_conflict" };
      }
      const written = await writeStoredAnchor(next);
      return written.ok ? { ...written, status: "advanced" } : written;
    },

    async replaceForRestore(previousValue, nextValue) {
      const previous = normalizeSnapshot(previousValue);
      const next = normalizeSnapshot(nextValue);
      if (!previous || !next) return { ok: false, reason: "invalid_snapshot" };
      const stored = await readStoredAnchor();
      if (!stored.ok) return stored;
      if (!stored.snapshot || !snapshotsEqual(stored.snapshot, previous)) {
        return { ok: false, reason: "anchor_conflict" };
      }
      const written = await writeStoredAnchor(next);
      return written.ok ? { ...written, status: "replaced" } : written;
    },

    async recoverForRestore(currentValue, nextValue) {
      const current = normalizeSnapshot(currentValue);
      const next = normalizeSnapshot(nextValue);
      if (!current || !next) return { ok: false, reason: "invalid_snapshot" };
      const stored = await readStoredAnchor();
      if (!stored.ok) return stored;
      if (!stored.snapshot) {
        return { ok: false, reason: "anchor_not_initialized" };
      }
      if (snapshotsEqual(stored.snapshot, current)) {
        return { ok: false, reason: "anchor_not_in_conflict" };
      }
      const written = await writeStoredAnchor(next);
      return written.ok ? { ...written, status: "recovered" } : written;
    },
  };
}

module.exports = {
  ANCHOR_VERSION,
  createAuditAnchorStore,
  normalizeSnapshot,
  snapshotsEqual,
};
