#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

function parseArgs(argv) {
  const out = {};
  for (const arg of argv) {
    if (!arg.startsWith("--")) continue;
    const [k, v] = arg.slice(2).split("=");
    out[k] = v ?? "true";
  }
  return out;
}

function fail(message) {
  process.stderr.write(`\n[desktop-release-preflight] ERROR: ${message}\n`);
  process.exit(1);
}

function warn(message) {
  process.stdout.write(`[desktop-release-preflight] WARN: ${message}\n`);
}

function info(message) {
  process.stdout.write(`[desktop-release-preflight] ${message}\n`);
}

function isSemverLike(version) {
  return /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version);
}

function requireEnv(names) {
  const missing = names.filter((name) => !process.env[name] || !String(process.env[name]).trim());
  if (missing.length > 0) {
    fail(`Missing required environment variables: ${missing.join(", ")}`);
  }
}

function runSelfTest() {
  const packageJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "package.json"), "utf8"),
  );
  const version = String(packageJson.version || "").trim();
  const sanitizedEnv = {
    ...process.env,
    GH_TOKEN: "",
    CSC_LINK: "",
    CSC_KEY_PASSWORD: "",
    WINDOWS_SIGNING_CERT_SHA256: "",
  };
  const cases = [
    {
      name: "dry run without tag",
      args: ["--platform=win", "--publish=false"],
      expectedCode: 0,
      expectedText: "Publish disabled",
    },
    {
      name: "publish without tag",
      args: ["--platform=win", "--publish=true"],
      expectedCode: 1,
      expectedText: "Publishing requires an explicit version tag",
    },
    {
      name: "publish tag without v prefix",
      args: ["--platform=win", "--publish=true", `--tag=${version}`],
      expectedCode: 1,
      expectedText: 'Publish tag must start with "v"',
    },
    {
      name: "tag and package version mismatch",
      args: ["--platform=win", "--publish=false", "--tag=v999.0.0"],
      expectedCode: 1,
      expectedText: "Tag/version mismatch",
    },
    {
      name: "publish without signing secrets",
      args: ["--platform=win", "--publish=true", `--tag=v${version}`],
      expectedCode: 1,
      expectedText: "Missing required environment variables",
    },
  ];

  for (const testCase of cases) {
    const result = spawnSync(process.execPath, [__filename, ...testCase.args], {
      cwd: process.cwd(),
      env: sanitizedEnv,
      encoding: "utf8",
      windowsHide: true,
    });
    const output = `${result.stdout || ""}${result.stderr || ""}`;
    if (
      result.status !== testCase.expectedCode ||
      !output.includes(testCase.expectedText)
    ) {
      fail(
        `Self-test failed (${testCase.name}): exit=${result.status}, output=${output.trim()}`,
      );
    }
  }

  info(`Self-test OK: ${cases.length} publish and tag boundaries.`);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const platform = (args.platform || "").toLowerCase();
  const publish = String(args.publish || "false").toLowerCase() === "true";
  const eventName = String(process.env.GITHUB_EVENT_NAME || "").toLowerCase();
  const envTag =
    process.env.GITHUB_REF_TYPE === "tag" ? process.env.GITHUB_REF_NAME || "" : "";
  const tag = String(args.tag || envTag).trim();

  if (!["win", "mac"].includes(platform)) {
    fail('Provide --platform=win or --platform=mac');
  }

  const packagePath = path.resolve(process.cwd(), "package.json");
  if (!fs.existsSync(packagePath)) {
    fail(`package.json not found at ${packagePath}`);
  }

  const pkg = JSON.parse(fs.readFileSync(packagePath, "utf8"));
  const version = String(pkg.version || "").trim();
  const isPrerelease = version.includes("-");
  if (!version) {
    fail("package.json version is empty");
  }
  if (!isSemverLike(version)) {
    fail(`package.json version is not semver-like: "${version}"`);
  }

  if (tag) {
    const normalized = tag.startsWith("v") ? tag.slice(1) : tag;
    if (normalized !== version) {
      fail(`Tag/version mismatch. tag="${tag}" package.json="${version}"`);
    }
  } else {
    warn("No tag provided (--tag=...); skipping tag/version match check.");
  }

  if (publish) {
    if (!tag) {
      fail("Publishing requires an explicit version tag matching package.json.");
    }
    if (!tag.startsWith("v")) {
      fail(`Publish tag must start with "v": "${tag}"`);
    }
    requireEnv(["GH_TOKEN"]);

    if (platform === "win") {
      requireEnv([
        "CSC_LINK",
        "CSC_KEY_PASSWORD",
        "WINDOWS_SIGNING_CERT_SHA256",
      ]);
      const certificateSha256 = String(
        process.env.WINDOWS_SIGNING_CERT_SHA256,
      )
        .replace(/\s+/g, "")
        .toUpperCase();
      if (!/^[A-F0-9]{64}$/.test(certificateSha256)) {
        fail("WINDOWS_SIGNING_CERT_SHA256 must contain exactly 64 hexadecimal characters.");
      }
    } else {
      requireEnv([
        "CSC_LINK",
        "CSC_KEY_PASSWORD",
        "APPLE_ID",
        "APPLE_APP_SPECIFIC_PASSWORD",
        "APPLE_TEAM_ID",
      ]);
    }
  } else {
    info("Publish disabled; signing/notarization secrets are optional for this run.");
  }

  info(
    `OK: platform=${platform}, publish=${publish}, prerelease=${isPrerelease}, event=${eventName || "local"}, version=${version}`,
  );
}

if (process.argv.includes("--self-test")) {
  runSelfTest();
} else {
  main();
}
