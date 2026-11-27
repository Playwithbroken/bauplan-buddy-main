import 'dotenv/config';
import { spawn } from 'node:child_process';
import process from 'node:process';
import { pilotRuntimeEnvironment } from './pilot-runtime-environment';

const args = [
  '--parallel',
  '--stream',
  '--filter', '@bauplan/api-gateway',
  '--filter', 'quote-service',
  '--filter', 'project-service',
  '--filter', 'procurement-service',
  '--filter', 'delivery-service',
  '--filter', 'invoice-service',
  'dev',
];

const child = spawn('pnpm', args, {
  cwd: process.cwd(),
  env: pilotRuntimeEnvironment(),
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

const stop = (signal: NodeJS.Signals) => child.kill(signal);
process.once('SIGINT', () => stop('SIGINT'));
process.once('SIGTERM', () => stop('SIGTERM'));

child.once('error', (error) => {
  console.error(`[pilot-services] Could not start services: ${error.message}`);
  process.exitCode = 1;
});
child.once('exit', (code) => {
  process.exitCode = code ?? 1;
});
