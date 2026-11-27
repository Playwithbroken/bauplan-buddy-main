import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { INVOICE_HANDOVER_COLUMNS } from '@bauplan/common';
import type { Prisma } from '@bauplan/database';
import { unzipSync } from 'fflate';
import { handoverSnapshot } from '../src/domain/accountingHandover';
import { readInvoiceSnapshot, renderInvoiceHandover, reviewInvoiceHandover, type InvoiceExportRow } from '../src/domain/invoiceHandover';
import { buildDatevInvoiceHandover, buildInvoiceHandoverBundle, planDatevInvoiceHandover, readInvoiceHandoverEvidence,
  renderDatevInvoiceHandoverManifest } from '../src/domain/invoiceHandoverBundle';

const row = (key: string, patch: Partial<InvoiceExportRow> = {}): InvoiceExportRow => ({
  key: 'OUTGOING:' + key, kind: 'OUTGOING', documentDate: '2026-10-12', number: 'RE-' + key, reference: '',
  partner: 'Metallbau Müller', projects: 'BV-1 · Werkhalle', netAmount: '100.21', status: 'SENT', ...patch,
});

test('exports a complete base the first time and omits unchanged rows afterwards', () => {
  const source = [row('1'), row('2')];
  const base = renderInvoiceHandover([], source);
  assert.equal(base.addedCount, 2);
  assert.equal(base.changedCount, 0);
  assert.equal(base.removedCount, 0);
  assert.match(base.csv, /"Neu";"OUTGOING:1"/);
  const current = renderInvoiceHandover(readInvoiceSnapshot(handoverSnapshot(source)), [...source].reverse());
  assert.deepEqual([current.addedCount, current.changedCount, current.removedCount], [0, 0, 0]);
  assert.equal(current.csv.split('\r\n').length, 2);
});

test('catches status, partner, project and amount changes and preserves the previous values and scope-specific identity', () => {
  const previous = [row('1'), row('2')];
  const current = [
    row('1', { status: 'PAID', projects: 'BV-2 · Beschichtung', partner: '=Müller; "Metall"', netAmount: '100.22' }),
    row('2', { key: 'INCOMING:2', kind: 'INCOMING', number: 'ER-2', netAmount: '45.00' }),
  ];
  const result = renderInvoiceHandover(previous, current);
  assert.deepEqual([result.addedCount, result.changedCount, result.removedCount], [1, 1, 1]);
  assert.match(result.csv, /"Geändert";"OUTGOING:1";.*"'=Müller; ""Metall""";"BV-2 · Beschichtung";100,22;"PAID";.*100,21;"SENT"/);
  assert.match(result.csv, /"Neu";"INCOMING:2";"Eingangsrechnung";.*45,00/);
  assert.match(result.csv, /"Entfallen";"OUTGOING:2";"Ausgangsrechnung";+"2026-10-12";"RE-2"/);
});

test('rejects invalid snapshots and duplicate identities rather than dropping a row', () => {
  assert.throws(() => readInvoiceSnapshot({ schemaVersion: 2, rows: [] }), /snapshot_invalid/);
  assert.throws(() => readInvoiceSnapshot({ schemaVersion: 1, rows: [row('1', { netAmount: '1.001' })] }), /snapshot_invalid/);
  assert.throws(() => renderInvoiceHandover([], [row('1'), row('1')]), /snapshot_invalid/);
});

