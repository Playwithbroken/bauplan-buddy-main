import {
  companyArchiveReviewStorageKey,
  deleteCompanyArchiveLearningReview,
  legacyCompanyArchiveReviewStorageKey,
  loadCompanyArchiveLearningReviews,
  normalizeCompanyArchiveLearningReviewList,
  replaceCompanyArchiveLearningReviews,
  saveCompanyArchiveLearningReview,
} from "@/domain/companyArchiveReviewRepository";
import { normalizeCompanyArchiveLearningReview } from "@/domain/companyArchiveZip";

const legacyReview = {
  schemaVersion: 1,
  archiveName: "Firma.zip",
  createdAt: "2026-08-10T10:00:00.000Z",
  status: "pending_review",
  projectPath: "Kunde\\Projekt",
  evidence: {
    tenderFiles: ["LV.pdf"],
    calculationFiles: ["Kalkulation.xlsx"],
    planFiles: ["Plan.pdf"],
    orderFiles: [],
  },
  safeguards: {
    sourceFilesRemainLocal: true,
    pricesAppliedAutomatically: false,
    requiresPositionMapping: true,
    requiresCommercialApproval: true,
  },
};

describe("company archive review repository", () => {
  beforeEach(() => localStorage.clear());

  it("migrates legacy reviews once and removes the old key", () => {
    localStorage.setItem(
      legacyCompanyArchiveReviewStorageKey,
      JSON.stringify([legacyReview]),
    );

    const reviews = loadCompanyArchiveLearningReviews(localStorage);

    expect(reviews).toHaveLength(1);
    expect(reviews[0]).toMatchObject({ schemaVersion: 2, status: "source_review" });
    expect(localStorage.getItem(legacyCompanyArchiveReviewStorageKey)).toBeNull();
    expect(localStorage.getItem(companyArchiveReviewStorageKey)).not.toBeNull();
  });

  it("upserts by stable review ID and deletes explicitly", () => {
    const review = normalizeCompanyArchiveLearningReview(legacyReview);
    expect(review).not.toBeNull();

    const saved = saveCompanyArchiveLearningReview(localStorage, review!);
    const savedAgain = saveCompanyArchiveLearningReview(localStorage, {
      ...review!,
      updatedAt: "2026-08-11T10:00:00.000Z",
    });

    expect(saved).toHaveLength(1);
    expect(savedAgain).toHaveLength(1);
    expect(savedAgain[0].updatedAt).toBe("2026-08-11T10:00:00.000Z");
    expect(
      deleteCompanyArchiveLearningReview(localStorage, review!.id),
    ).toEqual([]);
  });

  it("persists source analysis and individual position decisions", () => {
    const review = normalizeCompanyArchiveLearningReview({
      ...legacyReview,
      schemaVersion: 2,
      status: "source_review",
      updatedAt: "2026-08-10T11:00:00.000Z",
      gates: {},
      analysis: {
        analyzedAt: "2026-08-10T11:00:00.000Z",
        sources: [{
          path: "LV.x83",
          kind: "tender",
          status: "parsed",
          format: "x83",
          itemCount: 1,
          warnings: [],
        }],
        positionProposals: [{
          id: "position-1",
          sourcePath: "LV.x83",
          ordinal: "1.1.1",
          title: "Geländer",
          description: "",
          quantity: 1,
          unit: "m",
          type: "normal",
          confidence: "high",
          warnings: [],
          decision: "confirmed",
        }],
      },
    });
    expect(review).not.toBeNull();

    saveCompanyArchiveLearningReview(localStorage, review!);

    expect(loadCompanyArchiveLearningReviews(localStorage)[0].analysis)
      .toMatchObject({
        positionProposals: [expect.objectContaining({ decision: "confirmed" })],
      });
  });

  it("ignores corrupted and incomplete stored entries", () => {
    localStorage.setItem(
      companyArchiveReviewStorageKey,
      JSON.stringify([null, { schemaVersion: 2 }, { ...legacyReview, evidence: {} }]),
    );

    expect(loadCompanyArchiveLearningReviews(localStorage)).toEqual([]);
  });

  it("replaces backup reviews only after strict list validation", () => {
    const review = normalizeCompanyArchiveLearningReview(legacyReview);
    expect(review).not.toBeNull();

    expect(normalizeCompanyArchiveLearningReviewList([review])).toEqual([review]);
    expect(normalizeCompanyArchiveLearningReviewList([review, null])).toBeNull();
    expect(normalizeCompanyArchiveLearningReviewList("invalid")).toBeNull();

    replaceCompanyArchiveLearningReviews(localStorage, [review]);
    expect(loadCompanyArchiveLearningReviews(localStorage)).toEqual([review]);
    expect(() =>
      replaceCompanyArchiveLearningReviews(localStorage, [{ schemaVersion: 2 }]),
    ).toThrow("invalid company archive reviews");
    expect(loadCompanyArchiveLearningReviews(localStorage)).toEqual([review]);
  });
});
