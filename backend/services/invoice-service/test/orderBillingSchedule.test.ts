import test from 'node:test';
import assert from 'node:assert/strict';
import { Prisma } from '@bauplan/database';
import {
  calculateAdvanceOrderInvoice,
  calculateFinalOrderInvoice,
  parseInvoiceEInvoiceDetails,
  parseSameDayAdvanceEvidence,
  sameDayAdvanceEvidenceInOrder,
  summarizeOrderBillingProgress,
  type ExistingOrderBillingInvoice,
  type OrderBillingBase,
} from '@bauplan/common';
import { invoiceUnitCode } from '../src/domain/invoiceEInvoicePreflight';
import { buildInvoiceXmlPreview } from '../src/domain/invoiceXmlPreview';
import { invoiceXmlCalculation } from '../src/domain/invoiceXmlCalculation';
import { buildInvoiceDispatchSnapshot } from '../src/domain/invoiceDispatch';
import { renderInvoicePdf } from '../src/domain/invoiceEmail';
import { chainHash } from '../src/domain/customerOrderConfirmation';
import { eInvoiceDetailsHash } from '../src/domain/invoiceEInvoiceDetails';
import { calculateFinalAdvanceRevision, reconcileFinalAdvanceBasis } from '../src/domain/finalAdvanceReconciliation';

const standardOrder: OrderBillingBase = {
  currency: 'EUR',
  taxTreatment: 'STANDARD',
  taxRate: '19.00',
  subtotalAmount: '1000.00',
  taxAmount: '190.00',
  totalAmount: '1190.00',
};

const reverseChargeOrder: OrderBillingBase = {
  currency: 'EUR',
  taxTreatment: 'REVERSE_CHARGE_13B',
  taxRate: '0.00',
  subtotalAmount: '2500.00',
  taxAmount: '0.00',
  totalAmount: '2500.00',
};

test('same-day evidence requires an identifiable source and an unambiguous earlier local time', () => {
  const evidence = { latestReceiptTime:'09:30', completionTime:'11:15', reference:'Kontoauszug 7 und Leistungsprotokoll 1' };
  assert.deepEqual(parseSameDayAdvanceEvidence(evidence), evidence);
  assert.equal(parseSameDayAdvanceEvidence({ ...evidence, reference:' ' }), null);
  assert.equal(parseSameDayAdvanceEvidence({ ...evidence, latestReceiptTime:'24:00' }), null);
  assert.equal(sameDayAdvanceEvidenceInOrder('2026-11-17', evidence), true);
  assert.equal(sameDayAdvanceEvidenceInOrder('2026-11-17', { ...evidence, latestReceiptTime:'11:15' }), false);
  assert.equal(sameDayAdvanceEvidenceInOrder('2026-10-25', { ...evidence, latestReceiptTime:'02:15' }), false);
  assert.equal(sameDayAdvanceEvidenceInOrder('2026-03-29', { ...evidence, latestReceiptTime:'02:15' }), false);
});

