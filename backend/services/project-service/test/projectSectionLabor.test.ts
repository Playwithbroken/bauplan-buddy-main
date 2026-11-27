import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { Prisma } from '@bauplan/database';
import { projectSectionLabor } from '../src/domain/projectSectionLabor';
import { parseAdjustmentChange, parseAdjustmentCreate } from '../src/domain/projectCostAdjustments';

const now = new Date('2026-11-22T10:00:00Z');
const workDate = new Date('2026-11-21T00:00:00Z');
const sections = [{ id: 'a', name: 'Werkstatt' }, { id: 'b', name: 'Montage' }];
const pending = {
  id: 'pending', sectionId: 'b', sectionCapturedAt: now, status: 'PENDING', minutes: 45, workDate,
  approvedAt: null, approvedBy: null, cancelledAt: null, hourlyCostRate: null, laborCost: null, currency: null,
};
const approved = {
  ...pending, id: 'approved', sectionId: 'a', status: 'APPROVED', minutes: 75, approvedAt: now, approvedBy: 'manager',
  currency: 'EUR', hourlyCostRate: new Prisma.Decimal('40.17'), laborCost: new Prisma.Decimal('50.21'),
};

test('section hours retain booking attribution while planned effort follows the task', () => {
  const { rows } = projectSectionLabor(sections, [
    { id: 'moved', status: 'IN_PROGRESS', sectionId: 'b', plannedMinutes: 120 },
    { id: 'unestimated', status: 'TODO', sectionId: 'b', plannedMinutes: null },
    { id: 'cancelledTask', status: 'CANCELLED', sectionId: 'a', plannedMinutes: 200 },
  ], [
    approved, pending,
    { ...pending, id: 'legacy', sectionCapturedAt: null, sectionId: null, minutes: 15 },
    { ...approved, id: 'cancelled', status: 'CANCELLED', cancelledAt: now },
  ], now);
  assert.deepEqual(rows.map(row => [row.section?.id, row.taskCount, row.knownMinutes, row.budgetMinutes,
    row.approvedMinutes, row.pendingMinutes, row.approvedLaborNet, row.legacyEntries]), [
    ['a', 0, 0, null, 75, 0, '50.21', 0],
    ['b', 2, 120, null, 0, 45, '0.00', 0],
    [undefined, 0, 0, null, 0, 15, '0.00', 1],
  ]);
});

test('section report rejects a duplicated, unknown or invalid cost source', () => {
  for (const entries of [[approved, approved], [{ ...approved, sectionId: 'unknown' }], [{ ...approved, sectionCapturedAt: null }],
    [{ ...approved, laborCost: new Prisma.Decimal('10.00') }]]) {
    assert.throws(() => projectSectionLabor(sections, [], entries, now), { status: 503 });
  }
});

test('active manual costs reconcile across sections, including signed corrections and unassigned costs', () => {
  const adjustment = (id: string, sectionId: string | null, amount: string) => ({ id, sectionId, netAmount: new Prisma.Decimal(amount) });
  const { rows } = projectSectionLabor(sections, [], [], now, [
    adjustment('transport', 'a', '12.30'), adjustment('correction', 'a', '-2.31'),
    adjustment('equipment', 'b', '20.00'), adjustment('general', null, '-1.10'),
  ]);
  assert.deepEqual(rows.map(row => row.manualCosts), [
    { count: 2, net: '9.99' }, { count: 1, net: '20.00' }, { count: 1, net: '-1.10' },
  ]);
  assert.throws(() => projectSectionLabor(sections, [], [], now, [adjustment('transport', 'foreign', '12.30')]), { status: 503 });
});

test('old create requests keep their hash and older edits preserve an existing section', () => {
  const { requestHash, values } = parseAdjustmentCreate({
    requestKey: 'key-1', sectionId: null, costDate: '2026-10-01', category: 'FREIGHT', netAmount: '12.30', description: 'Kleintransport',
  }, now);
  const { costDate, category, netAmount, description, reference } = values;
  assert.equal(requestHash, createHash('sha256').update(JSON.stringify({ costDate, category, netAmount, description, reference })).digest('hex'));
  const edit = { costDate: costDate.toISOString().slice(0, 10), category, netAmount: '12.30', description, expectedVersion: 1, reason: 'Änderung geprüft' };
  assert.equal(parseAdjustmentChange(edit, 'edit', now).values?.sectionId, undefined);
  assert.equal(parseAdjustmentChange({ ...edit, sectionId: null }, 'edit', now).values?.sectionId, null);
});
