#!/usr/bin/env node

const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const patchedAdvisoryVersions = new Map([
  [
    "https://github.com/advisories/GHSA-mh99-v99m-4gvg",
    new Set(["1.1.17", "2.1.3", "3.0.5", "5.0.8"]),
  ],
]);

const temporaryAdvisoryExceptions = new Map([
  [
    "https://github.com/advisories/GHSA-qwww-vcr4-c8h2",
    {
      packageName: "react-router",
      expiresAt: "2026-10-31",
      reason:
        "Bauplan Buddy uses declarative HashRouter routing and no unstable RSC APIs.",
    },
  ],
]);

const omitDev = process.argv.includes("--omit=dev");

function runAudit() {
  const npmExecPath = process.env.npm_execpath;
  const bundledNpmCli = path.join(
    path.dirname(process.execPath),
    "node_modules",
    "npm",
    "bin",
    "npm-cli.js",
  );
  const npmCli = npmExecPath?.includes("npm-cli")
    ? npmExecPath
    : fs.existsSync(bundledNpmCli)
      ? bundledNpmCli
      : null;
  const command = npmCli ? process.execPath : "npm";
  const auditArgs = ["audit", "--json"];
  if (omitDev) {
    auditArgs.push(npmExecPath && /pnpm(?:\.cjs)?$/i.test(npmExecPath) ? "--prod" : "--omit=dev");
  }
  const args = npmCli ? [npmCli, ...auditArgs] : auditArgs;

  try {
    const stdout = execFileSync(command, args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return JSON.parse(stdout);
  } catch (error) {
    const stdout = error.stdout?.toString() || "";
    if (!stdout.trim()) {
      throw error;
    }
    return JSON.parse(stdout);
  }
}

const report = runAudit();
const vulnerabilities = report.vulnerabilities || {};
const failures = [];
const acceptedBackports = new Set();
const acceptedExceptions = new Map();
const resolutionCache = new Map();

function readInstalledVersion(nodePath) {
  if (!nodePath || !nodePath.startsWith("node_modules/")) {
    return null;
  }

  try {
    const packageJsonPath = path.join(process.cwd(), nodePath, "package.json");
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));
    return typeof packageJson.version === "string" ? packageJson.version : null;
  } catch {
    return null;
  }
}

function isPatchedBackport(advisory, vulnerability) {
  const patchedVersions = patchedAdvisoryVersions.get(advisory.url);
  if (!patchedVersions || !vulnerability.nodes?.length) {
    return false;
  }

  const installedVersions = vulnerability.nodes.map(readInstalledVersion);
  const allNodesPatched = installedVersions.every(
    (version) => version && patchedVersions.has(version),
  );
  if (allNodesPatched) {
    acceptedBackports.add(
      `${advisory.name}: ${Array.from(new Set(installedVersions)).join(", ")}`,
    );
  }
  return allNodesPatched;
}

function isTemporaryException(advisory) {
  const exception = temporaryAdvisoryExceptions.get(advisory.url);
  if (!exception || exception.packageName !== advisory.name) {
    return false;
  }

  const expiresAt = new Date(`${exception.expiresAt}T23:59:59Z`);
  if (Number.isNaN(expiresAt.getTime()) || expiresAt < new Date()) {
    return false;
  }

  acceptedExceptions.set(advisory.url, exception);
  return true;
}

function isResolvedFinding(name, stack = new Set()) {
  if (resolutionCache.has(name)) {
    return resolutionCache.get(name);
  }
  if (stack.has(name)) {
    // npm audit can report effect cycles (for example app-builder-lib and
    // dmg-builder). The cycle is resolved only if every non-cyclic root is.
    return true;
  }

  const vulnerability = vulnerabilities[name];
  if (!vulnerability || !Array.isArray(vulnerability.via)) {
    return false;
  }

  const nextStack = new Set(stack).add(name);
  const resolved =
    vulnerability.via.length > 0 &&
    vulnerability.via.every((via) =>
      typeof via === "string"
        ? isResolvedFinding(via, nextStack)
        : isPatchedBackport(via, vulnerability) || isTemporaryException(via),
    );

  resolutionCache.set(name, resolved);
  return resolved;
}

for (const [name, vulnerability] of Object.entries(vulnerabilities)) {
  const severity = vulnerability.severity || "unknown";

  if (
    severity === "critical" ||
    severity === "high" ||
    severity === "moderate"
  ) {
    if (!isResolvedFinding(name)) {
      failures.push(`${name}: ${severity}`);
    }
  }
}

if (failures.length) {
  process.stderr.write(
    `[security-audit] ERROR: blocking vulnerabilities found:\n- ${failures.join("\n- ")}\n`
  );
  process.exit(1);
}

for (const backport of acceptedBackports) {
  process.stdout.write(
    `[security-audit] Patched backport verified: ${backport}\n`,
  );
}
for (const [url, exception] of acceptedExceptions) {
  process.stdout.write(
    `[security-audit] Temporary exception until ${exception.expiresAt}: ${exception.packageName} (${url}) - ${exception.reason}\n`,
  );
}
process.stdout.write(
  `[security-audit] OK: no unresolved moderate/high/critical vulnerabilities (${omitDev ? "production dependencies" : "all dependencies"})\n`,
);
