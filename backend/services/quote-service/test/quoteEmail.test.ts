import assert from 'node:assert/strict';
import test from 'node:test';
import { canRetryQuoteEmailDispatch, hashQuoteDispatchSnapshot, isValidEmailRecipient } from '../src/domain/quoteDispatch';
import { readQuoteSmtpConfiguration, isQuoteRecipientAccepted, probeQuoteSmtp } from '../src/messaging/quoteEmailWorker';
import { buildQuoteEmailText, renderQuotePdf } from '../src/domain/quoteEmail';
import type { QuoteDispatchSnapshot } from '../src/domain/quoteDispatch';
import { quoteRevisionPdfReference, QuoteRevisionReferenceError } from '@bauplan/common';
import { readFileSync } from 'node:fs';

test('quote dispatch hashes are deterministic and sensitive to commercial data', () => {
  const snapshot = { schemaVersion: 1, capturedAt: '2026-09-13T12:00:00.000Z', quote: { id: 'q1', number: 'ANG-1', status: 'DRAFT', updatedAt: '2026-09-13T11:00:00.000Z', currency: 'EUR', issueDate: '2026-09-13T00:00:00.000Z', validUntil: null, projectName: 'Projekt', netAmount: '100.00', taxTreatment: 'STANDARD', taxRate: 19, taxAmount: '19.00', grossAmount: '119.00' }, issuer: { name: 'Firma', legalName: null, street: 'Straße 1', postalCode: '12345', city: 'Ort', countryCode: 'DE', taxNumber: null, vatId: null, iban: null, bic: null, email: null, phone: null, website: null, logoUrl: null }, customer: { id: 'c1', number: 'K-1', name: 'Kunde', address: 'Weg 1', contact: null, email: 'kunde@example.com', phone: null }, lines: [{ position: 1, description: 'Leistung', quantity: '1', unit: 'Stk.', unitPrice: '100', total: '100.00' }] } as const;
  assert.equal(hashQuoteDispatchSnapshot(snapshot), hashQuoteDispatchSnapshot({ ...snapshot }));
  assert.notEqual(hashQuoteDispatchSnapshot(snapshot), hashQuoteDispatchSnapshot({ ...snapshot, quote: { ...snapshot.quote, grossAmount: '120.00' } }));
});

test('email validation and SMTP configuration fail closed', () => {
  assert.equal(isValidEmailRecipient('kunde@example.com'), true);
  assert.equal(isValidEmailRecipient('not-an-email'), false);
  assert.equal(readQuoteSmtpConfiguration({}), null);
  assert.deepEqual(readQuoteSmtpConfiguration({ QUOTE_SMTP_HOST: 'smtp.example.com', QUOTE_SMTP_PORT: '587', QUOTE_SMTP_SECURE: 'false', QUOTE_SMTP_USER: 'user', QUOTE_SMTP_PASSWORD: 'secret', QUOTE_SMTP_FROM: 'Angebote <angebote@example.com>' }), { host: 'smtp.example.com', port: 587, secure: false, user: 'user', password: 'secret', from: 'Angebote <angebote@example.com>' });
  assert.equal(isQuoteRecipientAccepted({ accepted: ['KUNDE@example.com'] }, 'kunde@example.com'), true);
});

test('quote SMTP readiness authenticates without sending and closes the connection', async () => {
  const environment = { QUOTE_SMTP_HOST: 'smtp.example.com', QUOTE_SMTP_PORT: '587', QUOTE_SMTP_SECURE: 'false', QUOTE_SMTP_USER: 'user', QUOTE_SMTP_PASSWORD: 'secret', QUOTE_SMTP_FROM: 'Angebote <angebote@example.com>' };
  let verified = false;
  let closed = false;
  assert.deepEqual(await probeQuoteSmtp(environment, () => ({ verify: async () => { verified = true; }, close: () => { closed = true; } })), { configured: true, ready: true });
  assert.equal(verified, true);
  assert.equal(closed, true);
  assert.deepEqual(await probeQuoteSmtp({}, () => { throw new Error('must not connect'); }), { configured: false, ready: false });
  assert.deepEqual(await probeQuoteSmtp(environment, () => ({ verify: async () => { throw new Error('denied'); }, close: () => undefined })), { configured: true, ready: false });
});

test('only failed quote dispatches can be retried', () => {
  assert.equal(canRetryQuoteEmailDispatch('FAILED', 2, 5), false);
  assert.equal(canRetryQuoteEmailDispatch('FAILED', 5, 5), true);
  assert.equal(canRetryQuoteEmailDispatch('SENT', 1, 5), false);
  assert.equal(canRetryQuoteEmailDispatch('SENDING', 1, 5), false);
  assert.equal(canRetryQuoteEmailDispatch('FAILED', -1, 5), false);
});

