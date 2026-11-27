import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ProjectInputError, projectDate, projectFields, projectStatus } from '../src/domain/projectRecord';

const create = { name: '  Montage  ', customerId: 'c1', customerName: 'Non-authoritative name', budget: 0,
  startDate: '2026-10-12', endDate: '2026-10-31', address: '  Baustelle 7\n34117 Kassel  ', description: '  Montage\nNach Zeichnung  ' };
test('creation preserves site, description, end date and exact zero budget, not client customer name', () => {
  const parsed = projectFields(create, true);
  assert.equal(parsed.name, 'Montage'); assert.equal(parsed.budget?.toFixed(2), '0.00');
  assert.equal(parsed.address, 'Baustelle 7\n34117 Kassel'); assert.equal(parsed.description, 'Montage\nNach Zeichnung');
  assert.equal(parsed.endDate?.toISOString(), '2026-10-31T00:00:00.000Z'); assert(!('customerName' in parsed));
});
test('patch distinguishes omitted fields, explicit zero and explicit clearing', () => {
  assert.deepEqual(projectFields({ description: ' changed ' }, false), { description: 'changed' });
  const parsed = projectFields({ budget: 0, startDate: '', endDate: null, description: '', address: null }, false);
  assert.equal(parsed.budget?.toString(), '0'); assert.equal(parsed.startDate, null); assert.equal(parsed.endDate, null);
  assert.equal(parsed.description, null); assert.equal(parsed.address, '');
  assert.equal(projectFields({ budget: null }, false).budget, null);
});
test('frontend statuses and database enums map exactly, without guessing archive as cancellation', () => {
  for (const [input, output] of [['planning', 'PLANNING'], ['active', 'ACTIVE'], ['on-hold', 'PAUSED'], ['paused', 'PAUSED'], ['completed', 'COMPLETED'], ['cancelled', 'CANCELLED'], ['PAUSED', 'PAUSED']]) assert.equal(projectStatus(input), output);
  for (const value of ['archived', 'all', 'toString', '__proto__', 0, null]) assert.throws(() => projectStatus(value), ProjectInputError);
});
test('real calendar dates, leap years and order only; no JavaScript rollover or locale guessing', () => {
  assert.equal(projectDate('2028-02-29')?.toISOString(), '2028-02-29T00:00:00.000Z');
  for (const date of ['2026-02-29', '2026-04-31', '2026-13-01', '1899-12-31', '12.10.2026', '2026-10-12T00:00:00Z', {}, 42]) assert.throws(() => projectDate(date));
  assert.throws(() => projectFields({ ...create, endDate: '2026-10-11' }, true));
});
test('finite nonnegative budget, at most cents, with an explicit upper bound', () => {
  for (const value of [0, '0', 12.34, '90071992547409.91']) assert.ok(projectFields({ budget: value }, false).budget);
  for (const value of [-1, NaN, Infinity, '1e2', '12,34', '1.234', true, {}, '90071992547409.92', ' '.repeat(20)]) assert.throws(() => projectFields({ budget: value }, false));
});
test('rejects mass assignment, unsupported financial fields and empty no-op updates', () => {
  for (const body of [null, [], {}, { customerName: 'Name only' }, { organizationId: 'other' }, { spent: 5 }, { progress: 50 }, { quoteId: 'q2' }]) assert.throws(() => projectFields(body, false));
  for (const extra of ['organizationId', 'id', 'number', 'createdAt', 'invoicedAmount', '__proto__']) {
    const body = JSON.parse(JSON.stringify(create).slice(0, -1) + `,"${extra}":"forged"}`);
    assert.throws(() => projectFields(body, true));
  }
});
test('bounded text and identifiers reject control characters without losing multiline details', () => {
  for (const patch of [{ name: ' ' }, { name: 'Name\nOther' }, { name: 'A'.repeat(201) }, { customerId: '../../c1' }, { customerId: '' },
    { description: 'A'.repeat(10001) }, { address: 'A'.repeat(1001) }, { description: 'Hidden\u0000' }, { address: {} }]) assert.throws(() => projectFields({ ...create, ...patch }, true));
  assert.ok(projectFields({ ...create, name: 'A'.repeat(200), description: 'A'.repeat(10000), address: 'A'.repeat(1000) }, true));
});
test('schema and additive migration agree; historical values are not inferred or rewritten', () => {
  const schema = readFileSync(resolve(__dirname, '../../../prisma/schema.prisma'), 'utf8');
  const project = schema.match(/model Project \{([\s\S]*?)\n\}/)![1];
  for (const field of ['description', 'address']) assert.match(project, new RegExp(`\\b${field}\\s+String\\?`));
  const sql = readFileSync(resolve(__dirname, '../../../prisma/migrations/20261012010000_project_details/migration.sql'), 'utf8');
  assert.match(sql, /ADD COLUMN "description" TEXT/); assert.match(sql, /ADD COLUMN "address" TEXT/);
  assert(!/\b(?:DROP|DELETE|UPDATE|TRUNCATE)\b/i.test(sql));
  assert(!/ARCHIVED/.test(schema.match(/enum ProjectStatus \{([\s\S]*?)\n\}/)![1]));
  assert.match(project, /\barchivedAt\s+DateTime\?/);
  const archive = readFileSync(resolve(__dirname, '../../../prisma/migrations/20261012020000_project_archive/migration.sql'), 'utf8');
  assert.match(archive, /ADD COLUMN "archivedAt" TIMESTAMP\(3\)/);
  assert(!/\b(?:DROP|DELETE|UPDATE|TRUNCATE)\b/i.test(archive));
});
