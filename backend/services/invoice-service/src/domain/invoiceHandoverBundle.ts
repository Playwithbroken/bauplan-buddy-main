import { createHash } from 'node:crypto';
import { DATEV_HANDOVER_MANIFEST_COLUMNS, INVOICE_HANDOVER_FILE_SIZE_LIMIT, safeInvoiceHandoverFilename,
  type DatevInvoiceHandoverPreview, type InvoiceHandoverEvidenceSide } from '@bauplan/common';
import { Prisma } from '@bauplan/database';
import { zipSync, type Zippable } from 'fflate';
import { HandoverError } from './accountingHandover';
import { invoiceHandoverFileChanges, type InvoiceExportRow } from './invoiceHandover';
import { csvDocument, csvText } from './managementCsv';

const MiB = 1024 * 1024;
const fileLimit = 500;
const byteLimit = 64 * MiB;
const zipDate = new Date(2000, 0, 1);
const datevTimestamp = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
const digest = (content: Uint8Array) => createHash('sha256').update(content).digest('hex');
const invalid = () => new HandoverError('invoice_bundle_file_invalid', 503);
const oversized = () => new HandoverError('invoice_bundle_limit', 409);
const datevFileByteLimit = 20_000_000;

const sources = {
  supplier: { table: Prisma.sql`"SupplierInvoiceOriginal"`, id: Prisma.sql`"supplierInvoiceId"`, content: Prisma.sql`"content"` },
  invoice: { table: Prisma.sql`"InvoiceRelease"`, id: Prisma.sql`"invoiceId"`, content: Prisma.sql`"pdf"` },
  cancellation: { table: Prisma.sql`"InvoiceCancellationApproval"`, id: Prisma.sql`"invoiceId"`, content: Prisma.sql`"document"` },
  partial: { table: Prisma.sql`"InvoicePartialCancellationApproval"`, id: Prisma.sql`"invoiceId"`, content: Prisma.sql`"document"` },
} as const;
type Source = keyof typeof sources;
type Reference = { source: Source; id: string; sha256: string; filename: string };
const referenceKey = ({ source, id }: Pick<Reference, 'source' | 'id'>) => source + '/' + id;

function documentReference(row: InvoiceExportRow): Reference | null {
  const detail = row.accounting;
  if (!detail?.sha256) return null;
  const source = detail.evidence === 'Lieferantenoriginal' ? 'supplier' : detail.evidence === 'Freigegebenes PDF' ? 'invoice'
    : detail.evidence === 'Storno-XML' ? 'cancellation' : detail.evidence === 'Teilstorno-XML' ? 'partial' : null;
  if (!source) throw invalid();
  let prefix = '';
  switch (source) {
    case 'supplier':
      if (row.kind !== 'INCOMING' || !['APPROVED', 'PAID'].includes(row.status)) throw invalid();
      prefix = 'INCOMING:';
      break;
    case 'invoice':
      if (row.kind !== 'OUTGOING' || !['SENT', 'PAID', 'OVERDUE', 'CANCELLED'].includes(row.status)) throw invalid();
      prefix = 'OUTGOING:';
      break;
    case 'cancellation':
      if (row.kind !== 'OUTGOING' || row.status !== 'CANCELLATION_BOOKED') throw invalid();
      prefix = 'OUTGOING:storno-';
      break;
    case 'partial':
      if (row.kind !== 'OUTGOING' || row.status !== 'PARTIAL_CANCELLATION_BOOKED') throw invalid();
      prefix = 'OUTGOING:teilstorno-';
      break;
  }
  const id = row.key.slice(prefix.length);
  if (!row.key.startsWith(prefix) || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,199}$/.test(id)) throw invalid();
  return { source, id, sha256: detail.sha256, filename: detail.filename };
}

function groupReferences(references: Reference[]) {
  const groups = new Map<Source, string[]>();
  const requested = new Set<string>();
  for (const reference of references) {
    const key = referenceKey(reference);
    if (requested.has(key)) throw invalid();
    requested.add(key);
    const group = groups.get(reference.source) ?? [];
    group.push(reference.id);
    groups.set(reference.source, group);
  }
  return groups;
}

const fileScope = (organizationId: string, id: Prisma.Sql, ids: string[]) =>
  Prisma.sql`"organizationId" = ${organizationId} AND ${id} IN (${Prisma.join(ids)})`;

async function loadFileSizes(tx: Prisma.TransactionClient, organizationId: string, groups: ReturnType<typeof groupReferences>) {
  const sizes = new Map<string, number>();
  for (const [source, ids] of groups) {
    const { table, id, content } = sources[source];
    const rows = await tx.$queryRaw<Array<{ id: string; bytes: number }>>`
      SELECT ${id} AS id, octet_length(${content}) AS bytes FROM ${table} WHERE ${fileScope(organizationId, id, ids)}
    `;
    if (rows.length !== ids.length) throw invalid();
    for (const row of rows) {
      if (!Number.isInteger(row.bytes) || row.bytes < 1) throw invalid();
      sizes.set(referenceKey({ source, id: row.id }), row.bytes);
    }
  }
  return sizes;
}

