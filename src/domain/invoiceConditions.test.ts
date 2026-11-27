import {
  getInvoiceAmounts,
  getInvoiceDiscountDays,
  getInvoiceRequiredFieldCodes,
  isInvoiceOverdue,
  isValidIsoDate,
  localReverseChargeIssue,
} from "@/domain/invoiceConditions";
import { resolveVatCategoryCode, reverseChargeNotice } from "@/domain/eInvoiceReadiness";
import type { WorkspaceItem } from "@/domain/workspace";

function createInvoice(overrides: Partial<WorkspaceItem> = {}): WorkspaceItem {
  return {
    id: "RE-001",
    title: "Testrechnung",
    subtitle: "Lokaler Test",
    status: "Offen",
    date: "2026-07-10",
    amount: 100,
    taxRate: 19,
    paymentTermsDays: 14,
    discountPercent: 2,
    discountDays: 7,
    dueDate: "2026-07-24",
    ...overrides,
  };
}

describe("invoice conditions", () => {
  it("keeps other zero-tax cases separate and requires complete evidence for local reverse charge", () => {
    expect(localReverseChargeIssue(createInvoice({ taxRate: 0, taxExemptionNote: "Fiktiver anderer Steuerfall" }))).toBeUndefined();
    expect(resolveVatCategoryCode(0)).toBeUndefined();
    const legacy = createInvoice({ taxRate: 0, reverseChargeNote: reverseChargeNotice, supplierTaxId: "DE123456789" });
    expect(localReverseChargeIssue(legacy)).toMatch(/ausdrücklich bestätigen/);
    const confirmed = {
      ...legacy, recipientTaxId: "DE987654321",
      reverseChargeConfirmation: { evidence: "Beleg TEST-13B", confirmedAt: "2026-11-17T10:00:00.000Z" },
    };
    expect(localReverseChargeIssue(confirmed)).toBeUndefined();
    expect(getInvoiceAmounts(confirmed)).toMatchObject({ taxRate: 0, taxAmount: 0, netAmount: 100, grossAmount: 100 });
    expect(localReverseChargeIssue({ ...confirmed, recipientTaxId: "12345/67890" })).toMatch(/USt-IdNrn/);
    expect(localReverseChargeIssue({ ...confirmed, taxRate: 19 })).toMatch(/Steuersatz 0/);
    expect(localReverseChargeIssue({ ...confirmed, taxExemptionNote: "Abweichender Steuerhinweis" })).toMatch(/ausschließlich/);
  });

  it("calculates tax and discount amounts deterministically", () => {
    expect(getInvoiceAmounts(createInvoice())).toEqual({
      netAmount: 100,
      taxRate: 19,
      taxAmount: 19,
      grossAmount: 119,
      discountAmount: 2.38,
      payableWithDiscount: 116.62,
    });
  });

  it("uses commercial line items as the invoice net amount", () => {
    expect(
      getInvoiceAmounts(
        createInvoice({
          amount: undefined,
          lineItems: [
            {
              id: "POS-001",
              description: "Montage",
              quantity: 2,
              unitPrice: 125,
              unit: "Std",
            },
          ],
        }),
      ),
    ).toMatchObject({
      netAmount: 250,
      taxAmount: 47.5,
      grossAmount: 297.5,
    });
  });

  it("rejects a discount period that exceeds the payment term", () => {
    expect(getInvoiceDiscountDays(createInvoice({ discountDays: 15 }))).toBeNull();
  });

  it("recognizes only real ISO calendar dates and unpaid overdue invoices", () => {
    expect(isValidIsoDate("2026-02-29")).toBe(false);
    expect(isInvoiceOverdue(createInvoice({ dueDate: "2026-07-09" }), new Date("2026-07-10T12:00:00"))).toBe(true);
    expect(isInvoiceOverdue(createInvoice({ dueDate: "2026-07-09", paidAt: "2026-07-10" }), new Date("2026-07-10T12:00:00"))).toBe(false);
  });

  it("returns stable codes for missing invoice requirements", () => {
    expect(getInvoiceRequiredFieldCodes(createInvoice())).toEqual(
      expect.arrayContaining([
        "supplier_name",
        "supplier_address",
        "supplier_tax_id",
        "recipient_name",
        "recipient_address",
      ]),
    );
    expect(
      getInvoiceRequiredFieldCodes(
        createInvoice({
          supplierName: "Muster GmbH",
          supplierAddress: "Musterstrasse 1\n12345 Musterstadt",
          supplierTaxId: "DE123456789",
          recipientName: "Kunde GmbH",
          recipientAddress: "Kundenweg 2\n12345 Musterstadt",
          invoiceNumber: "RE-2026-001",
          serviceDate: "2026-07-10",
          serviceDescription: "Bauleistung",
          taxRate: 0,
          taxExemptionNote: "Steuerbefreit nach Vereinbarung",
        }),
      ),
    ).toEqual([]);
  });

  it("accepts line items as a complete net amount for required invoice fields", () => {
    expect(
      getInvoiceRequiredFieldCodes(
        createInvoice({
          amount: undefined,
          lineItems: [
            {
              id: "POS-001",
              description: "Rohbau",
              quantity: 1,
              unitPrice: 1000,
              unit: "Pauschal",
            },
          ],
          supplierName: "Muster GmbH",
          supplierAddress: "Musterstrasse 1\n12345 Musterstadt",
          supplierTaxId: "DE123456789",
          recipientName: "Kunde GmbH",
          recipientAddress: "Kundenweg 2\n12345 Musterstadt",
          invoiceNumber: "RE-2026-002",
          serviceDate: "2026-07-10",
          serviceDescription: "Bauleistung",
        }),
      ),
    ).toEqual([]);
  });
});
