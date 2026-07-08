#!/usr/bin/env node

const { execFileSync } = require("child_process");

const allowedModerateException = {
  advisoryUrl: "https://github.com/advisories/GHSA-h67p-54hq-rp68",
  expiresOn: "2026-07-31",
  names: new Set([
    "@istanbuljs/load-nyc-config",
    "@jest/core",
    "@jest/expect",
    "@jest/globals",
    "@jest/reporters",
    "@jest/transform",
    "babel-jest",
    "babel-plugin-istanbul",
    "create-jest",
    "jest",
    "jest-circus",
    "jest-cli",
    "jest-config",
    "jest-resolve-dependencies",
    "jest-runner",
    "jest-runtime",
    "jest-snapshot",
    "js-yaml",
    "ts-jest",
  ]),
};

function runAudit() {
  const npmExecPath = process.env.npm_execpath;
  const command = npmExecPath ? process.execPath : "npm";
  const args = npmExecPath ? [npmExecPath, "audit", "--json"] : ["audit", "--json"];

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

function viaContainsAllowedAdvisory(vulnerability) {
  return (vulnerability.via || []).some((entry) => {
    if (typeof entry === "string") {
      return false;
    }

    return entry?.url === allowedModerateException.advisoryUrl;
  });
}

function isAllowedModerateException(name, vulnerability, vulnerabilities) {
  if (vulnerability.severity !== "moderate") {
    return false;
  }

  if (!allowedModerateException.names.has(name)) {
    return false;
  }

  if (viaContainsAllowedAdvisory(vulnerability)) {
    return true;
  }

  return (vulnerability.via || []).some((entry) => {
    if (typeof entry !== "string") {
      return false;
    }

    const nested = vulnerabilities[entry];
    return nested && isAllowedModerateException(entry, nested, vulnerabilities);
  });
}

const report = runAudit();
const vulnerabilities = report.vulnerabilities || {};
const failures = [];
const allowed = [];
const today = new Date().toISOString().slice(0, 10);
const exceptionExpired = today > allowedModerateException.expiresOn;

for (const [name, vulnerability] of Object.entries(vulnerabilities)) {
  const severity = vulnerability.severity || "unknown";

  if (severity === "critical" || severity === "high") {
    failures.push(`${name}: ${severity}`);
    continue;
  }

  if (severity === "moderate") {
    if (
      !exceptionExpired &&
      isAllowedModerateException(name, vulnerability, vulnerabilities)
    ) {
      allowed.push(name);
      continue;
    }

    failures.push(`${name}: ${severity}`);
  }
}

if (failures.length) {
  process.stderr.write(
    `[security-audit] ERROR: blocking vulnerabilities found:\n- ${failures.join("\n- ")}\n`
  );
  process.exit(1);
}

if (allowed.length) {
  process.stdout.write(
    `[security-audit] OK with documented dev-only exception until ${allowedModerateException.expiresOn}: ${allowed.length} moderate Jest/Istanbul js-yaml finding(s)\n`
  );
} else {
  process.stdout.write("[security-audit] OK: no moderate/high/critical vulnerabilities\n");
}