test('reviews an archived version page by page and finds both prior and current invoice details', () => {
  const previous = [row('1', { projects: 'BV-ALT · Müller', reference: 'BEST-42' }), row('removed')];
  const current = [row('1', { projects: 'BV-NEU · Werkhalle', reference: 'BEST-43', netAmount: '100.22' }),
    ...Array.from({ length: 22 }, (_, i) => row(String(i + 2)))];
  const { csv } = renderInvoiceHandover(previous, current);
  for (const search of ['mÜllEr', 'best-42', 'BV-NEU']) {
    const changed = reviewInvoiceHandover(previous, current, csv, { page: 1, filter: 'Geändert', search });
    assert.equal(changed.total, 1);
    assert.deepEqual(changed.entries[0].fields, [
      { field: 'Referenz', previous: 'BEST-42', current: 'BEST-43' },
      { field: 'Bauvorhaben', previous: 'BV-ALT · Müller', current: 'BV-NEU · Werkhalle' },
      { field: 'Nettobetrag EUR', previous: '100.21', current: '100.22' },
    ]);
  }
  const first = reviewInvoiceHandover(previous, current, csv, { page: 1, filter: 'Neu', search: '' });
  const second = reviewInvoiceHandover(previous, current, csv, { page: 2, filter: 'Neu', search: '' });
  assert.equal(first.total, 22);
  assert.equal(first.entries.length, 20);
  assert.deepEqual(second.entries.map(entry => entry.number), ['RE-22', 'RE-23']);
  const removed = reviewInvoiceHandover(previous, current, csv, { page: 1, filter: 'Entfallen', search: '' });
  assert.equal(removed.entries[0].number, 'RE-removed');
  assert(removed.entries[0].fields.every(field => field.previous && !field.current));
  assert.throws(() => reviewInvoiceHandover(previous, current, csv + 'x', { page: 1, filter: 'Alle', search: '' }),
    { code: 'invoice_bundle_snapshot_mismatch' });
});

test('keeps stable identities when extending a previous handover and compares the added accounting fields', () => {
  const legacy = row('1');
  const current = row('1', { accounting: {
    dueDate: '2026-11-05', projectNumbers: 'BV-1', taxTreatment: 'STANDARD',
    taxAmount: '19.04', grossAmount: '119.25', evidence: 'Freigegebenes PDF',
    filename: 'Rechnung-RE-1.pdf', sha256: 'a'.repeat(64),
  } });
  const enriched = renderInvoiceHandover(readInvoiceSnapshot(handoverSnapshot([legacy])), [current]);
  assert.equal(enriched.addedCount, 0);
  assert.equal(enriched.changedCount, 1);
  const [header, line] = enriched.csv.slice(1).split('\r\n');
  assert.equal(header, INVOICE_HANDOVER_COLUMNS.join(';'));
  const values = line.split(';');
  assert.equal(values.length, INVOICE_HANDOVER_COLUMNS.length);
  const value = (column: string) => values[INVOICE_HANDOVER_COLUMNS.indexOf(column)];
  assert.equal(value('Nachweis-ID'), '"OUTGOING:1"');
  assert.equal(value('Umsatzsteuer EUR neu'), '19,04');
  assert.equal(value('Bruttobetrag EUR neu'), '119,25');
  assert.equal(value('Belegdatei neu'), '"Rechnung-RE-1.pdf"');
  assert.equal(value('Belegdatei bisher'), '');
  assert.equal(value('Nettobetrag EUR bisher'), '100,21');
  assert.equal(renderInvoiceHandover([current], [current]).changedCount, 0);
  const next = { ...current, accounting: { ...current.accounting!, sha256: 'b'.repeat(64) } };
  assert.equal(renderInvoiceHandover([current], [next]).changedCount, 1);
  assert.throws(() => renderInvoiceHandover([], [{ ...current, accounting: { ...current.accounting!, grossAmount: '119.26' } }]), /source_invalid/);
});