test('calculates percentage and fixed-net advance invoices and reconciles final invoice VAT to the cent', () => {
  const firstAdvance = calculateAdvanceOrderInvoice(standardOrder, [], {
    mode: 'PERCENTAGE',
    percentage: '33.33',
  });
  assert.equal(firstAdvance.ok, true);
  if (!firstAdvance.ok) return;
  assert.equal(firstAdvance.value.subtotalAmount, '333.30');
  assert.equal(firstAdvance.value.taxAmount, '63.33');
  assert.equal(firstAdvance.value.totalAmount, '396.63');
  assert.equal(firstAdvance.value.remainingBillableNetAmount, '666.70');

  const priorInvoices: ExistingOrderBillingInvoice[] = [
    {
      id: 'inv-adv-1',
      number: 'INV-2026-00001',
      status: 'SENT',
      billingType: 'ADVANCE',
      currency: 'EUR',
      taxTreatment: 'STANDARD',
      taxRate: '19.00',
      subtotalAmount: firstAdvance.value.subtotalAmount,
      taxAmount: firstAdvance.value.taxAmount,
      totalAmount: firstAdvance.value.totalAmount,
    },
    {
      id: 'inv-cancelled',
      number: 'INV-2026-00002',
      status: 'CANCELLED',
      billingType: 'ADVANCE',
      currency: 'EUR',
      taxTreatment: 'STANDARD',
      taxRate: '19.00',
      subtotalAmount: '500.00',
      taxAmount: '95.00',
      totalAmount: '595.00',
    },
  ];

  const secondAdvance = calculateAdvanceOrderInvoice(standardOrder, priorInvoices, {
    mode: 'FIXED_NET',
    netAmount: '300.00',
  });
  assert.equal(secondAdvance.ok, true);
  if (!secondAdvance.ok) return;
  assert.equal(secondAdvance.value.subtotalAmount, '300.00');
  assert.equal(secondAdvance.value.taxAmount, '57.00');
  assert.equal(secondAdvance.value.totalAmount, '357.00');
  assert.equal(secondAdvance.value.cumulativeAdvanceSubtotalAmount, '633.30');
  assert.equal(secondAdvance.value.remainingBillableNetAmount, '366.70');

  priorInvoices.push({
    id: 'inv-adv-2',
    number: 'INV-2026-00003',
    status: 'PAID',
    billingType: 'ADVANCE',
    currency: 'EUR',
    taxTreatment: 'STANDARD',
    taxRate: '19.00',
    subtotalAmount: secondAdvance.value.subtotalAmount,
    taxAmount: secondAdvance.value.taxAmount,
    totalAmount: secondAdvance.value.totalAmount,
  });

  const progress = summarizeOrderBillingProgress(standardOrder, priorInvoices);
  assert.equal(progress.ok, true);
  if (!progress.ok) return;
  assert.equal(progress.value.billedAdvanceCount, 2);
  assert.equal(progress.value.billedAdvanceSubtotalAmount, '633.30');
  assert.equal(progress.value.billedAdvanceTaxAmount, '120.33');
  assert.equal(progress.value.billedAdvanceTotalAmount, '753.63');
  assert.equal(progress.value.remainingBillableNetAmount, '366.70');
  assert.equal(progress.value.canCreateFull, false);
  assert.equal(progress.value.canCreateAdvance, true);
  assert.equal(progress.value.canCreateFinal, true);

  const finalInvoice = calculateFinalOrderInvoice(standardOrder, priorInvoices);
  assert.equal(finalInvoice.ok, true);
  if (!finalInvoice.ok) return;
  assert.equal(finalInvoice.value.deductedAdvanceCount, 2);
  assert.equal(finalInvoice.value.payableSubtotalAmount, '366.70');
  // 190.00 - (63.33 + 57.00) = 69.67 so total VAT across all invoices equals exactly 190.00
  assert.equal(finalInvoice.value.payableTaxAmount, '69.67');
  assert.equal(finalInvoice.value.payableTotalAmount, '436.37');
});

test('supports 13b reverse-charge advance and final billing with zero tax', () => {
  const adv = calculateAdvanceOrderInvoice(reverseChargeOrder, [], {
    mode: 'PERCENTAGE',
    percentage: '40',
  });
  assert.equal(adv.ok, true);
  if (!adv.ok) return;
  assert.equal(adv.value.subtotalAmount, '1000.00');
  assert.equal(adv.value.taxAmount, '0.00');
  assert.equal(adv.value.totalAmount, '1000.00');

  const finalInvoice = calculateFinalOrderInvoice(reverseChargeOrder, [
    {
      id: 'inv-13b-1',
      number: 'INV-2026-00010',
      status: 'RELEASED',
      billingType: 'ADVANCE',
      currency: 'EUR',
      taxTreatment: 'REVERSE_CHARGE_13B',
      taxRate: '0.00',
      subtotalAmount: '1000.00',
      taxAmount: '0.00',
      totalAmount: '1000.00',
    },
  ]);
  assert.equal(finalInvoice.ok, true);
  if (!finalInvoice.ok) return;
  assert.equal(finalInvoice.value.payableSubtotalAmount, '1500.00');
  assert.equal(finalInvoice.value.payableTaxAmount, '0.00');
  assert.equal(finalInvoice.value.payableTotalAmount, '1500.00');
});