async function loadVerifiedFiles<FileReference extends Reference>(tx: Prisma.TransactionClient, organizationId: string,
  references: FileReference[], groups: ReturnType<typeof groupReferences>, sizes: Map<string, number>) {
  const files = new Map<string, Uint8Array>();
  for (const [source, ids] of groups) {
    const { table, id, content } = sources[source];
    const rows = await tx.$queryRaw<Array<{ id: string; content: Uint8Array }>>`
      SELECT ${id} AS id, ${content} AS content FROM ${table} WHERE ${fileScope(organizationId, id, ids)}
    `;
    for (const row of rows) {
      const key = referenceKey({ source, id: row.id });
      if (!(row.content instanceof Uint8Array) || row.content.byteLength !== sizes.get(key)) throw invalid();
      files.set(key, row.content);
    }
  }
  return new Map(references.map(reference => {
    const content = files.get(referenceKey(reference));
    if (!content || digest(content) !== reference.sha256) throw invalid();
    return [reference, content];
  }));
}

function storedSize(sizes: Map<string, number>, reference: Reference) {
  const bytes = sizes.get(referenceKey(reference));
  if (bytes === undefined) throw invalid();
  return bytes;
}

export async function readInvoiceHandoverEvidence(tx: Prisma.TransactionClient, organizationId: string,
  before: InvoiceExportRow[], current: InvoiceExportRow[], csv: string, key: string, side: InvoiceHandoverEvidenceSide) {
  const change = invoiceHandoverFileChanges(before, current, csv).find(item => (item.current ?? item.previous).key === key);
  const row = change?.[side];
  const reference = row ? documentReference(row) : null;
  if (!reference) throw new HandoverError('invoice_handover_evidence_not_found', 404);
  const references = [reference];
  const groups = groupReferences(references);
  const sizes = await loadFileSizes(tx, organizationId, groups);
  if (storedSize(sizes, reference) > INVOICE_HANDOVER_FILE_SIZE_LIMIT) throw oversized();
  const files = await loadVerifiedFiles(tx, organizationId, references, groups, sizes);
  const data = files.get(reference);
  if (!data) throw invalid();
  return { filename: reference.filename, data };
}

export async function buildInvoiceHandoverBundle(tx: Prisma.TransactionClient, organizationId: string,
  before: InvoiceExportRow[], current: InvoiceExportRow[], csv: string, csvFilename: string) {
  const changes = invoiceHandoverFileChanges(before, current, csv);
  const references: Array<Reference & { path: string }> = [];
  const lines = changes.map((change, index) => {
    const row = change.current ?? change.previous;
    const reference = change.current ? documentReference(row) : null;
    const path = reference ? `Belege/${String(index + 1).padStart(4, '0')}-${safeInvoiceHandoverFilename(reference.filename)}` : '';
    if (reference) references.push({ ...reference, path });
    const state = reference ? 'Im Paket' : change.kind === 'Entfallen' ? 'Entfallen'
      : row.accounting?.evidence ?? 'Frühere CSV ohne Dateinachweis';
    return [change.kind, row.key, row.number, state, row.accounting?.filename ?? '', path, reference?.sha256 ?? '']
      .map(csvText).join(';');
  });
  const manifest = csvDocument(['Änderung', 'Nachweis-ID', 'Belegnummer', 'Dateistand', 'Belegdatei', 'Pfad im Paket', 'SHA-256'], lines);
  const csvBytes = Buffer.from(csv, 'utf8');
  const manifestBytes = Buffer.from(manifest, 'utf8');
  let total = csvBytes.length + manifestBytes.length;
  if (references.length > fileLimit || total > byteLimit) throw oversized();
  const groups = groupReferences(references);
  const sizes = await loadFileSizes(tx, organizationId, groups);
  for (const reference of references) {
    const bytes = storedSize(sizes, reference);
    if (bytes > INVOICE_HANDOVER_FILE_SIZE_LIMIT || (total += bytes) > byteLimit) throw oversized();
  }
  const files = await loadVerifiedFiles(tx, organizationId, references, groups, sizes);
  const archive: Zippable = { [csvFilename]: csvBytes, 'Belegliste.csv': manifestBytes };
  for (const [reference, content] of files) {
    archive[reference.path] = content;
  }
  // The archive stores the original bytes with a fixed ZIP timestamp.
  return zipSync(archive, { level: 0, mtime: zipDate });
}