test('bundles only evidence of new and changed rows and preserves the exact archived CSV and original bytes', async () => {
  const pdf = Buffer.from('%PDF-1.4\nTestbeleg');
  const hash = createHash('sha256').update(pdf).digest('hex');
  const supplier = row('supplier', { key: 'INCOMING:supplier', kind: 'INCOMING', status: 'APPROVED', accounting: {
    dueDate: '2026-11-05', projectNumbers: 'BV-1', taxTreatment: '', taxAmount: '', grossAmount: '',
    evidence: 'Lieferantenoriginal', filename: '../Lieferung.pdf', sha256: hash,
  } });
  const unchanged = row('unchanged');
  const removed = row('removed');
  const before = [unchanged, removed];
  const current = [unchanged, supplier, row('legacy')];
  const csv = renderInvoiceHandover(before, current).csv;
  const tx = { $queryRaw: async (segments: TemplateStringsArray) => segments.join('').includes('octet_length')
    ? [{ id: 'supplier', bytes: pdf.length }] : [{ id: 'supplier', content: pdf }],
  } as unknown as Prisma.TransactionClient;
  const archive = await buildInvoiceHandoverBundle(tx, 'org-a', before, current, csv, 'Rechnungen.csv');
  const files = unzipSync(archive);
  assert.deepEqual(Object.keys(files), ['Rechnungen.csv', 'Belegliste.csv', 'Belege/0001-_Lieferung.pdf']);
  assert.deepEqual(Buffer.from(files['Rechnungen.csv']), Buffer.from(csv));
  assert.deepEqual(Buffer.from(files['Belege/0001-_Lieferung.pdf']), pdf);
  const manifest = Buffer.from(files['Belegliste.csv']).toString();
  assert.match(manifest, /"Neu";"INCOMING:supplier";.*"Im Paket"/);
  assert.match(manifest, /"Entfallen";"OUTGOING:removed"/);
  assert.doesNotMatch(manifest, /OUTGOING:unchanged/);
  assert.deepEqual(await buildInvoiceHandoverBundle(tx, 'org-a', before, current, csv, 'Rechnungen.csv'), archive);
  await assert.rejects(() => buildInvoiceHandoverBundle(tx, 'org-a', before, current, csv + 'x', 'Rechnungen.csv'),
    { code: 'invoice_bundle_snapshot_mismatch' });
});

test('rejects larger archives before fetching file content and rejects inconsistent file hashes', async () => {
  const evidence = row('invoice', { accounting: {
    dueDate: '2026-11-05', projectNumbers: '', taxTreatment: '', taxAmount: '', grossAmount: '',
    evidence: 'Freigegebenes PDF', filename: 'RE.pdf', sha256: 'a'.repeat(64),
  } });
  const csv = renderInvoiceHandover([], [evidence]).csv;
  let queries = 0;
  const large = { $queryRaw: async () => { queries++; return [{ id: 'invoice', bytes: 21 * 1024 * 1024 }]; } } as unknown as Prisma.TransactionClient;
  await assert.rejects(() => buildInvoiceHandoverBundle(large, 'org-a', [], [evidence], csv, 'Rechnungen.csv'),
    { code: 'invoice_bundle_limit' });
  assert.equal(queries, 1);
  const corrupt = { $queryRaw: async (segments: TemplateStringsArray) => segments.join('').includes('octet_length')
    ? [{ id: 'invoice', bytes: 1 }] : [{ id: 'invoice', content: Buffer.from('x') }],
  } as unknown as Prisma.TransactionClient;
  await assert.rejects(() => buildInvoiceHandoverBundle(corrupt, 'org-a', [], [evidence], csv, 'Rechnungen.csv'),
    { code: 'invoice_bundle_file_invalid' });
});

test('downloads only an archived side of a changed record and checks the stored bytes against that version', async () => {
  const pdf = Buffer.from('%PDF-1.4\nLieferantenbeleg');
  const hash = createHash('sha256').update(pdf).digest('hex');
  const supplier = row('supplier', { key: 'INCOMING:supplier', kind: 'INCOMING', status: 'APPROVED', accounting: {
    dueDate: '', projectNumbers: '', taxTreatment: '', taxAmount: '', grossAmount: '',
    evidence: 'Lieferantenoriginal', filename: 'Lieferantenbeleg.pdf', sha256: hash,
  } });
  const next = { ...supplier, status: 'PAID', accounting: { ...supplier.accounting!, sha256: 'b'.repeat(64) } };
  const unchanged = row('same', { accounting: { ...supplier.accounting!, evidence: 'Freigegebenes PDF' } });
  const before = [supplier, unchanged];
  const current = [next, unchanged];
  const csv = renderInvoiceHandover(before, current).csv;
  const evidence = reviewInvoiceHandover(before, current, csv, { page: 1, filter: 'Alle', search: '' }).entries[0].evidence;
  assert.deepEqual(evidence, { previous: { filename: 'Lieferantenbeleg.pdf', sha256: hash },
    current: { filename: 'Lieferantenbeleg.pdf', sha256: 'b'.repeat(64) } });
  let queries = 0;
  const tx = { $queryRaw: async (segments: TemplateStringsArray, ...values: Prisma.Sql[]) => {
    queries++;
    assert.deepEqual(values.at(-1)?.values, ['org-a', 'supplier']);
    return segments.join('').includes('octet_length') ? [{ id: 'supplier', bytes: pdf.length }] : [{ id: 'supplier', content: pdf }];
  } } as unknown as Prisma.TransactionClient;
  assert.deepEqual(await readInvoiceHandoverEvidence(tx, 'org-a', before, current, csv, supplier.key, 'previous'),
    { filename: 'Lieferantenbeleg.pdf', data: pdf });
  await assert.rejects(() => readInvoiceHandoverEvidence(tx, 'org-a', before, current, csv, supplier.key, 'current'),
    { code: 'invoice_bundle_file_invalid' });
  await assert.rejects(() => readInvoiceHandoverEvidence(tx, 'org-a', before, current, csv, unchanged.key, 'current'),
    { code: 'invoice_handover_evidence_not_found' });
  await assert.rejects(() => readInvoiceHandoverEvidence(tx, 'org-a', before, [], renderInvoiceHandover(before, []).csv, supplier.key, 'current'),
    { code: 'invoice_handover_evidence_not_found' });
  assert.equal(queries, 4);
});

