#!/usr/bin/env node

const fs = require("fs");
const fsPromises = require("fs/promises");
const path = require("path");
const { spawnSync } = require("child_process");
const { unzipSync } = require("fflate");
const {
  computeRuntimeTreeIntegrity,
  runtimeIntegrityMatches,
} = require("../electron/einvoice-runtime-integrity.cjs");

const rootDir = path.resolve(__dirname, "..");
const cacheDir = path.join(rootDir, ".cache", "einvoice-validator");
const artifactDir = path.join(cacheDir, "artifacts");
const runtimeDir = path.join(cacheDir, "runtime");
const stagingDir = path.join(cacheDir, "runtime.staging");
const manifestPath = path.join(
  rootDir,
  "electron",
  "resources",
  "einvoice-validator",
  "manifest.json",
);
const checkScriptPath = path.join(__dirname, "check-einvoice-validator.cjs");
const selfTest = process.argv.includes("--self-test");
const checkOnly = process.argv.includes("--check");
const requirePrepared = process.argv.includes("--require-prepared");
const printIntegrity = process.argv.includes("--print-integrity");

function fail(message) {
  process.stderr.write(`[einvoice-validator-runtime] ERROR: ${message}\n`);
  process.exit(1);
}

function normalizeZipEntry(entryName) {
  if (typeof entryName !== "string" || !entryName || entryName.includes("\0")) {
    throw new Error("Leerer oder ungueltiger ZIP-Eintrag.");
  }

  const slashName = entryName.replace(/\\/g, "/");
  if (
    slashName.startsWith("/") ||
    /^[a-zA-Z]:/.test(slashName) ||
    slashName.split("/").some((segment) => segment === "..")
  ) {
    throw new Error(`Unsicherer ZIP-Pfad: ${entryName}`);
  }

  const normalized = path.posix.normalize(slashName).replace(/^\.\//, "");
  if (!normalized || normalized === ".") return "";
  return normalized;
}

function getSingleTopLevelDirectory(entryNames) {
  const roots = new Set(
    entryNames
      .map(normalizeZipEntry)
      .filter(Boolean)
      .map((entryName) => entryName.split("/")[0]),
  );
  return roots.size === 1 ? [...roots][0] : null;
}

async function extractZipSecurely(zipPath, destinationDir, options = {}) {
  const archive = unzipSync(await fsPromises.readFile(zipPath));
  const entryNames = Object.keys(archive);
  const topLevelDirectory = options.stripSingleTopLevel
    ? getSingleTopLevelDirectory(entryNames)
    : null;

  for (const [rawName, contents] of Object.entries(archive)) {
    let entryName = normalizeZipEntry(rawName);
    if (!entryName || entryName.endsWith("/")) continue;
    if (topLevelDirectory) {
      if (entryName === topLevelDirectory) continue;
      entryName = entryName.slice(topLevelDirectory.length + 1);
    }
    if (!entryName) continue;

    const destinationPath = path.resolve(destinationDir, ...entryName.split("/"));
    const relativePath = path.relative(destinationDir, destinationPath);
    if (
      !relativePath ||
      relativePath.startsWith("..") ||
      path.isAbsolute(relativePath)
    ) {
      throw new Error(`ZIP-Ziel verlaesst das Laufzeitverzeichnis: ${rawName}`);
    }

    await fsPromises.mkdir(path.dirname(destinationPath), { recursive: true });
    await fsPromises.writeFile(destinationPath, contents, { flag: "wx" });
  }
}

function assertFile(filePath, label) {
  const stat = fs.statSync(filePath, { throwIfNoEntry: false });
  if (!stat?.isFile()) throw new Error(`${label} fehlt: ${filePath}`);
}

function assertRuntimeState(manifest) {
  const statePath = path.join(runtimeDir, "runtime-state.json");
  if (!fs.existsSync(statePath)) {
    if (requirePrepared) throw new Error("Vorbereitete Validator-Laufzeit fehlt.");
    process.stdout.write("[einvoice-validator-runtime] OK (nicht vorbereitet): Release-Funktion bleibt gesperrt.\n");
    return false;
  }

  const state = JSON.parse(fs.readFileSync(statePath, "utf8"));
  if (
    state?.schemaVersion !== 1 ||
    JSON.stringify(state.policy) !== JSON.stringify(manifest.policy) ||
    !Array.isArray(state.artifacts) ||
    state.artifacts.length !== manifest.artifacts.length
  ) {
    throw new Error("Runtime-Zustand passt nicht zur freigegebenen Policy.");
  }
  for (const artifact of manifest.artifacts) {
    const stateArtifact = state.artifacts.find((candidate) => candidate.id === artifact.id);
    for (const field of ["filename", "bytes", "sha256"]) {
      if (stateArtifact?.[field] !== artifact[field]) {
        throw new Error(`Runtime-Artefakt ${artifact.id} weicht im Feld ${field} ab.`);
      }
    }
  }
  return true;
}

function checkPreparedRuntime(manifest) {
  if (!assertRuntimeState(manifest)) return;
  const integrity = computeRuntimeTreeIntegrity(runtimeDir);
  if (!runtimeIntegrityMatches(integrity, manifest.runtimeTreeIntegrity)) {
    throw new Error("Vorbereitete Runtime stimmt nicht mit dem freigegebenen Dateibaum ueberein.");
  }
  const javaPath = path.join(runtimeDir, "java", "bin", "java.exe");
  const validatorJarPath = path.join(
    runtimeDir,
    "validator",
    `validator-${manifest.policy.validatorEngineVersion}-standalone.jar`,
  );
  const mustangJarPath = path.join(runtimeDir, "zugferd", "Mustang-CLI-2.26.0.jar");
  assertFile(javaPath, "Gebundene Java-Runtime");
  assertFile(validatorJarPath, "KoSIT Standalone-Validator");
  assertFile(mustangJarPath, "Mustang ZUGFeRD-Validator");
  assertFile(path.join(runtimeDir, "configuration", "scenarios.xml"), "XRechnung-Szenariokonfiguration");
  runExecutable(javaPath, ["-version"], "Java-Runtime-Test", runtimeDir);
  runExecutable(javaPath, ["-jar", validatorJarPath, "--help"], "KoSIT-Starttest", runtimeDir);
  runExecutable(javaPath, ["-jar", mustangJarPath, "--help"], "Mustang-Starttest", runtimeDir);
  process.stdout.write("[einvoice-validator-runtime] OK: vorbereitete Runtime sowie KoSIT- und Mustang-Starttest.\n");
}

function runExecutable(executablePath, args, label, cwd = stagingDir) {
  const result = spawnSync(executablePath, args, {
    cwd,
    encoding: "utf8",
    timeout: 30_000,
    windowsHide: true,
  });
  if (result.error || result.status !== 0) {
    const details = (result.stderr || result.stdout || result.error?.message || "").trim();
    throw new Error(`${label} fehlgeschlagen${details ? `: ${details}` : "."}`);
  }
}

async function renameWithWindowsRetry(sourcePath, destinationPath) {
  const retryableCodes = new Set(["EPERM", "EACCES", "EBUSY"]);
  for (let attempt = 1; attempt <= 8; attempt += 1) {
    try {
      await fsPromises.rename(sourcePath, destinationPath);
      return;
    } catch (error) {
      if (!retryableCodes.has(error?.code) || attempt === 8) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 250));
    }
  }
}

