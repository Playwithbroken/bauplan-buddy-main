import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';

export async function rehearseBankStatementCamt({ db, request, today, user, other }: {
  db: any; request: (path: string, method?: string, body?: unknown, token?: string) => Promise<any>; today: string; user: string; other: string;
}) {
  const accountIban = 'DE89370400440532013000';
  const prefix = '/invoices/bank-statement-imports';
  const sourceXml = `\uFEFF<?xml version="1.0" encoding="UTF-8"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08">
    <BkToCstmrStmt><GrpHdr><MsgId>LAB-CAMT</MsgId></GrpHdr><Stmt><Id>LAB-053</Id><Acct><Id><IBAN>${accountIban}</IBAN></Id><Ccy>EUR</Ccy></Acct>
    <Ntry><Amt Ccy="EUR">321.58</Amt><CdtDbtInd>CRDT</CdtDbtInd><Sts><Cd>BOOK</Cd></Sts><BookgDt><Dt>${today}</Dt></BookgDt><AcctSvcrRef>LAB-CAMT-A</AcctSvcrRef>
    <NtryDtls><TxDtls><RltdPties><Dbtr><Pty><Nm>Kunde &amp; Partner</Nm></Pty></Dbtr></RltdPties><RmtInf><Ustrd>RE-42</Ustrd></RmtInf></TxDtls></NtryDtls></Ntry>
    <Ntry><Amt Ccy="EUR">451.72</Amt><CdtDbtInd>DBIT</CdtDbtInd><Sts><Cd>BOOK</Cd></Sts><BookgDt><Dt>${today}</Dt></BookgDt><AcctSvcrRef>LAB-CAMT-B</AcctSvcrRef>
    <NtryDtls><TxDtls><RltdPties><Cdtr><Pty><Nm>Werkstoff GmbH</Nm></Pty></Cdtr></RltdPties><RmtInf><Ustrd>RE-43</Ustrd></RmtInf></TxDtls></NtryDtls></Ntry>
    </Stmt></BkToCstmrStmt></Document>`;
  const input = { accountIban, sourceXml, fileName: 'bank-labor.xml' };
  const hash = (value: string) => createHash('sha256').update(value).digest('hex');
  const write = { ...input, expectedSourceSha256: hash(sourceXml), confirmation: 'IMPORT_BANK_STATEMENT_FOR_REVIEW', idempotencyKey: randomUUID() };
  const counts = () => Promise.all([db.bankStatementImport.count({ where: { organizationId: 'company-a' } }), db.bankStatementEntry.count({ where: { organizationId: 'company-a' } })]);
  const before = await counts();
  const preview = await request(prefix + '/preview', 'POST', input);
  assert.equal(preview.status, 200); assert.equal(preview.cacheControl, 'private, no-store'); assert.equal(preview.body.data.sourceFormat, 'CAMT_053');
  assert.equal(preview.body.data.profile, null); assert.equal(preview.body.data.sourceSha256, write.expectedSourceSha256);
  assert.deepEqual(preview.body.data.entries.map((row: any) => [row.bookingId, row.name, row.purpose, row.amount]),
    [['LAB-CAMT-A', 'Kunde & Partner', 'RE-42', '321.58'], ['LAB-CAMT-B', 'Werkstoff GmbH', 'RE-43', '-451.72']]);
  assert.deepEqual(await counts(), before);
  assert.equal((await request(prefix + '/preview', 'POST', input, user)).status, 403);
  assert.equal((await request(prefix + '/preview', 'POST', { ...input, accountIban: 'DE12500105170648489890' })).body.error, 'bank_camt_account_mismatch');
  assert.equal((await request(prefix, 'POST', { ...write, sourceXml: sourceXml.replace('321.58', '321.59') })).body.error, 'bank_confirmation_invalid');

  const savedTogether = await Promise.all([request(prefix, 'POST', write), request(prefix, 'POST', write)]);
  assert.deepEqual(savedTogether.map(row => row.status).sort(), [200, 201]);
  const saved = savedTogether.find(row => row.status === 201).body.data;
  assert.equal(saved.newCount, 2);
  const stored = await db.bankStatementImport.findUniqueOrThrow({ where: { id: saved.id } });
  assert.equal(stored.sourceCsv, sourceXml); assert.equal(stored.sourceFormat, 'CAMT_053');
  assert.equal((await request(`${prefix}/${saved.id}`, 'GET', undefined, other)).status, 404);
  assert.deepEqual((await request(`${prefix}/${saved.id}`)).body.data, saved);
  const found = (await request(prefix)).body.data.imports.find((row: any) => row.id === saved.id);
  assert.equal(found.sourceFormat, 'CAMT_053'); assert(!('sourceXml' in found) && !('sourceCsv' in found));
  const supplier = await request(`/invoices/bank-statement-entries/${saved.entries[1].entryId}/supplier-invoice-review`);
  assert.equal(supplier.status, 200); assert.equal(supplier.body.data.entry.sourceSha256, write.expectedSourceSha256);

  const csv = `Buchungs-ID;Datum;Name;Verwendungszweck;Betrag;Währung\nLAB-CAMT-A;${today};Kunde & Partner;RE-42;321,58;EUR`;
  const csvInput = { accountIban, sourceCsv: csv, fileName: 'bank-format-wechsel.csv' };
  const exact = (await request(prefix + '/preview', 'POST', csvInput)).body.data;
  assert.equal(exact.duplicateCount, 1); assert.equal(exact.entries[0].entryId, saved.entries[0].entryId);
  const uncertain = await request(prefix + '/preview', 'POST', { ...csvInput, sourceCsv: csv.replace('LAB-CAMT-A', 'CSV-OTHER-ID') });
  assert.equal(uncertain.status, 409); assert.equal(uncertain.body.error, 'bank_cross_format_overlap');
  const changed = await request(prefix + '/preview', 'POST', { ...csvInput, sourceCsv: csv.replace('321,58', '321,59') });
  assert.equal(changed.status, 409); assert.equal(changed.body.error, 'bank_booking_id_conflict');
  assert.deepEqual(await counts(), [before[0] + 1, before[1] + 2]);
  console.log('PASS: CAMT preview, account and source hash, replay, preserved XML, tenant isolation, evidence-backed supplier review and CSV overlap detection.');

  const batchAccount = 'DE12500105170648489890';
  const booking = (amount: string, direction: 'DBIT' | 'CRDT', id: string, detail: string) =>
    `<Ntry><Amt Ccy="EUR">${amount}</Amt><CdtDbtInd>${direction}</CdtDbtInd><Sts><Cd>BOOK</Cd></Sts>
    <BookgDt><Dt>${today}</Dt></BookgDt><AcctSvcrRef>${id}</AcctSvcrRef><NtryDtls>${detail}</NtryDtls></Ntry>`;
  const batchXml = sourceXml.slice(0, sourceXml.indexOf('<Ntry>')).replace(accountIban, batchAccount)
    + booking('1789.44', 'DBIT', 'CAMT-BATCH-DEBIT', '<Btch><NbOfTxs>2</NbOfTxs></Btch><TxDtls><Amt Ccy="EUR">1234.00</Amt><RmtInf><Ustrd>RE-101</Ustrd></RmtInf></TxDtls><TxDtls><Amt Ccy="EUR">555.44</Amt></TxDtls>')
    + booking('4421.88', 'CRDT', 'CAMT-BATCH-CREDIT', '<Btch><NbOfTxs>34</NbOfTxs></Btch><TxDtls><Amt Ccy="EUR">4421.88</Amt></TxDtls>')
    + '</Stmt></BkToCstmrStmt></Document>';
  const batchInput = { accountIban: batchAccount, fileName: 'bank-sammelposten.xml', sourceXml: batchXml };
  const batchPreview = await request(prefix + '/preview', 'POST', batchInput);
  assert.equal(batchPreview.status, 200);
  assert.equal(batchPreview.body.data.rowCount, 2);
  assert.equal(batchPreview.body.data.debitsAmount, '-1789.44');
  assert.equal(batchPreview.body.data.creditsAmount, '4421.88');
  assert.deepEqual(batchPreview.body.data.entries.map((row: any) => row.camtBatch), [
    { detailStatus: 'complete', transactionCount: 2, details: [{ amount: '-1234.00', name: '', purpose: 'RE-101' }, { amount: '-555.44', name: '', purpose: '' }] },
    { detailStatus: 'aggregate', transactionCount: 34, details: [] },
  ]);
  const batchWrite = { ...batchInput, expectedSourceSha256: hash(batchXml), confirmation: write.confirmation, idempotencyKey: randomUUID() };
  const batchSaved = await request(prefix, 'POST', batchWrite);
  assert.equal(batchSaved.status, 201, JSON.stringify(batchSaved.body));
  const batchData = batchSaved.body.data;
  const sourcePath = `/invoices/bank-statement-entries/${batchData.entries[0].entryId}/source`;
  const detailSource = await request(sourcePath + '?detailNumber=1');
  assert.equal(detailSource.status, 200);
  assert.equal(detailSource.body.data.amount, '-1789.44');
  assert.deepEqual(detailSource.body.data.detail, { number: 1, amount: '-1234.00', name: '', purpose: 'RE-101' });
  assert.equal((await request(sourcePath + '?detailNumber=3')).status, 404);
  assert.equal((await request(sourcePath + '?detailNumber=1&detailNumber=2')).status, 400);
  assert.deepEqual((await request(`${prefix}/${batchData.id}`)).body.data, batchData);
  assert.equal((await request(prefix, 'POST', batchWrite)).body.replayed, true);
  const fresh = await request(prefix + '/preview', 'POST', batchInput);
  assert.equal(fresh.body.data.duplicateCount, 2);
  for (const [index, path] of [[0, 'supplier-invoice-review'], [0, 'refund-matches'], [1, 'payment-matches']] as const) {
    const result = await request(`/invoices/bank-statement-entries/${batchData.entries[index].entryId}/${path}`);
    assert.equal(result.status, 409);
    assert.equal(result.body.error, 'bank_camt_batch_review_only');
  }
  await assert.rejects(db.bankRefundAllocation.create({ data: {
    organizationId: 'company-a', entryId: batchData.entries[0].entryId, kind: 'BOOK', recordedBy: batchData.importedBy,
    sourceSha256: hash(batchXml), reviewFingerprint: hash('test'), reason: 'DB guard', idempotencyKey: randomUUID(), requestHash: hash('test request'),
  } }), /bank_camt_batch_review_only/);
  for (const amount of ['-1234,00', '777,77', '4421,88']) {
    const overlap = await request(prefix + '/preview', 'POST', { ...csvInput, accountIban: batchAccount, sourceCsv: `${csv.split('\n')[0]}\nLAB-CSV-BATCH;${today};Labor;Test;${amount};EUR` });
    assert.equal(overlap.status, 409);
    assert.equal(overlap.body.error, 'bank_camt_batch_overlap');
  }
  assert.deepEqual(await counts(), [before[0] + 2, before[1] + 4]);
  console.log('PASS: CAMT batch evidence, signed bank totals, replay, direct database and HTTP assignment guards, and CSV component overlap.');
}
