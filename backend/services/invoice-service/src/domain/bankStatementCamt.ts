import { SaxesParser } from 'saxes';
import { BankStatementError, bankRowLimit, bankSourceByteLimit, normalizeBankIban, normalizeBankText, parseBankEntryFields, type CamtBatch, type ParsedBankRow } from './bankStatement';
import { berlinToday } from './invoicePayments';

const namespace = 'urn:iso:std:iso:20022:tech:xsd:camt.053.001.08';
type Element = { name: string; namespace: string; currency?: string; children: Element[]; text: string };
const fail = (code: string, row?: number): never => { throw new BankStatementError(code, 400, row === undefined ? undefined : row + 1); };

function parseDocument(source: string): Element {
  if (Buffer.byteLength(source, 'utf8') > bankSourceByteLimit) throw new BankStatementError('bank_file_limit', 413);
  const parser = new SaxesParser({ xmlns: true });
  const stack: Element[] = [];
  const roots: Element[] = [];
  let nodes = 0;
  parser.on('error', () => fail('bank_camt_xml_invalid'));
  parser.on('doctype', () => fail('bank_camt_xml_invalid'));
  parser.on('xmldecl', declaration => {
    if (declaration.encoding && declaration.encoding.toUpperCase() !== 'UTF-8') fail('bank_camt_xml_invalid');
  });
  parser.on('opentag', tag => {
    if (stack.length >= 48 || ++nodes > 20000) fail('bank_camt_xml_invalid');
    const currency = tag.attributes.Ccy;
    const node: Element = { name: tag.local, namespace: tag.uri, currency: currency?.uri === '' ? currency.value : undefined, children: [], text: '' };
    (stack.at(-1)?.children ?? roots).push(node);
    stack.push(node);
  });
  const append = (value: string) => { const node = stack.at(-1); if (node) node.text += value; };
  parser.on('text', append);
  parser.on('cdata', append);
  parser.on('closetag', () => { stack.pop(); });
  parser.write(source).close();
  if (roots.length !== 1 || roots[0].name !== 'Document' || roots[0].namespace !== namespace) return fail('bank_camt_version_unsupported');
  return roots[0];
}

function children(node: Element | undefined, name: string): Element[] {
  const matches = node?.children.filter(child => child.name === name) ?? [];
  if (matches.some(child => child.namespace !== namespace)) fail('bank_camt_structure_invalid');
  return matches;
}
function child(node: Element | undefined, name: string) {
  const matches = children(node, name);
  if (matches.length > 1) fail('bank_camt_structure_invalid');
  return matches[0];
}
function leaf(node: Element | undefined) {
  if (node?.children.length) fail('bank_camt_structure_invalid');
  return node?.text.trim() ?? '';
}
function read(node: Element | undefined, ...path: string[]) {
  return leaf(path.reduce<Element | undefined>((parent, name) => child(parent, name), node));
}
function checkPagination(page: Element | undefined) {
  if (page && (read(page, 'PgNb') !== '1' || !['true', '1'].includes(read(page, 'LastPgInd')))) fail('bank_camt_partial_statement');
}

function decimal(node: Element | undefined, row: number) {
  if (!node) return fail('bank_camt_structure_invalid', row);
  if (node.currency !== 'EUR') return fail('bank_currency_unsupported', row);
  const parts = /^(\d{1,16})(?:\.(\d+))?$/.exec(leaf(node));
  if (!parts || /[1-9]/.test((parts[2] ?? '').slice(2))) return fail('bank_row_invalid', row);
  return `${BigInt(parts[1])}.${(parts[2] ?? '').slice(0, 2).padEnd(2, '0')}`;
}

function bookingDate(entry: Element, row: number) {
  const date = read(entry, 'BookgDt', 'Dt');
  const dateTime = read(entry, 'BookgDt', 'DtTm');
  if (Boolean(date) === Boolean(dateTime)) return fail('bank_date_invalid', row);
  if (date) return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : fail('bank_date_invalid', row);
  if (!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,9})?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)?$/.test(dateTime)
    || !Number.isFinite(Date.parse(dateTime))) return fail('bank_date_invalid', row);
  return dateTime.slice(0, 10);
}

