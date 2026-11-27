import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import PDFDocument from 'pdfkit';

/** Only called by the fresh loopback auth laboratory. Never reads a hosted env file. */
export async function rehearseSupplierOrderDocuments({ db, base, managerToken, provider, publicAuth, users }: { db: any; base: string; managerToken: string; provider: any; publicAuth: any; users: string[] }) {
  async function actor(role: string, organizationId: string) {
    const email = `supplier-document-${randomUUID()}@example.test`; const password = `Test-${randomUUID()}!`;
    const created = await provider.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { organization_id: organizationId, role } });
    assert(!created.error && created.data.user); users.push(created.data.user.id);
    await db.user.create({ data: { email, supabaseId: created.data.user.id, organizationId, role, status: 'ACTIVE' } });
    const signed = await publicAuth.auth.signInWithPassword({ email, password }); assert(!signed.error && signed.data.session);
    return signed.data.session.access_token as string;
  }
  const user = await actor('USER', 'company-a'); const other = await actor('MANAGER', 'company-b');
  async function request(path: string, method = 'GET', body?: unknown, token = managerToken, pdf?: Buffer) {
    const result = await fetch(base + '/api/procurement' + path, { method, headers: {
      authorization: `Bearer ${token}`, 'content-type': pdf ? 'application/pdf' : 'application/json', 'x-file-name': 'Laborbeleg.pdf',
      'x-tenant-id': 'company-b', 'x-role': 'ADMIN', 'x-user-id': 'forged',
    }, body: pdf ? new Uint8Array(pdf) : body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(60000) });
    return { status: result.status, body: result.headers.get('content-type')?.includes('application/json') ? await result.json() as any : null,
      original: result.headers.get('content-type')?.includes('application/pdf') ? Buffer.from(await result.arrayBuffer()) : null };
  }
  const pdf = (text: string) => new Promise<Buffer>(resolve => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 }); const chunks: Buffer[] = [];
    doc.on('data', chunk => chunks.push(chunk)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.fontSize(10).text(text); doc.end();
  });
  const orderText = ['Bestellung', 'Bestellnummer: BE-DOK-1', 'Datum: 04.10.2026', 'Lieferant: Synthetic Supplier', 'Liefertermin: 15.10.2026', 'Währung: EUR',
    'Pos. Bezeichnung Menge Einheit Einzelpreis Gesamtpreis', '1 Profil 100,00 Stk. 20,00 2000,00', 'Nettobetrag: 2000,00 EUR'].join('\n');
  const orderOriginal = await pdf(orderText);
  await db.organization.update({ where: { id: 'company-a' }, data: { onboardingCompletedAt: new Date(), street: 'Laborstraße 1', postalCode: '34117', city: 'Kassel', countryCode: 'DE', taxNumber: 'LAB-ONLY' } });
  await db.inventoryItem.create({ data: { id: 'supplier-doc-material', organizationId: 'company-a', sku: 'DOC-P', name: 'Profil', category: 'Test', unit: 'Stk.', unitPrice: 999 } });
  await db.businessPartner.create({ data: { id: 'supplier-doc-customer', organizationId: 'company-a', number: 'K-DOC', legalName: 'Laborbauherr', roles: ['CUSTOMER'] } });
  await db.project.create({ data: { id: 'supplier-doc-project', organizationId: 'company-a', number: 'P-DOC', name: 'Laborbauvorhaben', customerId: 'supplier-doc-customer' } });
  const uploaded = await request('/document-inbox', 'POST', undefined, managerToken, orderOriginal); assert.equal(uploaded.status, 201);
  const itemId = uploaded.body.data.id; const path = `/document-inbox/${itemId}`;
  assert.equal((await request('/document-inbox', 'POST', undefined, managerToken, orderOriginal)).status, 409);
  assert.equal((await request(`${path}/order-document-review`, 'GET', undefined, other)).status, 404);
  const review = await request(`${path}/order-document-review`); assert.equal(review.status, 200); assert.equal(review.body.data.extraction.kind, 'PURCHASE_ORDER');
  assert.equal((await request(`${path}/order-document-review`, 'GET', undefined, user)).body.data.bookingEnabled, false);
  const input = { supplierId: 'supplier-company-a', projectId: 'supplier-doc-project', currency: 'EUR', expectedDate: '2026-10-15',
    sourceDocument: { itemId, expectedSha256: review.body.data.sha256, expectedExtractionHash: review.body.data.extractionHash, confirmation: 'IMPORT_PURCHASE_ORDER_DOCUMENT' },
    lines: [{ inventoryItemId: 'supplier-doc-material', quantity: 100, unitPrice: 20 }] };
  assert.equal((await request('/orders', 'POST', input, user)).status, 403);
  assert.equal((await request('/orders', 'POST', { ...input, lines: [{ ...input.lines[0], unitPrice: 999 }] })).status, 409);
  assert.equal((await request('/orders', 'POST', { ...input, sourceDocument: { ...input.sourceDocument, expectedSha256: 'forged' } })).status, 409);
  assert.equal(await db.purchaseOrder.count({ where: { number: 'BE-DOK-1' } }), 0);
  // An incomplete migration must fail closed, even through a direct POST.
  await db.$executeRawUnsafe('ALTER TABLE "DocumentInboxItem" DISABLE TRIGGER "DocumentInboxItem_supplier_order_evidence"');
  try {
    const unavailable = (await request(`${path}/order-document-review`)).body.data;
    assert.equal(unavailable.schemaReady, false); assert.equal(unavailable.bookingEnabled, false);
    assert.equal((await request('/orders', 'POST', input)).status, 503);
    assert.equal(await db.purchaseOrder.count({ where: { number: 'BE-DOK-1' } }), 0);
    assert.equal((await db.documentInboxItem.findUnique({ where: { id: itemId } })).linkedEntityId, null);
  } finally { await db.$executeRawUnsafe('ALTER TABLE "DocumentInboxItem" ENABLE TRIGGER "DocumentInboxItem_supplier_order_evidence"'); }
  const imported = await request('/orders', 'POST', input); assert.equal(imported.status, 201);
  const orderId = imported.body.data.id; assert.equal(imported.body.data.number, 'BE-DOK-1'); assert.equal(imported.body.data.status, 'PENDING_APPROVAL');
  assert.equal(Number(imported.body.data.totalAmount), 2000); assert.equal(imported.body.data.projectId, 'supplier-doc-project');
  assert.equal((await request('/orders', 'POST', input)).status, 409); assert.equal(await db.purchaseOrder.count({ where: { number: 'BE-DOK-1' } }), 1);
  assert.equal((await db.documentInboxItem.findUnique({ where: { id: itemId } })).linkedEntityId, orderId);
  assert.equal(await db.purchaseOrderDispatch.count({ where: { purchaseOrderId: orderId } }), 0);
  const approved = await request(`/orders/${orderId}/approve`, 'POST', { expectedVersion: 1 }); assert.equal(approved.status, 200);
  const dispatched = await request(`/orders/${orderId}/dispatches`, 'POST', { expectedOrderVersion: 2, channel: 'PORTAL', recipient: 'Labor-Lieferantenportal', orientation: 'portrait', confirmation: 'RECORD_ORDER_DISPATCH' });
  assert.equal(dispatched.status, 201);
  const abText = orderText.replace('Bestellung\n', 'Auftragsbestätigung\nAB-Nummer: AB-DOK-1\n').replace('15.10.2026', '20.10.2026');
  const uploadAB = await request('/document-inbox', 'POST', undefined, managerToken, await pdf(abText)); assert.equal(uploadAB.status, 201);
  const abPath = `/document-inbox/${uploadAB.body.data.id}`;
  const abReview = await request(`${abPath}/order-document-review`); assert.equal(abReview.status, 200);
  assert.equal(abReview.body.data.proposal.decision, 'READY_FOR_CONFIRMATION'); assert.equal(abReview.body.data.proposal.status, 'DEVIATION');
  const abInput = { orderId, dispatchId: dispatched.body.data.id, expectedOrderVersion: 2, expectedSha256: abReview.body.data.sha256,
    expectedExtractionHash: abReview.body.data.extractionHash, confirmation: 'IMPORT_SUPPLIER_CONFIRMATION_DOCUMENT' };
  assert.equal((await request(`${abPath}/convert-to-supplier-confirmation`, 'POST', abInput, user)).status, 403);
  assert.equal((await request(`${abPath}/convert-to-supplier-confirmation`, 'POST', abInput, other)).status, 404);
  assert.equal((await request(`${abPath}/convert-to-supplier-confirmation`, 'POST', { ...abInput, expectedOrderVersion: 1 })).status, 409);
  assert.equal((await request(`${abPath}/convert-to-supplier-confirmation`, 'POST', { ...abInput, expectedExtractionHash: 'forged' })).status, 409);
  assert.equal((await request(`${abPath}/convert-to-supplier-confirmation`, 'POST', { ...abInput, confirmation: 'AUTO_ACCEPT' })).status, 400);
  await db.$executeRawUnsafe('ALTER TABLE "SupplierOrderConfirmation" DISABLE TRIGGER "SupplierOrderConfirmation_document_evidence"');
  try {
    assert.equal((await request(`${abPath}/order-document-review`)).body.data.schemaReady, false);
    assert.equal((await request(`${abPath}/convert-to-supplier-confirmation`, 'POST', abInput)).status, 503);
    assert.equal((await db.purchaseOrder.findUnique({ where: { id: orderId } })).version, 2);
    assert.equal(await db.supplierOrderConfirmation.count({ where: { purchaseOrderId: orderId } }), 0);
  } finally { await db.$executeRawUnsafe('ALTER TABLE "SupplierOrderConfirmation" ENABLE TRIGGER "SupplierOrderConfirmation_document_evidence"'); }
  const saved = await request(`${abPath}/convert-to-supplier-confirmation`, 'POST', abInput); assert.equal(saved.status, 201);
  assert.equal(saved.body.data.status, 'DEVIATION'); assert.equal(saved.body.data.confirmedExpectedDate.slice(0, 10), '2026-10-20');
  assert.equal((await request(`${abPath}/convert-to-supplier-confirmation`, 'POST', abInput)).status, 409);
  let persisted = await db.purchaseOrder.findUnique({ where: { id: orderId }, include: { lines: true } });
  assert.equal(persisted.version, 3); assert.equal(persisted.expectedDate.toISOString().slice(0, 10), '2026-10-15'); assert.equal(Number(persisted.lines[0].receivedQuantity), 0);
  const overview = await request('/overview'); const serverOrder = overview.body.data.purchaseOrders.find((order: any) => order.id === orderId);
  assert.equal(serverOrder.projectName, 'Laborbauvorhaben'); assert.equal(serverOrder.projectNumber, 'P-DOC');
  const confirmation = serverOrder.dispatches[0].confirmations[0];
  assert.equal(confirmation.appliesToCurrentOrder, true); assert.equal(confirmation.confirmedLines[0].quantity, 100);
  assert.equal(confirmation.sourceDocument.id, uploadAB.body.data.id); assert(!('snapshot' in serverOrder.dispatches[0]));
  assert.deepEqual((await request(`${path}/original`)).original, orderOriginal);
  assert.equal((await request(`${abPath}/original`, 'GET', undefined, other)).status, 404);
  const receipt = await request(`/orders/${orderId}/goods-receipts`, 'POST', { expectedVersion: 3, supplierDeliveryNoteNumber: 'LS-DOK-1', lines: [{ purchaseOrderLineId: persisted.lines[0].id, quantity: 60 }] });
  assert.equal(receipt.status, 201);
  persisted = await db.purchaseOrder.findUnique({ where: { id: orderId }, include: { lines: true } }); assert.equal(Number(persisted.lines[0].receivedQuantity), 60); assert.equal(persisted.status, 'PARTIALLY_RECEIVED');
  const afterReceipt = (await request('/overview')).body.data.purchaseOrders.find((order: any) => order.id === orderId);
  assert.equal(afterReceipt.dispatches[0].confirmations[0].appliesToCurrentOrder, true); assert.equal(Number(afterReceipt.lines[0].quantity) - Number(afterReceipt.lines[0].receivedQuantity), 40);
  // Originals, extracted confirmation lines and their linked targets remain immutable.
  await assert.rejects(db.documentInboxItem.update({ where: { id: uploadAB.body.data.id }, data: { extraction: {} } }));
  await assert.rejects(db.documentInboxItem.delete({ where: { id: uploadAB.body.data.id } }));
  await assert.rejects(db.supplierOrderConfirmation.update({ where: { id: saved.body.data.id }, data: { confirmedTotalAmount: 0 } }));
  await assert.rejects(db.purchaseOrder.delete({ where: { id: orderId } }));
  const unknown = await request('/document-inbox', 'POST', undefined, managerToken, await pdf(abText.replace('AB-DOK-1', 'AB-DOK-BAD').replace('20.10.2026', 'KW 42/2026')));
  assert.equal(unknown.status, 201); const unknownPath = `/document-inbox/${unknown.body.data.id}`;
  const unknownReview = (await request(`${unknownPath}/order-document-review`)).body.data; assert.equal(unknownReview.proposal.decision, 'REVIEW_REQUIRED');
  assert.equal((await request(`${unknownPath}/convert-to-supplier-confirmation`, 'POST', { ...abInput, expectedOrderVersion: persisted.version, expectedSha256: unknownReview.sha256, expectedExtractionHash: unknownReview.extractionHash })).status, 409);
  const concurrent = await request('/document-inbox', 'POST', undefined, managerToken, await pdf(abText.replace('AB-DOK-1', 'AB-DOK-2')));
  const concurrentPath = `/document-inbox/${concurrent.body.data.id}`; const concurrentReview = (await request(`${concurrentPath}/order-document-review`)).body.data;
  assert.equal(concurrentReview.proposal.decision, 'READY_FOR_CONFIRMATION');
  const concurrentInput = { ...abInput, expectedOrderVersion: persisted.version, expectedSha256: concurrentReview.sha256, expectedExtractionHash: concurrentReview.extractionHash };
  const results = await Promise.all([request(`${concurrentPath}/convert-to-supplier-confirmation`, 'POST', concurrentInput), request(`${concurrentPath}/convert-to-supplier-confirmation`, 'POST', concurrentInput)]);
  assert.deepEqual(results.map(result => result.status).sort(), [201, 409]);
  assert.equal(await db.supplierOrderConfirmation.count({ where: { confirmationNumber: 'AB-DOK-2' } }), 1);
  const currentVersion = (await db.purchaseOrder.findUnique({ where: { id: orderId } })).version;
  // A different file with an already recorded confirmation number must not leave a version increment.
  const duplicateAB = await request('/document-inbox', 'POST', undefined, managerToken, await pdf(abText.replace('Datum: 04.10.2026', 'Datum: 05.10.2026')));
  assert.equal(duplicateAB.status, 201);
  const duplicatePath = `/document-inbox/${duplicateAB.body.data.id}`;
  const duplicateReview = (await request(`${duplicatePath}/order-document-review`)).body.data;
  assert.equal((await request(`${duplicatePath}/convert-to-supplier-confirmation`, 'POST', { ...abInput, expectedOrderVersion: currentVersion,
    expectedSha256: duplicateReview.sha256, expectedExtractionHash: duplicateReview.extractionHash })).status, 409);
  assert.equal((await db.purchaseOrder.findUnique({ where: { id: orderId } })).version, currentVersion);
  assert.equal((await db.documentInboxItem.findUnique({ where: { id: duplicateAB.body.data.id } })).linkedEntityId, null);
  // Force a deferred database failure. Neither the API nor Prisma may report a successful partial write.
  const rollbackAB = await request('/document-inbox', 'POST', undefined, managerToken, await pdf(abText.replace('AB-DOK-1', 'AB-DOK-ROLLBACK')));
  assert.equal(rollbackAB.status, 201);
  const rollbackPath = `/document-inbox/${rollbackAB.body.data.id}`;
  const rollbackReview = (await request(`${rollbackPath}/order-document-review`)).body.data;
  await db.$executeRawUnsafe(`CREATE FUNCTION supplier_lab_reject_confirmation() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'synthetic deferred failure'; END; $$ LANGUAGE plpgsql`);
  await db.$executeRawUnsafe(`CREATE CONSTRAINT TRIGGER "SupplierOrderConfirmation_lab_rollback" AFTER INSERT ON "SupplierOrderConfirmation"
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW."confirmationNumber" = 'AB-DOK-ROLLBACK') EXECUTE FUNCTION supplier_lab_reject_confirmation()`);
  try {
    const failed = await request(`${rollbackPath}/convert-to-supplier-confirmation`, 'POST', { ...abInput, expectedOrderVersion: currentVersion,
      expectedSha256: rollbackReview.sha256, expectedExtractionHash: rollbackReview.extractionHash });
    assert.equal(failed.status, 500); assert.deepEqual(failed.body, { error: 'procurement_storage_failed' });
    assert.equal(await db.supplierOrderConfirmation.count({ where: { confirmationNumber: 'AB-DOK-ROLLBACK' } }), 0);
    assert.equal((await db.purchaseOrder.findUnique({ where: { id: orderId } })).version, currentVersion);
    assert.equal((await db.documentInboxItem.findUnique({ where: { id: rollbackAB.body.data.id } })).linkedEntityId, null);
  } finally {
    await db.$executeRawUnsafe('DROP TRIGGER "SupplierOrderConfirmation_lab_rollback" ON "SupplierOrderConfirmation"');
    await db.$executeRawUnsafe('DROP FUNCTION supplier_lab_reject_confirmation()');
  }
  // Exercise the actual worker classification, not just the pure text parser.
  const workerUpload = await request('/document-inbox', 'POST', undefined, managerToken, await pdf(abText.replace('AB-DOK-1', 'AB-WORKER')));
  const { createDocumentExtractionWorker } = await import('../services/procurement-service/src/messaging/documentExtractionWorker');
  const worker = createDocumentExtractionWorker({ info() {}, warn() {}, error() {} });
  for (let count = 0; count < 8; count++) { await worker.runOnce(); if ((await db.documentInboxItem.findUnique({ where: { id: workerUpload.body.data.id } })).documentType) break; }
  const workerItem = await db.documentInboxItem.findUnique({ where: { id: workerUpload.body.data.id } }); assert.equal(workerItem.documentType, 'SUPPLIER_ORDER_CONFIRMATION'); assert.equal(workerItem.status, 'REVIEW_REQUIRED');
  assert.equal(await db.supplierInvoice.count(), 0); assert.equal(await db.supplierOrderConfirmation.count({ where: { organizationId: 'company-b' } }), 0);
  console.log('Supplier document laboratory passed: real PDF import, AB deviations, source evidence, partial receipt/rest quantity, tenant/role isolation, hashes, stale versions, concurrency, immutability, migration readiness and deferred-write rollback.');
  if (process.argv.includes('--project-costs')) {
    const { rehearseProjectCosts } = await import('./rehearse-project-costs');
    await rehearseProjectCosts({ db, request, pdf, managerToken, userToken: user, otherToken: other, orderId });
  }
  if (process.argv.includes('--project-labor')) {
    const { rehearseProjectLabor } = await import('./rehearse-project-labor');
    await rehearseProjectLabor({ db, base, managerToken, userToken: user, otherToken: other });
  }
  if (process.argv.includes('--agenda')) {
    const { rehearsePersonalAgenda } = await import('./rehearse-personal-agenda');
    await rehearsePersonalAgenda({ db, base, managerToken, userToken: user, otherToken: other });
  }
}

