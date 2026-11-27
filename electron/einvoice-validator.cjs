const fs = require("fs");
const fsPromises = require("fs/promises");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");
const {
  computeRuntimeTreeIntegrityAsync,
  runtimeIntegrityMatches,
} = require("./einvoice-runtime-integrity.cjs");

const MAX_EINVOICE_XML_BYTES = 10 * 1024 * 1024;
const MAX_VALIDATOR_REPORT_BYTES = 20 * 1024 * 1024;
const MAX_PROCESS_OUTPUT_BYTES = 256 * 1024;
const VALIDATION_TIMEOUT_MS = 60_000;
const MAX_RUNTIME_METADATA_BYTES = 128 * 1024;

function validateInvoiceXmlPath(sourcePath) {
  if (typeof sourcePath !== "string" || !path.isAbsolute(sourcePath)) {
    return { ok: false, reason: "invalid_path" };
  }
  const normalized = path.resolve(sourcePath);
  if (path.extname(normalized).toLowerCase() !== ".xml") {
    return { ok: false, reason: "invalid_file_type" };
  }
  return { ok: true, path: normalized };
}

function validateValidatorReportFile(filePath) {
  const stat = fs.lstatSync(filePath, { throwIfNoEntry: false });
  if (!stat?.isFile()) return { ok: false, reason: "validator_reports_missing" };
  if (stat.size <= 0 || stat.size > MAX_VALIDATOR_REPORT_BYTES) {
    return { ok: false, reason: "validator_report_too_large" };
  }
  return { ok: true, size: stat.size };
}

function readRuntimeJson(filePath) {
  const stat = fs.lstatSync(filePath, { throwIfNoEntry: false });
  if (!stat?.isFile() || stat.isSymbolicLink() || stat.size <= 0 || stat.size > MAX_RUNTIME_METADATA_BYTES) {
    throw new Error("runtime_metadata_invalid");
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function runtimeMetadataMatches(state, manifest) {
  if (
    state?.schemaVersion !== 1 ||
    manifest?.schemaVersion !== 1 ||
    JSON.stringify(state.policy) !== JSON.stringify(manifest.policy) ||
    !Array.isArray(state.artifacts) ||
    !Array.isArray(manifest.artifacts) ||
    state.artifacts.length !== manifest.artifacts.length
  ) {
    return false;
  }
  return manifest.artifacts.every((artifact) => {
    const stateArtifact = state.artifacts.find((candidate) => candidate?.id === artifact.id);
    return ["filename", "bytes", "sha256"].every(
      (field) => stateArtifact?.[field] === artifact[field],
    );
  });
}

async function getRuntimeFiles(runtimeDir, manifestPath) {
  const statePath = path.join(runtimeDir, "runtime-state.json");
  if (!fs.lstatSync(statePath, { throwIfNoEntry: false })) return null;
  const state = readRuntimeJson(statePath);
  const manifest = readRuntimeJson(manifestPath);
  if (!runtimeMetadataMatches(state, manifest)) throw new Error("runtime_policy_mismatch");
  const engineVersion = manifest.policy?.validatorEngineVersion;
  if (typeof engineVersion !== "string" || !/^\d+\.\d+\.\d+$/.test(engineVersion)) {
    throw new Error("runtime_version_invalid");
  }
  const javaPath = path.join(runtimeDir, "java", "bin", "java.exe");
  const validatorPath = path.join(
    runtimeDir,
    "validator",
    `validator-${engineVersion}-standalone.jar`,
  );
  const configurationDir = path.join(runtimeDir, "configuration");
  const scenarioPath = path.join(configurationDir, "scenarios.xml");
  const files = [javaPath, validatorPath, scenarioPath];
  if (
    files.some((filePath) => {
      const stat = fs.lstatSync(filePath, { throwIfNoEntry: false });
      return !stat?.isFile() || stat.isSymbolicLink();
    })
  ) {
    throw new Error("runtime_file_invalid");
  }
  const integrity = await computeRuntimeTreeIntegrityAsync(runtimeDir);
  if (!runtimeIntegrityMatches(integrity, manifest.runtimeTreeIntegrity)) {
    throw new Error("runtime_integrity_mismatch");
  }
  return { state, javaPath, validatorPath, configurationDir, scenarioPath };
}

function runValidatorProcess(runtime, invoicePath, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      runtime.javaPath,
      [
        "-jar",
        runtime.validatorPath,
        "-s",
        runtime.scenarioPath,
        "-r",
        runtime.configurationDir,
        "-h",
        invoicePath,
      ],
      { cwd, windowsHide: true, shell: false, stdio: ["pipe", "pipe", "pipe"] },
    );
    // KoSIT probes stdin on startup. A disabled handle raises
    // ERROR_INVALID_FUNCTION on Windows, so provide and close an empty pipe.
    child.stdin.end();
    let output = "";
    let outputBytes = 0;
    let settled = false;

    const finish = (callback) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      callback();
    };
    const capture = (chunk) => {
      outputBytes += chunk.length;
      if (outputBytes > MAX_PROCESS_OUTPUT_BYTES) {
        child.kill();
        finish(() => reject(new Error("validator_output_too_large")));
        return;
      }
      output += chunk.toString("utf8");
    };
    child.stdout.on("data", capture);
    child.stderr.on("data", capture);
    child.on("error", (error) => finish(() => reject(error)));
    child.on("close", (code, signal) =>
      finish(() => resolve({ code, signal, output: output.slice(0, 4000) })),
    );
    const timeout = setTimeout(() => {
      child.kill();
      finish(() => reject(new Error("validator_timeout")));
    }, VALIDATION_TIMEOUT_MS);
  });
}

