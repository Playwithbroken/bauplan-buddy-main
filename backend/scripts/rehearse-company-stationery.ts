// Synthetic HTTP/Prisma/PostgreSQL proof. Never accepts an external database URL.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import type { Server } from 'node:http';
import { Client } from 'pg';
import express from 'express';
import { defaultDocumentTemplate, documentKinds } from '../common/src/documentTemplates';

const owner = randomUUID();
const name = `bauplan-stationery-${owner}`;
const label = 'bauplan.stationery-rehearsal';
const docker = (args: string[]) => execFileSync('docker', args, { encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const require = createRequire(resolve('package.json'));
const invoiceRequire = createRequire(resolve('services/invoice-service/package.json'));
const paper = { name: 'Synthetic own sheet', dataUrl: 'data:image/png;base64,AAAA', widthMm: 210, heightMm: 297 };
let stage = 'create-owned-container';

async function main() {
  let container = ''; let server: Server | undefined; let db: any; let direct: Client | undefined;
  try {
    const password = randomUUID();
    container = docker(['run', '--detach', '--name', name, '--label', `${label}=${owner}`, '--publish', '127.0.0.1::5432', '--tmpfs', '/var/lib/postgresql/data', '--env', `POSTGRES_PASSWORD=${password}`, '--env', 'POSTGRES_DB=stationery_test', 'postgres:15-alpine']);
    assert.match(container, /^[a-f0-9]{64}$/);
    const inspect = () => JSON.parse(docker(['inspect', container]))[0];
    const owned = inspect(); assert.equal(owned.Name, `/${name}`); assert.equal(owned.Config.Labels[label], owner);
    const binding = owned.NetworkSettings.Ports['5432/tcp'];
    assert.equal(binding.length, 1); assert.equal(binding[0].HostIp, '127.0.0.1'); assert.match(binding[0].HostPort, /^\d+$/);
    const target = new URL(`postgresql://postgres:${password}@127.0.0.1:${binding[0].HostPort}/stationery_test`);
    // Set only after verifying this process's newly created, loopback-only target.
    process.env.DATABASE_URL = target.toString();
    stage = 'wait-for-owned-postgres';
    for (let attempt = 0; ; attempt++) {
      const probe = new Client({ connectionString: target.toString(), connectionTimeoutMillis: 1000 });
      try { await probe.connect(); await probe.end(); break; }
      catch { await probe.end().catch(() => {}); if (attempt >= 30) throw new Error('owned_postgres_not_ready'); await new Promise(resolveWait => setTimeout(resolveWait, 250)); }
    }
    stage = 'deploy-current-migrations';
    execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy', '--schema', 'prisma/schema.prisma'], { env: process.env, stdio: 'pipe', timeout: 120000 });
    direct = new Client({ connectionString: target.toString() }); await direct.connect();
    db = invoiceRequire('@bauplan/database').getPrismaClient();
    const { organizationContext } = await import('../services/invoice-service/src/middleware/organization');
    const { default: router } = await import('../services/invoice-service/src/routes/documentTemplates');
    const app = express(); app.use(express.json({ limit: '2mb' })); app.use('/invoices', organizationContext, router);
    server = app.listen(0, '127.0.0.1'); await new Promise<void>(resolveReady => server!.once('listening', resolveReady));
    const port = (server.address() as { port: number }).port;
    const request = async (path: string, body: unknown, org = 'synthetic-a', role = 'MANAGER') => {
      const response = await fetch(`http://127.0.0.1:${port}/invoices/document-templates/${path}`, { method: 'PUT', headers: { 'content-type': 'application/json', 'x-tenant-id': org, 'x-user-id': 'synthetic-actor', 'x-role': role }, body: JSON.stringify(body) });
      return { status: response.status, body: await response.json() as any };
    };
    const rows = () => db.documentTemplateProfile.findMany({ orderBy: { id: 'asc' } });
    const versions = async () => Object.fromEntries((await rows()).filter((row: any) => row.organizationId === 'synthetic-a' && row.profileKey === 'company').map((row: any) => [row.kind, row.version]));
    const input = async () => ({ letterhead: paper, layout: { ...defaultDocumentTemplate('quote').layout, leftMm: 20 }, expectedVersions: await versions() });
    const snapshot = async () => JSON.stringify(await rows());
    stage = 'seed-synthetic-firms';
    for (const id of ['synthetic-a', 'synthetic-b']) {
      await db.organization.create({ data: { id, name: 'Synthetic stationery firm', slug: id } });
      await db.businessPartner.create({ data: { id: `customer-${id}`, organizationId: id, number: 'C1', legalName: 'Synthetic customer', roles: ['CUSTOMER'] } });
    }
    stage = 'create-four-defaults';
    const first = { letterhead: paper, layout: defaultDocumentTemplate('quote').layout, expectedVersions: Object.fromEntries(documentKinds.map(kind => [kind, 0])) };
    assert.equal((await request('company-stationery', first)).status, 200);
    assert.deepEqual(await versions(), Object.fromEntries(documentKinds.map(kind => [kind, 1])));
    for (const organizationId of ['synthetic-a', 'synthetic-b']) for (const kind of documentKinds) {
      const template = { ...defaultDocumentTemplate(kind), beforeText: `${organizationId}/${kind}/before`, afterText: `${organizationId}/${kind}/after` };
      if (organizationId === 'synthetic-a') await db.documentTemplateProfile.updateMany({ where: { organizationId, profileKey: 'company', kind }, data: { template } });
      else await db.documentTemplateProfile.create({ data: { organizationId, profileKey: 'company', kind, template, updatedBy: 'seed' } });
      await db.documentTemplateProfile.create({ data: { organizationId, profileKey: `customer:customer-${organizationId}`, customerId: `customer-${organizationId}`, kind, template, updatedBy: 'seed' } });
    }
    const protectedRows = (await rows()).filter((row: any) => row.organizationId !== 'synthetic-a' || row.profileKey !== 'company');
    stage = 'strict-input-and-role';
    const beforeInvalid = await snapshot();
    assert.equal((await request('company-stationery', await input(), 'synthetic-a', 'USER')).status, 403);
    assert.equal((await request('company-stationery', { ...await input(), customerId: 'customer-synthetic-a' })).status, 400);
    assert.equal(await snapshot(), beforeInvalid);
    stage = 'last-kind-conflict-zero-writes';
    const stale = await input(); stale.expectedVersions.deliveryNote--;
    assert.equal((await request('company-stationery', stale)).status, 409); assert.equal(await snapshot(), beforeInvalid);
    stage = 'atomic-success-retains-text-and-other-profiles';
    assert.equal((await request('company-stationery', await input())).status, 200);
    for (const row of (await rows()).filter((row: any) => row.organizationId === 'synthetic-a' && row.profileKey === 'company')) {
      assert.equal(row.template.beforeText, `synthetic-a/${row.kind}/before`); assert.equal(row.template.afterText, `synthetic-a/${row.kind}/after`); assert.deepEqual(row.template.letterhead, paper); assert.equal(row.template.layout.leftMm, 20);
    }
    assert.deepEqual((await rows()).filter((row: any) => row.organizationId !== 'synthetic-a' || row.profileKey !== 'company'), protectedRows);
    stage = 'third-write-real-postgres-rollback';
    await direct.query(`CREATE FUNCTION stationery_fail_third() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."organizationId" = 'synthetic-a' AND NEW."profileKey" = 'company' AND NEW.kind = 'invoice' THEN RAISE EXCEPTION 'synthetic third write failure'; END IF; RETURN NEW; END $$`);
    await direct.query(`CREATE TRIGGER stationery_failure BEFORE UPDATE ON "DocumentTemplateProfile" FOR EACH ROW EXECUTE FUNCTION stationery_fail_third()`);
    const beforeFailure = await snapshot(); const failed = await request('company-stationery', await input());
    assert.equal(failed.status, 500); assert.equal(failed.body.error, 'document_template_operation_failed'); assert.equal(await snapshot(), beforeFailure);
    await direct.query(`DROP TRIGGER stationery_failure ON "DocumentTemplateProfile"`); await direct.query('DROP FUNCTION stationery_fail_third()');
    stage = 'parallel-bulk-one-winner';
    const race = await input(); const results = await Promise.all([request('company-stationery', race), request('company-stationery', race)]);
    assert.deepEqual(results.map(item => item.status).sort(), [200, 409]);
    for (const kind of documentKinds) assert.equal((await versions())[kind], race.expectedVersions[kind] + 1);
    stage = 'ordinary-save-versus-bulk-same-lock';
    const mixed = await input(); const quote = (await rows()).find((row: any) => row.organizationId === 'synthetic-a' && row.profileKey === 'company' && row.kind === 'quote');
    const competing = await Promise.all([request('company-stationery', mixed), request('quote', { template: { ...quote.template, beforeText: 'Concurrent ordinary edit' }, expectedVersion: quote.version })]);
    assert.deepEqual(competing.map(item => item.status).sort(), [200, 409]);
    const finalVersions = await versions();
    for (const kind of documentKinds) assert.equal(finalVersions[kind], mixed.expectedVersions[kind] + (competing[0].status === 200 || kind === 'quote' ? 1 : 0));
    stage = 'company-profile-details-http';
    const { default: invoices } = await import('../services/invoice-service/src/routes/invoices'); app.use('/invoices', organizationContext, invoices);
    const details = async (body: unknown, org = 'synthetic-a', role = 'ADMIN', path = 'issuer-profile/details') => {
      const response = await fetch(`http://127.0.0.1:${port}/invoices/${path}`, { method: 'PATCH', headers: { 'content-type': 'application/json', 'x-tenant-id': org, 'x-user-id': 'synthetic-actor', 'x-role': role }, body: JSON.stringify(body) });
      return { status: response.status, body: await response.json() as any, cache: response.headers.get('cache-control') };
    };
    const changeAddress = { changes: { street: 'Synthetic new street 2', city: 'Synthetic city' }, expectedValues: { street: null, city: null } };
    assert.equal((await details(changeAddress, 'synthetic-a', 'USER')).status, 403);
    assert.equal((await details({ ...changeAddress, organizationId: 'synthetic-b' })).status, 400);
    assert.equal((await details({ changes: { primaryColor: '#FFFFFF' }, expectedValues: { primaryColor: '#0F766E' } })).status, 400);
    stage = 'company-profile-details-sql-race';
    const profileRace = await Promise.all([details(changeAddress), details(changeAddress)]);
    assert.deepEqual(profileRace.map(item => item.status).sort(), [200, 409]); assert.equal(profileRace.find(item => item.status === 200)!.cache, 'private, no-store');
    const originalFirm = await db.organization.findUniqueOrThrow({ where: { id: 'synthetic-a' } });
    assert.equal(originalFirm.street, 'Synthetic new street 2'); assert.equal(originalFirm.city, 'Synthetic city');
    assert.equal((await db.organization.findUniqueOrThrow({ where: { id: 'synthetic-b' } })).street, null);
    stage = 'company-profile-details-stale-field-atomicity';
    const conflict = await details({ changes: { name: 'Must not be written', street: 'Other' }, expectedValues: { name: originalFirm.name, street: null } });
    assert.equal(conflict.status, 409); assert.equal((await db.organization.findUniqueOrThrow({ where: { id: 'synthetic-a' } })).name, originalFirm.name);
    stage = 'company-profile-details-preserve-unrelated-fields';
    assert.equal((await details({ primaryColor: '#123456' }, 'synthetic-a', 'ADMIN', 'issuer-profile')).status, 200);
    const logoResult = await details({ changes: { logoUrl: paper.dataUrl, legalName: 'Synthetic renamed company' }, expectedValues: { logoUrl: null, legalName: null } });
    assert.equal(logoResult.status, 200); assert.equal(logoResult.body.data.primaryColor, '#123456'); assert.equal(logoResult.body.data.onboardingCompletedAt, null); assert.equal(logoResult.body.data.street, originalFirm.street);
    const logoHash = 'sha256:' + createHash('sha256').update(paper.dataUrl).digest('hex');
    const logoRace = await Promise.all([details({ changes: { logoUrl: '' }, expectedValues: { logoUrl: logoHash } }), details({ changes: { logoUrl: '' }, expectedValues: { logoUrl: logoHash } })]);
    assert.deepEqual(logoRace.map(item => item.status).sort(), [200, 409]);
    console.log(JSON.stringify({ result: 'passed', checks: ['four-defaults', 'strict-input-and-role', 'last-kind-conflict-zero-writes', 'texts-and-profile-isolation', 'postgres-third-write-rollback', 'parallel-bulk-one-winner', 'ordinary-versus-bulk-one-winner', 'company-details-input-and-role', 'company-details-sql-race-one-winner', 'company-details-stale-field-atomicity', 'company-details-retains-other-company-and-colors', 'company-details-logo-add-remove'], boundary: 'real service HTTP + Prisma + PostgreSQL; internal context headers, not gateway/JWT or installed desktop' }));
  } finally {
    if (server) { server.closeAllConnections(); await new Promise<void>(resolveClose => server!.close(() => resolveClose())); }
    await db?.$disconnect(); await direct?.end();
    if (container) {
      const owned = JSON.parse(docker(['inspect', container]))[0];
      assert.equal(owned.Id, container); assert.equal(owned.Name, `/${name}`); assert.equal(owned.Config.Labels[label], owner);
      docker(['rm', '--force', container]); console.log('Removed only this run\'s verified owned PostgreSQL container.');
    }
  }
}
main().catch(() => { console.error(`Company stationery rehearsal failed at ${stage}; credentials and connection URL withheld.`); process.exitCode = 1; });
