import { calculateInvoiceV1, positionTitleFields } from '@bauplan/common';
import { Prisma } from '@bauplan/database';
import { confirmationTotals } from './customerOrderConfirmation';
import type { XmlCalculationRead } from './invoiceXmlCalculation';

type Totals = { subtotalAmount: string; taxAmount: string; totalAmount: string };
type CreditTotals = Totals & { taxBreakdown: NonNullable<XmlCalculationRead['calculation']>['taxBreakdown'] };
const addEquals = (left: string, right: string, total: string) => new Prisma.Decimal(left).plus(right).eq(total);
export const partialCancellationNumber = (draftId: string) => `ST-TEIL-${draftId}`;
export const partialCancellationNumberPattern = /^ST-TEIL-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Only complete positions of a verified source. No adjustment allocation or posting. */
export function partialCancellationPreview({ calculation, items }: XmlCalculationRead, selected: number[]) {
  if (!calculation || calculation.documentAdjustment) return { error: 'invoice_partial_scope' } as const;

  const positions = calculation.lines.flatMap((line, index) => {
    if (line.netAmount === '0.00') return [];
    const item = items[index];
    const { title } = positionTitleFields(item.metadata);
    const description = item.description as string;
    return [{ position: index + 1, label: title || description, ...(title && title !== description ? { description } : {}),
      quantity: new Prisma.Decimal(line.quantity).toFixed(), unit: item.unit as string, net: line.netAmount }];
  });
  if (positions.length < 2) return { error: 'invoice_partial_scope' } as const;
  if (!selected.length) return { positions, preview: null };

  const available = new Set(positions.map(line => line.position));
  const selection = new Set(selected);
  if (!partialCancellationSelection(selected) || selection.size >= available.size || selected.some(position => !available.has(position))) {
    return { error: 'invoice_partial_selection' } as const;
  }

  const creditLines = calculation.lines.filter((_, index) => selection.has(index + 1));
  const remainingLines = calculation.lines.filter((_, index) => !selection.has(index + 1));
  let credit: CreditTotals;
  let remaining: Totals;
  if (calculation.policy === 'ORDER_CONFIRMATION_LINE_VAT_V1') {
    const { rate } = calculation.taxBreakdown[0];
    const totals = confirmationTotals(creditLines, Number(rate));
    credit = { ...totals, taxBreakdown: [{ rate, taxableAmount: totals.subtotalAmount, taxAmount: totals.taxAmount }] };
    remaining = confirmationTotals(remainingLines, Number(rate));
  } else {
    const creditCalc = calculateInvoiceV1(creditLines);
    const remainingCalc = calculateInvoiceV1(remainingLines);
    if (!creditCalc || !remainingCalc || calculation.taxBreakdown.some(group => !addEquals(
      creditCalc.taxBreakdown.find(candidate => candidate.rate === group.rate)?.taxAmount ?? '0.00',
      remainingCalc.taxBreakdown.find(candidate => candidate.rate === group.rate)?.taxAmount ?? '0.00',
      group.taxAmount,
    ))) return { error: 'invoice_partial_rounding' } as const;
    credit = creditCalc;
    remaining = remainingCalc;
  }
  if (!(['subtotalAmount', 'taxAmount', 'totalAmount'] as const).every(key => addEquals(credit[key], remaining[key], calculation[key]))) {
    return { error: 'invoice_partial_rounding' } as const;
  }
  return {
    positions,
    preview: { selected, net: credit.subtotalAmount, tax: credit.taxAmount, gross: credit.totalAmount, remainingGross: remaining.totalAmount },
    correction: { calculation: { ...calculation, ...credit, lines: creditLines }, items: selected.map(position => items[position - 1]) },
  };
}

export function partialCancellationSelection(value: unknown): value is number[] {
  return Array.isArray(value) && value.length >= 1 && value.length <= 499
    && value.every((position, index) => Number.isSafeInteger(position) && position >= 1 && position <= 500
      && (index === 0 || position > value[index - 1]));
}
