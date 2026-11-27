import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultDocumentTemplate, documentGeometry, documentLetterheadPlacement, parseDocumentTemplate, readDocumentTemplate, freezeDocumentTemplate, readCompanyLetterhead } from '@bauplan/common';
import { parseCreateConfirmation, parseChainInvoice } from '../src/domain/customerOrderConfirmation';
import { parseInvoiceDispatchInput } from '../src/domain/invoiceDispatch';
import { pdfTemplateLayout, pdfTemplateText } from '@bauplan/common';
import { pdfDocumentContinuation, pdfDocumentFooterLayout, pdfDocumentFooters, pdfDocumentTotals } from '@bauplan/common';

test('shared AB page furniture reserves tall footers and retains letterhead white space', () => {
  const calls: any[] = [];
  const pdf: any = { y: 42, page: { width: 595, height: 842 }, font: () => pdf, fontSize: () => pdf, fillColor: () => pdf,
    heightOfString: () => 100, text: (text: string, x: number, y: number, options: any) => { calls.push({ text, x, y, options }); pdf.y = y + 12; return pdf; },
    strokeColor: () => pdf, lineWidth: () => pdf, moveTo: () => pdf, lineTo: () => pdf, stroke: () => pdf,
    switchToPage: () => pdf, bufferedPageRange: () => ({ start: 0, count: 2 }) };
  const template = defaultDocumentTemplate('invoice');
  const geometry = pdfTemplateLayout(pdf, template);
  const footer = pdfDocumentFooterLayout(pdf, geometry, template, 'Synthetic footer');
  assert(geometry.bottom <= footer.footerTop - 12); assert.equal(pdf.page.margins.bottom, 842 - geometry.bottom);
  pdfDocumentContinuation(pdf, geometry, 'RE-1', '#0F766E'); assert.equal(calls.at(-1).text, 'RE-1 - Fortsetzung');
  pdfDocumentTotals(pdf, geometry, [['Netto', '100,00 €'], ['Umsatzsteuer', '19,00 €'], ['Gesamtbetrag', '119,00 €']], '#0F766E');
  assert(calls.some(call => call.text === 'Gesamtbetrag')); assert(calls.some(call => call.text === '119,00 €'));
  pdfDocumentFooters(pdf, geometry, footer, 'RE-1');
  assert(calls.some(call => call.text === 'RE-1 | Seite 2 von 2'));
  calls.length = 0;
  const paper = pdfTemplateLayout(pdf, template, 'letterhead'); const originalBottom = paper.bottom;
  const paperFooter = pdfDocumentFooterLayout(pdf, paper, template, 'Must not be printed');
  assert.equal(paper.bottom, originalBottom);
  pdfDocumentFooters(pdf, paper, paperFooter, 'RE-1'); assert(!calls.some(call => call.text === 'Must not be printed'));
});
test('short closing text stays with its totals while long text still paginates', () => {
  let pages = 0;
  const pdf: any = { y: 100, page: { width: 595, height: 842 }, font: () => pdf, fontSize: () => pdf, fillColor: () => pdf, widthOfString: (value: string) => value.length * 5, text: () => pdf };
  const geometry = { ...pdfTemplateLayout(pdf, defaultDocumentTemplate('invoice')), bottom: 150, followTop: 20 };
  const nextPage = () => { pages++; pdf.y = geometry.followTop; };
  pdfTemplateText(pdf, 'Danke\nBis bald', geometry, nextPage, 65);
  assert.equal(pages, 1); assert.equal(pdf.y, 46);
  pages = 0; pdf.y = 20;
  pdfTemplateText(pdf, Array.from({ length: 30 }, () => 'Long text').join('\n'), geometry, nextPage);
  assert.equal(pages, 2); assert.equal(pdf.y, 150);
});
test('strict plain-text templates reject unknown fields, coercion, overflow and invalid precision', () => {
  const value = defaultDocumentTemplate('invoice'); assert.deepEqual(parseDocumentTemplate(value), value);
  for (const extra of [{ organizationId: 'foreign' }, { schemaVersion: 2 }, { beforeText: 'a'.repeat(2001) }, { afterText: '\n'.repeat(41) }, { beforeText: '\u0000' }]) assert.equal(parseDocumentTemplate({ ...value, ...extra }), null);
  for (const extra of [{ leftMm: '15' }, { rightMm: NaN }, { topMm: Infinity }, { leftMm: 9 }, { letterheadFirstMm: 51 }, { afterTableMm: 1.234 }, { arbitrary: 1 }]) assert.equal(parseDocumentTemplate({ ...value, layout: { ...value.layout, ...extra } }), null);
  const parsed = parseDocumentTemplate({ ...value, beforeText: 'Anrede\r\nKunde', afterText: '' }); assert.equal(parsed?.beforeText, 'Anrede\nKunde'); assert.equal(parsed?.afterText, '');
});
test('company -> customer -> document hierarchy is tenant-scoped and copies settings', async () => {
  const company = { ...defaultDocumentTemplate('quote'), beforeText: 'Company' }; const customer = { ...company, beforeText: 'Customer' };
  let query: any; const db = { documentTemplateProfile: { findMany: async (input: any) => { query = input; return [{ profileKey: 'company', template: company, version: 4 }, { profileKey: 'customer:c', template: customer, version: 2 }]; } } };
  assert.equal((await readDocumentTemplate(db, 'firm-a', 'quote', 'c')).template.beforeText, 'Customer');
  assert.deepEqual(query.where, { organizationId: 'firm-a', kind: 'quote', profileKey: { in: ['company', 'customer:c'] } });
  const frozen = await freezeDocumentTemplate(db, 'firm-a', 'quote', 'c'); customer.layout.leftMm = 20; assert.equal(frozen.layout.leftMm, 15);
  assert.equal((await freezeDocumentTemplate(db, 'firm-a', 'quote', 'c', { ...company, beforeText: '' })).beforeText, '');
  await assert.rejects(freezeDocumentTemplate(db, 'firm-a', 'quote', 'c', { bad: true }), /document_template_invalid/);
  db.documentTemplateProfile.findMany = async () => []; assert.equal((await readDocumentTemplate(db, 'firm-b', 'invoice')).version, 0);
});
test('both A4 orientations reserve first/following-page paper regions independently of digital mail', () => {
  const template = defaultDocumentTemplate('invoice'); template.layout.leftMm = 20; template.layout.rightMm = 12; template.layout.letterheadFollowMm = 35;
  for (const [width, height] of [[210, 297], [297, 210]]) {
    const paper = documentGeometry(template, width, height, 'letterhead'); const digital = documentGeometry(template, width, height, 'digital');
    assert.equal(paper.top, 42); assert.equal(paper.followTop, 35); assert.equal(digital.top, 15); assert.equal(digital.followTop, 15);
    assert.equal(paper.width, width - 32); assert(paper.bottom - paper.followTop >= 110);
  }
});
test('document overrides must be validated and cannot turn email attachments into letterhead-only prints', () => {
  const template = defaultDocumentTemplate('orderConfirmation');
  const creation = { quoteId: 'q', expectedQuoteUpdatedAt: '2026-10-01T12:00:00.000Z', issueDate: '2026-10-01', paymentTerms: '', deliveryTerms: '', taxTreatment: 'STANDARD', taxRate: 19, idempotencyKey: 'synthetic-key', confirmation: 'CREATE_CUSTOMER_ORDER_CONFIRMATION', documentTemplate: template };
  assert.equal(parseCreateConfirmation(creation)?.documentTemplate?.beforeText, template.beforeText); assert.equal(parseCreateConfirmation({ ...creation, documentTemplate: null }), null);
  const invoice = { expectedVersion: 2, projectId: 'p', issueDate: '2026-10-01', dueDate: '2026-10-10', taxTreatment: 'STANDARD', confirmation: 'CREATE_FULL_ORDER_INVOICE', documentTemplate: template };
  assert.ok(parseChainInvoice(invoice)); assert.equal(parseChainInvoice({ ...invoice, documentTemplate: { ...template, paper: 'letterhead' } }), null);
  assert.equal(parseInvoiceDispatchInput({ recipient: 'synthetic@example.test', idempotencyKey: 'synthetic-key', confirmation: 'SEND_INVOICE_EMAIL', paper: 'letterhead' }), null);
});

