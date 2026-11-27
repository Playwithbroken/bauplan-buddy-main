import { spawn, spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import process from 'node:process';

const root = resolve(import.meta.dirname, '..');

function runMigrations() {
  console.log('[test-stack] Applying Prisma database migrations...');
  const result = spawnSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy', '--schema', 'prisma/schema.prisma'], {
    cwd: root,
    env: process.env,
    stdio: 'inherit',
  });
  if (result.status !== 0) {
    console.error(`[test-stack] prisma migrate deploy failed with exit code ${result.status}`);
    process.exit(result.status ?? 1);
  }
  console.log('[test-stack] Migrations applied successfully.');
}

const gatewayPort = process.env.PORT || '4000';
const services = [
  { name: 'quote-service', dir: 'services/quote-service', entry: 'dist/services/quote-service/src/server.js', port: '4001' },
  { name: 'project-service', dir: 'services/project-service', entry: 'dist/services/project-service/src/server.js', port: '4002' },
  { name: 'procurement-service', dir: 'services/procurement-service', entry: 'dist/services/procurement-service/src/server.js', port: '4003' },
  { name: 'delivery-service', dir: 'services/delivery-service', entry: 'dist/services/delivery-service/src/server.js', port: '4004' },
  { name: 'invoice-service', dir: 'services/invoice-service', entry: 'dist/services/invoice-service/src/server.js', port: '4005' },
  { name: 'api-gateway', dir: 'services/api-gateway', entry: 'dist/services/api-gateway/src/index.js', port: gatewayPort },
];

runMigrations();

const children = [];
let shuttingDown = false;

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[test-stack] Received ${signal}, stopping ${children.length} services...`);
  for (const child of children) {
    if (!child.killed) child.kill('SIGTERM');
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

for (const svc of services) {
  const cwd = resolve(root, svc.dir);
  const env = {
    ...process.env,
    PORT: svc.port,
    QUOTE_SERVICE_URL: 'http://127.0.0.1:4001',
    PROJECT_SERVICE_URL: 'http://127.0.0.1:4002',
    PROCUREMENT_SERVICE_URL: 'http://127.0.0.1:4003',
    DELIVERY_SERVICE_URL: 'http://127.0.0.1:4004',
    INVOICE_SERVICE_URL: 'http://127.0.0.1:4005',
  };
  console.log(`[test-stack] Starting ${svc.name} on port ${svc.port}...`);
  const child = spawn(process.execPath, [svc.entry], { cwd, env, stdio: 'inherit' });
  children.push(child);
  child.on('exit', (code, signal) => {
    if (!shuttingDown) {
      console.error(`[test-stack] Service ${svc.name} exited unexpectedly (code=${code}, signal=${signal}).`);
      shutdown('CHILD_EXIT');
      process.exit(code ?? 1);
    }
  });
}
