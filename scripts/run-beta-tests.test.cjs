const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readBetaTestPlan, parseBetaTestOptions, assertCompletedBetaPlan, executeBetaTestPlan } = require('./run-beta-tests.cjs');

const rootDir = path.resolve(__dirname, '..');
const file = path.join(rootDir, 'src/domain/quotePdf.test.ts');
const other = path.join(rootDir, 'src/domain/invoicePdf.test.ts');
const completed = (files = [file]) => ({ success: true, wasInterrupted: false, numTotalTestSuites: files.length, numPassedTestSuites: files.length, numTotalTests: 8, numPassedTests: 8, numFailedTests: 0, numFailedTestSuites: 0, numPendingTests: 0, numPendingTestSuites: 0, numTodoTests: 0, numRuntimeErrorTestSuites: 0, testResults: files.map(testFilePath => ({ testFilePath })) });

test('explicit inventory includes the invoice file even when its directory entry is reported as a link', () => {
  const config = require('../jest.config.cjs'); const files = readBetaTestPlan(rootDir, config);
  assert.equal(files.length, config.testMatch.length);
  assert(files.includes(path.join(rootDir, 'src/services/__tests__/invoiceGenerationService.test.ts')));
});

test('plans reject empty selection, globs, controls, traversal, duplicates and missing files', () => {
  for (const testMatch of [[], ['<rootDir>/src/**/*.test.ts'], ['<rootDir>/src/../src/domain/quotePdf.test.ts'], ['<rootDir>/src/domain/quotePdf.test.ts\n'], ['<rootDir>/src/domain/quotePdf.test.ts', '<rootDir>/src/domain/quotePdf.test.ts'], ['<rootDir>/src/domain/NO-SUCH-TEST.test.ts']]) {
    assert.throws(() => readBetaTestPlan(rootDir, { testMatch }));
  }
  assert.throws(() => readBetaTestPlan(rootDir, {}));
});

test('a plan cannot follow a directory junction outside its own source tree', () => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'bauplan-beta-plan-'));
  const source = path.join(fixture, 'src'); fs.mkdirSync(source);
  fs.symlinkSync(path.join(rootDir, 'src/domain'), path.join(source, 'outside'), process.platform === 'win32' ? 'junction' : 'dir');
  try {
    assert.throws(() => readBetaTestPlan(fixture, { testMatch: ['<rootDir>/src/outside/quotePdf.test.ts'] }), /inside src/);
  } finally {
    fs.unlinkSync(path.join(source, 'outside')); fs.rmdirSync(source); fs.rmdirSync(fixture);
  }
});

test('the entire src directory cannot be redirected outside the workspace', () => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'bauplan-beta-source-'));
  fs.symlinkSync(path.join(rootDir, 'src'), path.join(fixture, 'src'), process.platform === 'win32' ? 'junction' : 'dir');
  try {
    assert.throws(() => readBetaTestPlan(fixture, { testMatch: ['<rootDir>/src/domain/quotePdf.test.ts'] }), /inside the workspace/);
  } finally {
    fs.unlinkSync(path.join(fixture, 'src')); fs.rmdirSync(fixture);
  }
});

test('CI and existing coverage options are supported without changing test selection', () => {
  assert.deepEqual(parseBetaTestOptions(['--ci', '--runInBand', '--coverage', '--coverageReporters=json-summary', '--coverageReporters=json', '--coverageReporters=text', '--watchAll=false', '--no-cache', '--testTimeout', '15000']), { ci: true, runInBand: true, coverage: true, coverageReporters: ['json-summary', 'json', 'text'], cache: false, testTimeout: 15000 });
  assert.deepEqual(parseBetaTestOptions(['--maxWorkers=50%', '--silent']), { maxWorkers: '50%', silent: true });
  assert.deepEqual(parseBetaTestOptions(['--maxWorkers', '2']), { maxWorkers: 2 });
});

test('gate options cannot narrow, shard, skip, update snapshots, watch or replace configuration', () => {
  for (const args of [['src/domain/quotePdf.test.ts'], ['--testPathPattern=quote'], ['--onlyChanged'], ['--onlyFailures'], ['--shard=1/2'], ['--passWithNoTests'], ['--config=other.json'], ['--testMatch=**/*'], ['--watch'], ['--updateSnapshot'], ['--maxWorkers=0'], ['--maxWorkers=101%'], ['--testTimeout=-1'], ['--maxWorkers'], ['--coverageReporters=../reporter'], ['--runInBand', '--maxWorkers=2']]) assert.throws(() => parseBetaTestOptions(args));
});

test('the exact set of complete successful suite results is accepted regardless of ordering', () => {
  assertCompletedBetaPlan([file, other], completed([other, file]));
});

test('green summaries with missing, unexpected, duplicate or invalid paths fail closed', () => {
  assert.throws(() => assertCompletedBetaPlan([file, other], completed([file])), /incomplete/);
  assert.throws(() => assertCompletedBetaPlan([file], completed([other])), /incomplete/);
  assert.throws(() => assertCompletedBetaPlan([file, other], completed([file, file])), /incomplete/);
  assert.throws(() => assertCompletedBetaPlan([file, file], completed([file, file])), /incomplete/);
  assert.throws(() => assertCompletedBetaPlan([file], { ...completed(), testResults: [{ testFilePath: 'relative.test.ts' }] }), /Invalid/);
  assert.throws(() => assertCompletedBetaPlan([file], undefined), /missing/);
});

test('failed, interrupted, skipped, todo, empty and crashed runs are never full-gate success', () => {
  for (const patch of [{ success: false }, { wasInterrupted: true }, { numPassedTestSuites: 0 }, { numTotalTests: 0 }, { numFailedTests: 1 }, { numFailedTestSuites: 1 }, { numPendingTests: 1 }, { numPendingTestSuites: 1 }, { numTodoTests: 1 }, { numRuntimeErrorTestSuites: 1 }]) assert.throws(() => assertCompletedBetaPlan([file], { ...completed(), ...patch }), /failed/);
});

test('unknown, malformed or inconsistent counters cannot prove successful execution', () => {
  for (const patch of [{ numTotalTests: undefined }, { numPassedTests: NaN }, { numPendingTests: -1 }, { numTodoTests: '0' }, { wasInterrupted: undefined }, { success: 'true' }]) assert.throws(() => assertCompletedBetaPlan([file], { ...completed(), ...patch }), /Invalid/);
  assert.throws(() => assertCompletedBetaPlan([file], { ...completed(), numPassedTests: 7 }), /failed/);
});

test('Jest receives every explicit file in process; post-run verification cannot be bypassed by a green incomplete result', async () => {
  let observed;
  await executeBetaTestPlan(rootDir, [file, other], ['--runInBand'], async (argv, projects) => {
    observed = { argv, projects }; return { results: completed([other, file]) };
  });
  assert.deepEqual(observed, { argv: { runInBand: true, config: path.join(rootDir, 'jest.config.cjs'), _: [file, other], $0: 'beta-tests', runTestsByPath: true }, projects: [rootDir] });
  await assert.rejects(executeBetaTestPlan(rootDir, [file, other], [], async () => ({ results: completed([file]) })), /incomplete/);
});

test('unsupported flags fail before Jest is invoked; Jest errors are propagated', async () => {
  await assert.rejects(executeBetaTestPlan(rootDir, [file], ['--config=other.json'], async () => { throw new Error('must not run'); }), /Unsupported/);
  await assert.rejects(executeBetaTestPlan(rootDir, [file], [], async () => { throw new Error('test execution crashed'); }), /crashed/);
});
