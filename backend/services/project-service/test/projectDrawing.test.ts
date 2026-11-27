import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertDrawingTransitionAllowed,
  parseDrawingCreateInput,
  parseDrawingUpdateInput,
} from '../src/domain/projectDrawing';
import { ProjectInputError } from '../src/domain/projectRecord';

test('parseDrawingCreateInput validates and normalizes valid drawing input', () => {
  const parsed = parseDrawingCreateInput({
    drawingNumber: ' Z-101 ',
    title: ' Geländer Achse A-D ',
    revision: ' A ',
    sectionId: 'sec-1',
    measurementDate: '2026-11-28',
    dueDate: '2026-12-05',
    notes: 'Feuerverzinkt',
  });
  assert.equal(parsed.drawingNumber, 'Z-101');
  assert.equal(parsed.title, 'Geländer Achse A-D');
  assert.equal(parsed.revision, 'A');
  assert.equal(parsed.sectionId, 'sec-1');
  assert.equal(parsed.measurementDate?.toISOString().slice(0, 10), '2026-11-28');
  assert.equal(parsed.dueDate?.toISOString().slice(0, 10), '2026-12-05');
});

test('parseDrawingCreateInput rejects missing number or invalid date', () => {
  assert.throws(() => parseDrawingCreateInput({ title: 'Test', revision: 'A' }), ProjectInputError);
  assert.throws(
    () =>
      parseDrawingCreateInput({
        drawingNumber: 'Z-1',
        title: 'Test',
        revision: 'A',
        dueDate: '2026-02-30',
      }),
    ProjectInputError,
  );
});

test('parseDrawingUpdateInput requires integer version >= 1', () => {
  assert.throws(() => parseDrawingUpdateInput({ status: 'IN_REVIEW' }), ProjectInputError);
  const parsed = parseDrawingUpdateInput({ version: 2, status: 'IN_REVIEW' });
  assert.equal(parsed.expectedVersion, 2);
  assert.equal(parsed.status, 'IN_REVIEW');
});

test('assertDrawingTransitionAllowed enforces workflow and manager-only approvals', () => {
  // User can submit draft for review and return from review to draft
  assert.doesNotThrow(() => assertDrawingTransitionAllowed('DRAFT', 'IN_REVIEW', false));
  assert.doesNotThrow(() => assertDrawingTransitionAllowed('IN_REVIEW', 'DRAFT', false));

  // User cannot approve or release to workshop
  assert.throws(
    () => assertDrawingTransitionAllowed('IN_REVIEW', 'APPROVED', false),
    (err: unknown) => err instanceof ProjectInputError && err.status === 403,
  );
  assert.throws(
    () => assertDrawingTransitionAllowed('APPROVED', 'RELEASED_TO_WORKSHOP', false),
    (err: unknown) => err instanceof ProjectInputError && err.status === 403,
  );

  // Manager can approve and release to workshop
  assert.doesNotThrow(() => assertDrawingTransitionAllowed('IN_REVIEW', 'APPROVED', true));
  assert.doesNotThrow(() => assertDrawingTransitionAllowed('APPROVED', 'RELEASED_TO_WORKSHOP', true));

  // Cannot skip review directly from DRAFT to RELEASED_TO_WORKSHOP
  assert.throws(
    () => assertDrawingTransitionAllowed('DRAFT', 'RELEASED_TO_WORKSHOP', true),
    (err: unknown) => err instanceof ProjectInputError && err.status === 409,
  );
});
