import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, isAbsolute, relative, resolve } from 'node:path';
import {
  evaluateEInvoiceValidationBenchmark,
  renderEInvoiceValidationBenchmarkMarkdown,
  type EInvoiceBenchmarkCaseResult,
  type EInvoiceBenchmarkClass,
} from '../domain/eInvoiceValidationBenchmark';
import { MAX_SUPPLIER_INVOICE_ORIGINAL_BYTES } from '../domain/supplierInvoiceOriginal';
import { validateEInvoiceXml, type EInvoiceValidationEvidence } from '../security/eInvoiceStandardValidator';
import { validateZugferdPdf } from '../security/zugferdStandardValidator';
import { hasExpectedMustangError } from '../domain/eInvoiceBenchmarkDiagnostic';

type ManifestCase = { id: string; file: string; profileClass: EInvoiceBenchmarkClass; expectedAccepted: boolean; expectedErrorCode?: string };
type Manifest = { schemaVersion: 1; cases: ManifestCase[] };
const safeCaseId = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/;
const profileClasses = new Set<EInvoiceBenchmarkClass>(['UBL', 'CII', 'ZUGFERD']);
const sha256 = (content: Buffer) => createHash('sha256').update(content).digest('hex');
const fail = (message: string): never => { throw new Error(message); };

const parseManifest = (value: unknown): Manifest => {
  if (!value || typeof value !== 'object') fail('einvoice_benchmark_manifest_invalid');
  const input = value as Record<string, unknown>;
  const rawCases = input.cases;
  if (input.schemaVersion !== 1 || !Array.isArray(rawCases) || rawCases.length < 1 || rawCases.length > 500) {
    fail('einvoice_benchmark_manifest_invalid');
  }
  const ids = new Set<string>();
  const caseInputs = rawCases as unknown[];
  const cases = caseInputs.map((raw): ManifestCase => {
    if (!raw || typeof raw !== 'object') fail('einvoice_benchmark_case_invalid');
    const candidate = raw as Record<string, unknown>;
    const id = typeof candidate.id === 'string' ? candidate.id : '';
    const file = typeof candidate.file === 'string' ? candidate.file : '';
    const profileClass = candidate.profileClass as EInvoiceBenchmarkClass;
    if (!safeCaseId.test(id) || ids.has(id) || !file || isAbsolute(file) || !profileClasses.has(profileClass)
      || typeof candidate.expectedAccepted !== 'boolean') fail('einvoice_benchmark_case_invalid');
    const extension = extname(file).toLowerCase();
    if ((profileClass === 'ZUGFERD' && extension !== '.pdf') || (profileClass !== 'ZUGFERD' && extension !== '.xml')) {
      fail('einvoice_benchmark_case_file_type_invalid');
    }
    ids.add(id);
    const expectedErrorCode = candidate.expectedErrorCode;
    if (expectedErrorCode !== undefined && (typeof expectedErrorCode !== 'string'
      || !/^[A-Z][A-Z0-9-]{1,79}$/.test(expectedErrorCode)
      || profileClass !== 'ZUGFERD' || candidate.expectedAccepted !== false)) fail('einvoice_benchmark_expected_error_invalid');
    return { id, file, profileClass, expectedAccepted: candidate.expectedAccepted as boolean, expectedErrorCode: expectedErrorCode as string | undefined };
  });
  return { schemaVersion: 1, cases };
};

const safeDocumentPath = (corpusDirectory: string, file: string) => {
  const documentPath = resolve(corpusDirectory, file);
  const fromCorpus = relative(corpusDirectory, documentPath);
  if (!fromCorpus || fromCorpus.startsWith('..') || isAbsolute(fromCorpus)) fail('einvoice_benchmark_file_path_invalid');
  return documentPath;
};