async function promoteRuntimeDirectory(sourcePath, destinationPath) {
  try {
    await renameWithWindowsRetry(sourcePath, destinationPath);
    return;
  } catch (error) {
    if (!new Set(["EPERM", "EACCES", "EBUSY"]).has(error?.code)) throw error;
  }

  await fsPromises.mkdir(destinationPath, { recursive: true });
  await fsPromises.cp(sourcePath, destinationPath, {
    recursive: true,
    force: false,
    errorOnExist: true,
  });
  await fsPromises.rm(sourcePath, { recursive: true, force: true });
}

async function runSelfTest() {
  const safeCases = ["folder/file.txt", "folder\\file.txt", "./file.txt"];
  const unsafeCases = ["../file.txt", "folder/../../file.txt", "/file.txt", "C:/file.txt", "file\0.txt"];
  for (const value of safeCases) normalizeZipEntry(value);
  for (const value of unsafeCases) {
    let rejected = false;
    try {
      normalizeZipEntry(value);
    } catch {
      rejected = true;
    }
    if (!rejected) throw new Error(`Unsicherer Testpfad wurde akzeptiert: ${value}`);
  }
  if (getSingleTopLevelDirectory(["root/a", "root/b"]) !== "root") {
    throw new Error("Gemeinsames ZIP-Wurzelverzeichnis wurde nicht erkannt.");
  }
  if (getSingleTopLevelDirectory(["a/file", "b/file"]) !== null) {
    throw new Error("Mehrere ZIP-Wurzelverzeichnisse wurden nicht getrennt.");
  }
  process.stdout.write("[einvoice-validator-runtime] Selbsttest OK: Pfadschutz und Wurzelerkennung.\n");
}

