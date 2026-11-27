export const tenderPlanQuantityUnits = [
  "St",
  "m",
  "m2",
  "m3",
  "kg",
  "to",
] as const;

export type TenderPlanQuantityUnit = (typeof tenderPlanQuantityUnits)[number];

export type TenderPlanMeasurementMethod =
  | "manual-count"
  | "manual-length"
  | "manual-area"
  | "schedule"
  | "vector"
  | "ocr";

export type TenderPlanMeasurementReview = "proposed" | "confirmed" | "rejected";

export type TenderPlanRevisionStatus = "current" | "superseded" | "unknown";

export type TenderPlanQuantityScope = "total" | "partial";

export type TenderPlanMeasurement = {
  id: string;
  lineItemOrdinal: string;
  quantity: number;
  unit: TenderPlanQuantityUnit;
  planName: string;
  planNumber?: string;
  planRevision?: string;
  pageNumber: number;
  method: TenderPlanMeasurementMethod;
  confidence: "high" | "medium" | "low";
  review: TenderPlanMeasurementReview;
  revisionStatus: TenderPlanRevisionStatus;
  quantityScope?: TenderPlanQuantityScope;
  coverageLabel?: string;
  evidenceNote?: string;
};

export type TenderPlanQuantityComparisonStatus =
  "missing" | "review-required" | "unit-conflict" | "matches" | "deviation";

export type TenderPlanQuantityIssue =
  | "duplicate-measurement"
  | "invalid-measurement"
  | "ordinal-conflict"
  | "mixed-quantity-scope"
  | "multiple-total-measurements"
  | "missing-coverage-label"
  | "duplicate-coverage-label"
  | "unexpected-coverage-label"
  | "incomplete-plan-coverage"
  | "stale-revision"
  | "unknown-revision"
  | "unit-conflict";

export type TenderPlanQuantityComparison = {
  status: TenderPlanQuantityComparisonStatus;
  lvQuantity: number;
  lvUnit: TenderPlanQuantityUnit;
  confirmedPlanQuantity: number | null;
  proposedPlanQuantity: number | null;
  difference: number | null;
  differencePercent: number | null;
  allowedDifference: number;
  confirmedMeasurementIds: string[];
  proposedMeasurementIds: string[];
  expectedCoverageLabels: string[];
  coveredCoverageLabels: string[];
  missingCoverageLabels: string[];
  issues: TenderPlanQuantityIssue[];
};

type CompareTenderPlanQuantityInput = {
  lineItemOrdinal: string;
  lvQuantity: number;
  lvUnit: TenderPlanQuantityUnit;
  measurements: TenderPlanMeasurement[];
  tolerancePercent?: number;
  toleranceAbsolute?: number;
  expectedCoverageLabels?: string[];
};

type CreateTenderPlanMeasurementProposalInput = {
  lineItemOrdinal: string;
  quantity: number;
  unit: TenderPlanQuantityUnit;
  planName: string;
  planNumber?: string;
  planRevision?: string;
  pageNumber: number;
  method: Extract<TenderPlanMeasurementMethod, "vector" | "ocr">;
  confidence?: TenderPlanMeasurement["confidence"];
  evidenceNote?: string;
};

function isFiniteNonNegative(value: number) {
  return Number.isFinite(value) && value >= 0;
}

function cleanText(value: string | undefined, maxLength: number) {
  return (value ?? "").trim().slice(0, maxLength);
}

function coverageKey(value: string) {
  return value.trim().toLocaleLowerCase("de-DE").replace(/\s+/g, " ");
}

export function normalizeTenderPlanCoverageLabels(
  labels: string[] | undefined,
) {
  if (!Array.isArray(labels)) return [];
  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const value of labels.slice(0, 50)) {
    const label = cleanText(value, 80);
    const key = coverageKey(label);
    if (!label || seen.has(key)) continue;
    seen.add(key);
    normalized.push(label);
  }
  return normalized;
}

function stableProposalId(input: CreateTenderPlanMeasurementProposalInput) {
  return [
    "auto",
    input.method,
    input.lineItemOrdinal,
    input.planName,
    input.planNumber ?? "",
    input.planRevision ?? "",
    `p${input.pageNumber}`,
    input.quantity,
    input.unit,
  ]
    .map((value) => String(value).trim().replace(/\s+/g, "-"))
    .join("::")
    .slice(0, 240);
}

