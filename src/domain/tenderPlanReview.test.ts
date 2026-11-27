import {
  createTenderPlanPageCalibrationId,
  createTenderPlanReviewId,
  normalizeTenderPlanPageCalibrationRecords,
  normalizeTenderPlanReviewRecord,
  normalizeTenderPlanReviewRecords,
  upsertTenderPlanPageCalibration,
  upsertTenderPlanReview,
  upsertTenderPlanReviewWithRevisionHistory,
  type TenderPlanPageCalibrationRecord,
  type TenderPlanReviewRecord,
} from "@/domain/tenderPlanReview";

function reviewRecord(overrides: Partial<TenderPlanReviewRecord> = {}) {
  const record: TenderPlanReviewRecord = {
    id: "LV-927::1.1.10::PLAN-001::p1",
    tenderKey: "LV-927",
    documentId: "PLAN-001",
    measurement: {
      id: "measurement-001",
      lineItemOrdinal: "1.1.10",
      quantity: 10,
      unit: "m",
      planName: "Handlaufplan",
      planNumber: "S-101",
      planRevision: "C",
      pageNumber: 1,
      method: "manual-length",
      confidence: "high",
      review: "confirmed",
      revisionStatus: "current",
      evidenceNote: "S-101.pdf, Seite 1",
    },
    geometry: {
      pageWidth: 1200,
      pageHeight: 800,
      calibration: {
        referencePixelLength: 200,
        referenceLengthMeters: 10,
        pixelsPerMeter: 20,
      },
      calibrationPoints: [
        { x: 100, y: 100 },
        { x: 300, y: 100 },
      ],
      measurementPoints: [
        { x: 100, y: 200 },
        { x: 300, y: 200 },
      ],
      workArea: {
        x: 80,
        y: 180,
        width: 240,
        height: 60,
      },
    },
    createdAt: "2026-07-14T10:00:00.000Z",
    updatedAt: "2026-07-14T10:00:00.000Z",
    ...overrides,
  };
  return record;
}

function calibrationRecord(
  overrides: Partial<TenderPlanPageCalibrationRecord> = {},
) {
  const record: TenderPlanPageCalibrationRecord = {
    id: "PLAN-001::C::p1",
    documentId: "PLAN-001",
    planName: "Handlaufplan",
    planNumber: "S-101",
    planRevision: "C",
    pageNumber: 1,
    pageWidth: 1200,
    pageHeight: 800,
    calibration: {
      referencePixelLength: 200,
      referenceLengthMeters: 10,
      pixelsPerMeter: 20,
    },
    calibrationPoints: [
      { x: 100, y: 100 },
      { x: 300, y: 100 },
    ],
    createdAt: "2026-07-14T10:00:00.000Z",
    updatedAt: "2026-07-14T10:00:00.000Z",
    ...overrides,
  };
  return record;
}

describe("tender plan review persistence", () => {
  it("creates stable review IDs for the same LV, position, plan and page", () => {
    expect(createTenderPlanReviewId("LV-927", "1.1.10", "PLAN-001", 1)).toBe(
      "LV-927::1.1.10::PLAN-001::p1",
    );
    expect(
      createTenderPlanReviewId("LV-927", "1.1.10", "PLAN-001", 1, "ocr"),
    ).toBe("LV-927::1.1.10::PLAN-001::p1::ocr");
    expect(
      createTenderPlanReviewId(
        "LV-927",
        "1.1.10",
        "PLAN-001",
        1,
        "partial-abschnitt-nord",
      ),
    ).toBe("LV-927::1.1.10::PLAN-001::p1::partial-abschnitt-nord");
    expect(createTenderPlanPageCalibrationId("PLAN-001", "C", 1)).toBe(
      "PLAN-001::C::p1",
    );
  });

  it("normalizes a complete measurement with calibration evidence", () => {
    expect(normalizeTenderPlanReviewRecord(reviewRecord())).toEqual(
      reviewRecord(),
    );
  });

  it("preserves an explicit partial-quantity scope during restore", () => {
    const partial = reviewRecord({
      measurement: {
        ...reviewRecord().measurement,
        quantityScope: "partial",
        coverageLabel: "Haus A-D",
      },
      expectedCoverageLabels: ["Haus A-D", "Haus E-H", "haus a-d"],
    });

    expect(normalizeTenderPlanReviewRecord(partial)).toMatchObject({
      measurement: {
        quantityScope: "partial",
        coverageLabel: "Haus A-D",
      },
      expectedCoverageLabels: ["Haus A-D", "Haus E-H"],
    });
  });

  it("rejects malformed measurements and oversized geometry arrays", () => {
    expect(
      normalizeTenderPlanReviewRecord(
        reviewRecord({
          measurement: {
            ...reviewRecord().measurement,
            quantity: Number.NaN,
          },
        }),
      ),
    ).toBeNull();

    const oversized = reviewRecord();
    if (oversized.geometry) {
      oversized.geometry.measurementPoints = Array.from(
        { length: 5001 },
        (_, x) => ({ x, y: 1 }),
      );
    }
    expect(
      normalizeTenderPlanReviewRecord(oversized)?.geometry?.measurementPoints,
    ).toEqual([]);
    expect(
      normalizeTenderPlanReviewRecord(
        reviewRecord({
          geometry: {
            ...reviewRecord().geometry!,
            workArea: {
              x: 1190,
              y: 790,
              width: 100,
              height: 100,
            },
          },
        }),
      )?.geometry?.workArea,
    ).toEqual({
      x: 1190,
      y: 790,
      width: 10,
      height: 10,
    });
  });

  it("deduplicates restored records and updates an existing review in place", () => {
    const current = reviewRecord();
    const updated = reviewRecord({
      updatedAt: "2026-07-14T11:00:00.000Z",
      measurement: { ...current.measurement, quantity: 12 },
    });

    expect(normalizeTenderPlanReviewRecords([current, updated])).toEqual([
      updated,
    ]);
    expect(upsertTenderPlanReview([current], updated)).toEqual([updated]);
  });

  it("keeps older plan revisions as superseded history when a newer one is saved", () => {
    const current = reviewRecord();
    const newerRevision = reviewRecord({
      id: "LV-927::1.1.10::PLAN-002::p1",
      documentId: "PLAN-002",
      measurement: {
        ...current.measurement,
        id: "measurement-002",
        planRevision: "D",
        quantity: 12,
        revisionStatus: "current",
      },
      updatedAt: "2026-07-14T12:00:00.000Z",
    });

    expect(
      upsertTenderPlanReviewWithRevisionHistory([current], newerRevision),
    ).toEqual([
      newerRevision,
      {
        ...current,
        measurement: {
          ...current.measurement,
          revisionStatus: "superseded",
        },
      },
    ]);
  });

  it("deduplicates reusable page calibrations and rejects incomplete records", () => {
    const current = calibrationRecord();
    const updated = calibrationRecord({
      updatedAt: "2026-07-14T11:00:00.000Z",
      calibration: {
        referencePixelLength: 300,
        referenceLengthMeters: 10,
        pixelsPerMeter: 30,
      },
    });

    expect(
      normalizeTenderPlanPageCalibrationRecords([current, updated]),
    ).toEqual([updated]);
    expect(upsertTenderPlanPageCalibration([current], updated)).toEqual([
      updated,
    ]);
    expect(
      normalizeTenderPlanPageCalibrationRecords([
        calibrationRecord({ calibrationPoints: [{ x: 1, y: 1 }] }),
      ]),
    ).toEqual([]);
  });
});
