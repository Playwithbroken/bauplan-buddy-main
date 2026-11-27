import test from 'node:test';
import assert from 'node:assert/strict';
import { sectionBody, taskDependencyState, taskGraph, type TaskNode } from '../src/domain/projectTask';
import { logisticsInput } from '../src/domain/projectSectionLogistics';
import { ProjectInputError } from '../src/domain/projectRecord';

test('sectionBody accepts optional responsibleUserId and preserves backwards compatibility', () => {
  const withoutResp = sectionBody({
    name: 'Abschnitt A',
    position: 1,
    startDate: '2026-11-01',
    endDate: '2026-11-30',
    version: 0,
  });
  assert.equal(withoutResp.plan.responsibleUserId, null);

  const withResp = sectionBody({
    name: 'Abschnitt B',
    position: 2,
    startDate: '2026-12-01',
    endDate: '2026-12-15',
    version: 1,
    responsibleUserId: 'user-leiter-1',
  });
  assert.equal(withResp.plan.responsibleUserId, 'user-leiter-1');
});

test('logisticsInput validates partial surface returns and rejects returned > total', () => {
  const valid = logisticsInput(
    {
      version: 1,
      provider: 'Verzinkerei Nord',
      plannedDispatch: '2026-11-10',
      actualDispatch: '2026-11-10',
      expectedReturn: '2026-11-20',
      actualReturn: null,
      totalQuantity: '20',
      returnedQuantity: '12',
      unit: 'Stk',
      partialNote: 'Achse A-B bereits zurück',
    },
    '2026-11-27',
  );
  assert.equal(valid.plan?.totalQuantity, '20');
  assert.equal(valid.plan?.returnedQuantity, '12');
  assert.equal(valid.plan?.unit, 'Stk');

  assert.throws(
    () =>
      logisticsInput(
        {
          version: 1,
          provider: 'Verzinkerei Nord',
          plannedDispatch: '2026-11-10',
          actualDispatch: null,
          expectedReturn: '2026-11-20',
          actualReturn: null,
          totalQuantity: '10',
          returnedQuantity: '15',
        },
        '2026-11-27',
      ),
    ProjectInputError,
  );
});

test('taskDependencyState propagates indirect surface return delays across multi-hop predecessor chains', () => {
  const d = (iso: string) => new Date(`${iso}T00:00:00Z`);
  // Chain: Verzinkung (delayed return 2026-11-15 instead of planned 2026-11-10) -> Beschichtung (2 days) -> Montage (planned 2026-11-15)
  const nodes: TaskNode[] = [
    {
      id: 'verzinkung',
      startDate: d('2026-11-05'),
      endDate: d('2026-11-10'),
      bufferDays: 0,
      status: 'IN_PROGRESS',
      predecessorIds: [],
      surfaceLogistics: { expectedReturn: '2026-11-15', actualReturn: null },
    },
    {
      id: 'beschichtung',
      startDate: d('2026-11-11'),
      endDate: d('2026-11-13'),
      bufferDays: 0,
      status: 'TODO',
      predecessorIds: ['verzinkung'],
    },
    {
      id: 'montage',
      startDate: d('2026-11-15'),
      endDate: d('2026-11-18'),
      bufferDays: 0,
      status: 'TODO',
      predecessorIds: ['beschichtung'],
    },
  ];
  const graph = taskGraph(nodes);
  const montageState = taskDependencyState(nodes[2], graph, null);

  // Direct predecessor planned end is 2026-11-13 -> direct earliestStartDate is 2026-11-14 (no direct conflict)
  assert.equal(montageState.earliestStartDate, '2026-11-14');
  assert.equal(montageState.scheduleConflict, false);

  // Indirect delay from Verzinkung (return 2026-11-15) shifts Beschichtung to 16..18 -> Montage earliest 2026-11-19!
  assert.equal(montageState.transitiveEarliestStartDate, '2026-11-19');
  assert.equal(montageState.indirectScheduleConflict, true);
  assert.ok(montageState.delayedAncestorIds.includes('verzinkung'));
});