function addIssue(
  issues: TenderPlanQuantityIssue[],
  issue: TenderPlanQuantityIssue,
) {
  if (!issues.includes(issue)) issues.push(issue);
}

function aggregateMeasurements(
  measurements: TenderPlanMeasurement[],
  issues: TenderPlanQuantityIssue[],
  reportConflicts = true,
) {
  const totals = measurements.filter(
    (measurement) => (measurement.quantityScope ?? "total") === "total",
  );
  const partials = measurements.filter(
    (measurement) => measurement.quantityScope === "partial",
  );

  if (totals.length > 1) {
    if (reportConflicts) addIssue(issues, "multiple-total-measurements");
    return null;
  }
  if (totals.length && partials.length) {
    if (reportConflicts) addIssue(issues, "mixed-quantity-scope");
    return null;
  }
  if (totals.length === 1) return totals[0].quantity;
  if (partials.length) {
    return partials.reduce((sum, measurement) => sum + measurement.quantity, 0);
  }
  return null;
}

export function createTenderPlanMeasurementProposal(
  input: CreateTenderPlanMeasurementProposalInput,
): TenderPlanMeasurement {
  const lineItemOrdinal = cleanText(input.lineItemOrdinal, 80);
  const planName = cleanText(input.planName, 240);
  const planNumber = cleanText(input.planNumber, 120);
  const planRevision = cleanText(input.planRevision, 80);
  const evidenceNote = cleanText(input.evidenceNote, 500);

  if (!lineItemOrdinal) {
    throw new Error("Die LV-Ordnungszahl fehlt.");
  }
  if (!isFiniteNonNegative(input.quantity)) {
    throw new Error("Die vorgeschlagene Planmenge muss nichtnegativ sein.");
  }
  if (!planName) {
    throw new Error("Der Planname fehlt.");
  }
  if (!Number.isInteger(input.pageNumber) || input.pageNumber < 1) {
    throw new Error("Die Planseite muss eine positive ganze Zahl sein.");
  }
  if (input.method !== "vector" && input.method !== "ocr") {
    throw new Error(
      "Automatische Planvorschlaege duerfen nur Vektor oder OCR sein.",
    );
  }

  return {
    id: stableProposalId(input),
    lineItemOrdinal,
    quantity: Math.round((input.quantity + Number.EPSILON) * 1000) / 1000,
    unit: input.unit,
    planName,
    planNumber: planNumber || undefined,
    planRevision: planRevision || undefined,
    pageNumber: input.pageNumber,
    method: input.method,
    confidence: input.confidence ?? "medium",
    review: "proposed",
    revisionStatus: planRevision ? "current" : "unknown",
    quantityScope: "total",
    evidenceNote:
      evidenceNote ||
      `Automatischer ${input.method === "vector" ? "Vektor" : "OCR"}-Vorschlag; manuelle Pruefung erforderlich.`,
  };
}

