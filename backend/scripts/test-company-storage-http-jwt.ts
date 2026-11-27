// Isolated HTTP + real local Supabase JWT + real PostgreSQL verification
// for central company storage confirmation, pre-confirmation API blocking,
// multi-account/second-workstation visibility, tenant isolation, and migration lock.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { resolve } from 'node:path';
import express from 'express';
import { Client } from 'pg';

const repoRoot = resolve(__dirname, '../..');
const backendRoot = resolve(__dirname, '..');

function getLocalAuthConfig() {
  const command = 'npx --yes supabase@2.117.0 status --workdir backend/local-auth -o json';
  const output = process.platform === 'win32'
    ? execFileSync('cmd.exe', ['/d', '/s', '/c', command], { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    : execFileSync('npx', ['--yes', 'supabase@2.117.0', 'status', '--workdir', 'backend/local-auth', '-o', 'json'], { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const config = JSON.parse(output) as {
    DB_URL: string;
    API_URL: string;
    ANON_KEY: string;
    SERVICE_ROLE_KEY: string;
  };
  const apiUrl = new URL(config.API_URL);
  const dbUrl = new URL(config.DB_URL);
  assert.equal(apiUrl.hostname, '127.0.0.1', 'Only isolated loopback auth is allowed');
  assert.equal(apiUrl.port, '46321', 'Unexpected local auth port');
  assert.equal(dbUrl.hostname, '127.0.0.1', 'Only isolated loopback DB is allowed');
  assert(config.ANON_KEY && config.SERVICE_ROLE_KEY, 'Local Supabase keys missing');
  return config;
}

async function authRequest(baseUrl: string, route: string, key: string, token: string, body?: unknown, method = 'POST') {
  const response = await fetch(new URL(`/auth/v1${route}`, baseUrl), {
    method,
    headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data };
}

async function main() {
  assert.equal(process.argv.length, 2, 'No database arguments accepted.');
  const config = getLocalAuthConfig();
  const dbName = `company_storage_jwt_${randomUUID().replace(/-/g, '')}`;
  const adminDbUrl = new URL(config.DB_URL);
  const testDbUrl = new URL(config.DB_URL);
  testDbUrl.pathname = `/${dbName}`;

  const adminClient = new Client({ connectionString: adminDbUrl.toString() });
  const createdAuthUsers: string[] = [];
  let server: Server | null = null;
  let prismaDisconnect: (() => Promise<void>) | null = null;

  try {
    await adminClient.connect();
    await adminClient.query(`CREATE DATABASE "${dbName}"`);

    const envForMigrate = { ...process.env, DATABASE_URL: testDbUrl.toString() };
    const migrateCmd = 'pnpm exec prisma migrate deploy --schema prisma/schema.prisma';
    if (process.platform === 'win32') {
      execFileSync('cmd.exe', ['/d', '/s', '/c', migrateCmd], { cwd: backendRoot, env: envForMigrate, stdio: ['ignore', 'pipe', 'pipe'] });
    } else {
      execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy', '--schema', 'prisma/schema.prisma'], { cwd: backendRoot, env: envForMigrate, stdio: ['ignore', 'pipe', 'pipe'] });
    }

    process.env.DATABASE_URL = testDbUrl.toString();
    process.env.SUPABASE_URL = config.API_URL;
    process.env.SUPABASE_ANON_KEY = config.ANON_KEY;
    process.env.SUPABASE_SERVICE_ROLE_KEY = config.SERVICE_ROLE_KEY;
    process.env.DATA_STORAGE_INSTALLATION_ID = 'local-jwt-pilot-a';
    process.env.DATA_STORAGE_MODE = 'self-hosted';
    process.env.DATA_STORAGE_OPERATOR = 'Synthetic Pilot Operator';
    process.env.DATA_STORAGE_REGION = 'DE-Local-Test';
    process.env.DATA_STORAGE_DOCUMENTS = 'Private Company Storage';
    process.env.DATA_STORAGE_AUTHENTICATION = 'Central Supabase Auth';

    const { getPrismaClient } = await import('../libs/database/dist/index.js');
    const { default: authRoutes } = await import('../services/api-gateway/src/routes/auth');
    const { authMiddleware } = await import('../services/api-gateway/src/middleware/auth');

    const db = getPrismaClient();
    prismaDisconnect = () => db.$disconnect();

    const app = express();
    app.use(express.json({ limit: '1mb' }));
    app.use('/api/auth', authRoutes);
    app.use('/api', authMiddleware);
    app.get('/api/projects', (req, res) => {
      res.json({ data: { tenantId: req.user?.tenantId, role: req.user?.role, projects: [] } });
    });

    server = await new Promise<Server>((resolveServer, rejectServer) => {
      const s = app.listen(0, '127.0.0.1', () => resolveServer(s));
      s.once('error', rejectServer);
    });
    const port = (server.address() as { port: number }).port;
    const gatewayBase = `http://127.0.0.1:${port}`;

    const api = async (method: string, path: string, token: string, body?: unknown) => {
      const response = await fetch(`${gatewayBase}${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
      const data = await response.json().catch(() => ({}));
      return { status: response.status, data };
    };

    const createAccount = async (organizationId: string, role: 'ADMIN' | 'MANAGER' | 'USER', label: string) => {
      const suffix = randomUUID();
      const email = `storage-${label}-${suffix}@example.test`;
      const password = `Storage-Test-${randomUUID()}!`;
      const created = await authRequest(config.API_URL, '/admin/users', config.SERVICE_ROLE_KEY, config.SERVICE_ROLE_KEY, {
        email,
        password,
        email_confirm: true,
        app_metadata: { organization_id: organizationId, role },
      });
      assert.equal(created.status, 200, `Failed to create auth user ${label}`);
      const supabaseId = created.data.id as string;
      createdAuthUsers.push(supabaseId);

      await db.user.create({
        data: {
          email,
          passwordHash: null,
          authProvider: 'supabase',
          firstName: label,
          lastName: 'Tester',
          role,
          status: 'ACTIVE',
          emailVerified: true,
          organizationId,
          supabaseId,
        },
      });

      const login = await authRequest(config.API_URL, '/token?grant_type=password', config.ANON_KEY, config.ANON_KEY, { email, password });
      assert.equal(login.status, 200, `Failed to sign in ${label}`);
      return { token: login.data.access_token as string, email, supabaseId };
    };

    const firmA = `org-a-${randomUUID()}`;
    const firmB = `org-b-${randomUUID()}`;
    await db.organization.createMany({
      data: [
        { id: firmA, name: 'Firma A GmbH', legalName: 'Firma A GmbH', slug: `firma-a-${randomUUID().slice(0, 8)}`, email: 'a@example.test', storageSelectionRequired: true },
        { id: firmB, name: 'Firma B GmbH', legalName: 'Firma B GmbH', slug: `firma-b-${randomUUID().slice(0, 8)}`, email: 'b@example.test', storageSelectionRequired: false },
      ],
    });

    const firmAAdmin = await createAccount(firmA, 'ADMIN', 'firmA-admin');
    const firmAManager = await createAccount(firmA, 'MANAGER', 'firmA-manager');
    const firmAUser = await createAccount(firmA, 'USER', 'firmA-user');
    const firmBAdmin = await createAccount(firmB, 'ADMIN', 'firmB-admin');

    // 1. Pre-confirmation gate blocks business APIs with 409, while setup routes succeed.
    const blockedProjects = await api('GET', '/api/projects', firmAAdmin.token);
    assert.equal(blockedProjects.status, 409);
    assert.equal(blockedProjects.data?.error?.code, 'storage_selection_required');

    const blockedTeam = await api('GET', '/api/auth/team', firmAAdmin.token);
    assert.equal(blockedTeam.status, 409);
    assert.equal(blockedTeam.data?.error?.code, 'storage_selection_required');

    const sessionRes = await api('POST', '/api/auth/session', firmAAdmin.token);
    assert.equal(sessionRes.status, 200);
    assert.equal(sessionRes.data?.data?.organizationId, firmA);

    const statusBefore = await api('GET', '/api/auth/storage', firmAAdmin.token);
    assert.equal(statusBefore.status, 200);
    assert.equal(statusBefore.data?.data?.configured, true);
    assert.equal(statusBefore.data?.data?.confirmation, null);
    assert.equal(statusBefore.data?.data?.migrationRequired, false);
    const installation = statusBefore.data.data.installation;
    assert.equal(installation.id, 'local-jwt-pilot-a');

    // 2. Non-admin (MANAGER & USER) can read storage status, but cannot confirm (403).
    const managerRead = await api('GET', '/api/auth/storage', firmAManager.token);
    assert.equal(managerRead.status, 200);
    const managerConfirm = await api('POST', '/api/auth/storage/confirm', firmAManager.token, {
      mode: installation.mode,
      installationId: installation.id,
      expectedInstallation: installation,
      confirmation: 'CONFIRM_COMPANY_STORAGE',
    });
    assert.equal(managerConfirm.status, 403);

    const userConfirm = await api('POST', '/api/auth/storage/confirm', firmAUser.token, {
      mode: installation.mode,
      installationId: installation.id,
      expectedInstallation: installation,
      confirmation: 'CONFIRM_COMPANY_STORAGE',
    });
    assert.equal(userConfirm.status, 403);

    // 3. Mismatched confirmation payload is rejected with 409.
    const mismatchConfirm = await api('POST', '/api/auth/storage/confirm', firmAAdmin.token, {
      mode: installation.mode,
      installationId: installation.id,
      expectedInstallation: { ...installation, region: 'Tampered-Region' },
      confirmation: 'CONFIRM_COMPANY_STORAGE',
    });
    assert.equal(mismatchConfirm.status, 409);
    assert.equal(mismatchConfirm.data?.error?.code, 'storage_installation_mismatch');

    // 4. Admin confirms storage -> 200, persists binding + 1 audit entry.
    const confirmed = await api('POST', '/api/auth/storage/confirm', firmAAdmin.token, {
      mode: installation.mode,
      installationId: installation.id,
      expectedInstallation: installation,
      confirmation: 'CONFIRM_COMPANY_STORAGE',
    });
    assert.equal(confirmed.status, 200);
    const firstConfirmedAt = confirmed.data?.data?.confirmation?.confirmedAt;
    assert(typeof firstConfirmedAt === 'string' && firstConfirmedAt.length > 0);

    // 5. Idempotent retry preserves confirmedAt and does not duplicate AuditLog.
    const retried = await api('POST', '/api/auth/storage/confirm', firmAAdmin.token, {
      mode: installation.mode,
      installationId: installation.id,
      expectedInstallation: installation,
      confirmation: 'CONFIRM_COMPANY_STORAGE',
    });
    assert.equal(retried.status, 200);
    assert.equal(retried.data?.data?.confirmation?.confirmedAt, firstConfirmedAt);
    const auditCount = await db.auditLog.count({ where: { organizationId: firmA, action: 'organization.storage.confirm' } });
    assert.equal(auditCount, 1);

    // 6. After confirmation, Admin and second logged-in account (Manager) access business APIs & see binding.
    const adminProjects = await api('GET', '/api/projects', firmAAdmin.token);
    assert.equal(adminProjects.status, 200);
    assert.equal(adminProjects.data?.data?.tenantId, firmA);

    const managerStorageAfter = await api('GET', '/api/auth/storage', firmAManager.token);
    assert.equal(managerStorageAfter.status, 200);
    assert.equal(managerStorageAfter.data?.data?.confirmation?.installation?.id, 'local-jwt-pilot-a');
    assert.equal(managerStorageAfter.data?.data?.confirmation?.confirmedAt, firstConfirmedAt);

    const managerProjects = await api('GET', '/api/projects', firmAManager.token);
    assert.equal(managerProjects.status, 200);

    // 7. Tenant isolation: Firm B remains unbound and unaffected.
    const firmBStorage = await api('GET', '/api/auth/storage', firmBAdmin.token);
    assert.equal(firmBStorage.status, 200);
    assert.equal(firmBStorage.data?.data?.confirmation, null);
    const firmBProjects = await api('GET', '/api/projects', firmBAdmin.token);
    assert.equal(firmBProjects.status, 200);

    // 8. Installation drift without migration locks Firm A with 409 storage_migration_required.
    process.env.DATA_STORAGE_INSTALLATION_ID = 'different-installation-b';
    const driftedProjects = await api('GET', '/api/projects', firmAManager.token);
    assert.equal(driftedProjects.status, 409);
    assert.equal(driftedProjects.data?.error?.code, 'storage_migration_required');

    const driftedStorage = await api('GET', '/api/auth/storage', firmAAdmin.token);
    assert.equal(driftedStorage.status, 409);
    assert.equal(driftedStorage.data?.error?.code, 'storage_migration_required');

    // Firm B (legacy unbound company) is NOT falsely locked by Firm A's binding.
    const firmBStillOk = await api('GET', '/api/projects', firmBAdmin.token);
    assert.equal(firmBStillOk.status, 200);

    console.log('[company-storage-http-jwt] PASS: pre-confirmation 409 block, setup route allowlist, role boundaries (ADMIN vs MANAGER/USER), idempotent confirmation + single audit entry, second-account reload, tenant isolation, and installation-drift migration lock verified with real local Supabase JWTs over HTTP.');
  } finally {
    if (server) {
      await new Promise<void>(done => server!.close(() => done()));
    }
    if (prismaDisconnect) {
      await prismaDisconnect().catch(() => undefined);
    }
    for (const id of createdAuthUsers) {
      await authRequest(config.API_URL, `/admin/users/${encodeURIComponent(id)}`, config.SERVICE_ROLE_KEY, config.SERVICE_ROLE_KEY, undefined, 'DELETE').catch(() => undefined);
    }
    await adminClient.query(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`, [dbName]).catch(() => undefined);
    await adminClient.query(`DROP DATABASE IF EXISTS "${dbName}"`).catch(() => undefined);
    await adminClient.end().catch(() => undefined);
    console.log(`[company-storage-http-jwt] Cleaned up ${createdAuthUsers.length} synthetic auth users and dropped temporary database ${dbName}.`);
  }
}

main().catch(error => {
  console.error('[company-storage-http-jwt] FAILED:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
