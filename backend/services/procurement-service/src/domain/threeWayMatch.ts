import { calculateInvoiceLineAmounts } from './invoiceLineAmounts';
import type { InvoiceExtraction } from './documentInboxExtraction';
export type MatchStatus = 'MATCHED' | 'REVIEW_REQUIRED' | 'BLOCKED';
export const DEFAULT_PRICE_TOLERANCE_PERCENT = 2;

export interface MatchOrderLine {
  id: string;
  quantity: number;
  receivedQuantity: number;
  unitPrice: number;
}

export interface MatchInvoiceLine {
  purchaseOrderLineId: string;
  quantity: number;
  unitPrice: number;
  adjustments?: InvoiceExtraction['positions'][number]['adjustments'];
}

export interface PriorInvoice {
  status: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'PAID';
  lines: MatchInvoiceLine[];
}

export interface MatchLineResult extends MatchInvoiceLine {
  netAmount: number;
  remainingReceivedQuantity: number;
  priceDeviationPercent: number;
  status: MatchStatus;
}

export interface ThreeWayMatchResult {
  status: MatchStatus;
  netAmount: number;
  lines: MatchLineResult[];
}

const round = (value: number, digits: number) => {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
};

export const buildThreeWayMatch = (
  orderLines: MatchOrderLine[],
  priorInvoices: PriorInvoice[],
  invoiceLines: MatchInvoiceLine[],
  priceTolerancePercent = DEFAULT_PRICE_TOLERANCE_PERCENT,
): ThreeWayMatchResult => {
  if (!Number.isFinite(priceTolerancePercent) || priceTolerancePercent < 0) {
    throw new Error('price_tolerance_invalid');
  }
  if (invoiceLines.length === 0) throw new Error('invoice_lines_required');
  // Each order position may consume its received balance only once per invoice.
  // Split supplier positions require explicit reconciliation, never silent matching.
  if (new Set(invoiceLines.map((line) => line.purchaseOrderLineId)).size !== invoiceLines.length) {
    throw new Error('duplicate_invoice_line');
  }

  const orderById = new Map(orderLines.map((line) => [line.id, line]));
  const invoicedByLine = new Map<string, number>();
  for (const invoice of priorInvoices) {
    if (invoice.status === 'REJECTED') continue;
    for (const line of invoice.lines) {
      invoicedByLine.set(
        line.purchaseOrderLineId,
        (invoicedByLine.get(line.purchaseOrderLineId) ?? 0) + line.quantity,
      );
    }
  }

  const lines = invoiceLines.map((line): MatchLineResult => {
    const orderLine = orderById.get(line.purchaseOrderLineId);
    if (!orderLine) throw new Error('purchase_order_line_not_found');
    if (!Number.isFinite(line.quantity) || line.quantity <= 0) {
      throw new Error('invoice_quantity_invalid');
    }
    if (!Number.isFinite(line.unitPrice) || line.unitPrice < 0) {
      throw new Error('invoice_unit_price_invalid');
    }

    const remainingReceivedQuantity = Math.max(
      0,
      orderLine.receivedQuantity - (invoicedByLine.get(orderLine.id) ?? 0),
    );
    const amounts = calculateInvoiceLineAmounts({ ...line, lineNumber: 1, description: '' });
    const effectivePrice = line.adjustments?.length ? amounts.netAmount / line.quantity : line.unitPrice;
    const priceDeviationPercent = orderLine.unitPrice === 0
      ? (effectivePrice === 0 ? 0 : 100)
      : ((effectivePrice - orderLine.unitPrice) / orderLine.unitPrice) * 100;
    const status: MatchStatus = line.quantity > remainingReceivedQuantity + 0.0005
      ? 'BLOCKED'
      : Math.abs(priceDeviationPercent) > priceTolerancePercent
        ? 'REVIEW_REQUIRED'
        : 'MATCHED';

    return {
      ...line,
      netAmount: amounts.netAmount,
      remainingReceivedQuantity: round(remainingReceivedQuantity, 3),
      priceDeviationPercent: round(priceDeviationPercent, 4),
      status,
    };
  });

  const status: MatchStatus = lines.some((line) => line.status === 'BLOCKED')
    ? 'BLOCKED'
    : lines.some((line) => line.status === 'REVIEW_REQUIRED')
      ? 'REVIEW_REQUIRED'
      : 'MATCHED';

  return {
    status,
    netAmount: round(
      lines.reduce((sum, line) => sum + line.netAmount, 0),
      2,
    ),
    lines,
  };
};

