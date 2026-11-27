import { BankStatementError } from './bankStatement';

export interface SupplierDiscountTerms { percent: string; baseAmount: string; deadline: string; confirmedOnOriginal: true }

export function parseSupplierDiscountTerms(value: unknown): SupplierDiscountTerms {
  const invalid = () => { throw new BankStatementError('supplier_bank_discount_input_invalid'); };
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid();
  const terms = value as Record<string, unknown>;
  const { percent, baseAmount, deadline } = terms;
  if (Object.keys(terms).some(key => !['percent', 'baseAmount', 'deadline', 'confirmedOnOriginal'].includes(key)) || terms.confirmedOnOriginal !== true
    || typeof percent !== 'string' || !/^(?:0|[1-9]\d?)\.\d{2}$/.test(percent) || percent === '0.00'
    || typeof baseAmount !== 'string' || !/^(?:0|[1-9]\d{0,15})\.\d{2}$/.test(baseAmount) || baseAmount === '0.00'
    || typeof deadline !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(deadline) || deadline < '1900-01-01') return invalid();
  const date = new Date(deadline + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== deadline) return invalid();
  return { percent, baseAmount, deadline, confirmedOnOriginal: true };
}

const cents = (value: string) => BigInt(value.replace('.', ''));
function money(value: bigint) {
  const absolute = value < 0n ? -value : value;
  return `${value < 0n ? '-' : ''}${absolute / 100n}.${(absolute % 100n).toString().padStart(2, '0')}`;
}

export function reviewSupplierDiscount({ terms, amount, payable, invoiceDate, paymentDate, invoiceEligible, previousPayment }: {
  terms: SupplierDiscountTerms; amount: string; payable: string | null; invoiceDate: string; paymentDate: string; invoiceEligible: boolean; previousPayment: boolean;
}) {
  const blocked = (status: 'invoice_not_eligible' | 'previous_payment' | 'deadline_before_invoice' | 'base_exceeds_payable' | 'invalid_discount_amount') =>
    ({ terms, status, discountAmount: null, expectedPayment: null, difference: null });
  if (!invoiceEligible || !payable) return blocked('invoice_not_eligible');
  if (previousPayment) return blocked('previous_payment');
  if (terms.deadline < invoiceDate) return blocked('deadline_before_invoice');
  const base = cents(terms.baseAmount);
  const total = cents(payable);
  if (base > total) return blocked('base_exceeds_payable');
  // Rate has two decimal places and represents percent. Round the discount to the nearest cent, with half cents rounded up.
  const discount = (base * cents(terms.percent) + 5000n) / 10000n;
  const expected = total - discount;
  if (discount <= 0n || expected <= 0n) return blocked('invalid_discount_amount');
  const difference = expected - cents(amount);
  const status = paymentDate > terms.deadline ? 'expired' as const : difference === 0n ? 'matches' as const : 'amount_mismatch' as const;
  return { terms, status, discountAmount: money(discount), expectedPayment: money(expected), difference: money(difference) };
}
