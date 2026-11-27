import path from "path";
import fs from "fs";
import os from "os";
import validatorModule from "../electron/einvoice-validator.cjs";
import runtimeIntegrityModule from "../electron/einvoice-runtime-integrity.cjs";

const {
  MAX_EINVOICE_XML_BYTES,
  MAX_VALIDATOR_REPORT_BYTES,
  createEInvoiceValidator,
  validateInvoiceXmlPath,
  validateValidatorReportFile,
} = validatorModule as {
  MAX_EINVOICE_XML_BYTES: number;
  MAX_VALIDATOR_REPORT_BYTES: number;
  createEInvoiceValidator: (options: {
    runtimeDir: string;
    workRoot: string;
    manifestPath: string;
  }) => {
    getStatus: () => Promise<{ ok: boolean; available: boolean; reason?: string }>;
    validate: (sourcePath: string) => Promise<{ ok: boolean; reason?: string }>;
    validateXmlContent: (
      xmlContent: unknown,
    ) => Promise<{ ok: boolean; reason?: string }>;
  };
  validateInvoiceXmlPath: (
    sourcePath: string,
  ) => { ok: boolean; path?: string; reason?: string };
  validateValidatorReportFile: (
    filePath: string,
  ) => { ok: boolean; size?: number; reason?: string };
};
const { computeRuntimeTreeIntegrity } = runtimeIntegrityModule as {
  computeRuntimeTreeIntegrity: (runtimeDir: string) => {
    algorithm: string;
    files: number;
    bytes: number;
    sha256: string;
  };
};

function createTestRuntime() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bauplan-einvoice-runtime-"));
  const runtimeDir = path.join(root, "runtime");
  const manifestPath = path.join(root, "manifest.json");
  const workRoot = path.join(root, "work");
  const policy = {
    standard: "EN16931",
    xrechnungVersion: "3.0.2",
    validatorEngineVersion: "1.6.0",
    validatorConfigurationRelease: "2026-01-31",
    cenRulesVersion: "1.3.15",
    javaRuntimeVersion: "21.0.12+8",
  };
  const artifacts = [
    { id: "validator", filename: "validator.zip", bytes: 1, sha256: "a".repeat(64) },
  ];
  fs.mkdirSync(path.join(runtimeDir, "java", "bin"), { recursive: true });
  fs.mkdirSync(path.join(runtimeDir, "validator"), { recursive: true });
  fs.mkdirSync(path.join(runtimeDir, "configuration"), { recursive: true });
  fs.writeFileSync(path.join(runtimeDir, "java", "bin", "java.exe"), "java");
  fs.writeFileSync(
    path.join(runtimeDir, "validator", "validator-1.6.0-standalone.jar"),
    "validator",
  );
  fs.writeFileSync(path.join(runtimeDir, "configuration", "scenarios.xml"), "<scenarios/>");
  fs.writeFileSync(
    path.join(runtimeDir, "runtime-state.json"),
    JSON.stringify({ schemaVersion: 1, policy, artifacts }),
  );
  fs.writeFileSync(
    manifestPath,
    JSON.stringify({
      schemaVersion: 1,
      policy,
      artifacts,
      runtimeTreeIntegrity: computeRuntimeTreeIntegrity(runtimeDir),
    }),
  );
  return { root, runtimeDir, manifestPath, workRoot };
}

