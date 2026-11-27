#!/usr/bin/env node

const crypto = require("crypto");
const fs = require("fs");
const fsPromises = require("fs/promises");
const path = require("path");
const { pipeline } = require("stream/promises");
const { Transform, Readable } = require("stream");
const { spawnSync } = require("child_process");

const rootDir = path.resolve(__dirname, "..");
const resourceDir = path.join(rootDir, "electron", "resources", "einvoice-validator");
const artifactDir = path.join(rootDir, ".cache", "einvoice-validator", "artifacts");
const manifestPath = path.join(resourceDir, "manifest.json");
const checkScriptPath = path.join(__dirname, "check-einvoice-validator.cjs");
const planOnly = process.argv.includes("--plan");

function fail(message) {
  process.stderr.write(`[einvoice-validator-download] ERROR: ${message}\n`);
  process.exit(1);
}

function validateManifestOnly() {
  const result = spawnSync(process.execPath, [checkScriptPath, "--manifest-only"], {
    cwd: rootDir,
    encoding: "utf8",
  });
  if (result.status !== 0) {
    fail((result.stderr || result.stdout || "Manifestpruefung fehlgeschlagen.").trim());
  }
}

function readManifest() {
  try {
    return JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch (error) {
    fail(`Manifest kann nicht gelesen werden: ${error.message}`);
  }
}

function sha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const input = fs.createReadStream(filePath);
    input.on("error", reject);
    input.on("data", (chunk) => hash.update(chunk));
    input.on("end", () => resolve(hash.digest("hex")));
  });
}

async function isVerifiedFile(filePath, artifact) {
  try {
    const stat = await fsPromises.stat(filePath);
    return stat.isFile() && stat.size === artifact.bytes &&
      (await sha256(filePath)) === artifact.sha256;
  } catch (error) {
    if (error?.code === "ENOENT") return false;
    throw error;
  }
}

async function downloadArtifact(artifact) {
  const destinationPath = path.join(artifactDir, artifact.filename);
  if (await isVerifiedFile(destinationPath, artifact)) {
    process.stdout.write(`[einvoice-validator-download] Bereits verifiziert: ${artifact.filename}\n`);
    return;
  }

  const temporaryPath = `${destinationPath}.part`;
  await fsPromises.rm(temporaryPath, { force: true });
  process.stdout.write(`[einvoice-validator-download] Lade ${artifact.filename} (${artifact.bytes} Bytes) ...\n`);

  try {
    const response = await fetch(artifact.url, {
      redirect: "follow",
      signal: AbortSignal.timeout(120_000),
      headers: { "User-Agent": "Bauplan-Buddy-validator-provisioning" },
    });
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);

    const declaredLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(declaredLength) && declaredLength !== artifact.bytes) {
      throw new Error(`Downloadgroesse ${declaredLength} weicht vom Manifest ab (${artifact.bytes}).`);
    }

    let receivedBytes = 0;
    const byteLimit = new Transform({
      transform(chunk, _encoding, callback) {
        receivedBytes += chunk.length;
        if (receivedBytes > artifact.bytes) {
          callback(new Error("Download ueberschreitet die erwartete Groesse."));
          return;
        }
        callback(null, chunk);
      },
    });

    await pipeline(
      Readable.fromWeb(response.body),
      byteLimit,
      fs.createWriteStream(temporaryPath, { flags: "wx" }),
    );
    if (!(await isVerifiedFile(temporaryPath, artifact))) {
      throw new Error("Groessen- oder SHA-256-Pruefung fehlgeschlagen.");
    }

    await fsPromises.rm(destinationPath, { force: true });
    await fsPromises.rename(temporaryPath, destinationPath);
    process.stdout.write(`[einvoice-validator-download] Verifiziert: ${artifact.filename}\n`);
  } catch (error) {
    await fsPromises.rm(temporaryPath, { force: true });
    throw error;
  }
}

async function main() {
  validateManifestOnly();
  const manifest = readManifest();

  if (planOnly) {
    for (const artifact of manifest.artifacts) {
      process.stdout.write(`[einvoice-validator-download] Plan: ${artifact.id} -> ${path.join(".cache", "einvoice-validator", "artifacts", artifact.filename)}\n`);
    }
    process.stdout.write("[einvoice-validator-download] Plan OK: kein Netzwerkzugriff, keine Dateien veraendert.\n");
    return;
  }

  await fsPromises.mkdir(artifactDir, { recursive: true });
  for (const artifact of manifest.artifacts) await downloadArtifact(artifact);

  const result = spawnSync(process.execPath, [checkScriptPath], {
    cwd: rootDir,
    stdio: "inherit",
  });
  if (result.status !== 0) fail("Abschliessende Bestandspruefung fehlgeschlagen.");
  process.stdout.write("[einvoice-validator-download] Alle Pakete sind vollstaendig und kryptografisch verifiziert.\n");
}

main().catch((error) => fail(error?.message || String(error)));
