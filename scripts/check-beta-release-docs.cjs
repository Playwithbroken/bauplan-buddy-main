#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const { inspectInstallerMetadata, assertArtifactObservationMatches, prepareArtifactDocUpdates } = require("./release-artifact-docs.cjs");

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
const desktopReleasePreflightPath = path.join(
  rootDir,
  "scripts",
  "desktop-release-preflight.cjs",
);
const verifyDesktopReleasePath = path.join(
  rootDir,
  "scripts",
  "verify-desktop-release.cjs",
);

const docsToCheck = [
  "docs/DESKTOP_BETA_STATUS.md",
  "docs/RELEASE_0.0.2-beta.17.md",
  "docs/DESKTOP_BETA_MANUAL_QA.md",
  "docs/RELEASE_v0.0.1_CHECKLIST.md",
];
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

const betaMetadata = fs.readFileSync(betaMetadataPath, "utf8");
const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));
let observation;
try {
  const before = fs.statSync(installerPath);
  observation = inspectInstallerMetadata(fs.readFileSync(installerPath), betaMetadata, packageJson.version, installerName);
  const after = fs.statSync(installerPath);
  if (before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ino !== after.ino) throw new Error("Installer changed during observation");
} catch (error) {
  fail(error.message);
  process.exit(process.exitCode);
}
const { installerSize, installerHash, releaseDate } = observation;
const desktopReleaseWorkflow = fs.readFileSync(desktopReleaseWorkflowPath, "utf8");
const ciWorkflow = fs.readFileSync(ciWorkflowPath, "utf8");
const securityAuditScript = fs.readFileSync(securityAuditScriptPath, "utf8");
const desktopReleasePreflight = fs.readFileSync(
  desktopReleasePreflightPath,
  "utf8",
);
const installerGate = packageJson.scripts?.["quality:desktop-beta:installer"] || "";
const securityAudit = packageJson.scripts?.["audit:security"] || "";
const productionAudit = packageJson.scripts?.["audit:prod"] || "";
const artifactHygiene = packageJson.scripts?.["artifact:hygiene"] || "";
const qualityBeta = packageJson.scripts?.["quality:beta"] || "";
const testInventory = packageJson.scripts?.["test:inventory"] || "";
const unsignedBuild = packageJson.scripts?.["build:desktop:win:unsigned"] || "";
const unpackedBuild = packageJson.scripts?.["build:desktop:win:unpacked"] || "";
const publishedWindowsBuild = packageJson.scripts?.["build:desktop:publish:win:internal"] || "";
const publishedMacBuild = packageJson.scripts?.["build:desktop:publish:mac:internal"] || "";
const unsignedVerify = packageJson.scripts?.["verify:desktop-release:win:unsigned"] || "";
const signedVerify = packageJson.scripts?.["verify:desktop-release:win:signed"] || "";
const unpackedVerify = packageJson.scripts?.["verify:desktop-release:win:unpacked"] || "";
const desktopPublishConfig = Array.isArray(packageJson.build?.publish)
  ? packageJson.build.publish
  : [];
const expectedUpdateProvider = desktopPublishConfig.find(
  (entry) => entry?.provider === "generic",
);

if (
  desktopPublishConfig.length !== 1 ||
  expectedUpdateProvider?.url !== "https://updates.bauplanbuddy.com/desktop"
) {
  fail(
    "desktop updater must use only the pinned generic HTTPS origin https://updates.bauplanbuddy.com/desktop",
  );
}

if (!installerGate.includes("npm run release:beta:docs")) {
  fail("quality:desktop-beta:installer does not include release:beta:docs or its update variant");
}

if (!securityAudit.includes("scripts/check-security-audit.cjs")) {
  fail("audit:security must use the documented beta security audit guard");
}

