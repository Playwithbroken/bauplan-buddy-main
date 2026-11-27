// Called only after test-local-auth-gateway has created its disposable database.
// Production routers and proxy; no dotenv, mail workers, or mocked responses.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHash, randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

export async function mountFieldDocumentServices(service: any, gateway: any, serviceUrl: string) {
  const invoice = createRequire(resolve('services/invoice-service/package.json'));
  const project = createRequire(resolve('services/project-service/package.json'));
  const delivery = createRequire(resolve('services/delivery-service/package.json'));
  service.use('/invoices', invoice('./src/middleware/organization.ts').organizationContext);
  for (const route of ['fieldService', 'documentTemplates', 'customerOrderConfirmations', 'managementReports', 'invoicePayments', 'bankStatements', 'bankPaymentMatches', 'invoiceEInvoiceDetails', 'invoiceXmlPreview', 'invoicePresence', 'invoices']) {
    service.use('/invoices', invoice(`./src/routes/${route}.ts`).default);
  }
  service.use('/projects', project('./src/middleware/organization.ts').organizationContext, project('./src/routes/projects.ts').default);
  service.use('/delivery', delivery('./src/middleware/organization.ts').organizationContext, delivery('./src/routes/deliveryNotes.ts').default);
  const { createServiceProxy } = await import('../services/api-gateway/src/serviceProxy');
  for (const [publicPath, upstreamPath] of [['/api/invoices', '/invoices'], ['/api/projects', '/projects'], ['/api/delivery', '/delivery']]) {
    gateway.use(publicPath, createServiceProxy(serviceUrl, publicPath, upstreamPath));
  }
}