async function main() {
  if (selfTest) {
    await runSelfTest();
    return;
  }

  const checkResult = spawnSync(process.execPath, [checkScriptPath], {
    cwd: rootDir,
    stdio: "inherit",
  });
  if (checkResult.status !== 0) fail("Die drei Quellpakete sind nicht vollstaendig verifiziert.");

  const manifest = JSON.parse(await fsPromises.readFile(manifestPath, "utf8"));
  if (checkOnly) {
    checkPreparedRuntime(manifest);
    return;
  }
  const artifacts = Object.fromEntries(manifest.artifacts.map((artifact) => [artifact.id, artifact]));
  await fsPromises.rm(stagingDir, { recursive: true, force: true });
  await fsPromises.mkdir(stagingDir, { recursive: true });

  try {
    await extractZipSecurely(
      path.join(artifactDir, artifacts["java-runtime-windows-x64"].filename),
      path.join(stagingDir, "java"),
      { stripSingleTopLevel: true },
    );
    await fsPromises.mkdir(path.join(stagingDir, "validator"), { recursive: true });
    await fsPromises.copyFile(
      path.join(artifactDir, artifacts.validator.filename),
      path.join(stagingDir, "validator", artifacts.validator.filename),
      fs.constants.COPYFILE_EXCL,
    );
    await extractZipSecurely(
      path.join(artifactDir, artifacts["xrechnung-configuration"].filename),
      path.join(stagingDir, "configuration"),
    );
    await fsPromises.mkdir(path.join(stagingDir, "zugferd"), { recursive: true });
    await fsPromises.copyFile(
      path.join(artifactDir, artifacts["mustang-validator"].filename),
      path.join(stagingDir, "zugferd", artifacts["mustang-validator"].filename),
      fs.constants.COPYFILE_EXCL,
    );

    const javaPath = path.join(stagingDir, "java", "bin", "java.exe");
    const validatorJarPath = path.join(
      stagingDir,
      "validator",
      `validator-${manifest.policy.validatorEngineVersion}-standalone.jar`,
    );
    const scenarioPath = path.join(stagingDir, "configuration", "scenarios.xml");
    const mustangJarPath = path.join(stagingDir, "zugferd", artifacts["mustang-validator"].filename);
    assertFile(javaPath, "Gebundene Java-Runtime");
    assertFile(validatorJarPath, "KoSIT Standalone-Validator");
    assertFile(scenarioPath, "XRechnung-Szenariokonfiguration");
    assertFile(mustangJarPath, "Mustang ZUGFeRD-Validator");

    const integrity = computeRuntimeTreeIntegrity(stagingDir);
    if (printIntegrity) {
      process.stdout.write(`[einvoice-validator-runtime] Berechnete Integritaet: ${JSON.stringify(integrity)}\n`);
      await fsPromises.rm(stagingDir, { recursive: true, force: true });
      return;
    }
    if (!runtimeIntegrityMatches(integrity, manifest.runtimeTreeIntegrity)) {
      throw new Error("Entpackte Runtime stimmt nicht mit dem freigegebenen Dateibaum ueberein.");
    }

    runExecutable(javaPath, ["-version"], "Java-Runtime-Test");
    runExecutable(javaPath, ["-jar", validatorJarPath, "--help"], "KoSIT-Starttest");
    runExecutable(javaPath, ["-jar", mustangJarPath, "--help"], "Mustang-Starttest");

    await fsPromises.rm(runtimeDir, { recursive: true, force: true });
    await promoteRuntimeDirectory(stagingDir, runtimeDir);
    await fsPromises.writeFile(
      path.join(runtimeDir, "runtime-state.json"),
      `${JSON.stringify({ schemaVersion: 1, preparedAt: new Date().toISOString(), policy: manifest.policy, artifacts: manifest.artifacts.map(({ id, filename, bytes, sha256 }) => ({ id, filename, bytes, sha256 })) }, null, 2)}\n`,
      { encoding: "utf8", flag: "wx" },
    );
    process.stdout.write(`[einvoice-validator-runtime] Laufzeit vorbereitet: ${runtimeDir}\n`);
  } catch (error) {
    await fsPromises.rm(stagingDir, { recursive: true, force: true });
    await fsPromises.rm(runtimeDir, { recursive: true, force: true });
    throw error;
  }
}

main().catch((error) => fail(error?.message || String(error)));
