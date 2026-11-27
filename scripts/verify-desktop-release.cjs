#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFileSync, spawnSync } = require("child_process");
const asar = require("@electron/asar");
const vm = require("node:vm");

const requiredOcrAssets = [
  "dist/ocr/worker.min.js",
  "dist/ocr/deu.traineddata.gz",
  "dist/ocr/tesseract-core-lstm.wasm.js",
  "dist/ocr/tesseract-core-simd-lstm.wasm.js",
];
const requiredEInvoiceAssets = [
  "electron/resources/einvoice-validator/manifest.json",
];

function execPowerShell(command) {
  const args = ["-NoProfile", "-NonInteractive", "-Command", command];
  try {
    return execFileSync("pwsh.exe", args, { encoding: "utf8" });
  } catch (error) {
    if (error && error.code === "ENOENT") {
      return execFileSync("powershell.exe", args, { encoding: "utf8" });
    }
    throw error;
  }
}

function parseArgs(argv) {
  const parsed = {};
  for (const arg of argv) {
    if (!arg.startsWith("--")) continue;
    const [key, value] = arg.slice(2).split("=");
    parsed[key] = value ?? "true";
  }
  return parsed;
}

function fail(message) {
  process.stderr.write(`\n[verify-desktop-release] ERROR: ${message}\n`);
  process.exit(1);
}

function ensureAnyMatch(files, patterns, label) {
  const matched = files.filter((file) => patterns.some((re) => re.test(file)));
  if (matched.length === 0) {
    fail(`Missing ${label}. Expected one of: ${patterns.map((p) => p.toString()).join(", ")}`);
  }

  return matched;
}