export interface ReceiptLineInput {
  purchaseOrderLineId: string;
  quantity: number;
}

// Read-only diagnostics: the caller must exclude the inspected invoice from otherInvoices.
export const buildInvoiceReview = (
  orderLines: MatchOrderLine[], otherInvoices: PriorInvoice[], invoiceLines: MatchInvoiceLine[], sameCurrency: boolean,
) => {
  const warnings: Array<'CURRENCY_MISMATCH' | 'DUPLICATE_INVOICE_POSITION'> = [];
  if (!sameCurrency) warnings.push('CURRENCY_MISMATCH');
  if (new Set(invoiceLines.map((line) => line.purchaseOrderLineId)).size !== invoiceLines.length) warnings.push('DUPLICATE_INVOICE_POSITION');
  const match = warnings.length ? null : buildThreeWayMatch(orderLines, otherInvoices, invoiceLines);
  return {
    currentMatchStatus: match?.status ?? null, priceTolerancePercent: DEFAULT_PRICE_TOLERANCE_PERCENT, warnings,
    lines: invoiceLines.map((line, index) => {
      const orderLine = orderLines.find((item) => item.id === line.purchaseOrderLineId);
      if (!orderLine) throw new Error('purchase_order_line_not_found');
      const otherInvoicedQuantity = otherInvoices.filter((invoice) => invoice.status !== 'REJECTED')
        .flatMap((invoice) => invoice.lines).filter((item) => item.purchaseOrderLineId === line.purchaseOrderLineId)
        .reduce((sum, item) => sum + item.quantity, 0);
      const availableQuantity = Math.max(0, orderLine.receivedQuantity - otherInvoicedQuantity);
      const amounts = calculateInvoiceLineAmounts({ ...line, lineNumber: index + 1, description: '' });
      const effectivePrice = line.adjustments?.length ? amounts.netAmount / line.quantity : line.unitPrice;
      const priceDeviationPercent = !sameCurrency || orderLine.unitPrice === 0 ? null : round((effectivePrice - orderLine.unitPrice) / orderLine.unitPrice * 100, 4);
      const rawDeviation = orderLine.unitPrice === 0 ? (effectivePrice === 0 ? 0 : 100) : (effectivePrice - orderLine.unitPrice) / orderLine.unitPrice * 100;
      return {
        purchaseOrderLineId: line.purchaseOrderLineId, orderedQuantity: orderLine.quantity, receivedQuantity: orderLine.receivedQuantity,
        otherInvoicedQuantity: round(otherInvoicedQuantity, 3), availableQuantity: round(availableQuantity, 3),
        invoiceQuantity: line.quantity, orderUnitPrice: orderLine.unitPrice, invoiceUnitPrice: line.unitPrice, priceDeviationPercent,
        effectiveUnitPrice: effectivePrice, ...amounts,
        exceedsReceivedQuantity: line.quantity > availableQuantity + 0.0005,
        priceOutsideTolerance: sameCurrency ? Math.abs(rawDeviation) > DEFAULT_PRICE_TOLERANCE_PERCENT : null,
        currentMatchStatus: match?.lines[index].status ?? null,
      };
    }),
  };
};

export const validateGoodsReceipt = (
  orderLines: MatchOrderLine[],
  receiptLines: ReceiptLineInput[],
) => {
  const orderById = new Map(orderLines.map((line) => [line.id, line]));
  const seen = new Set<string>();
  return receiptLines.map((line) => {
    const orderLine = orderById.get(line.purchaseOrderLineId);
    if (!orderLine) throw new Error('purchase_order_line_not_found');
    if (seen.has(line.purchaseOrderLineId)) throw new Error('duplicate_receipt_line');
    seen.add(line.purchaseOrderLineId);
    if (!Number.isFinite(line.quantity) || line.quantity <= 0) {
      throw new Error('receipt_quantity_invalid');
    }
    const nextReceivedQuantity = orderLine.receivedQuantity + line.quantity;
    if (nextReceivedQuantity > orderLine.quantity + 0.0005) {
      throw new Error('receipt_exceeds_order_quantity');
    }
    return {
      ...line,
      nextReceivedQuantity: round(nextReceivedQuantity, 3),
    };
  });
};
