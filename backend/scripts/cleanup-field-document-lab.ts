// Recovery only for a terminated manual field-document lab, never a company DB.
// Requires its exact synthetic manager email and verifies fixture provenance.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { Client } from 'pg';
let stage = 'local-status';

async function main() {
  const email = process.argv[2];
  const supplierOrderMode = process.argv.includes('--supplier-orders');
  const calculationMode = process.argv.includes('--calculation');
  assert(!(supplierOrderMode && calculationMode), 'Choose exactly one fixture type');
  assert(/^gateway-[a-f0-9-]{36}@example\.test$/.test(email ?? ''), 'Exact disposable lab email required');
  const raw = execFileSync('cmd.exe', ['/d', '/s', '/c', 'npx --yes supabase@2.117.0 status --workdir local-auth -o json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const config = JSON.parse(raw);
  const databaseUrl = new URL(config.DB_URL);
  assert.equal(databaseUrl.hostname, '127.0.0.1'); assert.equal(databaseUrl.port, '46322');
  assert.equal(new URL(config.API_URL).origin, 'http://127.0.0.1:46321');
  const gatewayRequire = createRequire(resolve('services/api-gateway/package.json'));
  const { createClient } = gatewayRequire('@supabase/supabase-js');
  const provider = createClient(config.API_URL, config.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const admin = new Client({ connectionString: databaseUrl.toString(), connectionTimeoutMillis: 10000 });
  await admin.connect();
  try {
    const names = await admin.query("SELECT datname FROM pg_database WHERE datname LIKE 'auth_gateway_test_%'");
    stage = 'probe-candidate-databases';
    const matches: Array<{ name: string; users: Array<{ supabaseId: string; email: string; role: string; organizationId: string }> }> = [];
    for (const row of names.rows) {
      if (!/^auth_gateway_test_[a-f0-9]{32}$/.test(row.datname)) continue;
      const target = new URL(databaseUrl); target.pathname = '/' + row.datname;
      const probe = new Client({ connectionString: target.toString(), connectionTimeoutMillis: 10000 });
      try {
        await probe.connect();
        const owner = await probe.query('SELECT id FROM "User" WHERE email=$1 AND role=\'MANAGER\' AND "organizationId"=\'company-a\'', [email]);
        if (owner.rowCount !== 1) continue;
        stage = 'verify-field-fixture';
        const marker = calculationMode
          ? await probe.query('SELECT id FROM "Quote" WHERE id=\'calc-approved-a\' AND number=\'ANG-CALC-A\' AND "organizationId"=\'company-a\'')
          : supplierOrderMode
          ? await probe.query('SELECT id FROM "Project" WHERE id=\'supplier-doc-project\' AND number=\'P-DOC\' AND "organizationId"=\'company-a\'')
          : await probe.query('SELECT id FROM "Quote" WHERE id=\'field-lab-quote\' AND number=\'ANG-LAB\' AND "organizationId"=\'company-a\'');
        assert.equal(marker.rowCount, 1, 'Not a field-document fixture');
        const tenants = await probe.query('SELECT id, name FROM "Organization" ORDER BY id');
        assert.deepEqual(tenants.rows, [{ id: 'company-a', name: 'Synthetic company-a' }, { id: 'company-b', name: 'Synthetic company-b' }]);
        const members = await probe.query('SELECT "supabaseId", email, role, "organizationId" FROM "User"');
        assert.equal(members.rowCount, calculationMode ? 4 : 3);
        const actorPattern = calculationMode ? /^calculation-[a-f0-9-]{36}@example\.test$/ : supplierOrderMode ? /^supplier-document-[a-f0-9-]{36}@example\.test$/ : /^field-[a-f0-9-]{36}@example\.test$/;
        assert(members.rows.every(member => member.email === email || actorPattern.test(member.email)));
        matches.push({ name: row.datname, users: members.rows });
      } finally { await probe.end(); }
    }
    console.log('Matching owned field-document databases: ' + matches.length);
    stage = 'verify-exact-match';
    if (matches.length === 0) {
      const accounts = await provider.auth.admin.listUsers({ page: 1, perPage: 1000 });
      assert(!accounts.error && accounts.data.users.length < 1000);
      assert(!accounts.data.users.some((user: any) => user.email === email), 'Orphaned manager account needs inspection');
      console.log('Owned lab database and manager account already removed; no recovery deletion performed.');
      return;
    }
    assert.equal(matches.length, 1, 'Expected exactly one owned lab; nothing removed');
    const owned = matches[0];
    const remainingIds: string[] = [];
    // Validate every account before deleting any of them.
    for (const member of owned.users) {
      stage = 'verify-owned-provider-accounts';
      const result = await provider.auth.admin.getUserById(member.supabaseId);
      if (result.error?.status === 404) continue; // A prior interrupted cleanup may have removed it.
      assert(!result.error && result.data.user?.email === member.email);
      assert.equal(result.data.user.app_metadata.organization_id, member.organizationId);
      assert.equal(result.data.user.app_metadata.role, member.role);
      remainingIds.push(member.supabaseId);
    }
    for (const id of remainingIds) {
      const removed = await provider.auth.admin.deleteUser(id);
      assert(!removed.error);
    }
    assert(/^auth_gateway_test_[a-f0-9]{32}$/.test(owned.name));
    await admin.query(`DROP DATABASE "${owned.name}" WITH (FORCE)`);
    console.log(`Removed the exactly verified field-document lab database and ${remainingIds.length} remaining disposable local auth accounts; existing company data untouched.`);
  } finally { await admin.end(); }
}
main().catch(error => { const code = typeof error.code === 'string' && /^[A-Z0-9_]{3,40}$/.test(error.code) ? ` (${error.code})` : ''; console.error(`Field-lab recovery failed at ${stage}${code}; credentials suppressed. Inspect before retrying.`); process.exitCode = 1; });
