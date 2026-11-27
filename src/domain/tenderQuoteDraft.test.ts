import { calculateTenderSummary } from "@/domain/tenderCalculation";
import {
  createCommercialLineItemsFromTenderSummary,
  createTenderQuoteDraft,
} from "@/domain/tenderQuoteDraft";
import type { TenderDocument, TenderLineItem } from "@/domain/tenderLv";

function item(overrides: Partial<TenderLineItem> = {}): TenderLineItem {
  return {
    ordinal: "1.1.20",
    title: "Ueberladeplatz",
    description: "Freistehender Ueberladeplatz verzinkt",
    quantity: 3,
    unit: "to",
    unitPrice: null,
    totalPrice: null,
    type: "normal",
    confidence: "high",
    warnings: [],
    ...overrides,
  };
}

describe("tender quote draft", () => {
  it("converts calculated LV positions into commercial offer line items", () => {
    const items = [item()];
    const summary = calculateTenderSummary(items, [
      {
        lineItemOrdinal: "1.1.20",
        materialCost: 1000,
        laborHours: 5,
        laborRate: 60,
        equipmentCost: 150,
        subcontractorCost: 250,
        overheadPercent: 10,
        riskPercent: 5,
        marginPercent: 12,
      },
    ]);

    expect(createCommercialLineItemsFromTenderSummary(items, summary)).toEqual([
      {
        id: "LV-001",
        description: "1.1.20 Ueberladeplatz",
        quantity: 3,
        unitPrice: 2199.12,
        unit: "to",
      },
    ]);
  });

  it("keeps optional positions outside the default quote draft", () => {
    const items = [
      item({ ordinal: "1.1.20", quantity: 3 }),
      item({
        ordinal: "1.2.10",
        title: "Steckgelaender",
        quantity: 1,
        unit: "st",
        type: "optional",
      }),
    ];
    const summary = calculateTenderSummary(items, [
      { lineItemOrdinal: "1.1.20", materialCost: 1000 },
      { lineItemOrdinal: "1.2.10", materialCost: 500 },
    ]);

    expect(createCommercialLineItemsFromTenderSummary(items, summary)).toHaveLength(1);
    expect(
      createCommercialLineItemsFromTenderSummary(items, summary, {
        includeOptional: true,
      }),
    ).toHaveLength(2);
  });

  it("creates a deterministic quote draft with project context and warnings", () => {
    const document: TenderDocument = {
      projectNumber: "10756",
      projectName: "Laar - Logistikzentrum Borghese",
      lvNumber: "460060",
      lvName: "Stahlbauarbeiten - konstruktiv",
      sections: [],
      items: [item({ quantity: 2, warnings: ["Hinweis aus Import"] })],
    };
    const summary = calculateTenderSummary(document.items, [
      { lineItemOrdinal: "1.1.20", materialCost: 1000 },
    ]);

    expect(createTenderQuoteDraft(document, summary)).toMatchObject({
      title: "Angebot Stahlbauarbeiten - konstruktiv",
      subtitle: "Aus LV 460060 - Laar - Logistikzentrum Borghese",
      amount: 2000,
      warnings: ["1.1.20: Hinweis aus Import"],
    });
  });
});
