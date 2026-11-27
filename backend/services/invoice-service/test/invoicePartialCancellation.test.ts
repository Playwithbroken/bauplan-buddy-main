import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import { calculateInvoiceV1 } from '@bauplan/common';
import { getPrismaClient, Prisma } from '@bauplan/database';
import { createInvoiceXmlFixture, createOrderInvoiceXmlFixture } from '../../../scripts/rehearse-invoice-xml-preview';
import { freezeInvoiceCalculation } from '../src/domain/invoiceCalculation';
import { partialCancellationPreview as projectPartialCancellation } from '../src/domain/invoicePartialCancellation';
import { invoiceXmlCalculation } from '../src/domain/invoiceXmlCalculation';
import { berlinToday } from '../src/domain/invoicePayments';
import { createXmlArtifactData, xmlArtifactBytesHash } from '../src/domain/invoiceXmlArtifact';
import { buildInvoiceXmlPreview } from '../src/domain/invoiceXmlPreview';
import { organizationContext } from '../src/middleware/organization';
import { INVOICE_XML_PREVIEW_POLICY } from '../src/security/invoiceXmlValidator';

const partialCancellationPreview = (invoice: unknown, selected: number[]) => projectPartialCancellation(invoiceXmlCalculation(invoice), selected);

test('whole positions preserve the original V1 and AB calculation policies', () => {
  const invoice = createInvoiceXmlFixture(true);
  const before = JSON.stringify(invoice);
  const result = partialCancellationPreview({ ...invoice, items: [...invoice.items].reverse() }, [1]);
  assert.deepEqual(result.preview, { selected: [1], net: '371.14', tax: '70.52', gross: '441.66', remainingGross: '46.23' });
  assert.equal(result.positions?.[0].label, invoice.items[0].description);
  assert.equal(JSON.stringify(invoice), before);
  const ab = partialCancellationPreview(createOrderInvoiceXmlFixture('half-cent'), [1]);
  assert.deepEqual(ab.preview, { selected: [1], net: '0.03', tax: '0.01', gross: '0.04', remainingGross: '0.04' });
  assert.equal(partialCancellationPreview(createOrderInvoiceXmlFixture('reverse'), [1]).preview?.tax, '0.00');
});

test('rejects ambiguous rounding, document adjustments and invalid subsets', () => {
  const invoice = createInvoiceXmlFixture(true);
  const items = invoice.items.map(line => ({ ...line, quantity: '1', unitPrice: '0.03', taxRate: '19' }));
  const calculation = calculateInvoiceV1(items)!;
  const small = { ...invoice, ...calculation, items, calculationSnapshot: freezeInvoiceCalculation(calculation, items.map(line => line.id)) };
  assert.equal(partialCancellationPreview(small, [1]).error, 'invoice_partial_rounding');
  const adjusted = createOrderInvoiceXmlFixture('standard', { type: 'discount', mode: 'fixed', value: 10, reason: 'Nachlass' });
  assert.equal(partialCancellationPreview(adjusted, [1]).error, 'invoice_partial_scope');
  assert.equal(partialCancellationPreview(createInvoiceXmlFixture(), [1]).error, 'invoice_partial_scope');
  for (const selected of [[1, 1], [1, 2], [3]]) assert.equal(partialCancellationPreview(invoice, selected).error, 'invoice_partial_selection');
});