const joinPurpose = (parts: string[]) => [...new Set(parts.filter(Boolean))].join(' | ');
const cents = (amount: string) => BigInt(amount.replace('.', ''));
const signedAmount = (amount: string, direction: string) => direction === 'DBIT' ? `-${amount}` : amount;

function transactionText(transaction: Element | undefined, direction: string) {
  const party = child(child(transaction, 'RltdPties'), direction === 'DBIT' ? 'Cdtr' : 'Dbtr');
  const name = read(party, 'Pty', 'Nm') || read(party, 'Nm');
  const remittance = child(transaction, 'RmtInf');
  const endToEnd = read(transaction, 'Refs', 'EndToEndId');
  const purposeParts = [...children(remittance, 'Ustrd').map(leaf), ...children(remittance, 'Strd').flatMap(structured => [read(structured, 'CdtrRefInf', 'Ref'),
    ...children(structured, 'RfrdDocInf').map(document => read(document, 'Nb'))]), endToEnd.toUpperCase() === 'NOTPROVIDED' ? '' : endToEnd,
    read(transaction, 'AddtlTxInf')];
  return { name, purposeParts };
}

function countTransactions(batch: Element | undefined, row: number) {
  const value = read(batch, 'NbOfTxs');
  if (!value) return null;
  if (!/^\d{1,15}$/.test(value) || Number(value) < 1) return fail('bank_camt_structure_invalid', row);
  return Number(value);
}

function readBatch(entry: Element, blocks: Element[], total: string, direction: string, row: number) {
  const details: CamtBatch['details'] = [];
  const summary: string[] = [read(entry, 'AddtlNtryInf')];
  let count = 0;
  let countKnown = blocks.length > 0;
  let knownSum = 0n;
  let groupTotals = 0n;
  let allGroupTotalsKnown = true;
  const totalCents = cents(total);
  for (const block of blocks) {
    const batch = child(block, 'Btch');
    const transactions = children(block, 'TxDtls');
    const declared = countTransactions(batch, row);
    const expected = declared ?? (batch ? null : transactions.length || null);
    if (expected !== null && transactions.length > expected) return fail('bank_camt_batch_conflict', row);
    count += expected ?? 0;
    if (expected === null) countKnown = false;
    const groupTotalNode = child(batch, 'TtlAmt');
    const groupTotal = groupTotalNode ? decimal(groupTotalNode, row) : blocks.length === 1 ? total : null;
    if (groupTotal === null) allGroupTotalsKnown = false;
    else groupTotals += cents(groupTotal);
    let groupSum = 0n;
    let allAmounts = true;
    for (const transaction of transactions) {
      const transactionDirection = read(transaction, 'CdtDbtInd');
      if (transactionDirection && transactionDirection !== direction) return fail('bank_camt_batch_conflict', row);
      const amountNode = child(transaction, 'Amt');
      const amount = amountNode ? decimal(amountNode, row) : null;
      if (amount === '0.00') return fail('bank_camt_batch_conflict', row);
      const { name, purposeParts } = transactionText(transaction, direction);
      // In a collapsed batch, a single TxDtls can repeat the group total. It represents the summary.
      if (transactions.length === 1 && (expected === null || expected > 1) && groupTotal !== null && amount === groupTotal) {
        summary.push(...purposeParts);
        allAmounts = false;
        continue;
      }
      const normalizedName = normalizeBankText(name, 200);
      const normalizedPurpose = normalizeBankText(joinPurpose(purposeParts), 1000, true);
      if (normalizedName === null || normalizedPurpose === null || details.length >= bankRowLimit) return fail('bank_camt_batch_conflict', row);
      details.push({ amount: amount ? signedAmount(amount, direction) : null, name: normalizedName, purpose: normalizedPurpose });
      if (amount === null) allAmounts = false;
      else groupSum += cents(amount);
    }
    if (groupTotal !== null && (groupSum > cents(groupTotal) || (expected === transactions.length && allAmounts && groupSum !== cents(groupTotal)))) return fail('bank_camt_batch_conflict', row);
    knownSum += groupSum;
  }
  if (!Number.isSafeInteger(count) || knownSum > totalCents || groupTotals > totalCents
    || (allGroupTotalsKnown && groupTotals !== totalCents)) return fail('bank_camt_batch_conflict', row);
  const allListed = countKnown && count === details.length && details.every(detail => detail.amount !== null);
  if (allListed && knownSum !== totalCents) return fail('bank_camt_batch_conflict', row);
  const batch: CamtBatch = { transactionCount: countKnown ? count : null, details, detailStatus: allListed ? 'complete' : details.length ? 'partial' : 'aggregate' };
  return { batch, purpose: joinPurpose(summary) };
}

