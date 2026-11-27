// Actual HTTP handlers, fake transaction/database only. NOT a PostgreSQL test.
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import express from 'express';
import { getPrismaClient, Prisma } from '@bauplan/database';
import { documentCommercialTotals, storedDocumentAdjustment, type SameDayAdvanceEvidence } from '@bauplan/common';
import { organizationContext } from '../src/middleware/organization';
import { invoiceDocumentAdjustment } from '../src/domain/invoiceDocumentAdjustment';
import { currentFinalAdvancePayments, loadOrderAdvancePayments } from '../src/domain/orderAdvancePayments';
import { chainHash } from '../src/domain/customerOrderConfirmation';

test('document terms traverse actual AB creation, approval and invoice handlers unchanged', async t => {
  const router = (await import('../src/routes/customerOrderConfirmations')).default;
  const db = getPrismaClient(); let quote: any; let confirmation: any; let invoice: any; let invoiceWrites = 0;
  let communicatedQuote: { taxTreatment: string; taxRate: number; netAmount: string; taxAmount: string; grossAmount: string } | null = null;
  let billingRows: any[] = [];
  const organization = { id: 'company-a', name: 'Muster GmbH', legalName: 'Muster GmbH', street: 'Werkstraße 7', postalCode: '34117', city: 'Kassel', countryCode: 'DE', taxNumber: 'SYNTHETIC' };
  const customer = { id: 'customer-a', number: 'K-1', legalName: 'Kunde GmbH', status: 'ACTIVE', roles: ['CUSTOMER'], addresses: [{ type: 'BILLING', street: 'Kundenweg 2', postalCode: '34131', city: 'Kassel', countryCode: 'DE', isDefault: true }], legacyAddress: null };
  const project = { id: 'project-a', organizationId: 'company-a', customerId: 'customer-a', quoteId: 'quote-a', name: 'Halle', status: 'ACTIVE' };
  const reset = (term: any, rate = 19) => {
    const rows = [{ quantity: new Prisma.Decimal(2), unitPrice: new Prisma.Decimal(90) }, { quantity: new Prisma.Decimal(1), unitPrice: new Prisma.Decimal(112.5) }];
    const totals = documentCommercialTotals(rows, rate, term);
    quote = { id: 'quote-a', organizationId: 'company-a', number: 'ANG-2026-0042', customerId: customer.id, currency: 'EUR', status: 'APPROVED', updatedAt: new Date('2026-10-09T10:00:00.000Z'), validUntil: null, totalAmount: new Prisma.Decimal(totals.subtotalAmount), customer,
      items: rows.map((line, index) => ({ ...line, id: `item-${index}`, position: index + 1, description: `Leistung ${index + 1}`, unit: 'm', category: null, metadata: { documentAdjustment: term, positionTitle: 'Montage', quoteContext: { projectName: 'Halle' } } })) };
    confirmation = null; invoice = null; invoiceWrites = 0; communicatedQuote = null; billingRows = []; return totals;
  };
  const scoped = (where: any) => { assert.equal(where.organizationId, 'company-a'); };
  const tx: any = {
    $queryRaw: async (sql: any) => {
      if (sql.sql.includes('FROM "Quote"') && sql.sql.includes('FOR UPDATE')) { assert.equal(sql.values[0], 'quote-a'); assert(['company-a', 'company-b'].includes(sql.values[1])); }
      if (sql.sql.includes('FOR UPDATE OF invoice')) assert.deepEqual(sql.values, ['company-a', 'ab-a']);
      return [];
    },
    documentTemplateProfile: { findMany: async () => [] },
    organization: { findUniqueOrThrow: async () => organization },
    quote: { findFirst: async (args: any) => args.where.organizationId === quote.organizationId && args.where.id === quote.id ? quote : null },
    quoteDispatch: { findFirst: async (args: any) => { scoped(args.where); return communicatedQuote ? { snapshot: { quote: communicatedQuote } } : null; } },
    project: { findFirst: async (args: any) => { scoped(args.where); return !args.where.id || args.where.id === project.id ? project : null; } },
    businessPartner: { findFirst: async (args: any) => { scoped(args.where); return customer; } },
    customerOrderConfirmation: {
      findFirst: async (args: any) => confirmation && args.where.organizationId === 'company-a' ? confirmation : null,
      findMany: async () => [],
      create: async (args: any) => { scoped(args.data); confirmation = { ...args.data, id: 'ab-a', version: 1, status: 'DRAFT', invoiceId: null, invoice: null }; return confirmation; },
      update: async (args: any) => { assert.equal(args.where.id, confirmation.id); const { version, ...data } = args.data; Object.assign(confirmation, data); if (version?.increment) confirmation.version += version.increment; if (data.invoiceId) confirmation.invoice = { id: invoice.id, number: invoice.number, status: invoice.status }; return confirmation; },
    },
    invoice: {
      count: async () => invoice ? 1 : 0, findMany: async () => [],
      create: async (args: any) => { scoped(args.data); invoiceWrites++; invoice = { ...args.data, id: invoiceWrites === 1 ? 'invoice-a' : `invoice-${invoiceWrites}`, status: 'DRAFT', items: args.data.items.create, payments: [] }; return invoice; },
    },
    customerOrderBillingInvoice: {
      count: async ({ where }: any) => { scoped(where); return billingRows.filter(row => row.orderConfirmationId === where.orderConfirmationId && row.invoice.status !== 'CANCELLED').length; },
      findFirst: async ({ where }: any) => { scoped(where); return billingRows.find(row => row.idempotencyKey === where.idempotencyKey) ?? null; },
      findMany: async ({ where }: any) => { scoped(where); return billingRows.filter(row => row.orderConfirmationId === where.orderConfirmationId && (!where.billingType || row.billingType === where.billingType)); },
      create: async ({ data }: any) => {
        scoped(data);
        const row = { id: `billing-${billingRows.length + 1}`, deductedAdvanceNet: new Prisma.Decimal(0), deductedAdvanceTax: new Prisma.Decimal(0),
          deductedAdvanceTotal: new Prisma.Decimal(0), createdAt: new Date(), ...data, invoice };
        billingRows.push(row);
        return row;
      },
    },
  };
  const transaction = mock.method(db, '$transaction', async (run: (tx: any) => Promise<unknown>) => run(tx));
  const app = express(); app.use(express.json()); app.use('/invoices', organizationContext, router);
  const server = app.listen(0, '127.0.0.1'); await new Promise<void>(resolve => server.once('listening', resolve));
  const port = (server.address() as { port: number }).port;
  const request = async (suffix: string, body: unknown, role = 'MANAGER', tenant = 'company-a') => {
    const response = await fetch(`http://127.0.0.1:${port}/invoices/customer-order-confirmations${suffix}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-tenant-id': tenant, 'x-user-id': 'employee-a', 'x-role': role }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() as any };
  };
  const create = (rate = 19) => ({ quoteId: 'quote-a', expectedQuoteUpdatedAt: quote.updatedAt.toISOString(), projectId: project.id, issueDate: '2026-10-09', deliveryDate: null, paymentTerms: '', deliveryTerms: '', taxTreatment: rate === 0 ? 'REVERSE_CHARGE_13B' : 'STANDARD', taxRate: rate, taxNote: null, idempotencyKey: 'synthetic-global-chain', confirmation: 'CREATE_CUSTOMER_ORDER_CONFIRMATION' });
  try {
    await t.test('percentage/fixed discounts and surcharges retain the intent, rows and exact final money', async () => {
      for (const type of ['discount', 'surcharge'] as const) for (const mode of ['percent', 'fixed'] as const) {
        const term = { type, mode, value: mode === 'fixed' ? 30 : 5, reason: 'Projekt-Kondition' }; const totals = reset(term);
        assert.equal((await request('', create(), 'USER')).status, 403); assert.equal(confirmation, null);
        assert.equal((await request('', create(), 'MANAGER', 'company-b')).status, 404); assert.equal(confirmation, null);
        const created = await request('', create()); assert.equal(created.status, 201); assert.deepEqual(created.body.data.snapshot.documentAdjustment, totals.documentAdjustment);
        assert.deepEqual(created.body.data.snapshot.lines.map((line: any) => line.netAmount), ['180.00', '112.50']);
        assert.equal((await request('/ab-a/confirm', { expectedVersion: 1, confirmation: 'CONFIRM_CUSTOMER_ORDER_CONFIRMATION' })).status, 200);
        const invoiceInput = { expectedVersion: 2, projectId: project.id, issueDate: '2026-10-09', dueDate: '2026-10-23', taxTreatment: 'STANDARD', confirmation: 'CREATE_FULL_ORDER_INVOICE' };
        const result = await request('/ab-a/create-invoice', invoiceInput); assert.equal(result.status, 201); assert.equal(result.body.data.status, 'INVOICED');
        assert.deepEqual(storedDocumentAdjustment(invoice.items), term); assert.deepEqual(invoiceDocumentAdjustment(invoice), totals.documentAdjustment);
        assert.equal(invoice.items[0].unitPrice.toString(), '90'); assert.equal(invoice.items[1].unitPrice.toString(), '112.5');
        assert.equal(invoice.subtotalAmount.toFixed(2), totals.subtotalAmount); assert.equal(invoice.taxAmount.toFixed(2), totals.taxAmount); assert.equal(invoice.totalAmount.toFixed(2), totals.totalAmount);
        assert.equal((await request('/ab-a/create-invoice', invoiceInput)).status, 200); assert.equal(invoiceWrites, 1);
      }
    });
    await t.test('reverse-charge context stays explicit and global discounts do not invent tax', async () => {
      const term = { type: 'discount', mode: 'percent', value: 100, reason: 'Vollständiger Nachlass' }; reset(term, 0);
      assert.equal((await request('', create(0))).status, 201);
      assert.equal((await request('/ab-a/confirm', { expectedVersion: 1, confirmation: 'CONFIRM_CUSTOMER_ORDER_CONFIRMATION' })).status, 200);
      const input = { expectedVersion: 2, projectId: project.id, issueDate: '2026-10-09', dueDate: '2026-10-23', taxTreatment: 'REVERSE_CHARGE_13B', confirmation: 'CREATE_FULL_ORDER_INVOICE' };
      assert.equal((await request('/ab-a/create-invoice', input)).status, 400); assert.equal(invoiceWrites, 0);
      assert.equal((await request('/ab-a/create-invoice', { ...input, taxEvidence: 'Synthetischer Prüfnachweis', reverseChargeConfirmation: 'CONFIRM_REVERSE_CHARGE_13B' })).status, 201);
      assert.equal(invoice.totalAmount.toFixed(2), '0.00'); assert.equal(invoiceDocumentAdjustment(invoice)?.amount, '292.50');
    });
    await t.test('300 cent positions use one VAT amount from the sent offer through the invoice', async () => {
      reset(null);
      quote.items = Array.from({ length: 300 }, (_, index) => ({ ...quote.items[0], id: `cent-${index}`, position: index + 1,
        quantity: new Prisma.Decimal(1), unitPrice: new Prisma.Decimal('0.03') }));
      quote.totalAmount = new Prisma.Decimal('9.00');
      communicatedQuote = { taxTreatment: 'STANDARD', taxRate: 19, netAmount: '9.00', taxAmount: '3.00', grossAmount: '12.00' };
      const conflicting = await request('', create());
      assert.equal(conflicting.status, 409);
      assert.equal(conflicting.body.error, 'quote_communicated_totals_conflict');
      assert.equal(confirmation, null);

      communicatedQuote = { ...communicatedQuote, taxAmount: '1.71', grossAmount: '10.71' };
      const created = await request('', create());
      assert.equal(created.status, 201);
      const saved = created.body.data.snapshot;
      assert.equal(saved.vatCalculation, 'GROUPED_VAT_V1');
      assert.deepEqual([saved.subtotalAmount, saved.taxAmount, saved.totalAmount], ['9.00', '1.71', '10.71']);
      assert.equal((await request('/ab-a/confirm', { expectedVersion: 1, confirmation: 'CONFIRM_CUSTOMER_ORDER_CONFIRMATION' })).status, 200);
      const invoiceInput = { expectedVersion: 2, projectId: project.id, issueDate: '2026-10-09', dueDate: '2026-10-23', taxTreatment: 'STANDARD', confirmation: 'CREATE_FULL_ORDER_INVOICE' };
      assert.equal((await request('/ab-a/create-invoice', invoiceInput)).status, 201);
      assert.equal(invoice.items.length, 300);
      assert.deepEqual([invoice.subtotalAmount, invoice.taxAmount, invoice.totalAmount].map(value => value.toFixed(2)), ['9.00', '1.71', '10.71']);
      assert.equal((await request('/ab-a/create-invoice', invoiceInput)).status, 200);
      assert.equal(invoiceWrites, 1);
    });
    await t.test('inconsistent reserved terms or a mismatched saved net cannot create an AB', async () => {
      reset({ type: 'discount', mode: 'percent', value: 5, reason: 'Nachlass' }); quote.items[1].metadata.documentAdjustment = null;
      assert.equal((await request('', create())).status, 409); assert.equal(confirmation, null);
      reset({ type: 'discount', mode: 'percent', value: 5, reason: 'Nachlass' }); quote.totalAmount = new Prisma.Decimal(292.5);
      assert.equal((await request('', create())).body.error, 'quote_rounding_needs_review'); assert.equal(confirmation, null);
    });
    await t.test('advance handler rejects an excessive VAT cent before writing and scopes replay to the same order', async () => {
      reset(null);
      quote.items = quote.items.map((line: any) => ({ ...line, quantity: new Prisma.Decimal(1), unitPrice: new Prisma.Decimal('0.03') }));
      quote.totalAmount = new Prisma.Decimal('0.06');
      assert.equal((await request('', create())).status, 201);
      assert.equal((await request('/ab-a/confirm', { expectedVersion: 1, confirmation: 'CONFIRM_CUSTOMER_ORDER_CONFIRMATION' })).status, 200);
      const input = { expectedVersion: 2, projectId: project.id, issueDate: '2026-10-09', dueDate: '2026-10-23',
        taxTreatment: 'STANDARD', mode: 'FIXED_NET', netAmount: '0.03', idempotencyKey: 'synthetic-first-advance', confirmation: 'CREATE_ADVANCE_ORDER_INVOICE' };
      const first = await request('/ab-a/advance-invoices', input);
      assert.equal(first.status, 201);
      assert.equal(first.body.data.invoiceNumber, 'INV-2026-00001');
      assert.equal(first.body.data.totalAmount, '0.04');
      assert.equal(first.body.data.issueDate, '2026-10-09');
      const replay = await request('/ab-a/advance-invoices', input);
      assert.equal(replay.status, 200);
      assert.deepEqual(replay.body.data, first.body.data);
      const wrongOrder = await request('/ab-other/advance-invoices', input);
      assert.equal(wrongOrder.status, 409);
      assert.equal(wrongOrder.body.error, 'order_billing_idempotency_conflict');
      const next = await request('/ab-a/advance-invoices', { ...input, idempotencyKey: 'synthetic-second-advance' });
      assert.equal(next.status, 409);
      assert.equal(next.body.error, 'order_billing_advance_tax_exceeds_order');
      assert.equal(invoiceWrites, 1);
      assert.equal(billingRows.length, 1);
    });
    await t.test('final invoice returns the receipt fields used by the app and replays only on its originating order', async () => {
      reset(null);
      assert.equal((await request('', create())).status, 201);
      assert.equal((await request('/ab-a/confirm', { expectedVersion: 1, confirmation: 'CONFIRM_CUSTOMER_ORDER_CONFIRMATION' })).status, 200);
      const input = { expectedVersion: 2, projectId: project.id, issueDate: '2026-10-09', dueDate: '2026-10-23',
        taxTreatment: 'STANDARD', idempotencyKey: 'synthetic-final-invoice', confirmation: 'CREATE_FINAL_ORDER_INVOICE' };
      const created = await request('/ab-a/final-invoice', input);
      assert.equal(created.status, 201);
      assert.equal(created.body.data.invoiceNumber, created.body.orderConfirmation.invoice.number);
      assert.equal(created.body.data.invoiceStatus, 'DRAFT');
      const replay = await request('/ab-a/final-invoice', input);
      assert.equal(replay.status, 200);
      assert.deepEqual(replay.body.data, created.body.data);
      const wrongOrder = await request('/ab-other/final-invoice', input);
      assert.equal(wrongOrder.status, 409);
      assert.equal(wrongOrder.body.error, 'order_billing_idempotency_conflict');
      assert.equal(invoiceWrites, 1);
    });
    await t.test('final invoice deducts complete receipts booked before performance and detects a later reversal', async () => {
      reset(null);
      assert.equal((await request('', create())).status, 201);
      assert.equal((await request('/ab-a/confirm', { expectedVersion: 1, confirmation: 'CONFIRM_CUSTOMER_ORDER_CONFIRMATION' })).status, 200);
      const booking = { expectedVersion: 2, projectId: project.id, issueDate: '2026-10-09', dueDate: '2026-10-23', taxTreatment: 'STANDARD' };
      assert.equal((await request('/ab-a/advance-invoices', { ...booking, mode: 'FIXED_NET', netAmount: '100.00', idempotencyKey: 'synthetic-advance-payment', confirmation: 'CREATE_ADVANCE_ORDER_INVOICE' })).status, 201);
      const advance = invoice;
      const finalInput = { ...booking, issueDate: '2026-10-20', serviceCompletedOn: '2026-10-16', idempotencyKey: 'synthetic-final-payment', confirmation: 'CREATE_FINAL_ORDER_INVOICE' };
      const createFinal = (input: typeof finalInput & { sameDayEvidence?: SameDayAdvanceEvidence; sameDayReviewHash?: string } = finalInput) => request('/ab-a/final-invoice', input);
      assert.equal((await createFinal()).body.error, 'order_billing_advance_payment_open');
      advance.status = 'PAID';
      assert.equal((await createFinal()).body.error, 'order_billing_advance_payment_review');
      advance.status = 'SENT';
      const first = { id: 'receipt-a', kind: 'RECEIPT', amount: '30.00', paymentDate: new Date('2026-10-10T00:00:00Z'), method: 'CASH', reference: 'synthetic-a', reversalOfId: null };
      const second = { ...first, id: 'receipt-b', amount: '89.00', paymentDate: new Date('2026-10-12T00:00:00Z'), reference: 'synthetic-b' };
      advance.payments.push(first);
      const read = async (query = '?serviceCompletedOn=2026-10-16', tenant = 'company-a', role = 'MANAGER') => {
        const response = await fetch(`http://127.0.0.1:${port}/invoices/customer-order-confirmations/ab-a/billing-progress${query}`, { headers:{'x-tenant-id':tenant,'x-user-id':'employee-a','x-role':role} });
        return { status:response.status, body:await response.json() as any };
      };
      const progress = await read();
      assert.equal(progress.status,200);
      assert.deepEqual(progress.body.data.receiptPreview.deducted,{net:'25.21',tax:'4.79',gross:'30.00'});
      assert.deepEqual(progress.body.data.receiptPreview.payable,{net:'267.29',tax:'50.79',gross:'318.08'});
      assert.equal(progress.body.data.receiptPreview.advances[0].outstandingGross,'89.00');
      assert.equal((await read('?serviceCompletedOn=2026-02-30')).status,400);
      assert.equal((await read('?serviceCompletedOn=2026-10-16&total=0')).status,400);
      assert.equal((await read('?serviceCompletedOn=2026-10-16','company-b')).status,404);
      assert.equal((await read('?serviceCompletedOn=2026-10-16','company-a','USER')).status,403);
      assert.equal((await createFinal()).body.error, 'order_billing_advance_payment_open');
      advance.payments.push(second);
      advance.status = 'PAID';
      const sameDay = { ...finalInput, serviceCompletedOn: '2026-10-12' };
      assert.equal((await createFinal({ ...sameDay, serviceCompletedOn: '2026-10-11' })).body.error, 'order_billing_advance_payment_date');
      assert.equal((await createFinal(sameDay)).body.error, 'order_billing_same_day_evidence_required');
      const sameDayReviewHash = chainHash({ organizationId: 'company-a', orderId: 'ab-a', payments: await loadOrderAdvancePayments(tx, 'company-a', 'ab-a', false) });
      const sameDayEvidence = { latestReceiptTime: '09:00', completionTime: '10:30', reference: 'Buchungsbeleg 17 und Leistungsprotokoll 5' };
      const withEvidence = { ...sameDay, sameDayReviewHash, sameDayEvidence };
      assert.equal((await createFinal({ ...withEvidence, sameDayReviewHash: 'a'.repeat(64) })).body.error, 'order_billing_same_day_review_stale');
      assert.equal((await createFinal({ ...withEvidence, sameDayEvidence: { ...sameDayEvidence, latestReceiptTime: '11:00' } })).body.error, 'order_billing_same_day_evidence_time');
      assert.equal(invoiceWrites, 1);
      const created = await createFinal(withEvidence);
      assert.equal(created.status, 201);
      assert.equal(created.body.data.deductedAdvanceTotal, '119.00');
      const basis = invoice.items.find((item: any) => item.metadata.isAdvanceDeduction).metadata.advancePaymentBasis;
      assert.deepEqual(basis, { serviceCompletedOn: '2026-10-12', advances: [{ invoiceId: advance.id, number: advance.number, issuedOn: '2026-10-09', lastPaidOn: '2026-10-12', netAmount: '100.00', taxAmount: '19.00', grossAmount: '119.00', receiptIds: ['receipt-a', 'receipt-b'] }], sameDay: { ...sameDayEvidence, receiptIds: ['receipt-b'] } });
      assert.equal(await currentFinalAdvancePayments(tx, 'company-a', 'ab-a', basis), true);
      advance.payments.push({ ...second, id: 'reversal-b', kind: 'REVERSAL', reversalOfId: second.id });
      advance.status = 'SENT';
      assert.equal(await currentFinalAdvancePayments(tx, 'company-a', 'ab-a', basis), false);
      advance.payments.push({ ...second, id: 'replacement-receipt-b', reference: 'Rebooked payment' });
      advance.status = 'PAID';
      assert.equal(await currentFinalAdvancePayments(tx, 'company-a', 'ab-a', basis), false);
    });
    await t.test('a superseded source cannot enter a new AB chain, even with legacy accepted status', async () => {
      reset({ type: 'discount', mode: 'percent', value: 5, reason: 'Nachlass' }); quote.nextRevision = { targetQuoteId: 'new-revision' };
      assert.equal((await request('', create())).body.error, 'quote_superseded'); assert.equal(confirmation, null); assert.equal(invoiceWrites, 0);
    });
    await t.test('a changed term after capture cannot be approved or invoiced', async () => {
      reset({ type: 'discount', mode: 'percent', value: 5, reason: 'Nachlass' }); assert.equal((await request('', create())).status, 201);
      quote.items.forEach((line: any) => { line.metadata.documentAdjustment = { ...line.metadata.documentAdjustment, value: 10 }; });
      const result = await request('/ab-a/confirm', { expectedVersion: 1, confirmation: 'CONFIRM_CUSTOMER_ORDER_CONFIRMATION' }); assert.equal(result.status, 409); assert.equal(result.body.error, 'quote_changed_before_confirmation'); assert.equal(invoiceWrites, 0);
    });
  } finally { transaction.mock.restore(); await new Promise<void>(resolve => server.close(() => resolve())); }
});
