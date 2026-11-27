import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const { createAuditAnchorStore, normalizeSnapshot } = require("../electron/audit-anchor.cjs");

function createTestEncryption(available = true) {
  return {
    isEncryptionAvailable: () => available,
    encryptString: (value: string) => Buffer.from(`protected:${value}`, "utf8"),
    decryptString: (value: Buffer) => {
      const text = value.toString("utf8");
      if (!text.startsWith("protected:")) throw new Error("invalid ciphertext");
      return text.slice("protected:".length);
    },
  };
}

describe("protected desktop audit anchor", () => {
  let directory: string;
  let filePath: string;

  beforeEach(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), "bauplan-audit-anchor-"));
    filePath = path.join(directory, "invoice-audit-anchor.bin");
  });

  afterEach(async () => {
    await fs.rm(directory, { recursive: true, force: true });
  });

  it("validates empty, legacy and SHA-256 journal snapshots", () => {
    expect(normalizeSnapshot({ entryCount: 0, headHash: null })).toEqual({
      entryCount: 0,
      headHash: null,
    });
    expect(normalizeSnapshot({ entryCount: 1, headHash: "fnv1a-deadbeef" })).toEqual({
      entryCount: 1,
      headHash: "fnv1a-deadbeef",
    });
    expect(
      normalizeSnapshot({ entryCount: 1, headHash: `sha256-v2-${"a".repeat(64)}` }),
    ).not.toBeNull();
    expect(normalizeSnapshot({ entryCount: 0, headHash: "fnv1a-deadbeef" })).toBeNull();
  });

  it("initializes once and detects a replaced journal", async () => {
    const store = createAuditAnchorStore({ filePath, encryption: createTestEncryption() });
    const first = { entryCount: 1, headHash: `sha256-v2-${"1".repeat(64)}` };
    const changed = { entryCount: 1, headHash: `sha256-v2-${"2".repeat(64)}` };

    await expect(store.inspect(first)).resolves.toMatchObject({ status: "uninitialized" });
    await expect(store.initialize(first)).resolves.toMatchObject({ status: "initialized" });
    await expect(store.inspect(first)).resolves.toMatchObject({ status: "match" });
    await expect(store.inspect(changed)).resolves.toMatchObject({ status: "mismatch" });
    await expect(store.initialize(changed)).resolves.toMatchObject({ status: "mismatch" });
  });

  it("only advances from the protected current head", async () => {
    const store = createAuditAnchorStore({ filePath, encryption: createTestEncryption() });
    const first = { entryCount: 1, headHash: "fnv1a-deadbeef" };
    const second = { entryCount: 2, headHash: `sha256-v2-${"3".repeat(64)}` };
    await store.initialize(first);

    await expect(store.advance(first, second)).resolves.toMatchObject({ status: "advanced" });
    await expect(store.advance(first, second)).resolves.toMatchObject({
      ok: false,
      reason: "anchor_conflict",
    });
    await expect(store.advance(second, second)).resolves.toMatchObject({
      ok: false,
      reason: "non_monotonic_snapshot",
    });
  });

  it("allows an explicit restore replacement but never plaintext fallback", async () => {
    const first = { entryCount: 4, headHash: `sha256-v2-${"4".repeat(64)}` };
    const restored = { entryCount: 2, headHash: `sha256-v2-${"5".repeat(64)}` };
    const store = createAuditAnchorStore({ filePath, encryption: createTestEncryption() });
    await store.initialize(first);
    await expect(store.replaceForRestore(first, restored)).resolves.toMatchObject({
      status: "replaced",
    });

    const unavailable = createAuditAnchorStore({
      filePath: path.join(directory, "unavailable.bin"),
      encryption: createTestEncryption(false),
    });
    await expect(unavailable.initialize(first)).resolves.toEqual({
      ok: false,
      reason: "encryption_unavailable",
    });
    await expect(fs.stat(path.join(directory, "unavailable.bin"))).rejects.toThrow();
  });

  it("recovers only from a real mismatch without exposing the protected head", async () => {
    const protectedSnapshot = {
      entryCount: 3,
      headHash: `sha256-v2-${"6".repeat(64)}`,
    };
    const changedLocalSnapshot = {
      entryCount: 2,
      headHash: `sha256-v2-${"7".repeat(64)}`,
    };
    const restoredSnapshot = {
      entryCount: 4,
      headHash: `sha256-v2-${"8".repeat(64)}`,
    };
    const store = createAuditAnchorStore({ filePath, encryption: createTestEncryption() });
    await store.initialize(protectedSnapshot);

    const mismatch = await store.inspect(changedLocalSnapshot);
    expect(mismatch).toMatchObject({ ok: true, status: "mismatch" });
    expect(mismatch).not.toHaveProperty("stored");
    await expect(
      store.recoverForRestore(protectedSnapshot, restoredSnapshot),
    ).resolves.toMatchObject({
      ok: false,
      reason: "anchor_not_in_conflict",
    });
    await expect(
      store.recoverForRestore(changedLocalSnapshot, restoredSnapshot),
    ).resolves.toMatchObject({ ok: true, status: "recovered" });
    await expect(store.inspect(restoredSnapshot)).resolves.toMatchObject({
      status: "match",
    });
  });
});