test('exports new DATEV PDFs with stable document identities, skipping changes and missing or other files', async () => {
  const pdf = Buffer.from('%PDF-1.4\nTestbeleg');
  const sha256 = createHash('sha256').update(pdf).digest('hex');
  const detail = { dueDate: '', projectNumbers: '', taxTreatment: '', taxAmount: '', grossAmount: '', filename: 'RE.pdf', sha256 };
  const outgoing = row('released', { accounting: { ...detail, evidence: 'Freigegebenes PDF' } });
  const supplier = row('supplier', { key: 'INCOMING:supplier', kind: 'INCOMING', status: 'APPROVED',
    accounting: { ...detail, evidence: 'Lieferantenoriginal', filename: 'ER.PDF' } });
  const xmlOnly = { ...supplier, key: 'INCOMING:xml', accounting: { ...supplier.accounting!, filename: 'ER.xml' } };
  const changed = { ...outgoing, key: 'OUTGOING:changed' };
  const before = [changed, row('removed')];
  const current = [supplier, outgoing, xmlOnly, row('missing'), { ...changed, status: 'PAID' }];
  const csv = renderInvoiceHandover(before, current).csv;
  const tx = { $queryRaw: async (segments: TemplateStringsArray, ...values: Prisma.Sql[]) => {
    const id = values.at(-1)?.values.at(-1);
    assert.ok(id === 'supplier' || id === 'released');
    return segments.join('').includes('octet_length') ? [{ id, bytes: pdf.length }] : [{ id, content: pdf }];
  } } as unknown as Prisma.TransactionClient;
  const preparedAt = new Date('2026-11-01T10:11:12Z');
  const plan = await planDatevInvoiceHandover(tx, 'org-a', before, current, csv, preparedAt);
  assert.deepEqual(plan.preview, { pdfCount: 2, newWithoutPdfCount: 2, oversizedPdfCount: 0, parts: [{ pdfCount: 2 }] });
  const zip = await buildDatevInvoiceHandover(tx, 'org-a', plan, null);
  const files = unzipSync(zip);
  assert.deepEqual(Object.keys(files), ['document.xml', 'Beleg0001.pdf', 'Beleg0002.pdf']);
  assert.deepEqual(Buffer.from(files['Beleg0001.pdf']), pdf);
  assert.deepEqual(Buffer.from(files['Beleg0002.pdf']), pdf);
  const xml = Buffer.from(files['document.xml']).toString();
  assert.match(xml, /<date>2026-11-01T11:11:12<\/date>/);
  const docs = [...xml.matchAll(/<document guid="([^"]+)" type="([12])" processID="1"><extension xsi:type="File" name="([^"]+)"\/>/g)];
  assert.deepEqual(docs.map(([, , type, name]) => [type, name]), [['1', 'Beleg0001.pdf'], ['2', 'Beleg0002.pdf']]);
  assert.notEqual(docs[0][1], docs[1][1]);
  assert.deepEqual(await buildDatevInvoiceHandover(tx, 'org-a', plan, 1), zip);
  const manifest = renderDatevInvoiceHandoverManifest(plan, part => `part-${part}.zip`);
  assert.ok(manifest.includes(`"part-1.zip";"Beleg0002.pdf";"${docs[1][1]}"`));
  assert.match(manifest, /"Geändert";"OUTGOING:changed";.*"In der Übergabe-CSV prüfen"/);
  assert.match(manifest, /"Neu";"INCOMING:xml";.*"Kein exportierbares PDF"/);
  const otherPlan = await planDatevInvoiceHandover(tx, 'org-a', [], [outgoing], renderInvoiceHandover([], [outgoing]).csv, preparedAt);
  const otherVersion = await buildDatevInvoiceHandover(tx, 'org-a', otherPlan, 1);
  assert.ok(Buffer.from(unzipSync(otherVersion)['document.xml']).toString().includes(docs[1][1]));
  const empty = await planDatevInvoiceHandover(tx, 'org-a', current, current, renderInvoiceHandover(current, current).csv, preparedAt);
  await assert.rejects(() => buildDatevInvoiceHandover(tx, 'org-a', empty, 1), { code: 'invoice_datev_no_pdfs' });
});