test('embedded stationery is copied into snapshots and reserves the same safe regions as preprinted paper', async () => {
  const letterhead = { name: 'Synthetic stationery', dataUrl: 'data:image/jpeg;base64,/9j/2Q==', widthMm: 210, heightMm: 297 };
  const value = { ...defaultDocumentTemplate('invoice'), letterhead, layout: { ...defaultDocumentTemplate('invoice').layout, letterheadFollowMm: 42 } };
  const parsed = parseDocumentTemplate(value)!; assert(parsed); assert.notEqual(parsed.letterhead, letterhead);
  for (const bad of [{ ...letterhead, dataUrl: 'https://example.test/logo.png' }, { ...letterhead, widthMm: Infinity }, { ...letterhead, heightMm: 0 }, { ...letterhead, name: '' }, { ...letterhead, arbitrary: true }, { ...letterhead, dataUrl: `data:image/jpeg;base64,${'A'.repeat(1_400_000)}` }]) assert.equal(parseDocumentTemplate({ ...value, letterhead: bad }), null);
  for (const [width, height] of [[210, 297], [297, 210]]) {
    const geometry = documentGeometry(parsed, width, height);
    assert.equal(geometry.digital, false); assert.equal(geometry.top, 42); assert.equal(geometry.followTop, 42);
    assert.deepEqual(geometry, documentGeometry(parsed, width, height, 'letterhead'));
    const placement = documentLetterheadPlacement(letterhead, width, height, geometry.top, geometry.bottom);
    assert.equal(placement.header.width / placement.header.height, 210 / 297);
    assert.equal(placement.header.x + placement.header.width, width);
    assert.equal(placement.footer.y + placement.footer.height, height);
    assert.equal(placement.footer.clipY, geometry.bottom);
  }
  const db = { documentTemplateProfile: { findMany: async () => [{ profileKey: 'company', template: value, version: 1 }] } };
  const auxiliary = await readCompanyLetterhead(db, 'synthetic');
  assert.deepEqual(auxiliary.letterhead, letterhead); assert.equal(auxiliary.beforeText, ''); assert.equal(auxiliary.afterText, '');
});

test('stationery is painted before content on every new page and omitted on preprinted paper', () => {
  const images: unknown[] = []; const callbacks: Record<string, () => void> = {};
  const pdf: any = { x: 15, y: 17, page: { width: 595, height: 842 }, on: (name: string, callback: () => void) => { callbacks[name] = callback; }, save: () => pdf, restore: () => pdf, rect: () => pdf, clip: () => pdf, image: (...args: unknown[]) => { images.push(args); pdf.x = 0; pdf.y = 0; } };
  const value = { ...defaultDocumentTemplate('invoice'), letterhead: { name: 'Synthetic', dataUrl: 'data:image/jpeg;base64,/9j/2Q==', widthMm: 210, heightMm: 297 } };
  pdfTemplateLayout(pdf, value); assert.equal(images.length, 2); assert.equal(pdf.x, 15); assert.equal(pdf.y, 17);
  pdf.page = { width: 595, height: 842 }; callbacks.pageAdded(); assert.equal(images.length, 4);
  images.length = 0; delete callbacks.pageAdded; pdfTemplateLayout(pdf, value, 'letterhead');
  assert.equal(images.length, 0); assert.equal(callbacks.pageAdded, undefined);
});
