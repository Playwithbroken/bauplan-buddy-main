import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { buildInvoiceEmailText, invoicePdfFilename, renderInvoicePdf } from '../src/domain/invoiceEmail';
import { cancellationDispatchSnapshot, parseCancellationDispatchInput, canRetryInvoiceDispatch, hashInvoiceDispatchSnapshot, parseInvoiceDispatchInput, releasedDispatchSnapshot, releasedSmtpFailure, type InvoiceDispatchSnapshot } from '../src/domain/invoiceDispatch';
import { xmlArtifactBytesHash } from '../src/domain/invoiceXmlArtifact';
import { probeInvoiceSmtp, readInvoiceSmtpConfiguration } from '../src/messaging/invoiceEmailWorker';
import { eInvoiceDetailsHash } from '../src/domain/invoiceEInvoiceDetails';
import { parseInvoiceEInvoiceDetails } from '@bauplan/common';

const snapshot: InvoiceDispatchSnapshot = {
  schemaVersion: 1, capturedAt: '2026-09-15T08:00:00.000Z',
  presentation: { orientation: 'portrait' },
  invoice: { id: 'i1', number: 'INV-2026-00001', status: 'DRAFT', issueDate: '2026-09-15T00:00:00.000Z', dueDate: '2026-09-29T00:00:00.000Z', currency: 'EUR', subtotalAmount: '100.00', taxTreatment: 'STANDARD', taxNote: null, taxAmount: '19.00', totalAmount: '119.00', projectName: 'Montage' },
  issuer: { name: 'Metallbau GmbH', street: 'Werkstraße 1', postalCode: '12345', city: 'Berlin', countryCode: 'DE', taxNumber: '12/345/67890', vatId: null, iban: 'DE001234', bic: null, email: 'rechnung@example.com', phone: null, website: null },
  customer: { id: 'c1', number: 'K-1', name: 'Kunde GmbH', email: 'kunde@example.com', address: { street: 'Kundenweg 2', postalCode: '54321', city: 'Hamburg', countryCode: 'DE' } },
  lines: [{ position: 1, description: 'Montageleistung', quantity: '2', unit: 'Std.', unitPrice: '50', taxRate: '19', total: '100.00' }],
};

test('keeps a short calculated cancellation and all totals on one landscape page', async () => {
  const pdf = await renderInvoicePdf({
    ...snapshot, presentation: { orientation: 'landscape' },
    calculationPolicy: 'ORDER_CONFIRMATION_LINE_VAT_V1',
    taxBreakdown: [{ rate: '19.00', taxableAmount: '100.00', taxAmount: '19.00' }],
  }, 'digital', {
    number: 'ST-329b87ae-f285-4749-92dd-f5d29c987aeb', issueDate: '2026-11-06', bookingDate: '2026-11-07',
    reason: 'Die Rechnung wurde versehentlich doppelt erfasst und vollständig storniert.',
  });
  assert.equal([...pdf.toString('latin1').matchAll(/\/Type \/Page\b/g)].length, 1);
});

test('invoice dispatch input is strict, confirmed and idempotent', () => {
  assert.deepEqual(parseInvoiceDispatchInput({ recipient: ' KUNDE@EXAMPLE.COM ', idempotencyKey: 'invoice-send-1', confirmation: 'SEND_INVOICE_EMAIL' }), { recipient: 'kunde@example.com', idempotencyKey: 'invoice-send-1', subject: undefined, note: undefined, orientation: undefined });
  assert.deepEqual(parseInvoiceDispatchInput({ recipient: 'kunde@example.com', orientation: 'landscape', idempotencyKey: 'invoice-send-2', confirmation: 'SEND_INVOICE_EMAIL' })?.orientation, 'landscape');
  assert.equal(parseInvoiceDispatchInput({ recipient: 'kunde@example.com', orientation: 'diagonal', idempotencyKey: 'invoice-send-3', confirmation: 'SEND_INVOICE_EMAIL' }), null);
  assert.equal(parseInvoiceDispatchInput({ recipient: 'kunde@example.com', idempotencyKey: 'invoice-send-1', confirmation: 'SEND_INVOICE_EMAIL', organizationId: 'foreign' }), null);
  assert.equal(parseInvoiceDispatchInput({ recipient: 'broken', idempotencyKey: 'short', confirmation: 'SEND_INVOICE_EMAIL' }), null);
});