test('splits DATEV packages by bytes and file count without reading excluded PDFs or other parts', async () => {
  const pdf = Buffer.from('%PDF-1.4\nTestbeleg');
  const sha256 = createHash('sha256').update(pdf).digest('hex');
  const evidence = (key: string) => row(key, { accounting: {
    dueDate: '', projectNumbers: '', taxTreatment: '', taxAmount: '', grossAmount: '',
    evidence: 'Freigegebenes PDF', filename: 'RE.pdf', sha256,
  } });
  const preparedAt = new Date('2026-11-01T10:11:12Z');
  const fakeTx = (fileSize: (id: string) => number) => ({
    $queryRaw: async (segments: TemplateStringsArray, ...values: Prisma.Sql[]) => {
      const ids = values.at(-1)?.values.slice(1) as string[];
      if (segments.join('').includes('octet_length')) return ids.map(id => ({ id, bytes: fileSize(id) }));
      assert.deepEqual(ids, ['0500']);
      return ids.map(id => ({ id, content: pdf }));
    },
  }) as unknown as Prisma.TransactionClient;

  const bulk = Array.from({ length: 501 }, (_, i) => evidence(String(i).padStart(4, '0')));
  const bulkTx = fakeTx(() => pdf.length);
  const bulkPlan = await planDatevInvoiceHandover(bulkTx, 'org-a', [], bulk, renderInvoiceHandover([], bulk).csv, preparedAt);
  assert.deepEqual(bulkPlan.preview.parts, [{ pdfCount: 500 }, { pdfCount: 1 }]);
  await assert.rejects(() => buildDatevInvoiceHandover(bulkTx, 'org-a', bulkPlan, null), { code: 'invoice_datev_part_required' });
  await assert.rejects(() => buildDatevInvoiceHandover(bulkTx, 'org-a', bulkPlan, 3), { code: 'invoice_datev_part_not_found' });
  assert.deepEqual(Object.keys(unzipSync(await buildDatevInvoiceHandover(bulkTx, 'org-a', bulkPlan, 2))), ['document.xml', 'Beleg0501.pdf']);

  const large = ['a', 'b', 'c', 'd', 'oversized'].map(evidence);
  const largeTx = fakeTx(id => id === 'oversized' ? 20_000_001 : 20_000_000);
  const largePlan = await planDatevInvoiceHandover(largeTx, 'org-a', [], large, renderInvoiceHandover([], large).csv, preparedAt);
  assert.deepEqual(largePlan.preview, { pdfCount: 4, newWithoutPdfCount: 0, oversizedPdfCount: 1,
    parts: [{ pdfCount: 3 }, { pdfCount: 1 }] });
  const manifest = renderDatevInvoiceHandoverManifest(largePlan, part => `part-${part}.zip`);
  assert.match(manifest, /"OUTGOING:d";.*"part-2.zip";"Beleg0004.pdf"/);
  assert.match(manifest, /"OUTGOING:oversized";.*"PDF größer als 20 MB";"RE.pdf";"";"";""/);
});
