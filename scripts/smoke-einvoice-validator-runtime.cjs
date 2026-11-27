#!/usr/bin/env node

const fs = require("fs");
const fsPromises = require("fs/promises");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const rootDir = path.resolve(__dirname, "..");
const runtimeDir = path.join(rootDir, ".cache", "einvoice-validator", "runtime");
const statePath = path.join(runtimeDir, "runtime-state.json");

function fail(message) {
  process.stderr.write(`[einvoice-validator-smoke] ERROR: ${message}\n`);
  process.exit(1);
}

function assertReport(filePath, label) {
  const stat = fs.statSync(filePath, { throwIfNoEntry: false });
  if (!stat?.isFile() || stat.size < 100) {
    throw new Error(`${label} wurde nicht oder nur leer erzeugt.`);
  }
}

async function main() {
  if (!fs.existsSync(statePath)) {
    fail("Vorbereitete Runtime fehlt. Zuerst npm run prepare:einvoice-validator ausfuehren.");
  }
  const state = JSON.parse(await fsPromises.readFile(statePath, "utf8"));
  const javaPath = path.join(runtimeDir, "java", "bin", "java.exe");
  const validatorPath = path.join(
    runtimeDir,
    "validator",
    `validator-${state.policy.validatorEngineVersion}-standalone.jar`,
  );
  const configurationDir = path.join(runtimeDir, "configuration");
  const scenarioPath = path.join(configurationDir, "scenarios.xml");
  const mustangPath = path.join(runtimeDir, "zugferd", "Mustang-CLI-2.26.0.jar");
  const smokeDir = await fsPromises.mkdtemp(path.join(os.tmpdir(), "bauplan-einvoice-smoke-"));

  try {
    const invoicePath = path.join(smokeDir, "invalid-invoice.xml");
    await fsPromises.writeFile(
      invoicePath,
      '<?xml version="1.0" encoding="UTF-8"?>\n<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"/>\n',
      "utf8",
    );

    const result = spawnSync(
      javaPath,
      ["-jar", validatorPath, "-s", scenarioPath, "-r", configurationDir, "-h", invoicePath],
      {
        cwd: smokeDir,
        encoding: "utf8",
        timeout: 60_000,
        windowsHide: true,
      },
    );
    if (result.error || result.signal) {
      const details = (result.stderr || result.stdout || result.error?.message || "").trim();
      throw new Error(`KoSIT-Prozess fehlgeschlagen${details ? `: ${details}` : "."}`);
    }

    const mustangResult = spawnSync(javaPath, ["-jar", mustangPath, "--help"], {
      cwd: smokeDir,
      encoding: "utf8",
      timeout: 30_000,
      windowsHide: true,
    });
    if (mustangResult.error || mustangResult.status !== 0 || !mustangResult.stdout.includes("Mustangproject")) {
      const details = (mustangResult.stderr || mustangResult.stdout || mustangResult.error?.message || "").trim();
      throw new Error(`Mustang-Prozess fehlgeschlagen${details ? `: ${details}` : "."}`);
    }

    const xmlReportPath = path.join(smokeDir, "invalid-invoice-report.xml");
    const htmlReportPath = path.join(smokeDir, "invalid-invoice-report.html");
    assertReport(xmlReportPath, "XML-Pruefbericht");
    assertReport(htmlReportPath, "HTML-Pruefbericht");
    if (result.status === 0) {
      throw new Error("Das bewusst unvollstaendige Testdokument wurde unerwartet akzeptiert.");
    }

    const xmlReport = await fsPromises.readFile(xmlReportPath, "utf8");
    if (!/report/i.test(xmlReport) || !/invalid-invoice\.xml/i.test(xmlReport)) {
      throw new Error("XML-Pruefbericht enthaelt keinen nachvollziehbaren Dokumentbezug.");
    }

    process.stdout.write(
      `[einvoice-validator-smoke] OK: KoSIT erzeugt XML- und HTML-Bericht; Mustang startet mit Runtime ${state.policy.javaRuntimeVersion}.\n`,
    );
  } finally {
    await fsPromises.rm(smokeDir, { recursive: true, force: true });
  }
}

main().catch((error) => fail(error?.message || String(error)));
