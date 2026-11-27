import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, relative, resolve } from 'node:path';

type ProfileClass = 'UBL' | 'CII' | 'ZUGFERD';
type Source = { id: string; profileClass: ProfileClass; file: string; bytes: number; sha256: string; url: string; expectedAccepted?: boolean; expectedErrorCode?: string };
type Inventory = { schemaVersion: 1; sources: Source[]; licenses: Array<{ project: string; spdx: string; url: string }> };
const sha256 = (content: Buffer) => createHash('sha256').update(content).digest('hex');
const fail = (message: string): never => { throw new Error(message); };
const sourcePath = resolve(process.cwd(), 'quality/einvoice-corpus/sources.json');
const outputRoot = resolve(process.cwd(), 'quality/einvoice-corpus/generated');
const documentRoot = resolve(outputRoot, 'documents');

const assertSafeTarget = (target: string) => {
  const fromRoot = relative(outputRoot, target);
  if (!fromRoot || fromRoot.startsWith('..')) fail('einvoice_corpus_target_invalid');
};

const parseInventory = (value: unknown): Inventory => {
  if (!value || typeof value !== 'object') fail('einvoice_corpus_sources_invalid');
  const candidate = value as Inventory;
  if (candidate.schemaVersion !== 1 || !Array.isArray(candidate.sources) || candidate.sources.length !== 20
    || !Array.isArray(candidate.licenses) || candidate.licenses.length !== 2) fail('einvoice_corpus_sources_invalid');
  const ids = new Set<string>();
  for (const source of candidate.sources) {
    let url: URL;
    try { url = new URL(source.url); } catch { fail('einvoice_corpus_source_url_invalid'); }
    if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(source.id) || ids.has(source.id)
      || !['UBL', 'CII', 'ZUGFERD'].includes(source.profileClass)
      || basename(source.file) !== source.file || !/^[a-z0-9][a-z0-9.-]{0,99}$/.test(source.file)
      || !Number.isSafeInteger(source.bytes) || source.bytes < 1 || source.bytes > 5 * 1024 * 1024
      || !/^[a-f0-9]{64}$/.test(source.sha256)
      || url.protocol !== 'https:' || url.hostname !== 'raw.githubusercontent.com'
      || (source.profileClass === 'ZUGFERD' ? typeof source.expectedAccepted !== 'boolean' : source.expectedAccepted !== undefined)) {
      fail('einvoice_corpus_source_invalid');
    }
    ids.add(source.id);
  }
  return candidate;
};

const downloadPinned = async (source: Source) => {
  const response = await fetch(source.url, { redirect: 'error', signal: AbortSignal.timeout(30_000), headers: { 'User-Agent': 'BauplanBuddy-EInvoice-Corpus' } });
  if (!response.ok) fail('einvoice_corpus_download_failed');
  if (!response.body) fail('einvoice_corpus_download_failed');
  const chunks: Buffer[] = [];
  let received = 0;
  for await (const chunk of response.body!) {
    received += chunk.byteLength;
    if (received > source.bytes) fail('einvoice_corpus_source_integrity_mismatch');
    chunks.push(Buffer.from(chunk));
  }
  const content = Buffer.concat(chunks);
  if (content.byteLength !== source.bytes || sha256(content) !== source.sha256) fail('einvoice_corpus_source_integrity_mismatch');
  return content;
};

const createNegativeXml = (source: Source, content: Buffer) => {
  const xml = content.toString('utf8');
  const changed = source.profileClass === 'UBL'
    ? xml.replace(/<cbc:ID>[^<]+<\/cbc:ID>/, '<cbc:ID></cbc:ID>')
    : xml.replace(/(<rsm:ExchangedDocument>\s*)<ram:ID>[^<]+<\/ram:ID>/, '$1<ram:ID></ram:ID>');
  if (changed === xml) fail('einvoice_corpus_negative_mutation_failed');
  return Buffer.from(changed, 'utf8');
};

const main = async () => {
  const inventory = parseInventory(JSON.parse(await readFile(sourcePath, 'utf8')) as unknown);
  await mkdir(documentRoot, { recursive: true });
  const cases: Array<{ id: string; file: string; profileClass: ProfileClass; expectedAccepted: boolean; expectedErrorCode?: string }> = [];
  for (const source of inventory.sources) {
    const content = await downloadPinned(source);
    const target = resolve(documentRoot, source.file);
    assertSafeTarget(target);
    await writeFile(target, content, { flag: 'w' });
    cases.push({ id: source.id, file: `documents/${source.file}`, profileClass: source.profileClass, expectedAccepted: source.expectedAccepted ?? true, expectedErrorCode: source.expectedErrorCode });
    if (source.profileClass !== 'ZUGFERD') {
      const invalidId = source.id.replace('-valid-', '-invalid-missing-id-');
      const invalidFile = source.file.replace('-valid-', '-invalid-missing-id-');
      const invalidTarget = resolve(documentRoot, invalidFile);
      assertSafeTarget(invalidTarget);
      await writeFile(invalidTarget, createNegativeXml(source, content), { flag: 'w' });
      cases.push({ id: invalidId, file: `documents/${invalidFile}`, profileClass: source.profileClass, expectedAccepted: false });
    }
  }
  const manifestPath = resolve(outputRoot, 'manifest.json');
  assertSafeTarget(manifestPath);
  await writeFile(manifestPath, `${JSON.stringify({ schemaVersion: 1, cases }, null, 2)}\n`, { encoding: 'utf8', flag: 'w' });
  process.stdout.write(`[einvoice-corpus] ${cases.length} Fälle aus ${inventory.sources.length} SHA-256-geprüften Quellen vorbereitet: ${manifestPath}\n`);
};

void main().catch((error) => {
  process.stderr.write(`[einvoice-corpus] ERROR: ${error instanceof Error ? error.message : 'einvoice_corpus_prepare_failed'}\n`);
  process.exitCode = 1;
});
