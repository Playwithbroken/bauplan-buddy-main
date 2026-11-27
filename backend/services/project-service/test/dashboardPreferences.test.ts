import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allowedPresetsForRole,
  defaultLayoutForPreset,
  parseDashboardPreferenceInput,
  sanitizeLayoutForRole,
} from '../src/domain/dashboardPreferences';
import { ProjectInputError } from '../src/domain/projectRecord';

test('allowedPresetsForRole grants all 5 presets to ADMIN/MANAGER and restricts USER', () => {
  assert.equal(allowedPresetsForRole('ADMIN').length, 5);
  assert.equal(allowedPresetsForRole('MANAGER').length, 5);
  assert.deepEqual(allowedPresetsForRole('USER'), ['TECHNICAL_DRAWING', 'CALCULATION']);
});

test('sanitizeLayoutForRole strips revoked financial cards when role drops from MANAGER to USER', () => {
  const managerLayout = defaultLayoutForPreset('ACCOUNTING', 'MANAGER');
  assert.ok(managerLayout.some(c => c.cardId === 'acc_invoices_overview' && c.visible));

  const downgraded = sanitizeLayoutForRole('ACCOUNTING', managerLayout, 'USER');
  assert.equal(downgraded.preset, 'TECHNICAL_DRAWING');
  assert.ok(!downgraded.cards.some(c => c.cardId === 'acc_invoices_overview'));
  assert.ok(!downgraded.cards.some(c => c.cardId === 'mgmt_kpis'));
  assert.ok(downgraded.cards.some(c => c.cardId === 'draw_revisions_workshop_release'));
});

test('parseDashboardPreferenceInput rejects forbidden preset or card for USER', () => {
  assert.throws(
    () => parseDashboardPreferenceInput({ preset: 'ACCOUNTING' }, 'USER'),
    (err: unknown) => err instanceof ProjectInputError && err.status === 403,
  );
  assert.throws(
    () =>
      parseDashboardPreferenceInput(
        {
          preset: 'TECHNICAL_DRAWING',
          cards: [{ cardId: 'mgmt_kpis', visible: true, order: 0 }],
        },
        'USER',
      ),
    (err: unknown) => err instanceof ProjectInputError && err.status === 403,
  );
});

test('parseDashboardPreferenceInput preserves custom order and visibility for permitted cards', () => {
  const result = parseDashboardPreferenceInput(
    {
      preset: 'TECHNICAL_DRAWING',
      cards: [
        { cardId: 'draw_revisions_workshop_release', visible: true, order: 0 },
        { cardId: 'draw_my_tasks_sections', visible: false, order: 1 },
      ],
    },
    'USER',
  );
  assert.equal(result.preset, 'TECHNICAL_DRAWING');
  assert.equal(result.cards[0].cardId, 'draw_revisions_workshop_release');
  assert.equal(result.cards[0].visible, true);
  assert.equal(result.cards[1].cardId, 'draw_my_tasks_sections');
  assert.equal(result.cards[1].visible, false);
});