test('rejects over-billing, finalized orders, mixed tax contexts and non-EUR orders', () => {
  const over = calculateAdvanceOrderInvoice(
    standardOrder,
    [
      {
        id: 'inv-1',
        number: 'INV-2026-00001',
        status: 'DRAFT',
        billingType: 'ADVANCE',
        currency: 'EUR',
        taxTreatment: 'STANDARD',
        taxRate: '19.00',
        subtotalAmount: '800.00',
        taxAmount: '152.00',
        totalAmount: '952.00',
      },
    ],
    { mode: 'FIXED_NET', netAmount: '200.01' },
  );
  assert.deepEqual(over, { ok: false, code: 'order_billing_advance_exceeds_order' });

  const finalized = calculateAdvanceOrderInvoice(
    standardOrder,
    [
      {
        id: 'inv-final',
        number: 'INV-2026-00005',
        status: 'SENT',
        billingType: 'FINAL',
        currency: 'EUR',
        taxTreatment: 'STANDARD',
        taxRate: '19.00',
        subtotalAmount: '1000.00',
        taxAmount: '190.00',
        totalAmount: '1190.00',
      },
    ],
    { mode: 'PERCENTAGE', percentage: '10' },
  );
  assert.deepEqual(finalized, { ok: false, code: 'order_billing_already_finalized' });

  const mixedTax = calculateFinalOrderInvoice(standardOrder, [
    {
      id: 'inv-bad-tax',
      number: 'INV-2026-00006',
      status: 'SENT',
      billingType: 'ADVANCE',
      currency: 'EUR',
      taxTreatment: 'STANDARD',
      taxRate: '7.00',
      subtotalAmount: '100.00',
      taxAmount: '7.00',
      totalAmount: '107.00',
    },
  ]);
  assert.deepEqual(mixedTax, { ok: false, code: 'order_billing_tax_context_invalid' });

  const nonEur = summarizeOrderBillingProgress({ ...standardOrder, currency: 'USD' }, []);
  assert.deepEqual(nonEur, { ok: false, code: 'order_billing_currency_unsupported' });
});

test('rejects a rounded advance that would exhaust more VAT than the order contains', () => {
  const order = { ...standardOrder, subtotalAmount: '0.06', taxAmount: '0.01', totalAmount: '0.07' };
  const prior: ExistingOrderBillingInvoice = {
    ...order, id: 'first-cent-advance', number: 'INV-CENT-1', status: 'PAID', billingType: 'ADVANCE',
    subtotalAmount: '0.03', taxAmount: '0.01', totalAmount: '0.04',
  };
  for (const input of [{ mode: 'FIXED_NET', netAmount: '0.03' }, { mode: 'PERCENTAGE', percentage: '50' }] as const) {
    assert.deepEqual(calculateAdvanceOrderInvoice(order, [prior], input), { ok: false, code: 'order_billing_advance_tax_exceeds_order' });
    assert.equal(calculateAdvanceOrderInvoice(order, [{ ...prior, status: 'CANCELLED' }], input).ok, true);
  }
  const smallerAdvance = calculateAdvanceOrderInvoice(order, [prior], { mode: 'FIXED_NET', netAmount: '0.02' });
  assert(smallerAdvance.ok);
  assert.equal(smallerAdvance.value.taxAmount, '0.00');

  const finalInvoice = calculateFinalOrderInvoice(order, [prior]);
  assert(finalInvoice.ok);
  assert.deepEqual([finalInvoice.value.payableSubtotalAmount, finalInvoice.value.payableTaxAmount, finalInvoice.value.payableTotalAmount], ['0.03', '0.00', '0.03']);
});