test('partial XML uses the original number and date, position number and stored tax calculation', () => {
  const invoice=createInvoiceXmlFixture(true),before=JSON.stringify(invoice);
  const draft={id:'partial-fixture',reason:'Leistung & Material entfallen',issuedOn:'2026-11-09',partialPositions:[2]};
  const result=buildInvoiceXmlPreview(invoice,draft);
  assert.ok(result.ready&&result.xml);
  assert.match(result.xml,/<cbc:ID>ST-ENTW-partial-fixture<\/cbc:ID>/);
  assert.match(result.xml,/<cbc:CreditNoteTypeCode>381<\/cbc:CreditNoteTypeCode>/);
  assert.match(result.xml,/<cac:InvoiceDocumentReference><cbc:ID>XML-MUSTER-2026-0042<\/cbc:ID><cbc:IssueDate>2026-10-29<\/cbc:IssueDate>/);
  assert.match(result.xml,/<cac:CreditNoteLine><cbc:ID>2<\/cbc:ID>/);
  assert.match(result.xml,/Teilstornoentwurf zur internen Prüfung\. Leistung &amp; Material entfallen/);
  assert.match(result.xml,/<cbc:TaxInclusiveAmount currencyID="EUR">46\.23<\/cbc:TaxInclusiveAmount>/);
  assert.doesNotMatch(result.xml,/Werkstattfertigung|<cbc:Percent>19\.00<\/cbc:Percent>/);
  assert.equal((result.xml.match(/<cac:CreditNoteLine>/g)??[]).length,1);
  const approved=buildInvoiceXmlPreview(invoice,{...draft,approvedNumber:'ST-TEIL-partial-fixture'});
  assert.ok(approved.xml);
  assert.match(approved.xml,/<cbc:ID>ST-TEIL-partial-fixture<\/cbc:ID>/);
  assert.doesNotMatch(approved.xml,/ST-ENTW|Teilstornoentwurf/);
  assert.notEqual(approved.fingerprint,result.fingerprint);
  assert.equal(buildInvoiceXmlPreview(invoice,{...draft,approvedNumber:'ST-partial-fixture'}).ready,false);
  assert.equal(JSON.stringify(invoice),before);
  for(const partialPositions of [[],[1,2],[3]])assert.equal(buildInvoiceXmlPreview(invoice,{...draft,partialPositions}).ready,false);
  assert.equal(buildInvoiceXmlPreview(createOrderInvoiceXmlFixture('standard',{type:'discount',mode:'fixed',value:10,reason:'Nachlass'}),draft).ready,false);
});