test('released email binds the verified original bytes and a single recipient',()=>{
  const input={recipient:'rechnung@example.test',confirmation:'SEND_RELEASED_INVOICE_EMAIL',idempotencyKey:'release-mail-test'};
  const parsed=parseInvoiceDispatchInput(input);
  assert.equal(parsed?.released,true);
  for(const patch of [{orientation:'portrait'},{recipient:'rechnung@example.test,other'},{subject:'Title\nBcc: other@example.test'}]){
    assert.equal(parseInvoiceDispatchInput({...input,...patch}),null);
  }
  const pdf=Buffer.from('%PDF-frozen'),document=Buffer.from('<Invoice/>');
  const files={pdf,artifact:{document},pdfSha256:xmlArtifactBytesHash(pdf),xmlSha256:xmlArtifactBytesHash(document)};
  const envelope=releasedDispatchSnapshot({id:'i1',number:'R-1'},files,input);
  assert.equal(envelope.schemaVersion,2);
  assert.notEqual(hashInvoiceDispatchSnapshot(envelope),hashInvoiceDispatchSnapshot({...envelope,recipient:'other@example.test'}));
  assert.throws(()=>releasedDispatchSnapshot({id:'i1',number:'R-1'},{...files,pdf:Buffer.from('%PDF-rebuilt')},input),/files_invalid/);
});

test('only explicit message rejection may make a released send retryable',()=>{
  assert.equal(releasedSmtpFailure({responseCode:451,command:'DATA'}),'temporary');
  assert.equal(releasedSmtpFailure({responseCode:550,command:'RCPT TO'}),'rejected');
  for(const error of [new Error('socket closed after data'),{responseCode:421,command:'QUIT'},{responseCode:'450',command:'DATA'},{responseCode:250,command:'DATA'}]){
    assert.equal(releasedSmtpFailure(error),'uncertain');
  }
});
test('partial cancellation dispatch binds a distinct number, recipient, and attachment hashes',()=>{
  const number='ST-TEIL-e4c9001c-21b6-4319-952a-c9cf73dbdb11';
  const input={number,recipient:'rechnung@example.test',confirmation:'SEND_BOOKED_PARTIAL_CANCELLATION_EMAIL',orientation:'landscape',idempotencyKey:'partial-mail-test'};
  const parsed=parseCancellationDispatchInput(input,true);
  assert.equal(parsed?.number,number);
  assert.equal(parseCancellationDispatchInput(input),null);
  for(const patch of [{recipient:'first@example.test,second@example.test'},{number:number.replace('-TEIL','')},{paper:'letterhead'},{subject:'Text\nBcc: other@example.test'}]){
    assert.equal(parseCancellationDispatchInput({...input,...patch},true),null);
  }
  const invoice={id:'i1',number:'RE-1'},pdf=Buffer.from('%PDF-partial'),xmlSha256=xmlArtifactBytesHash(Buffer.from('<CreditNote/>'));
  const snapshot=cancellationDispatchSnapshot(invoice,number,'landscape',pdf,xmlSha256,input,true);
  assert.equal(snapshot.schemaVersion,4);
  assert.equal(snapshot.pdfSha256,xmlArtifactBytesHash(pdf));
  assert.throws(()=>cancellationDispatchSnapshot(invoice,number,'landscape',pdf,xmlSha256,input),/files_invalid/);
  assert.notEqual(hashInvoiceDispatchSnapshot(snapshot),hashInvoiceDispatchSnapshot({...snapshot,orientation:'portrait'}));
});

test('invoice snapshot hash, email and PDF are based on immutable dispatch data', async () => {
  assert.equal(hashInvoiceDispatchSnapshot(snapshot), hashInvoiceDispatchSnapshot({ ...snapshot }));
  assert.notEqual(hashInvoiceDispatchSnapshot(snapshot), hashInvoiceDispatchSnapshot({ ...snapshot, invoice: { ...snapshot.invoice, totalAmount: '120.00' } }));
  assert.match(buildInvoiceEmailText(snapshot), /119,00\s€/);
  assert.equal(invoicePdfFilename(snapshot), 'Rechnung-INV-2026-00001.pdf');
  const pdf = await renderInvoicePdf(snapshot); assert.equal(pdf.subarray(0, 4).toString(), '%PDF'); assert.ok(pdf.length > 1_000);
  const landscapePdf = await renderInvoicePdf({ ...snapshot, presentation: { orientation: 'landscape' } }); assert.equal(landscapePdf.subarray(0, 4).toString(), '%PDF'); assert.ok(landscapePdf.length > 1_000);
});

test('invoice SMTP readiness verifies credentials without sending and closes transport', async () => {
  const environment = { INVOICE_SMTP_HOST: 'smtp.example.com', INVOICE_SMTP_PORT: '587', INVOICE_SMTP_SECURE: 'false', INVOICE_SMTP_USER: 'user', INVOICE_SMTP_PASSWORD: 'secret', INVOICE_SMTP_FROM: 'Rechnungen <rechnung@example.com>' };
  assert.equal(readInvoiceSmtpConfiguration({}), null);
  let closed = false; let verified = false;
  assert.deepEqual(await probeInvoiceSmtp(environment, () => ({ verify: async () => { verified = true; }, close: () => { closed = true; } })), { configured: true, ready: true });
  assert.equal(verified, true); assert.equal(closed, true);
  assert.deepEqual(await probeInvoiceSmtp(environment, () => ({ verify: async () => { throw new Error('denied'); }, close: () => undefined })), { configured: true, ready: false });
  assert.equal(canRetryInvoiceDispatch('FAILED', 5, 5), true); assert.equal(canRetryInvoiceDispatch('FAILED', 4, 5), false);
});

