import { getCommercialLineItemsNetAmount } from "@/domain/lineItems";
import type { WorkspaceItem } from "@/domain/workspace";
import { germanVatIdentifier, normalizeReverseChargeConfirmation, reverseChargeNotice } from "@/domain/eInvoiceReadiness";

export const MAX_PAYMENT_TERMS_DAYS = 365;
export const MAX_DISCOUNT_DAYS = 365;
export const MAX_DISCOUNT_PERCENT = 100;

export type InvoiceRequiredFieldCode =
  | "supplier_name"
  | "supplier_address"
  | "supplier_tax_id"
  | "recipient_name"
  | "recipient_address"
  | "invoice_number"
  | "issue_date"
  | "service_date"
  | "due_date"
  | "service_description"
  | "net_amount"
  | "tax_rate"
  | "payment_terms"
  | "discount_percent"
  | "discount_days"
  | "tax_explanation";

export function isValidIsoDate(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function isIsoDateBefore(left: unknown, right: unknown) {
  if (!isValidIsoDate(left) || !isValidIsoDate(right)) return false;
  return String(left) < String(right);
}

export function isNumberInRange(value: unknown, min: number, max: number) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
  );
}

export function getNumberInRange(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
) {
  return isNumberInRange(value, min, max) ? (value as number) : fallback;
}

export function isInvoiceOverdue(item: WorkspaceItem, now = new Date()) {
  if (
    item.status === "Bezahlt" ||
    item.status === "Gutschrift" ||
    item.paidAt
  ) {
    return false;
  }
  if (!item.dueDate) return false;
  const dueDate = new Date(`${item.dueDate}T23:59:59`);
  return Number.isFinite(dueDate.getTime()) && dueDate < now;
}

export function getInvoiceTaxRate(item: WorkspaceItem) {
  return getNumberInRange(item.taxRate, 0, MAX_DISCOUNT_PERCENT, 19);
}

export function localReverseChargeIssue(item: Pick<WorkspaceItem,
  "reverseChargeNote" | "reverseChargeConfirmation" | "recipientTaxId" | "supplierTaxId" | "taxRate" | "taxExemptionNote">) {
  if (!item.reverseChargeNote?.trim() && !item.reverseChargeConfirmation) return undefined;
  if (!normalizeReverseChargeConfirmation(item.reverseChargeConfirmation)) {
    return "Bitte § 13b ausdrücklich bestätigen und einen Nachweis eintragen.";
  }
  if (!germanVatIdentifier(item.supplierTaxId) || !germanVatIdentifier(item.recipientTaxId)) {
    return "Für § 13b bitte die deutschen USt-IdNrn. von Aussteller und Empfänger eintragen.";
  }
  if (item.taxRate !== 0 || item.reverseChargeNote !== reverseChargeNotice || item.taxExemptionNote?.trim()) {
    return "Für § 13b bitte den Steuersatz 0 und ausschließlich den Hinweis zur Steuerschuldnerschaft verwenden.";
  }
  return undefined;
}

export function getInvoicePaymentTermsDays(item: WorkspaceItem) {
  return isNumberInRange(item.paymentTermsDays, 0, MAX_PAYMENT_TERMS_DAYS)
    ? Math.round(item.paymentTermsDays)
    : null;
}

export function getInvoiceDiscountPercent(item: WorkspaceItem) {
  return getNumberInRange(item.discountPercent, 0, MAX_DISCOUNT_PERCENT, 0);
}

export function getInvoiceDiscountDays(item: WorkspaceItem) {
  if (!isNumberInRange(item.discountDays ?? 0, 0, MAX_DISCOUNT_DAYS)) {
    return null;
  }
  const discountDays = Math.round(item.discountDays ?? 0);
  const paymentTermsDays = getInvoicePaymentTermsDays(item);
  if (
    discountDays > 0 &&
    paymentTermsDays !== null &&
    discountDays > paymentTermsDays
  ) {
    return null;
  }
  return discountDays;
}

