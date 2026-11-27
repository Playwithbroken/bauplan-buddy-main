#!/usr/bin/env node

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const { chromium, _electron: electron } = require("playwright");

const rootDir = process.cwd();
const releaseDir = path.join(rootDir, "release");
const packageName = JSON.parse(
  fs.readFileSync(path.join(rootDir, "package.json"), "utf8")
).name;
const productName = "Bauplan Buddy";
const defaultInstallDir = path.join(
  process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"),
  "Programs",
  packageName
);
const testRootDir = fs.mkdtempSync(path.join(os.tmpdir(), "bauplan-installer-test-"));
const requestedInstallDir = path.join(testRootDir, "install");
const browserProfileDir = path.join(testRootDir, "browser");
const updaterProfileDir = path.join(testRootDir, "updater");
const appProfileDir = path.join(testRootDir, "app-profile");
const ownedDirectories = new Set([testRootDir, requestedInstallDir, browserProfileDir, updaterProfileDir, appProfileDir].map(dir => path.resolve(dir)));
const startupLogPath = path.join(os.tmpdir(), "bauplan-buddy-desktop.log");

function fail(message) {
  throw new Error(message);
}

function info(message) {
  process.stdout.write(`[smoke-desktop-installer] ${message}\n`);
}

function readLog() {
  try {
    return fs.readFileSync(startupLogPath, "utf8");
  } catch {
    return "";
  }
}

function extractRendererUrl(logText) {
  const matches = [...logText.matchAll(/renderer-server:listening\s+(http:\/\/127\.0\.0\.1:\d+)/g)];
  const lastMatch = matches.at(-1);
  return lastMatch?.[1] || null;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function findInstaller() {
  if (!fs.existsSync(releaseDir)) {
    fail(`Release directory not found: ${releaseDir}`);
  }

  const installers = fs
    .readdirSync(releaseDir)
    .filter((file) => /^Bauplan Buddy Setup .*\.exe$/i.test(file))
    .map((file) => path.join(releaseDir, file));

  if (installers.length === 0) {
    fail("No Windows installer found in release/");
  }

  installers.sort((left, right) => fs.statSync(right).mtimeMs - fs.statSync(left).mtimeMs);
  return installers[0];
}

function runProcess(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: "ignore",
      windowsHide: true,
      ...options,
    });

    child.once("error", reject);
    child.once("exit", (code) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(`${path.basename(command)} exited with code ${code}`));
    });
  });
}

async function killProcessTree(pid) {
  if (!pid) {
    return;
  }

  await runProcess("taskkill.exe", ["/PID", String(pid), "/T", "/F"]).catch(() => {
    // The app may already be closed.
  });
}

async function removeDirectoryIfSafe(targetDir, options = {}) {
  const resolvedTarget = path.resolve(targetDir);
  const resolvedTemp = path.resolve(os.tmpdir());
  const attempts = options.attempts || 10;
  const delayMs = options.delayMs || 500;
  if (!resolvedTarget.startsWith(resolvedTemp + path.sep) || !ownedDirectories.has(resolvedTarget)) {
    throw new Error("Refusing cleanup outside this test's owned directories");
  }

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      fs.rmSync(resolvedTarget, { recursive: true, force: true });
      return;
    } catch (error) {
      if (attempt === attempts - 1) {
        throw error;
      }

      await wait(delayMs);
    }
  }
}

async function waitForInstalledExe(candidates) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const found = candidates.find((candidate) => fs.existsSync(candidate));
    if (found) {
      return found;
    }

    await wait(500);
  }

  fail(`Installed executable not found. Checked: ${candidates.join(", ")}`);
}

async function smokeInstalledApp(exePath) {
  const previousLog = readLog();
  const child = spawn(exePath, [`--user-data-dir=${appProfileDir}`], {
    cwd: path.dirname(exePath),
    detached: false,
    stdio: "ignore",
    windowsHide: true,
  });

  let exitCode = null;
  child.once("exit", (code) => {
    exitCode = code;
  });

  let ready = false;
  let rendererUrl = null;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    await wait(500);
    if (exitCode !== null) {
      fail(`Installed desktop app exited before smoke completed with code ${exitCode}`);
    }

    const currentLog = readLog();
    rendererUrl =
      currentLog !== previousLog ? extractRendererUrl(currentLog) : null;
    if (rendererUrl) {
      ready = true;
      break;
    }
  }

  if (!ready) {
    await killProcessTree(child.pid);
    fail(`Installed desktop app did not report renderer startup. Log: ${startupLogPath}`);
  }

  return { child, rendererUrl };
}

