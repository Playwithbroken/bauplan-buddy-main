import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { infrastructureDirectory, assertOwnedBuildPath } from './staging.mjs';
import { wranglerArguments } from './wrangler-command.mjs';

try {
  const [command, target, ...extra] = process.argv.slice(2);
  const args = wranglerArguments(command, target, extra);
  await assertOwnedBuildPath(target);
  const options = {
    cwd: infrastructureDirectory, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
    stdio: 'inherit', windowsHide: true,
  };
  const verified = spawnSync(process.execPath, [path.join(infrastructureDirectory, 'prepare.mjs'), 'check-artifact', target], options);
  if (verified.error) throw verified.error;
  if (verified.status !== 0) throw new Error('Kein unverändertes, geprüftes Buildartefakt vorhanden.');
  const child = spawnSync(process.execPath,
    [path.join(infrastructureDirectory, 'node_modules/wrangler/bin/wrangler.js'), ...args], options);
  if (child.error) throw child.error;
  process.exitCode = child.status ?? 1;
} catch (error) {
  console.error(`[cloudflare-staging] ${error.message}`);
  process.exitCode = 1;
}
