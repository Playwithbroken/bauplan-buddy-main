// No dotenv or existing app DB. Real HTTP/Prisma tests on an owned local-lab DB.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';
import express from 'express';
import type { Server } from 'node:http';

let stage = 'local-status';
async function main() {
  const require = createRequire(resolve('package.json'));
  const invoiceRequire = createRequire(resolve('services/invoice-service/package.json'));
  const args = ['--yes', 'supabase@2.117.0', 'status', '--workdir', 'local-auth', '-o', 'json'];
  const output = execFileSync('cmd.exe', ['/d', '/s', '/c', `npx ${args.join(' ')}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const original = new URL(JSON.parse(output).DB_URL);
  assert.equal(original.hostname, '127.0.0.1'); assert.equal(original.port, '46322');
  const name = `position_catalog_${randomUUID().replaceAll('-', '')}`;
  assert(/^position_catalog_[a-f0-9]{32}$/.test(name));
  const admin = new Client({ connectionString: original.toString(), connectionTimeoutMillis: 10000 });
  let created = false; let db: any; let server: Server | undefined; let direct: Client | undefined; let closeQuoteOutbox: (() => Promise<void>) | undefined;
  await admin.connect();
  try {
    stage = 'create-owned-database';
    await admin.query(`CREATE DATABASE "${name}"`); created = true;
    const target = new URL(original); target.pathname = `/${name}`;
    process.env.DATABASE_URL = target.toString();
    stage = 'deploy-current-schema';
    execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy', '--schema', 'prisma/schema.prisma'], { env: { ...process.env, DATABASE_URL: target.toString() }, stdio: 'pipe', timeout: 120000 });
    direct = new Client({ connectionString: target.toString(), connectionTimeoutMillis: 10000 }); await direct.connect();
    stage = 'additive-migration-fixture';
    await direct.query('BEGIN');
    try {
      await direct.query('CREATE SCHEMA catalog_legacy_fixture');
      await direct.query('SET LOCAL search_path TO catalog_legacy_fixture');
      await direct.query('CREATE TABLE "CommercialPositionTemplate" (id TEXT PRIMARY KEY, name TEXT, description TEXT, "unitPrice" DECIMAL(65,30), version INTEGER)');
      await direct.query('INSERT INTO "CommercialPositionTemplate" VALUES ($1,$2,$3,$4,$5)', ['legacy', 'Synthetic internal name', 'Synthetic original text.\nSecond line.', '65.50', 7]);
      const before = (await direct.query('SELECT id,name,description,"unitPrice",version FROM "CommercialPositionTemplate"')).rows;
      await direct.query(readFileSync(resolve('prisma/migrations/20261001010000_position_template_costs/migration.sql'), 'utf8'));
      await direct.query(readFileSync(resolve('prisma/migrations/20261002000000_position_template_text/migration.sql'), 'utf8'));
      assert.deepEqual((await direct.query('SELECT id,name,description,"unitPrice",version FROM "CommercialPositionTemplate"')).rows, before);
      const row = (await direct.query('SELECT "costPrice","costNote","positionTitle" FROM "CommercialPositionTemplate"')).rows[0];
      assert.equal(row.costPrice, null); assert.equal(row.costNote, null); assert.equal(row.positionTitle, null);
    } finally { await direct.query('ROLLBACK'); }
    stage = 'seed-isolated-organizations';
    db = invoiceRequire('@bauplan/database').getPrismaClient();
    for (const id of ['catalog-a', 'catalog-b']) await db.organization.create({ data: { id, name: 'Synthetic catalog company', slug: id } });
    stage = 'mount-real-service-router';
    const fieldModule = invoiceRequire('./src/routes/fieldService.ts');
    const middleware = invoiceRequire('./src/middleware/organization.ts');
    const app = express(); app.use(express.json()); app.use('/invoices', middleware.organizationContext, fieldModule.default);
    const quoteRequire = createRequire(resolve('services/quote-service/package.json'));
    app.use('/quotes', quoteRequire('./src/middleware/organization.ts').organizationContext, quoteRequire('./src/routes/quotes.ts').default);
    const deliveryRequire = createRequire(resolve('services/delivery-service/package.json'));
    app.use('/delivery', deliveryRequire('./src/middleware/organization.ts').organizationContext, deliveryRequire('./src/routes/deliveryNotes.ts').default);
    closeQuoteOutbox = quoteRequire('./src/messaging/outbox.ts').shutdown;
    const base = await new Promise<string>(done => { server = app.listen(0, '127.0.0.1', () => { const address = server!.address(); assert(address && typeof address !== 'string'); done(`http://127.0.0.1:${address.port}/invoices`); }); });
    const request = async (path: string, method = 'GET', body?: unknown, tenant = 'catalog-a', role = 'MANAGER') => {
      const response = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-tenant-id': tenant, 'x-user-id': 'synthetic-catalog-actor', 'x-role': role }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000) });
      return { status: response.status, body: await response.json() as any };
    };
    stage = 'create-types-and-isolation';
    const input = { code: 'MAT-1', name: 'Synthetic internal catalog name', title: ' Synthetic customer heading ', description: 'Synthetic position text', type: 'material', unit: 'kg', unitPrice: 45, taxRate: 19, costPrice: 30, costNote: 'Synthetic private cost basis' };
    const material = await request('/position-templates', 'POST', input); assert.equal(material.status, 201);
    assert.equal(material.body.data.costPrice, 30); assert.equal(material.body.data.unitPrice, 45);
    assert.equal(material.body.data.title, input.title.trim()); assert.equal(material.body.data.name, input.name);
    const id = material.body.data.id;
    const legacy = await request('/position-templates', 'POST', { ...input, title: undefined, code: 'LAB-1', type: 'labor', unit: 'Std.', unitPrice: 65, costPrice: 35 });
    assert.equal(legacy.status, 201); assert(!('title' in legacy.body.data));
    assert.equal((await request('/position-templates', 'POST', { ...input, code: 'TRA-1', type: 'travel', unit: 'km', unitPrice: 1.5678, costPrice: 0 })).status, 201);
    assert.equal((await request('/position-templates', 'POST', { ...input, code: 'MAT-2', unitPrice: 0.5678, costPrice: 0.4567 })).status, 201);
    assert.equal((await request('/position-templates', 'POST', input, 'catalog-b')).status, 201);
    assert.equal((await request('/position-templates', 'POST', input)).status, 409);
    assert.equal((await request('/position-templates', 'POST', { ...input, code: 'BLOCKED' }, 'catalog-a', 'USER')).status, 403);
    assert.equal((await request(`/position-templates/${id}`, 'PATCH', { expectedVersion: 1, costPrice: 1 }, 'catalog-b')).status, 404);
    assert.equal((await request('/position-templates', 'GET', undefined, 'catalog-b')).body.data.length, 1);
    const userList = await request('/position-templates', 'GET', undefined, 'catalog-a', 'USER'); assert.equal(userList.status, 200);
    for (const template of userList.body.data) for (const key of ['costPrice', 'costNote', 'unitPrice', 'taxRate']) assert.equal(key in template, false);
    assert.equal(userList.body.data.find((template: any) => template.id === id).title, input.title.trim());
    stage = 'catalog-text-validation';
    const longText = 'Synthetic paragraph.\n'.repeat(200).slice(0, 4000);
    const longTemplate = await request('/position-templates', 'POST', { ...input, code: 'LONG-1', title: 'T'.repeat(150), description: longText });
    assert.equal(longTemplate.status, 201); assert.equal(longTemplate.body.data.description, longText.trim());
    for (const title of [true, 42, {}, 'T'.repeat(151), 'Bad\nheading', 'Bad\u0000heading', 'Bad\u2028heading']) {
      assert.equal((await request('/position-templates', 'POST', { ...input, code: 'BAD-TEXT', title })).status, 400);
      assert.equal((await request(`/position-templates/${id}`, 'PATCH', { expectedVersion: 1, title })).status, 400);
    }
    for (const description of [null, '', 'D'.repeat(4001)]) {
      assert.equal((await request('/position-templates', 'POST', { ...input, code: 'BAD-TEXT', description })).status, 400);
      assert.equal((await request(`/position-templates/${id}`, 'PATCH', { expectedVersion: 1, description })).status, 400);
    }
    const clearTitle = await request(`/position-templates/${longTemplate.body.data.id}`, 'PATCH', { expectedVersion: 1, title: null });
    assert.equal(clearTitle.status, 200); assert(!('title' in clearTitle.body.data)); assert.equal(clearTitle.body.data.description, longText.trim());
    await assert.rejects(direct.query('UPDATE "CommercialPositionTemplate" SET "positionTitle" = $1 WHERE id=$2', ['Bad\nheading', id]), (error: any) => error.code === '23514');
    stage = 'strict-money-validation';
    for (const costPrice of [true, '', ' ', -1, '1e2', '1.00001']) assert.equal((await request('/position-templates', 'POST', { ...input, code: 'BAD', costPrice })).status, 400);
    assert.equal((await request(`/position-templates/${id}`, 'PATCH', { expectedVersion: 1, taxRate: null })).status, 400);
    assert.equal((await request(`/position-templates/${id}`, 'PATCH', { expectedVersion: true, active: false })).status, 400);
    assert.equal((await request(`/position-templates/${id}`, 'PATCH', { expectedVersion: 1, active: null })).status, 400);
    await assert.rejects(direct.query('UPDATE "CommercialPositionTemplate" SET "costPrice" = -1 WHERE id=$1', [id]), (error: any) => error.code === '23514');
    stage = 'snapshot-used-position';
    await db.businessPartner.create({ data: { id: 'catalog-customer', organizationId: 'catalog-a', number: 'C1', legalName: 'Synthetic customer', roles: ['CUSTOMER'] } });
    await db.project.create({ data: { id: 'catalog-project', organizationId: 'catalog-a', number: 'P-CATALOG', customerId: 'catalog-customer', name: 'Synthetic catalog project' } });
    const source = longTemplate.body.data;
    const quoteResult = await request('/../quotes', 'POST', { customerId: 'catalog-customer', customerName: 'Synthetic customer', projectName: 'Synthetic catalog quote', positions: [{ title: source.title, description: source.description, quantity: 1, unit: source.unit, unitPrice: source.unitPrice }] });
    assert.equal(quoteResult.status, 201); assert.equal(quoteResult.body.data.positions[0].title, source.title); assert.equal(quoteResult.body.data.positions[0].description, source.description);
    assert(!('costPrice' in quoteResult.body.data.positions[0].metadata)); assert(!('costNote' in quoteResult.body.data.positions[0].metadata));
    const futureTemplate = await request(`/position-templates/${source.id}`, 'PATCH', { expectedVersion: 2, title: 'Changed future heading', description: 'Changed future text' });
    assert.equal(futureTemplate.status, 200); assert.equal(futureTemplate.body.data.version, 3);
    const sheetInput = { projectId: 'catalog-project', workDate: '2026-10-01', technicianName: 'Synthetic technician', lines: [{ positionTemplateId: id, type: 'material', description: input.description, quantity: 2, unit: 'kg' }] };
    const sheet = await request('/work-sheets', 'POST', sheetInput); assert.equal(sheet.status, 201); assert.equal(sheet.body.data.lines[0].unitPrice, 45);
    stage = 'worksheet-heading-and-long-text';
    const longSheetInput = { ...sheetInput, lines: [{ ...sheetInput.lines[0], positionTemplateId: source.id, title: source.title, description: source.description }] };
    const longSheet = await request('/work-sheets', 'POST', longSheetInput, 'catalog-a', 'USER'); assert.equal(longSheet.status, 201);
    const workSheetId = longSheet.body.data.id;
    stage = 'worksheet-text-copy-check';
    assert.equal(longSheet.body.data.lines[0].title, source.title); assert.equal(longSheet.body.data.lines[0].description, source.description);
    for (const key of ['unitPrice', 'taxRate', 'costPrice', 'costNote']) assert(!(key in longSheet.body.data.lines[0]));
    for (const title of [42, {}, 'T'.repeat(151), 'Bad\nheading']) assert.equal((await request('/work-sheets', 'POST', { ...longSheetInput, lines: [{ ...longSheetInput.lines[0], title }] })).status, 400);
    assert.equal((await request('/work-sheets', 'POST', { ...longSheetInput, lines: [{ ...longSheetInput.lines[0], description: 'D'.repeat(4001) }] })).status, 400);
    stage = 'worksheet-issuer-fixture';
    await db.organization.update({ where: { id: 'catalog-a' }, data: { street: 'Synthetic Street 1', postalCode: '10115', city: 'Berlin', countryCode: 'DE', taxNumber: 'SYNTHETIC-ONLY' } });
    stage = 'worksheet-billing-fixture';
    await db.businessPartnerAddress.create({ data: { organizationId: 'catalog-a', businessPartnerId: 'catalog-customer', type: 'BILLING', street: 'Synthetic Customer Street 2', postalCode: '10117', city: 'Berlin', countryCode: 'DE', isDefault: true } });
    stage = 'worksheet-signature-confirmation';
    const signature = Buffer.concat([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'), Buffer.alloc(100)]);
    const confirmed = await request(`/work-sheets/${workSheetId}/confirm`, 'POST', { expectedVersion: 1, customerConfirmedName: 'Synthetic signer', signatureDataUrl: `data:image/png;base64,${signature.toString('base64')}` }); assert.equal(confirmed.status, 200);
    const workSheetLineId = confirmed.body.data.lines[0].id;
    stage = 'worksheet-immutable-title';
    await assert.rejects(direct.query('UPDATE "WorkSheetLine" SET metadata=$1::jsonb WHERE id=$2', [JSON.stringify({ positionTitle: 'Tampered' }), workSheetLineId]));
    stage = 'worksheet-internal-pricing';
    const priced = await request(`/work-sheets/${workSheetId}/pricing`, 'PATCH', { expectedVersion: 2, lines: [{ id: workSheetLineId, unitPrice: 72.5, taxRate: 19 }] }); assert.equal(priced.status, 200);
    assert.equal(priced.body.data.lines[0].title, source.title); assert.equal(priced.body.data.lines[0].description, source.description);
    const invoiceInput = { expectedVersion: 3, issueDate: '2026-10-02', dueDate: '2026-10-16' };
    stage = 'worksheet-invoice-copy';
    assert.equal((await request(`/work-sheets/${workSheetId}/create-invoice`, 'POST', invoiceInput, 'catalog-a', 'USER')).status, 403);
    const invoiced = await request(`/work-sheets/${workSheetId}/create-invoice`, 'POST', invoiceInput); assert.equal(invoiced.status, 201);
    assert.equal(invoiced.body.data.items[0].title, source.title); assert.equal(invoiced.body.data.items[0].description, source.description);
    assert.equal(invoiced.body.data.items[0].metadata.workSheetLineId, workSheetLineId); assert.equal(invoiced.body.data.totalAmount, 172.55);
    assert.equal((await request(`/work-sheets/${workSheetId}/create-invoice`, 'POST', invoiceInput)).status, 409);
    stage = 'worksheet-http-pdf';
    for (const orientation of ['portrait', 'landscape']) {
      const pdfResponse = await fetch(base + `/work-sheets/${workSheetId}/pdf?orientation=${orientation}`, { headers: { 'x-tenant-id': 'catalog-a', 'x-user-id': 'synthetic-actor', 'x-role': 'USER' } });
      assert.equal(pdfResponse.status, 200); const content = Buffer.from(await pdfResponse.arrayBuffer()); assert.equal(content.subarray(0, 4).toString(), '%PDF');
    }
    stage = 'delivery-source-heading-and-free-text';
    await db.project.update({ where: { id: 'catalog-project' }, data: { quoteId: quoteResult.body.data.id } });
    const quoteLine = await db.quoteItem.findFirstOrThrow({ where: { quoteId: quoteResult.body.data.id } });
    const deliveryInput = { customerId: 'catalog-customer', deliveryDate: '2026-10-02', recipientName: 'Synthetic signer', deliveryAddress: 'Synthetic site', confirmation: 'CREATE_DELIVERY_NOTE', items: [{ quoteItemId: quoteLine.id, title: 'Client heading must not win', description: 'Client text must not win', quantity: 1, deliveredQuantity: 0.4, unit: 'St' }] };
    const delivered = await request('/../delivery/projects/catalog-project', 'POST', deliveryInput); assert.equal(delivered.status, 201);
    assert.equal(delivered.body.data.items[0].title, source.title); assert.equal(delivered.body.data.items[0].description, source.description);
    assert.equal(Number(delivered.body.data.items[0].deliveredQuantity), 0.4); assert.equal(Number(delivered.body.data.items[0].unitPriceSnapshot), source.unitPrice);
    const options = await request('/../delivery/projects/catalog-project/options'); assert.equal(options.status, 200); assert.equal(options.body.data.items[0].title, source.title); assert.equal(Number(options.body.data.items[0].remainingQuantity), 0.6);
    const released = await request(`/../delivery/${delivered.body.data.id}/status`, 'PATCH', { expectedVersion: 1, status: 'sent', confirmation: 'SET_DELIVERY_NOTE_SENT' }); assert.equal(released.status, 200);
    const freeInput = { ...deliveryInput, items: [{ title: 'T'.repeat(150), description: 'D'.repeat(4000), quantity: 1, deliveredQuantity: 1, unit: 'St' }] };
    const freeNote = await request('/../delivery/projects/catalog-project', 'POST', freeInput); assert.equal(freeNote.status, 201); assert.equal(freeNote.body.data.items[0].description.length, 4000);
    for (const title of [42, {}, 'T'.repeat(151), 'Bad\nheading']) assert.equal((await request('/../delivery/projects/catalog-project', 'POST', { ...freeInput, items: [{ ...freeInput.items[0], title }] })).status, 400);
    assert.equal((await request('/../delivery/projects/catalog-project', 'POST', { ...freeInput, items: [{ ...freeInput.items[0], description: 'D'.repeat(4001) }] })).status, 400);
    const patchInput = { ...freeInput, expectedVersion: 1, confirmation: 'UPDATE_DELIVERY_NOTE_DRAFT', items: [{ ...freeInput.items[0], title: '', description: 'Changed free text' }] };
    const clearFree = await request(`/../delivery/${freeNote.body.data.id}`, 'PATCH', patchInput); assert.equal(clearFree.status, 200); assert(!('title' in clearFree.body.data.items[0]));
    assert.equal((await request(`/../delivery/${delivered.body.data.id}`, 'PATCH', patchInput)).status, 409);
    await db.quoteItem.update({ where: { id: quoteLine.id }, data: { metadata: { positionTitle: 'Changed future quote heading' }, description: 'Changed future quote text' } });
    const frozenDelivery = await db.deliveryNoteItem.findFirstOrThrow({ where: { deliveryNoteId: delivered.body.data.id } });
    assert.equal(frozenDelivery.metadata.positionTitle, source.title); assert.equal(frozenDelivery.description, source.description);
    // Restore this owned fixture for the older catalog-copy invariant below.
    await db.quoteItem.update({ where: { id: quoteLine.id }, data: { metadata: { positionTitle: source.title }, description: source.description } });
    stage = 'concurrent-version-guard';
    const race = await Promise.all([31, 32].map(costPrice => request(`/position-templates/${id}`, 'PATCH', { expectedVersion: 1, costPrice, unitPrice: 46 })));
    assert.deepEqual(race.map(result => result.status).sort(), [200, 409]);
    const updated = (await request('/position-templates')).body.data.find((entry: any) => entry.id === id); assert.equal(updated.version, 2);
    assert.equal(updated.title, input.title.trim());
    const storedQuote = await db.quote.findUniqueOrThrow({ where: { id: quoteResult.body.data.id }, include: { items: true } });
    assert.equal(storedQuote.items[0].metadata.positionTitle, source.title); assert.equal(storedQuote.items[0].description, source.description);
    const preserved = (await request('/work-sheets')).body.data.find((entry: any) => entry.id === sheet.body.data.id); assert.equal(preserved.lines[0].unitPrice, 45); assert.equal(preserved.lines[0].quantity, 2);
    assert.equal((await request(`/position-templates/${id}`, 'PATCH', { expectedVersion: 2, active: false })).status, 200);
    assert(!(await request('/position-templates')).body.data.some((entry: any) => entry.id === id));
    assert((await request('/position-templates?includeInactive=true')).body.data.some((entry: any) => entry.id === id));
    assert.equal((await request('/work-sheets', 'POST', sheetInput)).status, 409);
    const cleared = await request(`/position-templates/${id}`, 'PATCH', { expectedVersion: 3, costPrice: null, costNote: null });
    assert.equal(cleared.status, 200); assert.equal(cleared.body.data.costPrice, null); assert.equal(cleared.body.data.costNote, null);
    console.log('PASS: real catalog API stores material/labor/travel with separate selling price and internal cost; same code in separate firms stays isolated.');
    console.log('PASS: field users cannot write or read prices/cost notes; invalid money rejected; concurrent updates protected; deactivation preserves used worksheet positions.');
    console.log('PASS: catalog headings and 4,000-character multiline text are separate from internal names; strict create/patch limits, omission preservation and explicit clearing verified.');
    console.log('PASS: HTTP catalog -> quote copies both customer text fields, not private costs; later template edits leave the saved quote unchanged.');
    console.log('PASS: catalog -> price-free worksheet -> signature -> internal pricing -> invoice draft preserves heading/4,000-character text, provenance and prices; field permissions, immutable confirmed text and duplicate invoice guard verified.');
    console.log('PASS: delivery source text is authoritative and copied, later quote edits do not change the released note; free heading/text limits, clearing, draft lock and outstanding quantities verified.');
    console.log('PASS: focused additive migrations preserve legacy text, price and version; unknown costs/headings remain NULL. Not a full historical upgrade rehearsal.');
  } finally {
    if (server) await new Promise<void>((done, reject) => server!.close(error => error ? reject(error) : done()));
    await closeQuoteOutbox?.();
    await db?.$disconnect(); await direct?.end();
    try { if (created) { assert(/^position_catalog_[a-f0-9]{32}$/.test(name)); await admin.query(`DROP DATABASE "${name}"`); } }
    finally { await admin.end(); }
  }
  console.log('PASS: owned catalog test database removed; existing app data untouched. Service-header lab only, not a JWT/browser/installer workflow test.');
}
main().catch((error: any) => { const code = typeof error.code === 'string' && /^[A-Z0-9_]{1,20}$/.test(error.code) ? error.code : error instanceof TypeError ? 'TYPE_ERROR' : 'CHECK_FAILED'; console.error(`FAIL: position catalog rehearsal at ${stage} (${code})`); if (error instanceof assert.AssertionError) console.error(error.message); process.exitCode = 1; });
