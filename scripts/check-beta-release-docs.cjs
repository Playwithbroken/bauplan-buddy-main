#!/usr/bin/env node

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const rootDir = process.cwd();
const releaseDir = path.join(rootDir, "release");
const installerName = "Bauplan Buddy Setup 0.0.2-beta.17.exe";
const installerPath = path.join(releaseDir, installerName);
const betaMetadataPath = path.join(releaseDir, "beta.yml");
const packageJsonPath = path.join(rootDir, "package.json");
const desktopReleaseWorkflowPath = path.join(
  rootDir,
  ".github",
  "workflows",
  "desktop-release.yml"
);
const ciWorkflowPath = path.join(rootDir, ".github", "workflows", "ci-cd.yml");
const securityAuditScriptPath = path.join(rootDir, "scripts", "check-security-audit.cjs");

const docsToCheck = [
  "docs/DESKTOP_BETA_STATUS.md",
  "docs/RELEASE_0.0.2-beta.17.md",
  "docs/DESKTOP_BETA_MANUAL_QA.md",
  "docs/RELEASE_v0.0.1_CHECKLIST.md",
];
const securityExceptionDocsToCheck = [
  "README.md",
  "docs/DESKTOP_BETA_STATUS.md",
  "docs/RELEASE_0.0.2-beta.17.md",
];
const securityExceptionAdvisory = "GHSA-h67p-54hq-rp68";
const securityExceptionExpiry = "2026-07-31";
const shouldWrite = process.argv.includes("--write");

function fail(message) {
  process.stderr.write(`[beta-release-docs] ERROR: ${message}\n`);
  process.exitCode = 1;
}

function readText(filePath) {
  return fs.readFileSync(path.join(rootDir, filePath), "utf8");
}

function writeText(filePath, source) {
  fs.writeFileSync(path.join(rootDir, filePath), source, "utf8");
}

function sha256File(filePath) {
  return crypto
    .createHash("sha256")
    .update(fs.readFileSync(filePath))
    .digest("hex")
    .toUpperCase();
}

function readReleaseDate(metadata) {
  const match = metadata.match(/releaseDate:\s*['"]?([^'"\r\n]+)['"]?/);
  return match?.[1] || null;
}

function formatGermanDate(isoDate) {
  const date = new Date(isoDate);

  if (Number.isNaN(date.getTime())) {
    fail(`beta.yml releaseDate is invalid: ${isoDate}`);
    return null;
  }

  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const year = date.getUTCFullYear();

  return `${day}.${month}.${year}`;
}

function updateReleaseDoc(source, values) {
  const artifactDate = values.artifactDate;

  return source
    .replace(/(Installer-Groesse:\r?\n\s*)`\d+` Bytes/g, `$1\`${values.installerSize}\` Bytes`)
    .replace(/Groesse: `\d+` Bytes/g, `Groesse: \`${values.installerSize}\` Bytes`)
    .replace(/Groesse `\d+` Bytes/g, `Groesse \`${values.installerSize}\` Bytes`)
    .replace(/Groesse `\d+` und Release-Date/g, `Groesse \`${values.installerSize}\` und Release-Date`)
    .replace(/(Installer-SHA256:\r?\n\s*)`[A-F0-9]{64}`/g, `$1\`${values.installerHash}\``)
    .replace(/SHA256: `[A-F0-9]{64}`/g, `SHA256: \`${values.installerHash}\``)
    .replace(/SHA256 `[A-F0-9]{64}`/g, `SHA256 \`${values.installerHash}\``)
    .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/g, values.releaseDate)
    .replace(
      /Installer-Gate-Lauf fuer das oben genannte Artefakt: \d{2}\.\d{2}\.\d{4}/g,
      `Installer-Gate-Lauf fuer das oben genannte Artefakt: ${artifactDate}`,
    )
    .replace(
      /komplette lokale Installer-Gate ist fuer dieses Artefakt am \d{2}\.\d{2}\.\d{4}/g,
      `komplette lokale Installer-Gate ist fuer dieses Artefakt am ${artifactDate}`,
    )
    .replace(
      /Artefakt-Nachkontrolle vom \d{2}\.\d{2}\.\d{4}/g,
      `Artefakt-Nachkontrolle vom ${artifactDate}`,
    );
}

if (!fs.existsSync(installerPath)) {
  fail(`installer artifact not found: ${installerPath}`);
}

