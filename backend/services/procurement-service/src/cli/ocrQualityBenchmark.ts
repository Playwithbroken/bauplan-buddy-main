import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { extractDocumentText, extractInvoiceFromText } from '../domain/documentTextExtraction';
import { evaluateOcrBenchmark, renderOcrBenchmarkMarkdown, type OcrBenchmarkCaseResult, type OcrBenchmarkExpectedInvoice } from '../domain/ocrQualityBenchmark';
import { MAX_SUPPLIER_INVOICE_ORIGINAL_BYTES } from '../domain/supplierInvoiceOriginal';

type ManifestCase = { id: string; file: string; mimeType: string; expected: OcrBenchmarkExpectedInvoice };
type Manifest = { schemaVersion: 1; cases: ManifestCase[] };
const supportedMimeTypes = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/tiff']);
const safeCaseId = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/;

const fail = (message: string): never => { throw new Error(message); };
const parseManifest = (value: unknown): Manifest => {
  if (!value || typeof value !== 'object') fail('ocr_benchmark_manifest_invalid');
  const input = value as Record<string, unknown>;
  const rawCases = input.cases;
  if (!Array.isArray(rawCases)) throw new Error('ocr_benchmark_manifest_invalid');
  const caseInputs: unknown[] = rawCases;
  if (input.schemaVersion !== 1 || caseInputs.length === 0 || caseInputs.length > 500) fail('ocr_benchmark_manifest_invalid');
  const ids = new Set<string>();
  const cases = caseInputs.map((entry: unknown): ManifestCase => {
    if (!entry || typeof entry !== 'object') fail('ocr_benchmark_case_invalid');
    const candidate = entry as Record<string, unknown>;
    const id = typeof candidate.id === 'string' ? candidate.id : '';
    const file = typeof candidate.file === 'string' ? candidate.file : '';
    const mimeType = typeof candidate.mimeType === 'string' ? candidate.mimeType : '';
    const expected = candidate.expected as OcrBenchmarkExpectedInvoice | undefined;
    if (!safeCaseId.test(id) || ids.has(id) || !file || isAbsolute(file) || !supportedMimeTypes.has(mimeType)
      || !expected || typeof expected.isInvoice !== 'boolean') throw new Error('ocr_benchmark_case_invalid');
    const expectedValue: OcrBenchmarkExpectedInvoice = expected;
    if (expectedValue.isInvoice && (typeof expectedValue.invoiceNumber !== 'string' || typeof expectedValue.invoiceDate !== 'string'
      || typeof expectedValue.supplierName !== 'string' || typeof expectedValue.currency !== 'string'
      || typeof expectedValue.netAmount !== 'number' || typeof expectedValue.grossAmount !== 'number'
      || !Array.isArray(expectedValue.positions) || expectedValue.positions.length === 0)) fail('ocr_benchmark_invoice_truth_incomplete');
    ids.add(id);
    return { id, file, mimeType, expected: expectedValue };
  });
  return { schemaVersion: 1, cases };
};

const safeDocumentPath = (corpusDirectory: string, file: string) => {
  const path = resolve(corpusDirectory, file);
  const fromCorpus = relative(corpusDirectory, path);
  if (!fromCorpus || fromCorpus.startsWith('..') || isAbsolute(fromCorpus)) fail('ocr_benchmark_file_path_invalid');
  return path;
};

const safeErrorCode = (error: unknown) => {
  const message = error instanceof Error ? error.message : '';
  return /^document_[a-z0-9_]+$/.test(message) ? message : 'document_extraction_failed';
};

const main = async () => {
  const manifestArgument = process.argv[2];
  if (!manifestArgument) fail('Usage: pnpm quality:ocr -- <manifest.json> [output-directory]');
  const manifestPath = resolve(process.cwd(), manifestArgument);
  const corpusDirectory = dirname(manifestPath);
  const outputDirectory = resolve(process.cwd(), process.argv[3] ?? 'output/ocr-quality');
  const manifest = parseManifest(JSON.parse(readFileSync(manifestPath, 'utf8')) as unknown);
  const preparedCases = manifest.cases.map((entry) => {
    const documentPath = safeDocumentPath(corpusDirectory, entry.file);
    const stats = statSync(documentPath);
    if (!stats.isFile() || stats.size < 1 || stats.size > MAX_SUPPLIER_INVOICE_ORIGINAL_BYTES) fail('ocr_benchmark_file_invalid');
    return { entry, documentPath };
  });
  const results: OcrBenchmarkCaseResult[] = [];
  for (const { entry, documentPath } of preparedCases) {
    const startedAt = performance.now();
    try {
      const content = readFileSync(documentPath);
      const text = await extractDocumentText(content, entry.mimeType);
      results.push({ id: entry.id, expected: entry.expected, extraction: extractInvoiceFromText(text.text, text.source, text.confidence), source: text.source, pageCount: text.pageCount, durationMs: Math.round(performance.now() - startedAt), errorCode: null });
    } catch (error) {
      results.push({ id: entry.id, expected: entry.expected, extraction: null, source: null, pageCount: null, durationMs: Math.round(performance.now() - startedAt), errorCode: safeErrorCode(error) });
    }
  }
  const report = evaluateOcrBenchmark(results);
  mkdirSync(outputDirectory, { recursive: true });
  const jsonPath = resolve(outputDirectory, 'ocr-quality-report.json');
  const markdownPath = resolve(outputDirectory, 'ocr-quality-report.md');
  writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`, { encoding: 'utf8', flag: 'w' });
  writeFileSync(markdownPath, renderOcrBenchmarkMarkdown(report), { encoding: 'utf8', flag: 'w' });
  process.stdout.write(`${renderOcrBenchmarkMarkdown(report)}\nJSON: ${jsonPath}\nMarkdown: ${markdownPath}\n`);
  process.exitCode = report.passed ? 0 : 2;
};

void main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : 'ocr_benchmark_failed'}\n`);
  process.exitCode = 1;
});
