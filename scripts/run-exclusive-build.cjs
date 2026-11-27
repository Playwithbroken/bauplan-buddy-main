const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const scriptName = process.argv[2];
if (!scriptName || !/^[a-z0-9:_-]+$/i.test(scriptName)) {
  console.error("[exclusive-build] A valid internal npm script is required.");
  process.exit(2);
}

const workspace = fs.realpathSync(process.cwd());
const workspaceKey = crypto
  .createHash("sha256")
  .update(workspace.toLocaleLowerCase("en-US"))
  .digest("hex")
  .slice(0, 16);
const lockPath = path.join(
  os.tmpdir(),
  `bauplan-buddy-build-${workspaceKey}.lock`,
);
const waitStartedAt = Date.now();
const maximumWaitMs = 15 * 60 * 1000;
const staleLockMs = 30 * 60 * 1000;
let ownsLock = false;

function processIsRunning(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function removeStaleLock() {
  try {
    const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
    const age = Date.now() - Number(lock.createdAt);
    if (lock.workspace !== workspace) return false;
    if (processIsRunning(Number(lock.pid)) && age < staleLockMs) return false;
    fs.unlinkSync(lockPath);
    console.warn(
      `[exclusive-build] Removed stale build lock from PID ${lock.pid}.`,
    );
    return true;
  } catch (error) {
    if (error?.code === "ENOENT") return true;
    try {
      const age = Date.now() - fs.statSync(lockPath).mtimeMs;
      if (age >= 10_000) {
        fs.unlinkSync(lockPath);
        console.warn("[exclusive-build] Removed malformed stale build lock.");
        return true;
      }
    } catch (cleanupError) {
      if (cleanupError?.code === "ENOENT") return true;
    }
    return false;
  }
}

function acquireLock() {
  let announcedWait = false;
  while (Date.now() - waitStartedAt < maximumWaitMs) {
    try {
      const handle = fs.openSync(lockPath, "wx");
      fs.writeFileSync(
        handle,
        JSON.stringify({
          pid: process.pid,
          createdAt: Date.now(),
          workspace,
          scriptName,
        }),
      );
      fs.closeSync(handle);
      ownsLock = true;
      return;
    } catch (error) {
      if (error?.code !== "EEXIST") throw error;
      if (removeStaleLock()) continue;
      if (!announcedWait) {
        console.log(
          "[exclusive-build] Another build is active; waiting for its lock.",
        );
        announcedWait = true;
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
    }
  }
  throw new Error("Timed out waiting for the workspace build lock.");
}

function releaseLock() {
  if (!ownsLock) return;
  try {
    const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
    if (Number(lock.pid) === process.pid && lock.workspace === workspace) {
      fs.unlinkSync(lockPath);
    }
  } catch (error) {
    if (error?.code !== "ENOENT") {
      console.error(`[exclusive-build] Could not release lock: ${error}`);
    }
  } finally {
    ownsLock = false;
  }
}

try {
  acquireLock();
  console.log(`[exclusive-build] Lock acquired for ${scriptName}.`);
  const npmCli = process.env.npm_execpath;
  if (!npmCli || !fs.existsSync(npmCli)) {
    throw new Error("npm CLI path is unavailable.");
  }
  const child = spawnSync(
    process.execPath,
    [npmCli, "run", scriptName],
    {
      cwd: workspace,
      env: {
        ...process.env,
        BAUPLAN_BUILD_LOCK_HELD: "1",
      },
      stdio: "inherit",
    },
  );
  if (child.error) throw child.error;
  process.exitCode =
    typeof child.status === "number" ? child.status : child.signal ? 1 : 0;
} catch (error) {
  console.error(`[exclusive-build] ${error.message}`);
  process.exitCode = 1;
} finally {
  releaseLock();
}
