const fs = require("node:fs");
const path = require("node:path");

const rootDir = path.resolve(__dirname, "..");
const packagePath = path.join(
  rootDir,
  "node_modules",
  "app-builder-lib",
  "package.json",
);
const targetPath = path.join(
  rootDir,
  "node_modules",
  "app-builder-lib",
  "out",
  "util",
  "electronGet.js",
);
const legacyPatchedVersion = "26.15.3";
const upstreamFixedVersions = new Set(["26.15.7"]);
const original = "        await fs.rename(tmpDir, dir);";
const patchedV1 = `        for (let renameAttempt = 0; ; renameAttempt += 1) {
            try {
                await fs.rename(tmpDir, dir);
                break;
            }
            catch (error) {
                const retryable = error != null && ["EPERM", "EBUSY", "ENOTEMPTY"].includes(error.code);
                if (!retryable || renameAttempt >= 19) {
                    throw error;
                }
                await new Promise(resolve => setTimeout(resolve, 250));
            }
        }`;
const patchedV2 = patchedV1.replace("renameAttempt >= 19", "renameAttempt >= 119");
const patched = `        for (let renameAttempt = 0; ; renameAttempt += 1) {
            try {
                await fs.rename(tmpDir, dir);
                break;
            }
            catch (error) {
                const retryable = error != null && ["EPERM", "EBUSY", "ENOTEMPTY"].includes(error.code);
                if (!retryable) {
                    throw error;
                }
                if (renameAttempt >= 3) {
                    await fs.cp(tmpDir, dir, { recursive: true, force: true, errorOnExist: false });
                    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
                    break;
                }
                await new Promise(resolve => setTimeout(resolve, 250));
            }
        }`;

if (process.platform !== "win32") {
  console.log("[electron-builder-win-patch] skipped outside Windows");
  process.exit(0);
}

if (!fs.existsSync(packagePath) || !fs.existsSync(targetPath)) {
  throw new Error(
    "electron-builder ist nicht installiert. Bitte zuerst npm install ausführen.",
  );
}

const installedVersion = JSON.parse(fs.readFileSync(packagePath, "utf8")).version;
const source = fs.readFileSync(targetPath, "utf8");

if (upstreamFixedVersions.has(installedVersion)) {
  const requiredMarkers = [
    "const TRANSIENT_RENAME_CODES",
    "async function moveDirAtomic(src, dest)",
    "await fs.cp(src, dest, { recursive: true })",
    "falling back to copy+delete",
  ];
  const missingMarkers = requiredMarkers.filter((marker) => !source.includes(marker));

  if (missingMarkers.length > 0) {
    throw new Error(
      `app-builder-lib ${installedVersion} ist als upstream repariert eingestuft, aber die erwarteten Schutzmechanismen fehlen: ${missingMarkers.join(
        ", ",
      )}`,
    );
  }

  console.log(
    `[electron-builder-win-patch] Upstream-Reparatur für app-builder-lib ${installedVersion} verifiziert; kein lokaler Patch erforderlich.`,
  );
  process.exit(0);
}

if (installedVersion !== legacyPatchedVersion) {
  throw new Error(
    `Windows-Workaround ist nur für app-builder-lib ${legacyPatchedVersion} sowie die Upstream-Versionen ${[
      ...upstreamFixedVersions,
    ].join(", ")} geprüft; installiert ist ${installedVersion}.`,
  );
}

if (source.includes(patched)) {
  console.log("[electron-builder-win-patch] already applied");
  process.exit(0);
}
if (source.includes(patchedV2) || source.includes(patchedV1)) {
  const previousPatch = source.includes(patchedV2) ? patchedV2 : patchedV1;
  fs.writeFileSync(targetPath, source.replace(previousPatch, patched), "utf8");
  console.log("[electron-builder-win-patch] upgraded Windows rename fallback");
  process.exit(0);
}
if (!source.includes(original)) {
  throw new Error(
    "Erwartete electron-builder-Stelle wurde nicht gefunden; Workaround nicht angewendet.",
  );
}

fs.writeFileSync(targetPath, source.replace(original, patched), "utf8");
console.log("[electron-builder-win-patch] applied Windows rename fallback");
