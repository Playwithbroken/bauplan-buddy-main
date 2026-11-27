import { createHash } from 'node:crypto';
import { csvDocument, csvText } from './managementCsv';

export const handoverRowLimit = 5000;
const byteLimit = 16 * 1024 * 1024;
export const handoverHash = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
export class HandoverError extends Error {
  constructor(public code: string, public status = 400) { super(code); }
}

export function handoverSnapshot<Row>(rows: Row[]) {
  const snapshot = { schemaVersion: 1, rows };
  if (rows.length > handoverRowLimit || Buffer.byteLength(JSON.stringify(snapshot), 'utf8') > byteLimit) {
    throw new HandoverError('management_document_export_limit', 409);
  }
  return snapshot;
}

export function readSnapshot<Row>(value: unknown, isRow: (row: unknown) => row is Row): Row[] {
  const record = value as { schemaVersion?: unknown; rows?: unknown };
  if (!record || record.schemaVersion !== 1 || !Array.isArray(record.rows) || record.rows.length > handoverRowLimit || !record.rows.every(isRow)) {
    throw new HandoverError('invoice_handover_snapshot_invalid', 503);
  }
  return record.rows;
}

function uniqueRows<Row extends { key: string }>(rows: Row[]) {
  const indexed = new Map(rows.map(row => [row.key, row]));
  if (indexed.size !== rows.length) throw new HandoverError('invoice_handover_snapshot_invalid', 503);
  return indexed;
}

export type HandoverLayout<Row> = {
  columns: readonly string[];
  label: (row: Row) => string;
  fields: (row: Row) => string[];
  cells: (row: Row) => string[];
};

type HandoverChange<Row> = { kind: 'Neu'; current: Row; previous: null }
  | { kind: 'Geändert'; current: Row; previous: Row }
  | { kind: 'Entfallen'; current: null; previous: Row };

export function collectHandoverChanges<Row extends { key: string }>(before: Row[], current: Row[], fields: (row: Row) => string[]) {
  const existing = uniqueRows(before);
  const now = uniqueRows(current);
  const changes: HandoverChange<Row>[] = [];
  for (const [key, row] of now) {
    const previous = existing.get(key);
    if (!previous) { changes.push({ kind: 'Neu', current: row, previous: null }); continue; }
    const oldFields = fields(previous);
    if (fields(row).some((field, index) => field !== oldFields[index])) changes.push({ kind: 'Geändert', current: row, previous });
  }
  for (const [key, row] of existing) {
    if (!now.has(key)) changes.push({ kind: 'Entfallen', current: null, previous: row });
  }
  return changes;
}

export function renderHandover<Row extends { key: string }>(before: Row[], current: Row[], layout: HandoverLayout<Row>) {
  const empty = Array<string>((layout.columns.length - 3) / 2).fill('');
  let addedCount = 0, changedCount = 0, removedCount = 0;
  const lines = collectHandoverChanges(before, current, layout.fields).map(change => {
    if (change.kind === 'Neu') addedCount++;
    else if (change.kind === 'Geändert') changedCount++;
    else removedCount++;
    const row = change.current ?? change.previous;
    return [csvText(change.kind), csvText(row.key), csvText(layout.label(row)),
      ...(change.current ? layout.cells(change.current) : empty), ...(change.previous ? layout.cells(change.previous) : empty)].join(';');
  });
  const csv = csvDocument(layout.columns, lines);
  if (Buffer.byteLength(csv, 'utf8') > byteLimit) throw new HandoverError('management_document_export_limit', 409);
  return { csv, addedCount, changedCount, removedCount };
}
