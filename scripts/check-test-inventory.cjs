#!/usr/bin/env node

const fs = require("fs");
const path = require("path");

const rootDir = process.cwd();
const sourceDir = path.join(rootDir, "src");

const expectedBetaTests = [
  "src/app-capabilities.test.ts",
  "src/beta-smoke.test.ts",
  "src/electron-security.test.ts",
];

function toPosix(filePath) {
  return filePath.replace(/\\/g, "/");
}

function toRelative(filePath) {
  return toPosix(path.relative(rootDir, filePath));
}

function listFiles(directory) {
  if (!fs.existsSync(directory)) {
    return [];
  }

  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      return listFiles(fullPath);
    }

    return [fullPath];
  });
}

function normalizeTestMatch(value) {
  return value.replace("<rootDir>/", "").replace(/\\/g, "/");
}

const allTestFiles = listFiles(sourceDir)
  .map(toRelative)
  .filter(
    (filePath) =>
      /(^|\/)__tests__\/.*\.(test|spec)\.(ts|tsx|js|jsx)$/.test(filePath) ||
      /\.(test|spec)\.(ts|tsx|js|jsx)$/.test(filePath),
  )
  .sort();

const jestConfig = require(path.join(rootDir, "jest.config.cjs"));
const configuredBetaTests = (jestConfig.testMatch || [])
  .map(normalizeTestMatch)
  .sort();
const expectedSorted = [...expectedBetaTests].sort();

let hasError = false;

function fail(message) {
  hasError = true;
  process.stderr.write(`[test-inventory] ERROR: ${message}\n`);
}

if (configuredBetaTests.join("\n") !== expectedSorted.join("\n")) {
  fail(
    `jest.config.cjs beta testMatch changed. Expected ${expectedSorted.join(", ")}, got ${configuredBetaTests.join(", ")}`,
  );
}

for (const testPath of expectedBetaTests) {
  if (!allTestFiles.includes(testPath)) {
    fail(`configured beta test file is missing: ${testPath}`);
  }
}

const legacyTestFiles = allTestFiles.filter(
  (filePath) => !expectedBetaTests.includes(filePath),
);

if (hasError) {
  process.exit(1);
}

process.stdout.write(
  `[test-inventory] OK: ${expectedBetaTests.length} beta gate test file(s), ${legacyTestFiles.length} legacy/full-suite test file(s) kept outside npm run test\n`,
);
