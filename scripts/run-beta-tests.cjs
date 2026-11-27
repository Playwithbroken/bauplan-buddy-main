#!/usr/bin/env node

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function within(parent, child) {
  const relative = path.relative(parent, child);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function readBetaTestPlan(rootDir, config) {
  if (!Array.isArray(config.testMatch) || !config.testMatch.length) throw new Error('Beta testMatch must contain explicit test files');
  const sourceDir = fs.realpathSync(path.join(rootDir, 'src'));
  if (!within(fs.realpathSync(rootDir), sourceDir)) throw new Error('Beta src directory must remain inside the workspace');
  const seen = new Set();
  return config.testMatch.map(pattern => {
    if (typeof pattern !== 'string' || !/^<rootDir>\/src\/(?:[A-Za-z0-9_.-]+\/)*[A-Za-z0-9_.-]+\.test\.tsx?$/.test(pattern)) {
      throw new Error(`Beta testMatch must be an explicit src test file: ${pattern}`);
    }
    const relative = pattern.slice('<rootDir>/'.length);
    if (relative.split('/').some(segment => segment === '.' || segment === '..')) throw new Error(`Invalid beta test path: ${relative}`);
    const file = path.resolve(rootDir, relative);
    const realFile = fs.realpathSync(file);
    if (!within(sourceDir, realFile) || !fs.statSync(file).isFile()) throw new Error(`Beta test must be a file inside src: ${relative}`);
    // Also reject aliases to the same physical file, including Windows case aliases.
    const identity = process.platform === 'win32' ? realFile.toLowerCase() : realFile;
    if (seen.has(identity)) throw new Error(`Duplicate beta test file: ${relative}`);
    seen.add(identity);
    return file;
  });
}

function parseBetaTestOptions(args) {
  const options = {};
  const booleans = { '--runInBand': 'runInBand', '--ci': 'ci', '--coverage': 'coverage', '--silent': 'silent', '--verbose': 'verbose', '--detectOpenHandles': 'detectOpenHandles' };
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (Object.hasOwn(booleans, arg)) { options[booleans[arg]] = true; continue; }
    if (arg === '--no-cache') { options.cache = false; continue; }
    if (arg === '--watchAll=false' || arg === '--watch=false') continue;
    const match = /^(--maxWorkers|--testTimeout|--coverageReporters)(?:=(.*))?$/.exec(arg);
    if (!match) throw new Error(`Unsupported beta-gate option: ${arg}. Use npx jest for targeted or watch-mode diagnostics; npm test always verifies the full beta inventory.`);
    const value = match[2] ?? args[++index];
    if (match[1] === '--coverageReporters') {
      if (!['json-summary', 'json', 'text', 'text-summary', 'lcov', 'html'].includes(value)) throw new Error(`Invalid coverage reporter: ${value}`);
      (options.coverageReporters ??= []).push(value);
    } else if (match[1] === '--maxWorkers') {
      if (typeof value !== 'string' || !/^[1-9]\d*%?$/.test(value) || !Number.isSafeInteger(Number(value.replace('%', ''))) || (value.endsWith('%') && Number(value.slice(0, -1)) > 100)) throw new Error('maxWorkers must be a positive integer or 1-100%');
      options.maxWorkers = value.endsWith('%') ? value : Number(value);
    } else {
      if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) throw new Error('testTimeout must be a positive integer');
      options.testTimeout = Number(value);
    }
  }
  if (options.runInBand && options.maxWorkers) throw new Error('Choose runInBand or maxWorkers, not both');
  return options;
}

function assertCompletedBetaPlan(files, results) {
  if (!files.length || !results || !Array.isArray(results.testResults)) throw new Error('Beta test results are missing');
  const counts = ['numTotalTestSuites', 'numPassedTestSuites', 'numTotalTests', 'numPassedTests', 'numFailedTests', 'numFailedTestSuites', 'numPendingTests', 'numPendingTestSuites', 'numTodoTests', 'numRuntimeErrorTestSuites'];
  if (counts.some(field => !Number.isSafeInteger(results[field]) || results[field] < 0) || typeof results.success !== 'boolean' || typeof results.wasInterrupted !== 'boolean') throw new Error('Invalid beta test result counts');
  const key = file => process.platform === 'win32' ? path.resolve(file).toLowerCase() : path.resolve(file);
  const expected = new Set(files.map(key));
  const executed = results.testResults.map(result => {
    if (typeof result.testFilePath !== 'string' || !path.isAbsolute(result.testFilePath)) throw new Error('Invalid beta test result path');
    return key(result.testFilePath);
  });
  const actual = new Set(executed);
  const missing = [...expected].filter(file => !actual.has(file));
  const extra = [...actual].filter(file => !expected.has(file));
  if (expected.size !== files.length || actual.size !== executed.length || missing.length || extra.length || results.numTotalTestSuites !== files.length) {
    throw new Error(`Beta inventory incomplete: expected ${files.length}, received ${executed.length}; missing: ${missing.join(', ') || 'none'}; unexpected: ${extra.join(', ') || 'none'}`);
  }
  if (!results.success || results.wasInterrupted || results.numPassedTestSuites !== files.length || results.numTotalTests <= 0 || results.numPassedTests !== results.numTotalTests || results.numFailedTests || results.numFailedTestSuites || results.numPendingTests || results.numPendingTestSuites || results.numTodoTests || results.numRuntimeErrorTestSuites) {
    throw new Error('Beta gate failed: failed, skipped, unfinished or interrupted tests are not a complete passing run');
  }
}

async function executeBetaTestPlan(rootDir, files, args, runCLI = require('jest').runCLI) {
  // In-process API avoids the Windows command-line limit for long workspace paths.
  const options = parseBetaTestOptions(args);
  const { results } = await runCLI({ ...options, config: path.join(rootDir, 'jest.config.cjs'), _: files, $0: 'beta-tests', runTestsByPath: true }, [rootDir]);
  assertCompletedBetaPlan(files, results);
  return results;
}

async function main() {
  const rootDir = path.resolve(__dirname, '..');
  const args = process.argv.slice(2);
  parseBetaTestOptions(args); // Reject narrowing/config overrides before running anything.
  const inventory = spawnSync(process.execPath, [path.join(__dirname, 'check-test-inventory.cjs')], { cwd: rootDir, stdio: 'inherit', windowsHide: true });
  if (inventory.error || inventory.status !== 0) throw new Error('Beta test inventory check failed');
  const files = readBetaTestPlan(rootDir, require(path.join(rootDir, 'jest.config.cjs')));
  const results = await executeBetaTestPlan(rootDir, files, args);
  process.stdout.write(`[beta-tests] OK: all ${files.length} declared beta suites / ${results.numTotalTests} tests executed and passed; none skipped\n`);
}

module.exports = { readBetaTestPlan, parseBetaTestOptions, assertCompletedBetaPlan, executeBetaTestPlan };
if (require.main === module) main().catch(error => { process.stderr.write(`[beta-tests] ERROR: ${error.message}\n`); process.exitCode = 1; });
