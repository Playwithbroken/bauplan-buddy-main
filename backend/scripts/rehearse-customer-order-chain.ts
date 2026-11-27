// Real routers + PostgreSQL, synthetic fixtures in an owned loopback lab DB only.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { Client } from 'pg';
import express from 'express';
import type { Server } from 'node:http';

let stage = 'local-status';
async function main() {
  const require = createRequire(resolve('package.json')); const invoiceRequire = createRequire(resolve('services/invoice-service/package.json'));
  const output = execFileSync('cmd.exe', ['/d', '/s', '/c', 'npx --yes supabase@2.117.0 status --workdir local-auth -o json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const original = new URL(JSON.parse(output).DB_URL); assert.equal(original.hostname, '127.0.0.1'); assert.equal(original.port, '46322');
  const name = `customer_order_chain_${randomUUID().replaceAll('-', '')}`; assert(/^customer_order_chain_[a-f0-9]{32}$/.test(name));
  const admin = new Client({ connectionString: original.toString(), connectionTimeoutMillis: 10000 });
  let created = false; let db: any; let server: Server | undefined; let direct: Client | undefined; let closeQuoteOutbox: (() => Promise<void>) | undefined;
  await admin.connect();
  try {
    stage = 'create-owned-database'; await admin.query(`CREATE DATABASE "${name}"`); created = true;
    const target = new URL(original); target.pathname = `/${name}`; process.env.DATABASE_URL = target.toString();
    stage = 'deploy-current-schema';
    execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy', '--schema', 'prisma/schema.prisma'], { env: { ...process.env, DATABASE_URL: target.toString() }, stdio: 'pipe', timeout: 120000 });
    direct = new Client({ connectionString: target.toString(), connectionTimeoutMillis: 10000 }); await direct.connect();
    db = invoiceRequire('@bauplan/database').getPrismaClient();
    stage = 'seed-two-firms';
    for (const org of ['chain-a', 'chain-b']) {
      await db.organization.create({ data: { id: org, name: 'Synthetic firm', slug: org, street: 'Synthetic Street 1', postalCode: '12345', city: 'Test City', taxNumber: 'SYNTHETIC-NOT-VALID', email: 'synthetic@example.test' } });
      await db.businessPartner.create({ data: { id: `customer-${org}`, organizationId: org, number: 'C1', legalName: 'Synthetic customer', roles: ['CUSTOMER'], addresses: { create: [{ type: 'BILLING', street: 'Billing Street 2', postalCode: '23456', city: 'Billing City', isDefault: true }, { type: 'DELIVERY', street: 'Delivery Street 3', postalCode: '34567', city: 'Delivery City' }] } } });
    }
    const seedQuote = async (id: string, org = 'chain-a', options: Record<string, unknown> = {}) => {
      const quote = await db.quote.create({ data: { id, organizationId: org, customerId: `customer-${org}`, number: `AN-${id}`, status: 'APPROVED', totalAmount: '130.01', ...options,
        items: { create: [{ position: 1, description: id === 'first' ? 'Synthetic material with a multiline long description.\n'.repeat(20) : 'Synthetic material', quantity: '2', unit: 'kg', unitPrice: '45', metadata: { ...(id === 'first' ? { positionTitle: 'Customer position heading' } : {}), quoteContext: { projectName: 'Synthetic project' }, costPrice: 30 } }, { position: 2, description: 'Synthetic labor', quantity: '1', unit: 'Std.', unitPrice: '40.01' }] } } });
      await db.project.create({ data: { id: `project-${id}`, organizationId: org, customerId: quote.customerId, quoteId: quote.id, number: `PR-${id}`, name: 'Synthetic project' } });
      return quote;
    };
    const first = await seedQuote('first'); const second = await seedQuote('second'); const otherFirm = await seedQuote('other', 'chain-b');
    const draft = await seedQuote('draft', 'chain-a', { status: 'DRAFT' }); const changed = await seedQuote('changed'); const rounding = await seedQuote('rounding', 'chain-a', { totalAmount: '130.02' });
    const reverse = await seedQuote('reverse'); const prior = await seedQuote('prior'); const communicated = await seedQuote('communicated');
    const sentSnapshot = { quote: { taxTreatment: 'REVERSE_CHARGE_13B', taxRate: 0 } };
    await db.quoteDispatch.create({ data: { organizationId: 'chain-a', quoteId: communicated.id, recipient: 'synthetic@example.test', status: 'SENT', snapshot: sentSnapshot, snapshotHash: 'a'.repeat(64), idempotencyKey: 'synthetic-communicated', sentBy: 'synthetic', sentAt: new Date() } });
    stage = 'mount-real-routers';
    const app = express(); app.use(express.json()); app.use('/invoices', invoiceRequire('./src/middleware/organization.ts').organizationContext,
      invoiceRequire('./src/routes/documentTemplates.ts').default, invoiceRequire('./src/routes/customerOrderConfirmations.ts').default, invoiceRequire('./src/routes/invoices.ts').default);
    const base = await new Promise<string>(done => { server = app.listen(0, '127.0.0.1', () => { const address = server!.address(); assert(address && typeof address !== 'string'); done(`http://127.0.0.1:${address.port}/invoices`); }); });
    const request = async (path: string, method = 'GET', body?: unknown, tenant = 'chain-a', role = 'MANAGER') => {
      const response = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-tenant-id': tenant, 'x-user-id': 'synthetic-actor', 'x-role': role }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20000) });
      return { status: response.status, body: await response.json() as any };
    };
    stage = 'central-document-template-api';
    const { defaultDocumentTemplate } = invoiceRequire('@bauplan/common');
    const companyTemplate = { ...defaultDocumentTemplate('orderConfirmation'), beforeText: 'Synthetic company introduction', afterText: 'Synthetic closing text', layout: { ...defaultDocumentTemplate('orderConfirmation').layout, leftMm: 20, rightMm: 12 } };
    const customerTemplate = { ...companyTemplate, beforeText: 'Synthetic customer introduction' };
    const templatePath = '/document-templates/orderConfirmation';
    assert.equal((await request(templatePath)).body.data.version, 0);
    assert.equal((await request(templatePath, 'PUT', { template: companyTemplate, expectedVersion: 0 }, 'chain-a', 'USER')).status, 403);
    assert.equal((await request(templatePath, 'PUT', { template: companyTemplate, expectedVersion: 0 })).status, 200);
    assert.equal((await request(templatePath, 'PUT', { template: companyTemplate, expectedVersion: 0 })).status, 409);
    assert.equal((await request(templatePath, 'GET', undefined, 'chain-b')).body.data.version, 0);
    assert.equal((await request(templatePath + '?customerId=customer-chain-b')).status, 404);
    assert.equal((await request(templatePath, 'PUT', { template: customerTemplate, expectedVersion: 0, customerId: 'customer-chain-b' })).status, 404);
    assert.equal((await request(templatePath, 'PUT', { template: { ...companyTemplate, layout: { ...companyTemplate.layout, leftMm: 999 } }, expectedVersion: 1 })).status, 400);
    assert.equal((await request(templatePath, 'PUT', { template: companyTemplate, expectedVersion: 1, organizationId: 'foreign' })).status, 400);
    assert.equal((await request(templatePath + '?customerId=customer-chain-a')).body.data.source, 'company');
    assert.equal((await request(templatePath, 'PUT', { template: customerTemplate, expectedVersion: 0, customerId: 'customer-chain-a' })).status, 200);
    const invoiceTemplate = { ...defaultDocumentTemplate('invoice'), beforeText: 'Synthetic invoice-only text' };
    assert.equal((await request('/document-templates/invoice', 'PUT', { template: invoiceTemplate, expectedVersion: 0 })).status, 200);
    const createInput = (quote: any, overrides: Record<string, unknown> = {}) => ({ quoteId: quote.id, expectedQuoteUpdatedAt: quote.updatedAt.toISOString(), issueDate: '2026-10-01', deliveryDate: '2026-10-05', projectId: null,
      paymentTerms: 'Synthetic payment terms', deliveryTerms: 'Synthetic delivery terms', taxTreatment: 'STANDARD', taxRate: 19, taxNote: null, idempotencyKey: randomUUID(), confirmation: 'CREATE_CUSTOMER_ORDER_CONFIRMATION', ...overrides });
    const endpoint = '/customer-order-confirmations'; const input = createInput(first, { customerOrderNumber: 'K-BEST-0042', customerReference: 'Max Mustermann / Bauleitung' });
    stage = 'create-replay-isolation';
    const results = await Promise.all([request(endpoint, 'POST', input), request(endpoint, 'POST', input)]); assert.deepEqual(results.map(row => row.status).sort(), [200, 201]);
    let ab = results[0].body.data; assert.equal(ab.number, 'AB-2026-00001'); assert.equal(ab.snapshot.totalAmount, '154.71'); assert.equal(ab.snapshot.deliveryAddress.street, 'Delivery Street 3');
    assert(!JSON.stringify(ab).includes('costPrice'));
    assert.equal(ab.snapshot.lines[0].title, 'Customer position heading'); assert(ab.snapshot.lines[0].description.length > 500);
    assert(!('title' in ab.snapshot.lines[1]));
    assert.equal(ab.snapshot.customerOrderNumber, input.customerOrderNumber); assert.equal(ab.snapshot.customerReference, input.customerReference);
    assert.equal((await request(endpoint, 'POST', { ...input, customerReference: 'Different person' })).status, 409);
    assert.equal((await request(endpoint, 'POST', { ...input, customerOrderNumber: 'Invalid\nPO' })).status, 400);
    assert.equal(ab.snapshot.documentTemplate.beforeText, customerTemplate.beforeText);
    assert.equal(ab.snapshot.documentTemplate.layout.leftMm, 20);
    const changeTemplate = { ...customerTemplate, beforeText: 'Changed future customer text' };
    const races = await Promise.all([request(templatePath, 'PUT', { template: changeTemplate, expectedVersion: 1, customerId: 'customer-chain-a' }), request(templatePath, 'PUT', { template: changeTemplate, expectedVersion: 1, customerId: 'customer-chain-a' })]);
    assert.deepEqual(races.map(row => row.status).sort(), [200, 409]);
    assert.equal((await request(endpoint)).body.data[0].snapshot.documentTemplate.beforeText, customerTemplate.beforeText);
    await assert.rejects(direct.query('INSERT INTO "DocumentTemplateProfile" (id,"organizationId","profileKey","customerId",kind,template,"updatedBy","updatedAt") VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,now())', ['foreign-profile', 'chain-a', 'customer:customer-chain-b', 'customer-chain-b', 'quote', JSON.stringify(companyTemplate), 'synthetic']), (error: any) => error.code === '23503');
    assert.equal((await request(endpoint, 'POST', { ...input, idempotencyKey: randomUUID() })).status, 200);
    assert.equal((await request(endpoint, 'POST', { ...input, paymentTerms: 'Changed' })).status, 409);
    assert.equal((await request(endpoint, 'POST', { ...input, paymentTerms: 'Changed', idempotencyKey: randomUUID() })).status, 409);
    assert.equal((await request(endpoint, 'POST', createInput(otherFirm), 'chain-b')).body.data.number, ab.number);
    assert.equal((await request(endpoint)).body.data.length, 1);
    assert.equal((await request(endpoint, 'GET', undefined, 'chain-a', 'USER')).status, 403);
    assert.equal((await request(endpoint, 'POST', createInput(second), 'chain-a', 'USER')).status, 403);
    assert.equal((await request(`${endpoint}/${ab.id}/confirm`, 'POST', { expectedVersion: 1, confirmation: 'CONFIRM_CUSTOMER_ORDER_CONFIRMATION' }, 'chain-b')).status, 404);
    assert.equal((await request(endpoint, 'POST', createInput(otherFirm))).status, 404);
    stage = 'parallel-firm-number-allocation';
    const additional = await seedQuote('additional');
    const newOrders = await Promise.all([request(endpoint, 'POST', createInput(second, { documentTemplate: { ...customerTemplate, beforeText: 'Synthetic single-document text' } })), request(endpoint, 'POST', createInput(additional))]);
    assert(newOrders.every(row => row.status === 201)); assert.equal(newOrders[0].body.data.snapshot.documentTemplate.beforeText, 'Synthetic single-document text'); assert.equal(new Set(newOrders.map(row => row.body.data.number)).size, 2);
    stage = 'reject-unapproved-stale-and-altered-contract';
    assert.equal((await request(endpoint, 'POST', createInput(draft))).status, 409);
    assert.equal((await request(endpoint, 'POST', createInput(second, { expectedQuoteUpdatedAt: '2020-01-01T00:00:00.000Z' }))).status, 409);
    assert.equal((await request(endpoint, 'POST', createInput(rounding))).body.error, 'quote_rounding_needs_review');
    assert.equal((await request(endpoint, 'POST', createInput(communicated))).body.error, 'quote_tax_context_conflict');
    assert.equal((await request(endpoint, 'POST', { ...createInput(second), subtotalAmount: '1' })).status, 400);
    const changedAb = (await request(endpoint, 'POST', createInput(changed))).body.data;
    await db.quoteItem.updateMany({ where: { quoteId: changed.id, position: 1 }, data: { unitPrice: '46' } });
    assert.equal((await request(`${endpoint}/${changedAb.id}/confirm`, 'POST', { expectedVersion: 1, confirmation: 'CONFIRM_CUSTOMER_ORDER_CONFIRMATION' })).body.error, 'quote_changed_before_confirmation');
    stage = 'immutable-db-and-parent-links';
    await assert.rejects(direct.query('UPDATE "CustomerOrderConfirmation" SET snapshot=\'{}\'::jsonb WHERE id=$1', [ab.id]), (error: any) => error.code === 'P0001');
    await assert.rejects(direct.query('DELETE FROM "CustomerOrderConfirmation" WHERE id=$1', [ab.id]), (error: any) => error.code === 'P0001');
    await assert.rejects(direct.query('UPDATE "Project" SET "quoteId"=NULL WHERE id=$1', ['project-first']), (error: any) => error.code === '23503');
    await assert.rejects(direct.query('UPDATE "Quote" SET "customerId"=$1 WHERE id=$2', ['customer-chain-b', first.id]), (error: any) => error.code === '23503');
    stage = 'confirm-idempotently';
    const confirm = { expectedVersion: 1, confirmation: 'CONFIRM_CUSTOMER_ORDER_CONFIRMATION' };
    assert.equal((await request(`${endpoint}/${ab.id}/confirm`, 'POST', { ...confirm, expectedVersion: 9 })).status, 409);
    ab = (await request(`${endpoint}/${ab.id}/confirm`, 'POST', confirm)).body.data; assert.equal(ab.status, 'CONFIRMED'); assert.equal(ab.version, 2);
    assert.equal((await request(`${endpoint}/${ab.id}/confirm`, 'POST', confirm)).body.data.version, 2);
    stage = 'preserve-frozen-prices-and-addresses';
    await db.organization.update({ where: { id: 'chain-a' }, data: { name: 'Changed live firm', street: 'Changed live street' } });
    stage = 'change-live-customer';
    await db.businessPartner.updateMany({ where: { organizationId: 'chain-a', id: 'customer-chain-a' }, data: { legalName: 'Changed live customer' } });
    stage = 'change-live-billing-address';
    await db.businessPartnerAddress.updateMany({ where: { businessPartnerId: 'customer-chain-a', type: 'BILLING' }, data: { street: 'Changed live billing street' } });
    stage = 'change-confirmed-quote-price';
    await db.quoteItem.updateMany({ where: { quoteId: first.id, position: 1 }, data: { unitPrice: '999', metadata: { positionTitle: 'Changed live heading' } } });
    const invoiceInput = { expectedVersion: 2, projectId: 'project-first', issueDate: '2026-10-06', dueDate: '2026-10-20', taxTreatment: 'STANDARD', confirmation: 'CREATE_FULL_ORDER_INVOICE' };
    assert.equal((await request(`${endpoint}/${ab.id}/create-invoice`, 'POST', { ...invoiceInput, projectId: 'project-second' })).status, 409);
    assert.equal((await request(`${endpoint}/${ab.id}/create-invoice`, 'POST', { ...invoiceInput, taxTreatment: 'REVERSE_CHARGE_13B', taxEvidence: 'Synthetic proof', reverseChargeConfirmation: 'CONFIRM_REVERSE_CHARGE_13B' })).status, 409);
    const invoiceRace = await Promise.all([request(`${endpoint}/${ab.id}/create-invoice`, 'POST', invoiceInput), request(`${endpoint}/${ab.id}/create-invoice`, 'POST', invoiceInput)]);
    assert.deepEqual(invoiceRace.map(row => row.status).sort(), [200, 201]); ab = invoiceRace[0].body.data; assert.equal(ab.version, 3); assert.equal(ab.status, 'INVOICED');
    const invoice = await db.invoice.findUniqueOrThrow({ where: { id: ab.invoice.id }, include: { items: true } });
    assert.equal(invoice.documentTemplate.beforeText, invoiceTemplate.beforeText);
    assert.equal(invoice.status, 'DRAFT'); assert.equal(String(invoice.totalAmount), '154.71'); assert.equal(invoice.issuerSnapshot.name, 'Synthetic firm'); assert.equal(invoice.customerSnapshot.name, 'Synthetic customer');
    assert.equal(invoice.customerSnapshot.address.street, 'Billing Street 2'); assert.equal(String(invoice.items.find((line: any) => line.unit === 'kg').unitPrice), '45');
    assert.equal(invoice.customerSnapshot.customerOrderNumber, input.customerOrderNumber); assert.equal(invoice.customerSnapshot.customerReference, input.customerReference);
    assert.equal(invoice.items.find((line: any) => line.unit === 'kg').metadata.positionTitle, 'Customer position heading');
    const presentedInvoice = await request(`/${invoice.id}`); assert.equal(presentedInvoice.status, 200);
    assert.equal(presentedInvoice.body.data.customerOrderNumber, input.customerOrderNumber); assert.equal(presentedInvoice.body.data.customerReference, input.customerReference);
    assert.equal(presentedInvoice.body.data.lineItems[0].title, 'Customer position heading');
    assert.equal((await request(`${endpoint}/${ab.id}/create-invoice`, 'POST', { ...invoiceInput, customerReference: 'Late override' })).status, 400);
    const statusOnly = await request(`/${invoice.id}/status`, 'PATCH', { status: 'DRAFT', customerReference: 'Late override', customerSnapshot: { customerReference: 'Late override' } });
    assert.equal(statusOnly.status, 200); assert.equal(statusOnly.body.data.customerReference, input.customerReference);
    assert.equal(await db.invoice.count({ where: { projectId: 'project-first' } }), 1); assert.equal(await db.invoiceDispatch.count(), 0);
    assert.equal((await request(`${endpoint}/${ab.id}/create-invoice`, 'POST', { ...invoiceInput, expectedVersion: 3 })).status, 200);
    assert.equal((await request(`${endpoint}/${ab.id}/create-invoice`, 'POST', { ...invoiceInput, dueDate: '2026-10-21' })).status, 409);
    assert.equal((await request('/', 'POST', { idempotencyKey: randomUUID(), projectId: 'project-first', customerId: first.customerId, issueDate: '2026-10-06', dueDate: '2026-10-20', items: [{ description: 'Extra full invoice', quantity: 1, unit: 'Stk.', unitPrice: 1, taxRate: 19 }] })).body.error, 'use_customer_order_confirmation_billing');
    await assert.rejects(direct.query('UPDATE "Invoice" SET "projectId"=$1 WHERE id=$2', ['project-second', invoice.id]), (error: any) => error.code === '23503');
    stage = 'existing-invoice-reconciliation-guard';
    const priorAb = (await request(endpoint, 'POST', createInput(prior))).body.data;
    await request(`${endpoint}/${priorAb.id}/confirm`, 'POST', confirm);
    await db.invoice.create({ data: { organizationId: 'chain-a', customerId: first.customerId, projectId: 'project-prior', number: 'SYNTHETIC-OLD-INVOICE', issueDate: new Date('2026-10-01'), dueDate: new Date('2026-10-10') } });
    assert.equal((await request(`${endpoint}/${priorAb.id}/create-invoice`, 'POST', { ...invoiceInput, projectId: 'project-prior' })).body.error, 'project_already_billed_needs_reconciliation');
    stage = 'reverse-charge-explicit-check';
    const reverseAb = (await request(endpoint, 'POST', createInput(reverse, { taxTreatment: 'REVERSE_CHARGE_13B', taxRate: 0 }))).body.data;
    assert.equal(reverseAb.snapshot.taxAmount, '0.00'); assert.equal(reverseAb.snapshot.totalAmount, '130.01');
    await request(`${endpoint}/${reverseAb.id}/confirm`, 'POST', confirm);
    const reverseInput = { ...invoiceInput, projectId: 'project-reverse', taxTreatment: 'REVERSE_CHARGE_13B' };
    assert.equal((await request(`${endpoint}/${reverseAb.id}/create-invoice`, 'POST', reverseInput)).status, 400);
    const reverseInvoiced = await request(`${endpoint}/${reverseAb.id}/create-invoice`, 'POST', { ...reverseInput, taxEvidence: 'Synthetic applicability proof', reverseChargeConfirmation: 'CONFIRM_REVERSE_CHARGE_13B' }); assert.equal(reverseInvoiced.status, 201);
    const reverseInvoice = await db.invoice.findUniqueOrThrow({ where: { id: reverseInvoiced.body.data.invoice.id } }); assert.equal(reverseInvoice.taxTreatment, 'REVERSE_CHARGE_13B'); assert.equal(String(reverseInvoice.taxAmount), '0'); assert.equal(reverseInvoice.taxConfirmedBy, 'synthetic-actor');
    stage = 'templates-in-all-document-creation-paths';
    const quoteRequire = createRequire(resolve('services/quote-service/package.json')); const deliveryRequire = createRequire(resolve('services/delivery-service/package.json'));
    app.use('/quotes', quoteRequire('./src/middleware/organization.ts').organizationContext, quoteRequire('./src/routes/quotes.ts').default);
    closeQuoteOutbox = quoteRequire('./src/messaging/outbox.ts').shutdown;
    app.use('/delivery-notes', deliveryRequire('./src/middleware/organization.ts').organizationContext, deliveryRequire('./src/routes/deliveryNotes.ts').default);
    const genericTemplate = { ...defaultDocumentTemplate('quote'), beforeText: 'Synthetic quote text', afterText: 'Synthetic quote closing' };
    const quotePayload = { customerId: first.customerId, customerName: 'Synthetic customer', projectName: 'Synthetic project', positions: [{ title: ' Optional heading ', description: 'Synthetic position', quantity: 1, unit: 'kg', unitPrice: 1 }], documentTemplate: genericTemplate };
    const createdQuote = await request('/../quotes', 'POST', quotePayload);
    assert.equal(createdQuote.status, 201); const liveQuote = createdQuote.body.data;
    assert.equal(liveQuote.documentTemplate.beforeText, genericTemplate.beforeText);
    assert.equal(liveQuote.positions[0].title, 'Optional heading');
    assert.equal((await request(`/../quotes/${liveQuote.id}`, 'PATCH', { expectedUpdatedAt: liveQuote.updatedAt, projectName: 'Renamed synthetic project', validUntil: null, positions: liveQuote.positions })).body.data.positions[0].title, 'Optional heading');
    stage = 'quote-edit-position-and-document-percentages-through-confirmation-and-invoice';
    const adjustedCreated = await request('/../quotes', 'POST', { ...quotePayload, projectName: 'Synthetic percentage chain' }); assert.equal(adjustedCreated.status, 201);
    const adjusted = adjustedCreated.body.data;
    const editPayload = { expectedUpdatedAt: adjusted.updatedAt, projectName: 'Synthetic adjusted project', validUntil: '2026-10-31', documentAdjustment: { type: 'discount', mode: 'percent', value: 5, reason: 'Synthetic project discount' }, positions: [
      { id: adjusted.positions[0].id, title: 'Discounted work', description: 'Synthetic discounted work', quantity: 2, unit: 'm', unitPrice: 90, priceAdjustment: { type: 'discount', baseUnitPrice: 100, percent: 10 } },
      { title: 'Surcharged transport', description: 'Synthetic surcharged transport', quantity: 1, unit: 'Psch.', unitPrice: 112.5, priceAdjustment: { type: 'surcharge', baseUnitPrice: 100, percent: 12.5 } },
    ] };
    assert.equal((await request(`/../quotes/${adjusted.id}`, 'PATCH', editPayload, 'chain-b')).status, 404);
    assert.equal((await request(`/../quotes/${adjusted.id}`, 'PATCH', editPayload, 'chain-a', 'GUEST')).status, 403);
    const editRace = await Promise.all([request(`/../quotes/${adjusted.id}`, 'PATCH', editPayload, 'chain-a', 'USER'), request(`/../quotes/${adjusted.id}`, 'PATCH', editPayload, 'chain-a', 'USER')]);
    assert.deepEqual(editRace.map(row => row.status).sort(), [200, 409]);
    const edited = editRace.find(row => row.status === 200)!.body.data;
    assert.equal(edited.amount, 277.87); assert.equal(edited.documentAdjustment.value, 5); assert.equal(edited.positions[0].id, adjusted.positions[0].id); assert.equal(edited.positions[0].unitPrice, 90); assert.equal(edited.positions[1].unitPrice, 112.5);
    assert.equal(edited.positions[0].priceAdjustment.percent, 10); assert.equal(edited.positions[1].priceAdjustment.type, 'surcharge');
    assert.equal((await request(`/../quotes/${adjusted.id}`, 'PATCH', { status: 'accepted' }, 'chain-a', 'USER')).status, 403);
    const acceptedAdjusted = await request(`/../quotes/${adjusted.id}`, 'PATCH', { status: 'accepted', expectedUpdatedAt: edited.updatedAt }); assert.equal(acceptedAdjusted.status, 200);
    assert.equal(acceptedAdjusted.body.data.positions[0].id, adjusted.positions[0].id);
    assert.equal((await request(`/../quotes/${adjusted.id}`, 'PATCH', { ...editPayload, expectedUpdatedAt: acceptedAdjusted.body.data.updatedAt })).status, 409);
    await db.project.create({ data: { id: 'project-adjusted', organizationId: 'chain-a', customerId: first.customerId, quoteId: adjusted.id, number: 'SYNTHETIC-ADJUSTED', name: 'Synthetic adjusted project', status: 'ACTIVE', budget: edited.amount } });
    const adjustedQuote = await db.quote.findUniqueOrThrow({ where: { id: adjusted.id } });
    const adjustedAbResult = await request(endpoint, 'POST', createInput(adjustedQuote, { projectId: 'project-adjusted', issueDate: '2026-10-08', deliveryDate: '2026-10-09' })); assert.equal(adjustedAbResult.status, 201);
    const adjustedAb = adjustedAbResult.body.data;
    assert.equal(adjustedAb.snapshot.documentAdjustment.baseAmount, '292.50'); assert.equal(adjustedAb.snapshot.documentAdjustment.amount, '14.63');
    assert.equal(adjustedAb.snapshot.subtotalAmount, '277.87'); assert.equal(adjustedAb.snapshot.taxAmount, '52.80'); assert.equal(adjustedAb.snapshot.totalAmount, '330.67');
    assert.equal(Number(adjustedAb.snapshot.lines[0].unitPrice), 90); assert.equal(Number(adjustedAb.snapshot.lines[1].unitPrice), 112.5);
    assert.equal((await request(`${endpoint}/${adjustedAb.id}/confirm`, 'POST', { expectedVersion: 1, confirmation: 'CONFIRM_CUSTOMER_ORDER_CONFIRMATION' })).status, 200);
    const adjustedInvoiceResult = await request(`${endpoint}/${adjustedAb.id}/create-invoice`, 'POST', { expectedVersion: 2, projectId: 'project-adjusted', issueDate: '2026-10-10', dueDate: '2026-10-24', taxTreatment: 'STANDARD', confirmation: 'CREATE_FULL_ORDER_INVOICE' }); assert.equal(adjustedInvoiceResult.status, 201);
    const adjustedInvoice = await db.invoice.findUniqueOrThrow({ where: { id: adjustedInvoiceResult.body.data.invoice.id }, include: { items: true } });
    assert.equal(String(adjustedInvoice.subtotalAmount), '277.87'); assert.equal(String(adjustedInvoice.taxAmount), '52.8'); assert.equal(String(adjustedInvoice.totalAmount), '330.67');
    assert(adjustedInvoice.items.every((row: any) => row.metadata.documentAdjustment.value === 5));
    assert.equal(Number(adjustedInvoice.items.find((row: any) => row.unit === 'm').unitPrice), 90);
    assert.equal((await request(`/../quotes/${adjusted.id}`, 'PATCH', { status: 'draft' })).status, 409);
    assert.equal((await request(`/../quotes/${adjusted.id}`, 'DELETE')).status, 409);
    stage = 'protected-quote-revisions-with-real-locks-and-triggers';
    const revisionCreated = await request('/../quotes', 'POST', { ...quotePayload, projectName: 'Synthetic revision source', documentAdjustment: { type: 'discount', mode: 'percent', value: 5, reason: 'Synthetic discount' }, positions: editPayload.positions.map(({ id: _id, ...line }) => line) }); assert.equal(revisionCreated.status, 201);
    const revisionSourceId = revisionCreated.body.data.id;
    // Synthetic communicated state only. No SMTP is invoked by this rehearsal.
    await db.quote.update({ where: { id: revisionSourceId }, data: { status: 'SENT' } });
    const revisionSource = await db.quote.findUniqueOrThrow({ where: { id: revisionSourceId }, include: { items: { orderBy: { position: 'asc' } } } });
    const revisionBefore = JSON.stringify(revisionSource);
    const revisionInput = { expectedUpdatedAt: revisionSource.updatedAt.toISOString(), idempotencyKey: randomUUID(), reason: 'Synthetic customer change', confirmation: 'CREATE_QUOTE_REVISION' };
    const revisionPath = `/../quotes/${revisionSourceId}/revisions`;
    assert.equal((await request(revisionPath, 'POST', revisionInput, 'chain-b')).status, 404);
    assert.equal((await request(revisionPath, 'POST', revisionInput, 'chain-a', 'USER')).status, 403);
    const revisionRace = await Promise.all([request(revisionPath, 'POST', revisionInput), request(revisionPath, 'POST', revisionInput)]); assert.deepEqual(revisionRace.map(row => row.status).sort(), [200, 201]);
    const revised = revisionRace[0].body.data;
    assert.equal(revised.id, revisionRace[1].body.data.id); assert.equal(revised.editable, true); assert.equal(revised.amount, 277.87); assert.equal(revised.previousRevision.sourceQuoteId, revisionSourceId); assert.equal(revised.documentTemplate.beforeText, genericTemplate.beforeText);
    const expectedPositionLinks: Array<{ sourceItemId: string; targetItemId: string }> = revisionSource.items.map((line: { id: string }, index: number) => ({ sourceItemId: line.id, targetItemId: revised.positions[index].id }));
    assert.equal(revised.currency, 'EUR'); assert.deepEqual(revised.previousRevision.positionLinks, expectedPositionLinks);
    assert.deepEqual(revised.previousRevision.positionLinks, revisionRace[1].body.data.previousRevision.positionLinks);
    assert.notEqual(revised.number, revisionSource.number); assert(revised.positions.every((line: any) => !revisionSource.items.some((old: any) => old.id === line.id)));
    assert.equal(JSON.stringify(await db.quote.findUniqueOrThrow({ where: { id: revisionSourceId }, include: { items: { orderBy: { position: 'asc' } } } })), revisionBefore);
    assert.equal((await request(revisionPath, 'POST', { ...revisionInput, idempotencyKey: randomUUID() })).status, 409);
    assert.equal((await request(`/../quotes/${revisionSourceId}`, 'PATCH', { status: 'accepted' })).body.error, 'quote_superseded');
    assert.equal((await request(`/../quotes/${revised.id}`, 'DELETE')).body.error, 'quote_revision_retained');
    await assert.rejects(db.quote.update({ where: { id: revisionSourceId }, data: { totalAmount: 999 } }));
    await assert.rejects(db.quoteItem.update({ where: { id: revisionSource.items[0].id }, data: { description: 'Forbidden rewrite' } }));
    await assert.rejects(db.quoteItem.create({ data: { quoteId: revisionSourceId, position: 3, description: 'Forbidden extra row', quantity: 1, unit: 'm', unitPrice: 1 } }));
    const receipt = await db.quoteRevision.findFirstOrThrow({ where: { organizationId: 'chain-a', sourceQuoteId: revisionSourceId } });
    assert.deepEqual(receipt.positionLinks, expectedPositionLinks);
    const receiptBefore = JSON.stringify(receipt);
    await assert.rejects(db.quoteRevision.update({ where: { id: receipt.id }, data: { reason: 'Forbidden receipt rewrite' } }));
    await assert.rejects(db.quoteRevision.update({ where: { id: receipt.id }, data: { positionLinks: expectedPositionLinks.map(line => ({ ...line, targetItemId: randomUUID() })) } }));
    await assert.rejects(db.quoteRevision.delete({ where: { id: receipt.id } }));
    await assert.rejects(db.quoteRevision.create({ data: { ...receipt, id: randomUUID(), organizationId: 'chain-b', idempotencyKey: randomUUID() } }));
    const revisedSaved = await request(`/../quotes/${revised.id}`, 'PATCH', { expectedUpdatedAt: revised.updatedAt, projectName: 'Synthetic revision checked', validUntil: '2026-10-31', positions: revised.positions, documentAdjustment: revised.documentAdjustment }); assert.equal(revisedSaved.status, 200); assert.equal(revisedSaved.body.data.previousRevision.sourceQuoteId, revisionSourceId);
    assert.deepEqual(revisedSaved.body.data.previousRevision.positionLinks, expectedPositionLinks);
    // Removing/re-adding identical text is still a removed line plus a new line, not a rebinding.
    const replacementPositions = revisedSaved.body.data.positions.map((line: any, index: number) => { const { id, ...content } = line; return index === 0 ? content : line; });
    const revisedReplaced = await request(`/../quotes/${revised.id}`, 'PATCH', { expectedUpdatedAt: revisedSaved.body.data.updatedAt, projectName: 'Synthetic revision checked', validUntil: '2026-10-31', positions: replacementPositions, documentAdjustment: revised.documentAdjustment });
    assert.equal(revisedReplaced.status, 200); assert.equal(revisedReplaced.body.data.amount, 277.87); assert.notEqual(revisedReplaced.body.data.positions[0].id, expectedPositionLinks[0].targetItemId);
    assert.deepEqual(revisedReplaced.body.data.previousRevision.positionLinks, expectedPositionLinks);
    assert.equal(JSON.stringify(await db.quoteRevision.findUniqueOrThrow({ where: { id: receipt.id } })), receiptBefore);
    assert.equal(JSON.stringify(await db.quote.findUniqueOrThrow({ where: { id: revisionSourceId }, include: { items: { orderBy: { position: 'asc' } } } })), revisionBefore);
    const revisedAccepted = await request(`/../quotes/${revised.id}`, 'PATCH', { status: 'accepted', expectedUpdatedAt: revisedReplaced.body.data.updatedAt }); assert.equal(revisedAccepted.status, 200);
    const revisedQuote = await db.quote.findUniqueOrThrow({ where: { id: revised.id } });
    const revisedAbResult = await request(endpoint, 'POST', createInput(revisedQuote)); assert.equal(revisedAbResult.status, 201); assert.equal(revisedAbResult.body.data.snapshot.subtotalAmount, '277.87');
    console.log('PASS: concurrent revision replay, one new draft, immutable position links surviving line replacement, unchanged original, tenant/customer FKs, immutable receipts/quote/items and revised quote -> AB.');
    stage = 'generic-document-template-api';
    for (const position of [{ ...quotePayload.positions[0], title: 'Bad\nheading' }, { ...quotePayload.positions[0], title: 'T'.repeat(151) }, { ...quotePayload.positions[0], description: 'D'.repeat(4001) }]) assert.equal((await request('/../quotes', 'POST', { ...quotePayload, positions: [position] })).status, 400);
    await db.project.create({ data: { id: 'template-project', organizationId: 'chain-a', customerId: first.customerId, quoteId: liveQuote.id, number: 'TEMPLATE-PROJECT', name: 'Synthetic template project' } });
    const noteInput = { projectId: 'template-project', customerId: first.customerId, deliveryDate: '2026-10-10', recipientName: 'Synthetic recipient', deliveryAddress: 'Synthetic Street 5', items: [{ description: 'Synthetic delivery', quantity: 1, deliveredQuantity: 1, unit: 'kg' }], confirmation: 'CREATE_DELIVERY_NOTE', documentTemplate: genericTemplate };
    const createdNote = await request('/../delivery-notes', 'POST', noteInput); assert.equal(createdNote.status, 201); assert.equal(createdNote.body.data.documentTemplate.beforeText, genericTemplate.beforeText);
    assert.equal((await request('/../delivery-notes', 'POST', { ...noteInput, documentTemplate: { invalid: true } })).status, 400);
    const genericInvoice = await request('/', 'POST', { idempotencyKey: randomUUID(), projectId: 'template-project', customerId: first.customerId, issueDate: '2026-10-06', dueDate: '2026-10-20', items: [{ description: 'Synthetic invoice', quantity: 1, unit: 'kg', unitPrice: 1, taxRate: 19 }] });
    assert.equal(genericInvoice.status, 201); assert.equal(genericInvoice.body.data.documentTemplate.beforeText, invoiceTemplate.beforeText);
    const genericId = genericInvoice.body.data.id;
    assert.equal((await request('/document-templates/invoice', 'PUT', { template: { ...invoiceTemplate, beforeText: 'Changed future invoice text' }, expectedVersion: 1 })).status, 200);
    assert.equal((await db.invoice.findUniqueOrThrow({ where: { id: genericId } })).documentTemplate.beforeText, invoiceTemplate.beforeText);
    stage = 'pdf-both-orientations';
    const pdfText = (buffer: Buffer) => {
      const python = process.env.CUSTOMER_REFERENCE_QA_PYTHON;
      const args = python ? ['-c', 'import sys, io, pdfplumber; doc=pdfplumber.open(io.BytesIO(sys.stdin.buffer.read())); print("\\n".join(page.extract_text() or "" for page in doc.pages)); doc.close()'] : ['-', '-'];
      return execFileSync(python || 'pdftotext', args, { input: buffer, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'], timeout: 10000 }).replace(/\s+/g, '');
    };
    for (const orientation of ['portrait', 'landscape']) {
      const pdf = await fetch(`${base}${endpoint}/${ab.id}/pdf?orientation=${orientation}`, { headers: { 'x-tenant-id': 'chain-a', 'x-user-id': 'synthetic', 'x-role': 'MANAGER' } });
      assert.equal(pdf.status, 200); assert(pdf.headers.get('content-type')?.startsWith('application/pdf')); const buffer = Buffer.from(await pdf.arrayBuffer()); assert.equal(buffer.subarray(0, 5).toString(), '%PDF-');
      const text = pdfText(buffer); assert(text.includes('K-BEST-0042')); assert(text.includes('MaxMustermann/Bauleitung')); assert(text.includes('Customerpositionheading'));
    }
    for (const paper of ['digital', 'letterhead']) {
      for (const orientation of ['portrait', 'landscape']) {
        for (const id of [genericId, invoice.id]) {
          const pdf = await fetch(`${base}/${id}/pdf?orientation=${orientation}&paper=${paper}`, { headers: { 'x-tenant-id': 'chain-a', 'x-user-id': 'synthetic', 'x-role': 'MANAGER' } });
          assert.equal(pdf.status, 200); const buffer = Buffer.from(await pdf.arrayBuffer()); assert.equal(buffer.subarray(0, 5).toString(), '%PDF-');
          const text = pdfText(buffer);
          if (id === invoice.id) { assert(text.includes('K-BEST-0042')); assert(text.includes('MaxMustermann/Bauleitung')); assert(text.includes('Customerpositionheading')); }
          else { assert(!text.includes('IhreBestellnummer')); assert(!text.includes('IhrZeichen/Ansprechpartner')); }
        }
      }
    }
    assert.equal((await request(`/${genericId}/pdf?orientation=portrait&paper=unknown`)).status, 400);
    assert.equal((await request(`/${genericId}/pdf?orientation=portrait`, 'GET', undefined, 'chain-b')).status, 404);
    assert.equal((await request(`/${genericId}/pdf?orientation=portrait`, 'GET', undefined, 'chain-a', 'USER')).status, 403);
    assert.equal((await request(`${endpoint}/${ab.id}/pdf?orientation=portrait&paper=unknown`)).status, 400);
    assert.equal((await request(`${endpoint}/${ab.id}/pdf?orientation=unknown`)).status, 400);
    assert.equal((await request(`${endpoint}/${ab.id}/pdf?orientation=portrait`, 'GET', undefined, 'chain-b')).status, 404);
    assert.equal((await request(`${endpoint}/${ab.id}/pdf?orientation=portrait`, 'GET', undefined, 'chain-a', 'USER')).status, 403);
    console.log('PASS: company/customer/document template inheritance, version races, invalid input, cross-firm API/FK isolation and frozen settings in quotes, ABs, invoices and delivery notes.');
    console.log('PASS: real quote -> immutable customer AB -> confirmed full invoice draft; concurrent/repeated requests create one document, no email sent.');
    console.log('PASS: optional customer PO/contact references are frozen, inherited by invoice/API, reject late overrides and participate in idempotency.');
    console.log('PASS: optional position headings and long descriptions survive quote -> frozen AB -> invoice/API/PDF; quote API validates length/control characters and preserves headings on unrelated edits.');
    console.log('PASS: tenant/role isolation, stale quote/version, rounding and communicated tax conflicts; DB snapshot/delete/parent-link guards active.');
    console.log('PASS: saved prices, issuer and customer/billing/delivery addresses remain frozen; previous project invoices and legacy invoice bypass blocked.');
    console.log('PASS: explicit reverse-charge invoice evidence/approval required; PDF API serves both A4 orientations. Service-header lab, not JWT/browser/installer QA.');
  } finally {
    await closeQuoteOutbox?.();
    if (server) await new Promise<void>((done, reject) => server!.close(error => error ? reject(error) : done()));
    await db?.$disconnect(); await direct?.end();
    try { if (created) { assert(/^customer_order_chain_[a-f0-9]{32}$/.test(name)); await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`); assert.equal((await admin.query('SELECT datname FROM pg_database WHERE datname=$1', [name])).rowCount, 0); } }
    finally { await admin.end(); }
  }
  console.log('PASS: owned chain test database removed; existing app databases untouched.');
}
main().catch((error: any) => { const code = typeof error.code === 'string' && /^[A-Z0-9_]{1,20}$/.test(error.code) ? error.code : error instanceof TypeError ? 'TYPE_ERROR' : error?.constructor?.name === 'PrismaClientValidationError' ? 'PRISMA_VALIDATION' : 'CHECK_FAILED'; console.error(`FAIL: customer order chain at ${stage} (${code})`); process.exitCode = 1; });
