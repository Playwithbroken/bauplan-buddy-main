import type { TenderLineItem } from "@/domain/tenderLv";
import { createTenderExperienceRecord } from "@/domain/tenderLearning";
import {
  buildTenderImportSession,
  getExplicitTenderRecipeOrdinals,
} from "@/domain/tenderImportSession";

const lvText = `
Projekt : 10756 Laar - Logistikzentrum Borghese
LV : 460060 Stahlbauarbeiten - konstruktiv
1 . Stahlbau
1.1 . Ueberladeplatz
1.1.10 . Stahlbau Ueberladeplatz
Ausfuehrung verzinkt
................ 3,000 to
1.1.20 . Bedarfsposition Steckgelaender
Nur Einh .- Pr .
................ 1,000 St
`;

function sourceItem(overrides: Partial<TenderLineItem> = {}): TenderLineItem {
  return {
    ordinal: "9.1.10",
    title: "Stahlbau Ueberladeplatz",
    description: "Ausfuehrung verzinkt",
    quantity: 2,
    unit: "to",
    unitPrice: null,
    totalPrice: null,
    type: "normal",
    confidence: "high",
    warnings: [],
    ...overrides,
  };
}

describe("tender import session", () => {
  it("builds a controlled quote draft from LV text and explicit recipes", () => {
    const session = buildTenderImportSession({
      sourceText: lvText,
      recipes: [
        {
          lineItemOrdinal: "1.1.10",
          materialCost: 1000,
          laborHours: 5,
          laborRate: 60,
          equipmentCost: 150,
          subcontractorCost: 250,
          overheadPercent: 10,
          riskPercent: 5,
          marginPercent: 12,
        },
      ],
    });

    expect(session.parseResult.document.projectNumber).toBe("10756");
    expect(session.quoteDraft).toMatchObject({
      title: "Angebot Stahlbauarbeiten - konstruktiv",
      amount: 6597.36,
    });
    expect(session.quoteDraft.lineItems).toEqual([
      {
        id: "LV-001",
        description: "1.1.10 Stahlbau Ueberladeplatz",
        quantity: 3,
        unitPrice: 2199.12,
        unit: "to",
      },
    ]);
    expect(session.warnings).toContain("1.1.20: Kalkulationsansatz fehlt.");
  });

  it("collects experience suggestions without applying them by default", () => {
    const record = createTenderExperienceRecord({
      id: "exp-1",
      sourceProjectName: "Goldbeck Referenz",
      lineItem: sourceItem(),
      acceptedAt: "2026-07-12T12:00:00.000Z",
      recipe: {
        materialCost: 1000,
        laborHours: 5,
        laborRate: 60,
        equipmentCost: 150,
        subcontractorCost: 250,
        overheadPercent: 10,
        riskPercent: 5,
        marginPercent: 12,
      },
    });

    const session = buildTenderImportSession({
      sourceText: lvText,
      experienceRecords: [record],
    });

    expect(session.suggestionsByOrdinal["1.1.10"][0]).toMatchObject({
      sourceRecordId: "exp-1",
      sourceProjectName: "Goldbeck Referenz",
    });
    expect(session.appliedRecipes).toEqual([]);
    expect(session.quoteDraft.amount).toBe(0);
    expect(session.warnings).toContain(
      "Erfahrungswerte wurden gefunden, aber noch nicht automatisch angewendet.",
    );
  });

  it("does not blindly apply a single suggestion even when automation is requested", () => {
    const record = createTenderExperienceRecord({
      id: "exp-1",
      sourceProjectName: "Goldbeck Referenz",
      lineItem: sourceItem(),
      acceptedAt: "2026-07-12T12:00:00.000Z",
      recipe: {
        materialCost: 1000,
        laborHours: 5,
        laborRate: 60,
        equipmentCost: 150,
        subcontractorCost: 250,
        overheadPercent: 10,
        riskPercent: 5,
        marginPercent: 12,
      },
    });

    const session = buildTenderImportSession({
      sourceText: lvText,
      experienceRecords: [record],
      applySuggestedRecipes: true,
    });

    expect(session.appliedRecipes).toEqual([]);
    expect(session.quoteDraft.amount).toBe(0);
    expect(session.warnings.join(" ")).toContain("Referenzmenge fehlt oder weicht ab");
  });

  it("reports explicit recipe ordinals for UI review", () => {
    expect(
      getExplicitTenderRecipeOrdinals([
        { lineItemOrdinal: " 1.1.10 ", materialCost: 1 },
        { materialCost: 2 },
      ]),
    ).toEqual(["1.1.10"]);
  });

  it("applies reviewed position corrections before calculation and quote creation", () => {
    const session = buildTenderImportSession({
      sourceText: lvText,
      lineItemCorrections: {
        "1.1.10": {
          title: "Korrigierter Überladeplatz",
          quantity: 4.5,
          unit: "ST",
          type: "normal",
        },
        "1.1.20": {
          type: "note",
          quantity: null,
        },
      },
      recipes: [
        {
          lineItemOrdinal: "1.1.10",
          explicitUnitPrice: 100,
        },
      ],
    });

    expect(session.correctedOrdinals).toEqual(["1.1.10", "1.1.20"]);
    expect(session.parseResult.document.items[0]).toMatchObject({
      title: "Korrigierter Überladeplatz",
      quantity: 4.5,
      unit: "st",
      type: "normal",
    });
    expect(session.quoteDraft).toMatchObject({
      amount: 450,
      lineItems: [
        {
          description: "1.1.10 Korrigierter Überladeplatz",
          quantity: 4.5,
          unitPrice: 100,
          unit: "st",
        },
      ],
    });
    expect(session.warnings).not.toContain("1.1.20: Kalkulationsansatz fehlt.");
  });
});
