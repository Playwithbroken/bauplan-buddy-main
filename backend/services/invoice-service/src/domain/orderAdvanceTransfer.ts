import type { Prisma } from '@bauplan/database';
import type { FinalAdvancePaymentBasis } from './orderAdvancePayments';

export const activeTransferStatuses = ['SENT', 'OVERDUE', 'PAID'];
export const advanceTransferSelect = {
  netAmount: true, taxAmount: true, grossAmount: true,
  finalInvoice: { select: { id: true, number: true, status: true, issueDate: true, cancellationBooking: { select: { bookingDate: true } } } },
} as const;
export type AdvanceTransfer = Prisma.OrderAdvanceTransferGetPayload<{ select: typeof advanceTransferSelect }>;
export const activeAdvanceTransfer = (transfer?: AdvanceTransfer | null) => Boolean(transfer && activeTransferStatuses.includes(transfer.finalInvoice.status));

export function advanceTransferNotes(basis?: FinalAdvancePaymentBasis) {
  if (basis?.unpaidAdvances?.length) {
    const sources = [...basis.advances,...basis.unpaidAdvances];
    const claims = basis.transfers!.map(transfer => {
      const source = sources.find(row => row.invoiceId === transfer.invoiceId)!;
      return `Offene Restforderung aus Abschlagsrechnung ${source.number} vom ${source.issuedOn}: ${transfer.gross.replace('.', ',')} EUR brutto.`;
    });
    return [[...claims,'Diese Restbeträge sind im Zahlbetrag dieser Schlussrechnung enthalten und nicht zusätzlich zu zahlen.'].join('\n')];
  }
  return basis?.transfers?.map(transfer => {
    const source = [...basis.advances,...(basis.unpaidAdvances??[])].find(row => row.invoiceId === transfer.invoiceId)!;
    return `Offene Restforderung aus Abschlagsrechnung ${source.number} vom ${source.issuedOn}: ${transfer.gross.replace('.', ',')} EUR brutto (${transfer.net.replace('.', ',')} EUR netto; ${transfer.tax.replace('.', ',')} EUR Umsatzsteuer). Dieser Restbetrag ist in dieser Schlussrechnung enthalten und nicht zusätzlich zu zahlen.`;
  }) ?? [];
}

export async function saveOrderAdvanceTransfers(tx: Prisma.TransactionClient, organizationId: string, finalInvoiceId: string, basis: FinalAdvancePaymentBasis | null, synchronize = false) {
  const transfers = basis?.transfers ?? [];
  if (!transfers.length && !synchronize) return;
  if (synchronize) await tx.orderAdvanceTransfer.deleteMany({ where: { organizationId, finalInvoiceId, sourceInvoiceId: { notIn: transfers.map(row => row.invoiceId) } } });
  for (const row of transfers) {
    await tx.orderAdvanceTransfer.upsert({ where: { organizationId_sourceInvoiceId: { organizationId, sourceInvoiceId: row.invoiceId } },
      create: { organizationId, sourceInvoiceId: row.invoiceId, finalInvoiceId, netAmount: row.net, taxAmount: row.tax, grossAmount: row.gross },
      update: { netAmount: row.net, taxAmount: row.tax, grossAmount: row.gross } });
  }
}

export async function orderAdvanceTransfersMatch(tx: Pick<Prisma.TransactionClient, 'orderAdvanceTransfer'>, organizationId: string, finalInvoiceId: string, basis: FinalAdvancePaymentBasis) {
  const expected = basis.transfers;
  if (!expected) return true;
  const records = await tx.orderAdvanceTransfer.findMany({ where: { organizationId, finalInvoiceId } });
  return records.length === expected.length && expected.every(row => records.some(record => record.sourceInvoiceId === row.invoiceId
    && record.netAmount.eq(row.net) && record.taxAmount.eq(row.tax) && record.grossAmount.eq(row.gross)));
}