test('a replacement receipt can update proof only if the old draft totals and documented date still match', () => {
  const paid = { invoiceId: 'advance-1', number: 'INV-1', issuedOn: '2026-10-01', lastPaidOn: '2026-10-10', netAmount: '300.00', taxAmount: '57.00', grossAmount: '357.00', receiptIds: ['replacement-1'] };
  const draft = {
    invoice: { currency: 'EUR', taxTreatment: 'STANDARD' }, taxRate: '19.00',
    metadata: { deductedAdvanceCount: 1 }, billing: { deductedAdvanceNet: new Prisma.Decimal('300.00'), deductedAdvanceTax: new Prisma.Decimal('57.00') },
    serviceCompletedOn: '2026-10-20', maxServiceDate: '2026-10-25',
    payments: [{ invoiceId: paid.invoiceId, number: paid.number, state: 'PAID', receivedAmount: paid.grossAmount, paid, currency: 'EUR', taxTreatment: 'STANDARD', taxRate: '19.00' }],
  } as Parameters<typeof reconcileFinalAdvanceBasis>[0];
  assert.deepEqual(reconcileFinalAdvanceBasis(draft, '2026-10-20'), { serviceCompletedOn: '2026-10-20', advances: [paid] });
  assert.throws(() => reconcileFinalAdvanceBasis(draft, '2026-10-21'), /final_service_date_mismatch/);
  draft.payments[0].paid = { ...paid, netAmount: '299.99', taxAmount: '57.01' };
  assert.throws(() => reconcileFinalAdvanceBasis(draft, '2026-10-20'), /final_advance_amounts_changed/);
  draft.payments[0].taxRate = '7.00';
  assert.throws(() => reconcileFinalAdvanceBasis(draft, '2026-10-20'), /order_billing_tax_context_invalid/);
});

test('recalculates the balance with a cancelled advance and detects unsettled or incompatible payments', () => {
  const draft = {
    invoice: { currency: 'EUR', taxTreatment: 'STANDARD' }, taxRate: '19.00', reviewHash: 'a'.repeat(64),
    billing: { deductedAdvanceNet: new Prisma.Decimal('300.00'), deductedAdvanceTax: new Prisma.Decimal('57.00') },
    metadata: { deductedAdvanceCount: 1 }, orderAmounts: { net:'1000.00', tax:'190.00', gross:'1190.00' },
    serviceCompletedOn:'2026-10-20', maxServiceDate:'2026-10-25',
    payments: [{ invoiceId:'cancelled-1', number:'INV-1', state:'CANCELLED', receivedAmount:'0.00' }],
  } as Parameters<typeof calculateFinalAdvanceRevision>[0];
  const next = calculateFinalAdvanceRevision(draft, '2026-10-20');
  assert.deepEqual(next?.deduction, { net:'0.00', tax:'0.00', gross:'0.00' });
  assert.deepEqual(next?.payable, { net:'1000.00', tax:'190.00', gross:'1190.00' });
  assert.equal(next?.basis, null);
  draft.payments[0].state = 'REVIEW';
  assert.throws(() => calculateFinalAdvanceRevision(draft, '2026-10-20'), /order_billing_advance_payment_review/);
  draft.payments[0].state = 'PARTIAL';
  assert.throws(() => calculateFinalAdvanceRevision(draft, '2026-10-20'), /order_billing_advance_payment_open/);
});

