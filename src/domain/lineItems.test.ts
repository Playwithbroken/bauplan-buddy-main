import {
  formatEuroAmount,
  formatCommercialLineItem,
  getCommercialLineItemsNetAmount,
  parseCommercialLineItemsText,
  serializeCommercialLineItems,
} from "@/domain/lineItems";

describe("local euro display", () => {
  it.each([
    [0, "0,00 €"], [12, "12,00 €"], [12.5, "12,50 €"], [0.01, "0,01 €"],
    [1250.5, "1.250,50 €"], [123456.78, "123.456,78 €"], [-1250.5, "-1.250,50 €"],
    [185.5678, "185,57 €"], [1.005, "1,01 €"], [2.675, "2,68 €"], [-1.005, "-1,01 €"],
    [1000000000000.25, "1.000.000.000.000,25 €"],
  ])("displays %s as %s without losing cents or adding quantity units", (value, expected) => {
    expect(formatEuroAmount(value as number)?.replace(/\u00a0/gu, " ")).toBe(expected);
  });

  it.each([undefined, NaN, Infinity, -Infinity, null, "12,50"])("does not invent money for an unavailable or invalid value (%s)", value => {
    expect(formatEuroAmount(value as number | undefined)).toBeNull();
  });

  it("does not feed presentation rounding back into values or line item serialization", () => {
    const item = Object.freeze({ id: "PRECISION", description: "Material", quantity: 2.5, unitPrice: 185.5678, unit: "m" });
    const before = serializeCommercialLineItems([item]);
    expect(formatEuroAmount(item.unitPrice)?.replace(/\u00a0/gu, " ")).toBe("185,57 €");
    expect(item.unitPrice).toBe(185.5678);
    expect(serializeCommercialLineItems([item])).toBe(before);
    expect(formatCommercialLineItem(item)).toBe("Material - 2,5 m x 185,57 EUR");
  });
});

describe("commercial line items", () => {
  it("parses local line item text and calculates a deterministic net amount", () => {
    const parsed = parseCommercialLineItemsText(
      "Montage; 2; 1250,50; Std\nMaterial; 1; 300",
    );

    expect(parsed.errors).toEqual([]);
    expect(getCommercialLineItemsNetAmount({ lineItems: parsed.items } as never)).toBe(
      2801,
    );
  });

  it("falls back to the legacy amount when no line items exist", () => {
    expect(getCommercialLineItemsNetAmount({ amount: 99 } as never)).toBe(99);
  });

  it("serializes line items back to the editable text format", () => {
    const parsed = parseCommercialLineItemsText("Bauleitung; 3; 80; Std");

    expect(serializeCommercialLineItems(parsed.items)).toBe("Bauleitung; 3; 80; Std");
  });

  it("formats visible line items with German decimal separators", () => {
    const parsed = parseCommercialLineItemsText("Montage; 2,5; 1250,5; Std");

    expect(formatCommercialLineItem(parsed.items[0])).toBe(
      "Montage - 2,5 Std x 1.250,50 EUR",
    );
  });

  it("reports invalid rows without accepting broken amounts", () => {
    const parsed = parseCommercialLineItemsText("Montage; falsch; 100");

    expect(parsed.items).toEqual([]);
    expect(parsed.errors[0]).toContain("Position 1");
  });
});
