import {
  compareTenderPlanQuantity,
  createTenderPlanMeasurementProposal,
  type TenderPlanMeasurement,
} from "@/domain/tenderPlanQuantity";
import { createTenderPlanQuantityProposal } from "@/domain/tenderPlanQuantityProposal";
import {
  assessTenderPlanCandidateAssignment,
  createTenderPlanTextMeasurementProposals,
  extractTenderPlanTextQuantityCandidates,
  rankTenderPlanTextQuantityCandidates,
} from "@/domain/tenderPlanAutoProposal";

function measurement(
  overrides: Partial<TenderPlanMeasurement> = {},
): TenderPlanMeasurement {
  return {
    id: "plan-a-page-4-railings",
    lineItemOrdinal: "02.01.0001",
    quantity: 28,
    unit: "m",
    planName: "Grundriss Haus A-D",
    planNumber: "A-100",
    planRevision: "03",
    pageNumber: 4,
    method: "manual-length",
    confidence: "high",
    review: "confirmed",
    revisionStatus: "current",
    ...overrides,
  };
}

describe("tender plan quantity comparison", () => {
  it("accepts a confirmed plan quantity inside the configured tolerance", () => {
    const result = compareTenderPlanQuantity({
      lineItemOrdinal: "02.01.0001",
      lvQuantity: 28,
      lvUnit: "m",
      measurements: [measurement({ quantity: 27.6 })],
      tolerancePercent: 2,
    });

    expect(result.status).toBe("matches");
    expect(result.difference).toBeCloseTo(-0.4);
    expect(result.allowedDifference).toBeCloseTo(0.56);
    expect(result.confirmedMeasurementIds).toEqual(["plan-a-page-4-railings"]);
  });

  it("reports a visible deviation instead of replacing the LV quantity", () => {
    const result = compareTenderPlanQuantity({
      lineItemOrdinal: "03.01.0003",
      lvQuantity: 278.5,
      lvUnit: "m",
      measurements: [
        measurement({
          id: "plan-e-h-handrails",
          lineItemOrdinal: "03.01.0003",
          quantity: 264,
        }),
      ],
    });

    expect(result.status).toBe("deviation");
    expect(result.lvQuantity).toBe(278.5);
    expect(result.confirmedPlanQuantity).toBe(264);
    expect(result.difference).toBe(-14.5);
    expect(result.differencePercent).toBeCloseTo(-5.2064);
  });

  it("adds only explicitly marked partial quantities", () => {
    const result = compareTenderPlanQuantity({
      lineItemOrdinal: "03.01.0003",
      lvQuantity: 278.5,
      lvUnit: "m",
      measurements: [
        measurement({
          id: "houses-a-d",
          lineItemOrdinal: "03.01.0003",
          quantity: 110.5,
          quantityScope: "partial",
          coverageLabel: "Haus A-D",
        }),
        measurement({
          id: "houses-e-h",
          lineItemOrdinal: "03.01.0003",
          quantity: 168,
          quantityScope: "partial",
          coverageLabel: "Haus E-H",
        }),
      ],
    });

    expect(result.status).toBe("matches");
    expect(result.confirmedPlanQuantity).toBe(278.5);
    expect(result.confirmedMeasurementIds).toEqual([
      "houses-a-d",
      "houses-e-h",
    ]);
  });

  it("reports missing expected plan areas before releasing partial quantities", () => {
    const result = compareTenderPlanQuantity({
      lineItemOrdinal: "03.01.0003",
      lvQuantity: 278.5,
      lvUnit: "m",
      expectedCoverageLabels: ["Haus A-D", "Haus E-H"],
      measurements: [
        measurement({
          id: "houses-a-d",
          lineItemOrdinal: "03.01.0003",
          quantity: 110.5,
          quantityScope: "partial",
          coverageLabel: "Haus A-D",
        }),
      ],
    });

    expect(result.status).toBe("review-required");
    expect(result.confirmedPlanQuantity).toBeNull();
    expect(result.coveredCoverageLabels).toEqual(["Haus A-D"]);
    expect(result.missingCoverageLabels).toEqual(["Haus E-H"]);
    expect(result.issues).toContain("incomplete-plan-coverage");
    expect(createTenderPlanQuantityProposal(result, "m")).toMatchObject({
      title: "Planumfang unvollständig",
      message: "Noch nicht bestätigt: Haus E-H.",
      canApplyToLvQuantity: false,
    });
  });

  it("blocks duplicate or unnamed partial plan areas", () => {
    const duplicate = compareTenderPlanQuantity({
      lineItemOrdinal: "03.01.0003",
      lvQuantity: 278.5,
      lvUnit: "m",
      measurements: [
        measurement({
          id: "first",
          lineItemOrdinal: "03.01.0003",
          quantity: 110.5,
          quantityScope: "partial",
          coverageLabel: "Haus A-D",
        }),
        measurement({
          id: "second",
          lineItemOrdinal: "03.01.0003",
          quantity: 168,
          quantityScope: "partial",
          coverageLabel: " haus a-d ",
        }),
      ],
    });
    const unnamed = compareTenderPlanQuantity({
      lineItemOrdinal: "03.01.0003",
      lvQuantity: 110.5,
      lvUnit: "m",
      measurements: [
        measurement({
          lineItemOrdinal: "03.01.0003",
          quantity: 110.5,
          quantityScope: "partial",
        }),
      ],
    });

    expect(duplicate.status).toBe("review-required");
    expect(duplicate.issues).toContain("duplicate-coverage-label");
    expect(duplicate.confirmedPlanQuantity).toBeNull();
    expect(unnamed.issues).toContain("missing-coverage-label");
    expect(unnamed.confirmedPlanQuantity).toBeNull();
  });

  it("accepts all expected plan areas exactly once", () => {
    const result = compareTenderPlanQuantity({
      lineItemOrdinal: "03.01.0003",
      lvQuantity: 278.5,
      lvUnit: "m",
      expectedCoverageLabels: ["Haus A-D", "Haus E-H", "haus a-d"],
      measurements: [
        measurement({
          id: "houses-a-d",
          lineItemOrdinal: "03.01.0003",
          quantity: 110.5,
          quantityScope: "partial",
          coverageLabel: "Haus A-D",
        }),
        measurement({
          id: "houses-e-h",
          lineItemOrdinal: "03.01.0003",
          quantity: 168,
          quantityScope: "partial",
          coverageLabel: "Haus E-H",
        }),
      ],
    });

    expect(result.status).toBe("matches");
    expect(result.expectedCoverageLabels).toEqual(["Haus A-D", "Haus E-H"]);
    expect(result.coveredCoverageLabels).toEqual(["Haus A-D", "Haus E-H"]);
    expect(result.missingCoverageLabels).toEqual([]);
    expect(result.confirmedPlanQuantity).toBe(278.5);
  });

  it("never adds multiple confirmed total quantities", () => {
    const result = compareTenderPlanQuantity({
      lineItemOrdinal: "02.01.0001",
      lvQuantity: 28,
      lvUnit: "m",
      measurements: [
        measurement({ id: "manual-total", quantity: 28 }),
        measurement({ id: "ocr-total", quantity: 28, method: "ocr" }),
      ],
    });

    expect(result.status).toBe("review-required");
    expect(result.confirmedPlanQuantity).toBeNull();
    expect(result.issues).toContain("multiple-total-measurements");
    expect(createTenderPlanQuantityProposal(result, "m")).toMatchObject({
      title: "Doppelte Gesamtmenge prüfen",
      canApplyToLvQuantity: false,
    });
  });

  it("blocks a mixture of confirmed total and partial quantities", () => {
    const result = compareTenderPlanQuantity({
      lineItemOrdinal: "02.01.0001",
      lvQuantity: 28,
      lvUnit: "m",
      measurements: [
        measurement({ id: "total", quantity: 28, quantityScope: "total" }),
        measurement({
          id: "partial",
          quantity: 14,
          quantityScope: "partial",
          coverageLabel: "Haus A-D",
        }),
      ],
    });

    expect(result.status).toBe("review-required");
    expect(result.confirmedPlanQuantity).toBeNull();
    expect(result.issues).toContain("mixed-quantity-scope");
    expect(createTenderPlanQuantityProposal(result, "m").title).toBe(
      "Mengenart prüfen",
    );
  });

  it("keeps a valid confirmed total usable beside unconfirmed alternatives", () => {
    const result = compareTenderPlanQuantity({
      lineItemOrdinal: "02.01.0001",
      lvQuantity: 28,
      lvUnit: "m",
      measurements: [
        measurement({ id: "manual-total", quantity: 28 }),
        measurement({
          id: "ocr-total-a",
          quantity: 28,
          method: "ocr",
          review: "proposed",
        }),
        measurement({
          id: "ocr-total-b",
          quantity: 29,
          method: "ocr",
          review: "proposed",
        }),
      ],
    });

    expect(result.status).toBe("matches");
    expect(result.confirmedPlanQuantity).toBe(28);
    expect(result.issues).not.toContain("multiple-total-measurements");
  });

  it("keeps automatic or unknown-revision measurements in review", () => {
    const result = compareTenderPlanQuantity({
      lineItemOrdinal: "02.01.0001",
      lvQuantity: 28,
      lvUnit: "m",
      measurements: [
        measurement({
          quantity: 31,
          method: "vector",
          review: "proposed",
          revisionStatus: "unknown",
        }),
      ],
    });

    expect(result.status).toBe("review-required");
    expect(result.confirmedPlanQuantity).toBeNull();
    expect(result.proposedPlanQuantity).toBe(31);
    expect(result.issues).toContain("unknown-revision");
  });

  it("blocks incompatible units and excludes superseded plan revisions", () => {
    const result = compareTenderPlanQuantity({
      lineItemOrdinal: "03.01.0005",
      lvQuantity: 8,
      lvUnit: "St",
      measurements: [
        measurement({
          id: "old-plan",
          lineItemOrdinal: "03.01.0005",
          quantity: 8,
          unit: "St",
          revisionStatus: "superseded",
        }),
        measurement({
          id: "wrong-unit",
          lineItemOrdinal: "03.01.0005",
          quantity: 8,
          unit: "m",
        }),
      ],
    });

    expect(result.status).toBe("unit-conflict");
    expect(result.confirmedPlanQuantity).toBeNull();
    expect(result.issues).toEqual(["stale-revision", "unit-conflict"]);
  });

  it("deduplicates evidence IDs and rejects invalid source records", () => {
    const result = compareTenderPlanQuantity({
      lineItemOrdinal: "02.01.0001",
      lvQuantity: 28,
      lvUnit: "m",
      measurements: [
        measurement(),
        measurement({ quantity: 99 }),
        measurement({ id: "invalid-page", pageNumber: 0 }),
      ],
    });

    expect(result.confirmedPlanQuantity).toBe(28);
    expect(result.issues).toEqual([
      "duplicate-measurement",
      "invalid-measurement",
    ]);
  });

  it("offers an explicit LV quantity adoption only for confirmed deviations", () => {
    const comparison = compareTenderPlanQuantity({
      lineItemOrdinal: "02.01.0001",
      lvQuantity: 30,
      lvUnit: "m",
      measurements: [measurement({ quantity: 24 })],
    });

    const proposal = createTenderPlanQuantityProposal(comparison, "m");

    expect(proposal.tone).toBe("warning");
    expect(proposal.title).toBe("Planmenge weicht ab");
    expect(proposal.suggestedQuantity).toBe(24);
    expect(proposal.canApplyToLvQuantity).toBe(true);
    expect(proposal.message).toContain("Bestätigte Planmenge");
  });

  it("keeps proposed automatic or unconfirmed quantities blocked", () => {
    const comparison = compareTenderPlanQuantity({
      lineItemOrdinal: "02.01.0001",
      lvQuantity: 30,
      lvUnit: "m",
      measurements: [
        measurement({
          quantity: 24,
          review: "proposed",
          revisionStatus: "unknown",
        }),
      ],
    });

    const proposal = createTenderPlanQuantityProposal(comparison, "m");

    expect(proposal.title).toBe("Planmessung bestätigen");
    expect(proposal.suggestedQuantity).toBe(24);
    expect(proposal.canApplyToLvQuantity).toBe(false);
  });

  it("creates automatic vector proposals that require manual confirmation", () => {
    const automaticProposal = createTenderPlanMeasurementProposal({
      lineItemOrdinal: "02.01.0001",
      quantity: 31.23456,
      unit: "m",
      planName: "Grundriss Haus A-D",
      planNumber: "A-100",
      planRevision: "04",
      pageNumber: 4,
      method: "vector",
      confidence: "medium",
    });

    expect(automaticProposal).toMatchObject({
      id: expect.stringContaining("auto::vector::02.01.0001"),
      quantity: 31.235,
      review: "proposed",
      revisionStatus: "current",
      evidenceNote: expect.stringContaining("manuelle Pruefung erforderlich"),
    });

    const result = compareTenderPlanQuantity({
      lineItemOrdinal: "02.01.0001",
      lvQuantity: 28,
      lvUnit: "m",
      measurements: [automaticProposal],
    });

    expect(result.status).toBe("review-required");
    expect(result.confirmedPlanQuantity).toBeNull();
    expect(result.proposedPlanQuantity).toBe(31.235);
  });

  it("marks OCR proposals without revision as unknown plan state", () => {
    const automaticProposal = createTenderPlanMeasurementProposal({
      lineItemOrdinal: "02.01.0001",
      quantity: 8,
      unit: "St",
      planName: "Detail Leitern",
      pageNumber: 2,
      method: "ocr",
    });

    expect(automaticProposal.review).toBe("proposed");
    expect(automaticProposal.revisionStatus).toBe("unknown");
  });

  it("extracts conservative text quantity candidates from plan notes", () => {
    const candidates = extractTenderPlanTextQuantityCandidates(`
      Detail Treppenhaus A
      Anzahl: 8 St
      Gesamtlaenge = 196,50 m Handlauf Edelstahl
      Materialstaerke 2,0 mm
      Flaeche: 12,25 m2 Gitterrost
    `);

    expect(candidates).toEqual([
      expect.objectContaining({ quantity: 8, unit: "St" }),
      expect.objectContaining({ quantity: 196.5, unit: "m" }),
      expect.objectContaining({ quantity: 12.25, unit: "m2" }),
    ]);
  });

  it("extracts plan quantity candidates with real German OCR characters", () => {
    const candidates = extractTenderPlanTextQuantityCandidates(`
      Länge: 28,50 m Geländer Haus A
      Fläche: 12,25 m² Gitterrost
      Anzahl: 8 Stück Steigleiter
      Menge: 2,5 m³ Fundament
    `);

    expect(candidates).toEqual([
      expect.objectContaining({ quantity: 28.5, unit: "m" }),
      expect.objectContaining({ quantity: 12.25, unit: "m2" }),
      expect.objectContaining({ quantity: 8, unit: "St" }),
      expect.objectContaining({ quantity: 2.5, unit: "m3" }),
    ]);
  });

  it("ranks plan quantities by matching LV position terms", () => {
    const ranked = rankTenderPlanTextQuantityCandidates(
      [
        {
          quantity: 24,
          unit: "m",
          label: "Gesamtlaenge: 24 m Attikaabdeckung Aluminium",
          confidence: "medium",
        },
        {
          quantity: 196.5,
          unit: "m",
          label: "Gesamtlaenge: 196,50 m Edelstahlhandlauf",
          confidence: "medium",
        },
      ],
      "Handlauf aus Edelstahl, geschliffen",
    );

    expect(ranked[0]).toMatchObject({
      quantity: 196.5,
      positionMatch: "strong",
      matchedPositionTerms: ["handlauf", "edelstahl"],
    });
    expect(ranked[1]).toMatchObject({
      quantity: 24,
      positionMatch: "none",
      matchedPositionTerms: [],
    });
  });

  it("does not claim a position match without shared technical terms", () => {
    const [candidate] = rankTenderPlanTextQuantityCandidates(
      [
        {
          quantity: 12,
          unit: "m2",
          label: "Flaeche: 12 m2 Gitterrost Podest",
          confidence: "low",
        },
      ],
      "Brandschutztuer Stahlblech",
    );

    expect(candidate).toMatchObject({
      positionMatch: "none",
      matchedPositionTerms: [],
    });
  });

  it("matches controlled technical synonyms without automatic approval", () => {
    const [candidate] = rankTenderPlanTextQuantityCandidates(
      [
        {
          quantity: 18,
          unit: "m",
          label: "Gesamtlaenge: 18 m Umwehrung Edelstahl",
          confidence: "medium",
        },
      ],
      "Gelaender aus Edelstahl",
    );

    expect(candidate).toMatchObject({
      positionMatch: "strong",
      matchedPositionTerms: ["gelaender", "edelstahl"],
    });
  });

  it("counts multiple aliases from one technical concept only once", () => {
    const [candidate] = rankTenderPlanTextQuantityCandidates(
      [
        {
          quantity: 6,
          unit: "m",
          label: "Gesamtlaenge: 6 m Umwehrung",
          confidence: "medium",
        },
      ],
      "Gelaender als Absturzsicherung",
    );

    expect(candidate).toMatchObject({
      positionMatch: "partial",
      matchedPositionTerms: ["gelaender", "absturzsicherung"],
    });
  });

  it("flags multiple strong quantity matches as ambiguous", () => {
    expect(
      assessTenderPlanCandidateAssignment([
        {
          quantity: 18,
          unit: "m",
          label: "Handlauf Edelstahl Haus A",
          confidence: "medium",
          positionMatch: "strong",
        },
        {
          quantity: 22,
          unit: "m",
          label: "Handlauf Edelstahl Haus B",
          confidence: "medium",
          positionMatch: "strong",
        },
      ]),
    ).toBe("ambiguous-strong");
  });

  it("distinguishes unique, partial and unmatched assignments", () => {
    const candidate = {
      quantity: 18,
      unit: "m" as const,
      label: "Planmenge",
      confidence: "medium" as const,
    };

    expect(
      assessTenderPlanCandidateAssignment([
        { ...candidate, positionMatch: "strong" },
      ]),
    ).toBe("unique-strong");
    expect(
      assessTenderPlanCandidateAssignment([
        { ...candidate, positionMatch: "partial" },
      ]),
    ).toBe("partial-only");
    expect(
      assessTenderPlanCandidateAssignment([
        { ...candidate, positionMatch: "none" },
      ]),
    ).toBe("unmatched");
  });

  it("turns matching text quantities into blocked OCR proposals", () => {
    const proposals = createTenderPlanTextMeasurementProposals({
      lineItemOrdinal: "02.01.0001",
      lvUnit: "m",
      planText: "Detail Handlauf Haus E-H. Gesamtlaenge: 278,5 m. Anzahl 8 St.",
      planName: "Detail Handlauf",
      planNumber: "S-204",
      planRevision: "B",
      pageNumber: 3,
    });

    expect(proposals).toHaveLength(1);
    expect(proposals[0]).toMatchObject({
      quantity: 278.5,
      unit: "m",
      method: "ocr",
      review: "proposed",
      revisionStatus: "current",
      evidenceNote: expect.stringContaining("Manuelle Pruefung erforderlich"),
    });

    const result = compareTenderPlanQuantity({
      lineItemOrdinal: "02.01.0001",
      lvQuantity: 278.5,
      lvUnit: "m",
      measurements: proposals,
    });

    expect(result.status).toBe("review-required");
    expect(result.confirmedPlanQuantity).toBeNull();
    expect(result.proposedPlanQuantity).toBe(278.5);
  });
});