/** Explicit UI opt-in; only fresh local databases and generated digital PDFs. */
export async function rehearseSupplierOrderDocumentsUi({ page, expect, db, root, desktop, base, token, submit }: any) {
  const [database] = await db.$queryRawUnsafe('SELECT current_database() AS name'); assert.match(database.name, /^auth_gateway_test_[a-f0-9]{32}$/);
  assert.equal(new URL(base).hostname, '127.0.0.1');
  const directory = resolve(root, 'tmp/order-document-review', desktop ? 'desktop' : 'browser'); await mkdir(directory, { recursive: true });
  const commercialSnapshot = async () => JSON.stringify(await Promise.all([
    db.purchaseOrder.findMany({ orderBy: { id: 'asc' }, select: { id: true, status: true, version: true, updatedAt: true, currency: true, totalAmount: true, expectedDate: true, lines: { orderBy: { id: 'asc' }, select: { id: true, quantity: true, unitPrice: true, receivedQuantity: true } } } }),
    db.supplierOrderConfirmation.findMany({ orderBy: { id: 'asc' }, select: { id: true, status: true, confirmedTotalAmount: true, confirmedExpectedDate: true } }),
    db.goodsReceipt.count(), db.supplierInvoice.count(), db.procurementAuditEvent.count(),
  ]));
  const request = async (path: string, body?: unknown) => {
    const reply = await fetch(`${base}/api/procurement${path}`, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: reply.status, data: (await reply.json()).data };
  };
  const pdf = (text: string) => new Promise<Buffer>((done, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 }); const chunks: Buffer[] = [];
    doc.on('data', chunk => chunks.push(chunk)); doc.on('error', reject); doc.on('end', () => done(Buffer.concat(chunks))); doc.fontSize(10).text(text); doc.end();
  });
  const open = async (name: string, text: string) => {
    const original = await pdf(text);
    const uploaded = page.waitForResponse((reply: any) => new URL(reply.url()).pathname === '/api/procurement/document-inbox' && reply.request().method() === 'POST');
    await page.getByLabel('Datei in den zentralen Dokumenteneingang hochladen').setInputFiles({ name, mimeType: 'application/pdf', buffer: original });
    const upload = await uploaded; assert.equal(upload.status(), 201); const id = (await upload.json()).data.id;
    const card = page.getByRole('article', { name: `Dokument ${name}`, exact: true });
    const button = card.getByRole('button', { name: /^(Bestellung prüfen|Lieferanten-AB prüfen|Bestellung \/ Lieferanten-AB prüfen)$/ });
    await expect(card).toBeVisible(); if (!await button.isVisible()) await card.locator('summary').first().click();
    const before = await commercialSnapshot(), mutations: string[] = [];
    const listener = (value: any) => { if (new URL(value.url()).pathname.startsWith('/api/procurement/') && !['GET', 'HEAD', 'OPTIONS'].includes(value.method())) mutations.push(value.method()); };
    page.on('request', listener);
    try {
      const reviewed = page.waitForResponse((reply: any) => new URL(reply.url()).pathname === `/api/procurement/document-inbox/${id}/order-document-review`);
      await button.click(); const reply = await reviewed; assert.equal(reply.status(), 200); const review = (await reply.json()).data;
      const dialog = page.getByRole('dialog'); await expect(dialog.getByRole('region', { name: 'Erkannte Bestellbelegdaten' })).toBeVisible();
      assert.equal(review.itemId, id); assert.equal(review.sha256, createHash('sha256').update(original).digest('hex'));
      assert.equal(await commercialSnapshot(), before, 'Reading an order document must not alter business records'); assert.deepEqual(mutations, []);
      return { id, original, review, dialog };
    } finally { page.off('request', listener); }
  };
  const inspect = async (dialog: any, name: string) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    for (const width of [540, 900]) {
      const box = await dialog.boundingBox(), grip = await dialog.locator('[data-resize-direction="e"]').boundingBox(); assert(box && grip);
      await page.mouse.move(grip.x + 3, grip.y + 20); await page.mouse.down(); await page.mouse.move(grip.x + 3 + width - box.width, grip.y + 20); await page.mouse.up();
      await expect.poll(async () => Math.round((await dialog.boundingBox())!.width)).toBe(width);
      const fields = await dialog.getByRole('region', { name: 'Erkannte Bestellbelegdaten' }).locator('dl > div').evaluateAll((nodes: HTMLElement[]) => nodes.slice(0, 2).map(node => ({ x: node.getBoundingClientRect().x, y: node.getBoundingClientRect().y })));
      assert(width < 640 ? Math.abs(fields[0].x - fields[1].x) <= 1 && fields[1].y > fields[0].y : fields[1].x > fields[0].x && Math.abs(fields[0].y - fields[1].y) <= 1, 'Order metadata must reflow by its own window width');
      await page.screenshot({ path: resolve(directory, `${name}-window-${width}.png`) });
    }
    await dialog.getByRole('button', { name: 'Größe an Inhalt anpassen', exact: true }).click();
    for (const width of [390, 320, 1440]) {
      await page.setViewportSize({ width, height: width < 640 ? 844 : 1000 });
      await expect.poll(async () => dialog.evaluate((node: HTMLElement) => node.getBoundingClientRect().left >= -1 && node.getBoundingClientRect().right <= innerWidth + 1)).toBe(true);
      assert(await dialog.evaluate((node: HTMLElement) => {
        const body = node.querySelector('[data-dialog-body]')!;
        return body.scrollWidth <= body.clientWidth + 1 && Array.from(node.querySelectorAll('button,input,select,section,dl')).filter(element => element.getClientRects().length > 0).every(element => element.getBoundingClientRect().left >= -1 && element.getBoundingClientRect().right <= innerWidth + 1)
          && Array.from(node.querySelectorAll('button')).filter(element => element.textContent === 'Schließen' || /übernehmen$/.test(element.textContent || '')).every(element => !body.contains(element) && element.getBoundingClientRect().bottom <= innerHeight + 1);
      }), 'Order window, controls and fixed footer must fit');
      await page.screenshot({ path: resolve(directory, `${name}-${width}.png`) });
      await dialog.getByRole('region', { name: /^Position 1:/ }).scrollIntoViewIfNeeded(); await page.screenshot({ path: resolve(directory, `${name}-position-${width}.png`) });
      await dialog.locator('[data-dialog-body]').evaluate((node: HTMLElement) => { node.scrollTop = 0; });
    }
  };
  const preserveClose = async (dialog: any) => {
    const prompt = new Promise<void>(done => page.once('dialog', async (event: any) => { await event.dismiss(); done(); }));
    await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await prompt; await expect(dialog).toBeVisible();
  };
  try {
    const orderText = ['Bestellung', 'Bestellnummer: BE-UI-1', 'Datum: 04.10.2026', 'Lieferant: Synthetic Supplier', 'Liefertermin: 15.10.2026', 'Währung: EUR', 'Pos. Bezeichnung Menge Einheit Einzelpreis Gesamtpreis', '1 Profil 100,00 Stk. 20,00 2000,00', 'Nettosumme: 2000,00 EUR'].join('\n');
    const order = await open('UI-Bestellung.pdf', orderText); await expect(order.dialog.getByRole('button', { name: 'Bestellung zur Freigabe übernehmen' })).toBeVisible();
    const beforeInspect = await commercialSnapshot(); await inspect(order.dialog, 'bestellung'); assert.equal(await commercialSnapshot(), beforeInspect);
    await order.dialog.getByLabel('Zuordnung der importierten Bestellung').selectOption('supplier-doc-project'); await preserveClose(order.dialog);
    await expect(order.dialog.getByLabel('Zuordnung der importierten Bestellung')).toHaveValue('supplier-doc-project');
    await order.dialog.getByRole('checkbox', { name: 'Belegübernahme bestätigen' }).check();
    const created = await submit({ page, expect, dialog: order.dialog, button: order.dialog.getByRole('button', { name: 'Bestellung zur Freigabe übernehmen' }), path: '/api/procurement/orders' });
    const orderId = (await created.json()).data.id; await expect(order.dialog.getByText(/Bestellung zur Freigabe angelegt/)).toBeVisible();
    await expect(order.dialog.getByRole('checkbox')).toHaveCount(0); await order.dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
    const storedOrder = await db.purchaseOrder.findUniqueOrThrow({ where: { id: orderId }, include: { lines: true } });
    assert.equal(storedOrder.status, 'PENDING_APPROVAL'); assert.equal(storedOrder.projectId, 'supplier-doc-project'); assert.equal(Number(storedOrder.totalAmount), 2000); assert.equal(Number(storedOrder.lines[0].unitPrice), 20);
    assert.equal(await db.purchaseOrderDispatch.count({ where: { purchaseOrderId: orderId } }), 0); assert.equal(Number(storedOrder.lines[0].receivedQuantity), 0);
    assert.equal((await db.documentInboxItem.findUniqueOrThrow({ where: { id: order.id } })).linkedEntityId, orderId);
    assert.equal((await request(`/orders/${orderId}/approve`, { expectedVersion: storedOrder.version })).status, 200);
    const approved = await db.purchaseOrder.findUniqueOrThrow({ where: { id: orderId } });
    assert.equal((await request(`/orders/${orderId}/dispatches`, { expectedOrderVersion: approved.version, channel: 'PORTAL', recipient: 'Lokales UI-Labor', orientation: 'portrait', confirmation: 'RECORD_ORDER_DISPATCH' })).status, 201);
    const abText = ['Auftragsbestätigung', 'AB-Nr.: AB-UI-1', 'Datum: 04.10.2026', 'Lieferant: Synthetic Supplier', 'Bestellnummer: BE-UI-1', 'Liefertermin: 20.10.2026', 'Währung: EUR', 'Pos. Bezeichnung Menge Einheit Einzelpreis Gesamtpreis', '1 Profil 80,00 Stk. 21,00 1680,00', 'Nettosumme: 1680,00 EUR'].join('\n');
    const ab = await open('UI-Lieferanten-AB.pdf', abText); assert.equal(ab.review.proposal.decision, 'READY_FOR_CONFIRMATION'); assert.equal(ab.review.proposal.status, 'DEVIATION');
    const beforeAb = await commercialSnapshot(); await inspect(ab.dialog, 'lieferanten-ab'); assert.equal(await commercialSnapshot(), beforeAb);
    const position = ab.dialog.getByRole('region', { name: 'Position 1: Profil' }); await expect(position.getByText('Bestellt laut Versandnachweis').locator('..')).toContainText('100 Stk.'); await expect(position.getByText('Bestätigt laut Beleg').locator('..')).toContainText('80 Stk.');
    await ab.dialog.getByRole('checkbox', { name: 'Belegübernahme bestätigen' }).check(); await preserveClose(ab.dialog); await expect(ab.dialog.getByRole('checkbox')).toBeChecked();
    const saved = await submit({ page, expect, dialog: ab.dialog, button: ab.dialog.getByRole('button', { name: 'Lieferanten-AB übernehmen' }), path: `/api/procurement/document-inbox/${ab.id}/convert-to-supplier-confirmation` });
    const confirmationId = (await saved.json()).data.id; await expect(ab.dialog.getByText(/Lieferantenbestätigung gespeichert/)).toBeVisible(); await ab.dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
    const unchanged = await db.purchaseOrder.findUniqueOrThrow({ where: { id: orderId }, include: { lines: true } });
    assert.equal(Number(unchanged.lines[0].quantity), 100); assert.equal(Number(unchanged.lines[0].unitPrice), 20); assert.equal(Number(unchanged.lines[0].receivedQuantity), 0); assert.equal(unchanged.expectedDate.toISOString().slice(0, 10), '2026-10-15'); assert.equal(Number(unchanged.totalAmount), 2000);
    const confirmation = await db.supplierOrderConfirmation.findUniqueOrThrow({ where: { id: confirmationId } }); assert.equal(confirmation.status, 'DEVIATION'); assert.equal(confirmation.confirmedExpectedDate.toISOString().slice(0, 10), '2026-10-20'); assert.equal(Number(confirmation.confirmedTotalAmount), 1680);
    const blocked = await open('UI-AB-Termin-unklar.pdf', abText.replace('AB-UI-1', 'AB-UI-UNKLAR').replace('20.10.2026', 'KW 43/2026'));
    await expect(blocked.dialog.getByText(/Liefertermin ist unklar/)).toBeVisible(); await expect(blocked.dialog.getByRole('button', { name: 'Lieferanten-AB übernehmen' })).toHaveCount(0); await blocked.dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
    for (const document of [order, ab, blocked]) { const original = await db.documentInboxItem.findUniqueOrThrow({ where: { id: document.id } }); assert.deepEqual(Buffer.from(original.content), document.original); assert.equal(original.sha256, createHash('sha256').update(document.original).digest('hex')); }
    console.log('PASS: real digital PDF order/AB windows reflow at 540/900 and 320/390/1440; dirty/busy guards; explicit pending order at document price, documented AB deviations without commercial changes or receipt; unclear week blocked; originals intact.');
  } catch (error) { await page.screenshot({ path: resolve(directory, 'failure.png') }); throw error; }
}
