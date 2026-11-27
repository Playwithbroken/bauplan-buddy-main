import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BankStatementError, parseBankSourceInput, parseBankStatementCsv, sha256 } from '../src/domain/bankStatement';
import { parseBankStatementCamt } from '../src/domain/bankStatementCamt';

const account = 'DE89370400440532013000';
const now = new Date('2026-11-11T12:00:00Z');
const credit = `<Ntry><Amt Ccy="EUR">12.5000</Amt><CdtDbtInd>CRDT</CdtDbtInd><Sts><Cd>BOOK</Cd></Sts><BookgDt><Dt>2026-11-10</Dt></BookgDt>
  <AcctSvcrRef>BANK-A</AcctSvcrRef><NtryDtls><TxDtls><RltdPties><Dbtr><Pty><Nm>Kunde &amp; Partner</Nm></Pty></Dbtr></RltdPties>
  <RmtInf><Ustrd>RE-42</Ustrd></RmtInf></TxDtls></NtryDtls></Ntry>`;
const debit = `<Ntry><Amt Ccy="EUR">3.50</Amt><CdtDbtInd>DBIT</CdtDbtInd><Sts><Cd>BOOK</Cd></Sts><BookgDt><DtTm>2026-11-11T00:15:00+01:00</DtTm></BookgDt>
  <NtryDtls><TxDtls><Refs><AcctSvcrRef>BANK-B</AcctSvcrRef><EndToEndId>NOTPROVIDED</EndToEndId></Refs><RltdPties><Cdtr><Pty><Nm>Werkstoff GmbH</Nm></Pty></Cdtr></RltdPties>
  <RmtInf><Strd><CdtrRefInf><Ref>RE-43</Ref></CdtrRefInf></Strd></RmtInf></TxDtls></NtryDtls></Ntry>`;
const xml = (entries = credit + debit, iban = account) => `\uFEFF<?xml version="1.0" encoding="UTF-8"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08">
  <BkToCstmrStmt><GrpHdr><MsgId>LAB</MsgId></GrpHdr><Stmt><Id>LAB-1</Id><Acct><Id><IBAN>${iban}</IBAN></Id><Ccy>EUR</Ccy></Acct>${entries}</Stmt></BkToCstmrStmt></Document>`;
function hasCode(code: string) { return (error: unknown) => error instanceof BankStatementError && error.code === code; }
const tx = (amount: string, name: string) => `<TxDtls><Amt Ccy="EUR">${amount}</Amt><CdtDbtInd>DBIT</CdtDbtInd>
  <RltdPties><Cdtr><Pty><Nm>${name}</Nm></Pty></Cdtr></RltdPties><RmtInf><Ustrd>RE-${name}</Ustrd></RmtInf></TxDtls>`;
const batch = (count: number, details: string) => `<Ntry><Amt Ccy="EUR">30.00</Amt><CdtDbtInd>DBIT</CdtDbtInd><Sts><Cd>BOOK</Cd></Sts>
  <BookgDt><Dt>2026-11-10</Dt></BookgDt><AcctSvcrRef>BATCH-1</AcctSvcrRef>
  <NtryDtls><Btch><NbOfTxs>${count}</NbOfTxs><TtlAmt Ccy="EUR">30.00</TtlAmt></Btch>${details}</NtryDtls></Ntry>`;

test('reads booked CAMT V08 entries with exact signs, bank dates and stable bank references', () => {
  const parsed = parseBankStatementCamt(xml(), account, now);
  const csv = 'Buchungs-ID;Datum;Name;Verwendungszweck;Betrag;Währung\nBANK-A;2026-11-10;Kunde & Partner;RE-42;12,50;EUR\nBANK-B;2026-11-11;Werkstoff GmbH;RE-43;-3,50;EUR';
  assert.deepEqual(parsed, parseBankStatementCsv(csv, now));
  const original = xml();
  const input = parseBankSourceInput({ fileName: 'bank.xml', accountIban: account, sourceXml: original });
  assert.equal(input.sourceFormat, 'CAMT_053');
  assert.equal(input.sourceText, original);
  assert.equal(input.sourceSha256, sha256(original));
});

test('keeps prior single-entry purpose deduplication and booking fingerprints', () => {
  const source = credit.replace('<TxDtls>', '<TxDtls><Refs><EndToEndId>X</EndToEndId></Refs>')
    .replace('</Ntry>', '<AddtlNtryInf>RE-42</AddtlNtryInf></Ntry>');
  const csv = 'Buchungs-ID;Datum;Name;Verwendungszweck;Betrag;Währung\nBANK-A;2026-11-10;Kunde & Partner;RE-42 | X;12,50;EUR';
  assert.deepEqual(parseBankStatementCamt(xml(source), account, now), parseBankStatementCsv(csv, now));
});

