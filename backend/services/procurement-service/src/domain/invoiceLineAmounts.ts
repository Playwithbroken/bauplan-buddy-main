import type { InvoiceExtraction } from './documentInboxExtraction';

type Position = InvoiceExtraction['positions'][number];
const cents = (amount: number) => {
  const result = Math.round((amount + Number.EPSILON) * 100);
  if (!Number.isFinite(amount) || !Number.isSafeInteger(result)) throw new Error('invoice_line_amount_invalid');
  return result;
};

/** Prepare explicit amounts for persistence; never hide adjustments in the unit price. */
export const calculateInvoiceLineAmounts = (position: Position) => {
  if (!Number.isFinite(position.quantity) || position.quantity! <= 0
    || !Number.isFinite(position.unitPrice) || position.unitPrice! < 0) throw new Error('invoice_line_values_invalid');
  const baseCents = cents(position.quantity! * position.unitPrice!);
  let allowanceCents = 0;
  let chargeCents = 0;
  const adjustments = (position.adjustments ?? []).map((adjustment) => {
    if (!['ALLOWANCE', 'CHARGE'].includes(adjustment.kind) || adjustment.amount === undefined || adjustment.amount < 0) {
      throw new Error('invoice_line_adjustment_invalid');
    }
    const amountCents = cents(adjustment.amount);
    if (Math.abs(adjustment.amount * 100 - amountCents) > 0.000001) throw new Error('invoice_line_adjustment_precision_invalid');
    if (adjustment.kind === 'ALLOWANCE') allowanceCents += amountCents;
    else chargeCents += amountCents;
    return { ...adjustment, kind: adjustment.kind as 'ALLOWANCE' | 'CHARGE', amount: amountCents / 100 };
  });
  const netCents = baseCents - allowanceCents + chargeCents;
  if (![allowanceCents, chargeCents, netCents].every(Number.isSafeInteger) || netCents < 0) throw new Error('invoice_line_amount_invalid');
  return { baseNetAmount: baseCents / 100, allowanceNetAmount: allowanceCents / 100,
    chargeNetAmount: chargeCents / 100, netAmount: netCents / 100, adjustments };
};
