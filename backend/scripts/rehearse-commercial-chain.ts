// Real JWT/proxy/SQL acceptance, invoked only inside the owned local auth lab.
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chainHash } from '../services/invoice-service/src/domain/customerOrderConfirmation';
const expected = { base: '737.95', discount: '36.90', net: '701.05', tax: '133.20', gross: '834.25' };
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());
const endpoint = '/api/invoices/customer-order-confirmations';

export async function prepareCommercialChain({ db, base, managerToken, provider, publicAuth, users, root, desktopMode, recoveryMode = false, taxCasesMode = false, eInvoiceDetailsMode = false, eInvoiceContactsMode = false, pdfDetailsMode = false, xmlPreviewMode = false, orderXmlMode = false, invoiceOverviewRun = false, confirmationSearchRun = false }: any) {
  const [database] = await db.$queryRawUnsafe('SELECT current_database() AS name'); assert.match(database.name, /^auth_gateway_test_[a-f0-9]{32}$/);
  const directory = resolve(root, `tmp/pdfs/${confirmationSearchRun ? 'confirmation-search-baseline' : invoiceOverviewRun ? 'invoice-presence-overview-baseline' : orderXmlMode ? 'invoice-order-xml-baseline' : xmlPreviewMode ? 'invoice-xml-preview-baseline' : pdfDetailsMode ? 'invoice-details-pdf-baseline' : eInvoiceContactsMode ? 'einvoice-contacts-baseline' : eInvoiceDetailsMode ? 'einvoice-details-baseline' : recoveryMode ? 'commercial-recovery' : taxCasesMode ? 'commercial-tax-baseline' : 'commercial-chain'}-${today()}`, desktopMode ? 'desktop' : 'browser'); await mkdir(directory, { recursive: true });
  const checks: string[] = [], pdfs: any[] = [];
  const request = async (path: string, method = 'GET', body?: unknown, bearer = managerToken) => {
    const response = await fetch(base + path, { method, headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json', 'x-tenant-id': 'company-b', 'x-role': 'ADMIN', 'x-user-id': 'forged' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(20000) });
    return { status: response.status, body: await response.json() as any };
  };
  for (const org of ['company-a', 'company-b']) {
    await db.organization.update({ where: { id: org }, data: { name: `Labor Metallbau ${org}`, street: 'Werkweg 1', postalCode: '34117', city: 'Kassel', countryCode: 'DE', taxNumber: 'LAB-ONLY', onboardingCompletedAt: new Date() } });
    await db.businessPartner.create({ data: { id: `chain-customer-${org}`, organizationId: org, number: 'K-CHAIN', legalName: 'Labor Auftraggeber', roles: ['CUSTOMER'], addresses: { create: [
      { type: 'BILLING', street: 'Rechnungsweg 2', postalCode: '34117', city: 'Kassel', countryCode: 'DE', isDefault: true }, { type: 'DELIVERY', street: 'Baustellenweg 3', postalCode: '34225', city: 'Baunatal', countryCode: 'DE' }] } } });
  }
  const actor = async (role: string, organizationId: string) => {
    const email = `commercial-chain-${randomUUID()}@example.test`, password = `Test-${randomUUID()}!`;
    const created = await provider.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { organization_id: organizationId, role } }); assert(!created.error && created.data.user); users.push(created.data.user.id);
    await db.user.create({ data: { email, supabaseId: created.data.user.id, organizationId, role, status: 'ACTIVE' } });
    const signed = await publicAuth.auth.signInWithPassword({ email, password }); assert(!signed.error && signed.data.session); return signed.data.session.access_token;
  };
  const userToken = await actor('USER', 'company-a'), foreignToken = await actor('MANAGER', 'company-b');
  const quoteAndProject = async (name: string, overrides: any = {}, expectedNet = expected.net) => {
    const created = await request('/api/quotes', 'POST', { customerId: 'chain-customer-company-a', customerName: 'Labor Auftraggeber', projectName: name,
      documentAdjustment: { type: 'discount', mode: 'percent', value: 5, reason: 'Labor Projektnachlass' }, positions: [
        { title: 'Werkstattbaugruppe', description: 'Nach Zeichnung gefertigt.\nFreigegebene Oberflaeche und Kantenbearbeitung.', quantity: 3, unit: 'Stk.', unitPrice: 185.5678 },
        { title: 'Montage vor Ort', description: 'Facharbeit am Bauvorhaben.', quantity: 2.5, unit: 'Std.', unitPrice: 72.5 }], ...overrides });
    assert.equal(created.status, 201); assert.equal(created.body.data.amount.toFixed(2), expectedNet);
    assert.equal((await request(`/api/quotes/${created.body.data.id}`, 'PATCH', { status: 'accepted', expectedUpdatedAt: created.body.data.updatedAt })).status, 200);
    const conversion = await request(`/api/quotes/${created.body.data.id}/convert`, 'POST', {}); assert.equal(conversion.status, 202);
    let job: any; const deadline = Date.now() + 15000;
    do { const status = await request(`/api/quotes/conversion-jobs/${conversion.body.data.jobId}`); assert.equal(status.status, 200); job = status.body.data;
      if (job.status === 'completed') break; assert.notEqual(job.status, 'failed'); await new Promise(done => setTimeout(done, 100)); } while (Date.now() < deadline);
    assert.equal(job.status, 'completed'); assert(job.projectId);
    const quote = await request(`/api/quotes/${created.body.data.id}`); assert.equal(quote.status, 200); assert.equal(await db.project.count({ where: { quoteId: quote.body.data.id } }), 1);
    return { quote: quote.body.data, projectId: job.projectId };
  };
  const assertConfirmation = (record: any) => {
    assert.deepEqual([record.snapshot.documentAdjustment.baseAmount, record.snapshot.documentAdjustment.amount, record.snapshot.subtotalAmount, record.snapshot.taxAmount, record.snapshot.totalAmount], Object.values(expected));
    assert.equal(record.snapshot.customer.address.street, 'Rechnungsweg 2'); assert.equal(record.snapshot.deliveryAddress.street, 'Baustellenweg 3'); assert.equal(Number(record.snapshot.lines[0].unitPrice), 185.5678);
  };
  const assertInvoice = async (record: any, suffix: string) => {
    const invoice = await db.invoice.findUniqueOrThrow({ where: { id: record.invoice.id }, include: { items: true } });
    assert.equal(invoice.status, 'DRAFT'); assert.deepEqual([invoice.subtotalAmount, invoice.taxAmount, invoice.totalAmount].map((amount: any) => amount.toFixed(2)), [expected.net, expected.tax, expected.gross]);
    assert.equal(invoice.customerSnapshot.customerOrderNumber, `K-PO-CHAIN-${suffix}`); assert.equal(invoice.customerSnapshot.customerReference, 'Labor Bauleitung'); assert.equal(invoice.customerSnapshot.address.street, 'Rechnungsweg 2');
    assert.equal(invoice.items.find((item: any) => Number(item.quantity) === 3).unitPrice.toFixed(4), '185.5678'); assert.equal(await db.invoice.count({ where: { projectId: invoice.projectId } }), 1); assert.equal(await db.invoiceDispatch.count(), 0); return invoice;
  };
  const savePdfs = async (record: any, suffix: string) => {
    for (const [kind, path] of [['ab', `${endpoint}/${record.id}/pdf`], ['invoice', `/api/invoices/${record.invoice.id}/pdf`]]) for (const orientation of ['portrait', 'landscape']) {
      const response = await fetch(`${base}${path}?orientation=${orientation}&paper=digital`, { headers: { authorization: `Bearer ${managerToken}` }, signal: AbortSignal.timeout(20000) });
      assert.equal(response.status, 200); const bytes = Buffer.from(await response.arrayBuffer()); assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
      const python = process.env.CUSTOMER_REFERENCE_QA_PYTHON;
      const args = python ? ['-c', 'import io,sys,pdfplumber;d=pdfplumber.open(io.BytesIO(sys.stdin.buffer.read()));print("\\n".join(p.extract_text() or "" for p in d.pages));d.close()'] : ['-', '-'];
      const text = execFileSync(python || 'pdftotext', args, { input: bytes, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'], timeout: 10000 }).replace(/\s/g, '');
      for (const value of ['834,25', `K-PO-CHAIN-${suffix}`, 'LaborBauleitung', 'Werkstattbaugruppe', '185,57']) assert(text.includes(value), `Stored ${kind} PDF contains ${value}`);
      assert(!text.includes('185,5678'), 'Customer PDF shows money with two decimal places');
      const filename = `${suffix.toLowerCase()}-${kind}-${orientation}.pdf`; await writeFile(resolve(directory, filename), bytes); pdfs.push({ filename, sha256: createHash('sha256').update(bytes).digest('hex'), kind, orientation });
    }
  };
  const apiFixture = await quoteAndProject('Belegkette API Labor'); checks.push('real-jwt-quote-acceptance-and-project-conversion');
  const create = { quoteId: apiFixture.quote.id, expectedQuoteUpdatedAt: apiFixture.quote.updatedAt, issueDate: today(), deliveryDate: null, projectId: null,
    paymentTerms: '14 Tage netto', deliveryTerms: 'Lieferung zur Baustelle', customerOrderNumber: 'K-PO-CHAIN-API', customerReference: 'Labor Bauleitung', taxTreatment: 'STANDARD', taxRate: 19, taxNote: null,
    idempotencyKey: randomUUID(), confirmation: 'CREATE_CUSTOMER_ORDER_CONFIRMATION' };
  assert.equal((await request(endpoint, 'POST', create, userToken)).status, 403); assert.equal((await request(endpoint, 'POST', create, foreignToken)).status, 404);
  const race = await Promise.all([request(endpoint, 'POST', create), request(endpoint, 'POST', create)]); assert.deepEqual(race.map(row => row.status).sort(), [200, 201]); const confirmation = race[0].body.data;
  assert.equal(confirmation.id, race[1].body.data.id); assertConfirmation(confirmation); assert.equal((await request(endpoint, 'POST', { ...create, customerOrderNumber: 'CHANGED' })).status, 409); checks.push('concurrent-confirmation-replay-and-frozen-amounts');
  const confirm = { expectedVersion: 1, confirmation: 'CONFIRM_CUSTOMER_ORDER_CONFIRMATION' };
  assert.equal((await request(`${endpoint}/${confirmation.id}/confirm`, 'POST', confirm, userToken)).status, 403); assert.equal((await request(`${endpoint}/${confirmation.id}/confirm`, 'POST', confirm, foreignToken)).status, 404);
  assert.equal((await request(`${endpoint}/${confirmation.id}/confirm`, 'POST', confirm)).status, 200); assert.equal((await request(`${endpoint}/${confirmation.id}/confirm`, 'POST', confirm)).status, 200); checks.push('confirmation-role-tenant-and-repeat-guards');
  await db.organization.update({ where: { id: 'company-a' }, data: { name: 'GEAENDERTE STAMMDATEN' } });
  await db.businessPartnerAddress.updateMany({ where: { businessPartnerId: 'chain-customer-company-a', type: 'BILLING' }, data: { street: 'GEAENDERTE ADRESSE' } });
  const invoiceInput = { expectedVersion: 2, projectId: apiFixture.projectId, issueDate: today(), dueDate: today(), taxTreatment: 'STANDARD', confirmation: 'CREATE_FULL_ORDER_INVOICE' };
  const invoices = await Promise.all([request(`${endpoint}/${confirmation.id}/create-invoice`, 'POST', invoiceInput), request(`${endpoint}/${confirmation.id}/create-invoice`, 'POST', invoiceInput)]); assert.deepEqual(invoices.map(row => row.status).sort(), [200, 201]); const invoiced = invoices[0].body.data;
  assert.equal(invoiced.invoice.id, invoices[1].body.data.invoice.id); const saved = await assertInvoice(invoiced, 'API'); assert.equal(saved.issuerSnapshot.name, 'Labor Metallbau company-a');
  assert.equal((await request(`${endpoint}/${confirmation.id}/create-invoice`, 'POST', { ...invoiceInput, dueDate: '2026-12-31' })).status, 409); checks.push('concurrent-invoice-replay-preserves-frozen-issuer-and-address');
  assert.equal((await request('/api/invoices', 'POST', { idempotencyKey: randomUUID(), projectId: apiFixture.projectId, customerId: 'chain-customer-company-a', issueDate: today(), dueDate: today(), items: [{ description: 'Bypass', quantity: 1, unit: 'Stk.', unitPrice: 1, taxRate: 19 }] })).status, 409);
  // Valid print options let the foreign-tenant check reach the ownership lookup.
  for (const path of [`${endpoint}/${confirmation.id}/pdf`, `/api/invoices/${saved.id}/pdf`]) { assert.equal((await fetch(base + path + '?orientation=portrait', { headers: { authorization: `Bearer ${userToken}` } })).status, 403); assert.equal((await fetch(base + path + '?orientation=portrait', { headers: { authorization: `Bearer ${foreignToken}` } })).status, 404); }
  checks.push('legacy-invoice-bypass-and-private-pdf-access-blocked'); await savePdfs(invoiced, 'API'); checks.push('authenticated-ab-and-invoice-pdf-content-both-orientations');
  await db.organization.update({ where: { id: 'company-a' }, data: { name: 'Labor Metallbau company-a' } }); await db.businessPartnerAddress.updateMany({ where: { businessPartnerId: 'chain-customer-company-a', type: 'BILLING' }, data: { street: 'Rechnungsweg 2' } });
  const uiFixture = await quoteAndProject('Belegkette UI Labor');
  console.log('PASS: real JWT quote/project/AB/invoice, fixed EUR reference, races, frozen snapshots, role/tenant checks and authenticated PDFs.');
  return { ...uiFixture, directory, checks, pdfs, request, assertConfirmation, assertInvoice, savePdfs, recoveryMode, createQuoteProject: quoteAndProject,
    ...(confirmationSearchRun ? { archiveId: confirmation.id, userToken, foreignToken } : {}) };
}

export async function rehearseConfirmationSearch({ page, expect, db, rendererOrigin, fixture, desktopMode, root }: any) {
  const [database] = await db.$queryRawUnsafe('SELECT current_database() AS name');
  assert.match(database.name, /^auth_gateway_test_[a-f0-9]{32}$/);
  const directory = resolve(root, `tmp/confirmation-search-${today()}`, desktopMode ? 'desktop' : 'browser');
  await mkdir(directory, { recursive: true });
  let stage = 'seed-owned-archive';
  try {
    const archived = await db.customerOrderConfirmation.findUniqueOrThrow({
      where: { id: fixture.archiveId }, include: { invoice: true },
    });
    const seeded = Array.from({ length: 105 }, (_, index) => ({
      id: randomUUID(), quoteId: randomUUID(), index, organizationId: index === 104 ? 'company-b' : 'company-a',
    }));
    await db.$transaction(async (tx: any) => {
      await tx.quote.createMany({ data: seeded.map(row => ({
        id: row.quoteId, number: `ANG-SUCHPROBE-${row.index}`, organizationId: row.organizationId,
        customerId: `chain-customer-${row.organizationId}`,
      })) });
      await tx.customerOrderConfirmation.createMany({ data: seeded.map(row => {
        const snapshot = { ...archived.snapshot, customerOrderNumber: 'NEUE-BESTELLUNG', customerReference: row.index >= 103 ? 'München %_' : 'Serienbestand' };
        return {
          id: row.id, number: `AB-SUCHPROBE-${row.index}`, quoteId: row.quoteId, organizationId: row.organizationId,
          customerId: `chain-customer-${row.organizationId}`, snapshot, snapshotHash: chainHash(snapshot),
          requestHash: archived.requestHash, sourceHash: archived.sourceHash, idempotencyKey: randomUUID(),
          createdBy: archived.createdBy, createdAt: new Date(archived.createdAt.getTime() + 1000),
        };
      }) });
    });
    stage = 'api-search-pagination-and-access';
    const path = `${endpoint}/search`;
    const search = (params: Record<string, string> = {}, token?: string) => fixture.request(`${path}?${new URLSearchParams(params)}`, 'GET', undefined, token);
    const legacy = await fixture.request(endpoint);
    assert.equal(legacy.body.data.length, 100);
    assert(legacy.body.data.every((row: any) => row.id !== archived.id));
    const exact = await search({ search: archived.snapshot.customerOrderNumber.toLowerCase(), status: 'INVOICED' });
    assert.equal(exact.status, 200);
    assert.deepEqual(exact.body.data.map((row: any) => row.id), [archived.id]);
    assert.deepEqual((await search({ search: archived.invoice.number })).body.data.map((row: any) => row.id), [archived.id]);
    assert.deepEqual((await search({ search: 'MÜNCHEN %_' })).body.data.map((row: any) => row.id), [seeded[103].id]);
    assert.deepEqual((await search({ search: '%_' }, fixture.foreignToken)).body.data.map((row: any) => row.id), [seeded[104].id]);
    assert.equal((await search({ search: archived.number }, fixture.userToken)).status, 403);
    assert.equal((await search({ cursor: 'broken' })).status, 400);
    assert.equal((await search({ status: 'UNKNOWN' })).status, 400);
    const ids = new Set<string>();
    let cursor: string | null = null;
    for (let index = 0; index < 5; index++) {
      const result = await search(cursor ? { cursor } : {});
      assert.equal(result.status, 200);
      const records = result.body.data;
      assert.equal(records.length, index === 4 ? 5 : 25);
      for (const row of records) { assert(!ids.has(row.id)); ids.add(row.id); }
      cursor = result.body.nextCursor;
      assert.equal(Boolean(cursor), index < 4);
    }
    assert.equal(ids.size, 105);
    assert(ids.has(archived.id));
    assert(!ids.has(seeded[104].id));

    stage = 'ui-find-and-open-old-confirmation';
    await page.goto(`${rendererOrigin}/#/invoices?tab=confirmations`);
    const board = page.getByRole('region', { name: 'Kunden-Auftragsbestätigungen', exact: true });
    await expect(board.getByRole('article')).toHaveCount(25);
    await board.getByRole('button', { name: 'Weitere Auftragsbestätigungen laden' }).click();
    await expect(board.getByRole('article')).toHaveCount(50);
    const filter = board.getByLabel('Auftragsbestätigungen durchsuchen', { exact: true });
    await filter.fill(archived.snapshot.customerOrderNumber);
    await board.getByLabel('Auftragsbestätigungsstatus filtern', { exact: true }).selectOption('INVOICED');
    const card = board.getByRole('article', { name: `Auftragsbestätigung ${archived.number}`, exact: true });
    await expect(card).toBeVisible();
    await expect(board.getByRole('article')).toHaveCount(1);
    await expect(card).toContainText(archived.invoice.number);
    if (!desktopMode) {
      const viewport = page.viewportSize();
      try {
        await page.setViewportSize({ width: 390, height: 844 });
        await card.scrollIntoViewIfNeeded();
        assert(await card.evaluate((el: HTMLElement) => el.scrollWidth <= el.clientWidth + 1));
        await page.screenshot({ path: resolve(directory, 'auftragsbestaetigung-suche-handy.png'), timeout: 10000 });
      } finally {
        if (viewport) await page.setViewportSize(viewport);
      }
    }
    await card.getByRole('button', { name: 'Prüfen / weiterführen', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: new RegExp(`^${archived.number}`) });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'PDF herunterladen', exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
    assert.deepEqual(await db.customerOrderConfirmation.findUniqueOrThrow({ where: { id: archived.id }, include: { invoice: true } }), archived);
    assert.equal(await db.invoiceDispatch.count(), 0);
    await writeFile(resolve(directory, 'result.json'), JSON.stringify({
      mode: desktopMode ? 'packaged-windows' : 'chromium', realAuth: true, ownedConfirmations: ids.size,
      stablePageCount: 5, oldConfirmationFound: true, tenantAndRoleChecks: true, noDocumentWritesOrDispatches: true,
    }, null, 2) + '\n');
    console.log('PASS: real company-scoped confirmation search, stable pagination and finding an older saved confirmation in the UI.');
  } catch (error) {
    await writeFile(resolve(directory, 'failure.json'), JSON.stringify({ stage, message: String(error).replace(/eyJ[\w.-]+/g, '[token]').slice(0, 1800) }, null, 2) + '\n');
    throw error;
  }
}

export async function rehearseCommercialChainUi({ page, expect, db, rendererOrigin, fixture, desktopMode, captureScreenshots=true }: any) {
  let stage = 'quote-menu';
  const capture=(file:string)=>captureScreenshots?page.screenshot({path:resolve(fixture.directory,file)}):Promise.resolve();
  // Drop transport only. Committed cases execute the real gateway/SQL handler first.
  const loseWrite = async (path: string, committed: boolean, status: number, click: () => Promise<void>) => {
    const match = (url: URL) => url.pathname === path;
    let calls = 0, result: any, input: any, routeError: unknown;
    const handler = async (route: any) => {
      if (route.request().method() !== 'POST') return route.continue();
      calls++; input = route.request().postDataJSON();
      try { if (committed) { const response = await route.fetch({ maxRetries: 0 }); assert.equal(response.status(), status); result = (await response.json()).data; } }
      catch (error) { routeError = error; }
      await route.abort('connectionreset');
    };
    await page.route(match, handler);
    try {
      await click(); await expect(page.getByRole('button', { name: 'Gespeicherten Stand prüfen', exact: true })).toBeVisible();
      if (routeError) throw routeError; assert.equal(calls, 1, 'No automatic commercial POST retry');
    } finally { await page.unroute(match, handler); }
    return { record: result, input };
  };
  try {
    await page.goto(`${rendererOrigin}/#/quotes`); const article = page.getByRole('article').filter({ hasText: 'Belegkette UI Labor' }); await expect(article).toBeVisible(); await expect(article).toContainText('701,05');
    await article.getByRole('button', { name: /^Weitere Aktionen/ }).click(); await page.getByRole('menuitem', { name: 'Auftragsbestätigung', exact: true }).click();
    const create = page.getByRole('dialog', { name: 'Kunden-Auftragsbestätigung aus Angebot', exact: true });
    await create.getByLabel('Bestellnummer des Kunden (optional)', { exact: true }).fill('K-PO-CHAIN-UI'); await create.getByLabel('Ihr Zeichen / Ansprechpartner (optional)', { exact: true }).fill('Labor Bauleitung');
    await create.getByRole('checkbox', { name: /^Angebotsstand, Kundenreferenzen/ }).check(); stage = 'create-ui-confirmation';
    const createButton = create.getByRole('button', { name: 'Auftragsbestätigung zentral erstellen', exact: true });
    let confirmation: any;
    if (fixture.recoveryMode) {
      const before = await loseWrite(endpoint, false, 0, () => createButton.click());
      assert.equal(await db.customerOrderConfirmation.count({ where: { quoteId: fixture.quote.id } }), 0);
      await expect(createButton).toBeDisabled(); await expect(create.getByLabel('Bestellnummer des Kunden (optional)', { exact: true })).toBeDisabled();
      await create.getByRole('button', { name: 'Gespeicherten Stand prüfen', exact: true }).click();
      await expect(create.getByText(/Noch keine Auftragsbestätigung gefunden/)).toBeVisible(); await expect(createButton).toBeDisabled();
      await expect(create.getByLabel('Bestellnummer des Kunden (optional)', { exact: true })).toHaveValue('K-PO-CHAIN-UI');
      await create.getByRole('checkbox', { name: /^Angebotsstand, Kundenreferenzen/ }).check(); fixture.checks.push('unconfirmed-create-before-server-requires-read-and-renewed-review');
      const saved = await loseWrite(endpoint, true, 201, () => createButton.click()); confirmation = saved.record; assert.deepEqual(saved.input, before.input);
      assert.equal(await db.customerOrderConfirmation.count({ where: { quoteId: fixture.quote.id } }), 1);
      await expect(createButton).toBeDisabled(); await create.getByRole('button', { name: 'Gespeicherten Stand prüfen', exact: true }).click();
      fixture.checks.push('lost-creation-success-read-recovers-same-ab-without-post');
    } else {
      const creation = page.waitForResponse((response: any) => new URL(response.url()).pathname === endpoint && response.request().method() === 'POST'); await createButton.click();
      const response = await creation; assert.equal(response.status(), 201); confirmation = (await response.json()).data;
    }
    fixture.assertConfirmation(confirmation);
    await expect(create.getByRole('status')).toContainText('zentral gespeichert');
    await create.getByRole('link', { name: 'Auftragsbestätigung prüfen, freigeben und zur Rechnung übernehmen', exact: true }).click();
    await expect(page.getByRole('tab', { name: 'Auftragsbestätigungen', exact: true })).toHaveAttribute('aria-selected', 'true');
    const actions = page.getByRole('group', { name: `Aktionen für Auftragsbestätigung ${confirmation.number}`, exact: true }); await actions.getByRole('button', { name: 'Prüfen / weiterführen', exact: true }).click();
    let dialog = page.getByRole('dialog', { name: `${confirmation.number} – Entwurf`, exact: true }); await expect(dialog).toContainText('834,25'); stage = 'confirm-ui-document';
    await dialog.getByRole('checkbox', { name: /^Belegstand, Kundenreferenzen/ }).check();
    const confirmButton = dialog.getByRole('button', { name: 'Auftragsbestätigung freigeben', exact: true });
    if (fixture.recoveryMode) {
      const saved = await loseWrite(`${endpoint}/${confirmation.id}/confirm`, true, 200, () => confirmButton.click()); assert.equal(saved.record.status, 'CONFIRMED');
      assert.equal((await db.customerOrderConfirmation.findUniqueOrThrow({ where: { id: confirmation.id } })).version, 2);
      await expect(confirmButton).toBeDisabled(); await expect(dialog.getByRole('checkbox', { name: /^Belegstand, Kundenreferenzen/ })).toBeDisabled();
      await dialog.getByRole('button', { name: 'Gespeicherten Stand prüfen', exact: true }).click();
      fixture.checks.push('lost-confirmation-success-read-recovers-release-without-post');
    } else {
      const confirmed = page.waitForResponse((reply: any) => new URL(reply.url()).pathname.endsWith(`/${confirmation.id}/confirm`));
      await confirmButton.click(); assert.equal((await confirmed).status(), 200);
    }
    dialog = page.getByRole('dialog', { name: `${confirmation.number} – Freigegeben`, exact: true }); await dialog.getByLabel('Zugehöriges Projekt', { exact: true }).selectOption(fixture.projectId);
    await dialog.getByRole('checkbox', { name: /^Gesamten bestätigten Auftrag als Rechnungsentwurf/ }).check(); stage = 'create-ui-invoice';
    const invoiceButton = dialog.getByRole('button', { name: 'Vollständigen Rechnungsentwurf erstellen', exact: true });
    let invoiceRecord: any, invoiceInput: any;
    if (fixture.recoveryMode) {
      const saved = await loseWrite(`${endpoint}/${confirmation.id}/create-invoice`, true, 201, () => invoiceButton.click()); invoiceRecord = saved.record; invoiceInput = saved.input;
      await expect(invoiceButton).toBeDisabled(); await expect(dialog.getByLabel('Zugehöriges Projekt', { exact: true })).toBeDisabled();
      await fixture.assertInvoice(invoiceRecord, 'UI');
      const match = (url: URL) => url.pathname === endpoint && url.searchParams.get('quoteId') === confirmation.quoteId;
      let readsBlocked = 0;
      const noRead = async (route: any) => { if (route.request().method() !== 'GET') return route.continue(); readsBlocked++; await route.abort('connectionrefused'); };
      await page.route(match, noRead);
      try {
        await dialog.getByRole('button', { name: 'Gespeicherten Stand prüfen', exact: true }).click();
        await expect(dialog.getByRole('alert')).toContainText('Die Übernahme bleibt gesperrt'); await expect(invoiceButton).toBeDisabled(); assert(readsBlocked > 0);
      } finally { await page.unroute(match, noRead); }
      fixture.checks.push('failed-read-keeps-invoice-inputs-and-write-locked');
      await dialog.getByText(/Der letzte Speicherversuch wurde nicht bestätigt/).scrollIntoViewIfNeeded();
      await capture('unconfirmed-invoice.png');
      await dialog.getByRole('button', { name: 'Gespeicherten Stand prüfen', exact: true }).click();
      fixture.checks.push('lost-invoice-success-read-recovers-one-linked-draft-without-post');
    } else {
      const invoicing = page.waitForResponse((reply: any) => new URL(reply.url()).pathname.endsWith(`/${confirmation.id}/create-invoice`)); await invoiceButton.click();
      const reply = await invoicing; assert.equal(reply.status(), 201); invoiceRecord = (await reply.json()).data; invoiceInput = reply.request().postDataJSON();
    }
    const invoice = await fixture.assertInvoice(invoiceRecord, 'UI');
    const linkedInvoice = page.getByRole('region', { name: 'Verknüpfte Rechnung', exact: true });
    await linkedInvoice.scrollIntoViewIfNeeded(); await expect(linkedInvoice).toBeVisible();
    await expect(linkedInvoice).toContainText(invoice.number); await expect(page.getByRole('button', { name: 'Vollständigen Rechnungsentwurf erstellen', exact: true })).toHaveCount(0);
    fixture.checks.push('real-ui-quote-menu-confirmation-release-and-single-invoice'); stage = 'reload-and-replay';
    await page.reload(); await page.getByRole('tab', { name: 'Auftragsbestätigungen', exact: true }).click();
    await actions.getByRole('button', { name: 'Prüfen / weiterführen', exact: true }).click();
    await linkedInvoice.scrollIntoViewIfNeeded(); await expect(linkedInvoice).toBeVisible(); await expect(linkedInvoice).toContainText(invoice.number);
    const replay = await fixture.request(`${endpoint}/${confirmation.id}/create-invoice`, 'POST', invoiceInput); assert.equal(replay.status, 200); assert.equal(replay.body.data.invoice.id, invoice.id); await fixture.assertInvoice(replay.body.data, 'UI');
    fixture.checks.push('reloaded-ui-keeps-link-and-exact-retry-reuses-invoice'); await fixture.savePdfs(replay.body.data, 'UI'); await capture('linked-invoice.png');
    await writeFile(resolve(fixture.directory, 'result.json'), JSON.stringify({ mode: desktopMode ? 'packaged-electron' : 'chromium', provider: 'real-local-supabase', responsesMocked: false, transportFailuresInjected: Boolean(fixture.recoveryMode), expected, checks: fixture.checks, pdfs: fixture.pdfs, invoicesPerProject: 1, emailDispatches: await db.invoiceDispatch.count() }, null, 2) + '\n');
    console.log(`PASS: real ${desktopMode ? 'packaged Electron' : 'Chromium'} quote -> AB -> invoice buttons, reload and replay; ${fixture.pdfs.length} authenticated PDFs; no email dispatch.`);
  } catch (error: any) {
    await writeFile(resolve(fixture.directory, 'failure.json'), JSON.stringify({ stage, message: String(error.message).replace(/eyJ[\w.-]+/g, '[token]').slice(0, 650) }, null, 2) + '\n');
    await capture('failure.png').catch(() => undefined); console.error(`Commercial UI acceptance failed at ${stage}; credentials omitted.`); throw error;
  }
}
