import {
  getQuoteAmounts,
  getQuotePaymentTermsDays,
} from "@/domain/quoteConditions";
import type { WorkspaceItem } from "@/domain/workspace";

function createQuote(overrides: Partial<WorkspaceItem> = {}): WorkspaceItem {
  return {
    id: "ANG-001",
    title: "Testangebot",
    subtitle: "Lokaler Test",
    status: "Entwurf",
    date: "2026-07-10",
    amount: 1000,
    discountPercent: 5,
    paymentTermsDays: 14,
    ...overrides,
  };
}

describe("quote conditions", () => {
  it("calculates a quote discount from the local amount", () => {
    expect(getQuoteAmounts(createQuote())).toEqual({
      baseAmount: 1000,
      discountPercent: 5,
      discountAmount: 50,
      amountAfterDiscount: 950,
    });
  });

  it("uses safe defaults for invalid quote conditions", () => {
    expect(getQuoteAmounts(createQuote({ discountPercent: 101 }))).toMatchObject({
      discountPercent: 0,
      discountAmount: null,
      amountAfterDiscount: 1000,
    });
    expect(getQuotePaymentTermsDays(createQuote({ paymentTermsDays: 366 }))).toBeNull();
  });
});
