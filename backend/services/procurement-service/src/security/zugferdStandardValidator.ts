import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import type { EInvoiceValidationEvidence, ValidatorPolicy } from './eInvoiceStandardValidator';

export const MUSTANG_VALIDATOR_VERSION = '2.26.0';
export const MUSTANG_VALIDATOR_SHA256 = '42d7868cb68264874a7b8cab4c3587b03b23ccc7cd72373da917f66758bb9736';
const MAX_PROCESS_OUTPUT_BYTES = 20 * 1024 * 1024;
const MAX_STDERR_BYTES = 1024 * 1024;
const VALIDATION_TIMEOUT_MS = 120_000;
const sha256 = (content: Buffer) => createHash('sha256').update(content).digest('hex');

const policy: ValidatorPolicy = {
  standard: 'ZUGFERD',
  xrechnungVersion: 'not-applicable',
  validatorEngineVersion: MUSTANG_VALIDATOR_VERSION,
  validatorConfigurationRelease: 'ZUGFeRD 2.5.2 / Factur-X 1.09.2',
  cenRulesVersion: '1.3.16',
  javaRuntimeVersion: '21.0.12+8',
  validatorKind: 'MUSTANG',
  validatedArtifact: 'ORIGINAL_PDF',
  zugferdVersion: '2.5.2',
  facturXVersion: '1.09.2',
};

export type ZugferdValidatorConfiguration = {
  required: boolean;
  configured: boolean;
  javaPath?: string;
  jarPath?: string;
  workRoot: string;
};

const ancestors = (start: string, limit = 6) => {
  const result: string[] = [];
  let current = resolve(start);
  for (let index = 0; index < limit; index += 1) {
    result.push(current);
    const parent = resolve(current, '..');
    if (parent === current) break;
    current = parent;
  }
  return result;
};

const firstExisting = (paths: string[]) => paths.find((candidate) => existsSync(candidate));

export const readZugferdValidatorConfiguration = (
  environment: NodeJS.ProcessEnv = process.env,
  cwd = process.cwd(),
): ZugferdValidatorConfiguration => {
  const production = environment.NODE_ENV === 'production';
  const roots = ancestors(cwd);
  const javaPath = environment.ZUGFERD_VALIDATOR_JAVA_PATH?.trim()
    || (!production ? firstExisting(roots.map((root) => resolve(root, '.cache/einvoice-validator/runtime/java/bin/java.exe'))) : undefined);
  const jarPath = environment.ZUGFERD_VALIDATOR_JAR_PATH?.trim()
    || (!production ? firstExisting(roots.flatMap((root) => [
      resolve(root, `.cache/einvoice-validator/runtime/zugferd/Mustang-CLI-${MUSTANG_VALIDATOR_VERSION}.jar`),
      resolve(root, `.cache/mustang-validator/Mustang-CLI-${MUSTANG_VALIDATOR_VERSION}.jar`),
    ])) : undefined);
  return {
    required: production || environment.ZUGFERD_VALIDATOR_REQUIRED === 'true',
    configured: Boolean(javaPath && jarPath),
    javaPath, jarPath,
    workRoot: environment.ZUGFERD_VALIDATOR_WORK_DIR?.trim() || resolve(tmpdir(), 'bauplan-zugferd-validation'),
  };
};

let verifiedJar: { path: string; size: number; mtimeMs: number } | null = null;
const verifyRuntime = async (configuration: ZugferdValidatorConfiguration) => {
  if (!configuration.javaPath || !configuration.jarPath) throw new Error('zugferd_validator_unavailable');
  const jarStat = await stat(configuration.jarPath);
  const javaStat = await stat(configuration.javaPath);
  if (!jarStat.isFile() || !javaStat.isFile()) throw new Error('zugferd_validator_runtime_invalid');
  if (!verifiedJar || verifiedJar.path !== configuration.jarPath || verifiedJar.size !== jarStat.size || verifiedJar.mtimeMs !== jarStat.mtimeMs) {
    if (sha256(await readFile(configuration.jarPath)) !== MUSTANG_VALIDATOR_SHA256) throw new Error('zugferd_validator_integrity_mismatch');
    verifiedJar = { path: configuration.jarPath, size: jarStat.size, mtimeMs: jarStat.mtimeMs };
  }
};