if (!fs.existsSync(betaMetadataPath)) {
  fail(`beta metadata not found: ${betaMetadataPath}`);
}

if (!fs.existsSync(packageJsonPath)) {
  fail(`package.json not found: ${packageJsonPath}`);
}

if (!fs.existsSync(desktopReleaseWorkflowPath)) {
  fail(`desktop release workflow not found: ${desktopReleaseWorkflowPath}`);
}

if (!fs.existsSync(ciWorkflowPath)) {
  fail(`CI workflow not found: ${ciWorkflowPath}`);
}

if (!fs.existsSync(securityAuditScriptPath)) {
  fail(`security audit guard not found: ${securityAuditScriptPath}`);
}

if (process.exitCode) {
  process.exit(process.exitCode);
}

const installerSize = String(fs.statSync(installerPath).size);
const installerHash = sha256File(installerPath);
const betaMetadata = fs.readFileSync(betaMetadataPath, "utf8");
const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));
const desktopReleaseWorkflow = fs.readFileSync(desktopReleaseWorkflowPath, "utf8");
const ciWorkflow = fs.readFileSync(ciWorkflowPath, "utf8");
const securityAuditScript = fs.readFileSync(securityAuditScriptPath, "utf8");
const releaseDate = readReleaseDate(betaMetadata);
const installerGate = packageJson.scripts?.["quality:desktop-beta:installer"] || "";
const securityAudit = packageJson.scripts?.["audit:security"] || "";
const artifactHygiene = packageJson.scripts?.["artifact:hygiene"] || "";
const qualityBeta = packageJson.scripts?.["quality:beta"] || "";
const testInventory = packageJson.scripts?.["test:inventory"] || "";
const unsignedBuild = packageJson.scripts?.["build:desktop:win:unsigned"] || "";
const unpackedBuild = packageJson.scripts?.["build:desktop:win:unpacked"] || "";
const unsignedVerify = packageJson.scripts?.["verify:desktop-release:win:unsigned"] || "";
const unpackedVerify = packageJson.scripts?.["verify:desktop-release:win:unpacked"] || "";

if (!betaMetadata.includes(`url: ${installerName}`)) {
  fail(`beta.yml does not reference installer url ${installerName}`);
}

if (!betaMetadata.includes(`path: ${installerName}`)) {
  fail(`beta.yml does not reference installer path ${installerName}`);
}

if (!betaMetadata.includes(`size: ${installerSize}`)) {
  fail(`beta.yml does not contain installer size ${installerSize}`);
}

if (!releaseDate) {
  fail("beta.yml releaseDate is missing");
}

const artifactDate = releaseDate ? formatGermanDate(releaseDate) : null;

if (process.exitCode) {
  process.exit(process.exitCode);
}

if (!installerGate.includes("npm run release:beta:docs")) {
  fail("quality:desktop-beta:installer does not include release:beta:docs or its update variant");
}

if (!securityAudit.includes("scripts/check-security-audit.cjs")) {
  fail("audit:security must use the documented beta security audit guard");
}

if (!qualityBeta.includes("npm run test:inventory")) {
  fail("quality:beta must include the beta test inventory guard");
}

if (!qualityBeta.includes("npm run artifact:hygiene")) {
  fail("quality:beta must include the generated artifact hygiene guard");
}

if (!artifactHygiene.includes("scripts/check-artifact-hygiene.cjs")) {
  fail("artifact:hygiene must use the documented generated artifact hygiene guard");
}

if (!testInventory.includes("scripts/check-test-inventory.cjs")) {
  fail("test:inventory must use the documented beta test inventory guard");
}

if (!securityAuditScript.includes(securityExceptionAdvisory)) {
  fail(`security audit guard must include ${securityExceptionAdvisory}`);
}

if (!securityAuditScript.includes(securityExceptionExpiry)) {
  fail(`security audit guard must include exception expiry ${securityExceptionExpiry}`);
}

for (const [scriptName, scriptValue] of [
  ["build:desktop:win:unsigned", unsignedBuild],
  ["build:desktop:win:unpacked", unpackedBuild],
]) {
  if (!scriptValue.includes("CSC_IDENTITY_AUTO_DISCOVERY=false")) {
    fail(`${scriptName} must disable certificate auto discovery for local unsigned beta builds`);
  }
  if (scriptValue.includes("signExecutable=false") || scriptValue.includes("signAndEditExecutable=false")) {
    fail(`${scriptName} must not disable executable resource editing or Windows VersionInfo`);
  }
}