test('generates XRechnung XML preview for ADVANCE and FINAL invoices with PrepaidAmount', () => {
  assert.equal(invoiceUnitCode('Pausch.'), 'LS');

  const issuer = {
    name: 'Musterbau GmbH',
    street: 'Baustraße 1',
    postalCode: '10115',
    city: 'Berlin',
    countryCode: 'DE',
    vatId: 'DE123456789',
    iban: 'DE89370400440532013000',
  };
  const customer = {
    name: 'Kunde AG',
    address: {
      street: 'Kundenweg 2',
      postalCode: '20095',
      city: 'Hamburg',
      countryCode: 'DE',
    },
    customerOrderNumber: 'BEST-42',
  };
  const eInvoiceDetails = parseInvoiceEInvoiceDetails({
    schemaVersion: 2,
    buyerReference: 'LEITWEG-1',
    service: { kind: 'date', date: '2026-11-12' },
    electronic: {
      sellerEndpoint: { scheme: 'EM', value: 'billing@musterbau.de' },
      buyerEndpoint: { scheme: 'EM', value: 'ap@kunde.de' },
      sellerContact: { name: 'Max Bau', phone: '+49 30 1234', email: 'max@musterbau.de' },
    },
    payment: { meansCode: '58', iban: 'DE89370400440532013000' },
  })!;
  const detailsRecord = {
    id: 'det-1',
    details: eInvoiceDetails,
    detailsHash: eInvoiceDetailsHash(eInvoiceDetails),
    version: 1,
    createdAt: new Date('2026-11-12T00:00:00Z'),
  };

  const advanceInvoice = {
    id: 'inv-adv-1',
    organizationId: 'org-1',
    customerId: 'cust-1',
    projectId: 'proj-1',
    number: 'INV-2026-00001',
    status: 'DRAFT',
    currency: 'EUR',
    issueDate: new Date('2026-11-12T00:00:00Z'),
    dueDate: new Date('2026-11-26T00:00:00Z'),
    subtotalAmount: '333.30',
    taxAmount: '63.33',
    totalAmount: '396.63',
    taxTreatment: 'STANDARD',
    taxNote: null,
    issuerSnapshot: issuer,
    customerSnapshot: customer,
    calculationSnapshot: null,
    eInvoiceDetails: [detailsRecord],
    customerOrderConfirmations: [],
    dispatches: [],
    payments: [],
    items: [
      {
        id: 'item-adv-1',
        description: '1. Abschlagsrechnung zu AB-2026-0001 (33.33 %)',
        quantity: '1',
        unit: 'Pausch.',
        unitPrice: '333.30',
        taxRate: '19.00',
        metadata: {
          positionTitle: '1. Abschlagszahlung',
          orderBillingType: 'ADVANCE',
          orderBillingSequence: 1,
          customerOrderConfirmationId: 'ab-1',
        },
      },
    ],
  };

  const advanceXml = buildInvoiceXmlPreview(advanceInvoice);
  assert.equal(advanceXml.ready, true, JSON.stringify(advanceXml.issues));
  assert.match(advanceXml.xml ?? '', /unitCode="LS"/);
  assert.match(advanceXml.xml ?? '', /<cbc:PayableAmount currencyID="EUR">396\.63<\/cbc:PayableAmount>/);

  const abSnapshot = {
    schemaVersion: 1,
    currency: 'EUR',
    taxTreatment: 'STANDARD',
    taxNote: null,
    taxRate: '19.00',
    subtotalAmount: '1000.00',
    taxAmount: '190.00',
    totalAmount: '1190.00',
    issuer,
    customer: {
      name: customer.name,
      address: customer.address,
      customerOrderNumber: customer.customerOrderNumber,
    },
    quote: {
      id: 'quote-1',
      projectName: 'Sanierung Dach',
    },
    lines: [
      {
        position: 1,
        title: 'Dacharbeiten',
        description: 'Dachziegel verlegen',
        quantity: '10',
        unit: 'm2',
        unitPrice: '100.00',
        taxRate: '19.00',
        netAmount: '1000.00',
      },
    ],
  };

  const finalInvoice = {
    id: 'inv-final-1',
    organizationId: 'org-1',
    customerId: 'cust-1',
    projectId: 'proj-1',
    number: 'INV-2026-00002',
    status: 'DRAFT',
    currency: 'EUR',
    issueDate: new Date('2026-11-12T00:00:00Z'),
    dueDate: new Date('2026-11-26T00:00:00Z'),
    subtotalAmount: '666.70',
    taxAmount: '126.67',
    totalAmount: '793.37',
    taxTreatment: 'STANDARD',
    taxNote: null,
    issuerSnapshot: issuer,
    customerSnapshot: customer,
    calculationSnapshot: null,
    eInvoiceDetails: [detailsRecord],
    dispatches: [],
    payments: [],
    customerOrderConfirmations: [
      {
        id: 'ab-1',
        organizationId: 'org-1',
        invoiceId: 'inv-final-1',
        customerId: 'cust-1',
        projectId: 'proj-1',
        quoteId: 'quote-1',
        number: 'AB-2026-0001',
        status: 'INVOICED',
        version: 3,
        snapshot: abSnapshot,
        snapshotHash: chainHash(abSnapshot),
        invoiceRequestHash: chainHash({ final: true }),
      },
    ],
    items: [
      {
        id: 'item-pos-1',
        description: 'Dachziegel verlegen',
        quantity: '10',
        unit: 'm2',
        unitPrice: '100.00',
        taxRate: '19.00',
        metadata: {
          positionTitle: 'Dacharbeiten',
          orderBillingType: 'FINAL',
          customerOrderConfirmationId: 'ab-1',
          customerOrderConfirmationNumber: 'AB-2026-0001',
          customerOrderPosition: 1,
          projectName: 'Sanierung Dach',
        },
      },
      {
        id: 'item-ded-1',
        description: 'Abzüglich bereits gestellter Abschlagsrechnungen (INV-2026-00001)',
        quantity: '1',
        unit: 'Pausch.',
        unitPrice: '-333.30',
        taxRate: '19.00',
        metadata: {
          positionTitle: 'Abzug geleisteter Abschläge',
          orderBillingType: 'FINAL',
          isAdvanceDeduction: true,
          deductedAdvanceCount: 1,
          deductedAdvanceSubtotalAmount: '333.30',
          deductedAdvanceTaxAmount: '63.33',
          deductedAdvanceTotalAmount: '396.63',
          advancePaymentBasis: { serviceCompletedOn: '2026-11-12', advances: [{ invoiceId: 'inv-advance-1', number: 'INV-2026-00001',
            issuedOn: '2026-11-01', lastPaidOn: '2026-11-10', netAmount: '333.30', taxAmount: '63.33', grossAmount: '396.63', receiptIds: ['receipt-1'] }] },
          customerOrderConfirmationId: 'ab-1',
          customerOrderConfirmationNumber: 'AB-2026-0001',
          customerOrderPosition: 2,
          projectName: 'Sanierung Dach',
        },
      },
    ],
  };

  const finalXml = buildInvoiceXmlPreview(finalInvoice);
  assert.equal(finalXml.ready, true, JSON.stringify(finalXml.issues));
  assert.doesNotMatch(finalXml.xml ?? '', /<cbc:PriceAmount[^>]*>-/);
  assert.match(finalXml.xml ?? '', /<cbc:TaxInclusiveAmount currencyID="EUR">1190\.00<\/cbc:TaxInclusiveAmount>/);
  assert.match(finalXml.xml ?? '', /<cbc:PrepaidAmount currencyID="EUR">396\.63<\/cbc:PrepaidAmount>/);
  assert.match(finalXml.xml ?? '', /<cbc:PayableAmount currencyID="EUR">793\.37<\/cbc:PayableAmount>/);
  assert.match(finalXml.xml ?? '', /<cac:InvoiceDocumentReference><cbc:ID>INV-2026-00001<\/cbc:ID><cbc:IssueDate>2026-11-01<\/cbc:IssueDate>/);
  assert.match(finalXml.xml ?? '', /333\.30 EUR netto, 63\.33 EUR Umsatzsteuer/);
  assert.doesNotMatch(finalXml.xml ?? '', /receipt-1/);
  const unpaid: any = structuredClone(finalInvoice);
  Object.assign(unpaid,{subtotalAmount:'1000.00',taxAmount:'190.00',totalAmount:'1190.00'});
  const unpaidSource={invoiceId:'inv-advance-1',number:'INV-2026-00001',issuedOn:'2026-11-01',netAmount:'333.30',taxAmount:'63.33',grossAmount:'396.63'};
  unpaid.items[1].unitPrice='0.00';
  Object.assign(unpaid.items[1].metadata,{deductedAdvanceCount:0,deductedAdvanceSubtotalAmount:'0.00',deductedAdvanceTaxAmount:'0.00',deductedAdvanceTotalAmount:'0.00',
    advancePaymentBasis:{serviceCompletedOn:'2026-11-12',advances:[],unpaidAdvances:[unpaidSource],transfers:[{invoiceId:unpaidSource.invoiceId,net:'333.30',tax:'63.33',gross:'396.63'}]}});
  const unpaidXml=buildInvoiceXmlPreview(unpaid);
  assert.equal(unpaidXml.ready,true,JSON.stringify(unpaidXml.issues));
  assert.match(unpaidXml.xml??'',/<cbc:PrepaidAmount currencyID="EUR">0\.00<\/cbc:PrepaidAmount>/);
  assert.match(unpaidXml.xml??'',/<cbc:PayableAmount currencyID="EUR">1190\.00<\/cbc:PayableAmount>/);
  assert.match(unpaidXml.xml??'',/Offene Restforderung aus Abschlagsrechnung INV-2026-00001/);
  assert.doesNotMatch(unpaidXml.xml??'',/Vor Leistungsausführung vereinnahmte Abschläge/);
  assert.equal((unpaidXml.xml?.match(/<cac:InvoiceLine>/g)??[]).length,1);
  unpaid.items[1].unitPrice='1.00';
  assert.equal(buildInvoiceXmlPreview(unpaid).ready,false);
  const legacy = structuredClone(finalInvoice);
  delete (legacy.items[1].metadata as any).advancePaymentBasis;
  assert(buildInvoiceXmlPreview(legacy).issues.some(issue => issue.code === 'final_advance_evidence_missing'));
  const wrongService = { ...eInvoiceDetails, service: { kind: 'date', date: '2026-11-11' } };
  assert(buildInvoiceXmlPreview({ ...finalInvoice, eInvoiceDetails:[{ ...detailsRecord, details:wrongService, detailsHash:eInvoiceDetailsHash(wrongService) }] }).issues.some(issue => issue.code === 'final_service_date_mismatch'));

  const verifiedFinal = invoiceXmlCalculation(finalInvoice);
  const dispatchSnapshot = buildInvoiceDispatchSnapshot(
    { ...finalInvoice, project: { name: 'Sanierung Dach' } },
    'portrait',
    verifiedFinal,
  );
  assert.ok(dispatchSnapshot);
  assert.deepEqual(dispatchSnapshot.prepaidBilling, {
    orderSubtotalAmount: '1000.00',
    orderTotalAmount: '1190.00',
    prepaidAmount: '396.63',
    paid: { netAmount: '333.30', taxAmount: '63.33', serviceCompletedOn: '2026-11-12' },
  });
});

