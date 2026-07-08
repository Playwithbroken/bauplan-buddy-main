#!/usr/bin/env node

const { execFileSync } = require("child_process");

const expectedNodeMajor = 22;
const expectedNpmMajor = 11;

function fail(message) {
  process.stderr.write(`[runtime-check] ERROR: ${message}\n`);
  process.exitCode = 1;
}

function parseMajor(version, label) {
  const normalized = String(version).trim().replace(/^v/, "");
  const major = Number(normalized.split(".")[0]);

  if (!Number.isInteger(major)) {
    fail(`could not parse ${label} version "${version}"`);
    return null;
  }

  return major;
}

function readNpmVersion() {
  if (process.env.npm_execpath) {
    return execFileSync(process.execPath, [process.env.npm_execpath, "--version"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  }

  const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";

  return execFileSync(npmCommand, ["--version"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

const nodeVersion = process.version;
const npmVersion = readNpmVersion();
const nodeMajor = parseMajor(nodeVersion, "Node");
const npmMajor = parseMajor(npmVersion, "npm");

if (nodeMajor !== expectedNodeMajor) {
  fail(`expected Node ${expectedNodeMajor}.x, got ${nodeVersion}`);
}

if (npmMajor !== expectedNpmMajor) {
  fail(`expected npm ${expectedNpmMajor}.x, got ${npmVersion}`);
}

if (process.exitCode) {
  process.exit(process.exitCode);
}

process.stdout.write(`[runtime-check] OK: Node ${nodeVersion}, npm ${npmVersion}\n`);