function documentGuid(organizationId: string, reference: Reference) {
  // Keep the same document ID across monthly and annual packages and across downloads.
  const bytes = createHash('sha256').update(JSON.stringify(['Bauplan Buddy DATEV', organizationId, reference.source, reference.id])).digest();
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex', 0, 16);
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

type DatevEntry = {
  reference: Reference;
  type: 1 | 2;
  guid: string;
  filename: string;
  part: number;
};

function datevXmlLine({ guid, type, filename }: DatevEntry) {
  return `    <document guid="${guid}" type="${type}" processID="1"><extension xsi:type="File" name="${filename}"/></document>`;
}

function datevXml(preparedAt: Date, entries: DatevEntry[]) {
  // DATEV's date type requires a date and time without an offset.
  const date = datevTimestamp.format(preparedAt).replace(' ', 'T');
  return Buffer.from([
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<archive xmlns="http://xml.datev.de/bedi/tps/document/v06.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" version="6.0" generatingSystem="Bauplan Buddy">',
    `  <header><date>${date}</date></header>`,
    '  <content>',
    ...entries.map(datevXmlLine),
    '  </content>',
    '</archive>',
    '',
  ].join('\n'), 'utf8');
}

export async function planDatevInvoiceHandover(tx: Prisma.TransactionClient, organizationId: string,
  before: InvoiceExportRow[], current: InvoiceExportRow[], csv: string, preparedAt: Date) {
  const changes = invoiceHandoverFileChanges(before, current, csv);
  const references = new Map<string, Reference>();
  changes.forEach(change => {
    if (change.kind !== 'Neu' || !change.current.accounting?.filename.toLowerCase().endsWith('.pdf')) return;
    const reference = documentReference(change.current);
    if (reference?.source === 'supplier' || reference?.source === 'invoice') references.set(change.current.key, reference);
  });
  const sizes = await loadFileSizes(tx, organizationId, groupReferences([...references.values()]));
  const parts: Array<{ entries: DatevEntry[]; bytes: number }> = [];
  const rows: Array<{ row: InvoiceExportRow; kind: string; status: string; entry?: DatevEntry }> = [];
  const preview: DatevInvoiceHandoverPreview = { pdfCount: 0, newWithoutPdfCount: 0, oversizedPdfCount: 0, parts: [] };
  const baseBytes = datevXml(preparedAt, []).length;
  for (const change of changes) {
    const row = change.current ?? change.previous;
    const kind = change.kind;
    if (kind !== 'Neu') {
      rows.push({ row, kind, status: 'In der Übergabe-CSV prüfen' });
      continue;
    }
    const reference = references.get(row.key);
    if (!reference) {
      preview.newWithoutPdfCount++;
      rows.push({ row, kind, status: 'Kein exportierbares PDF' });
      continue;
    }
    const bytes = storedSize(sizes, reference);
    if (bytes > datevFileByteLimit) {
      preview.oversizedPdfCount++;
      rows.push({ row, kind, status: 'PDF größer als 20 MB' });
      continue;
    }
    const entry: DatevEntry = {
      reference, type: row.kind === 'INCOMING' ? 1 : 2, guid: documentGuid(organizationId, reference),
      filename: `Beleg${String(preview.pdfCount + 1).padStart(4, '0')}.pdf`,
      part: parts.length,
    };
    const entryBytes = bytes + Buffer.byteLength(datevXmlLine(entry)) + 1;
    let part = parts.at(-1);
    if (!part || part.entries.length === fileLimit || part.bytes + entryBytes > byteLimit) {
      part = { entries: [], bytes: baseBytes };
      parts.push(part);
      entry.part = parts.length;
    }
    part.entries.push(entry);
    part.bytes += entryBytes;
    preview.pdfCount++;
    rows.push({ row, kind, status: 'Im ZIP-Paket', entry });
  }
  preview.parts = parts.map(part => ({ pdfCount: part.entries.length }));
  return { preview, parts, rows, sizes, preparedAt };
}

export type DatevInvoiceHandoverPlan = Awaited<ReturnType<typeof planDatevInvoiceHandover>>;

export function renderDatevInvoiceHandoverManifest(plan: DatevInvoiceHandoverPlan, filename: (part: number) => string) {
  return csvDocument(DATEV_HANDOVER_MANIFEST_COLUMNS, plan.rows.map(({ row, kind, status, entry }) =>
    [kind, row.key, row.number, status, row.accounting?.filename ?? '', entry ? filename(entry.part) : '',
      entry?.filename ?? '', entry?.guid ?? '', row.accounting?.sha256 ?? ''].map(csvText).join(';')));
}

export async function buildDatevInvoiceHandover(tx: Prisma.TransactionClient, organizationId: string,
  plan: DatevInvoiceHandoverPlan, part: number | null) {
  if (!plan.parts.length) throw new HandoverError('invoice_datev_no_pdfs', 409);
  if (part === null && plan.parts.length > 1) throw new HandoverError('invoice_datev_part_required', 409);
  const selected = plan.parts[(part ?? 1) - 1];
  if (!selected) throw new HandoverError('invoice_datev_part_not_found', 404);
  const { entries } = selected;
  const xml = datevXml(plan.preparedAt, entries);
  const references = entries.map(entry => entry.reference);
  const files = await loadVerifiedFiles(tx, organizationId, references, groupReferences(references), plan.sizes);
  const archive: Zippable = { 'document.xml': xml };
  for (const { reference, filename } of entries) {
    const content = files.get(reference);
    if (!content || Buffer.from(content.subarray(0, 5)).toString('ascii') !== '%PDF-') throw invalid();
    archive[filename] = content;
  }
  return zipSync(archive, { level: 0, mtime: zipDate });
}
