import { findAutomaticBankMatch } from "@/domain/bankMatching";
import type { BankTransaction } from "@/domain/bankTransactions";
import type { WorkspaceItem } from "@/domain/workspace";

function transaction(
  overrides: Partial<BankTransaction> = {},
): BankTransaction {
  return {
    id: "BNK-1",
    date: "2026-07-10",
    name: "Mueller Metallbau GmbH",
    purpose: "Zahlung RE-001",
    amount: 1190,
    currency: "EUR",
    importedAt: "2026-07-10T12:00:00.000Z",
    ...overrides,
  };
}

function invoice(overrides: Partial<WorkspaceItem> = {}): WorkspaceItem {
  return {
    id: "INV-1",
    title: "Metallbauarbeiten",
    subtitle: "Mueller Metallbau GmbH",
    status: "Offen",
    amount: 1000,
    date: "2026-07-01",
    invoiceNumber: "RE-001",
    taxRate: 19,
    dueDate: "2026-07-15",
    recipientName: "Mueller Metallbau GmbH",
    ...overrides,
  };
}

describe("automatic bank matching", () => {
  it("matches an incoming payment by exact invoice reference and amount", () => {
    expect(findAutomaticBankMatch(transaction(), [invoice()])).toMatchObject({
      invoice: { id: "INV-1" },
      rule: "invoice_reference",
    });
  });

  it("never assigns outgoing transactions or already paid invoices", () => {
    expect(
      findAutomaticBankMatch(transaction({ amount: -1190 }), [invoice()]),
    ).toBeNull();
    expect(
      findAutomaticBankMatch(transaction(), [
        invoice({ paidAt: "2026-07-09T10:00:00.000Z" }),
      ]),
    ).toBeNull();
  });

  it("rejects partial invoice references", () => {
    expect(
      findAutomaticBankMatch(transaction({ purpose: "Zahlung RE-0010" }), [
        invoice(),
      ]),
    ).toBeNull();
  });

  it("uses an exact customer and amount only for one plausible candidate", () => {
    const customer = invoice({
      id: "KND-1",
      title: "Mueller Metallbau GmbH",
      amount: undefined,
      invoiceNumber: undefined,
      taxRate: undefined,
    });
    const openInvoice = invoice({
      customerId: "KND-1",
      recipientName: undefined,
    });
    expect(
      findAutomaticBankMatch(
        transaction({ purpose: "Abschlag ohne Referenz" }),
        [openInvoice],
        [customer],
      ),
    ).toMatchObject({
      invoice: { id: "INV-1" },
      rule: "customer_and_amount",
    });

    expect(
      findAutomaticBankMatch(
        transaction({ purpose: "Abschlag ohne Referenz" }),
        [openInvoice, invoice({ id: "INV-2", invoiceNumber: "RE-002" })],
        [customer],
      ),
    ).toBeNull();
  });

  it("does not infer customer matches from implausible dates", () => {
    expect(
      findAutomaticBankMatch(
        transaction({ purpose: "", date: "2025-01-01" }),
        [invoice()],
      ),
    ).toBeNull();
    expect(
      findAutomaticBankMatch(
        transaction({ purpose: "", date: "kein Datum" }),
        [invoice()],
      ),
    ).toBeNull();
  });
});