export function compareTenderPlanQuantity({
  lineItemOrdinal,
  lvQuantity,
  lvUnit,
  measurements,
  tolerancePercent = 2,
  toleranceAbsolute = 0,
  expectedCoverageLabels: expectedCoverageInput,
}: CompareTenderPlanQuantityInput): TenderPlanQuantityComparison {
  if (!lineItemOrdinal.trim()) {
    throw new Error("Die LV-Ordnungszahl fehlt.");
  }
  if (!isFiniteNonNegative(lvQuantity)) {
    throw new Error("Die LV-Menge muss eine nichtnegative Zahl sein.");
  }
  if (
    !isFiniteNonNegative(tolerancePercent) ||
    !isFiniteNonNegative(toleranceAbsolute)
  ) {
    throw new Error("Mengentoleranzen muessen nichtnegative Zahlen sein.");
  }

  const issues: TenderPlanQuantityIssue[] = [];
  const seenIds = new Set<string>();
  const confirmed: TenderPlanMeasurement[] = [];
  const proposed: TenderPlanMeasurement[] = [];
  const expectedCoverageLabels = normalizeTenderPlanCoverageLabels(
    expectedCoverageInput,
  );

  for (const measurement of measurements) {
    const id = measurement.id.trim();
    if (!id || seenIds.has(id)) {
      addIssue(issues, "duplicate-measurement");
      continue;
    }
    seenIds.add(id);

    if (
      !isFiniteNonNegative(measurement.quantity) ||
      !measurement.planName.trim() ||
      !Number.isInteger(measurement.pageNumber) ||
      measurement.pageNumber < 1
    ) {
      addIssue(issues, "invalid-measurement");
      continue;
    }
    if (measurement.lineItemOrdinal.trim() !== lineItemOrdinal.trim()) {
      addIssue(issues, "ordinal-conflict");
      continue;
    }
    if (measurement.review === "rejected") continue;
    if (measurement.revisionStatus === "superseded") {
      addIssue(issues, "stale-revision");
      continue;
    }
    if (measurement.revisionStatus === "unknown") {
      addIssue(issues, "unknown-revision");
      proposed.push(measurement);
      continue;
    }
    if (measurement.unit !== lvUnit) {
      addIssue(issues, "unit-conflict");
      continue;
    }

    if (measurement.review === "confirmed") confirmed.push(measurement);
    else proposed.push(measurement);
  }

  const confirmedPartials = confirmed.filter(
    (measurement) => measurement.quantityScope === "partial",
  );
  const hasConfirmedTotal = confirmed.some(
    (measurement) => (measurement.quantityScope ?? "total") === "total",
  );
  const coveredCoverageLabels: string[] = [];
  const coveredKeys = new Set<string>();

  for (const measurement of confirmedPartials) {
    const label = cleanText(measurement.coverageLabel, 80);
    const key = coverageKey(label);
    if (!label) {
      addIssue(issues, "missing-coverage-label");
      continue;
    }
    if (coveredKeys.has(key)) {
      addIssue(issues, "duplicate-coverage-label");
      continue;
    }
    coveredKeys.add(key);
    coveredCoverageLabels.push(label);
  }

  const expectedKeys = new Set(expectedCoverageLabels.map(coverageKey));
  if (!hasConfirmedTotal && expectedCoverageLabels.length) {
    if (
      coveredCoverageLabels.some(
        (label) => !expectedKeys.has(coverageKey(label)),
      )
    ) {
      addIssue(issues, "unexpected-coverage-label");
    }
  }
  const missingCoverageLabels = hasConfirmedTotal
    ? []
    : expectedCoverageLabels.filter(
        (label) => !coveredKeys.has(coverageKey(label)),
      );
  if (missingCoverageLabels.length) {
    addIssue(issues, "incomplete-plan-coverage");
  }

  const hasCoverageConflict = [
    "missing-coverage-label",
    "duplicate-coverage-label",
    "unexpected-coverage-label",
    "incomplete-plan-coverage",
  ].some((issue) => issues.includes(issue as TenderPlanQuantityIssue));
  const aggregatedConfirmedPlanQuantity = aggregateMeasurements(
    confirmed,
    issues,
  );
  const confirmedPlanQuantity = hasCoverageConflict
    ? null
    : aggregatedConfirmedPlanQuantity;
  const proposedPlanQuantity = aggregateMeasurements(proposed, issues, false);
  const allowedDifference = Math.max(
    toleranceAbsolute,
    lvQuantity * (tolerancePercent / 100),
  );

  let status: TenderPlanQuantityComparisonStatus = "missing";
  let difference: number | null = null;
  let differencePercent: number | null = null;

  const hasQuantityScopeConflict =
    issues.includes("mixed-quantity-scope") ||
    issues.includes("multiple-total-measurements");

  if (issues.includes("unit-conflict")) {
    status = "unit-conflict";
  } else if (hasQuantityScopeConflict || hasCoverageConflict) {
    status = "review-required";
  } else if (confirmedPlanQuantity !== null) {
    difference = confirmedPlanQuantity - lvQuantity;
    differencePercent =
      lvQuantity === 0 ? null : (difference / lvQuantity) * 100;
    status =
      Math.abs(difference) <= allowedDifference ? "matches" : "deviation";
  } else if (
    proposedPlanQuantity !== null ||
    issues.includes("unknown-revision")
  ) {
    status = "review-required";
  }

  return {
    status,
    lvQuantity,
    lvUnit,
    confirmedPlanQuantity,
    proposedPlanQuantity,
    difference,
    differencePercent,
    allowedDifference,
    confirmedMeasurementIds: confirmed.map((measurement) => measurement.id),
    proposedMeasurementIds: proposed.map((measurement) => measurement.id),
    expectedCoverageLabels,
    coveredCoverageLabels,
    missingCoverageLabels,
    issues,
  };
}
