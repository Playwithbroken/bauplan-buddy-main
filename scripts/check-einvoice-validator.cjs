#!/usr/bin/env node

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const rootDir = path.resolve(__dirname, "..");
const resourceDir = path.join(
  rootDir,
  "electron",
  "resources",
  "einvoice-validator",
);
const manifestPath = path.join(resourceDir, "manifest.json");
const artifactDir = path.join(rootDir, ".cache", "einvoice-validator", "artifacts");
const allowedArtifactIds = new Set([
  "java-runtime-windows-x64",
  "validator",
  "xrechnung-configuration",
  "mustang-validator",
]);
const sha256Pattern = /^[a-f0-9]{64}$/;

function fail(message) {
  process.stderr.write(`[einvoice-validator] ERROR: ${message}\n`);
  process.exit(1);
}

function readManifest() {
  try {
    return JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch (error) {
    fail(`Manifest kann nicht gelesen werden: ${error.message}`);
  }
}

function validateManifest(manifest) {
  if (manifest?.schemaVersion !== 1 || !manifest.policy) {
    fail("Manifest-Schema oder Policy fehlt.");
  }

  const policyValues = [
    manifest.policy.standard,
    manifest.policy.xrechnungVersion,
    manifest.policy.validatorEngineVersion,
    manifest.policy.validatorConfigurationRelease,
    manifest.policy.cenRulesVersion,
    manifest.policy.javaRuntimeVersion,
  ];
  if (
    policyValues.some((value) => typeof value !== "string" || !value.trim())
  ) {
    fail("Validator-Policy ist unvollstaendig.");
  }
  const hybridPolicy = manifest.hybridInvoicePolicy;
  if (
    hybridPolicy?.standard !== "ZUGFERD" ||
    hybridPolicy?.zugferdVersion !== "2.5.2" ||
    hybridPolicy?.facturXVersion !== "1.09.2" ||
    hybridPolicy?.validatorEngine !== "Mustang" ||
    hybridPolicy?.validatorEngineVersion !== "2.26.0" ||
    hybridPolicy?.cenRulesVersion !== "1.3.16" ||
    hybridPolicy?.validatedArtifact !== "ORIGINAL_PDF"
  ) {
    fail("ZUGFeRD-/Factur-X-Validator-Policy ist unvollstaendig oder nicht freigegeben.");
  }

  let licenseUrl;
  try {
    licenseUrl = new URL(manifest.runtimeLicense?.url);
  } catch {
    fail("Runtime-Lizenzverweis fehlt oder ist ungueltig.");
  }
  if (
    typeof manifest.runtimeLicense?.name !== "string" ||
    !manifest.runtimeLicense.name.includes("Classpath Exception") ||
    licenseUrl.protocol !== "https:" ||
    licenseUrl.hostname !== "adoptium.net"
  ) {
    fail("Runtime-Lizenz ist nicht vollstaendig dokumentiert.");
  }

  if (!Array.isArray(manifest.artifacts) || manifest.artifacts.length !== 4) {
    fail("Genau vier offizielle Runtime-/Validator-Artefakte werden erwartet.");
  }

  const seenIds = new Set();
  const seenNames = new Set();
  for (const artifact of manifest.artifacts) {
    if (!allowedArtifactIds.has(artifact.id) || seenIds.has(artifact.id)) {
      fail(`Unbekannte oder doppelte Artefakt-ID: ${artifact.id}`);
    }
    if (
      typeof artifact.filename !== "string" ||
      artifact.filename !== path.basename(artifact.filename) ||
      (artifact.id === "mustang-validator"
        ? artifact.filename !== "Mustang-CLI-2.26.0.jar"
        : artifact.id === "validator"
          ? artifact.filename !== "validator-1.6.3-standalone.jar"
          : !artifact.filename.endsWith(".zip")) ||
      seenNames.has(artifact.filename)
    ) {
      fail(`Unsicherer oder doppelter Dateiname: ${artifact.filename}`);
    }
    if (!Number.isSafeInteger(artifact.bytes) || artifact.bytes <= 0) {
      fail(`Ungueltige Dateigroesse fuer ${artifact.id}.`);
    }
    if (!sha256Pattern.test(artifact.sha256)) {
      fail(`Ungueltiger SHA-256-Wert fuer ${artifact.id}.`);
    }

    let artifactUrl;
    try {
      artifactUrl = new URL(artifact.url);
    } catch {
      fail(`Ungueltige Download-URL fuer ${artifact.id}.`);
    }
    if (
      artifactUrl.protocol !== "https:" ||
      !new Set(["github.com", "repo1.maven.org"]).has(artifactUrl.hostname) ||
      (artifact.id === "validator" && artifactUrl.hostname !== "repo1.maven.org") ||
      (artifact.id !== "validator" && artifactUrl.hostname !== "github.com")
    ) {
      fail(`Nicht erlaubte Download-Quelle fuer ${artifact.id}.`);
    }

    seenIds.add(artifact.id);
    seenNames.add(artifact.filename);
  }
}

function sha256(filePath) {
  return crypto
    .createHash("sha256")
    .update(fs.readFileSync(filePath))
    .digest("hex");
}

function getArtifactInstallState(artifactStates) {
  const presentCount = artifactStates.filter((state) => state.exists).length;
  if (presentCount === 0) return "not-installed";
  if (presentCount !== artifactStates.length) return "incomplete";
  return "complete";
}

if (process.argv.includes("--self-test")) {
  const cases = [
    {
      states: [{ exists: false }, { exists: false }, { exists: false }, { exists: false }],
      expected: "not-installed",
    },
    {
      states: [{ exists: true }, { exists: false }, { exists: false }, { exists: false }],
      expected: "incomplete",
    },
    {
      states: [{ exists: true }, { exists: true }, { exists: true }, { exists: true }],
      expected: "complete",
    },
  ];
  for (const testCase of cases) {
    if (getArtifactInstallState(testCase.states) !== testCase.expected) {
      fail(`Selbsttest fehlgeschlagen: ${testCase.expected}`);
    }
  }
  process.stdout.write(
    "[einvoice-validator] Selbsttest OK: leer, unvollstaendig und vollstaendig werden getrennt.\n",
  );
  process.exit(0);
}

const manifest = readManifest();
validateManifest(manifest);

if (process.argv.includes("--manifest-only")) {
  process.stdout.write(
    `[einvoice-validator] OK (Manifest): ${manifest.artifacts.length} offizielle Artefakte und Policy ${manifest.policy.xrechnungVersion}/${manifest.policy.validatorEngineVersion}.\n`,
  );
  process.exit(0);
}

const artifactStates = manifest.artifacts.map((artifact) => {
  const filePath = path.join(artifactDir, artifact.filename);
  return { artifact, filePath, exists: fs.existsSync(filePath) };
});
const installState = getArtifactInstallState(artifactStates);

if (installState === "not-installed") {
  process.stdout.write(
    `[einvoice-validator] OK (nicht installiert): Manifest ${manifest.policy.xrechnungVersion}/${manifest.policy.validatorEngineVersion} ist gueltig; strukturierte Ausgabe bleibt gesperrt.\n`,
  );
  process.exit(0);
}

if (installState === "incomplete") {
  fail(
    "Validatorbestand ist unvollstaendig. Entweder alle vier Pakete bereitstellen oder alle entfernen.",
  );
}

for (const { artifact, filePath } of artifactStates) {
  const stat = fs.statSync(filePath);
  if (!stat.isFile() || stat.size !== artifact.bytes) {
    fail(`Dateigroesse stimmt nicht: ${artifact.filename}`);
  }
  if (sha256(filePath) !== artifact.sha256) {
    fail(`SHA-256-Pruefung fehlgeschlagen: ${artifact.filename}`);
  }
}

process.stdout.write(
  `[einvoice-validator] OK (Pakete verifiziert): ${artifactStates.length} offizielle Artefakte.\n`,
);