test('counts batches once and distinguishes complete, partial and aggregate bank evidence', () => {
  const complete = batch(2, tx('10.00', 'Stahl') + tx('20.00', 'Lack'));
  const rows = parseBankStatementCamt(xml(credit + complete), account, now);
  assert.equal(rows.length, 2);
  assert.equal(rows[1].amount, '-30.00');
  assert.deepEqual(rows[1].camtBatch, {
    detailStatus: 'complete', transactionCount: 2,
    details: [{ amount: '-10.00', name: 'Stahl', purpose: 'RE-Stahl' }, { amount: '-20.00', name: 'Lack', purpose: 'RE-Lack' }],
  });
  const collapsed = parseBankStatementCamt(xml(batch(34, tx('30.00', 'Sammler'))), account, now)[0];
  assert.equal(collapsed.purpose, 'RE-Sammler');
  assert.deepEqual(collapsed.camtBatch, { detailStatus: 'aggregate', transactionCount: 34, details: [] });
  const partial = parseBankStatementCamt(xml(batch(3, tx('10.00', 'Stahl'))), account, now)[0];
  assert.deepEqual(partial.camtBatch, { detailStatus: 'partial', transactionCount: 3, details: [{ amount: '-10.00', name: 'Stahl', purpose: 'RE-Stahl' }] });
  const missingAmount = parseBankStatementCamt(xml(batch(2, tx('10.00', 'Stahl').replace('<Amt Ccy="EUR">10.00</Amt>', ''))), account, now)[0];
  assert.equal(missingAmount.camtBatch?.details[0].amount, null);
  const changed = parseBankStatementCamt(xml(complete.replaceAll('Lack', 'Beschichtung')), account, now)[0];
  assert.notEqual(changed.contentSha256, rows[1].contentSha256);
  assert.equal(parseBankStatementCamt(xml(complete), account, now)[0].contentSha256, rows[1].contentSha256);
});

test('rejects ambiguous or incomplete CAMT content as a whole', () => {
  const scenarios: [string, string][] = [
    [xml(credit, 'DE12500105170648489890'), 'bank_camt_account_mismatch'],
    [xml().replace('camt.053.001.08', 'camt.054.001.08'), 'bank_camt_version_unsupported'],
    [xml().replace('<Amt Ccy="EUR">', '<Amt Ccy="USD">'), 'bank_currency_unsupported'],
    [xml(credit + credit), 'bank_booking_id_duplicate'],
    [xml(credit.replace('<AcctSvcrRef>BANK-A</AcctSvcrRef>', '<NtryRef>BANK-A</NtryRef>')), 'bank_booking_id_invalid'],
    [xml(credit.replace('12.5000', '12.501')), 'bank_row_invalid'],
    [xml(credit.replace('<Cd>BOOK</Cd>', '<Cd>PDNG</Cd>')), 'bank_camt_entry_unsupported'],
    [xml(credit.replace('<CdtDbtInd>CRDT</CdtDbtInd>', '<CdtDbtInd>CRDT</CdtDbtInd><RvslInd>true</RvslInd>')), 'bank_camt_entry_unsupported'],
    [xml(batch(2, tx('10.00', 'Stahl') + tx('21.00', 'Lack'))), 'bank_camt_batch_conflict'],
    [xml(batch(1, tx('10.00', 'Stahl') + tx('20.00', 'Lack'))), 'bank_camt_batch_conflict'],
    [xml(batch(2, tx('10.00', 'Stahl').replace('<CdtDbtInd>DBIT', '<CdtDbtInd>CRDT'))), 'bank_camt_batch_conflict'],
    [xml(batch(2, tx('10.00', 'Stahl')).replace('<AcctSvcrRef>BATCH-1</AcctSvcrRef>', '')), 'bank_booking_id_invalid'],
    [xml().replace('<Stmt>', '<Stmt><StmtPgntn><PgNb>1</PgNb><LastPgInd>false</LastPgInd></StmtPgntn>'), 'bank_camt_partial_statement'],
    [xml(debit.replace('2026-11-11', '2026-11-12')), 'bank_date_invalid'],
    [xml(credit.replace('<Ntry>', '<Ntry xmlns="urn:foreign">')), 'bank_camt_structure_invalid'],
    [xml().replace('<Document', '<!DOCTYPE Document [<!ENTITY evil SYSTEM "file:///secret">]><Document'), 'bank_camt_xml_invalid'],
    [xml().replace('encoding="UTF-8"', 'encoding="ISO-8859-1"'), 'bank_camt_xml_invalid'],
  ];
  for (const [source, code] of scenarios) assert.throws(() => parseBankStatementCamt(source, account, now), hasCode(code));
  assert.throws(() => parseBankSourceInput({ fileName: 'bank.xml', accountIban: account, sourceXml: xml(), profileId: 'csv' }), hasCode('bank_camt_profile_invalid'));
  assert.throws(() => parseBankSourceInput({ fileName: 'bank.csv', accountIban: account, sourceXml: xml() }), hasCode('bank_input_invalid'));
});
