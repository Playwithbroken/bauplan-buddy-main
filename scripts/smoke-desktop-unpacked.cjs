#!/usr/bin/env node

const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const { _electron: electron } = require("playwright");

const rootDir = process.cwd();
const exePath = path.join(
  rootDir,
  "release",
  "win-unpacked",
  "Bauplan Buddy.exe",
);
const expectedVersion = require(path.join(rootDir, "package.json")).version;
const startupLogPath = path.join(
  process.env.TEMP || process.env.TMP || rootDir,
  "bauplan-buddy-desktop.log",
);

function fail(message) {
  process.stderr.write(`\n[smoke-desktop-unpacked] ERROR: ${message}\n`);
  process.exit(1);
}

function readLog() {
  try {
    return fs.readFileSync(startupLogPath, "utf8");
  } catch {
    return "";
  }
}

function requestResult(url, options = {}) {
  return new Promise((resolve, reject) => {
    const request = http.request(url, options, (response) => {
      response.resume();
      response.once("end", () =>
        resolve({ statusCode: response.statusCode, headers: response.headers }),
      );
    });
    request.setTimeout(5000, () =>
      request.destroy(new Error("Renderer request timed out")),
    );
    request.once("error", reject);
    request.end();
  });
}

async function main() {
  if (process.platform !== "win32") {
    process.stdout.write("[smoke-desktop-unpacked] SKIP: Windows-only smoke\n");
    return;
  }

  if (!fs.existsSync(exePath)) {
    fail(`Missing unpacked executable: ${exePath}`);
  }

  const smokeUserDataDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "bauplan-buddy-smoke-"),
  );
  let electronApp;
  try {
    electronApp = await electron.launch({
      executablePath: exePath,
      args: [`--user-data-dir=${smokeUserDataDir}`],
      cwd: path.dirname(exePath),
      env: {
        ...process.env,
        ELECTRON_START_URL: "https://example.com/renderer?token=must-be-ignored",
      },
    });
    const window = await electronApp.firstWindow({ timeout: 15000 });
    const rendererErrors = [];
    window.on("pageerror", (error) => rendererErrors.push(error.message));
    // Do not abort createWindow's initial loadURL: the main process initializes
    // tray/updater only after it resolves. Reloading sooner tests a false race.
    await window.waitForFunction(async () => {
      const diagnostics = await window.desktop?.getDiagnostics();
      return diagnostics?.ok && diagnostics.startupLogTail.includes("app:startup-complete");
    }, undefined, { timeout: 20000 });
    // Observe a complete load; firstWindow can arrive after an early JS error.
    await window.reload({ waitUntil: "domcontentloaded", timeout: 15000 });
    await window.waitForLoadState("domcontentloaded", { timeout: 15000 });
    const rendererUrl = new URL(window.url());
    if (rendererUrl.hostname !== "127.0.0.1" || !rendererUrl.port) {
      throw new Error(`Unexpected renderer URL: ${rendererUrl.toString()}`);
    }
    const ping = await window.evaluate(() => window.desktop?.ping());
    if (!ping?.ok || ping.appVersion !== expectedVersion) {
      throw new Error(`Desktop IPC ping failed: ${JSON.stringify(ping)}`);
    }
    const auditAnchorApi = await window.evaluate(() => ({
      inspect: typeof window.desktop?.inspectAuditAnchor,
      initialize: typeof window.desktop?.initializeAuditAnchor,
      advance: typeof window.desktop?.advanceAuditAnchor,
      replaceForRestore: typeof window.desktop?.replaceAuditAnchorForRestore,
      recoverForRestore: typeof window.desktop?.recoverAuditAnchorForRestore,
    }));
    if (Object.values(auditAnchorApi).some((type) => type !== "function")) {
      throw new Error(
        `Protected audit anchor API is incomplete: ${JSON.stringify(auditAnchorApi)}`,
      );
    }
    await window.waitForFunction(
      () => (document.querySelector("#root")?.childElementCount || 0) > 0,
      undefined,
      { timeout: 15000 },
    );
    await window.getByRole("button", { name: "Anmelden", exact: true }).waitFor({
      state: "visible", timeout: 15000,
    });
    if (rendererErrors.length > 0) {
      throw new Error(`Packaged renderer startup failed: ${rendererErrors.join("; ")}`);
    }
    const auditAnchorLifecycle = await window.evaluate(async () => {
      const empty = { entryCount: 0, headHash: null };
      const first = {
        entryCount: 1,
        headHash: `sha256-v2-${"1".repeat(64)}`,
      };
      const conflicting = {
        entryCount: 1,
        headHash: `sha256-v2-${"2".repeat(64)}`,
      };
      const recovered = {
        entryCount: 2,
        headHash: `sha256-v2-${"3".repeat(64)}`,
      };
      let start = await window.desktop?.inspectAuditAnchor(empty);
      if (start?.ok && start.status === "uninitialized") {
        start = await window.desktop?.initializeAuditAnchor(empty);
      }
      const advance = await window.desktop?.advanceAuditAnchor(empty, first);
      const mismatch = await window.desktop?.inspectAuditAnchor(conflicting);
      const invalidRecovery = await window.desktop?.recoverAuditAnchorForRestore(
        first,
        recovered,
      );
      const recovery = await window.desktop?.recoverAuditAnchorForRestore(
        conflicting,
        recovered,
      );
      const final = await window.desktop?.inspectAuditAnchor(recovered);
      return { start, advance, mismatch, invalidRecovery, recovery, final };
    });
    if (
      !auditAnchorLifecycle.start?.ok ||
      !["match", "initialized"].includes(auditAnchorLifecycle.start.status) ||
      auditAnchorLifecycle.advance?.status !== "advanced" ||
      auditAnchorLifecycle.mismatch?.status !== "mismatch" ||
      Object.prototype.hasOwnProperty.call(
        auditAnchorLifecycle.mismatch || {},
        "stored",
      ) ||
      auditAnchorLifecycle.invalidRecovery?.reason !== "anchor_not_in_conflict" ||
      auditAnchorLifecycle.recovery?.status !== "recovered" ||
      auditAnchorLifecycle.final?.status !== "match"
    ) {
      throw new Error(
        `Protected audit anchor lifecycle failed: ${JSON.stringify(auditAnchorLifecycle)}`,
      );
    }
    const eInvoiceValidatorStatus = await window.evaluate(() =>
      window.desktop?.getEInvoiceValidatorStatus(),
    );
    if (
      !eInvoiceValidatorStatus?.ok ||
      !eInvoiceValidatorStatus.available ||
      eInvoiceValidatorStatus.policy?.validatorEngineVersion !== "1.6.3" ||
      eInvoiceValidatorStatus.policy?.xrechnungVersion !== "3.0.2" ||
      eInvoiceValidatorStatus.policy?.validatorConfigurationRelease !== "2026-08-31" ||
      eInvoiceValidatorStatus.policy?.javaRuntimeVersion !== "21.0.12+8"
    ) {
      throw new Error(
        `Bundled E-invoice runtime failed integrity verification: ${JSON.stringify(eInvoiceValidatorStatus)}`,
      );
    }
    const rendererSecurity = await window.evaluate(async () => ({
      hasNodeRequire: typeof window.require !== "undefined",
      geolocation: (await navigator.permissions.query({ name: "geolocation" }))
        .state,
      notifications: await Notification.requestPermission(),
      arbitraryFileRead: await window.desktop?.readFile(
        "C:\\Windows\\System32\\drivers\\etc\\hosts",
      ),
      executableWrite: await window.desktop?.writeFile(
        "blocked-smoke.cmd",
        "ZWNobyBibG9ja2Vk",
      ),
    }));
    if (
      rendererSecurity.hasNodeRequire ||
      rendererSecurity.geolocation !== "denied" ||
      rendererSecurity.notifications !== "denied" ||
      rendererSecurity.arbitraryFileRead?.ok !== false ||
      rendererSecurity.arbitraryFileRead?.reason !== "path_not_allowed" ||
      rendererSecurity.executableWrite?.ok !== false ||
      rendererSecurity.executableWrite?.reason !== "unsupported_file_type"
    ) {
      throw new Error(
        `Desktop renderer permissions are too broad: ${JSON.stringify(rendererSecurity)}`,
      );
    }
    const diagnosticsPrivacy = await window.evaluate(async () => {
      console.error(
        "diagnostic-secret max@example.com DE89370400440532013000 " +
          "https://updates.bauplanbuddy.com/check?token=secret",
      );
      await new Promise((resolve) => setTimeout(resolve, 100));
      return window.desktop?.getDiagnostics();
    });
    if (
      !diagnosticsPrivacy?.ok ||
      diagnosticsPrivacy.startupLogPath !== "bauplan-buddy-desktop.log" ||
      /[\\/]/.test(diagnosticsPrivacy.startupLogPath) ||
      diagnosticsPrivacy.startupLogTail.includes("diagnostic-secret") ||
      diagnosticsPrivacy.startupLogTail.includes("max@example.com") ||
      diagnosticsPrivacy.startupLogTail.includes("DE89370400440532013000") ||
      diagnosticsPrivacy.startupLogTail.includes("token=secret") ||
      diagnosticsPrivacy.isDev !== false ||
      !diagnosticsPrivacy.currentUrl ||
      new URL(diagnosticsPrivacy.currentUrl).origin !== rendererUrl.origin
    ) {
      throw new Error(
        `Desktop diagnostics exposed renderer data: ${JSON.stringify(diagnosticsPrivacy)}`,
      );
    }
    await window.waitForFunction(
      () => (document.querySelector("#root")?.childElementCount || 0) > 0,
      undefined,
      { timeout: 15000 },
    );
    const updaterBoundary = await window.evaluate(async () => ({
      download: await window.desktop?.downloadUpdate(),
      install: await window.desktop?.installUpdate(),
    }));
    if (updaterBoundary.download?.reason === "updater_unavailable") {
      const updaterLoadError = await electronApp.evaluate(() => {
        try {
          process.mainModule.require("electron-updater");
          return "no direct module load error";
        } catch (error) { return error.message; }
      });
      throw new Error(`Packaged updater cannot load: ${updaterLoadError}`);
    }
    if (
      updaterBoundary.download?.ok !== false ||
      updaterBoundary.download?.reason !== "no_update_available" ||
      updaterBoundary.install?.ok !== false ||
      updaterBoundary.install?.reason !== "no_downloaded_update"
    ) {
      throw new Error(
        `Desktop updater accepted an unprepared operation: ${JSON.stringify(updaterBoundary)}`,
      );
    }
    const scriptSecurity = await window.evaluate(() => {
      const nonces = Array.from(document.scripts, (script) => script.nonce);
      return {
        scriptCount: nonces.length,
        missingNonceCount: nonces.filter((nonce) => !nonce).length,
        uniqueNonceCount: new Set(nonces).size,
      };
    });
    if (
      scriptSecurity.scriptCount < 1 ||
      scriptSecurity.missingNonceCount !== 0 ||
      scriptSecurity.uniqueNonceCount !== 1
    ) {
      throw new Error(
        `Desktop script nonces are incomplete: ${JSON.stringify(scriptSecurity)}`,
      );
    }
    const currentLog = readLog();
    const currentLogSize = fs.statSync(startupLogPath, {
      throwIfNoEntry: false,
    })?.size || 0;
    if (!currentLog.includes("renderer-server:listening")) {
      throw new Error(
        `Desktop app did not report renderer startup. Log: ${startupLogPath}`,
      );
    }
    if (currentLog.includes("Refused to execute inline script")) {
      throw new Error("Desktop CSP blocked a required startup script");
    }
    if (currentLogSize > 512 * 1024) {
      throw new Error(`Desktop diagnostic log exceeded its limit: ${currentLogSize}`);
    }
    const rendererOrigin = rendererUrl.origin;
    const rendererResponse = await requestResult(rendererOrigin, {
      method: "GET",
    });
    const contentSecurityPolicy =
      rendererResponse.headers["content-security-policy"] || "";
    const scriptSource = contentSecurityPolicy.match(
      /(?:^|;\s*)script-src\s+([^;]+)/,
    )?.[1];
    if (
      rendererResponse.statusCode !== 200 ||
      !scriptSource?.includes("'nonce-") ||
      scriptSource.includes("'unsafe-inline'") ||
      !contentSecurityPolicy.includes("script-src-attr 'none'") ||
      contentSecurityPolicy.includes("fonts.googleapis.com") ||
      contentSecurityPolicy.includes("fonts.gstatic.com")
    ) {
      throw new Error(
        `Renderer CSP is not nonce protected: ${contentSecurityPolicy}`,
      );
    }
    const blockedMethodStatus = await requestResult(rendererOrigin, {
      method: "POST",
    });
    if (blockedMethodStatus.statusCode !== 405) {
      throw new Error(
        `Renderer accepted an invalid HTTP method (${blockedMethodStatus.statusCode})`,
      );
    }
    const blockedHostStatus = await requestResult(rendererOrigin, {
      method: "GET",
      headers: { Host: "example.com" },
    });
    if (blockedHostStatus.statusCode !== 400) {
      throw new Error(
        `Renderer accepted an invalid Host header (${blockedHostStatus.statusCode})`,
      );
    }
  } finally {
    await electronApp?.close().catch(() => undefined);
    fs.rmSync(smokeUserDataDir, { recursive: true, force: true });
  }

  process.stdout.write(
    `[smoke-desktop-unpacked] OK: launched ${path.relative(rootDir, exePath)} and verified audit-anchor/IPC/HTTP/permission/CSP boundaries\n`,
  );
}

main().catch((error) => fail(error?.message || String(error)));
