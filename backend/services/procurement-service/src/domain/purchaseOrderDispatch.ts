import { createHash } from 'node:crypto';

export type PurchaseOrderDispatchSnapshot = {
  documentTemplate?: import('@bauplan/common').DocumentTemplate;
  schemaVersion: 1;
  issuer?: {
    organizationId: string;
    name: string;
    legalName?: string | null;
    street?: string | null;
    postalCode?: string | null;
    city?: string | null;
    phone?: string | null;
    email?: string | null;
    website?: string | null;
    taxNumber?: string | null;
    vatId?: string | null;
    iban?: string | null;
    bic?: string | null;
    logoUrl?: string | null;
    primaryColor?: string | null;
  };
  order: {
    id: string;
    number: string;
    version: number;
    status: string;
    projectId: string | null;
    orderDate: string;
    expectedDate: string | null;
    totalAmount: string;
    currency: string;
    deliveryAddress: string | null;
    notes: string | null;
    orientation?: 'portrait' | 'landscape';
  };
  supplier: {
    id: string;
    code: string;
    name: string;
    contactPerson: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    paymentTerms: string | null;
  };
  lines: Array<{
    id: string;
    inventoryItemId: string;
    sku: string;
    name: string;
    unit: string;
    quantity: string;
    unitPrice: string;
    totalPrice: string;
  }>;
};

export const buildPurchaseOrderDispatchSnapshot = (order: {
  id: string; number: string; version: number; status: string; projectId: string | null;
  orderDate: Date; expectedDate: Date | null; totalAmount: { toString(): string }; currency: string;
  deliveryAddress: string | null; notes: string | null;
  organization?: {
    id: string; name: string; legalName?: string | null; street?: string | null; postalCode?: string | null;
    city?: string | null; phone?: string | null; email?: string | null; website?: string | null;
    taxNumber?: string | null; vatId?: string | null; iban?: string | null; bic?: string | null; logoUrl?: string | null; primaryColor?: string | null;
  };
  supplier: { id: string; code: string; name: string; contactPerson: string | null; email: string | null; phone: string | null; address: string | null; paymentTerms: string | null };
  lines: Array<{ id: string; inventoryItemId: string; quantity: { toString(): string }; unitPrice: { toString(): string }; totalPrice: { toString(): string }; inventoryItem: { sku: string; name: string; unit: string } }>;
}, orientation: 'portrait' | 'landscape' = 'portrait'): PurchaseOrderDispatchSnapshot => ({
  schemaVersion: 1,
  issuer: order.organization ? {
    organizationId: order.organization.id, name: order.organization.name, legalName: order.organization.legalName,
    street: order.organization.street, postalCode: order.organization.postalCode, city: order.organization.city,
    phone: order.organization.phone, email: order.organization.email, website: order.organization.website,
    taxNumber: order.organization.taxNumber, vatId: order.organization.vatId, iban: order.organization.iban,
    bic: order.organization.bic, logoUrl: order.organization.logoUrl, primaryColor: order.organization.primaryColor,
  } : undefined,
  order: {
    id: order.id, number: order.number, version: order.version, status: order.status,
    projectId: order.projectId, orderDate: order.orderDate.toISOString(), expectedDate: order.expectedDate?.toISOString() ?? null,
    totalAmount: order.totalAmount.toString(), currency: order.currency,
    deliveryAddress: order.deliveryAddress, notes: order.notes, orientation,
  },
  supplier: {
    id: order.supplier.id, code: order.supplier.code, name: order.supplier.name,
    contactPerson: order.supplier.contactPerson, email: order.supplier.email, phone: order.supplier.phone,
    address: order.supplier.address, paymentTerms: order.supplier.paymentTerms,
  },
  lines: order.lines.map((line) => ({
    id: line.id, inventoryItemId: line.inventoryItemId, sku: line.inventoryItem.sku,
    name: line.inventoryItem.name, unit: line.inventoryItem.unit, quantity: line.quantity.toString(),
    unitPrice: line.unitPrice.toString(), totalPrice: line.totalPrice.toString(),
  })),
});

const canonicalize = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, canonicalize(item)]),
    );
  }
  return value;
};

export const hashPurchaseOrderDispatchSnapshot = (snapshot: PurchaseOrderDispatchSnapshot) =>
  createHash('sha256').update(JSON.stringify(canonicalize(snapshot))).digest('hex');

const dateOnly = (value: string | null) => value ? value.slice(0, 10) : null;
const money = (value: string | number) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error('supplier_confirmation_amount_invalid');
  return parsed.toFixed(2);
};

export const deriveSupplierConfirmationStatus = (input: {
  accepted: boolean;
  dispatchedExpectedDate: string | null;
  confirmedExpectedDate: string | null;
  dispatchedTotalAmount: string;
  confirmedTotalAmount: string | number;
  dispatchedCurrency: string;
  confirmedCurrency: string;
}) => {
  if (!input.accepted) return 'REJECTED' as const;
  return dateOnly(input.dispatchedExpectedDate) !== dateOnly(input.confirmedExpectedDate)
    || money(input.dispatchedTotalAmount) !== money(input.confirmedTotalAmount)
    || input.dispatchedCurrency.toUpperCase() !== input.confirmedCurrency.toUpperCase()
    ? 'DEVIATION' as const
    : 'CONFIRMED' as const;
};
