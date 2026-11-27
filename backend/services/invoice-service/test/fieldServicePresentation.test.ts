import assert from 'node:assert/strict';
import test from 'node:test';
import { presentTemplate, presentWorkSheet } from '../src/routes/fieldService';

const template = { id: 'tpl-1', code: 'STD', type: 'LABOR', unitPrice: 89, taxRate: 19, costPrice: 35, costNote: 'Private wage basis' };
const workSheet = {
  id: 'sheet-1', status: 'CONFIRMED', customerSignature: Buffer.from('private'), pricedAt: new Date(),
  customer: { legalName: 'Kunde' }, project: { name: 'Projekt' },
  lines: [{ id: 'line-1', type: 'LABOR', description: 'Montage', quantity: 2, unit: 'Std.', unitPrice: 89, taxRate: 19 }],
};

test('removes internal prices from field-user responses', () => {
  const safeTemplate = presentTemplate(template, false);
  const safeSheet = presentWorkSheet(workSheet, false);
  assert.equal('unitPrice' in safeTemplate, false);
  assert.equal('taxRate' in safeTemplate, false);
  assert.equal('costPrice' in safeTemplate, false);
  assert.equal('costNote' in safeTemplate, false);
  assert.equal('unitPrice' in safeSheet.lines[0], false);
  assert.equal('taxRate' in safeSheet.lines[0], false);
  assert.equal('netAmount' in safeSheet, false);
  assert.equal('customerSignature' in safeSheet, false);
  assert.equal(safeSheet.canManagePricing, false);
});

test('exposes internal prices only for commercial roles', () => {
  assert.equal(presentTemplate(template, true).costPrice, 35);
  assert.equal(presentTemplate(template, true).unitPrice, 89);
  const internal = presentWorkSheet(workSheet, true);
  assert.equal(internal.lines[0].unitPrice, 89);
  assert.equal(internal.lines[0].taxRate, 19);
  assert.equal(internal.netAmount, 178);
  assert.equal(internal.canManagePricing, true);
});
test('catalog public text includes explicit headings but never invents one from the internal name', () => {
  const titled = presentTemplate({ ...template, name: 'Internal name', positionTitle: 'Montage', description: 'First line.\nSecond line.' }, false);
  assert.equal(titled.title, 'Montage'); assert.equal(titled.description, 'First line.\nSecond line.');
  assert(!('positionTitle' in titled)); assert(!('costNote' in titled));
  assert(!('title' in presentTemplate({ ...template, name: 'Internal name', positionTitle: null }, true)));
});
test('worksheet title is public text while selling prices remain internal', () => {
  const result = presentWorkSheet({ ...workSheet, lines: [{ ...workSheet.lines[0], metadata: { positionTitle: 'Türreparatur' } }] }, false);
  assert.equal(result.lines[0].title, 'Türreparatur');
  assert(!('unitPrice' in result.lines[0])); assert(!('taxRate' in result.lines[0]));
  assert(!('title' in presentWorkSheet(workSheet, false).lines[0]));
});
