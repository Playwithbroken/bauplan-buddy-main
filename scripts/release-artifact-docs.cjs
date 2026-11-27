const crypto = require('node:crypto');
const yaml = require('js-yaml');

const START = '<!-- bauplan:artifact-observation:v1:start -->';
const END = '<!-- bauplan:artifact-observation:v1:end -->';

function plainRecord(value, keys) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every(key => keys.includes(key));
}

function canonicalSha512(value) {
  return typeof value === 'string' && /^[A-Za-z0-9+/]{86}==$/.test(value) && Buffer.from(value, 'base64').length === 64 && Buffer.from(value, 'base64').toString('base64') === value;
}

function validateObservation(values) {
  if (!values || typeof values.version !== 'string' || !/^\d+\.\d+\.\d+(?:-[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*)?$/.test(values.version) || values.installerName !== `Bauplan Buddy Setup ${values.version}.exe` || !Number.isSafeInteger(values.installerSize) || values.installerSize <= 0 || typeof values.installerHash !== 'string' || !/^[A-F0-9]{64}$/.test(values.installerHash) || !canonicalSha512(values.installerSha512) || typeof values.releaseDate !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(values.releaseDate) || !Number.isFinite(Date.parse(values.releaseDate)) || new Date(values.releaseDate).toISOString() !== values.releaseDate) {
    throw new Error('Invalid installer observation');
  }
}

function inspectInstallerMetadata(bytes, metadataSource, expectedVersion, installerName) {
  if (!Buffer.isBuffer(bytes) || !bytes.length || typeof metadataSource !== 'string' || Buffer.byteLength(metadataSource, 'utf8') > 16384) throw new Error('Invalid installer or oversized beta metadata');
  const metadata = yaml.load(metadataSource, { schema: yaml.JSON_SCHEMA });
  if (!plainRecord(metadata, ['version', 'files', 'path', 'sha512', 'releaseDate']) || metadata.version !== expectedVersion || metadata.path !== installerName || !Array.isArray(metadata.files) || metadata.files.length !== 1) throw new Error('beta.yml must identify exactly the expected version and installer');
  const entry = metadata.files[0];
  if (!plainRecord(entry, ['url', 'sha512', 'size']) || entry.url !== installerName || entry.size !== bytes.length) throw new Error('beta.yml installer entry or size differs from the actual file');
  const values = { version: expectedVersion, installerName, installerSize: bytes.length, installerHash: crypto.createHash('sha256').update(bytes).digest('hex').toUpperCase(), installerSha512: crypto.createHash('sha512').update(bytes).digest('base64'), releaseDate: metadata.releaseDate };
  validateObservation(values);
  if (metadata.sha512 !== values.installerSha512 || entry.sha512 !== values.installerSha512) throw new Error('beta.yml SHA512 differs from the actual installer');
  return values;
}

function renderArtifactObservation(values, eol = '\n') {
  validateObservation(values);
  return [START, '## Vorhandenes Installer-Artefakt: Beobachtung, keine Abnahme', '',
    `- Paketversion: \`${values.version}\``,
    `- Installer: \`release/${values.installerName}\``,
    `- Groesse: \`${values.installerSize}\` Bytes`,
    `- SHA256: \`${values.installerHash}\``,
    `- SHA512 (Datei und beta.yml): \`${values.installerSha512}\``,
    `- Metadaten-Zeitstempel: \`${values.releaseDate}\``,
    '- Freigabestatus: NICHT FREIGEGEBEN.', '',
    'Dieser Block belegt nur den lokalen Abgleich von Datei und Metadaten.',
    'Der Metadaten-Zeitstempel ist kein QA-Datum. Er beweist weder eine bestandene',
    'Installation noch die Uebereinstimmung mit dem heutigen Quellcode.',
    'Historische Abnahmen und Checklisten unterhalb werden nicht aktualisiert.',
    'Neue Funktionen brauchen ein eigenes isoliertes Paket und eine neue Abnahme.',
    END].join(eol);
}

function artifactObservationRange(source) {
  if (typeof source !== 'string' || source.split(START).length !== 2 || source.split(END).length !== 2) throw new Error('Exactly one bounded installer observation block is required');
  const start = source.indexOf(START); const endStart = source.indexOf(END); const end = endStart + END.length;
  if (endStart <= start + START.length || (start && source[start - 1] !== '\n') || !/^\r?\n/.test(source.slice(start + START.length)) || source[endStart - 1] !== '\n' || (end < source.length && !/^\r?\n/.test(source.slice(end)))) throw new Error('Invalid installer observation markers');
  return { start, end };
}

function updateArtifactObservation(source, values) {
  const { start, end } = artifactObservationRange(source);
  return source.slice(0, start) + renderArtifactObservation(values, source.slice(start, end).includes('\r\n') ? '\r\n' : '\n') + source.slice(end);
}

function assertArtifactObservationMatches(source, values) {
  const { start, end } = artifactObservationRange(source);
  if (source.slice(start, end).replace(/\r\n/g, '\n') !== renderArtifactObservation(values)) throw new Error('Bounded installer observation does not match the actual artifact');
}

function prepareArtifactDocUpdates(documents, values) {
  // Validate every document before returning any writes to the caller.
  return documents.map(({ path, source }) => ({ path, source, updated: updateArtifactObservation(source, values) }));
}

module.exports = { START, END, inspectInstallerMetadata, renderArtifactObservation, updateArtifactObservation, assertArtifactObservationMatches, prepareArtifactDocUpdates };
