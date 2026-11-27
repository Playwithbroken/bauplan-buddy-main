import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseEvidenceQuery, presentEvidence, type EvidenceRecord } from '../src/domain/managementEvidence';
import { createHash } from 'node:crypto';
import { parseManagementDocumentInput, verifiedOriginal } from '../src/domain/managementDocument';

const now = new Date('2026-10-03T12:00:00Z');
test('evidence validates filters and clips dates at the Berlin reporting day', () => {
  const query = parseEvidenceQuery({ year: '2026', month: '10', kind: 'billed' }, now)!;
  assert.equal(query.dateFilter.gte?.toISOString(), '2026-10-01T00:00:00.000Z');
  assert.equal(query.dateFilter.lt.toISOString(), '2026-10-04T00:00:00.000Z');
  assert.equal(parseEvidenceQuery({ year: '2025', kind: 'open' }, now)!.dateFilter.gte, undefined);
  for (const extra of [{ month: '13' }, { month: ['1'] }, { page: '-1' }, { page: '1000' }, { organizationId: 'other' }, { year: '2027' }, { kind: 'unknown' }]) {
    assert.equal(parseEvidenceQuery({ year: '2026', kind: 'billed', ...extra }, now), null);
  }
  assert.equal(parseEvidenceQuery({ year: '2026', kind: 'open', month: '1' }, now), null);
});
test('evidence rounds each document and keeps the full total across pages', () => {
  const records: EvidenceRecord[] = Array.from({ length: 51 }, (_, index) => ({ id: String(index), number: `R-${index}`, reference: null, partnerName: 'Test', date: now, dueDate: now, status: 'PAID', amount: index === 50 ? '-0.015' : '1.005' }));
  const query = parseEvidenceQuery({ year: '2026', kind: 'billed', page: '1' }, now)!;
  const result = presentEvidence(records, query, 'company-a', now);
  assert.equal(result.totalAmount, '50.48');
  assert.equal(result.totalCount, 51);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].amount, '-0.02');
  assert.equal(result.rows[0].id, '50');
  assert.equal(result.basis, 'net');
  assert.throws(() => presentEvidence(Array(50001).fill(records[0]), query, 'company-a', now), /management_report_limit/);
});
test('document detail accepts only bounded identifiers, known types and no tenant query overrides', () => {
  assert.deepEqual(parseManagementDocumentInput('invoice', 'legacy-id', {}), { type: 'invoice', id: 'legacy-id' });
  for (const [type, id, query] of [['other', 'id', {}], ['invoice', '../id', {}], ['invoice', 'x'.repeat(201), {}], ['invoice', 'id', { organizationId: 'other' }]] as const) assert.equal(parseManagementDocumentInput(type, id, query), null);
});
test('original download refuses altered content or an incorrect byte count', () => {
  const content = Buffer.from('original test file'); const sha256 = createHash('sha256').update(content).digest('hex');
  const original = { content, byteSize: content.length, sha256 };
  assert.deepEqual(verifiedOriginal(original), content);
  assert.throws(() => verifiedOriginal({ ...original, byteSize: 1 }), /management_original_integrity/);
  assert.throws(() => verifiedOriginal({ ...original, content: Buffer.from('altered test file') }), /management_original_integrity/);
});

test('due evidence rejects mixed period scopes and unknown or repeated bucket filters', () => {
  for (const kind of ['open', 'supplier_open']) {
    const query = parseEvidenceQuery({ year: '2025', kind, dueBucket: 'next_7' }, now)!;
    assert.equal(query.month, null); assert.equal(query.dateFilter.gte, undefined);
    assert.equal(query.dueDateFilter!.gte!.toISOString(), '2026-10-04T00:00:00.000Z');
    assert.equal(query.dueDateFilter!.lt!.toISOString(), '2026-10-11T00:00:00.000Z');
    for (const extra of [{ month: '1' }, { dueBucket: 'unknown' }, { dueBucket: ['today'] }, { dueBucket: '' }]) assert.equal(parseEvidenceQuery({ year: '2025', kind, ...extra }, now), null);
  }
  assert.equal(parseEvidenceQuery({ year: '2026', kind: 'billed', dueBucket: 'today' }, now), null);
});
test('due evidence totals all matching pages only and preserves the supplier net basis', () => {
  const records: EvidenceRecord[] = Array.from({ length: 51 }, (_, index) => ({ id: String(index), number: `ER-${index}`, reference: null, partnerName: 'Test', date: now, dueDate: new Date('2026-10-04T00:00:00Z'), status: 'APPROVED', amount: '1.005' }));
  records.push({ ...records[0], id: 'other-bucket', dueDate: now, amount: '999.00' });
  const query = parseEvidenceQuery({ year: '2026', kind: 'supplier_open', dueBucket: 'next_7', page: '1' }, now)!;
  const result = presentEvidence(records, query, 'company-a', now);
  assert.equal(result.totalCount, 51); assert.equal(result.totalAmount, '51.51');
  assert.equal(result.rows.length, 1); assert.equal(result.rows[0].id, '50');
  assert.equal(result.basis, 'net'); assert.equal(result.dueBucket, 'next_7');
});
