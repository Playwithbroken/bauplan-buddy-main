import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parsePositionTitle, positionTitleFields, positionPdfRow } from '@bauplan/common';

test('optional position headings are bounded plain text; legacy lines get no invented title', () => {
  assert.equal(parsePositionTitle(undefined), undefined); assert.equal(parsePositionTitle('  '), undefined);
  assert.equal(parsePositionTitle(' Stahlgeländer '), 'Stahlgeländer'); assert.equal(parsePositionTitle('A'.repeat(150)), 'A'.repeat(150));
  for (const value of [123, {}, 'A'.repeat(151), 'Title\nOther', 'Title\u0000']) assert.equal(parsePositionTitle(value), null);
  assert.deepEqual(positionTitleFields(null), {}); assert.deepEqual(positionTitleFields({ positionTitle: ' Steel ' }), { title: 'Steel' });
});

for (const descriptionIndex of [1, 2]) test(`long text paginates in description column ${descriptionIndex} without repeating prices or quantities`, () => {
  let page = 1; let font = ''; const written: Array<{ text: string; y: number; page: number; font: string }> = [];
  const pdf: any = { y: 55, font(name: string) { font = name; return this; }, fontSize() { return this; }, fillColor() { return this; },
    widthOfString: (value: string) => value.length * 4, currentLineHeight: () => 10, heightOfString: () => 10,
    text(value: string, _x: number, y: number) { written.push({ text: value, y, page, font }); return this; },
    rect() { return this; }, fill() { return this; }, strokeColor() { return this; }, lineWidth() { return this; }, moveTo() { return this; }, lineTo() { return this; }, stroke() { return this; } };
  const text = 'Detailed text '.repeat(150) + 'END OF DESCRIPTION';
  const cells = descriptionIndex === 1 ? ['1', text, '2', 'm', '185,57 €', '371,14 €'] : ['1', 'Material', text, '2 m', '185,57 €', '371,14 €'];
  const widths = descriptionIndex === 1 ? [25, 130, 40, 30, 60, 60] : [25, 50, 130, 40, 60, 60];
  positionPdfRow(pdf, { cells, widths, descriptionIndex, title: 'Steel railing', left: 20, bottom: 100, freshTop: 20, fontSize: 9, nextPage: () => { page++; pdf.y = 20; } });
  assert(page > 2); assert.equal(written.filter(line => line.text === '185,57 €').length, 1); assert.equal(written.filter(line => line.text === '371,14 €').length, 1);
  const heading = written.find(line => line.text === 'Steel railing')!; assert.equal(heading.font, 'Helvetica-Bold');
  const firstBody = written.find(line => line.text.startsWith('Detailed'))!; assert.equal(firstBody.font, 'Helvetica'); assert.equal(heading.page, firstBody.page);
  assert(written.every(line => line.y >= 20 && line.y + 10 <= 100));
  assert(written.map(line => line.text).join(' ').includes('END OF DESCRIPTION'));
  if (descriptionIndex === 2) { assert.equal(written.filter(line => line.text === 'Material').length, 1); assert.equal(written.filter(line => line.text === '2 m').length, 1); }
});
test('catalog heading migration is additive, nullable and does not rewrite legacy names or descriptions', () => {
  const sql = readFileSync(resolve('../../prisma/migrations/20261002000000_position_template_text/migration.sql'), 'utf8');
  assert.match(sql, /ADD COLUMN "positionTitle" VARCHAR\(150\)/);
  assert.match(sql, /"positionTitle" IS NULL/); assert.match(sql, /CommercialPositionTemplate_positionTitle_check/);
  assert.doesNotMatch(sql, /DROP TABLE|DROP COLUMN|UPDATE\s+"CommercialPositionTemplate"|NOT NULL/i);
});
