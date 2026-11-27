import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import type { Server } from 'node:http';
import { Client } from 'pg';
import { readFile } from 'node:fs/promises';
import { extractStructuredInvoice } from '../services/procurement-service/src/domain/documentInboxExtraction';
import { validateEInvoiceXml } from '../services/procurement-service/src/security/eInvoiceStandardValidator';
import { buildEInvoiceValidationRecord } from '../services/procurement-service/src/domain/documentEInvoiceValidation';

async function main() {
  const uploadMode = process.argv.includes('--upload');
  const structured = uploadMode || process.argv.includes('--structured');
  const originalUrl = process.env.DATABASE_URL;
  const url = new URL(originalUrl ?? '');
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('local_database_required');
  const databaseName = `invoice_adjustment_test_${randomUUID().replaceAll('-', '')}`;
  const admin = new Client({ connectionString: url.toString() });
  const require = createRequire(resolve('package.json'));
  let server: Server | undefined;
  let db: ReturnType<typeof import('../libs/database/src/index')['getPrismaClient']> | undefined;
  let created = false;
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE "${databaseName}"`);
    created = true;
    url.pathname = `/${databaseName}`;
    url.searchParams.set('schema', 'public');
    process.env.DATABASE_URL = url.toString();
    const env = { ...process.env, MIGRATION_BASELINE_MODE: 'fresh' };
    execFileSync(process.execPath, [require.resolve('tsx/cli'), 'scripts/migration-preflight.ts', 'deploy'], { env, stdio: 'pipe' });
    execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy', '--schema', 'prisma/schema.prisma'], { env, stdio: 'pipe' });
    const serviceRequire = createRequire(resolve('services/procurement-service/package.json'));
    db = serviceRequire('@bauplan/database').getPrismaClient();
    const express = serviceRequire('express');
    const { procurementContext } = await import('../services/procurement-service/src/middleware/context');
    const { default: router } = await import('../services/procurement-service/src/routes/procurement');
    const { organizationContext } = await import('../services/invoice-service/src/middleware/organization');
    const { default: invoiceRouter } = await import('../services/invoice-service/src/routes/invoices');
    const app = express();
    app.use(express.json());
    app.use('/procurement', procurementContext, router);
    app.use('/invoices', organizationContext, invoiceRouter);
    server = await new Promise<Server>((done) => { const listener = app.listen(0, '127.0.0.1', () => done(listener)); });
    const address = server.address();
    assert(address && typeof address !== 'string');
    const call = async (path: string, body?: unknown, tenant = 'test-org', role = 'ADMIN') => {
      const response = await fetch(`http://127.0.0.1:${address.port}/procurement${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'content-type': 'application/json', 'x-tenant-id': tenant, 'x-user-id': 'test-user', 'x-role': role },
        body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000),
      });
      return { status: response.status, body: await response.json() as any };
    };
    await db.organization.create({ data: { id: 'test-org', name: 'Synthetic', slug: 'synthetic-adjustments' } });
    await db.procurementImportReceipt.create({ data: { organizationId: 'test-org', schemaVersion: 1, sourceHash: 'test',
      purchaseOrderCount: 0, goodsReceiptCount: 0, supplierInvoiceCount: 0, importedBy: 'test',
      rolloutAuthorizedAt: new Date(), rolloutAuthorizedBy: 'test', rolloutRevision: 1,
      writeAuthorizedAt: new Date(), writeAuthorizedBy: 'test', writeRevision: 1 } });
    await db.businessPartner.create({ data: { id: 'partner', organizationId: 'test-org', number: 'L1', legalName: 'Synthetic Supplier', roles: ['SUPPLIER'], status: 'ACTIVE' } });
    await db.supplier.create({ data: { id: 'supplier', organizationId: 'test-org', businessPartnerId: 'partner', name: 'Synthetic Supplier', code: 'L1' } });
    await db.inventoryItem.create({ data: { id: 'material', organizationId: 'test-org', sku: 'M1', name: 'Profil', category: 'Test', unit: 'C62', unitPrice: 50 } });
    const order = await db.purchaseOrder.create({ data: { id: 'order', organizationId: 'test-org', supplierId: 'supplier', number: 'BE-TEST', status: 'RECEIVED', totalAmount: 100,
      lines: { create: { id: 'order-line', inventoryItemId: 'material', quantity: 2, receivedQuantity: 2, unitPrice: 50, totalPrice: 100 } } } });
    // Seed only the extraction boundary: OCR and PDF validation are separate tests.
    const content = structured ? await readFile('quality/einvoice-corpus/adjusted-api-fixture.xml') : Buffer.from('%PDF-1.4\nSynthetic API fixture, not a rendered invoice');
    let inboxId = 'inbox';
    if (uploadMode) {
      const upload = async () => {
        const response = await fetch(`http://127.0.0.1:${address.port}/procurement/document-inbox`, {
          method: 'POST', headers: { 'content-type': 'application/xml', 'x-file-name': 'synthetic.xml',
            'x-tenant-id': 'test-org', 'x-user-id': 'test-user', 'x-role': 'ADMIN' },
          body: content, signal: AbortSignal.timeout(60000),
        });
        return { status: response.status, body: await response.json() as any };
      };
      const uploaded = await upload();
      assert.equal(uploaded.status, 201, JSON.stringify(uploaded.body));
      inboxId = uploaded.body.data.id;
      assert.equal(uploaded.body.data.status, 'REVIEW_REQUIRED');
      assert.equal(uploaded.body.data.extraction.positions[0].unitPrice, 50);
      assert.equal((await upload()).status, 409);
      const validations = await db.documentInboxEInvoiceValidation.findMany({ where: { documentInboxItemId: inboxId } });
      assert.equal(validations.length, 1);
      assert.equal(validations[0].accepted, true);
      const reprocess = await call(`/document-inbox/${inboxId}/reprocess`, {
        expectedUpdatedAt: uploaded.body.data.updatedAt, reason: 'Synthetic worker regression', confirmation: 'REPROCESS_DOCUMENT_INBOX_ITEM',
      });
      assert.equal(reprocess.status, 202, JSON.stringify(reprocess.body));
      assert.equal(reprocess.body.data.status, 'RECEIVED');
      const { createDocumentExtractionWorker } = await import('../services/procurement-service/src/messaging/documentExtractionWorker');
      const errors: unknown[] = [];
      const worker = createDocumentExtractionWorker({ info: () => undefined, warn: () => undefined, error: (value) => errors.push(value) });
      assert.equal(worker.enabled, true);
      assert.equal(await worker.runOnce(), 1);
      assert.deepEqual(errors, []);
      const processed = await db.documentInboxItem.findUniqueOrThrow({ where: { id: inboxId }, include: { eInvoiceValidations: { orderBy: { sequence: 'asc' } } } });
      assert.equal(processed.status, 'REVIEW_REQUIRED');
      assert.equal(processed.documentType, 'SUPPLIER_INVOICE');
      assert.equal(processed.eInvoiceValidations.length, 2);
      assert.equal(processed.eInvoiceValidations[0].id, validations[0].id);
      assert.equal(processed.eInvoiceValidations[1].accepted, true);
      assert.equal(processed.eInvoiceValidations[1].documentSha256, processed.sha256);
      assert.equal(await worker.runOnce(), 0);
      assert.equal(await db.documentInboxEInvoiceValidation.count(), 2);
      console.log('PASS: actual HTTP XML upload, duplicate detection, reprocess endpoint and extraction worker with appended standard evidence.');
    } else await db.documentInboxItem.create({ data: { id: inboxId, organizationId: 'test-org', status: 'REVIEW_REQUIRED', documentType: 'SUPPLIER_INVOICE',
      fileName: structured ? 'synthetic.xml' : 'synthetic.pdf', mimeType: structured ? 'application/xml' : 'application/pdf', content, byteSize: content.length, sha256: createHash('sha256').update(content).digest('hex'), createdBy: 'test',
      extraction: structured ? JSON.parse(JSON.stringify(extractStructuredInvoice(content))) : { format: 'PDF_TEXT', invoiceNumber: 'RE-TEST', invoiceDate: '2026-09-24', dueDate: '2026-10-24', supplierName: 'Synthetic Supplier', currency: 'EUR',
        netAmount: 99, taxAmount: 18.81, grossAmount: 117.81, taxRate: 19, orderReferences: ['BE-TEST'], missingFields: [], confidence: 1,
        positions: [{ lineNumber: 1, description: 'Profil', quantity: 2, unit: 'C62', unitPrice: 50, netAmount: 99,
          adjustments: [{ kind: 'ALLOWANCE', amount: 2, reason: 'Rabatt' }, { kind: 'CHARGE', amount: 1, reason: 'Zuschlag' }] }] } } });
    const input = { expectedOrderVersions: [{ orderId: order.id, version: order.version }], confirmation: 'CREATE_SUPPLIER_INVOICE_FROM_INBOX' };
    if (structured && !uploadMode) {
      const missing = await call('/document-inbox/inbox/convert-to-supplier-invoice', input);
      assert.equal(missing.status, 409);
      assert.equal(missing.body.error, 'document_inbox_einvoice_validation_missing');
      console.log('Checking real XML with pinned KoSIT validator...');
      const evidence = await validateEInvoiceXml(content);
      assert.equal(evidence.accepted, true, 'Synthetic UBL fixture failed the real standard validator');
      await assert.rejects(db.documentInboxItem.update({ where: { id: 'inbox' }, data: { sha256: '0'.repeat(64) } }), /original is immutable/);
      const otherContent = Buffer.from(content.toString('utf8').replace('<cbc:ID>RE-TEST</cbc:ID>', '<cbc:ID>RE-OTHER</cbc:ID>'));
      assert.notDeepEqual(otherContent, content);
      const otherEvidence = await validateEInvoiceXml(otherContent);
      assert.equal(otherEvidence.accepted, true);
      const wrongRecord = await db.documentInboxEInvoiceValidation.create({ data: { organizationId: 'test-org', documentInboxItemId: 'inbox',
        ...buildEInvoiceValidationRecord(otherEvidence, 1, 'synthetic-api-test-wrong-document') } });
      const mismatched = await call('/document-inbox/inbox/convert-to-supplier-invoice', input);
      assert.equal(mismatched.status, 409);
      assert.equal(mismatched.body.error, 'document_inbox_einvoice_validation_mismatch');
      assert.equal(await db.supplierInvoice.count(), 0);
      await assert.rejects(db.documentInboxEInvoiceValidation.update({ where: { id: wrongRecord.id }, data: { documentSha256: evidence.documentSha256 } }), /evidence is immutable/);
      await db.documentInboxEInvoiceValidation.create({ data: { organizationId: 'test-org', documentInboxItemId: 'inbox',
        ...buildEInvoiceValidationRecord(evidence, 2, 'synthetic-api-test') } });
      assert.equal(await db.documentInboxEInvoiceValidation.count(), 2);
      const extracted = extractStructuredInvoice(content);
      assert.equal(extracted.positions[0].unitPrice, 50);
      assert.equal(extracted.positions[0].priceBasis?.quantity, 100);
      assert.equal(extracted.positions[0].adjustments?.length, 2);
      console.log('PASS: actual UBL extraction, price basis, adjustments, validation evidence and rejection of missing/mismatched evidence.');
    }
    assert.notEqual((await call(`/document-inbox/${inboxId}/convert-to-supplier-invoice`, input, 'foreign-org')).status, 201);
    const converted = await call(`/document-inbox/${inboxId}/convert-to-supplier-invoice`, input);
    assert.equal(converted.status, 201, JSON.stringify(converted.body));
    const invoice = converted.body.data;
    assert.equal(Number(invoice.netAmount), 99);
    const saved = await db.supplierInvoice.findUniqueOrThrow({ where: { id: invoice.id }, include: { lines: { include: { adjustments: true } }, orderAllocations: true } });
    assert.equal(saved.lines[0].adjustments.length, 2);
    assert.equal(Number(saved.lines[0].netAmount), 99);
    assert.equal(Number(saved.orderAllocations[0].allocatedNetAmount), 99);
    assert.equal((await call(`/document-inbox/${inboxId}/convert-to-supplier-invoice`, input)).status, 409);
    const review = await call(`/supplier-invoices/${invoice.id}/review`);
    assert.equal(review.status, 200);
    assert.equal(review.body.data.lines[0].effectiveUnitPrice, 49.5);
    assert.equal(review.body.data.financialConsistency.totalsMatch, true);
    const approved = await call(`/supplier-invoices/${invoice.id}/approve`, { expectedVersion: invoice.version });
    assert.equal(approved.status, 200, JSON.stringify(approved.body));
    await db.supplierInvoiceLine.update({ where: { id: saved.lines[0].id }, data: { netAmount: 100 } });
    const blocked = await call(`/supplier-invoices/${invoice.id}/pay`, { expectedVersion: approved.body.data.version });
    assert.equal(blocked.status, 409);
    assert.equal(blocked.body.error, 'invoice_match_unreliable');
    await db.supplierInvoiceLine.update({ where: { id: saved.lines[0].id }, data: { netAmount: 99 } });
    const paid = await call(`/supplier-invoices/${invoice.id}/pay`, { expectedVersion: approved.body.data.version });
    assert.equal(paid.status, 200, JSON.stringify(paid.body));
    assert.equal(paid.body.data.status, 'PAID');
    assert.equal(await db.supplierInvoice.count(), 1);
    console.log('PASS: inbox conversion, persisted adjustments, order allocation, review, approval, duplicate/tenant protection and payment consistency via HTTP.');

    await db.user.create({ data: { email: 'invoice-review@example.test', supabaseId: 'test-user', organizationId: 'test-org', role: 'ADMIN', firstName: 'Mara', lastName: 'Test' } });
    await db.purchaseOrder.create({ data: { id: 'previous-order', organizationId: 'test-org', supplierId: 'supplier', number: 'BE-ALT',
      status: 'RECEIVED', totalAmount: 440, lines: { create: { id: 'previous-line', inventoryItemId: 'material', quantity: 10, receivedQuantity: 10,
        unitPrice: 44, totalPrice: 440 } } } });
    for (const [daysAgo, price] of [[42, 44], [57, 55], [0, 60]]) {
      const date = new Date(saved.invoiceDate);
      date.setUTCDate(date.getUTCDate() - daysAgo);
      const original = Buffer.from(`%PDF-1.4\nSynthetic price history fixture ${daysAgo}`);
      await db.supplierInvoice.create({ data: { id: `price-history-${daysAgo}`, number: `ER-ALT-${daysAgo}`, invoiceNumber: `RE-ALT-${daysAgo}`, invoiceDate: date, dueDate: date,
        organizationId: 'test-org', supplierId: 'supplier', purchaseOrderId: 'previous-order', status: 'APPROVED',
        matchStatus: 'MATCHED', approvedBy: 'test-user', approvedAt: date, netAmount: price * 10,
        lines: { create: { purchaseOrderLineId: 'previous-line', description: 'Profil', unit: 'Stück', quantity: 10,
          unitPrice: price, netAmount: price * 10, priceDeviationPercent: 0 } },
        originalDocument: { create: { fileName: 'previous.pdf', mimeType: 'application/pdf', createdBy: 'test-user',
          byteSize: original.length, content: original, sha256: createHash('sha256').update(original).digest('hex') } },
      } });
    }
    const historicalReview = await call(`/supplier-invoices/${invoice.id}/review`);
    assert.equal(historicalReview.status, 200, JSON.stringify(historicalReview.body));
    assert.deepEqual(historicalReview.body.data.priceHistory, { lookbackDays: 56, unavailable: false,
      impact: { comparedPositions: 1, extraNet: '11.00', savingsNet: '0.00' } });
    const expectedOriginal = Buffer.from('%PDF-1.4\nSynthetic price history fixture 42');
    assert.deepEqual(historicalReview.body.data.lines[0].recentPrice, { state: 'compared', invoiceNumber: 'RE-ALT-42',
      invoiceDate: new Date(+saved.invoiceDate - 42 * 86400000).toISOString().slice(0, 10), previousUnitNet: '44.0000', currentUnitNet: '49.5000',
      original: { invoiceId: 'price-history-42', fileName: 'previous.pdf', mimeType: 'application/pdf', byteSize: expectedOriginal.length,
        sha256: createHash('sha256').update(expectedOriginal).digest('hex') },
      previousQuantity: '10', quantityDiffers: true, direction: 'increased', changePercent: 12.5, netImpact: '11.00' });
    const limitedReview = await call(`/supplier-invoices/${invoice.id}/review`, undefined, 'test-org', 'USER');
    assert.equal(limitedReview.status, 200);
    assert.equal(limitedReview.body.data.priceHistory, undefined);
    assert.equal(limitedReview.body.data.lines[0].recentPrice, undefined);
    assert.equal((await call(`/supplier-invoices/${invoice.id}/review`, undefined, 'foreign-org')).status, 404);
    const getOriginal = (tenant: string) => fetch(`http://127.0.0.1:${address.port}/procurement/supplier-invoices/price-history-42/original`, {
      headers: { 'x-tenant-id': tenant, 'x-user-id': 'test-user', 'x-role': 'ADMIN' }, signal: AbortSignal.timeout(15000),
    });
    const originalResponse = await getOriginal('test-org');
    assert.equal(originalResponse.status, 200);
    assert.equal(originalResponse.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(Buffer.from(await originalResponse.arrayBuffer()), expectedOriginal);
    assert.equal((await getOriginal('foreign-org')).status, 404);
    console.log('PASS: same-supplier historical invoice price, period, exact price and permissions via HTTP.');

    const invoiceLineId = saved.lines[0].id;
    const clarificationPath = `/supplier-invoices/${invoice.id}/price-clarifications/${invoiceLineId}`;
    const draft = { expectedVersion: paid.body.data.version, expectedClarificationId: null, status: 'OPEN', note: 'Staffelpreis beim Lieferanten erfragen.' };
    assert.equal((await call(clarificationPath, draft, 'test-org', 'USER')).status, 403);
    assert.equal((await call(clarificationPath, { ...draft, note: '   ' })).status, 400);
    assert.equal((await call(`/supplier-invoices/price-history-42/price-clarifications/${invoiceLineId}`, draft)).status, 404);
    const concurrent = await Promise.all([call(clarificationPath, draft), call(clarificationPath, draft)]);
    assert.deepEqual(concurrent.map(response => response.status).sort(), [201, 409]);
    const note = concurrent.find(response => response.status === 201)!.body.data;
    const openOverview = await call('/overview');
    assert.equal(openOverview.body.data.supplierInvoices.find((item: { id: string }) => item.id === invoice.id).openPriceClarifications, 1);
    const teamOverview = await call('/overview', undefined, 'test-org', 'USER');
    assert.equal(teamOverview.body.data.supplierInvoices.find((item: { id: string }) => item.id === invoice.id).openPriceClarifications, undefined);
    const reopenedReview = await call(`/supplier-invoices/${invoice.id}/review`);
    assert.deepEqual(reopenedReview.body.data.lines[0].priceClarification, note);
    assert.equal(note.actorName, 'Mara Test');
    assert.equal(reopenedReview.body.data.invoiceStatus, 'PAID');
    assert.equal(reopenedReview.body.data.invoiceVersion, draft.expectedVersion);
    const teamReview = await call(`/supplier-invoices/${invoice.id}/review`, undefined, 'test-org', 'USER');
    assert.equal(teamReview.body.data.priceClarificationsAvailable, undefined);
    assert.equal(teamReview.body.data.lines[0].priceClarification, undefined);
    const resolved = await call(clarificationPath, { ...draft, expectedClarificationId: note.id, status: 'RESOLVED', note: 'Staffelpreis vom Einkauf bestätigt.' });
    assert.equal(resolved.status, 201, JSON.stringify(resolved.body));
    assert.equal((await call('/overview')).body.data.supplierInvoices.find((item: { id: string }) => item.id === invoice.id).openPriceClarifications, 0);
    assert.equal((await call(`/supplier-invoices/${invoice.id}/review`)).body.data.lines[0].priceClarification.status, 'RESOLVED');
    const history = await call(`/supplier-invoices/${invoice.id}/history`);
    const clarificationEvents = history.body.data.entries.filter((event: { action: string }) => event.action === 'SUPPLIER_INVOICE_PRICE_CLARIFICATION');
    assert.deepEqual(clarificationEvents.map((event: { priceClarificationStatus: string }) => event.priceClarificationStatus), ['RESOLVED', 'OPEN']);
    assert.deepEqual(clarificationEvents.map((event: { reason: string }) => event.reason), ['Staffelpreis vom Einkauf bestätigt.', draft.note]);
    console.log('PASS: persisted price clarification, concurrent write protection, role checks and invoice history via HTTP.');

    await db.organization.create({ data: { id: 'foreign-org', name: 'Synthetic foreign', slug: 'synthetic-foreign-search' } });
    for (const [organizationId, suffix] of [['test-org', 'a'], ['foreign-org', 'b']]) {
      await db.businessPartner.create({ data: { id: `customer-${suffix}`, organizationId, number: `K-${suffix}`,
        legalName: 'Suchlabor Metallbau', roles: ['CUSTOMER'] } });
      await db.project.create({ data: { id: `project-${suffix}`, number: `BV-SUCH-${suffix}`, organizationId,
        customerId: `customer-${suffix}`, name: 'Suchlabor Werkhalle' } });
      await db.invoice.create({ data: { id: `customer-invoice-${suffix}`, number: `RE-SUCH-${suffix}`,
        organizationId, customerId: `customer-${suffix}`, projectId: `project-${suffix}`, issueDate: new Date('2026-11-01'), dueDate: new Date('2026-12-01') } });
    }
    const invoiceSearch = async (tenant: string, query: string) => {
      const response = await fetch(`http://127.0.0.1:${address.port}/invoices/search-suggestions?q=${encodeURIComponent(query)}`,
        { headers: { 'x-tenant-id': tenant, 'x-user-id': 'test-user', 'x-role': 'USER' }, signal: AbortSignal.timeout(15000) });
      return { status: response.status, body: await response.json() as any };
    };
    const found = await invoiceSearch('test-org', 'Suchlabor');
    assert.equal(found.status, 200);
    assert.deepEqual(found.body.data.map((item: { number: string }) => item.number), ['RE-SUCH-a']);
    assert.deepEqual((await invoiceSearch('foreign-org', 'Suchlabor')).body.data.map((item: { number: string }) => item.number), ['RE-SUCH-b']);
    assert.deepEqual((await invoiceSearch('test-org', '%')).status, 400);
    assert.deepEqual((await invoiceSearch('test-org', '%%')).body.data, []);
    console.log('PASS: bounded invoice suggestions and company separation via HTTP.');
  } finally {
    if (server) await new Promise<void>((done, reject) => server!.close((error) => error ? reject(error) : done()));
    await db?.$disconnect();
    if (originalUrl === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = originalUrl;
    if (created && /^invoice_adjustment_test_[a-f0-9]{32}$/.test(databaseName)) {
      await admin.query(`DROP DATABASE "${databaseName}" WITH (FORCE)`);
      console.log('Removed only the newly created synthetic test database.');
    }
    await admin.end();
  }
}
void main().catch((error) => {
  const message = error instanceof Error ? error.message : 'Adjusted invoice API test failed';
  console.error(message.replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, '[database-url-redacted]'));
  process.exitCode = 1;
});
