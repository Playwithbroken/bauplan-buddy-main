import { getInvoiceAmounts } from "@/domain/invoiceConditions";
import type { BankTransaction } from "@/domain/bankTransactions";
import type { WorkspaceItem } from "@/domain/workspace";

export type AutomaticBankMatchRule =
  | "invoice_reference"
  | "customer_and_amount";

export type AutomaticBankMatch = {
  invoice: WorkspaceItem;
  rule: AutomaticBankMatchRule;
};

function normalizeSearchText(value: string) {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase("de-DE")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function containsExactReference(source: string, reference: string) {
  const normalizedSource = source.normalize("NFKC").toLocaleLowerCase("de-DE");
  const normalizedReference = reference
    .normalize("NFKC")
    .toLocaleLowerCase("de-DE")
    .trim();
  if (!normalizedReference) return false;

  const escaped = normalizedReference.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(
    `(^|[^\\p{L}\\p{N}])${escaped}(?=$|[^\\p{L}\\p{N}])`,
    "u",
  ).test(normalizedSource);
}

function containsReferenceFragment(source: string, reference: string) {
  const normalizedSource = source.normalize("NFKC").toLocaleLowerCase("de-DE");
  const normalizedReference = reference
    .normalize("NFKC")
    .toLocaleLowerCase("de-DE")
    .trim();
  return Boolean(
    normalizedReference && normalizedSource.includes(normalizedReference),
  );
}

function parseLocalDate(value: string | undefined) {
  if (!value) return null;
  const isoMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const germanMatch = value.match(/^(\d{2})\.(\d{2})\.(\d{4})/);
  const parts = isoMatch
    ? [isoMatch[1], isoMatch[2], isoMatch[3]]
    : germanMatch
      ? [germanMatch[3], germanMatch[2], germanMatch[1]]
      : null;
  if (!parts) return null;

  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  const timestamp = Date.UTC(year, month - 1, day);
  const parsed = new Date(timestamp);
  return parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
    ? timestamp
    : null;
}

function hasPlausiblePaymentDate(
  transactionDate: string,
  invoice: WorkspaceItem,
) {
  const bookedAt = parseLocalDate(transactionDate);
  const issuedAt = parseLocalDate(invoice.date);
  if (bookedAt === null || issuedAt === null) return false;

  const day = 24 * 60 * 60 * 1000;
  const dueAt = parseLocalDate(invoice.dueDate) ?? issuedAt;
  return bookedAt >= issuedAt - 2 * day && bookedAt <= dueAt + 180 * day;
}

function getCustomerNames(
  invoice: WorkspaceItem,
  customers: WorkspaceItem[],
) {
  const customer = invoice.customerId
    ? customers.find((item) => item.id === invoice.customerId)
    : undefined;
  return [invoice.recipientName, customer?.title]
    .filter((value): value is string => Boolean(value?.trim()))
    .map(normalizeSearchText);
}

export function findAutomaticBankMatch(
  transaction: BankTransaction,
  invoices: WorkspaceItem[],
  customers: WorkspaceItem[] = [],
): AutomaticBankMatch | null {
  if (transaction.amount <= 0) return null;

  const candidates = invoices.filter((invoice) => {
    if (invoice.paidAt || invoice.correctionOfInvoiceId) return false;
    const amount = getInvoiceAmounts(invoice).grossAmount ?? invoice.amount;
    return (
      typeof amount === "number" &&
      amount > 0 &&
      Math.abs(transaction.amount - amount) < 0.01
    );
  });
  const source = `${transaction.name} ${transaction.purpose}`;
  const referenceMatches = candidates.filter((invoice) =>
    containsExactReference(source, invoice.invoiceNumber || invoice.id),
  );
  if (referenceMatches.length === 1) {
    return { invoice: referenceMatches[0], rule: "invoice_reference" };
  }
  if (referenceMatches.length > 1) return null;
  if (
    candidates.some((invoice) =>
      containsReferenceFragment(source, invoice.invoiceNumber || invoice.id),
    )
  ) {
    return null;
  }

  const partyName = normalizeSearchText(transaction.name);
  if (!partyName) return null;
  const customerMatches = candidates.filter(
    (invoice) =>
      hasPlausiblePaymentDate(transaction.date, invoice) &&
      getCustomerNames(invoice, customers).includes(partyName),
  );
  return customerMatches.length === 1
    ? { invoice: customerMatches[0], rule: "customer_and_amount" }
    : null;
}
