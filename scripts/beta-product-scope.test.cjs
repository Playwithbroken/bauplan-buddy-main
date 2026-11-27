const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');
const { productGroups, validateProductScope, findUnmappedReachable } = require('./beta-product-scope.cjs');

const workspace = path.resolve(__dirname, '..');
const checker = fs.readFileSync(path.join(__dirname, 'check-beta-changeset.cjs'), 'utf8');
const inventory = require('../jest.config.cjs').testMatch.map(file => file.replace('<rootDir>/', ''));
function readSet(name) {
  const match = checker.match(new RegExp(`const ${name} = new Set\\(\\[([\\s\\S]*?)\\]\\);`));
  assert.ok(match, `missing explicit ${name}`);
  return new Set([...match[1].matchAll(/"([^"]+)"/g)].map(entry => entry[1]));
}
function fixture(t) {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bauplan-product-scope-'));
  t.after(() => {
    assert.equal(path.dirname(rootDir), os.tmpdir());
    assert.ok(path.basename(rootDir).startsWith('bauplan-product-scope-'));
    fs.rmSync(rootDir, { recursive: true, force: true });
  });
  function write(file, content = 'export {};\n') {
    fs.mkdirSync(path.dirname(path.join(rootDir, file)), { recursive: true });
    fs.writeFileSync(path.join(rootDir, file), content);
  }
  write('src/Feature.ts'); write('src/Feature.test.ts');
  const group = { id: 'feature', files: ['src/Feature.ts'], tests: ['src/Feature.test.ts'], limitations: 'Synthetic fixture only.' };
  const options = { rootDir, groups: [group], baseFiles: new Set(), backendFiles: new Set(), testFiles: ['src/Feature.test.ts'] };
  return { rootDir, write, group, options };
}

test('validates exact grouped files and selected evidence, without inventing approval', t => {
  const { options } = fixture(t);
  assert.deepEqual(validateProductScope(options), { files: ['src/Feature.ts'], tests: ['src/Feature.test.ts'] });
});

test('current inventory owns exactly 182 sources, references 126 suites and includes every beta suite in the candidate', () => {
  const result = validateProductScope({ rootDir: workspace, baseFiles: readSet('allowedFiles'), backendFiles: readSet('backendSecurityFiles'), testFiles: inventory });
  assert.equal(productGroups.length, 11);
  assert.equal(result.files.length, 182);
  assert.equal(result.tests.length, 126);
  assert.equal(new Set(result.files).size, result.files.length);
  const candidate = new Set([...readSet('allowedFiles'), ...result.files, ...result.tests]);
  assert.deepEqual(inventory.filter(file => !candidate.has(file)), []);
});

test('rejects empty groups, unknown fields, invalid ids and missing limitations', t => {
  const { options, group } = fixture(t);
  for (const groups of [[], [null], [{ ...group, approved: true }], [{ ...group, id: '../feature' }], [{ ...group, limitations: '' }], [{ ...group, files: [] }], [{ ...group, tests: [] }]]) {
    assert.throws(() => validateProductScope({ ...options, groups }), /explicit groups|requires an id/);
  }
});

test('rejects unsafe paths, wildcards, test-as-source and source-as-evidence', t => {
  const { options, group } = fixture(t);
  for (const file of ['../Feature.ts', 'src/../Feature.ts', 'src/*.ts', 'C:/Feature.ts', 'src\\Feature.ts', 'src/Feature.test.ts']) {
    assert.throws(() => validateProductScope({ ...options, groups: [{ ...group, files: [file] }] }), /Invalid explicit product source path/);
  }
  assert.throws(() => validateProductScope({ ...options, groups: [{ ...group, tests: ['src/Feature.ts'] }] }), /Invalid explicit product test path/);
});

test('rejects missing source/evidence and evidence outside the declared beta inventory', t => {
  const { options, group } = fixture(t);
  assert.throws(() => validateProductScope({ ...options, groups: [{ ...group, files: ['src/Missing.ts'] }] }), /ENOENT/);
  assert.throws(() => validateProductScope({ ...options, groups: [{ ...group, tests: ['src/Missing.test.ts'] }] }), /ENOENT/);
  assert.throws(() => validateProductScope({ ...options, testFiles: [] }), /outside the beta inventory/);
});

test('rejects a declared beta suite forgotten by both the base and product candidate lists', t => {
  const { options, write } = fixture(t);
  write('src/Forgotten.test.ts');
  assert.throws(() => validateProductScope({ ...options, testFiles: [...options.testFiles, 'src/Forgotten.test.ts'] }), /Declared beta test is outside the release candidate: src\/Forgotten.test.ts/);
  assert.doesNotThrow(() => validateProductScope({ ...options, baseFiles: ['src/Forgotten.test.ts'], testFiles: [...options.testFiles, 'src/Forgotten.test.ts'] }));
});

test('rejects duplicate group ids and source ownership across groups', t => {
  const { options, group } = fixture(t);
  assert.throws(() => validateProductScope({ ...options, groups: [group, group] }), /Duplicate product group/);
  assert.throws(() => validateProductScope({ ...options, groups: [group, { ...group, id: 'other' }] }), /Duplicate product source ownership/);
});

test('rejects overlap with the base and separate backend changesets, including case aliases', t => {
  const { options } = fixture(t);
  assert.throws(() => validateProductScope({ ...options, baseFiles: ['src/feature.ts'] }), /Product\/base ownership overlap/);
  assert.throws(() => validateProductScope({ ...options, backendFiles: ['src/FEATURE.ts'] }), /Product\/backend ownership overlap/);
});

test('rejects duplicate evidence within a group but allows shared evidence across groups', t => {
  const { options, group, write } = fixture(t);
  assert.throws(() => validateProductScope({ ...options, groups: [{ ...group, tests: [...group.tests, ...group.tests] }] }), /Duplicate evidence test/);
  write('src/Second.ts');
  const result = validateProductScope({ ...options, groups: [group, { ...group, id: 'second', files: ['src/Second.ts'] }] });
  assert.deepEqual(result.tests, group.tests);
});

test('rejects path casing aliases and directories posing as source files', t => {
  const { options, group, rootDir } = fixture(t);
  assert.throws(() => validateProductScope({ ...options, groups: [{ ...group, files: ['src/FEATURE.ts'] }] }), /canonical path|ENOENT/);
  fs.mkdirSync(path.join(rootDir, 'src/Directory.ts'));
  assert.throws(() => validateProductScope({ ...options, groups: [{ ...group, files: ['src/Directory.ts'] }] }), /must remain inside src/);
});

test('rejects a junction/symlink escaping src', t => {
  const { options, group, rootDir, write } = fixture(t);
  write('private/Secret.ts');
  fs.symlinkSync(path.join(rootDir, 'private'), path.join(rootDir, 'src/escape'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => validateProductScope({ ...options, groups: [{ ...group, files: ['src/escape/Secret.ts'] }] }), /must remain inside src/);
});

test('rejects redirecting the entire src tree outside the workspace', t => {
  const { options, rootDir } = fixture(t);
  const sibling = fs.mkdtempSync(path.join(os.tmpdir(), 'bauplan-product-scope-'));
  t.after(() => { assert.equal(path.dirname(sibling), os.tmpdir()); assert.ok(path.basename(sibling).startsWith('bauplan-product-scope-')); fs.rmSync(sibling, { recursive: true, force: true }); });
  const redirected = path.join(rootDir, 'redirected');
  fs.mkdirSync(redirected);
  fs.symlinkSync(sibling, path.join(redirected, 'src'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => validateProductScope({ ...options, rootDir: redirected }), /src must remain inside the workspace/);
});

test('unknown reachable dirty files still fail; unrelated files are not automatically included', () => {
  const entries = ['src/Feature.ts', 'src/NewFeature.ts', 'src/Unrelated.ts', 'dist/generated.ts'].map(filePath => ({ filePath, status: '??' }));
  const closure = new Set(['src/Feature.ts', 'src/NewFeature.ts', 'dist/generated.ts']);
  assert.deepEqual(findUnmappedReachable(entries, closure, new Set(['src/Feature.ts']), file => file.startsWith('dist/')), [{ filePath: 'src/NewFeature.ts', status: '??' }]);
});

test('real checker CLI rejects an unreviewed import and accepts the mapped fixture', t => {
  const { rootDir, write } = fixture(t);
  for (const file of [...productGroups.flatMap(group => group.files), ...inventory]) write(file);
  for (const name of ['check-beta-changeset.cjs', 'beta-product-scope.cjs', 'run-beta-tests.cjs']) {
    write(`scripts/${name}`, fs.readFileSync(path.join(__dirname, name), 'utf8'));
  }
  write('docs/COMMIT_GROUPING_v0.0.1.md', fs.readFileSync(path.join(workspace, 'docs/COMMIT_GROUPING_v0.0.1.md'), 'utf8'));
  write('jest.config.cjs', `module.exports = ${JSON.stringify({ testMatch: inventory.map(file => `<rootDir>/${file}`) })};\n`);
  write('tsconfig.app.json', JSON.stringify({ compilerOptions: { moduleResolution: 'bundler', module: 'esnext' }, include: ['src'] }));
  write('src/main.tsx'); write('src/UnreviewedFeature.ts');
  const init = spawnSync('git', ['init', '--quiet'], { cwd: rootDir, encoding: 'utf8', windowsHide: true });
  assert.equal(init.status, 0, init.stderr || init.error?.message);
  // Only the disposable fixture has a baseline commit; never stage this workspace.
  const add = spawnSync('git', ['add', '--', 'src/main.tsx'], { cwd: rootDir, encoding: 'utf8', windowsHide: true });
  assert.equal(add.status, 0, add.stderr);
  const baseline = spawnSync('git', ['-c', 'user.name=Scope Fixture', '-c', 'user.email=scope@fixture.invalid', '-c', 'commit.gpgSign=false', '-c', 'core.hooksPath=disabled-fixture-hooks', 'commit', '--quiet', '-m', 'Synthetic entrypoint baseline'], { cwd: rootDir, encoding: 'utf8', windowsHide: true });
  assert.equal(baseline.status, 0, baseline.stderr);
  write('src/main.tsx', "import './UnreviewedFeature';\n");
  const run = () => spawnSync(process.execPath, ['scripts/check-beta-changeset.cjs', '--check-import-closure'], {
    cwd: rootDir, encoding: 'utf8', windowsHide: true,
    env: { ...process.env, NODE_PATH: [path.join(workspace, 'node_modules'), process.env.NODE_PATH].filter(Boolean).join(path.delimiter) },
  });
  const rejected = run();
  assert.equal(rejected.status, 1, rejected.stderr);
  assert.match(rejected.stderr, /reachable dirty file is missing from beta allowlist: src\/UnreviewedFeature.ts/);
  write('src/main.tsx');
  const accepted = run();
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.match(accepted.stdout, /no reachable dirty file is outside the allowlist/);
});

