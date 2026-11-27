import { BANK_HANDOVER_COLUMNS } from '@bauplan/common';
import type { Prisma } from '@bauplan/database';
import { HandoverError, handoverRowLimit, readSnapshot, renderHandover, type HandoverLayout } from './accountingHandover';
import { bankExportLabels, parseBankEvidenceQuery, readCompleteBankEvidence } from './managementBankPayments';
import { csvText } from './managementCsv';

// Supplier discounts belong to the same payment row, including split/CAMT payments.
const kinds = ['customerReceipts', 'customerRefunds', 'supplierPayments'] as const;
type BankKind = typeof kinds[number];
export type BankHandoverRow = {
  key: string;
  kind: BankKind;
  entryId: string;
  bookingDate: string;
  bookingId: string;
  detailNumber: string;
  number: string;
  reference: string;
  partner: string;
  amount: string;
  discount: string;
};
const rowFields = (row: BankHandoverRow) => [row.bookingDate, row.bookingId, row.detailNumber, row.number,
  row.reference, row.partner, row.amount, row.discount, row.entryId];
const bankLayout: HandoverLayout<BankHandoverRow> = {
  columns: BANK_HANDOVER_COLUMNS, label: row => bankExportLabels[row.kind], fields: rowFields,
  cells: row => [csvText(row.bookingDate), csvText(row.bookingId), row.detailNumber, csvText(row.number), csvText(row.reference),
    csvText(row.partner), row.amount.replace('.', ','), row.discount.replace('.', ','), csvText(row.entryId)],
};

const money = /^(?:0|[1-9]\d*)\.\d{2}$/;
const keyPatterns: Record<BankKind, RegExp> = {
  customerReceipts: /^receipt:.+$/, customerRefunds: /^refund:.+$/, supplierPayments: /^supplier-(payment|allocation):.+$/,
};
export function readBankSnapshot(value: unknown) {
  return readSnapshot(value, (input): input is BankHandoverRow => {
    const row = input as BankHandoverRow;
    return !!row && kinds.includes(row.kind) && typeof row.key === 'string' && keyPatterns[row.kind].test(row.key)
      && rowFields(row).every(field => typeof field === 'string') && !!row.entryId
      && /^\d{4}-\d{2}-\d{2}$/.test(row.bookingDate) && /^(?:[1-9]\d{0,2})?$/.test(row.detailNumber)
      && money.test(row.amount) && row.amount !== '0.00' && money.test(row.discount)
      && (row.kind === 'supplierPayments' || row.discount === '0.00');
  });
}
export const renderBankHandover = (before: BankHandoverRow[], current: BankHandoverRow[]) => renderHandover(before, current, bankLayout);

export async function readBankHandoverRows(tx: Prisma.TransactionClient, organizationId: string, period: { year: number; month: number | null }, now: Date) {
  const rows: BankHandoverRow[] = [];
  for (const kind of kinds) {
    const query = parseBankEvidenceQuery({ year: String(period.year), month: period.month === null ? undefined : String(period.month), kind }, now);
    if (!query) throw new HandoverError('invoice_handover_period_invalid');
    const entries = await readCompleteBankEvidence(tx, organizationId, query);
    if (!entries || rows.length + entries.length > handoverRowLimit) throw new HandoverError('management_document_export_limit', 409);
    rows.push(...entries.map(entry => ({
      key: entry.id, kind, entryId: entry.entryId, bookingDate: entry.bookingDate, bookingId: entry.bookingId, detailNumber: String(entry.detailNumber ?? ''),
      number: entry.number, reference: entry.reference ?? '', partner: entry.partnerName, amount: entry.amount, discount: entry.discountAmount,
    })));
  }
  // Validate both the current rows and any snapshot later loaded from the database.
  return readBankSnapshot({ schemaVersion: 1, rows });
}
