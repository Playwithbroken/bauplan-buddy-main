import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { readFile, rm, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';

export type ValidatorPolicy = {
  standard: string;
  xrechnungVersion: string;
  validatorEngineVersion: string;
  validatorConfigurationRelease: string;
  cenRulesVersion: string;
  javaRuntimeVersion: string;
  validatorKind?: 'KOSIT' | 'MUSTANG';
  validatedArtifact?: 'STRUCTURED_XML' | 'ORIGINAL_PDF';
  zugferdVersion?: string;
  facturXVersion?: string;
};

type RawValidationResult = {
  ok: boolean;
  reason?: string;
  accepted?: boolean;
  exitCode?: number | null;
  invoiceXmlPath?: string;
  reportXmlPath?: string;
  reportHtmlPath?: string;
  documentSha256?: string;
  reportXmlSha256?: string;
  reportHtmlSha256?: string;
  policy?: ValidatorPolicy;
};

type ValidatorInstance = {
  getStatus(): Promise<{ ok: boolean; available: boolean; reason?: string; policy?: ValidatorPolicy }>;
  validateXmlContent(xml: string): Promise<RawValidationResult>;
};

type ValidatorModule = {
  createEInvoiceValidator(input: { runtimeDir: string; workRoot: string; manifestPath: string }): ValidatorInstance;
};

export type EInvoiceValidationEvidence = {
  accepted: boolean;
  exitCode: number | null;
  documentSha256: string;
  reportXmlSha256: string;
  reportHtmlSha256: string;
  reportXml: Buffer;
  reportHtml: Buffer;
  policy: ValidatorPolicy;
};

export type EInvoiceValidatorConfiguration = {
  required: boolean;
  configured: boolean;
  runtimeDir?: string;
  manifestPath?: string;
  modulePath?: string;
  workRoot: string;
};

export const MAX_EINVOICE_VALIDATION_REPORT_BYTES = 20 * 1024 * 1024;
const sha256 = (content: Buffer) => createHash('sha256').update(content).digest('hex');

const firstExisting = (paths: string[]) => paths.find((candidate) => existsSync(candidate));
const ancestorDirectories = (start: string, limit = 6) => {
  const directories: string[] = [];
  let current = resolve(start);
  for (let index = 0; index < limit; index += 1) {
    directories.push(current);
    const parent = resolve(current, '..');
    if (parent === current) break;
    current = parent;
  }
  return directories;
};

export const readEInvoiceValidatorConfiguration = (
  environment: NodeJS.ProcessEnv = process.env,
  cwd = process.cwd(),
): EInvoiceValidatorConfiguration => {
  const production = environment.NODE_ENV === 'production';
  const explicitRuntime = environment.EINVOICE_VALIDATOR_RUNTIME_DIR?.trim();
  const explicitManifest = environment.EINVOICE_VALIDATOR_MANIFEST_PATH?.trim();
  const explicitModule = environment.EINVOICE_VALIDATOR_MODULE_PATH?.trim();
  const developmentRoots = ancestorDirectories(cwd);
  const runtimeDir = explicitRuntime || (!production ? firstExisting(developmentRoots.map((root) => resolve(root, '.cache/einvoice-validator/runtime/runtime-state.json')))?.replace(/[\\/]runtime-state\.json$/, '') : undefined);
  const manifestPath = explicitManifest || (!production ? firstExisting(developmentRoots.map((root) => resolve(root, 'electron/resources/einvoice-validator/manifest.json'))) : undefined);
  const modulePath = explicitModule || (!production ? firstExisting(developmentRoots.map((root) => resolve(root, 'electron/einvoice-validator.cjs'))) : undefined);
  return {
    required: production || environment.EINVOICE_VALIDATOR_REQUIRED === 'true',
    configured: Boolean(runtimeDir && manifestPath && modulePath),
    runtimeDir, manifestPath, modulePath,
    workRoot: environment.EINVOICE_VALIDATOR_WORK_DIR?.trim() || resolve(tmpdir(), 'bauplan-procurement-einvoice-validation'),
  };
};

const nodeRequire = createRequire(__filename);
let cached: { key: string; validator: ValidatorInstance } | null = null;
let probeCache: { key: string; expiresAt: number; result: Awaited<ReturnType<ValidatorInstance['getStatus']>> } | null = null;

const loadValidator = (configuration: EInvoiceValidatorConfiguration): ValidatorInstance | null => {
  if (!configuration.configured || !configuration.runtimeDir || !configuration.manifestPath || !configuration.modulePath) return null;
  const key = JSON.stringify([configuration.runtimeDir, configuration.manifestPath, configuration.modulePath, configuration.workRoot]);
  if (cached?.key === key) return cached.validator;
  const module = nodeRequire(configuration.modulePath) as ValidatorModule;
  if (typeof module.createEInvoiceValidator !== 'function') throw new Error('einvoice_validator_module_invalid');
  const validator = module.createEInvoiceValidator({
    runtimeDir: configuration.runtimeDir,
    manifestPath: configuration.manifestPath,
    workRoot: configuration.workRoot,
  });
  cached = { key, validator };
  return validator;
};

export const probeEInvoiceStandardValidator = async (environment: NodeJS.ProcessEnv = process.env) => {
  const configuration = readEInvoiceValidatorConfiguration(environment);
  if (!configuration.configured) return { ready: false, configured: false, reason: 'runtime_unavailable' as const };
  try {
    const key = JSON.stringify([configuration.runtimeDir, configuration.manifestPath, configuration.modulePath]);
    const status = probeCache?.key === key && probeCache.expiresAt > Date.now()
      ? probeCache.result
      : await loadValidator(configuration)!.getStatus();
    probeCache = { key, expiresAt: Date.now() + 30_000, result: status };
    return { ready: status.ok && status.available, configured: true, reason: status.available ? undefined : status.reason ?? 'runtime_invalid', policy: status.policy };
  } catch {
    return { ready: false, configured: true, reason: 'runtime_invalid' as const };
  }
};

export const validateEInvoiceXml = async (xml: Buffer, environment: NodeJS.ProcessEnv = process.env): Promise<EInvoiceValidationEvidence> => {
  const configuration = readEInvoiceValidatorConfiguration(environment);
  const validator = loadValidator(configuration);
  if (!validator) throw new Error('einvoice_validator_unavailable');
  const result = await validator.validateXmlContent(xml.toString('utf8'));
  const jobDir = result.invoiceXmlPath ? dirname(result.invoiceXmlPath) : null;
  try {
    if (!result.ok) throw new Error(`einvoice_validator_${result.reason ?? 'failed'}`);
    if (!result.reportXmlPath || !result.reportHtmlPath || !result.documentSha256 || !result.reportXmlSha256 || !result.reportHtmlSha256 || !result.policy) {
      throw new Error('einvoice_validator_result_invalid');
    }
    const [reportXmlStat, reportHtmlStat] = await Promise.all([stat(result.reportXmlPath), stat(result.reportHtmlPath)]);
    if (reportXmlStat.size < 1 || reportXmlStat.size > MAX_EINVOICE_VALIDATION_REPORT_BYTES
      || reportHtmlStat.size < 1 || reportHtmlStat.size > MAX_EINVOICE_VALIDATION_REPORT_BYTES) {
      throw new Error('einvoice_validator_report_size_invalid');
    }
    const [reportXml, reportHtml] = await Promise.all([readFile(result.reportXmlPath), readFile(result.reportHtmlPath)]);
    if (result.documentSha256 !== sha256(xml)
      || result.reportXmlSha256 !== sha256(reportXml)
      || result.reportHtmlSha256 !== sha256(reportHtml)) {
      throw new Error('einvoice_validator_evidence_hash_mismatch');
    }
    return {
      accepted: result.accepted === true, exitCode: result.exitCode ?? null,
      documentSha256: result.documentSha256, reportXmlSha256: result.reportXmlSha256,
      reportHtmlSha256: result.reportHtmlSha256, reportXml, reportHtml, policy: result.policy,
    };
  } finally {
    if (jobDir) await rm(jobDir, { recursive: true, force: true }).catch(() => undefined);
  }
};