function verifyUnsignedWindowsInstaller(releaseDir, installerName) {
  if (process.platform !== "win32") {
    process.stdout.write(
      "[verify-desktop-release] WARN: skipping Authenticode check outside Windows.\n"
    );
    return;
  }

  const installerPath = path.join(releaseDir, installerName);
  const powershellPath = installerPath.replace(/'/g, "''");
  const powershellCommand = [
    `$signature = Get-AuthenticodeSignature -LiteralPath '${powershellPath}'`,
    "Write-Output $signature.Status",
  ].join("; ");

  let status;
  try {
    status = execPowerShell(powershellCommand).trim();
  } catch (error) {
    fail(`Unable to inspect Authenticode signature for ${installerName}: ${error.message}`);
  }

  if (status !== "NotSigned") {
    fail(`Expected unsigned Windows beta installer, got Authenticode status "${status}".`);
  }

  process.stdout.write(
    `[verify-desktop-release] Authenticode OK: ${installerName} is unsigned.\n`
  );
}

function verifySignedWindowsArtifact(filePath, expectedCertificateSha256) {
  if (process.platform !== "win32") {
    fail("Signed Windows artifacts must be verified on Windows.");
  }

  const powershellPath = filePath.replace(/'/g, "''");
  const powershellCommand = [
    `$signature = Get-AuthenticodeSignature -LiteralPath '${powershellPath}'`,
    "$certificateHash = if ($signature.SignerCertificate) { $signature.SignerCertificate.GetCertHashString([System.Security.Cryptography.HashAlgorithmName]::SHA256) } else { '' }",
    "[PSCustomObject]@{ Status = [string]$signature.Status; Subject = [string]$signature.SignerCertificate.Subject; CertificateSha256 = [string]$certificateHash } | ConvertTo-Json -Compress",
  ].join("; ");

  let signature;
  try {
    signature = JSON.parse(execPowerShell(powershellCommand).trim());
  } catch (error) {
    fail(
      `Unable to inspect Authenticode signature for ${path.basename(filePath)}: ${error.message}`,
    );
  }

  if (signature.Status !== "Valid") {
    fail(
      `Expected a valid Authenticode signature for ${path.basename(filePath)}, got "${signature.Status}".`,
    );
  }
  const actualCertificateSha256 = String(signature.CertificateSha256 || "")
    .replace(/\s+/g, "")
    .toUpperCase();
  if (actualCertificateSha256 !== expectedCertificateSha256) {
    fail(
      `Unexpected signing certificate for ${path.basename(filePath)}. Expected SHA256 ${expectedCertificateSha256}, got ${actualCertificateSha256 || "missing"}.`,
    );
  }

  process.stdout.write(
    `[verify-desktop-release] Authenticode OK: ${path.basename(filePath)} signed by ${signature.Subject} (${actualCertificateSha256}).\n`,
  );
}

function verifySignedAndNotarizedMacArtifact(filePath, expectedTeamId) {
  if (process.platform !== "darwin") {
    fail("Signed macOS artifacts must be verified on macOS.");
  }
  if (!/^[A-Z0-9]{10}$/.test(expectedTeamId)) {
    fail("APPLE_TEAM_ID must contain the expected 10-character Apple team ID.");
  }

  for (const [command, args, label] of [
    [
      "codesign",
      ["--verify", "--deep", "--strict", "--verbose=2", filePath],
      "code signature",
    ],
    [
      "spctl",
      [
        "--assess",
        "--type",
        "open",
        "--context",
        "context:primary-signature",
        "--verbose=2",
        filePath,
      ],
      "Gatekeeper assessment",
    ],
    ["xcrun", ["stapler", "validate", filePath], "notarization staple"],
  ]) {
    const result = spawnSync(command, args, { encoding: "utf8" });
    if (result.status !== 0) {
      fail(
        `Invalid macOS ${label} for ${path.basename(filePath)}: ${(result.stderr || result.stdout || "unknown error").trim()}`,
      );
    }
  }

  const details = spawnSync(
    "codesign",
    ["-dv", "--verbose=4", filePath],
    { encoding: "utf8" },
  );
  const signatureDetails = `${details.stdout || ""}${details.stderr || ""}`;
  if (
    details.status !== 0 ||
    !signatureDetails.includes(`TeamIdentifier=${expectedTeamId}`)
  ) {
    fail(
      `Unexpected macOS signing team for ${path.basename(filePath)}. Expected ${expectedTeamId}.`,
    );
  }

  process.stdout.write(
    `[verify-desktop-release] macOS trust OK: ${path.basename(filePath)} signed by team ${expectedTeamId} and notarization stapled.\n`,
  );
}

function readWindowsVersionInfo(filePath) {
  if (process.platform !== "win32") {
    return null;
  }

  const powershellPath = filePath.replace(/'/g, "''");
  const powershellCommand = [
    `$versionInfo = (Get-Item -LiteralPath '${powershellPath}').VersionInfo`,
    ";",
    "[PSCustomObject]@{",
    "ProductName = $versionInfo.ProductName;",
    "FileDescription = $versionInfo.FileDescription;",
    "CompanyName = $versionInfo.CompanyName;",
    "FileVersion = $versionInfo.FileVersion",
    "} | ConvertTo-Json -Compress",
  ].join(" ");

  try {
    return JSON.parse(
      execFileSync(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-Command", powershellCommand],
        { encoding: "utf8" }
      ).trim()
    );
  } catch (error) {
    fail(`Unable to inspect Windows version info for ${path.basename(filePath)}: ${error.message}`);
  }
}

function verifyWindowsVersionInfo(filePath) {
  const versionInfo = readWindowsVersionInfo(filePath);
  if (!versionInfo) {
    process.stdout.write(
      "[verify-desktop-release] WARN: skipping Windows version info check outside Windows.\n"
    );
    return;
  }

  const expected = "Bauplan Buddy";
  for (const field of ["ProductName", "CompanyName"]) {
    if (versionInfo[field] !== expected) {
      fail(
        `Expected ${field}="${expected}" for ${path.basename(filePath)}, got "${versionInfo[field] || ""}".`
      );
    }
  }
  if (
    typeof versionInfo.FileDescription !== "string" ||
    !versionInfo.FileDescription.includes(expected)
  ) {
    fail(
      `Expected FileDescription to mention "${expected}" for ${path.basename(filePath)}, got "${versionInfo.FileDescription || ""}".`
    );
  }

  process.stdout.write(
    `[verify-desktop-release] VersionInfo OK: ${path.basename(filePath)} ${versionInfo.FileVersion || ""}\n`
  );
}

function verifyPackagedDesktopSyntax(appAsarPath) {
  const files = asar.listPackage(appAsarPath).map(file => file.replace(/\\/g, "/").replace(/^\//, ""));
  for (const required of ["electron/main.cjs", "electron/preload.cjs", "electron/security.cjs", "electron/api-proxy.cjs"]) {
    if (!files.includes(required)) fail(`Missing packaged desktop module: ${required}`);
  }
  const modules = files.filter(file => /^electron\/[^/]+\.cjs$/.test(file));
  for (const file of modules) {
    try {
      new vm.Script(asar.extractFile(appAsarPath, path.join(...file.split("/"))).toString("utf8"), { filename: file });
    } catch (error) { fail(`Invalid packaged desktop module ${file}: ${error.message}`); }
  }
  process.stdout.write(`[verify-desktop-release] Desktop module syntax OK: ${modules.length} files\n`);
}

function verifyPackagedOcrAssets(appAsarPath) {
  if (!fs.existsSync(appAsarPath)) {
    fail(`Packaged app archive not found: ${appAsarPath}`);
  }
  const packagedFiles = new Set(
    asar
      .listPackage(appAsarPath)
      .map((file) => file.replace(/^[/\\]+/, "").replace(/\\/g, "/")),
  );
  const missing = requiredOcrAssets.filter((file) => !packagedFiles.has(file));
  if (missing.length > 0) {
    fail(`Missing packaged local OCR assets: ${missing.join(", ")}`);
  }
  process.stdout.write(
    `[verify-desktop-release] Local OCR assets OK: ${requiredOcrAssets.length} files\n`,
  );

  const missingEInvoiceAssets = requiredEInvoiceAssets.filter(
    (file) => !packagedFiles.has(file),
  );
  if (missingEInvoiceAssets.length > 0) {
    fail(
      `Missing packaged E-invoice validation assets: ${missingEInvoiceAssets.join(", ")}`,
    );
  }
  process.stdout.write(
    `[verify-desktop-release] E-invoice validation manifest OK: ${requiredEInvoiceAssets.length} file\n`,
  );
}

function verifyPackagedEInvoiceRuntime(resourcesDir, appAsarPath) {
  const runtimeDir = path.join(resourcesDir, "einvoice-validator");
  const statePath = path.join(runtimeDir, "runtime-state.json");
  const scenarioPath = path.join(runtimeDir, "configuration", "scenarios.xml");
  const javaPath = path.join(runtimeDir, "java", "bin", "java.exe");
  for (const [label, filePath] of [
    ["runtime state", statePath],
    ["XRechnung scenarios", scenarioPath],
    ["Temurin Java", javaPath],
  ]) {
    if (!fs.statSync(filePath, { throwIfNoEntry: false })?.isFile()) {
      fail(`Missing packaged E-invoice ${label}: ${filePath}`);
    }
  }

  let manifest;
  try {
    manifest = JSON.parse(
      asar
        .extractFile(
          appAsarPath,
          path.join("electron", "resources", "einvoice-validator", "manifest.json"),
        )
        .toString("utf8"),
    );
  } catch (error) {
    fail(`Cannot read packaged E-invoice manifest: ${error.message}`);
  }
  const state = JSON.parse(fs.readFileSync(statePath, "utf8"));
  if (JSON.stringify(state.policy) !== JSON.stringify(manifest.policy)) {
    fail("Packaged E-invoice runtime policy differs from app manifest.");
  }

  const validatorJarPath = path.join(
    runtimeDir,
    "validator",
    `validator-${manifest.policy.validatorEngineVersion}-standalone.jar`,
  );
  if (!fs.statSync(validatorJarPath, { throwIfNoEntry: false })?.isFile()) {
    fail(`Missing packaged KoSIT validator: ${validatorJarPath}`);
  }
  const mustangJarPath = path.join(
    runtimeDir,
    "zugferd",
    `Mustang-CLI-${manifest.hybridInvoicePolicy?.validatorEngineVersion}.jar`,
  );
  if (!fs.statSync(mustangJarPath, { throwIfNoEntry: false })?.isFile()) {
    fail(`Missing packaged Mustang validator: ${mustangJarPath}`);
  }

  if (process.platform === "win32") {
    try {
      execFileSync(javaPath, ["-version"], {
        cwd: runtimeDir,
        encoding: "utf8",
        stdio: "pipe",
        timeout: 30_000,
        windowsHide: true,
      });
      execFileSync(javaPath, ["-jar", validatorJarPath, "--help"], {
        cwd: runtimeDir,
        encoding: "utf8",
        stdio: "pipe",
        timeout: 30_000,
        windowsHide: true,
      });
      const mustangHelp = execFileSync(javaPath, ["-jar", mustangJarPath, "--help"], {
        cwd: runtimeDir,
        encoding: "utf8",
        stdio: "pipe",
        timeout: 30_000,
        windowsHide: true,
      });
      if (!mustangHelp.includes("Mustangproject")) {
        fail("Packaged Mustang validator returned an unexpected help response.");
      }
    } catch (error) {
      fail(`Packaged E-invoice runtime cannot start: ${error.message}`);
    }
  }

  process.stdout.write(
    `[verify-desktop-release] E-invoice runtime OK: Java ${manifest.policy.javaRuntimeVersion}, KoSIT ${manifest.policy.validatorEngineVersion}, Mustang ${manifest.hybridInvoicePolicy.validatorEngineVersion}\n`,
  );
}

function sha256File(filePath) {
  return crypto
    .createHash("sha256")
    .update(fs.readFileSync(filePath))
    .digest("hex")
    .toUpperCase();
}

function verifyWindowsUpdateMetadata(releaseDir, installerName, installerSize) {
  const metadataName = fs.existsSync(path.join(releaseDir, "beta.yml"))
    ? "beta.yml"
    : "latest.yml";
  const metadataPath = path.join(releaseDir, metadataName);
  const metadata = fs.readFileSync(metadataPath, "utf8");

  if (!metadata.includes(`path: ${installerName}`) && !metadata.includes(`url: ${installerName}`)) {
    fail(`${metadataName} does not reference installer ${installerName}`);
  }

  if (!metadata.includes(`size: ${installerSize}`)) {
    fail(`${metadataName} does not contain installer size ${installerSize}`);
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const platform = (args.platform || "").toLowerCase();
  const releaseDir = path.resolve(process.cwd(), args.dir || "release");
  const allowUnpacked = String(args.allowUnpacked || "false").toLowerCase() === "true";
  const expectUnsigned = String(args.expectUnsigned || "false").toLowerCase() === "true";
  const expectSigned = String(args.expectSigned || "false").toLowerCase() === "true";

  if (!platform || !["win", "mac"].includes(platform)) {
    fail('Provide --platform=win or --platform=mac');
  }
  if (expectSigned && expectUnsigned) {
    fail("--expectSigned and --expectUnsigned cannot be used together.");
  }

  if (!fs.existsSync(releaseDir)) {
    fail(`Release directory not found: ${releaseDir}`);
  }

  const files = fs.readdirSync(releaseDir);
  if (files.length === 0) {
    fail(`Release directory is empty: ${releaseDir}`);
  }

  if (platform === "win") {
    const unpackedExePath = path.join(releaseDir, "win-unpacked", "Bauplan Buddy.exe");
    if (allowUnpacked && fs.existsSync(unpackedExePath)) {
      verifyWindowsVersionInfo(unpackedExePath);
      const resourcesDir = path.join(releaseDir, "win-unpacked", "resources");
      const appAsarPath = path.join(resourcesDir, "app.asar");
      verifyPackagedDesktopSyntax(appAsarPath);
      verifyPackagedOcrAssets(appAsarPath);
      verifyPackagedEInvoiceRuntime(resourcesDir, appAsarPath);
      process.stdout.write(
        `[verify-desktop-release] OK (${platform}, unpacked) in ${releaseDir}\nFiles: ${files.length}\n`
      );
      return;
    }

    const installers = ensureAnyMatch(files, [/\.exe$/i], "Windows installer (.exe)");
    const installerPath = path.join(releaseDir, installers[0]);
    const installerSize = fs.statSync(installerPath).size;
    ensureAnyMatch(
      files,
      [/latest\.yml$/i, /beta\.yml$/i],
      "Windows update metadata (latest.yml or beta.yml)"
    );
    ensureAnyMatch(files, [/\.blockmap$/i], "Windows blockmap");
    verifyWindowsUpdateMetadata(releaseDir, installers[0], installerSize);

    if (expectUnsigned) {
      verifyUnsignedWindowsInstaller(releaseDir, installers[0]);
    }
    if (expectSigned) {
      const expectedCertificateSha256 = String(
        process.env.WINDOWS_SIGNING_CERT_SHA256 || "",
      )
        .replace(/\s+/g, "")
        .toUpperCase();
      if (!/^[A-F0-9]{64}$/.test(expectedCertificateSha256)) {
        fail(
          "WINDOWS_SIGNING_CERT_SHA256 must contain the expected 64-character certificate fingerprint.",
        );
      }
      verifySignedWindowsArtifact(installerPath, expectedCertificateSha256);
      if (fs.existsSync(unpackedExePath)) {
        verifySignedWindowsArtifact(unpackedExePath, expectedCertificateSha256);
      }
    }
    verifyWindowsVersionInfo(installerPath);

    process.stdout.write(
      `[verify-desktop-release] SHA256 ${installers[0]} ${sha256File(installerPath)}\n`
    );
  }

  if (platform === "mac") {
    const dmgFiles = ensureAnyMatch(files, [/\.dmg$/i], "macOS installer (.dmg)");
    ensureAnyMatch(files, [/-mac\.yml$/i, /latest-mac\.yml$/i], "macOS update metadata");
    ensureAnyMatch(files, [/\.zip$/i], "macOS zip artifact");
    if (expectSigned) {
      verifySignedAndNotarizedMacArtifact(
        path.join(releaseDir, dmgFiles[0]),
        String(process.env.APPLE_TEAM_ID || "").trim(),
      );
    }
  }

  process.stdout.write(
    `[verify-desktop-release] OK (${platform}) in ${releaseDir}\nFiles: ${files.length}\n`
  );
}

main();
