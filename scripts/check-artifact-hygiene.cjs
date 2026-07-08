#!/usr/bin/env node

const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const rootDir = process.cwd();

const ignoredArtifactPaths = [
  "dist",
  "release",
  "playwright-report",
  "playwright-beta-report",
  ".playwright-mcp",
  "test-results",
  "test-results-beta",
  ".claude",
];

const requiredGitignoreEntries = [
  "dist",
  "release/",
  "coverage",
  "playwright-report",
  "playwright-beta-report",
  ".playwright-mcp/",
  "test-results",
  "test-results-beta",
  ".claude/",
];

function git(args) {
  return execFileSync("git", args, {
    cwd: rootDir,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  })
    .trim()
    .split(/\r?\n/)
    .filter(Boolean);
}

function fail(message) {
  process.stderr.write(`[artifact-hygiene] ERROR: ${message}\n`);
  process.exitCode = 1;
}

const gitignore = fs.readFileSync(path.join(rootDir, ".gitignore"), "utf8");

for (const entry of requiredGitignoreEntries) {
  const hasEntry = gitignore
    .split(/\r?\n/)
    .map((line) => line.trim())
    .includes(entry);

  if (!hasEntry) {
    fail(`.gitignore is missing generated artifact entry: ${entry}`);
  }
}

const trackedArtifactFiles = git(["ls-files", ...ignoredArtifactPaths]);

if (trackedArtifactFiles.length > 0) {
  fail(
    `generated artifact path(s) are tracked: ${trackedArtifactFiles.slice(0, 20).join(", ")}`,
  );
}

const trackedCoverageFiles = git(["ls-files", "coverage"]);

if (process.exitCode) {
  process.exit(process.exitCode);
}

process.stdout.write(
  `[artifact-hygiene] OK: generated artifact paths are ignored and untracked; ${trackedCoverageFiles.length} historical coverage file(s) remain tracked for a separate cleanup\n`,
);
