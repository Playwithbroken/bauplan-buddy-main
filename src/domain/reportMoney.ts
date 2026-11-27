const integer = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const currency = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });

export function formatReportCents(cents: bigint) {
  const absolute = cents < 0n ? -cents : cents;
  return `${cents < 0n ? '-' : ''}${integer.format(absolute / 100n)},${String(absolute % 100n).padStart(2, '0')}\u00a0€`;
}

/** API cent strings remain exact even above JavaScript's safe integer range. */
export function formatReportMoney(value: string | number): string {
  if (typeof value === 'string') {
    const parts = /^(-?)(\d+)\.(\d{2})$/.exec(value);
    if (parts) return `${parts[1]}${integer.format(BigInt(parts[2]))},${parts[3]}\u00a0€`;
  }
  return currency.format(Number(value)); // Chart scale values only; business totals use cent strings.
}