test('actual partial cancellation handlers bind writes to the reviewed source and replay the same saved draft', async t => {
  const router = (await import('../src/routes/invoiceXmlPreview')).default;
  const invoice = createInvoiceXmlFixture(true);
  const original = buildInvoiceXmlPreview(invoice);
  assert.ok(original.xml);
  const reportXml = Buffer.from('<synthetic-report/>'), reportHtml = Buffer.from('<html/>'), pdf = Buffer.from('synthetic pdf');
  const source = xmlArtifactBytesHash(Buffer.from(original.xml));
  const artifact = createXmlArtifactData(invoice, original, {
    evidence: { accepted: true, exitCode: 0, reportXml, reportHtml },
    summary: { accepted: true, errors: 0, warnings: 0, diagnostics: [], policy: INVOICE_XML_PREVIEW_POLICY,
      documentSha256: source, reportXmlSha256: xmlArtifactBytesHash(reportXml), reportHtmlSha256: xmlArtifactBytesHash(reportHtml) },
  } as Parameters<typeof createXmlArtifactData>[2], 'admin-a', 'fixture-preview', 1);
  const sent = { ...invoice, status: 'SENT', project:{name:'Musterprojekt'}, totalAmount: new Prisma.Decimal(invoice.totalAmount),
    subtotalAmount: new Prisma.Decimal(invoice.subtotalAmount), taxAmount: new Prisma.Decimal(invoice.taxAmount),
    release: { artifact, xmlSha256: source, pdf, pdfSha256: xmlArtifactBytesHash(pdf), cancellationDraft: null as object | null,
      partialCancellationDraft: null as object | null,
      dispatch: { status: 'SENT', sentAt: new Date('2026-10-30') } } };
  const db = getPrismaClient();
  let writes = 0, bookingWrites = 0;
  let archive: {document:Buffer;reportXml:Buffer;reportHtml:Buffer;validation:object;number:string;draftId:string;approvedAt:Date;
    booking?:{bookingDate:Date;netAmount:Prisma.Decimal;taxAmount:Prisma.Decimal;grossAmount:Prisma.Decimal}} | undefined;
  t.mock.method(db, '$transaction', async (read, options) => {
    if (options) assert.equal(options.isolationLevel, Prisma.TransactionIsolationLevel.RepeatableRead);
    return read({ invoice: { findFirst: async ({ where }: { where: { id: string; organizationId: string } }) =>
      where.id === sent.id && where.organizationId === sent.organizationId ? sent : null },
      invoicePartialCancellationApproval:{
        findUnique:async ({where}:{where:{organizationId_invoiceId:{organizationId:string;invoiceId:string}}})=>{
          const scope=where.organizationId_invoiceId;
          return scope.organizationId===sent.organizationId&&scope.invoiceId===sent.id?archive:null;
        },
        findUniqueOrThrow:async()=>archive,
      },
      ...(options ? {} : {
        $queryRaw: async () => [],
        invoicePartialCancellationDraft: { create: async ({ data }: { data: object }) => {
          writes++;
          assert.equal(sent.release.partialCancellationDraft, null);
          const row = { ...data, id: 'e4c9001c-21b6-4319-952a-c9cf73dbdb11', createdAt: new Date(), approval: null };
          sent.release.partialCancellationDraft = row;
          return row;
        } },
        invoicePartialCancellationBooking:{create:async({data}:{data:{netAmount:Prisma.Decimal;taxAmount:Prisma.Decimal;grossAmount:Prisma.Decimal;bookingDate:Date;bookedAt:Date}})=>{
          bookingWrites++;
          assert.equal(data.netAmount.toFixed(2),'-371.14');
          assert.equal(data.taxAmount.toFixed(2),'-70.52');
          assert.equal(data.grossAmount.toFixed(2),'-441.66');
          const booking={bookingDate:data.bookingDate,bookedAt:data.bookedAt};
          archive!.booking={bookingDate:data.bookingDate,netAmount:data.netAmount,taxAmount:data.taxAmount,grossAmount:data.grossAmount};
          (sent.release.partialCancellationDraft as {approval:{booking:unknown}}).approval.booking=booking;
          return booking;
        }},
      }) });
  });
  const previousFlag = process.env.INVOICE_CANCELLATION_PILOT_ENABLED;
  const previousReleaseFlag = process.env.INVOICE_CANCELLATION_RELEASE_PILOT_ENABLED;
  const previousBookingFlag = process.env.INVOICE_CANCELLATION_BOOKING_PILOT_ENABLED;
  const previousExportFlag = process.env.INVOICE_CANCELLATION_EXPORT_PILOT_ENABLED;
  process.env.INVOICE_CANCELLATION_PILOT_ENABLED = 'true';
  process.env.INVOICE_CANCELLATION_RELEASE_PILOT_ENABLED = 'false';
  process.env.INVOICE_CANCELLATION_BOOKING_PILOT_ENABLED = 'false';
  process.env.INVOICE_CANCELLATION_EXPORT_PILOT_ENABLED = 'false';
  const app = express().use(express.json()).use('/invoices', organizationContext, router);
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const call = (suffix: string, tenant: string, role: string, body?: object) => fetch(
      `http://127.0.0.1:${address.port}/invoices/${invoice.id}/cancellation-draft${suffix}`,
      { headers: { 'x-tenant-id': tenant, 'x-user-id': 'manager-a', 'x-role': role, 'content-type': 'application/json' },
        ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) },
    );
    const request = (query = '', tenant = 'company-a', role = 'MANAGER') => call('/partial-preview' + query, tenant, role);
    const listing = await request();
    assert.equal(listing.status, 200);
    assert.equal(listing.headers.get('cache-control'), 'private, no-store');
    assert.equal((await listing.json()).data.positions.length, 2);
    const query = `?source=${source}&positions=1`;
    const confirmed = await request(query);
    assert.equal(confirmed.status, 200);
    const reviewed = (await confirmed.json()).data;
    assert.equal(reviewed.preview.remainingGross, '46.23');
    assert.match(reviewed.reviewHash, /^[a-f0-9]{64}$/);
    assert.equal((await request(query, 'company-b')).status, 404);
    assert.equal((await request(query, 'company-a', 'USER')).status, 403);
    assert.equal((await request(`${query},1`)).status, 400);
    assert.equal((await request(`?source=${'b'.repeat(64)}&positions=1`)).status, 409);
    sent.release.cancellationDraft = { id: 'draft' };
    assert.equal((await request(query)).status, 409);
    sent.release.cancellationDraft = null;
    sent.release.pdf = Buffer.from('modified');
    assert.equal((await request(query)).status, 409);
    sent.release.pdf = pdf;
    Object.assign(sent, { payments: [{ id: 'payment', kind: 'RECEIPT', reversalOfId: null, amount: new Prisma.Decimal('1.00') }] });
    assert.equal((await request(query)).status, 409);
    Object.assign(sent, { payments: [] });
    process.env.INVOICE_CANCELLATION_PILOT_ENABLED = 'false';
    assert.equal((await request(query)).status, 409);
    const input = { confirmation:'SAVE_PARTIAL_CANCELLATION_DRAFT', selected:[1], reviewHash:reviewed.reviewHash, reason:'Position nach Prüfung zurückgenommen' };
    const save = (data = input, tenant = 'company-a', role = 'ADMIN') => call('/partial-draft', tenant, role, data);
    assert.equal((await save()).status, 409);
    process.env.INVOICE_CANCELLATION_PILOT_ENABLED = 'true';
    assert.equal((await save(input, 'company-a', 'MANAGER')).status, 403);
    assert.equal((await save(input, 'company-b')).status, 404);
    assert.equal((await save({ ...input, selected:[2] })).status, 409);
    Object.assign(sent, { payments: [{ id:'new-payment', kind:'RECEIPT', reversalOfId:null, amount:new Prisma.Decimal('1.00') }] });
    assert.equal((await save()).status, 409);
    Object.assign(sent, { payments: [] });
    assert.equal(writes, 0);
    const originalState = JSON.stringify({ status:sent.status, totalAmount:sent.totalAmount, payments:sent.payments });
    const created = await save();
    assert.equal(created.status, 201);
    const draft = (await created.json()).data;
    assert.equal(draft.preview.gross, '441.66');
    assert.equal(draft.positions.length, 1);
    assert.equal(draft.draft.reason, input.reason);
    assert.equal(writes, 1);
    assert.equal(JSON.stringify({ status:sent.status, totalAmount:sent.totalAmount, payments:sent.payments }), originalState);
    const full = await call('', 'company-a', 'MANAGER');
    assert.equal((await full.json()).data.partialDraftExists, true);
    assert.equal((await call('', 'company-a', 'ADMIN', { confirmation:'CREATE_FULL_CANCELLATION_DRAFT', reason:input.reason })).status, 409);
    assert.equal((await request(query)).status, 409);
    process.env.INVOICE_CANCELLATION_PILOT_ENABLED = 'false';
    assert.equal((await save()).status, 200);
    assert.equal((await save({ ...input, reason:'Abweichende Begründung' })).status, 409);
    assert.equal((await call('/partial-draft', 'company-b', 'MANAGER')).status, 404);
    const opened = await call('/partial-draft', 'company-a', 'MANAGER');
    assert.deepEqual((await opened.json()).data, draft);
    const xmlInput={confirmation:'CHECK_PARTIAL_CANCELLATION_XML_DRAFT',draftId:draft.draft.id,reviewHash:draft.reviewHash};
    const checkXml=(data=xmlInput,tenant='company-a',role='MANAGER')=>call('/partial-draft/check',tenant,role,data);
    assert.equal((await checkXml(xmlInput,'company-a','USER')).status,403);
    assert.equal((await checkXml(xmlInput,'company-b')).status,404);
    assert.equal((await checkXml({...xmlInput,reviewHash:'e'.repeat(64)})).status,409);
    assert.equal((await checkXml()).status,409);
    process.env.INVOICE_CANCELLATION_PILOT_ENABLED='true';
    Object.assign(sent,{payments:[{id:'new-payment',kind:'RECEIPT',reversalOfId:null,amount:new Prisma.Decimal('1.00')}]});
    assert.equal((await checkXml()).status,409);
    const approvalInput={confirmation:'APPROVE_PARTIAL_CANCELLATION',draftId:draft.draft.id,reviewHash:draft.reviewHash,fingerprint:'a'.repeat(64)};
    const approve=(data=approvalInput,tenant='company-a',role='ADMIN')=>call('/partial-draft/approve',tenant,role,data);
    assert.equal((await approve(approvalInput,'company-a','MANAGER')).status,403);
    assert.equal((await approve(approvalInput,'company-b')).status,404);
    assert.equal((await approve()).status,409);
    process.env.INVOICE_CANCELLATION_RELEASE_PILOT_ENABLED='true';
    assert.equal((await approve()).status,409);
    Object.assign(sent,{payments:[]});
    assert.equal((await approve()).status,409);
    assert.equal(writes, 1);
    const number=`ST-TEIL-${draft.draft.id}`,approvedAt=new Date();
    const approved=buildInvoiceXmlPreview(invoice,{id:draft.draft.id,reason:input.reason,issuedOn:berlinToday(approvedAt),partialPositions:[1],approvedNumber:number});
    assert.ok(approved.xml);
    const document=Buffer.from(approved.xml);
    const validation={accepted:true,errors:0,documentSha256:xmlArtifactBytesHash(document),reportXmlSha256:xmlArtifactBytesHash(reportXml),reportHtmlSha256:xmlArtifactBytesHash(reportHtml)};
    archive={document,reportXml,reportHtml,validation,number,draftId:draft.draft.id,approvedAt};
    Object.assign(sent.release.partialCancellationDraft!,{approval:{number,approvedAt,validation,booking:null}});
    const bookingInput={confirmation:'BOOK_PARTIAL_CANCELLATION',draftId:draft.draft.id,reviewHash:draft.reviewHash,number,remainingGross:'46.23'};
    const book=(data=bookingInput,tenant='company-a',role='ADMIN')=>call('/partial-draft/book',tenant,role,data);
    const download=(options='',tenant='company-a',role='MANAGER',sha=validation.documentSha256)=>
      call(`/partial-draft/document?number=${number}&sha256=${sha}${options}`,tenant,role);
    assert.equal((await download()).status,403);
    process.env.INVOICE_CANCELLATION_EXPORT_PILOT_ENABLED='true';
    assert.equal((await download()).status,409);
    assert.equal((await book(bookingInput,'company-a','MANAGER')).status,403);
    assert.equal((await book(bookingInput,'company-b')).status,404);
    assert.equal((await book()).status,409);
    process.env.INVOICE_CANCELLATION_BOOKING_PILOT_ENABLED='true';
    assert.equal((await book({...bookingInput,remainingGross:'46.24'})).status,409);
    archive.document=Buffer.from('<modified/>');
    assert.equal((await book()).status,503);
    archive.document=document;
    Object.assign(sent,{payments:[{id:'late-payment',kind:'RECEIPT',reversalOfId:null,amount:new Prisma.Decimal('1.00')}]});
    assert.equal((await book()).status,409);
    assert.equal(bookingWrites,0);
    Object.assign(sent,{payments:[]});
    const bookingResponse=await book();
    assert.equal(bookingResponse.status,201);
    const booked=(await bookingResponse.json()).data;
    assert.equal(booked.booking.date,berlinToday());
    assert.equal(booked.bookingAvailable,false);
    assert.equal(booked.exportAvailable,true);
    assert.equal(booked.preview.remainingGross,'46.23');
    assert.equal(JSON.stringify({status:sent.status,totalAmount:sent.totalAmount,payments:sent.payments}),originalState);
    process.env.INVOICE_CANCELLATION_BOOKING_PILOT_ENABLED='false';
    const replayed=await book();
    assert.equal(replayed.status,200);
    assert.deepEqual(await replayed.json(),{data:booked,replayed:true});
    assert.equal(bookingWrites,1);
    assert.equal((await download('','company-a','USER')).status,403);
    assert.equal((await download('','company-b')).status,404);
    assert.equal((await download('','company-a','MANAGER','f'.repeat(64))).status,409);
    assert.equal((await download('&format=pdf&orientation=portrait')).status,400);
    archive.reportHtml=Buffer.from('<modified/>');
    assert.equal((await download()).status,503);
    archive.reportHtml=reportHtml;
    const xml=await download();
    assert.equal(xml.status,200);
    assert.equal(xml.headers.get('cache-control'),'private, no-store');
    assert.match(xml.headers.get('content-disposition')!,/\.xml"$/);
    assert.deepEqual(Buffer.from(await xml.arrayBuffer()),document);
    Object.assign(sent,{status:'PAID',payments:[{id:'paid',kind:'RECEIPT',reversalOfId:null,amount:new Prisma.Decimal('46.23')}]});
    for(const orientation of ['portrait','landscape']){
      for(const paper of ['digital','letterhead']){
        const result=await download(`&format=pdf&orientation=${orientation}&paper=${paper}`);
        assert.equal(result.status,200,`${orientation}/${paper}`);
        assert.equal(result.headers.get('content-type'),'application/pdf');
        assert.match(result.headers.get('content-disposition')!,/\.pdf"$/);
        const pdf=Buffer.from(await result.arrayBuffer());
        assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
        assert.equal((pdf.toString('latin1').match(/\/Type \/Page\b/g)??[]).length,1,`${orientation}/${paper}`);
      }
    }
  } finally {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
    if (previousFlag === undefined) delete process.env.INVOICE_CANCELLATION_PILOT_ENABLED;
    else process.env.INVOICE_CANCELLATION_PILOT_ENABLED = previousFlag;
    if (previousReleaseFlag === undefined) delete process.env.INVOICE_CANCELLATION_RELEASE_PILOT_ENABLED;
    else process.env.INVOICE_CANCELLATION_RELEASE_PILOT_ENABLED = previousReleaseFlag;
    if (previousBookingFlag === undefined) delete process.env.INVOICE_CANCELLATION_BOOKING_PILOT_ENABLED;
    else process.env.INVOICE_CANCELLATION_BOOKING_PILOT_ENABLED = previousBookingFlag;
    if (previousExportFlag === undefined) delete process.env.INVOICE_CANCELLATION_EXPORT_PILOT_ENABLED;
    else process.env.INVOICE_CANCELLATION_EXPORT_PILOT_ENABLED = previousExportFlag;
  }
});
