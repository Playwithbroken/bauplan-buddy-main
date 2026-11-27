export type QuotePurchaseCostSelection = { lineId: string; originalSha256: string; effectiveUnitNet: string };
export type QuotePurchaseCostEvidence = {
  schemaVersion: 1;
  lineId: string;
  invoiceId: string;
  invoiceNumber: string;
  supplierInvoiceNumber: string;
  supplierName: string;
  invoiceDate: string;
  originalSha256: string;
  sku: string;
  itemName: string;
  unit: string;
  quantity: string;
  lineNet: string;
  effectiveUnitNet: string;
};

export function normalizeCalculationUnit(value: string | null | undefined) {
  const unit = (value ?? '').trim().toLocaleLowerCase('de-DE');
  const aliases: Record<string, string> = {
    st: 'stk', 'st.': 'stk', 'stk.': 'stk', stck: 'stk', stück: 'stk', stueck: 'stk',
    std: 'h', 'std.': 'h', stunde: 'h', stunden: 'h',
    'm²': 'm2', 'm³': 'm3', to: 't', psch: 'pauschal', pausch: 'pauschal', pauschale: 'pauschal',
  };
  return Object.prototype.hasOwnProperty.call(aliases, unit) ? aliases[unit] : unit;
}

function scaled(value: string, digits: number) {
  const parts = /^(\d+)(?:\.(\d+))?$/.exec(value);
  if (!parts || (parts[2]?.length ?? 0) > digits || parts[1].length + digits > 18) return null;
  return BigInt(parts[1] + (parts[2] ?? '').padEnd(digits, '0'));
}

function fixed(value: bigint, fraction: number) {
  const divisor = 10n ** BigInt(fraction);
  return `${value / divisor}.${String(value % divisor).padStart(fraction, '0')}`;
}

/** Reconcile the approved line's cent total and keep its billed unit and quantity. */
export function verifiedPurchaseUnitCost(line: { quantity: string; unitPrice: string; netAmount: string;
  adjustments: Array<{ kind: string; netAmount: string }> }) {
  const quantity = scaled(line.quantity, 3), unitPrice = scaled(line.unitPrice, 4), total = scaled(line.netAmount, 2);
  if (quantity === null || quantity <= 0n || unitPrice === null || total === null) return null;
  let net = (quantity * unitPrice + 50000n) / 100000n;
  for (const adjustment of line.adjustments) {
    const cents = scaled(adjustment.netAmount, 2);
    if (cents === null || (adjustment.kind !== 'CHARGE' && adjustment.kind !== 'ALLOWANCE')) return null;
    net += adjustment.kind === 'CHARGE' ? cents : -cents;
  }
  if (net !== total) return null;
  return { quantity: line.quantity, lineNet: fixed(net, 2),
    effectiveUnitNet: fixed((200000n * net + quantity) / (2n * quantity), 4) };
}