async function createRendererContext() {
  await removeDirectoryIfSafe(browserProfileDir);
  return chromium.launchPersistentContext(browserProfileDir, {
    acceptDownloads: true,
    headless: true,
  });
}

function trackRuntimeErrors(page) {
  const runtimeErrors = [];

  page.on("pageerror", (error) => runtimeErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      const sourceUrl = message.location().url;
      runtimeErrors.push(
        sourceUrl ? `${message.text()} (${sourceUrl})` : message.text(),
      );
    }
  });

  return runtimeErrors;
}

async function seedOfflineUser(page) {
  await page.evaluate(() => {
    localStorage.setItem(
      "bauplan_offline_user",
      JSON.stringify({
        id: "installer-smoke-admin",
        email: "admin@bauplan.de",
        firstName: "Installer",
        lastName: "Smoke",
        name: "Installer Smoke",
        role: "ADMIN",
        status: "ACTIVE",
        permissions: [],
      })
    );
    localStorage.setItem(
      "bauplan_beta_user",
      JSON.stringify({
        email: "admin@bauplan.de",
        name: "Installer Smoke",
        role: "Admin",
      })
    );
  });
}

async function prepareInstalledRenderer(context, rendererUrl) {
  if (!rendererUrl) {
    fail("Missing installed renderer URL");
  }

  const page = context.pages()[0] || await context.newPage();
  const runtimeErrors = trackRuntimeErrors(page);

  await page.goto(`${rendererUrl}/#/login`, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    localStorage.removeItem("bauplan_offline_user");
    localStorage.removeItem("bauplan_beta_user");
    localStorage.removeItem("bauplan_beta_store");
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await page.waitForURL("**/#/dashboard");
  await page.getByRole("heading", { name: "Dashboard" }).waitFor();

  await page.goto(`${rendererUrl}/#/projects`, { waitUntil: "domcontentloaded" });
  await page.getByPlaceholder("Projektname eingeben").fill("Installer Smoke Projekt");
  await page.getByRole("button", { name: "Projekt anlegen" }).click();
  await page.getByText("Installer Smoke Projekt", { exact: true }).waitFor();

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByText("Installer Smoke Projekt", { exact: true }).waitFor();

  await page.goto(`${rendererUrl}/#/settings`, { waitUntil: "domcontentloaded" });
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /^(Lokale )?Daten sichern$/ }).click();
  const download = await downloadPromise;
  const backupPath = path.join(testRootDir, "synthetic-backup.json");
  await download.saveAs(backupPath);
  if (!download.suggestedFilename().includes("bauplan-buddy-beta-backup")) {
    fail(`Unexpected backup filename: ${download.suggestedFilename()}`);
  }
  if (!backupPath) {
    fail("Backup export did not produce a readable download path");
  }

  if (runtimeErrors.length > 0) {
    fail(`Installed renderer reported runtime errors: ${runtimeErrors.join(" | ")}`);
  }

  return backupPath;
}

