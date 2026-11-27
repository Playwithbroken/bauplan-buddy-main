const assert = require('node:assert/strict');
const test = require('node:test');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const yaml = require('js-yaml');
const { START, END, inspectInstallerMetadata, renderArtifactObservation, updateArtifactObservation, assertArtifactObservationMatches, prepareArtifactDocUpdates } = require('./release-artifact-docs.cjs');

const root = path.resolve(__dirname, '..');
const version = '0.0.2-beta.17';
const installerName = `Bauplan Buddy Setup ${version}.exe`;
const bytes = Buffer.from('SYNTHETIC INSTALLER BYTES - NEVER EXECUTED');
const sha512 = crypto.createHash('sha512').update(bytes).digest('base64');
const metadata = { version, files: [{ url: installerName, sha512, size: bytes.length }], path: installerName, sha512, releaseDate: '2026-09-30T14:30:40.083Z' };
const inspect = data => inspectInstallerMetadata(bytes, yaml.dump(data), version, installerName);
const observation = inspect(metadata);
const older = { ...observation, installerSize: 1234, installerHash: 'A'.repeat(64), releaseDate: '2026-08-27T15:00:56.608Z' };
const before = '# Historical QA\n\nInstaller-Gate-Lauf: 27.08.2026\n\n';
const after = '\n\nArtefakt-Nachkontrolle vom 27.08.2026: bestanden.\n2026-08-27T15:00:56.608Z\nSHA256 ' + 'B'.repeat(64) + '\n- [x] historical smoke\n- [ ] new Windows QA\n';
const document = before + renderArtifactObservation(older) + after;
const docPaths = ['docs/DESKTOP_BETA_STATUS.md', 'docs/RELEASE_0.0.2-beta.17.md', 'docs/DESKTOP_BETA_MANUAL_QA.md', 'docs/RELEASE_v0.0.1_CHECKLIST.md'];

test('observation hashes the actual bytes and matches both SHA512 fields, size, version and filename', () => {
  assert.equal(observation.installerSize, bytes.length);
  assert.equal(observation.installerHash, crypto.createHash('sha256').update(bytes).digest('hex').toUpperCase());
  assert.equal(observation.installerSha512, sha512);
  assert.equal(observation.releaseDate, metadata.releaseDate);
  assert.deepEqual(inspectInstallerMetadata(bytes, yaml.dump(metadata).replace(/'2026-09-30T14:30:40.083Z'/, '2026-09-30T14:30:40.083Z'), version, installerName), observation);
});

test('metadata rejects a mismatch in either hash field, size, version or target filename', () => {
  for (const data of [{ ...metadata, sha512: 'A'.repeat(86) + '==' }, { ...metadata, files: [{ ...metadata.files[0], sha512: 'A'.repeat(86) + '==' }] }, { ...metadata, files: [{ ...metadata.files[0], size: bytes.length + 1 }] }, { ...metadata, version: '0.0.2-beta.18' }, { ...metadata, path: '../other.exe' }, { ...metadata, files: [{ ...metadata.files[0], url: 'https://example.test/other.exe' }] }]) assert.throws(() => inspect(data));
});

test('ambiguous YAML, unknown fields, extra files and invalid or noncanonical dates fail closed', () => {
  for (const data of [null, [], { ...metadata, extra: 'ignored?' }, { ...metadata, files: [] }, { ...metadata, files: [metadata.files[0], metadata.files[0]] }, { ...metadata, files: [{ ...metadata.files[0], extra: 'ignored?' }] }, ...['2026-02-30T00:00:00.000Z', '2026-10-12', '2026-09-30T14:30:40+00:00', null].map(releaseDate => ({ ...metadata, releaseDate }))]) assert.throws(() => inspect(data));
  assert.throws(() => inspectInstallerMetadata(bytes, yaml.dump(metadata) + 'version: duplicate\n', version, installerName));
  assert.throws(() => inspectInstallerMetadata(bytes, ' '.repeat(16385), version, installerName));
  assert.throws(() => inspectInstallerMetadata(Buffer.alloc(0), yaml.dump(metadata), version, installerName));
});

test('updates change only the bounded observation; historical dates, hashes and checkboxes are byte-identical', () => {
  const updated = updateArtifactObservation(document, observation);
  assert.equal(updated, before + renderArtifactObservation(observation) + after);
  assertArtifactObservationMatches(updated, observation);
  assert.equal(updateArtifactObservation(updated, observation), updated);
  assert.match(updated, /Freigabestatus: NICHT FREIGEGEBEN/);
  assert(!updated.includes('Installer-Gate-Lauf: 30.09.2026'));
});

test('LF, CRLF and mixed documents preserve everything outside the observation and its own line-ending style', () => {
  for (const eol of ['\n', '\r\n']) {
    const source = before.replace(/\n/g, '\r\n') + renderArtifactObservation(older, eol) + after;
    assert.equal(updateArtifactObservation(source, observation), before.replace(/\n/g, '\r\n') + renderArtifactObservation(observation, eol) + after);
  }
});