test('saved customer references appear in invoice email/PDF and participate in the frozen hash', async () => {
  const referenced = { ...snapshot, customer: { ...snapshot.customer, customerOrderNumber: 'K-BEST-0042', customerReference: 'Max Mustermann / Bauleitung' } };
  assert.notEqual(hashInvoiceDispatchSnapshot(snapshot), hashInvoiceDispatchSnapshot(referenced));
  assert.notEqual(hashInvoiceDispatchSnapshot(referenced), hashInvoiceDispatchSnapshot({ ...referenced, customer: { ...referenced.customer, customerReference: 'Other person' } }));
  assert.match(buildInvoiceEmailText(referenced), /Ihre Bestellnummer: K-BEST-0042/);
  assert.match(buildInvoiceEmailText(referenced), /Ihr Zeichen \/ Ansprechpartner: Max Mustermann \/ Bauleitung/);
  assert.doesNotMatch(buildInvoiceEmailText(snapshot), /Ihre Bestellnummer|Ihr Zeichen/);
  const before = JSON.stringify(referenced);
  for (const orientation of ['portrait', 'landscape'] as const) for (const paper of ['digital', 'letterhead'] as const) {
    const pdf = await renderInvoicePdf({ ...referenced, presentation: { orientation } }, paper); assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  }
  assert.equal(JSON.stringify(referenced), before);
});

test('invoice dispatch migration enforces tenant ownership and idempotency', () => {
  const migration = readFileSync(resolve(process.cwd(), '../../prisma/migrations/20260915010000_invoice_email_dispatch/migration.sql'), 'utf8');
  assert.match(migration, /CREATE TABLE "InvoiceDispatch"/);
  assert.match(migration, /UNIQUE INDEX "InvoiceDispatch_organizationId_idempotencyKey_key"/);
  assert.match(migration, /FOREIGN KEY \("organizationId", "invoiceId"\).*REFERENCES "Invoice"\("organizationId", "id"\)/s);
  assert.doesNotMatch(migration, /ON DELETE CASCADE/i);
});

test('PDF details require a supported explicit print version and intact bank-bound saved facts',async()=>{
  const details=parseInvoiceEInvoiceDetails({schemaVersion:1,service:{kind:'date',date:'2026-10-20'},buyerReference:'BUYER-REF',payment:{meansCode:'10',iban:null}})!;
  const saved={version:1,details,hash:eInvoiceDetailsHash(details)},base={...snapshot,eInvoiceDetails:saved};
  for(const candidate of [
    {...base,presentation:{orientation:'portrait',invoiceDetailsVersion:2}},
    {...snapshot,presentation:{orientation:'portrait',invoiceDetailsVersion:1}},
    {...base,presentation:{orientation:'portrait',invoiceDetailsVersion:1},eInvoiceDetails:{...saved,hash:'corrupt'}},
    {...base,presentation:{orientation:'portrait',invoiceDetailsVersion:1},eInvoiceDetails:null},
  ])await assert.rejects(renderInvoicePdf(candidate as InvoiceDispatchSnapshot),/version_unsupported|details_missing|details_corrupt/);
  const bank=parseInvoiceEInvoiceDetails({...details,payment:{meansCode:'58',iban:'DE89370400440532013000'}})!;
  await assert.rejects(renderInvoicePdf({...base,presentation:{orientation:'portrait',invoiceDetailsVersion:1},eInvoiceDetails:{version:2,details:bank,hash:eInvoiceDetailsHash(bank)}}),/account_mismatch/);
});

test('new PDF output accepts complete V1/V2 facts without altering saved data or inferring old print policy',async()=>{
  const v1=parseInvoiceEInvoiceDetails({schemaVersion:1,service:{kind:'period',from:'2026-10-01',to:'2026-10-20'},buyerReference:'BUYER-REF',payment:{meansCode:'10',iban:null}})!;
  const v2=parseInvoiceEInvoiceDetails({...v1,schemaVersion:2,electronic:{sellerEndpoint:{scheme:'EM',value:'seller@example.test'},buyerEndpoint:{scheme:'EM',value:'buyer@example.test'},sellerContact:{name:'Buchhaltung',phone:'+49 561 123456',email:'contact@example.test'}}})!;
  for(const details of [v1,v2])for(const orientation of ['portrait','landscape'] as const)for(const paper of ['digital','letterhead'] as const){
    const current:InvoiceDispatchSnapshot={...snapshot,presentation:{orientation,invoiceDetailsVersion:1},eInvoiceDetails:{version:3,details,hash:eInvoiceDetailsHash(details)}};const before=JSON.stringify(current);
    assert((await renderInvoicePdf(current,paper)).length>1000);assert.equal(JSON.stringify(current),before);
    const old={...current,presentation:{orientation}};assert((await renderInvoicePdf(old,paper)).length>1000);assert(!('invoiceDetailsVersion' in old.presentation));
  }
});