async function verifyRestartAndBackupImport(context, rendererUrl, backupPath) {
  if (!rendererUrl) {
    fail("Missing restarted renderer URL");
  }

  const page = context.pages()[0] || await context.newPage();
  const runtimeErrors = trackRuntimeErrors(page);

  await page.goto(`${rendererUrl}/#/projects`, { waitUntil: "domcontentloaded" });
  await page.getByText("Installer Smoke Projekt", { exact: true }).waitFor();

  await page.goto(`${rendererUrl}/#/settings`, { waitUntil: "domcontentloaded" });
  page.once("dialog", async (dialog) => {
    if (!dialog.message().includes("Lokale Daten wirklich")) {
      fail(`Unexpected reset confirmation message: ${dialog.message()}`);
    }
    await dialog.accept();
  });
  await page.getByRole("button", { name: "Beispieldaten zurücksetzen" }).click();
  await page.goto(`${rendererUrl}/#/projects`, { waitUntil: "domcontentloaded" });
  await page.getByText("Installer Smoke Projekt", { exact: true }).waitFor({ state: "hidden" });

  await page.goto(`${rendererUrl}/#/settings`, { waitUntil: "domcontentloaded" });
  page.once("dialog", async (dialog) => {
    if (!dialog.message().includes("Datensicherung einspielen")) {
      fail(`Unexpected backup restore confirmation message: ${dialog.message()}`);
    }
    await dialog.accept();
  });
  const backupReload = page.waitForEvent("load");
  await page.getByLabel("Datensicherung auswählen").setInputFiles(backupPath);
  await backupReload;
  await page.goto(`${rendererUrl}/#/projects`, { waitUntil: "domcontentloaded" });
  await page.getByText("Installer Smoke Projekt", { exact: true }).waitFor();

  if (runtimeErrors.length > 0) {
    fail(`Restarted renderer reported runtime errors: ${runtimeErrors.join(" | ")}`);
  }
}

function launchInstalledElectron(exePath, profileDir = updaterProfileDir) {
  return electron.launch({
    executablePath: exePath,
    cwd: path.dirname(exePath),
    args: [`--user-data-dir=${profileDir}`],
    timeout: 30000,
  });
}

async function verifyInstalledPrintPreview(electronApp, page, options) {
  const popupPromise = electronApp.waitForEvent("window");
  await page.getByRole("button", { name: options.triggerName }).click();
  const preview = await popupPromise;
  const runtimeErrors = trackRuntimeErrors(preview);

  try {
    await preview.waitForLoadState("domcontentloaded");
    if (await preview.evaluate(() => typeof window.desktop !== "undefined")) {
      fail("Print preview unexpectedly exposes the privileged desktop API");
    }
    await preview
      .getByRole("heading", { name: options.expectedText, exact: true })
      .waitFor();
    const printButton = preview.getByRole("button", {
      name: "Drucker-Einstellungen öffnen",
    });
    await printButton.waitFor();
    await preview.evaluate(() => {
      window.print = () => {
        document.body.dataset.printTriggered = "true";
      };
    });
    await printButton.click();
    if (
      (await preview.locator("body").getAttribute("data-print-triggered")) !==
      "true"
    ) {
      fail(`Print action was not connected for ${options.expectedText}`);
    }
    if (runtimeErrors.length > 0) {
      fail(
        `Installed print preview reported runtime errors: ${runtimeErrors.join(" | ")}`,
      );
    }
  } finally {
    await preview.close().catch(() => undefined);
  }
}

