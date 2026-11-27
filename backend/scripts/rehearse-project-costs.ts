import assert from 'node:assert/strict';

/** Disposable fixture only, invoked after the fresh loopback supplier-document laboratory. */
export async function rehearseProjectCosts({ db, request, pdf, managerToken, userToken, otherToken, orderId }: {
  db: any; request: (path: string, method?: string, body?: unknown, token?: string, pdf?: Buffer) => Promise<any>;
  pdf: (text: string) => Promise<Buffer>; managerToken: string; userToken: string; otherToken: string; orderId: string;
}) {
  const reportPath = '/projects/supplier-doc-project/costs';
  const report = async () => { const result = await request(reportPath); assert.equal(result.status, 200, JSON.stringify(result.body)); return result.body.data; };
  const mainOrder = await db.purchaseOrder.findUniqueOrThrow({ where: { id: orderId }, include: { lines: true } });
  assert.equal((await request(reportPath, 'GET', undefined, userToken)).status, 403);
  assert.equal((await request(reportPath, 'GET', undefined, otherToken)).status, 404);
  assert.equal((await request(reportPath, 'GET', undefined, '')).status, 401);
  assert.equal((await request(reportPath + '?tenant=company-b')).status, 400);
  let costs = await report(); assert.equal(costs.totals[0].approvedNet, '0.00'); assert.equal(costs.totals[0].openCommitmentNet, '800.00');
  assert.equal(costs.totals[0].receivedUninvoicedNet, '1200.00');
  async function createInvoice(number: string, quantity: number) {
    const order = await db.purchaseOrder.findUniqueOrThrow({ where: { id: orderId } });
    const result = await request('/supplier-invoices', 'POST', { purchaseOrderId: orderId, invoiceNumber: number,
      invoiceDate: '2026-10-01', dueDate: '2026-10-31', currency: 'EUR', expectedOrderVersion: order.version,
      lines: [{ purchaseOrderLineId: mainOrder.lines[0].id, quantity, unitPrice: 20 }] });
    assert.equal(result.status, 201, JSON.stringify(result.body)); return result.body.data;
  }
  const first = await createInvoice('RE-KOSTEN-1', 30);
  costs = await report(); assert.equal(costs.totals[0].approvedNet, '0.00'); assert.equal(costs.totals[0].reviewNet, '600.00');
  assert.equal((await request(`/supplier-invoices/${first.id}/approve`, 'POST', { expectedVersion: first.version })).status, 409);
  const original = await pdf('Rechnung RE-KOSTEN-1\nBE-DOK-1\nProfil 30 Stück zu 20,00 EUR\nNetto 600,00 EUR\nLaborbeleg, keine echte Firmenrechnung');
  assert.equal((await request(`/supplier-invoices/${first.id}/original`, 'PUT', undefined, managerToken, original)).status, 201);
  const approved = await request(`/supplier-invoices/${first.id}/approve`, 'POST', { expectedVersion: first.version });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  costs = await report(); assert.equal(costs.totals[0].approvedNet, '600.00'); assert.equal(costs.totals[0].reviewNet, '0.00');
  assert.equal(costs.totals[0].receivedUninvoicedNet, '600.00'); assert(costs.entries[0].original); assert.equal(costs.quality.legacyAllocationCount, 0);
  const pending = await createInvoice('RE-KOSTEN-OFFEN', 10); assert.equal((await report()).totals[0].reviewNet, '200.00');
  const rejected = await createInvoice('RE-KOSTEN-ABGELEHNT', 2);
  assert.equal((await request(`/supplier-invoices/${rejected.id}/reject`, 'POST', { expectedVersion: rejected.version,
    reason: 'Doppelte Lieferantenabrechnung im Labor', confirmation: 'REJECT_SUPPLIER_INVOICE' })).status, 200);
  assert.equal((await report()).totals[0].reviewNet, '200.00');

  // Seed a collective-invoice boundary fixture; approval and the cost report use production HTTP routes.
  await db.project.create({ data: { id: 'supplier-cost-second-project', organizationId: 'company-a', number: 'P-KOSTEN-2', name: 'Zweites Laborprojekt', customerId: 'supplier-doc-customer' } });
  const otherOrder = await db.purchaseOrder.create({ data: { organizationId: 'company-a', supplierId: 'supplier-company-a', projectId: 'supplier-cost-second-project',
    number: 'BE-KOSTEN-2', status: 'RECEIVED', currency: 'EUR', totalAmount: 100,
    lines: { create: { inventoryItemId: 'supplier-doc-material', quantity: 10, receivedQuantity: 10, unitPrice: 10, totalPrice: 100 } } }, include: { lines: true } });
  const combined = await db.$transaction(async (tx: any) => tx.supplierInvoice.create({ data: {
    organizationId: 'company-a', supplierId: 'supplier-company-a', purchaseOrderId: orderId,
    number: 'ER-KOSTEN-SAMMEL', invoiceNumber: 'RE-KOSTEN-SAMMEL', invoiceDate: new Date('2026-10-02'), dueDate: new Date('2026-10-31'),
    status: 'PENDING_REVIEW', matchStatus: 'MATCHED', netAmount: 400, currency: 'EUR',
    lines: { create: [
      { purchaseOrderLineId: mainOrder.lines[0].id, description: 'Profil Projekt 1', unit: 'Stk.', quantity: 10, unitPrice: 20, netAmount: 200, priceDeviationPercent: 0 },
      { purchaseOrderLineId: otherOrder.lines[0].id, description: 'Profil Projekt 2', unit: 'Stk.', quantity: 10, unitPrice: 10, netAmount: 100, priceDeviationPercent: 0 },
    ] },
    orderAllocations: { create: [ { purchaseOrderId: orderId, allocatedNetAmount: 250 },
      { purchaseOrderId: otherOrder.id, allocatedNetAmount: 150 } ] },
    ancillaryCosts: { create: { invoiceLineNumber: 3, description: 'Gemeinsame Rüstkosten', costType: 'SETUP', netAmount: 100,
      allocationMethod: 'EQUAL_ORDERS', confirmedBy: 'synthetic-lab', allocations: { create: [
        { purchaseOrderId: orderId, projectId: 'supplier-doc-project', allocatedNetAmount: 50, sharePercent: 50 },
        { purchaseOrderId: otherOrder.id, projectId: 'supplier-cost-second-project', allocatedNetAmount: 50, sharePercent: 50 },
      ] } } },
  }, include: { lines: true } }));
  const combinedOriginal = await pdf('Sammelrechnung RE-KOSTEN-SAMMEL\nBE-DOK-1: Profil 10 Stk. 200,00 EUR\nBE-KOSTEN-2: Profil 10 Stk. 100,00 EUR\nGemeinsame Rüstkosten 100,00 EUR\nNetto 400,00 EUR\nNur Testdaten');
  assert.equal((await request(`/supplier-invoices/${combined.id}/original`, 'PUT', undefined, managerToken, combinedOriginal)).status, 201);
  assert.equal((await report()).totals[0].reviewNet, '450.00');
  const combinedApproval = await request(`/supplier-invoices/${combined.id}/approve`, 'POST', { expectedVersion: combined.version });
  assert.equal(combinedApproval.status, 200, JSON.stringify(combinedApproval.body));
  costs = await report(); assert.equal(costs.totals[0].approvedNet, '850.00'); assert.equal(costs.totals[0].ancillaryNet, '50.00');
  assert.equal(costs.totals[0].receivedUninvoicedNet, '400.00'); assert.equal(costs.totals[0].priceVarianceNet, '0.00');
  assert.equal(costs.totals[0].reviewNet, '200.00'); assert.equal(costs.totals[0].approvedInvoiceCount, 2);
  const projectTwo = await request('/projects/supplier-cost-second-project/costs'); assert.equal(projectTwo.status, 200);
  assert.equal(projectTwo.body.data.totals[0].approvedNet, '150.00');
  assert(costs.entries.filter((row: any) => row.invoiceId === combined.id).every((row: any) => row.fullInvoiceNet === '400.00'));

  const counts = async () => Promise.all([db.supplierInvoice.count(), db.procurementAuditEvent.count(), db.goodsReceipt.count(), db.supplierInvoiceOrderAllocation.count(),
    db.purchaseOrder.findUnique({ where: { id: orderId }, select: { version: true } })]);
  const before = await counts(); for (let i = 0; i < 3; i++) assert.equal((await report()).totals[0].approvedNet, '850.00');
  assert.deepEqual(await counts(), before); // No cost-copy, audit mutation or commercial-version change on GET.
  await db.supplierInvoiceLine.update({ where: { id: combined.lines[0].id }, data: { netAmount: 201 } });
  try { const invalid = await request(reportPath); assert.equal(invalid.status, 503); assert.deepEqual(invalid.body, { error: 'project_cost_report_unavailable' }); }
  finally { await db.supplierInvoiceLine.update({ where: { id: combined.lines[0].id }, data: { netAmount: 200 } }); }
  await db.$executeRawUnsafe('ALTER TABLE "SupplierInvoiceAncillaryCostAllocation" RENAME TO "SupplierCostLabMissingTable"');
  try { const unavailable = await request(reportPath); assert.equal(unavailable.status, 503); assert.deepEqual(unavailable.body, { error: 'project_cost_report_unavailable' }); }
  finally { await db.$executeRawUnsafe('ALTER TABLE "SupplierCostLabMissingTable" RENAME TO "SupplierInvoiceAncillaryCostAllocation"'); }
  assert.equal((await report()).totals[0].approvedNet, '850.00'); assert.equal((await db.supplierInvoice.findUnique({ where: { id: pending.id } })).status, 'PENDING_REVIEW');
  console.log('PASS project purchase costs: real create/original/approval/rejection APIs; pending excluded; collective fixture with shared setup reconciles both projects; read-only repeated reports; JWT tenant/role isolation; corrupted sources and missing tables fail closed.');
}