test('renders PDF for FINAL invoice with prepaidBilling summary', async () => {
  const issuer = {
    name: 'Musterbau GmbH',
    street: 'Baustraße 1',
    postalCode: '10115',
    city: 'Berlin',
    countryCode: 'DE',
    vatId: 'DE123456789',
    iban: 'DE89370400440532013000',
  };
  const customer = {
    name: 'Kunde AG',
    address: {
      street: 'Kundenweg 2',
      postalCode: '20095',
      city: 'Hamburg',
      countryCode: 'DE',
    },
  };
  const pdf = await renderInvoicePdf({
    schemaVersion: 1,
    capturedAt: '2026-11-12T00:00:00Z',
    presentation: { orientation: 'portrait' },
    calculationPolicy: 'ORDER_CONFIRMATION_LINE_VAT_V1',
    taxBreakdown: [{ rate: '19.00', taxableAmount: '1000.00', taxAmount: '190.00' }],
    prepaidBilling: {
      orderSubtotalAmount: '1000.00',
      orderTotalAmount: '1190.00',
      prepaidAmount: '396.63',
    },
    invoice: {
      id: 'inv-final-1',
      number: 'INV-2026-00002',
      status: 'DRAFT',
      issueDate: '2026-11-12T00:00:00Z',
      dueDate: '2026-11-26T00:00:00Z',
      currency: 'EUR',
      subtotalAmount: '666.70',
      taxTreatment: 'STANDARD',
      taxNote: null,
      taxAmount: '126.67',
      totalAmount: '793.37',
      projectName: 'Sanierung Dach',
    },
    issuer: { ...issuer, taxNumber: null, bic: null, email: null, phone: null, website: null },
    customer: { ...customer, id: 'cust-1', number: null, email: null },
    lines: [
      {
        title: 'Dacharbeiten',
        position: 1,
        description: 'Dachziegel verlegen',
        quantity: '10',
        unit: 'm2',
        unitPrice: '100.00',
        taxRate: '19.00',
        total: '1000.00',
      },
    ],
  });
  assert.equal(pdf.subarray(0, 5).toString('ascii'), '%PDF-');
});