async function verifyInstalledElectronPersistenceAndUpdater(exePath) {
  await removeDirectoryIfSafe(updaterProfileDir);
  let electronApp = await launchInstalledElectron(exePath);
  let expectedOrigin = null;

  try {
    const page = await electronApp.firstWindow();
    const runtimeErrors = trackRuntimeErrors(page);
    await page.waitForFunction(async () => {
      const diagnostics = await window.desktop?.getDiagnostics();
      return diagnostics?.ok && diagnostics.startupLogTail.includes("app:startup-complete");
    }, undefined, { timeout: 20000 });

    await page.goto(`${page.url()}#/login`, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
      localStorage.removeItem("bauplan_offline_user");
      localStorage.removeItem("bauplan_beta_user");
    });
    await page.goto(`${page.url()}#/login`, { waitUntil: "domcontentloaded" });

    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.waitForURL("**/#/dashboard");
    expectedOrigin = new URL(page.url()).origin;
    if (expectedOrigin !== "http://127.0.0.1:43877") {
      fail(`Unexpected installed renderer origin: ${expectedOrigin}`);
    }

    await page.goto(`${expectedOrigin}/#/projects`, {
      waitUntil: "domcontentloaded",
    });
    await page
      .getByPlaceholder("Projektname eingeben")
      .fill("Nativer Installer Neustart");
    await page.getByRole("button", { name: "Projekt anlegen" }).click();
    await page
      .getByText("Nativer Installer Neustart", { exact: true })
      .waitFor();

    if (runtimeErrors.length > 0) {
      fail(
        `Installed Electron profile reported runtime errors: ${runtimeErrors.join(" | ")}`,
      );
    }

    await electronApp.close();
    electronApp = null;
    await wait(1000);

    electronApp = await launchInstalledElectron(exePath);
    const restartedPage = await electronApp.firstWindow();
    const restartRuntimeErrors = trackRuntimeErrors(restartedPage);
    const restartedOrigin = new URL(restartedPage.url()).origin;
    if (restartedOrigin !== expectedOrigin) {
      fail(
        `Installed renderer origin changed after restart: ${expectedOrigin} -> ${restartedOrigin}`,
      );
    }

    await restartedPage.goto(`${restartedOrigin}/#/projects`, {
      waitUntil: "domcontentloaded",
    });
    await restartedPage
      .getByText("Nativer Installer Neustart", { exact: true })
      .waitFor();
    await restartedPage.goto(`${restartedOrigin}/#/settings`, {
      waitUntil: "domcontentloaded",
    });

    await restartedPage
      .getByRole("button", { name: "Logo auswählen" })
      .waitFor();
    await restartedPage
      .getByRole("region", { name: "Drucklayout Vorschau" })
      .waitFor();
    await verifyInstalledPrintPreview(electronApp, restartedPage, {
      triggerName: "Drucklayout-Vorschau öffnen",
      expectedText: "Drucklayout-Vorschau",
    });

    await restartedPage.goto(`${restartedOrigin}/#/quotes`, {
      waitUntil: "domcontentloaded",
    });
    await verifyInstalledPrintPreview(electronApp, restartedPage, {
      triggerName: "Eintrag Metallbau Eingangsanlage Druckansicht öffnen",
      expectedText: "Metallbau Eingangsanlage",
    });

    await restartedPage.goto(`${restartedOrigin}/#/invoices`, {
      waitUntil: "domcontentloaded",
    });
    await verifyInstalledPrintPreview(electronApp, restartedPage, {
      triggerName: "Eintrag Abschlagsrechnung Rohbau Druckansicht öffnen",
      expectedText: "Abschlagsrechnung Rohbau",
    });

    await restartedPage.goto(`${restartedOrigin}/#/settings`, {
      waitUntil: "domcontentloaded",
    });
    await restartedPage.getByText("Desktop-Updates").waitFor();
    await restartedPage
      .getByRole("button", { name: "Updater prüfen" })
      .click();
    await restartedPage
      .getByText("Update-Checks sind in dieser lokalen Desktop-Version derzeit deaktiviert.")
      .waitFor();

    if (restartRuntimeErrors.length > 0) {
      fail(
        `Restarted Electron profile reported runtime errors: ${restartRuntimeErrors.join(" | ")}`,
      );
    }
  } finally {
    await electronApp?.close().catch(() => undefined);
    await removeDirectoryIfSafe(updaterProfileDir);
  }
}

async function cleanupInstall(installedExePath) {
  const installDir = path.dirname(installedExePath);
  if (path.resolve(installDir) !== path.resolve(requestedInstallDir)) {
    throw new Error("Refusing to uninstall outside this test's installation directory");
  }
  const uninstaller = path.join(installDir, `Uninstall ${productName}.exe`);

  if (fs.existsSync(uninstaller)) {
    await runProcess(uninstaller, ["/S"]);
    for (let attempt = 0; attempt < 60 && fs.existsSync(installedExePath); attempt += 1) {
      await wait(500);
    }
    if (fs.existsSync(installedExePath)) throw new Error("Uninstaller did not remove the installed executable");
  }

  if (path.resolve(installDir) === path.resolve(requestedInstallDir)) {
    await removeDirectoryIfSafe(installDir, { attempts: 45, delayMs: 1000 });
  }
}

