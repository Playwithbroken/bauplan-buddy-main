export type AdvanceMoney = { net: string; tax: string; gross: string };
export type AdvanceReceiptAllocation = {
  received: AdvanceMoney;
  unpaid: AdvanceMoney;
};

const cents = (value: string): bigint | null => /^\d{1,13}\.\d{2}$/.test(value) ? BigInt(value.replace('.', '')) : null;
const money = (value: bigint) => `${value / 100n}.${String(value % 100n).padStart(2, '0')}`;
const halfUp = (numerator: bigint, denominator: bigint) => (numerator + denominator / 2n) / denominator;

/** Allocate the VAT in a received gross amount. Full settlement retains the saved invoice VAT. */
export function allocateAdvanceReceipt(invoice: AdvanceMoney, taxRate: string, receivedGross: string): AdvanceReceiptAllocation | null {
  const net = cents(invoice.net), tax = cents(invoice.tax), gross = cents(invoice.gross), received = cents(receivedGross);
  if (!/^\d{1,3}\.\d{2}$/.test(taxRate)) return null;
  const rate = BigInt(taxRate.replace('.', ''));
  if (net === null || tax === null || gross === null || received === null || rate > 10000n || gross <= 0n
    || net + tax !== gross || received > gross || rate === 0n && tax !== 0n) return null;
  const paidTax = received === gross ? tax : halfUp(received * rate, 10000n + rate);
  const paidNet = received - paidTax;
  if (paidTax > tax || paidNet > net) return null;
  return {
    received: { net: money(paidNet), tax: money(paidTax), gross: money(received) },
    unpaid: { net: money(net - paidNet), tax: money(tax - paidTax), gross: money(gross - received) },
  };
}
