import { calculateTenderLineItem } from "@/domain/tenderCalculation";
import {
  buildBulkTenderTemplateApplication,
  buildTenderSearchTokens,
  createTenderExperienceRecord,
  createTenderSuggestionAdoption,
  getTenderRecipeTemplateId,
  listTenderRecipeTemplates,
  normalizeTenderExperienceRecord,
  normalizeTenderSuggestionAdoptions,
  reconcileCompanyArchiveExperienceRecords,
  scoreTenderExperience,
  suggestTenderCalculationRecipes,
  updateTenderRecipeTemplate,
} from "@/domain/tenderLearning";
import type { TenderLineItem } from "@/domain/tenderLv";

function item(overrides: Partial<TenderLineItem>): TenderLineItem {
  return {
    ordinal: "1.1.10",
    title: "Industriegelaender Stahlbuehne",
    description: "Liefern und montieren von feuerverzinktem Gelaender",
    quantity: 20,
    unit: "m",
    unitPrice: null,
    totalPrice: null,
    type: "normal",
    confidence: "high",
    warnings: [],
    ...overrides,
  };
}

describe("tenderLearning", () => {
  it("builds stable German search tokens", () => {
    expect(
      buildTenderSearchTokens(
        item({
          title: "Geländer für Stahlbühne",
          description: "Liefern und montieren",
        }),
      ),
    ).toEqual(expect.arrayContaining(["gelaender", "stahlbuehne", "liefern"]));
  });

  it("creates reusable experience records from accepted calculations", () => {
    const source = item({ ordinal: "2.3.40", title: "Rammschutz aus Stahl" });

    const record = createTenderExperienceRecord({
      id: "exp-1",
      sourceProjectName: "Logistikzentrum Laar",
      lineItem: source,
      acceptedAt: "2026-07-12T10:00:00.000Z",
      recipe: {
        materialCost: 45,
        laborHours: 0.5,
        laborRate: 62,
        equipmentCost: 8,
        subcontractorCost: 0,
        overheadPercent: 12,
        riskPercent: 4,
        marginPercent: 9,
      },
    });

    expect(record.recipe.lineItemOrdinal).toBe("2.3.40");
    expect(record.kind).toBe("experience");
    expect(record.recipe.laborRate).toBe(62);
  });

  it("uses one stable record id when a calculation template is updated", () => {
    const source = item({
      title: "Rammschutz aus Stahl",
      description: "Liefern und montieren, feuerverzinkt",
      unit: "st",
    });

    expect(getTenderRecipeTemplateId(source)).toBe(
      getTenderRecipeTemplateId({ ...source, quantity: 99 } as TenderLineItem),
    );
    expect(getTenderRecipeTemplateId(source)).toMatch(
      /^template-rammschutz-stahl-liefern-montieren-feuerverzinkt-st-normal$/,
    );
  });

  it("returns saved templates through the existing suggestion flow", () => {
    const target = item({ title: "Industriegelaender Stahlbuehne", unit: "m" });
    const template = createTenderExperienceRecord({
      id: getTenderRecipeTemplateId(target),
      kind: "template",
      templateName: "Industriegeländer Standard",
      trade: "Stahlbau",
      lineItem: target,
      acceptedAt: "2026-07-13T12:00:00.000Z",
      recipe: { materialCost: 75, laborHours: 1, laborRate: 60 },
    });

    expect(suggestTenderCalculationRecipes(target, [template])[0]).toMatchObject({
      source: "template",
      templateName: "Industriegeländer Standard",
      trade: "Stahlbau",
      recipe: { lineItemOrdinal: "1.1.10", materialCost: 75 },
    });
    expect(normalizeTenderExperienceRecord(template)?.kind).toBe("template");
  });

  it("lists and updates templates without changing normal experiences", () => {
    const source = item({ title: "Rammschutz Stahl", unit: "st" });
    const experience = createTenderExperienceRecord({
      id: "experience-1",
      lineItem: source,
      recipe: { materialCost: 40 },
      acceptedAt: "2026-07-12T10:00:00.000Z",
    });
    const template = createTenderExperienceRecord({
      id: "template-1",
      kind: "template",
      templateName: "Rammschutz Standard",
      lineItem: source,
      recipe: { materialCost: 50 },
      acceptedAt: "2026-07-13T10:00:00.000Z",
    });

    expect(listTenderRecipeTemplates([experience, { broken: true }, template])).toEqual([
      template,
    ]);
    expect(
      updateTenderRecipeTemplate(template, {
        templateName: "Rammschutz Schwerlast",
        trade: "Stahlbau",
        recipe: { materialCost: 65, laborHours: 0.5, laborRate: 60 },
        updatedAt: "2026-07-13T12:00:00.000Z",
      }),
    ).toMatchObject({
      id: "template-1",
      kind: "template",
      templateName: "Rammschutz Schwerlast",
      trade: "Stahlbau",
      acceptedAt: "2026-07-13T12:00:00.000Z",
      recipe: { materialCost: 65, laborHours: 0.5, laborRate: 60 },
    });
    expect(
      updateTenderRecipeTemplate(experience, {
        templateName: "Nicht erlaubt",
        recipe: {},
        updatedAt: "2026-07-13T12:00:00.000Z",
      }),
    ).toBeNull();
  });

  it("suggests similar accepted recipes and applies them to the target ordinal", () => {
    const target = item({
      ordinal: "1.1.20",
      title: "Industriegelaender Stahlbuehne",
      description: "Stahlgelaender liefern und montieren",
      quantity: 43,
      unit: "m",
    });
    const records = [
      createTenderExperienceRecord({
        id: "old-1",
        sourceProjectName: "Goldbeck Halle A",
        sourceCustomerName: "Goldbeck",
        lineItem: item({
          ordinal: "4.2.10",
          title: "Industriegelaender Stahlbuehne",
          description: "Stahlgelaender liefern und montieren",
          unit: "m",
        }),
        acceptedAt: "2026-04-01T08:00:00.000Z",
        recipe: {
          materialCost: 80,
          laborHours: 1.25,
          laborRate: 60,
          equipmentCost: 10,
          subcontractorCost: 0,
          overheadPercent: 15,
          riskPercent: 5,
          marginPercent: 10,
        },
      }),
    ];

    // This fixture verifies a current price. Its confidence must not depend on the test runner's calendar date.
    const suggestions = suggestTenderCalculationRecipes(target, records, 3, new Date("2026-07-18T00:00:00.000Z"));

    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]).toMatchObject({
      sourceRecordId: "old-1",
      sourceProjectName: "Goldbeck Halle A",
      confidence: "high",
      freshness: "current",
    });
    expect(suggestions[0].recipe.lineItemOrdinal).toBe("1.1.20");
    expect(calculateTenderLineItem(target, suggestions[0].recipe).totalPrice).toBe(
      9423.88,
    );
  });

  it("ignores weak matches instead of inventing prices", () => {
    const target = item({
      title: "Stahlbuehne liefern und montieren",
      description: "Tragkonstruktion mit Stuetzen",
      unit: "to",
    });
    const unrelated = createTenderExperienceRecord({
      id: "old-2",
      lineItem: item({
        ordinal: "7.1.10",
        title: "Innenputz herstellen",
        description: "Wandflaechen im Innenbereich",
        unit: "m2",
      }),
      acceptedAt: "2026-01-01T00:00:00.000Z",
      recipe: {
        materialCost: 10,
        laborHours: 0.1,
        laborRate: 50,
        equipmentCost: 0,
        subcontractorCost: 0,
        overheadPercent: 10,
        riskPercent: 2,
        marginPercent: 5,
      },
    });

    expect(scoreTenderExperience(target, unrelated)).toBeLessThan(30);
    expect(suggestTenderCalculationRecipes(target, [unrelated])).toEqual([]);
  });

  it("rejects experience suggestions with a different unit or position type", () => {
    const target = item({
      title: "Industriegelaender Stahlbuehne",
      unit: "m",
      type: "normal",
    });
    const wrongUnit = createTenderExperienceRecord({
      id: "wrong-unit",
      lineItem: item({
        title: "Industriegelaender Stahlbuehne",
        unit: "St",
      }),
      acceptedAt: "2026-07-01T00:00:00.000Z",
      recipe: { materialCost: 80 },
    });
    const wrongType = createTenderExperienceRecord({
      id: "wrong-type",
      lineItem: item({
        title: "Industriegelaender Stahlbuehne",
        unit: "m",
        type: "optional",
      }),
      acceptedAt: "2026-07-01T00:00:00.000Z",
      recipe: { materialCost: 80 },
    });

    expect(scoreTenderExperience(target, wrongUnit)).toBe(0);
    expect(scoreTenderExperience(target, wrongType)).toBe(0);
    expect(
      suggestTenderCalculationRecipes(target, [wrongUnit, wrongType]),
    ).toEqual([]);
  });

  it("requires a shared technical term beyond generic work wording", () => {
    const target = item({
      title: "Gelaender",
      description: "Liefern und montieren",
      unit: "m",
    });
    const unrelated = createTenderExperienceRecord({
      id: "generic-only",
      lineItem: item({
        title: "Attikaabdeckung",
        description: "Liefern und montieren",
        unit: "m",
      }),
      acceptedAt: "2026-07-01T00:00:00.000Z",
      recipe: { materialCost: 80 },
    });

    expect(scoreTenderExperience(target, unrelated)).toBe(0);
    expect(suggestTenderCalculationRecipes(target, [unrelated])).toEqual([]);
  });

  it("matches German umlauts against ascii LV spellings", () => {
    const target = item({
      title: "Geländer für Stahlbühne",
      description: "Außengeländer feuerverzinkt",
      unit: "m",
    });
    const source = createTenderExperienceRecord({
      id: "umlaut-source",
      lineItem: item({
        title: "Gelaender fuer Stahlbuehne",
        description: "Aussengelaender feuerverzinkt",
        unit: "m",
      }),
      acceptedAt: "2026-07-18T00:00:00.000Z",
      recipe: { materialCost: 80 },
    });

    expect(buildTenderSearchTokens(target)).toEqual(
      expect.arrayContaining(["gelaender", "stahlbuehne", "aussengelaender"]),
    );
    expect(scoreTenderExperience(target, source)).toBeGreaterThanOrEqual(80);
    expect(suggestTenderCalculationRecipes(target, [source])).toHaveLength(1);
  });

  it("marks aging and stale price experience without hiding its source", () => {
    const target = item({ title: "Industriegelaender Stahlbuehne", unit: "m" });
    const source = createTenderExperienceRecord({
      id: "dated-price",
      sourceProjectName: "Logistikhalle Nord",
      lineItem: target,
      acceptedAt: "2025-07-01T00:00:00.000Z",
      recipe: { materialCost: 80, laborHours: 1, laborRate: 60 },
    });

    const [aging] = suggestTenderCalculationRecipes(
      target,
      [source],
      3,
      new Date("2026-04-01T00:00:00.000Z"),
    );
    const [stale] = suggestTenderCalculationRecipes(
      target,
      [source],
      3,
      new Date("2026-07-18T00:00:00.000Z"),
    );

    expect(aging).toMatchObject({
      freshness: "aging",
      confidence: "medium",
      sourceAcceptedAt: source.acceptedAt,
    });
    expect(aging.priceAgeDays).toBeGreaterThan(180);
    expect(stale).toMatchObject({
      freshness: "stale",
      confidence: "low",
      sourceProjectName: "Logistikhalle Nord",
    });
    expect(stale.priceAgeDays).toBeGreaterThan(365);
    expect(stale.reason).toContain(`Preisstand ${stale.priceAgeDays} Tage alt`);
  });

  it("rejects experience records with an invalid price date", () => {
    expect(
      normalizeTenderExperienceRecord({
        id: "invalid-date",
        acceptedAt: "kein-datum",
        lineItem: item({}),
        recipe: { lineItemOrdinal: "1.1.10", materialCost: 80 },
      }),
    ).toBeNull();
  });

  it("flags a unit-price outlier against at least three comparable sources", () => {
    const target = item({ title: "Industriegelaender Stahlbuehne", unit: "m" });
    const createSource = (id: string, materialCost: number, acceptedAt: string) =>
      createTenderExperienceRecord({
        id,
        sourceProjectName: id,
        lineItem: target,
        acceptedAt,
        recipe: { materialCost },
      });
    const suggestions = suggestTenderCalculationRecipes(
      target,
      [
        createSource("normal-80", 80, "2026-07-15T00:00:00.000Z"),
        createSource("normal-82", 82, "2026-07-16T00:00:00.000Z"),
        createSource("outlier-300", 300, "2026-07-17T00:00:00.000Z"),
      ],
      3,
      new Date("2026-07-18T00:00:00.000Z"),
    );

    expect(suggestions).toHaveLength(3);
    expect(suggestions[0]).toMatchObject({
      sourceRecordId: "outlier-300",
      suggestedUnitPrice: 300,
      comparisonMedianUnitPrice: 82,
      comparisonSourceCount: 3,
      priceAssessment: "outlier",
      confidence: "low",
    });
    expect(suggestions[0].priceDeviationPercent).toBeGreaterThan(35);
    expect(suggestions[0].reason).toContain("Preisabweichung");
    expect(suggestions[1]).toMatchObject({
      priceAssessment: "within-range",
      comparisonSourceCount: 3,
    });
  });

  it("normalizes imported experience records defensively", () => {
    const normalized = normalizeTenderExperienceRecord({
      id: " imported ",
      acceptedAt: "2026-07-12T11:00:00.000Z",
      lineItem: {
        ordinal: "9.1.10",
        title: "Treppengelaender",
        description: "Montage",
        unit: "m",
        type: "unknown",
      },
      recipe: {
        lineItemOrdinal: "9.1.10",
        materialCost: -20,
        laborHours: 1,
        laborRate: 55,
        equipmentCost: 0,
        subcontractorCost: 0,
        overheadPercent: 999,
        riskPercent: 3,
        marginPercent: 8,
      },
    });

    expect(normalized).not.toBeNull();
    expect(normalized?.id).toBe("imported");
    expect(normalized?.lineItem.type).toBe("normal");
    expect(normalized?.recipe.materialCost).toBe(0);
    expect(normalized?.recipe.overheadPercent).toBe(500);
  });

  it("applies one template only to selected positions with matching unit and type", () => {
    const template = createTenderExperienceRecord({
      id: "template-gelaender",
      kind: "template",
      templateName: "Geländer Standard",
      lineItem: item({ ordinal: "template", unit: "m", type: "normal" }),
      acceptedAt: "2026-07-14T08:00:00.000Z",
      recipe: {
        lineItemOrdinal: "template",
        materialCost: 80,
        laborHours: 1,
        laborRate: 60,
        overheadPercent: 10,
        riskPercent: 2,
        marginPercent: 8,
      },
    });
    const result = buildBulkTenderTemplateApplication(
      [
        item({ ordinal: "1.1.10", unit: "m" }),
        item({ ordinal: "1.1.20", unit: "St" }),
        item({ ordinal: "1.1.30", unit: "m", type: "optional" }),
        item({ ordinal: "1.1.40", unit: "m", type: "note" }),
      ],
      ["1.1.10", "1.1.20", "1.1.30", "1.1.40"],
      template,
    );

    expect(result?.recipes).toEqual([
      expect.objectContaining({
        lineItemOrdinal: "1.1.10",
        materialCost: 80,
        laborHours: 1,
        laborRate: 60,
      }),
    ]);
    expect(result?.skipped).toEqual([
      { ordinal: "1.1.20", reason: "unit" },
      { ordinal: "1.1.30", reason: "type" },
      { ordinal: "1.1.40", reason: "note" },
    ]);
  });

  it("rejects invalid or non-template records for bulk application", () => {
    expect(buildBulkTenderTemplateApplication([item({})], ["1.1.10"], {})).toBeNull();
    const experience = createTenderExperienceRecord({
      id: "experience-1",
      lineItem: item({}),
      acceptedAt: "2026-07-14T08:00:00.000Z",
      recipe: { lineItemOrdinal: "1.1.10", explicitUnitPrice: 100 },
    });
    expect(
      buildBulkTenderTemplateApplication([item({})], ["1.1.10"], experience),
    ).toBeNull();
  });

  it("rejects incomplete imported records", () => {
    expect(
      normalizeTenderExperienceRecord({
        id: "missing-title",
        acceptedAt: "2026-07-12T11:00:00.000Z",
        lineItem: { ordinal: "1.1.10" },
        recipe: {},
      }),
    ).toBeNull();
  });

  it("removes only orphaned company-archive experiences", () => {
    const activeArchive = createTenderExperienceRecord({
      id: "archive-experience-active",
      sourceProjectId: "archive-review-1",
      lineItem: item({}),
      acceptedAt: "2026-08-10T12:00:00.000Z",
      recipe: { explicitUnitPrice: 125.5 },
    });
    const orphanedArchive = createTenderExperienceRecord({
      id: "archive-experience-orphaned",
      sourceProjectId: "archive-review-deleted",
      lineItem: item({ ordinal: "1.1.20" }),
      acceptedAt: "2026-08-09T12:00:00.000Z",
      recipe: { explicitUnitPrice: 130 },
    });
    const projectExperience = createTenderExperienceRecord({
      id: "project-experience-1",
      lineItem: item({ ordinal: "1.1.30" }),
      acceptedAt: "2026-08-08T12:00:00.000Z",
      recipe: { explicitUnitPrice: 140 },
    });
    const template = createTenderExperienceRecord({
      id: "template-gelaender",
      kind: "template",
      templateName: "Geländer",
      lineItem: item({ ordinal: "template" }),
      acceptedAt: "2026-08-07T12:00:00.000Z",
      recipe: { explicitUnitPrice: 150 },
    });

    expect(
      reconcileCompanyArchiveExperienceRecords(
        [activeArchive, orphanedArchive, projectExperience, template],
        [activeArchive.id],
      ),
    ).toEqual([activeArchive, projectExperience, template]);
  });

  it("keeps company-archive provenance in suggestions and adoption snapshots", () => {
    const target = item({ title: "Industriegelaender Stahlbuehne", unit: "m" });
    const archiveRecord = createTenderExperienceRecord({
      id: "archive-experience-approved-1",
      sourceProjectName: "Goldbeck / Halle Nord",
      lineItem: target,
      acceptedAt: "2026-08-10T12:00:00.000Z",
      recipe: { explicitUnitPrice: 125.5 },
    });
    const [suggestion] = suggestTenderCalculationRecipes(
      target,
      [archiveRecord],
      3,
      new Date("2026-08-10T14:00:00.000Z"),
    );

    expect(archiveRecord.origin).toBe("company-archive");
    expect(suggestion).toMatchObject({
      origin: "company-archive",
      sourceRecordId: archiveRecord.id,
      sourceProjectName: "Goldbeck / Halle Nord",
      suggestedUnitPrice: 125.5,
    });
    expect(
      createTenderSuggestionAdoption(
        target.ordinal,
        suggestion,
        "2026-08-10T14:05:00.000Z",
      ),
    ).toMatchObject({
      lineItemOrdinal: target.ordinal,
      origin: "company-archive",
      sourceRecordId: archiveRecord.id,
      sourceAcceptedAt: archiveRecord.acceptedAt,
      suggestedUnitPrice: 125.5,
      appliedAt: "2026-08-10T14:05:00.000Z",
    });
  });

  it("normalizes adoption snapshots defensively and drops manipulated entries", () => {
    const valid = {
      lineItemOrdinal: " 1.1.10 ",
      sourceRecordId: "archive-experience-approved-1",
      sourceProjectName: " Goldbeck / Halle Nord ",
      sourceAcceptedAt: "2026-08-10T12:00:00.000Z",
      suggestedUnitPrice: 125.555,
      appliedAt: "2026-08-10T14:05:00.000Z",
    };

    expect(
      normalizeTenderSuggestionAdoptions([
        valid,
        { ...valid, lineItemOrdinal: "2.1.10", suggestedUnitPrice: -1 },
        { ...valid, lineItemOrdinal: "3.1.10", appliedAt: "ungueltig" },
      ]),
    ).toEqual([
      expect.objectContaining({
        lineItemOrdinal: "1.1.10",
        origin: "company-archive",
        sourceProjectName: "Goldbeck / Halle Nord",
        suggestedUnitPrice: 125.56,
      }),
    ]);
  });
});