type ProcessResult = { exitCode: number | null; signal: NodeJS.Signals | null; stdout: Buffer; stderr: string };
const run = (executable: string, args: string[], cwd: string, timeoutMs = VALIDATION_TIMEOUT_MS) => new Promise<ProcessResult>((resolvePromise, reject) => {
  const child = spawn(executable, args, { cwd, windowsHide: true, shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
  const stdout: Buffer[] = []; let stdoutBytes = 0; let stderr = ''; let stderrBytes = 0; let settled = false;
  const finish = (operation: () => void) => { if (settled) return; settled = true; clearTimeout(timeout); operation(); };
  child.stdout.on('data', (chunk: Buffer) => {
    stdoutBytes += chunk.byteLength;
    if (stdoutBytes > MAX_PROCESS_OUTPUT_BYTES) return finish(() => { child.kill(); reject(new Error('zugferd_validator_output_too_large')); });
    stdout.push(chunk);
  });
  child.stderr.on('data', (chunk: Buffer) => {
    stderrBytes += chunk.byteLength;
    if (stderrBytes <= MAX_STDERR_BYTES) stderr += chunk.toString('utf8');
  });
  child.on('error', (error) => finish(() => reject(error)));
  child.on('close', (exitCode, signal) => finish(() => resolvePromise({ exitCode, signal, stdout: Buffer.concat(stdout), stderr: stderr.slice(0, 2000) })));
  const timeout = setTimeout(() => finish(() => { child.kill(); reject(new Error('zugferd_validator_timeout')); }), timeoutMs);
});

export const parseMustangValidationReport = (report: Buffer) => {
  const xml = report.toString('utf8').trim();
  if (!xml.startsWith('<?xml') || /<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('zugferd_validator_report_invalid');
  const summaries = [...xml.matchAll(/<summary\s+status="([^"]+)"\s*\/>/gi)];
  const status = summaries.at(-1)?.[1]?.toLowerCase();
  const validatorVersion = /<validator\s+version="([^"]+)"\s*\/>/i.exec(xml)?.[1];
  const profile = /<profile>([^<]+)<\/profile>/i.exec(xml)?.[1] ?? 'unrecognized';
  if (!status || !['valid', 'invalid'].includes(status)
    || (status === 'valid' && (validatorVersion !== MUSTANG_VALIDATOR_VERSION || profile === 'unrecognized'))) {
    throw new Error('zugferd_validator_report_invalid');
  }
  return { accepted: status === 'valid', profile };
};

const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const renderHtmlReport = (accepted: boolean, profile: string) => Buffer.from(`<!doctype html><html lang="de"><meta charset="utf-8"><title>ZUGFeRD-Prüfbericht</title><body><h1>ZUGFeRD-/Factur-X-Prüfung</h1><p><strong>${accepted ? 'Bestanden' : 'Nicht bestanden'}</strong></p><dl><dt>Profil</dt><dd>${escapeHtml(profile)}</dd><dt>Validator</dt><dd>Mustang ${MUSTANG_VALIDATOR_VERSION}</dd><dt>Regelstand</dt><dd>ZUGFeRD 2.5.2 / Factur-X 1.09.2 · EN16931 1.3.16</dd></dl><p>Der vollständige maschinenlesbare Prüfbericht ist als XML-Bericht archiviert.</p></body></html>`, 'utf8');

export const probeZugferdStandardValidator = async (environment: NodeJS.ProcessEnv = process.env) => {
  const configuration = readZugferdValidatorConfiguration(environment);
  if (!configuration.configured) return { configured: false, ready: false, reason: 'runtime_unavailable' as const };
  try {
    await verifyRuntime(configuration);
    await mkdir(configuration.workRoot, { recursive: true });
    const result = await run(configuration.javaPath!, ['-jar', configuration.jarPath!, '--help'], configuration.workRoot, 30_000);
    return { configured: true, ready: result.exitCode === 0 && result.stdout.toString('utf8').includes('Mustangproject'), policy };
  } catch {
    return { configured: true, ready: false, reason: 'runtime_invalid' as const };
  }
};

export const validateZugferdPdf = async (pdf: Buffer, environment: NodeJS.ProcessEnv = process.env): Promise<EInvoiceValidationEvidence> => {
  const configuration = readZugferdValidatorConfiguration(environment);
  await verifyRuntime(configuration);
  await mkdir(configuration.workRoot, { recursive: true });
  const jobDir = await mkdtemp(resolve(configuration.workRoot, 'validation-'));
  try {
    const sourcePath = resolve(jobDir, 'invoice.pdf');
    await writeFile(sourcePath, pdf, { flag: 'wx' });
    const result = await run(configuration.javaPath!, ['-jar', configuration.jarPath!, '--action', 'validate', '--source', sourcePath, '--disable-file-logging'], jobDir);
    if (result.signal || !result.stdout.byteLength) throw new Error('zugferd_validator_failed');
    const parsed = parseMustangValidationReport(result.stdout);
    const reportHtml = renderHtmlReport(parsed.accepted, parsed.profile);
    return {
      accepted: parsed.accepted && result.exitCode === 0,
      exitCode: result.exitCode,
      documentSha256: sha256(pdf),
      reportXmlSha256: sha256(result.stdout),
      reportHtmlSha256: sha256(reportHtml),
      reportXml: result.stdout,
      reportHtml,
      policy,
    };
  } finally {
    await rm(jobDir, { recursive: true, force: true }).catch(() => undefined);
  }
};