async function main() {
  if (process.platform !== "win32") {
    info("SKIP: Windows-only installer smoke");
    return;
  }

  await removeDirectoryIfSafe(requestedInstallDir);
  const installerPath = findInstaller();
  info(`Installing ${path.relative(rootDir, installerPath)}`);

  if (fs.existsSync(defaultInstallDir)) {
    fail("Existing local installation found; isolated installer smoke requires a clean Windows user or VM.");
  }

  await runProcess(installerPath, ["/S", `/D=${requestedInstallDir}`]);
  const installedExePath = await waitForInstalledExe([
    path.join(requestedInstallDir, `${productName}.exe`),
  ]);
  let electronApp = null;
  const startupOnly = process.argv.includes("--startup-only");

  try {
    electronApp = await launchInstalledElectron(installedExePath, appProfileDir);
    let page = await electronApp.firstWindow();
    await page.waitForFunction(async () => {
      const diagnostics = await window.desktop?.getDiagnostics();
      return diagnostics?.ok && diagnostics.startupLogTail.includes("app:startup-complete");
    }, undefined, { timeout: 20000 });
    const rendererUrl = new URL(page.url()).origin;
    if (startupOnly) {
      const errors = trackRuntimeErrors(page);
      await page.getByRole("button", { name: "Anmelden", exact: true }).waitFor();
      const ping = await page.evaluate(() => window.desktop?.ping());
      if (!ping?.ok) fail("Installed desktop IPC ping failed");
      await electronApp.close(); electronApp = null;
      await wait(1000);
      electronApp = await launchInstalledElectron(installedExePath, appProfileDir);
      page = await electronApp.firstWindow();
      const restartErrors = trackRuntimeErrors(page);
      await page.waitForFunction(async () => {
        const diagnostics = await window.desktop?.getDiagnostics();
        return diagnostics?.ok && diagnostics.startupLogTail.includes("app:startup-complete");
      }, undefined, { timeout: 20000 });
      await page.getByRole("button", { name: "Anmelden", exact: true }).waitFor();
      if (new URL(page.url()).origin !== rendererUrl) fail("Installed renderer origin changed after restart");
      if (errors.length || restartErrors.length) fail("Installed renderer reported runtime errors");
      info("PASS: installation, native startup, IPC and restart to login; authenticated workflows not exercised");
      return;
    }
    const backupPath = await prepareInstalledRenderer(page.context(), rendererUrl);
    await electronApp.close(); electronApp = null;
    await wait(1000);
    electronApp = await launchInstalledElectron(installedExePath, appProfileDir);
    page = await electronApp.firstWindow();
    await page.waitForFunction(async () => {
      const diagnostics = await window.desktop?.getDiagnostics();
      return diagnostics?.ok && diagnostics.startupLogTail.includes("app:startup-complete");
    }, undefined, { timeout: 20000 });
    await verifyRestartAndBackupImport(
      page.context(),
      new URL(page.url()).origin,
      backupPath
    );

    await electronApp.close(); electronApp = null;
    await wait(1000);
    await verifyInstalledElectronPersistenceAndUpdater(installedExePath);

    info(`OK: installed, restarted and exercised ${installedExePath}`);
  } catch (error) {
    const page = (await electronApp?.windows())?.[0];
    if (page && !page.isClosed()) {
      const text = await page.locator("body").innerText().catch(() => "unavailable");
      info(`Failed synthetic test screen: ${text.slice(0, 1500)}`);
    }
    throw error;
  } finally {
    await electronApp?.close().catch(() => undefined);
    await removeDirectoryIfSafe(browserProfileDir);
    await removeDirectoryIfSafe(updaterProfileDir);
    await cleanupInstall(installedExePath);
    info("PASS: uninstaller removed the temporary installed executable");
  }
}

main().catch((error) => {
  process.stderr.write(`\n[smoke-desktop-installer] ERROR: ${error?.message || String(error)}\n`);
  process.exitCode = 1;
}).finally(async () => {
  if (fs.existsSync(path.join(requestedInstallDir, `${productName}.exe`))) {
    info(`Keeping failed test installation for inspection: ${testRootDir}`);
  } else {
    await removeDirectoryIfSafe(testRootDir);
  }
});