describe("Electron E-invoice validator boundary", () => {
  it("accepts only absolute XML input paths", () => {
    const xmlPath = path.resolve("fixtures", "invoice.XML");
    expect(validateInvoiceXmlPath(xmlPath)).toEqual({
      ok: true,
      path: xmlPath,
    });
    expect(validateInvoiceXmlPath("invoice.xml")).toEqual({
      ok: false,
      reason: "invalid_path",
    });
    expect(validateInvoiceXmlPath(path.resolve("invoice.pdf"))).toEqual({
      ok: false,
      reason: "invalid_file_type",
    });
  });

  it("fails closed when the bundled runtime is unavailable", async () => {
    const validator = createEInvoiceValidator({
      runtimeDir: path.resolve("missing-einvoice-runtime"),
      workRoot: path.resolve("missing-einvoice-work"),
      manifestPath: path.resolve("electron", "resources", "einvoice-validator", "manifest.json"),
    });

    await expect(validator.getStatus()).resolves.toEqual({
      ok: true,
      available: false,
      reason: "runtime_unavailable",
    });
    await expect(validator.validate(path.resolve("invoice.xml"))).resolves.toEqual({
      ok: false,
      reason: "runtime_unavailable",
    });
    await expect(validator.validateXmlContent("<Invoice/>")).resolves.toEqual({
      ok: false,
      reason: "runtime_unavailable",
    });
    await expect(validator.validateXmlContent(null)).resolves.toEqual({
      ok: false,
      reason: "invalid_payload",
    });
  });

  it("keeps a closable stdin pipe for the KoSIT Windows startup probe", () => {
    const source = fs.readFileSync(
      path.resolve("electron", "einvoice-validator.cjs"),
      "utf8",
    );
    expect(source).toContain('stdio: ["pipe", "pipe", "pipe"]');
    expect(source).toContain("child.stdin.end()");
    expect(source).toContain('digest("hex")');
    expect(source).not.toContain('stdio: ["ignore", "pipe", "pipe"]');
  });

  it("fails closed when runtime policy metadata is manipulated", async () => {
    const fixture = createTestRuntime();
    try {
      const validator = createEInvoiceValidator(fixture);
      await expect(validator.getStatus()).resolves.toMatchObject({ ok: true, available: true });
      const statePath = path.join(fixture.runtimeDir, "runtime-state.json");
      const state = JSON.parse(fs.readFileSync(statePath, "utf8"));
      state.policy.validatorEngineVersion = "..\\..\\outside";
      fs.writeFileSync(statePath, JSON.stringify(state));
      await expect(validator.getStatus()).resolves.toEqual({
        ok: true,
        available: false,
        reason: "runtime_invalid",
      });
    } finally {
      fs.rmSync(fixture.root, { recursive: true, force: true });
    }
  });

  it("fails closed when a bundled runtime file is replaced or added", async () => {
    const fixture = createTestRuntime();
    try {
      const validator = createEInvoiceValidator(fixture);
      const javaPath = path.join(fixture.runtimeDir, "java", "bin", "java.exe");
      fs.writeFileSync(javaPath, "changed-java");
      await expect(validator.getStatus()).resolves.toMatchObject({
        available: false,
        reason: "runtime_invalid",
      });

      fs.writeFileSync(javaPath, "java");
      fs.writeFileSync(path.join(fixture.runtimeDir, "unexpected.dll"), "unexpected");
      await expect(validator.getStatus()).resolves.toMatchObject({
        available: false,
        reason: "runtime_invalid",
      });
    } finally {
      fs.rmSync(fixture.root, { recursive: true, force: true });
    }
  });

  it("allows only one integrity check and validation job at a time", async () => {
    const fixture = createTestRuntime();
    try {
      const validator = createEInvoiceValidator(fixture);
      const firstValidation = validator.validateXmlContent(
        "x".repeat(MAX_EINVOICE_XML_BYTES + 1),
      );
      await expect(validator.validateXmlContent("<Invoice/>")).resolves.toEqual({
        ok: false,
        reason: "validator_busy",
      });
      await expect(firstValidation).resolves.toEqual({
        ok: false,
        reason: "payload_too_large",
      });
    } finally {
      fs.rmSync(fixture.root, { recursive: true, force: true });
    }
  });

  it("rejects missing, empty and oversized validator reports", () => {
    const workDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "bauplan-einvoice-report-"),
    );
    const emptyPath = path.join(workDir, "empty.xml");
    const validPath = path.join(workDir, "valid.xml");
    const oversizedPath = path.join(workDir, "oversized.xml");
    try {
      fs.writeFileSync(emptyPath, "");
      fs.writeFileSync(validPath, "<report/>");
      fs.writeFileSync(oversizedPath, "x");
      fs.truncateSync(oversizedPath, MAX_VALIDATOR_REPORT_BYTES + 1);
      expect(validateValidatorReportFile(path.join(workDir, "missing.xml"))).toEqual({
        ok: false,
        reason: "validator_reports_missing",
      });
      expect(validateValidatorReportFile(emptyPath)).toEqual({
        ok: false,
        reason: "validator_report_too_large",
      });
      expect(validateValidatorReportFile(validPath)).toEqual({
        ok: true,
        size: 9,
      });
      expect(validateValidatorReportFile(oversizedPath)).toEqual({
        ok: false,
        reason: "validator_report_too_large",
      });
    } finally {
      fs.rmSync(workDir, { recursive: true, force: true });
    }
  });
});