const evidenceIsValid = (source: Buffer, evidence: EInvoiceValidationEvidence) => {
  const artifactBindingValid = evidence.policy.validatorKind === 'MUSTANG'
    ? evidence.policy.validatedArtifact === 'ORIGINAL_PDF'
    : evidence.policy.validatedArtifact === undefined || evidence.policy.validatedArtifact === 'STRUCTURED_XML';
  return evidence.documentSha256 === sha256(source)
    && evidence.reportXmlSha256 === sha256(evidence.reportXml)
    && evidence.reportHtmlSha256 === sha256(evidence.reportHtml)
    && artifactBindingValid;
};

const safeErrorCode = (error: unknown) => {
  const message = error instanceof Error ? error.message : '';
  return /^(?:einvoice|zugferd)_validator_[a-z0-9_]+$/.test(message) ? message : 'einvoice_validation_failed';
};

const main = async () => {
  const args = process.argv.slice(2);
  if (args[0] === '--') args.shift();
  const manifestArgument = args[0];
  if (!manifestArgument) fail('Usage: pnpm quality:einvoice-corpus -- <manifest.json> [output-directory]');
  const manifestPath = resolve(process.cwd(), manifestArgument);
  const corpusDirectory = dirname(manifestPath);
  const outputDirectory = resolve(process.cwd(), args[1] ?? 'output/einvoice-validation-quality');
  const manifest = parseManifest(JSON.parse(readFileSync(manifestPath, 'utf8')) as unknown);
  const prepared = manifest.cases.map((entry) => {
    const documentPath = safeDocumentPath(corpusDirectory, entry.file);
    const stats = statSync(documentPath);
    if (!stats.isFile() || stats.size < 1 || stats.size > MAX_SUPPLIER_INVOICE_ORIGINAL_BYTES) fail('einvoice_benchmark_file_invalid');
    return { entry, documentPath };
  });
  const results: EInvoiceBenchmarkCaseResult[] = [];
  for (const { entry, documentPath } of prepared) {
    const startedAt = performance.now();
    try {
      const source = readFileSync(documentPath);
      const evidence = entry.profileClass === 'ZUGFERD'
        ? await validateZugferdPdf(source)
        : await validateEInvoiceXml(source);
      if (entry.expectedErrorCode && !hasExpectedMustangError(evidence.reportXml, entry.expectedErrorCode)) {
        fail('einvoice_validator_expected_error_missing');
      }
      results.push({
        id: entry.id,
        profileClass: entry.profileClass,
        expectedAccepted: entry.expectedAccepted,
        actualAccepted: evidence.accepted,
        evidenceValid: evidenceIsValid(source, evidence),
        durationMs: Math.round(performance.now() - startedAt),
        errorCode: null,
        validatorKind: evidence.policy.validatorKind ?? 'KOSIT',
        validatorVersion: evidence.policy.validatorEngineVersion,
      });
    } catch (error) {
      results.push({
        id: entry.id,
        profileClass: entry.profileClass,
        expectedAccepted: entry.expectedAccepted,
        actualAccepted: null,
        evidenceValid: false,
        durationMs: Math.round(performance.now() - startedAt),
        errorCode: safeErrorCode(error),
        validatorKind: null,
        validatorVersion: null,
      });
    }
    process.stdout.write(`[einvoice-corpus] ${results.length}/${prepared.length}: ${entry.id}\n`);
  }
  const report = evaluateEInvoiceValidationBenchmark(results);
  mkdirSync(outputDirectory, { recursive: true });
  const jsonPath = resolve(outputDirectory, 'einvoice-validation-quality-report.json');
  const markdownPath = resolve(outputDirectory, 'einvoice-validation-quality-report.md');
  writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`, { encoding: 'utf8', flag: 'w' });
  writeFileSync(markdownPath, renderEInvoiceValidationBenchmarkMarkdown(report), { encoding: 'utf8', flag: 'w' });
  process.stdout.write(`${renderEInvoiceValidationBenchmarkMarkdown(report)}\nJSON: ${jsonPath}\nMarkdown: ${markdownPath}\n`);
  process.exitCode = report.passed ? 0 : 2;
};

void main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : 'einvoice_benchmark_failed'}\n`);
  process.exitCode = 1;
});