test('missing, duplicate, reversed, empty and inline marker blocks are never broadly rewritten', () => {
  for (const source of ['no markers', START + '\ntext', END + '\n' + START, START + '\n' + START + '\n' + END, START + '\n' + END + '\n' + END, 'inline ' + START + '\ntext\n' + END, START + 'inline\n' + END, START + '\ntext' + END, START + '\ntext\n' + END + 'tail', START + END]) {
    assert.throws(() => updateArtifactObservation(source, observation));
  }
});

test('the checker reads the bounded block, not matching hash strings elsewhere or a manual approval claim', () => {
  assert.throws(() => assertArtifactObservationMatches(document + '\n' + JSON.stringify(observation), observation), /does not match/);
  assert.throws(() => assertArtifactObservationMatches(renderArtifactObservation(observation).replace('NICHT FREIGEGEBEN', 'FREIGEGEBEN'), observation), /does not match/);
  assert.throws(() => renderArtifactObservation({ ...observation, installerSha512: 'bad' }));
  assert.throws(() => renderArtifactObservation({ ...observation, version: '1.0.0\nprivate' }));
});

test('every document is validated before a batch of edits is returned', () => {
  const docs = [{ path: 'first.md', source: document }, { path: 'bad.md', source: 'missing markers' }];
  const original = JSON.stringify(docs);
  assert.throws(() => prepareArtifactDocUpdates(docs, observation));
  assert.equal(JSON.stringify(docs), original);
});

function fixture(t) {
  const scratch = path.join(root, 'tmp', 'release-doc-qa'); fs.mkdirSync(scratch, { recursive: true });
  const directory = fs.mkdtempSync(path.join(scratch, 'run-'));
  t.after(() => {
    const resolved = fs.realpathSync(directory);
    assert(path.isAbsolute(resolved) && path.dirname(resolved) === fs.realpathSync(scratch) && path.basename(resolved).startsWith('run-'));
    fs.rmSync(resolved, { recursive: true, force: true });
  });
  const write = (name, data) => { const file = path.join(directory, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data); };
  for (const file of ['package.json', '.github/workflows/desktop-release.yml', '.github/workflows/ci-cd.yml', 'scripts/check-security-audit.cjs', 'scripts/desktop-release-preflight.cjs', 'scripts/verify-desktop-release.cjs']) write(file, fs.readFileSync(path.join(root, file)));
  write(`release/${installerName}`, bytes); write('release/beta.yml', yaml.dump(metadata));
  const footer = '\ntest:inventory\nartifact:hygiene\ndocs/COMPLIANCE_AND_BANKING_ROADMAP.md\n';
  for (const file of [...docPaths, 'README.md', 'docs/DESKTOP_BETA_IMPORT_GRAPH.md', 'docs/DESKTOP_RELEASE_PIPELINE.md', 'docs/COMPLIANCE_AND_BANKING_ROADMAP.md']) write(file, document + footer);
  const sources = () => docPaths.map(file => fs.readFileSync(path.join(directory, file), 'utf8'));
  const run = (...args) => spawnSync(process.execPath, [path.join(root, 'scripts/check-beta-release-docs.cjs'), ...args], { cwd: directory, encoding: 'utf8', windowsHide: true });
  return { directory, write, sources, run, footer };
}

test('real CLI check is read-only; write mode updates only fixture blocks and repeats without changes', t => {
  const f = fixture(t); const initial = f.sources();
  const check = f.run(); assert.equal(check.status, 1, check.stdout + check.stderr); assert.deepEqual(f.sources(), initial);
  const update = f.run('--write'); assert.equal(update.status, 0, update.stdout + update.stderr);
  for (const source of f.sources()) assert.equal(source, before + renderArtifactObservation(observation) + after + f.footer);
  const updated = f.sources(); assert.equal(f.run('--write').status, 0); assert.deepEqual(f.sources(), updated);
  assert.equal(f.run().status, 0); assert.match(update.stdout, /no QA approval recorded/);
});

test('real CLI refuses all fixture writes after mismatched metadata, unsafe workflow or a malformed fourth document', t => {
  for (const failure of ['hash', 'workflow', 'marker']) {
    const f = fixture(t);
    if (failure === 'hash') f.write('release/beta.yml', yaml.dump({ ...metadata, sha512: 'wrong' }));
    if (failure === 'workflow') f.write('.github/workflows/desktop-release.yml', 'unsafe workflow');
    if (failure === 'marker') f.write(docPaths[3], 'missing markers\n');
    const initial = f.sources(); const result = f.run('--write');
    assert.equal(result.status, 1, result.stdout + result.stderr); assert.deepEqual(f.sources(), initial);
  }
});
