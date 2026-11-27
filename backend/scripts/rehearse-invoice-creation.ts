// Real service processes + migrations; synthetic data in one owned loopback DB.
import assert from 'node:assert/strict';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { createServer as createNetServer } from 'node:net';
import { cp, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { Client } from 'pg';
import { invoiceCreationAttempt } from '../services/invoice-service/src/domain/invoiceCreation';

let stage = 'local-status';
async function main() {
  const require = createRequire(resolve('package.json'));
  const status = execFileSync('cmd.exe', ['/d', '/s', '/c', 'npx --yes supabase@2.117.0 status --workdir local-auth -o json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const original = new URL(JSON.parse(status).DB_URL);
  assert.equal(original.hostname, '127.0.0.1'); assert.equal(original.port, '46322');
  const name = `invoice_creation_${randomUUID().replaceAll('-', '')}`;
  assert(/^invoice_creation_[a-f0-9]{32}$/.test(name));
  const target = new URL(original); target.pathname = `/${name}`;
  const admin = new Client({ connectionString: original.toString(), connectionTimeoutMillis: 10000 });
  let created = false, client: Client | undefined, child: ChildProcess | undefined, staging: string | undefined;
  const stop = async () => {
    if (child && child.exitCode === null && child.signalCode === null) {
      const stopped = new Promise<void>(done => child!.once('exit', () => done()));
      child.kill('SIGKILL'); await stopped;
    }
    child = undefined;
  };
  await admin.connect();
  try {
    stage = 'owned-database'; await admin.query(`CREATE DATABASE "${name}"`); created = true;
    staging = await mkdtemp(join(tmpdir(), 'invoice-creation-schema-'));
    await cp(resolve('prisma/schema.prisma'), join(staging, 'schema.prisma'));
    await mkdir(join(staging, 'migrations'));
    for (const entry of await readdir(resolve('prisma/migrations'))) {
      if (entry !== '20261019010000_invoice_calculation_v1') await cp(resolve('prisma/migrations', entry), join(staging, 'migrations', entry), { recursive: true });
    }
    const migrate = (schema: string) => execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy', '--schema', schema], { env: { ...process.env, DATABASE_URL: target.toString() }, stdio: 'pipe', timeout: 120000 });
    stage = 'previous-schema'; migrate(join(staging, 'schema.prisma'));
    client = new Client({ connectionString: target.toString(), connectionTimeoutMillis: 10000 }); await client.connect();
    for (const org of ['a', 'b']) {
      await client.query(`INSERT INTO "Organization" (id,name,slug,street,"postalCode",city,"taxNumber","updatedAt") VALUES ($1,'Synthetic firm',$1,'Testweg 1','12345','Teststadt','SYNTHETIC',now())`, [org]);
      await client.query(`INSERT INTO "BusinessPartner" (id,"organizationId",number,"legalName",roles,"legacyAddress","updatedAt") VALUES ($1,$2,$1,'Synthetic customer',ARRAY['CUSTOMER']::"BusinessPartnerRole"[],'Testweg 2, 12345 Teststadt',now())`, [`customer-${org}`, org]);
      await client.query(`INSERT INTO "Project" (id,number,"organizationId","customerId",name,"updatedAt") VALUES ($1,$1,$2,$3,'Synthetic project',now())`, [`project-${org}`, org, `customer-${org}`]);
    }
    await client.query(`INSERT INTO "Invoice" (id,number,"organizationId","customerId","projectId","issueDate","dueDate","subtotalAmount","taxAmount","totalAmount","updatedAt") VALUES ('legacy','LEGACY','a','customer-a','project-a','2026-10-01','2026-10-15',371.1356,70.515764,441.651364,now())`);
    await client.query(`INSERT INTO "InvoiceItem" (id,"invoiceId",description,quantity,unit,"unitPrice","taxRate") VALUES ('legacy-item','legacy','Synthetic old invoice',2,'Std.',185.5678,19)`);
    const historicalAttempt = { idempotencyKey:'legacy-attempt-0001',projectId:'project-a',customerId:'customer-a',issueDate:'2026-10-01',dueDate:'2026-10-15',items:[{ description:'Synthetic old invoice',quantity:2,unit:'Std.',unitPrice:185.5678,taxRate:19 }] };
    await client.query(`INSERT INTO "Invoice" (id,number,"organizationId","customerId","projectId","issueDate","dueDate","subtotalAmount","taxAmount","totalAmount","updatedAt","creationIdempotencyKey","creationRequestHash") SELECT 'legacy-keyed','LEGACY-KEYED',"organizationId","customerId","projectId","issueDate","dueDate","subtotalAmount","taxAmount","totalAmount",now(),$1,$2 FROM "Invoice" WHERE id='legacy'`,[historicalAttempt.idempotencyKey,invoiceCreationAttempt(historicalAttempt,'manager-a')!.requestHash]);
    await client.query(`INSERT INTO "InvoiceItem" (id,"invoiceId",description,quantity,unit,"unitPrice","taxRate") SELECT 'legacy-keyed-item','legacy-keyed',description,quantity,unit,"unitPrice","taxRate" FROM "InvoiceItem" WHERE id='legacy-item'`);
    const keyedLegacy = (await client.query(`SELECT to_jsonb(i) AS row FROM "Invoice" i WHERE id='legacy-keyed'`)).rows[0].row;
    const legacy = (await client.query(`SELECT to_jsonb(i) AS row FROM "Invoice" i WHERE id='legacy'`)).rows[0].row;
    const legacyItems = (await client.query(`SELECT to_jsonb(i) AS row FROM "InvoiceItem" i WHERE "invoiceId"='legacy'`)).rows;
    stage = 'additive-upgrade'; migrate(resolve('prisma/schema.prisma'));
    assert.deepEqual((await client.query(`SELECT to_jsonb(i)-'calculationSnapshot' AS row FROM "Invoice" i WHERE id='legacy'`)).rows[0].row, legacy);
    assert.deepEqual((await client.query(`SELECT to_jsonb(i) AS row FROM "InvoiceItem" i WHERE "invoiceId"='legacy'`)).rows, legacyItems);
    assert.equal((await client.query(`SELECT "creationIdempotencyKey" FROM "Invoice" WHERE id='legacy'`)).rows[0].creationIdempotencyKey, null);
    assert.equal((await client.query(`SELECT "calculationSnapshot" FROM "Invoice" WHERE id='legacy'`)).rows[0].calculationSnapshot, null);
    assert.deepEqual((await client.query(`SELECT to_jsonb(i)-'calculationSnapshot' AS row FROM "Invoice" i WHERE id='legacy-keyed'`)).rows[0].row,keyedLegacy);
    console.log('PASS: upgrade from the idempotency schema preserves all historical invoice fields, dates, raw amounts and positions; no inferred calculation policy.');

    const socket = createNetServer(); await new Promise<void>(done => socket.listen(0, '127.0.0.1', done));
    const port = (socket.address() as { port: number }).port; await new Promise<void>(done => socket.close(() => done()));
    const base = `http://127.0.0.1:${port}`;
    const start = async () => {
      child = spawn(process.execPath, [resolve('services/invoice-service/dist/services/invoice-service/src/server.js')], { cwd: resolve('.'), env: { ...process.env, DATABASE_URL: target.toString(), PORT: String(port), LOG_LEVEL: 'silent', NODE_ENV: 'test', INVOICE_EMAIL_REQUIRED: 'false' }, stdio: ['ignore', 'ignore', 'ignore'] });
      const deadline = Date.now() + 30000;
      while (Date.now() < deadline) {
        assert(child.exitCode === null && child.signalCode === null, 'owned invoice service exited');
        try { if ((await fetch(`${base}/ready`, { signal: AbortSignal.timeout(1500) })).ok) return; } catch { /* starting */ }
        await new Promise(done => setTimeout(done, 200));
      }
      throw new Error('invoice_service_not_ready');
    };
    const request = async (body: any, org = 'a', actor = 'manager-a', role = 'MANAGER') => {
      const response = await fetch(`${base}/invoices`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-tenant-id': org, 'x-user-id': actor, 'x-role': role }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
      return { status: response.status, body: await response.json() as any };
    };
    const input = { idempotencyKey: randomUUID(), projectId: 'project-a', customerId: 'customer-a', issueDate: '2026-10-18', dueDate: '2026-11-18', items: [{ description: 'Synthetic mounting', quantity: 2, unit: 'Std.', unitPrice: 185.5678, taxRate: 19 }] };
    const lookup = async (key: string, projectId = 'project-a', customerId = 'customer-a', org = 'a', role = 'MANAGER', actor = 'manager-a') => {
      const response = await fetch(`${base}/invoices/creation-attempts/${encodeURIComponent(key)}?${new URLSearchParams({ projectId, customerId })}`, { headers: { 'x-tenant-id': org, 'x-user-id': actor, 'x-role': role }, signal: AbortSignal.timeout(10000) });
      return { status: response.status, body: await response.json() as any, cache: response.headers.get('cache-control') };
    };
    stage = 'parallel-posts'; await start();
    const historicalReplay=await request(historicalAttempt); assert.equal(historicalReplay.status,200);
    assert.equal(historicalReplay.body.data.id,'legacy-keyed'); assert.deepEqual([historicalReplay.body.data.subtotalAmount,historicalReplay.body.data.taxAmount,historicalReplay.body.data.totalAmount],[371.1356,70.515764,441.651364]);
    assert.equal(historicalReplay.body.data.calculationPolicy,undefined);
    const race = await Promise.all(Array.from({ length: 8 }, () => request(input)));
    assert.equal(race.filter(r => r.status === 201).length, 1); assert.equal(race.filter(r => r.status === 200).length, 7);
    const invoice = race[0].body.data;
    assert.deepEqual([invoice.subtotalAmount, invoice.taxAmount, invoice.totalAmount], [371.14,70.52,441.66]);
    assert.equal(invoice.calculationPolicy, 'LINE_NET_VAT_GROUP_HALF_UP_V1'); assert.equal(invoice.lineItems[0].netAmount, 371.14);
    assert.equal(invoice.lineItems[0].unitPrice, 185.5678);
    assert.equal(new Set(race.map(r => r.body.data.id)).size, 1); assert.equal(new Set(race.map(r => r.body.data.number)).size, 1);
    assert(race.every(r => !('creationRequestHash' in r.body.data) && !('creationIdempotencyKey' in r.body.data)));
    const unchanged = (await client.query(`SELECT to_jsonb(i) AS row FROM "Invoice" i WHERE id=$1`, [invoice.id])).rows[0].row;
    stage='read-only-einvoice-preflight';
    const beforePreflight=(await client.query('SELECT to_jsonb(i) AS row FROM "Invoice" i ORDER BY id')).rows;
    const inspect=async(id:string,org='a',role='MANAGER',suffix='')=>{
      const response=await fetch(`${base}/invoices/${encodeURIComponent(id)}/e-invoice-preflight${suffix}`,{ headers:{ 'x-tenant-id':org,'x-user-id':'manager-a','x-role':role } });
      return { status:response.status,body:await response.json() as any,cache:response.headers.get('cache-control') };
    };
    const report=await inspect(invoice.id);assert.equal(report.status,200);assert.equal(report.cache,'private, no-store');
    assert.equal(report.body.data.invoiceId,invoice.id);assert.deepEqual(report.body.data.totals,{ currency:'EUR',net:'371.14',tax:'70.52',gross:'441.66' });
    assert.equal(report.body.data.exportAvailable,false);assert.equal(report.body.data.validation,'NOT_RUN');
    assert(!JSON.stringify(report.body).includes('creationRequestHash'));assert(!JSON.stringify(report.body).includes('creationIdempotencyKey'));
    assert.equal((await inspect('legacy')).body.data.totals,null);
    assert.equal((await inspect(invoice.id,'b')).status,404);assert.equal((await inspect(invoice.id,'a','USER')).status,403);
    assert.equal((await inspect(invoice.id,'a','ADMIN')).status,200);assert.equal((await inspect('missing')).status,404);
    assert.equal((await inspect(invoice.id,'a','MANAGER','?serviceDate=2026-10-19')).status,400);
    assert.equal((await fetch(`${base}/invoices/${invoice.id}/e-invoice-preflight`)).status,401);
    assert.deepEqual((await client.query('SELECT to_jsonb(i) AS row FROM "Invoice" i ORDER BY id')).rows,beforePreflight);
    console.log('PASS: saved-only central E-invoice preflight is commercial-role/tenant scoped, non-cached, read-only and never an XML/validation approval; legacy amounts not recomputed, injected metadata rejected.');
    stage = 'rounding-and-immutable-snapshot';
    const mixed = await request({ ...input, idempotencyKey: randomUUID(), taxNote: 'Synthetic verified zero rate', items: [
      { ...input.items[0], quantity: 1, unitPrice: 0.03 }, { ...input.items[0], quantity: 1, unitPrice: 0.03 },
      { ...input.items[0], quantity: 1, unitPrice: 100, taxRate: 7 }, { ...input.items[0], quantity: 1, unitPrice: 20, taxRate: 0 },
    ] });
    assert.equal(mixed.status,201); assert.deepEqual([mixed.body.data.subtotalAmount,mixed.body.data.taxAmount,mixed.body.data.totalAmount],[120.06,7.01,127.07]);
    assert.deepEqual(mixed.body.data.taxBreakdown,[{ rate:'0.00',taxableAmount:'20.00',taxAmount:'0.00' },{ rate:'7.00',taxableAmount:'100.00',taxAmount:'7.00' },{ rate:'19.00',taxableAmount:'0.06',taxAmount:'0.01' }]);
    for (const patch of [{ quantity:1.000000001 },{ unitPrice:1.00001 },{ taxRate:19.001 },{ quantity:1e9,unitPrice:1e12 },{ quantity:true },{ unitPrice:null }]) assert.equal((await request({ ...input,idempotencyKey:randomUUID(),items:[{ ...input.items[0],...patch }] })).status,400);
    assert.equal((await request({ ...input,idempotencyKey:randomUUID(),currency:'JPY' })).status,400);
    for (const sql of [
      `UPDATE "Invoice" SET "totalAmount"="totalAmount"+0.01 WHERE id=$1`,
      `UPDATE "Invoice" SET "calculationSnapshot"=NULL WHERE id=$1`,
      `UPDATE "Invoice" SET "currency"='USD' WHERE id=$1`,
      `UPDATE "InvoiceItem" SET "unitPrice"="unitPrice"+0.0001 WHERE "invoiceId"=$1`,
      `UPDATE "InvoiceItem" SET description='Changed' WHERE "invoiceId"=$1`,
      `DELETE FROM "InvoiceItem" WHERE "invoiceId"=$1`,
      `INSERT INTO "InvoiceItem" (id,"invoiceId",description,quantity,unit,"unitPrice","taxRate") VALUES ('extra',$1,'Extra',1,'Stk.',1,19)`,
    ]) await assert.rejects(client.query(sql,[invoice.id]),(error:any)=>error.code==='23514');
    await assert.rejects(client.query(`UPDATE "Invoice" SET "calculationSnapshot"=$1::jsonb WHERE id='legacy'`,[JSON.stringify(unchanged.calculationSnapshot)]),(error:any)=>error.code==='23514');
    // A snapshot cannot be committed without exactly its own positions, even via SQL.
    await assert.rejects(client.query(`INSERT INTO "Invoice" (id,number,"organizationId","customerId","projectId","issueDate","dueDate","subtotalAmount","taxAmount","totalAmount","updatedAt","calculationSnapshot") SELECT 'incomplete','INCOMPLETE',"organizationId","customerId","projectId","issueDate","dueDate","subtotalAmount","taxAmount","totalAmount",now(),"calculationSnapshot" FROM "Invoice" WHERE id=$1`,[invoice.id]),(error:any)=>error.code==='23514');
    assert.deepEqual((await client.query(`SELECT to_jsonb(i) AS row FROM "Invoice" i WHERE id=$1`,[invoice.id])).rows[0].row,unchanged);
    await mkdir(resolve('../tmp/pdfs'),{ recursive:true });
    for (const orientation of ['portrait','landscape']) for (const paper of ['digital','letterhead']) {
      const response = await fetch(`${base}/invoices/${mixed.body.data.id}/pdf?orientation=${orientation}&paper=${paper}`,{ headers:{ 'x-tenant-id':'a','x-user-id':'manager-a','x-role':'MANAGER' } });
      assert.equal(response.status,200); const bytes=Buffer.from(await response.arrayBuffer()); assert.equal(bytes.subarray(0,5).toString(),'%PDF-');
      await writeFile(resolve(`../tmp/pdfs/invoice-v1-${orientation}-${paper}.pdf`),bytes);
    }
    console.log('PASS: V1 line rounding, group VAT, mixed rates and exact PDFs; precision/currency/amount bounds reject invalid input, SQL cannot rewrite headers/items, backfill legacy policy or commit incomplete snapshots.');
    const manyRates = await request({ ...input,idempotencyKey:randomUUID(),items:Array.from({ length:40 },(_,index)=>({ ...input.items[0],description:`Synthetic rate ${index}`,quantity:1,unitPrice:1,taxRate:10+index/100 })) });
    assert.equal(manyRates.status,201); assert.equal(manyRates.body.data.taxBreakdown.length,40);
    const manyPdf=await fetch(`${base}/invoices/${manyRates.body.data.id}/pdf?orientation=landscape`,{ headers:{ 'x-tenant-id':'a','x-user-id':'manager-a','x-role':'MANAGER' } });
    assert.equal(manyPdf.status,200); await writeFile(resolve('../tmp/pdfs/invoice-v1-many-rates.pdf'),Buffer.from(await manyPdf.arrayBuffer()));
    stage = 'conflicts-and-isolation';
    for (const patch of [{ dueDate: '2026-11-19' }, { projectId: 'foreign' }, { items: [{ ...input.items[0], unitPrice: 185.5679 }] }, { taxEvidence: 'Changed proof' }, { documentTemplate: { changed: true } }]) assert.equal((await request({ ...input, ...patch })).status, 409);
    assert.equal((await request(input, 'a', 'manager-b')).status, 409);
    assert.equal((await request(input, 'a', 'manager-a', 'USER')).status, 403);
    assert.equal((await request(input, 'b')).status, 404);
    assert.equal((await request({ ...input, projectId: 'project-b', customerId: 'customer-b' }, 'b', 'manager-b')).status, 201);
    for (const key of [undefined, null, '', 'bad/key', 'x'.repeat(129)]) assert.equal((await request({ ...input, idempotencyKey: key })).status, 400);
    assert.equal((await request({ ...input, items: [{ ...input.items[0], taxRate: 0 }] })).status, 409);
    const rejected = { ...input, idempotencyKey: randomUUID(), issueDate: '2026-02-30' };
    assert.equal((await request(rejected)).status, 400);
    assert.equal((await request({ ...rejected, issueDate: input.issueDate })).status, 201);
    assert.equal((await client.query(`SELECT count(*)::int AS n FROM "Invoice" WHERE "creationIdempotencyKey"=$1`, [rejected.idempotencyKey])).rows[0].n, 1);
    await client.query(`UPDATE "BusinessPartner" SET status='ARCHIVED' WHERE id='customer-a'`);
    const reordered = { items: input.items.map(line => ({ taxRate: line.taxRate, unitPrice: line.unitPrice, unit: line.unit, quantity: line.quantity, description: line.description })), dueDate: input.dueDate, issueDate: input.issueDate, customerId: input.customerId, projectId: input.projectId, idempotencyKey: input.idempotencyKey };
    assert.equal((await request(reordered)).status, 200);
    assert.deepEqual((await client.query(`SELECT to_jsonb(i) AS row FROM "Invoice" i WHERE id=$1`, [invoice.id])).rows[0].row, unchanged);
    await client.query(`UPDATE "BusinessPartner" SET status='ACTIVE' WHERE id='customer-a'`);
    console.log('PASS: eight parallel POSTs create one invoice/number; changed inputs/actor conflict, firms are isolated, permissions and invalid/missing keys are enforced; replay bypasses changed master data without changing saved fields.');

    stage = 'read-only-lookup';
    const beforeLookups = (await client.query('SELECT to_jsonb(i) AS row FROM "Invoice" i ORDER BY id')).rows;
    const found = await lookup(input.idempotencyKey); assert.equal(found.status, 200); assert.equal(found.body.data.id, invoice.id); assert.equal(found.cache, 'private, no-store');
    assert.equal(found.body.data.lineItems[0].description, input.items[0].description); assert.equal(found.body.data.customerSnapshot.name, 'Synthetic customer');
    assert(!('creationRequestHash' in found.body.data)); assert(!('creationIdempotencyKey' in found.body.data));
    assert.equal((await lookup(input.idempotencyKey, 'foreign-project')).status, 404);
    assert.equal((await lookup(input.idempotencyKey, 'project-a', 'foreign-customer')).status, 404);
    assert.equal((await lookup(input.idempotencyKey, 'project-a', 'customer-a', 'b')).status, 404);
    assert.equal((await lookup(input.idempotencyKey, 'project-a', 'customer-a', 'a', 'USER')).status, 403);
    // Commercial read permission is firm-wide, unlike actor-bound POST replay.
    assert.equal((await lookup(input.idempotencyKey, 'project-a', 'customer-a', 'a', 'MANAGER', 'manager-b')).status, 200);
    assert.equal((await lookup(input.idempotencyKey, 'project-b', 'customer-b', 'b', 'MANAGER', 'manager-b')).status, 200);
    assert.equal((await lookup('missing-attempt')).status, 404); assert.equal((await lookup('bad')).status, 400);
    for (const suffix of ['', '?projectId=project-a', '?projectId=project-a&customerId=customer-a&organizationId=b', '?projectId=project-a&projectId=other&customerId=customer-a']) {
      const response = await fetch(`${base}/invoices/creation-attempts/${input.idempotencyKey}${suffix}`, { headers: { 'x-tenant-id': 'a', 'x-user-id': 'manager-a', 'x-role': 'MANAGER' } }); assert.equal(response.status, 400);
    }
    const anonymous = await fetch(`${base}/invoices/creation-attempts/${input.idempotencyKey}?projectId=project-a&customerId=customer-a`); assert.equal(anonymous.status, 401);
    assert.deepEqual((await client.query('SELECT to_jsonb(i) AS row FROM "Invoice" i ORDER BY id')).rows, beforeLookups);
    // Hold the real numbering transaction open: a negative read is not evidence
    // that an already-running creation may safely be replaced.
    const inFlight = { ...input, idempotencyKey: randomUUID() };
    await client.query('BEGIN');
    let waiting: Promise<Awaited<ReturnType<typeof request>>> | undefined;
    try {
      await client.query(`SELECT pg_advisory_xact_lock(hashtext('invoice-number-global'))`);
      waiting = request(inFlight);
      const deadline = Date.now() + 3000; let blocked = false;
      while (Date.now() < deadline && !blocked) {
        blocked = (await client.query(`SELECT EXISTS(SELECT 1 FROM pg_locks WHERE locktype='advisory' AND NOT granted AND database=(SELECT oid FROM pg_database WHERE datname=current_database())) AS blocked`)).rows[0].blocked;
        if (!blocked) await new Promise(done => setTimeout(done, 50));
      }
      assert(blocked); const missing = await lookup(inFlight.idempotencyKey); assert.equal(missing.status, 404); assert.equal(missing.cache, 'private, no-store');
    } finally { await client.query('COMMIT'); if (waiting) assert.equal((await waiting).status, 201); }
    assert.equal((await lookup(inFlight.idempotencyKey)).status, 200);
    console.log('PASS: read-only attempt lookup preserves all invoices, requires commercial role and matching firm/project/customer, returns frozen lines/address without internal hashes; 404 during a held creation transaction later becomes 200 without another POST.');

    stage = 'lost-response-and-process-restart';
    const lost = { ...input, idempotencyKey: randomUUID() };
    const proxy = createServer(async (_req, res) => {
      try { assert.equal((await request(lost)).status, 201); res.destroy(); }
      catch { res.writeHead(502).end(); }
    });
    await new Promise<void>(done => proxy.listen(0, '127.0.0.1', done));
    try {
      await assert.rejects(fetch(`http://127.0.0.1:${(proxy.address() as { port: number }).port}`, { method: 'POST', signal: AbortSignal.timeout(10000) }));
    } finally { await new Promise<void>(done => proxy.close(() => done())); }
    const committed = (await client.query(`SELECT id,number FROM "Invoice" WHERE "organizationId"='a' AND "creationIdempotencyKey"=$1`, [lost.idempotencyKey])).rows[0]; assert(committed);
    await stop(); await start();
    const readRecovery = await lookup(lost.idempotencyKey); assert.equal(readRecovery.status, 200); assert.equal(readRecovery.body.data.id, committed.id); assert.equal(readRecovery.body.data.number, committed.number);
    const recovered = await request(lost); assert.equal(recovered.status, 200); assert.equal(recovered.body.replayed, true); assert.equal(recovered.body.data.id, committed.id); assert.equal(recovered.body.data.number, committed.number);
    stage = 'database-invariants';
    for (const query of [
      `UPDATE "Invoice" SET "creationRequestHash"=repeat('f',64) WHERE id=$1`,
      `UPDATE "Invoice" SET "creationIdempotencyKey"=NULL,"creationRequestHash"=NULL WHERE id=$1`,
      `DELETE FROM "Invoice" WHERE id=$1`,
    ]) await assert.rejects(client.query(query, [committed.id]), (error: any) => error.code === '23514');
    await assert.rejects(client.query(`DELETE FROM "Project" WHERE id='project-a'`), (error: any) => error.code === '23514');
    await assert.rejects(client.query(`INSERT INTO "Invoice" (id,number,"organizationId","customerId","projectId","issueDate","dueDate","updatedAt","creationIdempotencyKey","creationRequestHash") SELECT 'duplicate','DUPLICATE',"organizationId","customerId","projectId","issueDate","dueDate",now(),"creationIdempotencyKey","creationRequestHash" FROM "Invoice" WHERE id=$1`, [committed.id]), (error: any) => error.code === '23505');
    for (const [key, fingerprint] of [['unpaired-key', null], [null, 'f'.repeat(64)], ['invalid/key', 'f'.repeat(64)], ['valid-test-key', 'bad']]) {
      await assert.rejects(client.query(`INSERT INTO "Invoice" (id,number,"organizationId","customerId","projectId","issueDate","dueDate","updatedAt","creationIdempotencyKey","creationRequestHash") SELECT 'invalid','INVALID',"organizationId","customerId","projectId","issueDate","dueDate",now(),$2,$3 FROM "Invoice" WHERE id=$1`, [committed.id, key, fingerprint]), (error: any) => error.code === '23514');
    }
    await assert.rejects(client.query(`UPDATE "Invoice" SET "creationIdempotencyKey"='guessed-legacy-key',"creationRequestHash"=repeat('f',64) WHERE id='legacy'`), (error: any) => error.code === '23514');
    const cancelled = await fetch(`${base}/invoices/${committed.id}/status`, { method: 'PATCH', headers: { 'content-type': 'application/json', 'x-tenant-id': 'a', 'x-user-id': 'manager-a', 'x-role': 'MANAGER' }, body: JSON.stringify({ status: 'CANCELLED' }), signal: AbortSignal.timeout(10000) });
    assert.equal(cancelled.status, 200); assert.equal((await cancelled.json() as any).data.status, 'cancelled');
    const afterCancellation = await request(lost); assert.equal(afterCancellation.status, 200); assert.equal(afterCancellation.body.data.id, committed.id); assert.equal(afterCancellation.body.data.status, 'cancelled');
    assert.equal((await lookup(lost.idempotencyKey)).body.data.status, 'cancelled');
    assert.equal((await client.query(`SELECT count(*)::int AS n FROM "InvoiceDispatch"`)).rows[0].n, 0);
    console.log('PASS: committed response deliberately lost through loopback proxy; same attempt after killed/restarted service replays the same invoice, with immutable DB key/hash and unique tenant index. No email queued.');
  } finally {
    await stop(); await client?.end();
    try {
      if (created) { assert(/^invoice_creation_[a-f0-9]{32}$/.test(name)); await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`); }
    } finally {
      await admin.end();
      if (staging) { assert.equal(dirname(resolve(staging)), resolve(tmpdir())); assert(basename(staging).startsWith('invoice-creation-schema-')); await rm(staging, { recursive: true, force: true }); }
    }
  }
  console.log('PASS: owned test database, child service and temporary migration copy removed; normal app data and releases untouched.');
}
main().catch((error: any) => { console.error(`FAIL: invoice creation at ${stage} (${typeof error?.code === 'string' && /^[A-Z0-9_]{1,20}$/.test(error.code) ? error.code : error?.constructor?.name ?? 'CHECK_FAILED'})`); process.exitCode = 1; });