const revisionSnapshot: QuoteDispatchSnapshot = { schemaVersion: 1, capturedAt: '2026-10-09T09:00:00.000Z', quote: { id: 'q2', number: 'ANG-002', status: 'DRAFT', updatedAt: '2026-10-09T09:00:00.000Z', currency: 'EUR', issueDate: '2026-10-09T09:00:00.000Z', validUntil: null, projectName: 'Halle', netAmount: '100.00', taxTreatment: 'STANDARD', taxRate: 19, taxAmount: '19.00', grossAmount: '119.00' }, issuer: { name: 'Muster GmbH', legalName: null, street: 'Straße 1', postalCode: '12345', city: 'Ort', countryCode: 'DE', taxNumber: null, vatId: null, iban: null, bic: null, email: null, phone: null, website: null, logoUrl: null }, customer: { id: 'c1', number: 'K-1', name: 'Kunde', address: 'Weg 1', contact: null, email: 'kunde@example.test', phone: null }, lines: [{ position: 1, description: 'Montage', quantity: '1', unit: 'm', unitPrice: '100', total: '100.00' }] };
test('new dispatch references whitelist immutable customer-safe receipt fields, not internal reasons', () => {
  const reference = quoteRevisionPdfReference({ sourceNumber: 'ANG-001', createdAt: new Date('2026-10-09T10:00:00.000Z'), reason: 'INTERN-Preisuntergrenze', createdBy: 'manager-private', sourceQuoteId: 'private-id', positionLinks: [] }, 'ANG-002');
  assert.deepEqual(reference, { sourceNumber: 'ANG-001', createdAt: '2026-10-09T10:00:00.000Z' });
  const snapshot = { ...revisionSnapshot, revisionReference: reference }; assert.match(buildQuoteEmailText(snapshot), /ersetzt Angebot ANG-001/); assert(!/INTERN|manager-private|private-id/.test(JSON.stringify(snapshot)));
  assert.notEqual(hashQuoteDispatchSnapshot(snapshot), hashQuoteDispatchSnapshot(revisionSnapshot));
  assert.equal(quoteRevisionPdfReference(null), undefined); assert.throws(() => quoteRevisionPdfReference({ sourceNumber: 'ANG-002', createdAt: new Date() }, 'ANG-002'), QuoteRevisionReferenceError);
});
test('historic dispatches stay self-contained and unchanged; renderers do not backfill current DB references', async () => {
  const original = JSON.stringify(revisionSnapshot); const hash = hashQuoteDispatchSnapshot(revisionSnapshot);
  assert(!buildQuoteEmailText(revisionSnapshot).includes('ersetzt Angebot')); assert((await renderQuotePdf(revisionSnapshot)).length > 1000);
  assert.equal(JSON.stringify(revisionSnapshot), original); assert.equal(hashQuoteDispatchSnapshot(revisionSnapshot), hash);
  const revised = { ...revisionSnapshot, revisionReference: { sourceNumber: 'ANG-001', createdAt: '2026-10-09T10:00:00.000Z' } }; const revisedBefore = JSON.stringify(revised); assert((await renderQuotePdf(revised)).length > 1000); assert.equal(JSON.stringify(revised), revisedBefore);
});
test('broken saved references reject rendering and email text instead of silently presenting an ordinary offer', async () => {
  const broken = { ...revisionSnapshot, revisionReference: { sourceNumber: 'Bad\nReference', createdAt: '2026-10-09T10:00:00.000Z' } };
  assert.throws(() => buildQuoteEmailText(broken), QuoteRevisionReferenceError); await assert.rejects(renderQuotePdf(broken), QuoteRevisionReferenceError);
});
test('dispatch reference capture uses the server receipt and existing replay returns before new snapshot capture', () => {
  const code = readFileSync(new URL('../src/routes/quotes.ts', import.meta.url), 'utf8'); const start = code.indexOf("router.post('/:id/email-dispatches'"); const end = code.indexOf("router.get('/:id/email-dispatches'", start); const route = code.slice(start, end);
  assert.match(route, /quoteRevisionPdfReference\(quote.previousRevision, quote.number\)/); assert.match(route, /snapshot.revisionReference = revisionReference/); assert(route.indexOf('if (replay)') < route.indexOf('snapshot.revisionReference')); assert(!/req.body\??\.revisionReference/.test(route));
});
