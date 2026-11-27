const crypto = require("crypto");
const fs = require("fs");
const fsPromises = require("fs/promises");
const path = require("path");

const MAX_RUNTIME_FILES = 2_000;
const MAX_RUNTIME_BYTES = 512 * 1024 * 1024;

function computeFileSha256(filePath) {
  const hash = crypto.createHash("sha256");
  const descriptor = fs.openSync(filePath, "r");
  const buffer = Buffer.allocUnsafe(1024 * 1024);
  try {
    let bytesRead;
    do {
      bytesRead = fs.readSync(descriptor, buffer, 0, buffer.length, null);
      if (bytesRead > 0) hash.update(buffer.subarray(0, bytesRead));
    } while (bytesRead > 0);
  } finally {
    fs.closeSync(descriptor);
  }
  return hash.digest("hex");
}

function computeRuntimeTreeIntegrity(runtimeDir) {
  const root = path.resolve(runtimeDir);
  const rootStat = fs.lstatSync(root, { throwIfNoEntry: false });
  if (!rootStat?.isDirectory() || rootStat.isSymbolicLink()) {
    throw new Error("runtime_root_invalid");
  }

  const entries = [];
  const visit = (directoryPath) => {
    for (const entry of fs.readdirSync(directoryPath, { withFileTypes: true })) {
      const absolutePath = path.join(directoryPath, entry.name);
      const relativePath = path.relative(root, absolutePath).replace(/\\/g, "/");
      if (!relativePath || relativePath.startsWith("../") || path.isAbsolute(relativePath)) {
        throw new Error("runtime_path_invalid");
      }
      const stat = fs.lstatSync(absolutePath);
      if (stat.isSymbolicLink()) throw new Error("runtime_symlink_rejected");
      if (stat.isDirectory()) {
        visit(absolutePath);
        continue;
      }
      if (!stat.isFile()) throw new Error("runtime_entry_invalid");
      if (relativePath === "runtime-state.json") continue;
      entries.push({ absolutePath, relativePath, bytes: stat.size });
      if (entries.length > MAX_RUNTIME_FILES) throw new Error("runtime_file_limit_exceeded");
    }
  };
  visit(root);
  entries.sort((left, right) => left.relativePath.localeCompare(right.relativePath, "en"));

  const treeHash = crypto.createHash("sha256");
  let bytes = 0;
  for (const entry of entries) {
    bytes += entry.bytes;
    if (bytes > MAX_RUNTIME_BYTES) throw new Error("runtime_size_limit_exceeded");
    const fileSha256 = computeFileSha256(entry.absolutePath);
    treeHash.update(`${JSON.stringify([entry.relativePath, entry.bytes, fileSha256])}\n`, "utf8");
  }

  return {
    algorithm: "sha256",
    files: entries.length,
    bytes,
    sha256: treeHash.digest("hex"),
  };
}

async function computeFileSha256Async(filePath) {
  const hash = crypto.createHash("sha256");
  const stream = fs.createReadStream(filePath, { highWaterMark: 1024 * 1024 });
  for await (const chunk of stream) hash.update(chunk);
  return hash.digest("hex");
}

async function computeRuntimeTreeIntegrityAsync(runtimeDir) {
  const root = path.resolve(runtimeDir);
  const rootStat = await fsPromises.lstat(root);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) {
    throw new Error("runtime_root_invalid");
  }

  const entries = [];
  const visit = async (directoryPath) => {
    const directoryEntries = await fsPromises.readdir(directoryPath, { withFileTypes: true });
    for (const entry of directoryEntries) {
      const absolutePath = path.join(directoryPath, entry.name);
      const relativePath = path.relative(root, absolutePath).replace(/\\/g, "/");
      if (!relativePath || relativePath.startsWith("../") || path.isAbsolute(relativePath)) {
        throw new Error("runtime_path_invalid");
      }
      const stat = await fsPromises.lstat(absolutePath);
      if (stat.isSymbolicLink()) throw new Error("runtime_symlink_rejected");
      if (stat.isDirectory()) {
        await visit(absolutePath);
        continue;
      }
      if (!stat.isFile()) throw new Error("runtime_entry_invalid");
      if (relativePath === "runtime-state.json") continue;
      entries.push({ absolutePath, relativePath, bytes: stat.size });
      if (entries.length > MAX_RUNTIME_FILES) throw new Error("runtime_file_limit_exceeded");
    }
  };
  await visit(root);
  entries.sort((left, right) => left.relativePath.localeCompare(right.relativePath, "en"));

  const treeHash = crypto.createHash("sha256");
  let bytes = 0;
  for (const entry of entries) {
    bytes += entry.bytes;
    if (bytes > MAX_RUNTIME_BYTES) throw new Error("runtime_size_limit_exceeded");
    const fileSha256 = await computeFileSha256Async(entry.absolutePath);
    treeHash.update(`${JSON.stringify([entry.relativePath, entry.bytes, fileSha256])}\n`, "utf8");
  }

  return {
    algorithm: "sha256",
    files: entries.length,
    bytes,
    sha256: treeHash.digest("hex"),
  };
}

function runtimeIntegrityMatches(actual, expected) {
  return (
    expected?.algorithm === "sha256" &&
    Number.isSafeInteger(expected.files) &&
    Number.isSafeInteger(expected.bytes) &&
    typeof expected.sha256 === "string" &&
    /^[a-f0-9]{64}$/.test(expected.sha256) &&
    actual.algorithm === expected.algorithm &&
    actual.files === expected.files &&
    actual.bytes === expected.bytes &&
    crypto.timingSafeEqual(Buffer.from(actual.sha256, "hex"), Buffer.from(expected.sha256, "hex"))
  );
}

module.exports = {
  MAX_RUNTIME_BYTES,
  MAX_RUNTIME_FILES,
  computeRuntimeTreeIntegrity,
  computeRuntimeTreeIntegrityAsync,
  runtimeIntegrityMatches,
};