export async function rehearseFieldDocuments(input: { db: any; base: string; managerToken: string; provider: any; publicAuth: any; users: string[] }) {
  const { db, base, managerToken, provider, publicAuth, users } = input;
  async function actor(role: string, organizationId: string) {
    const email = `field-${randomUUID()}@example.test`;
    const password = `Test-${randomUUID()}!`;
    const created = await provider.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { organization_id: organizationId, role } });
    assert(!created.error && created.data.user); users.push(created.data.user.id);
    await db.user.create({ data: { email, supabaseId: created.data.user.id, organizationId, role, status: 'ACTIVE' } });
    const signed = await publicAuth.auth.signInWithPassword({ email, password });
    assert(!signed.error && signed.data.session);
    return signed.data.session.access_token as string;
  }
  const user = await actor('USER', 'company-a');
  const other = await actor('MANAGER', 'company-b');
  async function request(path: string, method = 'GET', body?: unknown, token = managerToken) {
    const result = await fetch(base + '/api' + path, { method, headers: {
      authorization: `Bearer ${token}`, 'content-type': 'application/json',
      // Deliberately spoof both company and role on every call.
      'x-tenant-id': 'company-b', 'x-role': 'ADMIN', 'x-user-id': 'forged',
    }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    const type = result.headers.get('content-type') ?? '';
    return { status: result.status, cacheControl: result.headers.get('cache-control'), body: type.includes('application/json') ? await result.json() as any : null,
      pdf: type.includes('application/pdf') ? Buffer.from(await result.arrayBuffer()) : null,
      original: type.includes('application/octet-stream') ? Buffer.from(await result.arrayBuffer()) : null };
  }
  for (const org of ['company-a', 'company-b']) {
    await db.organization.update({ where: { id: org }, data: { onboardingCompletedAt: new Date(), street: 'Teststraße 1', postalCode: '34117', city: 'Kassel', countryCode: 'DE', taxNumber: 'LAB-ONLY', primaryColor: '#0F766E', documentFooter: 'SYNTHETIC-FROZEN-FOOTER', website: 'example.test' } });
    await db.businessPartner.create({ data: { organizationId: org, id: `customer-${org}`, number: 'K-LAB', legalName: `Laborkunde ${org}`, roles: ['CUSTOMER'] } });
    await db.businessPartnerAddress.create({ data: { organizationId: org, businessPartnerId: `customer-${org}`, type: 'BILLING', street: 'Rechnungsstraße 2', postalCode: '34117', city: 'Kassel', countryCode: 'DE', isDefault: true } });
    await db.businessPartnerAddress.create({ data: { organizationId: org, businessPartnerId: `customer-${org}`, type: 'DELIVERY', street: 'Baustellenweg 9', postalCode: '34225', city: 'Baunatal', countryCode: 'DE' } });
    await db.project.create({ data: { id: `project-${org}`, organizationId: org, number: `P-${org}`, customerId: `customer-${org}`, name: `Laborprojekt ${org}` } });
  }
  const templateInput = { code: 'REP-LAB', name: 'Interner Reparaturkatalog', title: 'Türreparatur', description: 'Beschläge nachgestellt.\nFunktion und Schließverhalten geprüft.', type: 'repair', unit: 'Std.', unitPrice: 72.5, taxRate: 19, costPrice: 35, costNote: 'PRIVATE-LAB-COST' };
  const template = await request('/invoices/position-templates', 'POST', templateInput);
  console.log('Field check: catalog creation status ' + template.status);
  assert.equal(template.status, 201); const templateId = template.body.data.id;
  assert.equal((await request('/invoices/position-templates', 'POST', templateInput, other)).status, 201);
  assert.equal((await request('/invoices/position-templates', 'POST', { ...templateInput, code: 'DENIED' }, user)).status, 403);
  const publicTemplates = await request('/invoices/position-templates', 'GET', undefined, user);
  assert.equal(publicTemplates.status, 200); assert.equal(publicTemplates.body.data.length, 1);
  for (const key of ['unitPrice', 'taxRate', 'costPrice', 'costNote']) assert(!(key in publicTemplates.body.data[0]));
  assert.equal((await request(`/invoices/position-templates/${templateId}`, 'PATCH', { expectedVersion: 1, title: 'Cross-company' }, other)).status, 404);
  const sheetInput = { projectId: 'project-company-a', workDate: '2026-10-02', technicianName: 'Labormonteur', serviceLocation: 'Baustellenweg 9\n34225 Baunatal', lines: [{ positionTemplateId: templateId, type: 'repair', title: templateInput.title, description: templateInput.description, quantity: 2, unit: 'Std.' }] };
  const sheet = await request('/invoices/work-sheets', 'POST', sheetInput, user);
  console.log('Field check: worksheet creation status ' + sheet.status);
  assert.equal(sheet.status, 201); const id = sheet.body.data.id; const lineId = sheet.body.data.lines[0].id;
  assert.equal(sheet.body.data.lines[0].title, templateInput.title);
  for (const key of ['unitPrice', 'taxRate', 'costPrice', 'costNote']) assert(!(key in sheet.body.data.lines[0]));
  assert.equal((await request('/invoices/work-sheets', 'GET', undefined, other)).body.data.length, 0);
  assert.equal((await request(`/invoices/work-sheets/${id}/pdf?orientation=portrait`, 'GET', undefined, other)).status, 404);
  for (const query of ['orientation=invalid', 'orientation=portrait&paper=invalid', 'orientation=portrait&paper=digital&paper=letterhead'])
    assert.equal((await request(`/invoices/work-sheets/${id}/pdf?${query}`, 'GET', undefined, user)).status, 400);
  assert.equal((await request(`/invoices/work-sheets/${id}/pdf?orientation=portrait&paper=letterhead`, 'GET', undefined, user)).status, 200);
  const pricing = { expectedVersion: 2, lines: [{ id: lineId, unitPrice: 72.5, taxRate: 19 }] };
  assert.equal((await request(`/invoices/work-sheets/${id}/pricing`, 'PATCH', pricing, user)).status, 403);
  const signature = Buffer.concat([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'), Buffer.alloc(100)]);
  const confirmation = { expectedVersion: 1, customerConfirmedName: 'Laborbauleiter', signatureDataUrl: `data:image/png;base64,${signature.toString('base64')}` };
  assert.equal((await request(`/invoices/work-sheets/${id}/confirm`, 'POST', { ...confirmation, signatureDataUrl: null }, user)).status, 400);
  assert.equal((await request(`/invoices/work-sheets/${id}/confirm`, 'POST', confirmation, user)).status, 200);
  const confirmedSheet = await db.workSheet.findUniqueOrThrow({ where: { id } });
  assert.equal(confirmedSheet.issuerSnapshot.primaryColor, '#0F766E');
  assert.equal(confirmedSheet.issuerSnapshot.documentFooter, 'SYNTHETIC-FROZEN-FOOTER');
  assert.equal(confirmedSheet.issuerSnapshot.website, 'example.test');
  await db.organization.update({ where: { id: 'company-a' }, data: { primaryColor: '#000000', documentFooter: 'SYNTHETIC-NEW-FOOTER' } });
  assert.deepEqual((await db.workSheet.findUniqueOrThrow({ where: { id } })).issuerSnapshot, confirmedSheet.issuerSnapshot);
  assert.equal((await request(`/invoices/work-sheets/${id}/confirm`, 'POST', confirmation, user)).status, 409);
  const priced = await request(`/invoices/work-sheets/${id}/pricing`, 'PATCH', pricing);
  console.log('Field check: internal pricing status ' + priced.status);
  assert.equal(priced.status, 200); assert.equal(priced.body.data.lines[0].description, templateInput.description);
  const invoiceInput = { expectedVersion: 3, issueDate: '2026-10-02', dueDate: '2026-10-16' };
  assert.equal((await request(`/invoices/work-sheets/${id}/create-invoice`, 'POST', invoiceInput, user)).status, 403);
  const invoice = await request(`/invoices/work-sheets/${id}/create-invoice`, 'POST', invoiceInput);
  console.log('Field check: invoice draft status ' + invoice.status);
  assert.equal(invoice.status, 201); assert.equal(invoice.body.data.totalAmount, 172.55);
  assert.equal(invoice.body.data.items[0].title, templateInput.title);
  assert.equal(invoice.body.data.items[0].description, templateInput.description);
  assert.equal((await request(`/invoices/work-sheets/${id}/create-invoice`, 'POST', invoiceInput)).status, 409);
  const stored = await db.invoice.findUniqueOrThrow({ where: { id: invoice.body.data.id } });
  assert.equal(stored.customerSnapshot.address.street, 'Rechnungsstraße 2');
  // One open worksheet for subsequent visible browser QA; never a real customer.
  assert.equal((await request('/invoices/work-sheets', 'POST', { ...sheetInput, technicianName: 'Sichtprüfung' })).status, 201);
  const quote = await db.quote.create({ data: { id: 'field-lab-quote', organizationId: 'company-a', customerId: 'customer-company-a', number: 'ANG-LAB', totalAmount: 580,
    items: { create: { id: 'field-lab-quote-line', position: 1, description: templateInput.description, metadata: { positionTitle: templateInput.title }, quantity: 8, unit: 'Stk', unitPrice: 72.5 } } } });
  await db.project.update({ where: { id: 'project-company-a' }, data: { quoteId: quote.id } });
  const deliveryInput = { customerId: 'customer-company-a', deliveryDate: '2026-10-02', recipientName: 'Laborbauleiter', deliveryAddress: 'Baustellenweg 9\n34225 Baunatal', confirmation: 'CREATE_DELIVERY_NOTE', items: [{ quoteItemId: 'field-lab-quote-line', title: 'Stale client title', description: 'Stale client body', quantity: 8, deliveredQuantity: 5, unit: 'Stk' }] };
  const delivery = await request('/delivery/projects/project-company-a', 'POST', deliveryInput);
  console.log('Field check: delivery creation status ' + delivery.status);
  assert.equal(delivery.status, 201); const deliveryId = delivery.body.data.id;
  assert.equal(delivery.body.data.items[0].title, templateInput.title);
  assert.equal(delivery.body.data.items[0].description, templateInput.description);
  const options = await request('/delivery/projects/project-company-a/options');
  assert.equal(options.status, 200); assert.equal(Number(options.body.data.items[0].remainingQuantity), 3);
  assert.equal((await request(`/delivery/${deliveryId}`, 'GET', undefined, other)).status, 404);
  assert.equal((await request('/delivery/projects/project-company-a', 'POST', { ...deliveryInput, items: [{ ...deliveryInput.items[0], deliveredQuantity: 4 }] })).status, 409);
  console.log('Checking field-role price filtering through authenticated delivery proxy.');
  // Field users must not retrieve prices by requesting an options, detail, or list endpoint.
  for (const path of ['/delivery/projects/project-company-a/options', `/delivery/${deliveryId}`, '/delivery', '/delivery/projects/project-company-a']) {
    const result = await request(path, 'GET', undefined, user); assert.equal(result.status, 200);
    const data = Array.isArray(result.body.data) ? result.body.data[0] : result.body.data;
    for (const item of data.items) for (const key of ['unitPrice', 'unitPriceSnapshot', 'costPrice', 'costNote']) assert(!(key in item), `Field price leak at ${path}: ${key}`);
  }
  for (const orientation of ['portrait', 'landscape']) for (const path of [
    `/invoices/work-sheets/${id}/pdf?orientation=${orientation}`,
    `/invoices/work-sheets/${id}/pdf?orientation=${orientation}&paper=letterhead`,
    `/invoices/${invoice.body.data.id}/pdf?orientation=${orientation}`,
    `/delivery/${deliveryId}/pdf?orientation=${orientation}`,
  ]) { const result = await request(path); assert.equal(result.status, 200); assert.equal(result.pdf?.subarray(0, 4).toString(), '%PDF'); }
  // Read-only management analysis, with real database fixtures only in this disposable lab.
  // No emails are sent and no real business records or provider accounts are touched.
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const year = Number(today.slice(0, 4)); const month = Number(today.slice(5, 7));
  let billedCents = 0, costsCents = 0, previousCents = 0;
  const cents = (value: number) => (value / 100).toFixed(2);
  const LabDecimal = createRequire(resolve('services/invoice-service/package.json'))('@bauplan/database').Prisma.Decimal;
  const createInvoice = (number: string, date: string, net: string, status: string, currency = 'EUR', dueDate = new Date(`${year}-01-01T00:00:00Z`)) => db.invoice.create({ data: {
    organizationId: 'company-a', customerId: 'customer-company-a', projectId: 'project-company-a', number,
    issueDate: new Date(date + 'T00:00:00Z'), dueDate,
    subtotalAmount: net, taxAmount: new LabDecimal(net).times('0.19').toFixed(2), totalAmount: new LabDecimal(net).times('1.19').toFixed(2), status, currency,
    issuerSnapshot: stored.issuerSnapshot, customerSnapshot: { ...stored.customerSnapshot, customerOrderNumber: 'BE-LAB-2026', customerReference: 'Laborbauleiter' },
    items: { create: { description: 'Geländer nach freigegebener Zeichnung gefertigt.\nMontage und Funktionsprüfung vor Ort.', quantity: 1, unit: 'Psch.', unitPrice: net, taxRate: 19, metadata: { positionTitle: 'Fertigung und Montage', customerOrderPosition: 1 } } },
  } });
  for (let index = 1; index <= month; index++) {
    const suffix = String(index).padStart(2, '0');
    const current = 850000 + index * 42525; const previous = 700000 + index * 31000; const costs = 340000 + index * 12525;
    billedCents += current; costsCents += costs; previousCents += previous;
    await createInvoice(`RE-REPORT-${index}`, `${year}-${suffix}-01`, cents(current), index === month ? 'SENT' : 'PAID');
    await createInvoice(`RE-REPORT-PRIOR-${index}`, `${year - 1}-${suffix}-01`, cents(previous), 'PAID');
    await db.supplierInvoice.create({ data: { organizationId: 'company-a', supplierId: 'supplier-company-a', purchaseOrderId: 'order-company-a',
      number: `ER-REPORT-${index}`, invoiceNumber: `SUP-REPORT-${index}`, invoiceDate: new Date(`${year}-${suffix}-01T00:00:00Z`),
      dueDate: new Date(`${year}-12-31T00:00:00Z`), netAmount: cents(costs), status: index === month ? 'APPROVED' : 'PAID' } });
  }
  await createInvoice('RE-REPORT-OLD-OPEN', `${year - 3}-01-01`, '500.00', 'SENT');
  await createInvoice('RE-REPORT-CANCELLED', `${year}-01-01`, '999999.00', 'CANCELLED');
  await createInvoice('RE-REPORT-FOREIGN', `${year}-01-01`, '999999.00', 'SENT', 'USD');
  await createInvoice('RE-REPORT-FUTURE', `${year + 1}-01-01`, '999999.00', 'SENT');
  await db.purchaseOrder.update({ where: { id: 'order-company-a' }, data: { orderDate: new Date(`${year}-01-01T00:00:00Z`), status: 'RECEIVED', totalAmount: '25000.00' } });
  await db.supplierInvoice.create({ data: { organizationId: 'company-a', supplierId: 'supplier-company-a', purchaseOrderId: 'order-company-a', number: 'ER-REPORT-REVIEW', invoiceNumber: 'SUP-REVIEW', invoiceDate: new Date(`${year}-01-01T00:00:00Z`), dueDate: new Date(`${year}-12-31T00:00:00Z`), netAmount: '999.95', status: 'PENDING_REVIEW' } });
  const reportPath = `/invoices/management-report?year=${year}`;
  const reportResult = await request(reportPath);
  assert.equal(reportResult.status, 200); assert.equal(reportResult.cacheControl, 'private, no-store');
  const reportData = reportResult.body.data;
  assert.equal(reportData.organizationId, 'company-a');
  assert.equal(reportData.yearTotals.billedNet, cents(billedCents));
  assert.equal(reportData.previousYearTotals.billedNet, cents(previousCents));
  assert.equal(reportData.yearTotals.approvedCostsNet, cents(costsCents));
  assert.equal(reportData.yearTotals.documentBalanceNet, cents(billedCents - costsCents));
  assert.equal(reportData.yearTotals.ordersNet, '25000.00');
  assert.equal(reportData.yearTotals.draftNet, '145.00');
  assert.equal(reportData.yearTotals.reviewNet, '999.95');
  assert.equal(reportData.currentOpenItems.openReceivablesCount, 2); // Current + older open, not paid/future/foreign.
  assert.equal(reportData.quality.excludedCurrencyCount, 1); assert.equal(reportData.quality.futureDocumentCount, 1);
  assert.equal(reportData.quality.accountingComplete, false);
  assert.equal((await request(reportPath, 'GET', undefined, user)).status, 403);
  const secondFirm = await request(reportPath, 'GET', undefined, other);
  assert.equal(secondFirm.status, 200); assert.equal(secondFirm.body.data.organizationId, 'company-b');
  assert.equal(secondFirm.body.data.yearTotals.billedNet, '0.00'); assert.equal(secondFirm.body.data.currentOpenItems.openReceivablesCount, 0);
  for (const query of ['', '?year=2026.0', '?year=1999', `?year=${year + 1}`, `?year=${year}&organizationId=company-b`, `?year=${year}&year=${year}`]) assert.equal((await request('/invoices/management-report' + query)).status, 400);
  const anonymous = await fetch(base + '/api' + reportPath); assert.equal(anonymous.status, 401);
  const evidencePath = `/invoices/management-report/documents?year=${year}`;
  for (const [kind, total, count] of [
    ['billed', reportData.yearTotals.billedNet, reportData.yearTotals.billedCount],
    ['costs', reportData.yearTotals.approvedCostsNet, reportData.yearTotals.approvedCostsCount],
    ['open', reportData.currentOpenItems.openReceivablesGross, 2],
  ] as const) {
    const result = await request(`${evidencePath}&kind=${kind}`);
    assert.equal(result.status, 200); assert.equal(result.cacheControl, 'private, no-store');
    assert.equal(result.body.data.organizationId, 'company-a');
    assert.equal(result.body.data.totalAmount, total); assert.equal(result.body.data.totalCount, count);
    assert.equal(result.body.data.rows.length, count);
    assert.equal(result.body.data.basis, kind === 'open' ? 'gross' : 'net');
    assert.equal((await request(`${evidencePath}&kind=${kind}`, 'GET', undefined, user)).status, 403);
    const foreign = await request(`${evidencePath}&kind=${kind}`, 'GET', undefined, other);
    assert.equal(foreign.body.data.totalCount, 0); assert.deepEqual(foreign.body.data.rows, []);
  }
  const firstMonth = await request(`${evidencePath}&kind=billed&month=1`);
  assert.equal(firstMonth.body.data.totalAmount, reportData.months[0].billedNet);
  assert.equal((await request(`${evidencePath}&kind=billed&page=1`)).body.data.rows.length, 0);
  for (const suffix of ['&kind=open&month=1', '&kind=billed&month=13', '&kind=billed&organizationId=company-b', '&kind=billed&page=-1']) assert.equal((await request(evidencePath + suffix)).status, 400);
  assert.equal((await fetch(base + '/api' + evidencePath + '&kind=billed')).status, 401);
  const invoiceDetailPath = `/invoices/management-report/documents/invoice/${invoice.body.data.id}`;
  const invoiceDetail = await request(invoiceDetailPath);
  assert.equal(invoiceDetail.status, 200); assert.equal(invoiceDetail.cacheControl, 'private, no-store');
  assert.equal(invoiceDetail.body.data.netAmount, '145.00'); assert.equal(invoiceDetail.body.data.grossAmount, '172.55');
  assert.equal(invoiceDetail.body.data.lines[0].title, templateInput.title);
  assert.equal(invoiceDetail.body.data.lines[0].netAmount, '145.00');
  const supplier = await db.supplierInvoice.findFirstOrThrow({ where: { organizationId: 'company-a', number: `ER-REPORT-${month}` } });
  const supplierDetailPath = `/invoices/management-report/documents/supplier_invoice/${supplier.id}`;
  const noOriginal = await request(supplierDetailPath);
  assert.equal(noOriginal.body.data.original, null); assert.equal(noOriginal.body.data.grossAmount, null);
  assert.equal(noOriginal.body.data.netAmount, cents(340000 + month * 12525));
  const originalPath = supplierDetailPath + '/original';
  assert.equal((await request(originalPath)).status, 404);
  const pdfSource = await request(`/invoices/${invoice.body.data.id}/pdf?orientation=portrait`);
  const originalBytes = pdfSource.pdf!;
  await db.supplierInvoiceOriginal.create({ data: { organizationId: 'company-a', supplierInvoiceId: supplier.id,
    fileName: 'Original-Labortest.pdf', mimeType: 'application/pdf', byteSize: originalBytes.length,
    sha256: createHash('sha256').update(originalBytes).digest('hex'), content: originalBytes, createdBy: 'local-test' } });
  assert.equal((await request(supplierDetailPath)).body.data.original.fileName, 'Original-Labortest.pdf');
  const originalDownload = await request(originalPath);
  assert.equal(originalDownload.status, 200); assert.equal(originalDownload.cacheControl, 'private, no-store');
  assert.deepEqual(originalDownload.original, originalBytes);
  for (const path of [invoiceDetailPath, supplierDetailPath, originalPath]) {
    assert.equal((await request(path, 'GET', undefined, user)).status, 403);
    assert.equal((await request(path, 'GET', undefined, other)).status, 404);
    assert.equal((await fetch(base + '/api' + path)).status, 401);
    assert.equal((await request(path + '?organizationId=company-b')).status, 400);
  }
  await assert.rejects(() => db.supplierInvoiceOriginal.update({ where: { supplierInvoiceId: supplier.id }, data: { sha256: '0'.repeat(64) } }), /supplier_invoice_original_is_immutable/);
  // A deliberately inconsistent new fixture exercises download integrity without changing a stored original.
  const corruptInvoice = await db.supplierInvoice.findFirstOrThrow({ where: { organizationId: 'company-a', number: 'ER-REPORT-REVIEW' } });
  await db.supplierInvoiceOriginal.create({ data: { organizationId: 'company-a', supplierInvoiceId: corruptInvoice.id,
    fileName: 'Inconsistent-Labortest.pdf', mimeType: 'application/pdf', byteSize: originalBytes.length,
    sha256: '0'.repeat(64), content: originalBytes, createdBy: 'local-test' } });
  assert.equal((await request(`/invoices/management-report/documents/supplier_invoice/${corruptInvoice.id}/original`)).status, 503);
  // Real database date filters must partition the same current portfolio as the overview.
  // These synthetic invoices exist only inside this lab's freshly created database.
  const dueCases = [['overdue_1_30', -1], ['overdue_31_60', -31], ['overdue_61_90', -61], ['overdue_90_plus', -91], ['today', 0], ['next_7', 1], ['next_30', 8], ['later', 31]] as const;
  for (const [key, offset] of dueCases) {
    const dueDate = new Date(new Date(today + 'T00:00:00Z').getTime() + offset * 86400000);
    await createInvoice(`RE-DUE-${key}`, today, '10.00', 'SENT', 'EUR', dueDate);
    await db.supplierInvoice.create({ data: { organizationId: 'company-a', supplierId: 'supplier-company-a', purchaseOrderId: 'order-company-a',
      number: `ER-DUE-${key}`, invoiceNumber: `SUP-DUE-${key}`, invoiceDate: new Date(today + 'T00:00:00Z'), dueDate, netAmount: '7.33', status: 'APPROVED' } });
  }
  const dueReport = (await request(reportPath)).body.data;
  for (const [key] of dueCases) {
    const baseline = reportData.dueSchedule.find((row: any) => row.key === key);
    const row = dueReport.dueSchedule.find((row: any) => row.key === key);
    assert.equal(row.receivablesGross, new LabDecimal(baseline.receivablesGross).plus('11.90').toFixed(2));
    assert.equal(row.supplierNet, new LabDecimal(baseline.supplierNet).plus('7.33').toFixed(2));
    for (const kind of ['open', 'supplier_open']) {
      // A historical year cannot turn current due items into historical balances.
      const path = `/invoices/management-report/documents?year=${year - 1}&kind=${kind}&dueBucket=${key}`;
      const result = await request(path);
      assert.equal(result.status, 200); assert.equal(result.cacheControl, 'private, no-store');
      assert.equal(result.body.data.month, null); assert.equal(result.body.data.dueBucket, key);
      assert.equal(result.body.data.totalAmount, kind === 'open' ? row.receivablesGross : row.supplierNet);
      assert.equal(result.body.data.totalCount, kind === 'open' ? row.receivablesCount : row.supplierCount);
      assert.equal(result.body.data.basis, kind === 'open' ? 'gross' : 'net');
      assert(result.body.data.rows.some((document: any) => document.number === `${kind === 'open' ? 'RE' : 'ER'}-DUE-${key}`));
      assert.equal((await request(path, 'GET', undefined, user)).status, 403);
      assert.equal((await request(path, 'GET', undefined, other)).body.data.totalCount, 0);
    }
  }
  for (const suffix of ['&kind=supplier_open&month=1', '&kind=open&dueBucket=unknown', '&kind=costs&dueBucket=today', '&kind=open&dueBucket=today&dueBucket=today', '&kind=supplier_open&organizationId=company-b']) assert.equal((await request(evidencePath + suffix)).status, 400);
  assert.equal((await request(`${evidencePath}&kind=supplier_open`)).body.data.totalAmount, dueReport.currentOpenItems.openSupplierNet);
  // Controlled failure of one source must produce 503, never partial success or zero figures.
  await db.$executeRawUnsafe('ALTER TABLE "SupplierInvoice" RENAME TO "ReportUnavailableSupplierInvoice"');
  try { assert.equal((await request(reportPath)).status, 503); assert.equal((await request(`${evidencePath}&kind=costs`)).status, 503); assert.equal((await request(`${evidencePath}&kind=supplier_open&dueBucket=today`)).status, 503); }
  finally { await db.$executeRawUnsafe('ALTER TABLE "ReportUnavailableSupplierInvoice" RENAME TO "SupplierInvoice"'); }
  assert.equal((await request(reportPath)).status, 200);
  // Manual customer receipts: migrated real PostgreSQL, real JWT and production routers.
  const payInvoice = await createInvoice('RE-ZAHLUNG-LAB', today, '100.00', 'SENT', 'EUR', new Date(new Date(today + 'T00:00:00Z').getTime() - 86400000));
  const payPath = `/invoices/${payInvoice.id}/payments`;
  const beforePayments = (await request(reportPath)).body.data;
  const receiptInput = (amount: string, reference: string) => ({ amount, paymentDate: today, method: 'BANK_TRANSFER', reference, note: 'Geprüfter Labor-Kontoauszug', idempotencyKey: randomUUID(), confirmation: 'RECORD_MANUAL_PAYMENT' });
  const firstInput = receiptInput('30.00', 'Kontoauszug LAB-001');
  assert.equal((await request(payPath, 'GET', undefined, user)).status, 403);
  assert.equal((await request(payPath, 'GET', undefined, other)).status, 404);
  assert.equal((await request(payPath, 'POST', firstInput, user)).status, 403);
  assert.equal((await request(payPath, 'POST', firstInput, other)).status, 404);
  for (const patch of [{ amount: 30 }, { amount: '30.001' }, { organizationId: 'company-b' }, { recordedBy: 'forged' }, { confirmation: null }, { paymentDate: `${year + 1}-01-01` }]) assert.equal((await request(payPath, 'POST', { ...firstInput, ...patch })).status, 400);
  assert.equal((await request(`/invoices/${payInvoice.id}/status`, 'PATCH', { status: 'PAID' })).status, 409);
  const first = await request(payPath, 'POST', firstInput); assert.equal(first.status, 201); assert.equal(first.body.data.balanceAmount, '89.00'); assert.equal(first.body.data.status, 'OVERDUE');
  assert.equal((await request(payPath, 'POST', firstInput)).status, 200);
  assert.equal((await request(payPath, 'POST', { ...firstInput, amount: '31.00' })).status, 409);
  assert.equal((await request(payPath, 'POST', { ...firstInput, idempotencyKey: randomUUID() })).status, 409);
  assert.equal((await request(payPath, 'POST', receiptInput('89.01', 'LAB-overpaid'))).status, 409);
  const secondInput = receiptInput('20.00', 'Kontoauszug LAB-002');
  const concurrentSame = await Promise.all([request(payPath, 'POST', secondInput), request(payPath, 'POST', secondInput)]);
  assert.deepEqual(concurrentSame.map(row => row.status).sort(), [200, 201]);
  const concurrentDifferent = await Promise.all([request(payPath, 'POST', receiptInput('40.00', 'Kontoauszug LAB-003')), request(payPath, 'POST', receiptInput('40.00', 'Kontoauszug LAB-004'))]);
  assert.deepEqual(concurrentDifferent.map(row => row.status).sort(), [201, 409]);
  const partial = (await request(payPath)).body.data; assert.equal(partial.receivedAmount, '90.00'); assert.equal(partial.balanceAmount, '29.00');
  assert.equal(partial.entries.length, 3); assert(partial.entries.every((row: any) => row.recordedBy !== 'forged'));
  const paymentActor = await db.user.findUniqueOrThrow({ where: { id: partial.entries[0].recordedBy } }); assert.equal(paymentActor.organizationId, 'company-a'); assert.equal(paymentActor.role, 'MANAGER');
  const afterPartial = (await request(reportPath)).body.data;
  assert.equal(afterPartial.yearTotals.billedNet, beforePayments.yearTotals.billedNet);
  assert.equal(afterPartial.currentOpenItems.openReceivablesGross, new LabDecimal(beforePayments.currentOpenItems.openReceivablesGross).minus('90.00').toFixed(2));
  const partialEvidence = (await request(`${evidencePath}&kind=open`)).body.data;
  assert.equal(partialEvidence.totalAmount, afterPartial.currentOpenItems.openReceivablesGross);
  assert.equal(partialEvidence.rows.find((row: any) => row.id === payInvoice.id).amount, '29.00');
  assert.equal((await request(`/invoices/management-report/documents/invoice/${payInvoice.id}`)).body.data.balanceAmount, '29.00');
  const full = await request(payPath, 'POST', receiptInput('29.00', 'Kontoauszug LAB-005')); assert.equal(full.status, 201); assert.equal(full.body.data.status, 'PAID'); assert.equal(full.body.data.balanceAmount, '0.00');
  assert.equal((await request(payPath, 'POST', receiptInput('0.01', 'LAB-too-much'))).status, 409);
  assert.equal((await request(`/invoices/${payInvoice.id}/status`, 'PATCH', { status: 'OVERDUE' })).status, 409);
  assert.equal((await request(`${evidencePath}&kind=open`)).body.data.totalCount, beforePayments.currentOpenItems.openReceivablesCount - 1);
  const reversalInput = { reason: 'Falscher Zahlungseingang zugeordnet', idempotencyKey: randomUUID(), confirmation: 'REVERSE_MANUAL_PAYMENT' };
  const reversalPath = `${payPath}/${full.body.entryId}/reversals`;
  assert.equal((await request(reversalPath, 'POST', reversalInput, user)).status, 403);
  assert.equal((await request(reversalPath, 'POST', reversalInput, other)).status, 404);
  const reversed = await request(reversalPath, 'POST', reversalInput); assert.equal(reversed.status, 201); assert.equal(reversed.body.data.balanceAmount, '29.00'); assert.equal(reversed.body.data.status, 'OVERDUE');
  assert.equal((await request(reversalPath, 'POST', reversalInput)).status, 200);
  assert.equal((await request(reversalPath, 'POST', { ...reversalInput, idempotencyKey: randomUUID() })).status, 409);
  assert.equal((await request(`/invoices/${payInvoice.id}/status`, 'PATCH', { status: 'CANCELLED' })).status, 409);
  await assert.rejects(() => db.invoicePayment.update({ where: { id: first.body.entryId }, data: { reference: 'Manipuliert' } }));
  await assert.rejects(() => db.invoicePayment.delete({ where: { id: first.body.entryId } }));
  await assert.rejects(() => db.invoice.update({ where: { id: payInvoice.id }, data: { totalAmount: '999.00' } }));
  await assert.rejects(() => db.invoicePayment.create({ data: { organizationId: 'company-a', invoiceId: payInvoice.id, kind: 'RECEIPT', amount: '29.00', paymentDate: new Date(today), method: 'BANK_TRANSFER', reference: 'LAB-BYPASS-FULL', recordedBy: paymentActor.id, idempotencyKey: randomUUID(), requestHash: 'test-only' } }));
  assert.equal((await request(payPath)).body.data.balanceAmount, '29.00');
  await assert.rejects(() => db.invoicePayment.create({ data: { organizationId: 'company-a', invoiceId: payInvoice.id, kind: 'REVERSAL', amount: '29.01', paymentDate: new Date(today), method: 'BANK_TRANSFER', reference: 'Kontoauszug LAB-005', note: 'Invalid reversal', reversalOfId: full.body.entryId, recordedBy: paymentActor.id, idempotencyKey: randomUUID(), requestHash: 'test-only' } }));
  const paidLegacy = await createInvoice('RE-LEGACY-PAID-LAB', today, '1.00', 'PAID');
  const legacy = (await request(`/invoices/${paidLegacy.id}/payments`)).body.data; assert(legacy.legacyPaid); assert.equal(legacy.receivedAmount, '0.00');
  assert.equal((await request(`/invoices/${paidLegacy.id}/payments`, 'POST', receiptInput('0.10', 'LAB-legacy'))).status, 409);
  assert.equal((await request(`/invoices/${invoice.body.data.id}/payments`, 'POST', receiptInput('0.10', 'LAB-draft'))).status, 409);
  assert.equal((await request(payPath + '?organizationId=company-b')).status, 400);
  // Reserve correction capacity: 500 receipts may always get their 500 reversals.
  const capInvoice = await createInvoice('RE-ZAHLUNG-LIMIT-LAB', today, '100.00', 'SENT', 'EUR', new Date(today));
  await db.$transaction(async (tx: any) => {
    await tx.invoicePayment.createMany({ data: Array.from({ length: 500 }, (_, index) => ({ organizationId: 'company-a', invoiceId: capInvoice.id, kind: 'RECEIPT', amount: '0.01', paymentDate: new Date(today), method: 'CASH', reference: `LAB-CAP-${index}`, recordedBy: paymentActor.id, idempotencyKey: randomUUID(), requestHash: 'test-only' })) });
  }, { timeout: 30000 });
  const capPath = `/invoices/${capInvoice.id}/payments`; const capData = (await request(capPath)).body.data;
  assert.equal(capData.entries.length, 500); assert.equal(capData.balanceAmount, '114.00'); assert.equal(capData.canRecord, false);
  assert.equal((await request(capPath, 'POST', receiptInput('0.01', 'LAB-CAP-extra'))).status, 409);
  const capOriginal = capData.entries[0];
  assert.equal((await request(`${capPath}/${capOriginal.id}/reversals`, 'POST', { ...reversalInput, idempotencyKey: randomUUID() })).status, 201);
  await db.$transaction(async (tx: any) => {
    await tx.invoicePayment.createMany({ data: capData.entries.slice(1).map((row: any) => ({ organizationId: 'company-a', invoiceId: capInvoice.id, kind: 'REVERSAL', amount: '0.01', paymentDate: new Date(today), method: 'CASH', reference: row.reference, note: 'LAB-CAP Korrektur', reversalOfId: row.id, recordedBy: paymentActor.id, idempotencyKey: randomUUID(), requestHash: 'test-only' })) });
  }, { timeout: 30000 });
  const correctedCap = (await request(capPath)).body.data; assert.equal(correctedCap.entries.length, 1000); assert.equal(correctedCap.balanceAmount, '119.00'); assert.equal(correctedCap.receivedAmount, '0.00');
  assert.equal((await request(capPath, 'POST', receiptInput('0.01', 'LAB-CAP-extra-2'))).status, 409);
  await db.$executeRawUnsafe('ALTER TABLE "InvoicePayment" RENAME TO "UnavailableInvoicePayment"');
  try { assert.equal((await request(payPath)).status, 503); assert.equal((await request(reportPath)).status, 503); assert.equal((await request(`${evidencePath}&kind=open`)).status, 503); }
  finally { await db.$executeRawUnsafe('ALTER TABLE "UnavailableInvoicePayment" RENAME TO "InvoicePayment"'); }
  const { rehearseBankStatementImport } = await import('./rehearse-bank-statement-import');
  await rehearseBankStatementImport({ db, request, user, other, today, payPath, reportPath, actorId: paymentActor.id });
  console.log('PASS: manual receipts/reversals reconcile open report and evidence without changing revenue; replay, simultaneous writes, overpayment, duplicates, immutable database guards, legacy paid, real JWT roles/tenants and source failure verified.');
  console.log('PASS: all eight customer/supplier due buckets reconcile with current open items and exact database-filtered evidence; historical year, real JWT roles/tenants, invalid scopes and missing source verified.');
  console.log('PASS: management document details retain headings/decimal totals; original bytes are identical, corruption refuses download, real JWT role/tenant/no-store/query checks pass.');
  console.log('PASS: management evidence sums reconcile with overview; monthly filters, gross open items, pagination, strict queries, JWT roles/tenants and unavailable source verified.');
  console.log('PASS: management month/year/prior-year decimal totals, drafts/review/currency/future exclusions, orders counted only as reference, actual open items, no-store, real JWT role/tenant spoof protection and source failure without partial figures.');
  console.log('PASS: real JWT gateway → catalog → field worksheet → signature → manager pricing → invoice draft; text, addresses, role spoofing, tenant isolation and duplicate protection.');
  console.log('PASS: real JWT delivery source text, ordered 8 / delivered 5 / remaining 3, overdelivery rejection and field-role price filtering in options/detail/lists; PDFs through authenticated proxy in both formats.');
}
