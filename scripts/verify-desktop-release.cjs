#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");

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
    status = execFileSync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", powershellCommand],
      { encoding: "utf8" }
    ).trim();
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

  if (!platform || !["win", "mac"].includes(platform)) {
    fail('Provide --platform=win or --platform=mac');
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
    verifyWindowsVersionInfo(installerPath);

    process.stdout.write(
      `[verify-desktop-release] SHA256 ${installers[0]} ${sha256File(installerPath)}\n`
    );
  }

  if (platform === "mac") {
    ensureAnyMatch(files, [/\.dmg$/i], "macOS installer (.dmg)");
    ensureAnyMatch(files, [/-mac\.yml$/i, /latest-mac\.yml$/i], "macOS update metadata");
    ensureAnyMatch(files, [/\.zip$/i], "macOS zip artifact");
  }

  process.stdout.write(
    `[verify-desktop-release] OK (${platform}) in ${releaseDir}\nFiles: ${files.length}\n`
  );
}

main();