if (!unsignedVerify.includes("--expectUnsigned=true")) {
  fail("verify:desktop-release:win:unsigned must check the unsigned Authenticode status");
}

if (!unpackedVerify.includes("--allowUnpacked=true")) {
  fail("verify:desktop-release:win:unpacked must check the unpacked app artifact");
}

if (!desktopReleaseWorkflow.includes("npm run build:desktop:win:unsigned")) {
  fail("desktop release workflow no-publish Windows build must use build:desktop:win:unsigned");
}

if (!desktopReleaseWorkflow.includes("npm run verify:desktop-release:win:unsigned")) {
  fail("desktop release workflow no-publish Windows verify must check unsigned artifacts");
}

if (!desktopReleaseWorkflow.includes("npm run quality:beta")) {
  fail("desktop release workflow must run quality:beta before desktop artifacts are built");
}

for (const requiredCiGate of [
  "npm run scope:desktop-beta",
  "npm run artifact:hygiene",
  "npm run changeset:beta",
  "npm run changeset:beta:diff",
  "npm run audit:security",
  "npm run test:inventory",
]) {
  if (!ciWorkflow.includes(requiredCiGate)) {
    fail(`CI workflow must run ${requiredCiGate}`);
  }
}

if (shouldWrite) {
  const values = { installerSize, installerHash, releaseDate, artifactDate };

  for (const docPath of docsToCheck) {
    const source = readText(docPath);
    const updated = updateReleaseDoc(source, values);

    if (updated !== source) {
      writeText(docPath, updated);
    }
  }
}

for (const docPath of docsToCheck) {
  const source = readText(docPath);

  if (!source.includes(installerSize)) {
    fail(`${docPath} does not contain installer size ${installerSize}`);
  }

  if (!source.includes(installerHash)) {
    fail(`${docPath} does not contain installer SHA256 ${installerHash}`);
  }

  if (releaseDate && !source.includes(releaseDate)) {
    fail(`${docPath} does not contain beta.yml releaseDate ${releaseDate}`);
  }
}

for (const docPath of securityExceptionDocsToCheck) {
  const source = readText(docPath);

  if (!source.includes(securityExceptionAdvisory)) {
    fail(`${docPath} does not document security exception ${securityExceptionAdvisory}`);
  }

  if (!source.includes(securityExceptionExpiry)) {
    fail(`${docPath} does not document security exception expiry ${securityExceptionExpiry}`);
  }
}

for (const docPath of [
  "README.md",
  "docs/DESKTOP_BETA_STATUS.md",
  "docs/DESKTOP_BETA_IMPORT_GRAPH.md",
  "docs/RELEASE_0.0.2-beta.17.md",
  "docs/DESKTOP_RELEASE_PIPELINE.md",
]) {
  const source = readText(docPath);

  if (!source.includes("test:inventory")) {
    fail(`${docPath} does not document the beta test inventory guard`);
  }
}

const complianceRoadmapPath = "docs/COMPLIANCE_AND_BANKING_ROADMAP.md";
if (!fs.existsSync(path.join(rootDir, complianceRoadmapPath))) {
  fail(`${complianceRoadmapPath} is missing`);
}

for (const docPath of [
  "docs/DESKTOP_BETA_STATUS.md",
  "docs/DESKTOP_BETA_MANUAL_QA.md",
]) {
  const source = readText(docPath);

  if (!source.includes(complianceRoadmapPath)) {
    fail(`${docPath} does not reference ${complianceRoadmapPath}`);
  }
}

for (const docPath of [
  "README.md",
  "docs/DESKTOP_BETA_STATUS.md",
  "docs/RELEASE_0.0.2-beta.17.md",
  "docs/DESKTOP_RELEASE_PIPELINE.md",
]) {
  const source = readText(docPath);

  if (!source.includes("artifact:hygiene")) {
    fail(`${docPath} does not document the generated artifact hygiene guard`);
  }
}

if (process.exitCode) {
  process.exit(process.exitCode);
}

process.stdout.write(
  `[beta-release-docs] OK: docs ${shouldWrite ? "updated and " : ""}match ${installerName} (${installerSize} bytes, ${installerHash}, ${releaseDate})\n`,
);