if (
  !productionAudit.includes("scripts/check-security-audit.cjs") ||
  !productionAudit.includes("--omit=dev")
) {
  fail("audit:prod must use the security audit guard for production dependencies");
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

for (const severity of ["moderate", "high", "critical"]) {
  if (!securityAuditScript.includes(`severity === "${severity}"`)) {
    fail(`security audit guard must block ${severity} findings`);
  }
}

if (securityAuditScript.includes("allowedModerateException")) {
  fail("security audit guard must not contain a moderate-finding exception");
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

if (!signedVerify.includes("--expectSigned=true")) {
  fail("verify:desktop-release:win:signed must require a valid Authenticode signature");
}

if (
  !desktopReleasePreflight.includes("WINDOWS_SIGNING_CERT_SHA256") ||
  desktopReleasePreflight.includes("continuing with unsigned artifacts")
) {
  fail("desktop publish preflight must fail closed on missing Windows signing trust data");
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

if (
  !desktopReleaseWorkflow.includes("WINDOWS_SIGNING_CERT_SHA256") ||
  !desktopReleaseWorkflow.includes(
    "--expectSigned=${{ github.event_name == 'push' || github.event.inputs.publish == 'true' }}",
  )
) {
  fail("desktop release workflow must verify published Windows artifacts as signed");
}

if (!desktopReleaseWorkflow.includes("npm run quality:beta")) {
  fail("desktop release workflow must run quality:beta before desktop artifacts are built");
}

if (
  !desktopReleaseWorkflow.includes("npm run prepare:einvoice-validator") ||
  !desktopReleaseWorkflow.includes("--config.forceCodeSigning=true") ||
  !publishedWindowsBuild.includes("--config.forceCodeSigning=true")
) {
  fail("published Windows builds must prepare the pinned validator runtime and force code signing");
}

if (
  !desktopReleaseWorkflow.includes("default: false") ||
  !desktopReleaseWorkflow.includes("release_tag:") ||
  !desktopReleaseWorkflow.includes("--tag=${{ env.RELEASE_TAG }}") ||
  desktopReleaseWorkflow.includes("manual-{0}") ||
  !desktopReleasePreflight.includes(
    "Publishing requires an explicit version tag matching package.json.",
  )
) {
  fail("desktop publishing must require an explicit version-matching release tag");
}

if (
  !desktopReleaseWorkflow.includes("--publish never") ||
  !publishedWindowsBuild.includes("--publish never") ||
  !publishedMacBuild.includes("--publish never")
) {
  fail("desktop artifact builds must leave publication to the explicit GitHub release step");
}

for (const macTrustBoundary of [
  "APPLE_TEAM_ID",
  '"codesign"',
  '"spctl"',
  '"stapler"',
  "TeamIdentifier=",
]) {
  if (!fs.readFileSync(verifyDesktopReleasePath, "utf8").includes(macTrustBoundary)) {
    fail(`desktop release verifier must enforce macOS trust boundary ${macTrustBoundary}`);
  }
}
if (
  !publishedMacBuild.includes("--config.forceCodeSigning=true") ||
  !desktopReleaseWorkflow.includes("APPLE_APP_SPECIFIC_PASSWORD") ||
  !desktopReleaseWorkflow.includes(
    "--expectSigned=${{ github.event_name == 'push' || github.event.inputs.publish == 'true' }}",
  )
) {
  fail("published macOS builds must be signed, notarized and verified on macOS");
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

// No document update may run after a failed metadata, workflow or safety gate.
try {
  const documents = docsToCheck.map(docPath => ({ path: docPath, source: readText(docPath) }));
  if (shouldWrite) {
    const updates = prepareArtifactDocUpdates(documents, observation);
    for (const doc of updates) if (doc.updated !== doc.source) writeText(doc.path, doc.updated);
  }
  for (const docPath of docsToCheck) assertArtifactObservationMatches(readText(docPath), observation);
} catch (error) {
  fail(error.message);
  process.exit(process.exitCode);
}

process.stdout.write(
  `[beta-release-docs] OK: bounded artifact observations ${shouldWrite ? "updated and " : ""}match ${installerName} (${installerSize} bytes, ${installerHash}, ${releaseDate}); no QA approval recorded\n`,
);
