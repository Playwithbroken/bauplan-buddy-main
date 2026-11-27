// Only the explicitly built local-lab installer and a newly owned temp directory.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { access, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir, homedir } from 'node:os';
import { resolve, dirname, sep } from 'node:path';

const exists = async (path: string) => {
  try { await access(path); return true; } catch (error: any) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
};
const pause = (ms: number) => new Promise(done => setTimeout(done, ms));
const run = (exe: string, args: string[]) => new Promise<void>((done, reject) => {
  const child = spawn(exe, args, { windowsHide: true, stdio: 'ignore' });
  const timer = setTimeout(() => { child.kill(); reject(new Error('local_installer_timeout')); }, 120000);
  child.once('error', error => { clearTimeout(timer); reject(error); });
  child.once('exit', code => { clearTimeout(timer); code === 0 ? done() : reject(new Error('local_installer_failed')); });
});

export async function createLocalDesktopInstallation(root: string) {
  assert.equal(process.platform, 'win32');
  const defaultDir = resolve(process.env.LOCALAPPDATA || resolve(homedir(), 'AppData/Local'), 'Programs/bauplan-buddy');
  assert(!(await exists(defaultDir)), 'Existing installation requires a clean Windows user or VM');
  const installer = resolve(root, 'release/local-auth-installer/Local-Auth-Test-Setup.exe');
  assert(await exists(installer), 'Build the explicit local-lab installer first');
  const runRoot = await mkdtemp(resolve(tmpdir(), 'bauplan-central-installer-'));
  const installDir = resolve(runRoot, 'install');
  const executable = resolve(installDir, 'Bauplan Buddy.exe');
  let attempted = false;
  let installationFinished = false;
  return {
    executable,
    runRoot,
    async install() {
      attempted = true;
      await run(installer, ['/S', `/D=${installDir}`]);
      installationFinished = true;
      for (let i = 0; i < 60 && !(await exists(executable)); i++) await pause(500);
      assert(await exists(executable), 'Local installer did not create the expected executable');
      console.log('Local-lab installer created only its temporary test installation.');
    },
    async cleanup() {
      assert(runRoot.startsWith(resolve(tmpdir()) + sep));
      assert.equal(dirname(installDir), runRoot);
      assert(!attempted || installationFinished, 'Interrupted installer: preserve the owned directory for inspection');
      const uninstaller = resolve(installDir, 'Uninstall Bauplan Buddy.exe');
      if (attempted && await exists(uninstaller)) {
        await run(uninstaller, ['/S']);
        for (let i = 0; i < 60 && await exists(executable); i++) await pause(500);
      }
      // Preserve a failed installation instead of masking failed uninstall by deleting it.
      assert(!(await exists(executable)), `Uninstall failed; preserved test installation: ${runRoot}`);
      await rm(runRoot, { recursive: true, maxRetries: 45, retryDelay: 1000 });
      console.log('PASS: local installer uninstalled; temporary installation removed.');
    },
  };
}