export function getInvoiceAmounts(item: WorkspaceItem) {
  const netAmount = getCommercialLineItemsNetAmount(item);
  const taxRate = getInvoiceTaxRate(item);
  const discountPercent = getInvoiceDiscountPercent(item);
  const taxAmount =
    netAmount === null ? null : Math.round(netAmount * taxRate) / 100;
  const grossAmount =
    netAmount === null || taxAmount === null
      ? null
      : Math.round((netAmount + taxAmount) * 100) / 100;
  const discountAmount =
    grossAmount === null || discountPercent <= 0
      ? null
      : Math.round(grossAmount * discountPercent) / 100;
  const payableWithDiscount =
    grossAmount === null || discountAmount === null
      ? null
      : Math.round((grossAmount - discountAmount) * 100) / 100;

  return {
    netAmount,
    taxRate,
    taxAmount,
    grossAmount,
    discountAmount,
    payableWithDiscount,
  };
}

function isIncompleteInvoiceField(value: unknown) {
  const normalized = String(value ?? "")
    .trim()
    .toLocaleLowerCase("de-DE");
  return (
    !normalized ||
    normalized.includes("bitte ergänzen") ||
    normalized.includes("bitte ergänzen") ||
    normalized.includes("bitte ersetzen") ||
    normalized.includes("adresse bitte")
  );
}

function isValidInvoiceNumber(value: unknown) {
  return (
    !isIncompleteInvoiceField(value) &&
    /^[A-Za-z0-9][A-Za-z0-9._/-]{1,39}$/.test(String(value).trim())
  );
}

export function getInvoiceRequiredFieldCodes(
  item: WorkspaceItem,
  options: { isCorrection?: boolean } = {},
) {
  const missing = new Set<InvoiceRequiredFieldCode>();
  const add = (code: InvoiceRequiredFieldCode) => missing.add(code);

  if (isIncompleteInvoiceField(item.supplierName)) add("supplier_name");
  if (isIncompleteInvoiceField(item.supplierAddress)) add("supplier_address");
  if (isIncompleteInvoiceField(item.supplierTaxId)) add("supplier_tax_id");
  if (isIncompleteInvoiceField(item.recipientName)) add("recipient_name");
  if (isIncompleteInvoiceField(item.recipientAddress)) add("recipient_address");
  if (!isValidInvoiceNumber(item.invoiceNumber || item.id))
    add("invoice_number");
  if (!isValidIsoDate(item.date)) add("issue_date");
  if (!isValidIsoDate(item.serviceDate)) add("service_date");
  if (
    !isValidIsoDate(item.dueDate) ||
    isIsoDateBefore(item.dueDate, item.date)
  ) {
    add("due_date");
  }
  if (isIncompleteInvoiceField(item.serviceDescription || item.subtitle)) {
    add("service_description");
  }
  const netAmount = getCommercialLineItemsNetAmount(item);
  if (
    typeof netAmount !== "number" ||
    !Number.isFinite(netAmount) ||
    (options.isCorrection ? netAmount >= 0 : netAmount <= 0)
  ) {
    add("net_amount");
  }
  if (!isNumberInRange(item.taxRate, 0, MAX_DISCOUNT_PERCENT)) add("tax_rate");
  if (!isNumberInRange(item.paymentTermsDays, 0, MAX_PAYMENT_TERMS_DAYS)) {
    add("payment_terms");
  }
  if (!isNumberInRange(item.discountPercent ?? 0, 0, MAX_DISCOUNT_PERCENT)) {
    add("discount_percent");
  }
  if (
    !isNumberInRange(item.discountDays ?? 0, 0, MAX_DISCOUNT_DAYS) ||
    (typeof item.discountDays === "number" &&
      item.discountDays > 0 &&
      typeof item.paymentTermsDays === "number" &&
      item.discountDays > item.paymentTermsDays)
  ) {
    add("discount_days");
  }
  if (
    item.taxRate === 0 &&
    isIncompleteInvoiceField(item.taxExemptionNote) &&
    isIncompleteInvoiceField(item.reverseChargeNote)
  ) {
    add("tax_explanation");
  }

  return [...missing];
}