function parseEntry(entry: Element, row: number, maxDate: string) {
  if (read(entry, 'Sts', 'Cd') !== 'BOOK' || !['', 'false', '0'].includes(read(entry, 'RvslInd'))) return fail('bank_camt_entry_unsupported', row);
  const direction = read(entry, 'CdtDbtInd');
  if (direction !== 'CRDT' && direction !== 'DBIT') return fail('bank_camt_structure_invalid', row);
  const blocks = children(entry, 'NtryDtls');
  const transactions = blocks.flatMap(block => children(block, 'TxDtls'));
  const isBatch = blocks.length > 1 || transactions.length > 1 || blocks.some(block => {
    const batch = child(block, 'Btch');
    return batch && countTransactions(batch, row) !== 1;
  });
  const transaction = transactions[0];
  const amount = decimal(child(entry, 'Amt'), row);
  const bookingId = read(entry, 'AcctSvcrRef') || (isBatch ? '' : read(transaction, 'Refs', 'AcctSvcrRef'));
  if (!bookingId || /^(?:NOTPROVIDED|NONREF|UNKNOWN|N\/A)$/i.test(bookingId)) return fail('bank_booking_id_invalid', row);
  const common = { bookingId, bookingDate: bookingDate(entry, row), amount: signedAmount(amount, direction), currency: 'EUR' };
  if (isBatch) {
    const { batch, purpose } = readBatch(entry, blocks, amount, direction, row);
    return parseBankEntryFields({ ...common, name: '', purpose }, row, maxDate, batch);
  }
  const transactionAmount = child(transaction, 'Amt');
  const transactionDirection = read(transaction, 'CdtDbtInd');
  if (transactionAmount && decimal(transactionAmount, row) !== amount || transactionDirection && transactionDirection !== direction) return fail('bank_camt_batch_conflict', row);
  const { name, purposeParts } = transactionText(transaction, direction);
  return parseBankEntryFields({ ...common, name, purpose: joinPurpose([...purposeParts, read(entry, 'AddtlNtryInf')]) }, row, maxDate);
}

export function parseBankStatementCamt(source: string, accountIban: string, now = new Date()): ParsedBankRow[] {
  const message = child(parseDocument(source), 'BkToCstmrStmt');
  const statements = children(message, 'Stmt');
  if (!statements.length) return fail('bank_camt_structure_invalid');
  checkPagination(child(child(message, 'GrpHdr'), 'MsgPgntn'));
  const maxDate = berlinToday(now);
  const rows: ParsedBankRow[] = [];
  const seen = new Set<string>();
  for (const statement of statements) {
    const account = child(statement, 'Acct');
    if (normalizeBankIban(read(account, 'Id', 'IBAN')) !== accountIban) return fail('bank_camt_account_mismatch');
    const accountCurrency = read(account, 'Ccy');
    if (accountCurrency && accountCurrency !== 'EUR') return fail('bank_currency_unsupported');
    checkPagination(child(statement, 'StmtPgntn'));
    for (const entry of children(statement, 'Ntry')) {
      if (rows.length >= bankRowLimit) throw new BankStatementError('bank_row_limit', 413);
      const row = parseEntry(entry, rows.length + 1, maxDate);
      if (seen.has(row.bookingId)) return fail('bank_booking_id_duplicate', row.rowNumber);
      seen.add(row.bookingId);
      rows.push(row);
    }
  }
  return rows.length ? rows : fail('bank_rows_empty');
}