function createEInvoiceValidator({ runtimeDir, workRoot, manifestPath }) {
  let validationActive = false;

  async function getStatus() {
    try {
      const runtime = await getRuntimeFiles(runtimeDir, manifestPath);
      return runtime
        ? { ok: true, available: true, policy: runtime.state.policy }
        : { ok: true, available: false, reason: "runtime_unavailable" };
    } catch {
      return { ok: true, available: false, reason: "runtime_invalid" };
    }
  }

  function sha256(value) {
    return crypto.createHash("sha256").update(value).digest("hex");
  }

  async function withValidationLock(operation) {
    if (validationActive) return { ok: false, reason: "validator_busy" };
    validationActive = true;
    try {
      return await operation();
    } finally {
      validationActive = false;
    }
  }

  async function validateBuffer(invoiceBuffer, preparedRuntime = null) {
    let runtime;
    try {
      runtime = preparedRuntime || (await getRuntimeFiles(runtimeDir, manifestPath));
    } catch {
      return { ok: false, reason: "runtime_invalid" };
    }
    if (!runtime) return { ok: false, reason: "runtime_unavailable" };

    let jobDir;
    try {
      if (
        !Buffer.isBuffer(invoiceBuffer) ||
        invoiceBuffer.byteLength <= 0 ||
        invoiceBuffer.byteLength > MAX_EINVOICE_XML_BYTES
      ) {
        return { ok: false, reason: "payload_too_large" };
      }

      await fsPromises.mkdir(workRoot, { recursive: true });
      jobDir = await fsPromises.mkdtemp(path.join(workRoot, "validation-"));
      const invoicePath = path.join(jobDir, "invoice.xml");
      await fsPromises.writeFile(invoicePath, invoiceBuffer, { flag: "wx" });
      const processResult = await runValidatorProcess(runtime, invoicePath, jobDir);
      const xmlReportPath = path.join(jobDir, "invoice-report.xml");
      const htmlReportPath = path.join(jobDir, "invoice-report.html");
      const reportChecks = [xmlReportPath, htmlReportPath].map(
        validateValidatorReportFile,
      );
      const invalidReport = reportChecks.find((report) => !report.ok);
      if (invalidReport) throw new Error(invalidReport.reason);
      const [xmlReport, htmlReport] = await Promise.all([
        fsPromises.readFile(xmlReportPath),
        fsPromises.readFile(htmlReportPath),
      ]);

      return {
        ok: true,
        accepted: processResult.code === 0 && !processResult.signal,
        exitCode: processResult.code,
        invoiceXmlPath: invoicePath,
        reportXmlPath: xmlReportPath,
        reportHtmlPath: htmlReportPath,
        documentSha256: sha256(invoiceBuffer),
        reportXmlSha256: sha256(xmlReport),
        reportHtmlSha256: sha256(htmlReport),
        policy: runtime.state.policy,
      };
    } catch (error) {
      if (jobDir) await fsPromises.rm(jobDir, { recursive: true, force: true });
      return { ok: false, reason: error?.message || "validation_failed" };
    }
  }

  async function validate(sourcePath) {
    const validatedPath = validateInvoiceXmlPath(sourcePath);
    if (!validatedPath.ok) return validatedPath;
    return withValidationLock(async () => {
      let runtime;
      try {
        runtime = await getRuntimeFiles(runtimeDir, manifestPath);
      } catch {
        return { ok: false, reason: "runtime_invalid" };
      }
      if (!runtime) return { ok: false, reason: "runtime_unavailable" };
      try {
        const stat = await fsPromises.lstat(validatedPath.path);
        if (!stat.isFile() || stat.isSymbolicLink()) {
          return { ok: false, reason: "not_a_file" };
        }
        if (stat.size <= 0 || stat.size > MAX_EINVOICE_XML_BYTES) {
          return { ok: false, reason: "payload_too_large" };
        }
        return validateBuffer(await fsPromises.readFile(validatedPath.path), runtime);
      } catch (error) {
        return { ok: false, reason: error?.code === "ENOENT" ? "not_a_file" : "read_failed" };
      }
    });
  }

  async function validateXmlContent(xmlContent) {
    if (typeof xmlContent !== "string") {
      return { ok: false, reason: "invalid_payload" };
    }
    const invoiceBuffer = Buffer.from(xmlContent, "utf8");
    return withValidationLock(() => validateBuffer(invoiceBuffer));
  }

  return { getStatus, validate, validateXmlContent };
}

module.exports = {
  MAX_EINVOICE_XML_BYTES,
  MAX_VALIDATOR_REPORT_BYTES,
  createEInvoiceValidator,
  validateInvoiceXmlPath,
  validateValidatorReportFile,
};
