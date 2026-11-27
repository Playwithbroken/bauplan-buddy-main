import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Prisma } from '@bauplan/database';
import { berlinDate, exactBody, identifier, workDate, text, minutes, version, rate, laborCost, presentLabor } from '../src/domain/projectLabor';
test('Berlin day does not use UTC day around midnight', () => assert.equal(berlinDate(new Date('2026-10-03T22:30:00Z')), '2026-10-04'));
test('exact leap date is allowed; impossible dates and future days are rejected', () => {
  assert.equal(workDate('2024-02-29', new Date('2026-10-04')).toISOString(), '2024-02-29T00:00:00.000Z');
  for (const date of ['2026-02-29', '2026-04-31', '2026-13-01', '2026-10-05', '04.10.2026']) assert.throws(() => workDate(date, new Date('2026-10-04T10:00:00Z')));
});
test('whole minutes only, between one minute and 24 hours', () => {
  for (const value of [0, -1, 1441, 0.5, NaN, Infinity, '60', null]) assert.throws(() => minutes(value));
  assert.equal(minutes(1), 1); assert.equal(minutes(1440), 1440);
});
test('rates require explicit positive exact two-decimal string, never sales-price inference', () => {
  for (const value of ['0.00', '-10.00', '1000.01', '12.345', '12,34', '35', '1e2', 35, null]) assert.throws(() => rate(value));
  assert.equal(rate('35.00').toFixed(2), '35.00'); assert.equal(rate('1000.00').toFixed(2), '1000.00');
});
test('rounding is decimal half up per entry, also for one minute', () => {
  assert.equal(laborCost(1, rate('35.00')).toFixed(2), '0.58');
  assert.equal(laborCost(1, rate('0.30')).toFixed(2), '0.01');
  assert.equal(laborCost(485, rate('35.50')).toFixed(2), '286.96');
});
test('mass assignment, invalid IDs, empty notes and stale versions are rejected', () => {
  assert.throws(() => exactBody({ status: 'APPROVED' }, ['minutes'])); assert.throws(() => exactBody([], []));
  for (const value of ['', '../../a', 'a'.repeat(129), null]) assert.throws(() => identifier(value));
  for (const value of ['', ' ', 'a'.repeat(501), null]) assert.throws(() => text(value));
  for (const value of [0, 1.5, '1', Number.MAX_SAFE_INTEGER + 1]) assert.throws(() => version(value));
});
test('field-role projection omits internal rate, costs and currency even for approved entries', () => {
  const entry = { id: 'a', projectId: 'p', employeeId: 'e', employeeName: 'Labor', workDate: new Date('2026-10-03'),
    minutes: 60, activity: 'Montage', status: 'APPROVED', version: 2, createdAt: new Date('2026-10-03'), approvedAt: new Date('2026-10-03'),
    hourlyCostRate: new Prisma.Decimal(35), laborCost: new Prisma.Decimal(35), currency: 'EUR', requestKey: 'private-key', createdBy: 'private-actor' };
  const own = presentLabor(entry, false); for (const key of ['hourlyCostRate', 'laborCost', 'currency', 'requestKey', 'createdBy', 'approvedBy']) assert(!(key in own));
  assert.equal((presentLabor(entry, true) as any).laborCost, '35.00');
});
