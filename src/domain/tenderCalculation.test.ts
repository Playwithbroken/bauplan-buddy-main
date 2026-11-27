import {
  calculateTenderLineItem,
  calculateTenderSummary,
  buildTenderCalculationSnapshot,
  normalizeTenderCalculationRecipe,
  normalizeTenderCalculationSnapshot,
} from "@/domain/tenderCalculation";
import type { TenderLineItem } from "@/domain/tenderLv";

function createTenderItem(overrides: Partial<TenderLineItem> = {}): TenderLineItem {
  return {
    ordinal: "1.1.20",
    title: "Überladeplatz",
    description: "Freistehender Überladeplatz verzinkt",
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

describe("tender calculation", () => {
  it("calculates direct cost, surcharges, unit price and total price", () => {
    const result = calculateTenderLineItem(createTenderItem(), {
      materialCost: 1000,
      laborHours: 5,
      laborRate: 60,
      equipmentCost: 150,
      subcontractorCost: 250,
      overheadPercent: 10,
      riskPercent: 5,
      marginPercent: 12,
    });

    expect(result).toMatchObject({
      directCost: 1700,
      overheadAmount: 170,
      riskAmount: 93.5,
      marginAmount: 235.62,
      unitPrice: 2199.12,
      totalPrice: 6597.36,
      warnings: [],
    });
  });

  it("keeps optional positions outside the main net total", () => {
    const summary = calculateTenderSummary(
      [
        createTenderItem({ ordinal: "1.1.20", quantity: 3 }),
        createTenderItem({
          ordinal: "1.2.20",
          title: "Steckgeländer",
          quantity: 1,
          unit: "st",
          type: "optional",
        }),
      ],
      [
        { lineItemOrdinal: "1.1.20", materialCost: 1000 },
        { lineItemOrdinal: "1.2.20", materialCost: 500 },
      ],
    );

    expect(summary.netTotal).toBe(3000);
    expect(summary.optionalTotal).toBe(500);
    expect(summary.warnings).toContain(
      "1.2.20: Bedarfsposition wird nicht in die Hauptsumme gerechnet.",
    );
  });

  it("uses an explicit unit price without inventing cost components", () => {
    const result = calculateTenderLineItem(createTenderItem(), {
      explicitUnitPrice: 2199.12,
    });

    expect(result).toMatchObject({
      directCost: 0,
      overheadAmount: 0,
      riskAmount: 0,
      marginAmount: 0,
      explicitPriceApplied: true,
      unitPrice: 2199.12,
      totalPrice: 6597.36,
      warnings: [],
    });
  });

  it("captures one reproducible internal cost and contribution snapshot", () => {
    const snapshot = buildTenderCalculationSnapshot(
      [createTenderItem()],
      [{
        lineItemOrdinal: "1.1.20",
        materialCost: 1000,
        laborHours: 5,
        laborRate: 60,
        equipmentCost: 150,
        subcontractorCost: 250,
        overheadPercent: 10,
        riskPercent: 5,
        marginPercent: 12,
      }],
      "2026-08-10T15:00:00.000Z",
    );

    expect(snapshot).toMatchObject({
      capturedAt: "2026-08-10T15:00:00.000Z",
      directCostTotal: 5100,
      plannedCostTotal: 5890.5,
      salesTotal: 6597.36,
      contributionMargin: 706.86,
      contributionMarginPercent: 10.7,
      costBasisComplete: true,
    });
  });

  it("does not claim a contribution margin for an uncosted direct price", () => {
    const snapshot = buildTenderCalculationSnapshot(
      [createTenderItem()],
      [{ lineItemOrdinal: "1.1.20", explicitUnitPrice: 2199.12 }],
      "2026-08-10T15:00:00.000Z",
    );
    expect(snapshot).toMatchObject({
      salesTotal: 6597.36,
      contributionMargin: null,
      contributionMarginPercent: null,
      costBasisComplete: false,
    });
  });

  it("recalculates restored snapshots instead of trusting stored totals", () => {
    const normalized = normalizeTenderCalculationSnapshot({
      capturedAt: "2026-08-10T15:00:00.000Z",
      directCostTotal: 1,
      plannedCostTotal: 1,
      salesTotal: 999999,
      items: [{
        lineItemOrdinal: "1.1.20",
        title: "Überladeplatz",
        quantity: 3,
        unit: "to",
        recipe: { lineItemOrdinal: "falsch", materialCost: 1000 },
      }],
    });
    expect(normalized).toMatchObject({
      directCostTotal: 3000,
      plannedCostTotal: 3000,
      salesTotal: 3000,
      contributionMargin: 0,
    });
    expect(normalized?.items[0].recipe.lineItemOrdinal).toBe("1.1.20");
  });

  it("warns instead of guessing when quantity or calculation input is missing", () => {
    const result = calculateTenderLineItem(
      createTenderItem({ quantity: null, warnings: ["Menge wurde nicht sicher erkannt."] }),
      {},
    );

    expect(result).toMatchObject({
      quantity: 0,
      directCost: 0,
      totalPrice: 0,
    });
    expect(result.warnings).toEqual([
      "Menge wurde nicht sicher erkannt.",
      "Menge fehlt oder ist 0.",
      "Kein Kalkulationsansatz erfasst.",
    ]);
  });

  it("normalizes unsafe recipe values defensively", () => {
    expect(
      normalizeTenderCalculationRecipe({
        lineItemOrdinal: " 1.1.20 ",
        materialCost: -10,
        laborHours: Number.NaN,
        laborRate: 59.999,
        equipmentCost: 100.555,
        subcontractorCost: -1,
        overheadPercent: 999,
        riskPercent: -5,
        marginPercent: 7.777,
        explicitUnitPrice: 123.456,
      }),
    ).toEqual({
      lineItemOrdinal: "1.1.20",
      materialCost: 0,
      laborHours: 0,
      laborRate: 60,
      equipmentCost: 100.56,
      subcontractorCost: 0,
      overheadPercent: 500,
      riskPercent: 0,
      marginPercent: 7.78,
      explicitUnitPrice: 123.46,
    });
  });
});
