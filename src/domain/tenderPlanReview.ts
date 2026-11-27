import type {
  TenderPlanCalibration,
  TenderPlanPoint,
  TenderPlanWorkArea,
} from "@/domain/tenderPlanGeometry";
import type { TenderPlanMeasurement } from "@/domain/tenderPlanQuantity";

export type TenderPlanReviewGeometry = {
  pageWidth: number;
  pageHeight: number;
  calibration?: TenderPlanCalibration;
  calibrationPoints: TenderPlanPoint[];
  measurementPoints: TenderPlanPoint[];
  workArea?: TenderPlanWorkArea;
};

export type TenderPlanReviewRecord = {
  id: string;
  tenderKey: string;
  documentId: string;
  measurement: TenderPlanMeasurement;
  expectedCoverageLabels?: string[];
  geometry?: TenderPlanReviewGeometry;
  createdAt: string;
  updatedAt: string;
};

export type TenderPlanPageCalibrationRecord = {
  id: string;
  documentId: string;
  planName: string;
  planNumber?: string;
  planRevision?: string;
  pageNumber: number;
  pageWidth: number;
  pageHeight: number;
  calibration: TenderPlanCalibration;
  calibrationPoints: TenderPlanPoint[];
  createdAt: string;
  updatedAt: string;
};

const units = new Set(["St", "m", "m2", "m3", "kg", "to"]);
const methods = new Set([
  "manual-count",
  "manual-length",
  "manual-area",
  "schedule",
  "vector",
  "ocr",
]);
const confidenceValues = new Set(["high", "medium", "low"]);
const reviewValues = new Set(["proposed", "confirmed", "rejected"]);
const revisionValues = new Set(["current", "superseded", "unknown"]);

function normalizeCoverageLabels(value: unknown) {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const candidate of value.slice(0, 50)) {
    const label = cleanText(candidate, 80);
    const key = label.toLocaleLowerCase("de-DE").replace(/\s+/g, " ");
    if (!label || seen.has(key)) continue;
    seen.add(key);
    labels.push(label);
  }
  return labels;
}

function cleanText(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function normalizePoint(value: unknown): TenderPlanPoint | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Partial<TenderPlanPoint>;
  return Number.isFinite(source.x) && Number.isFinite(source.y)
    ? { x: source.x as number, y: source.y as number }
    : null;
}

function normalizePoints(value: unknown) {
  if (!Array.isArray(value) || value.length > 5000) return [];
  return value
    .map(normalizePoint)
    .filter((point): point is TenderPlanPoint => point !== null);
}

function normalizeWorkArea(
  value: unknown,
  pageWidth: number,
  pageHeight: number,
): TenderPlanWorkArea | undefined {
  if (!value || typeof value !== "object") return undefined;
  const source = value as Partial<TenderPlanWorkArea>;
  if (
    !Number.isFinite(source.x) ||
    !Number.isFinite(source.y) ||
    !Number.isFinite(source.width) ||
    !Number.isFinite(source.height) ||
    (source.x as number) < 0 ||
    (source.y as number) < 0 ||
    (source.width as number) <= 0 ||
    (source.height as number) <= 0 ||
    (source.x as number) > pageWidth ||
    (source.y as number) > pageHeight
  ) {
    return undefined;
  }

  return {
    x: source.x as number,
    y: source.y as number,
    width: Math.min(source.width as number, pageWidth - (source.x as number)),
    height: Math.min(
      source.height as number,
      pageHeight - (source.y as number),
    ),
  };
}

function normalizeGeometry(
  value: unknown,
): TenderPlanReviewGeometry | undefined {
  if (!value || typeof value !== "object") return undefined;
  const source = value as Partial<TenderPlanReviewGeometry>;
  if (
    !Number.isFinite(source.pageWidth) ||
    !Number.isFinite(source.pageHeight) ||
    (source.pageWidth as number) <= 0 ||
    (source.pageHeight as number) <= 0
  ) {
    return undefined;
  }

  let calibration: TenderPlanCalibration | undefined;
  if (source.calibration && typeof source.calibration === "object") {
    const candidate = source.calibration;
    if (
      Number.isFinite(candidate.referencePixelLength) &&
      candidate.referencePixelLength > 0 &&
      Number.isFinite(candidate.referenceLengthMeters) &&
      candidate.referenceLengthMeters > 0 &&
      Number.isFinite(candidate.pixelsPerMeter) &&
      candidate.pixelsPerMeter > 0
    ) {
      calibration = {
        referencePixelLength: candidate.referencePixelLength,
        referenceLengthMeters: candidate.referenceLengthMeters,
        pixelsPerMeter: candidate.pixelsPerMeter,
      };
    }
  }

  return {
    pageWidth: source.pageWidth as number,
    pageHeight: source.pageHeight as number,
    calibration,
    calibrationPoints: normalizePoints(source.calibrationPoints),
    measurementPoints: normalizePoints(source.measurementPoints),
    workArea: normalizeWorkArea(
      source.workArea,
      source.pageWidth as number,
      source.pageHeight as number,
    ),
  };
}

function normalizeMeasurement(value: unknown): TenderPlanMeasurement | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Partial<TenderPlanMeasurement>;
  const id = cleanText(source.id, 160);
  const lineItemOrdinal = cleanText(source.lineItemOrdinal, 80);
  const planName = cleanText(source.planName, 240);
  if (
    !id ||
    !lineItemOrdinal ||
    !planName ||
    !Number.isFinite(source.quantity) ||
    (source.quantity as number) < 0 ||
    !Number.isInteger(source.pageNumber) ||
    (source.pageNumber as number) < 1 ||
    !units.has(source.unit ?? "") ||
    !methods.has(source.method ?? "") ||
    !confidenceValues.has(source.confidence ?? "") ||
    !reviewValues.has(source.review ?? "") ||
    !revisionValues.has(source.revisionStatus ?? "")
  ) {
    return null;
  }

  return {
    id,
    lineItemOrdinal,
    quantity: source.quantity as number,
    unit: source.unit as TenderPlanMeasurement["unit"],
    planName,
    planNumber: cleanText(source.planNumber, 120) || undefined,
    planRevision: cleanText(source.planRevision, 80) || undefined,
    pageNumber: source.pageNumber as number,
    method: source.method as TenderPlanMeasurement["method"],
    confidence: source.confidence as TenderPlanMeasurement["confidence"],
    review: source.review as TenderPlanMeasurement["review"],
    revisionStatus:
      source.revisionStatus as TenderPlanMeasurement["revisionStatus"],
    ...(source.quantityScope === "partial" || source.quantityScope === "total"
      ? { quantityScope: source.quantityScope }
      : {}),
    ...(cleanText(source.coverageLabel, 80)
      ? { coverageLabel: cleanText(source.coverageLabel, 80) }
      : {}),
    evidenceNote: cleanText(source.evidenceNote, 500) || undefined,
  };
}

export function createTenderPlanReviewId(
  tenderKey: string,
  lineItemOrdinal: string,
  documentId: string,
  pageNumber: number,
  sourceKey?: string,
) {
  const parts = [tenderKey, lineItemOrdinal, documentId, `p${pageNumber}`];
  if (sourceKey?.trim()) parts.push(sourceKey.trim());

  return parts
    .map((value) => String(value).trim())
    .join("::")
    .slice(0, 400);
}

export function createTenderPlanPageCalibrationId(
  documentId: string,
  planRevision: string | undefined,
  pageNumber: number,
) {
  return [documentId, planRevision || "ohne-revision", `p${pageNumber}`]
    .map((value) => String(value).trim())
    .join("::")
    .slice(0, 300);
}

export function normalizeTenderPlanReviewRecord(
  value: unknown,
): TenderPlanReviewRecord | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Partial<TenderPlanReviewRecord>;
  const id = cleanText(source.id, 400);
  const tenderKey = cleanText(source.tenderKey, 240);
  const documentId = cleanText(source.documentId, 160);
  const measurement = normalizeMeasurement(source.measurement);
  const createdAt = cleanText(source.createdAt, 40);
  const updatedAt = cleanText(source.updatedAt, 40);
  if (
    !id ||
    !tenderKey ||
    !documentId ||
    !measurement ||
    !createdAt ||
    !updatedAt
  ) {
    return null;
  }

  return {
    id,
    tenderKey,
    documentId,
    measurement,
    ...(normalizeCoverageLabels(source.expectedCoverageLabels).length
      ? {
          expectedCoverageLabels: normalizeCoverageLabels(
            source.expectedCoverageLabels,
          ),
        }
      : {}),
    geometry: normalizeGeometry(source.geometry),
    createdAt,
    updatedAt,
  };
}

export function normalizeTenderPlanPageCalibrationRecord(
  value: unknown,
): TenderPlanPageCalibrationRecord | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Partial<TenderPlanPageCalibrationRecord>;
  const id = cleanText(source.id, 300);
  const documentId = cleanText(source.documentId, 160);
  const planName = cleanText(source.planName, 240);
  const createdAt = cleanText(source.createdAt, 40);
  const updatedAt = cleanText(source.updatedAt, 40);
  const geometry = normalizeGeometry({
    pageWidth: source.pageWidth,
    pageHeight: source.pageHeight,
    calibration: source.calibration,
    calibrationPoints: source.calibrationPoints,
    measurementPoints: [],
  });
  if (
    !id ||
    !documentId ||
    !planName ||
    !Number.isInteger(source.pageNumber) ||
    (source.pageNumber as number) < 1 ||
    !geometry?.calibration ||
    geometry.calibrationPoints.length !== 2 ||
    !createdAt ||
    !updatedAt
  ) {
    return null;
  }

  return {
    id,
    documentId,
    planName,
    planNumber: cleanText(source.planNumber, 120) || undefined,
    planRevision: cleanText(source.planRevision, 80) || undefined,
    pageNumber: source.pageNumber as number,
    pageWidth: geometry.pageWidth,
    pageHeight: geometry.pageHeight,
    calibration: geometry.calibration,
    calibrationPoints: geometry.calibrationPoints,
    createdAt,
    updatedAt,
  };
}

export function normalizeTenderPlanReviewRecords(value: unknown) {
  if (!Array.isArray(value)) return [];
  const records = value
    .map(normalizeTenderPlanReviewRecord)
    .filter((record): record is TenderPlanReviewRecord => record !== null);
  return Array.from(
    new Map(records.map((record) => [record.id, record])).values(),
  );
}

export function normalizeTenderPlanPageCalibrationRecords(value: unknown) {
  if (!Array.isArray(value)) return [];
  const records = value
    .map(normalizeTenderPlanPageCalibrationRecord)
    .filter(
      (record): record is TenderPlanPageCalibrationRecord => record !== null,
    );
  return Array.from(
    new Map(records.map((record) => [record.id, record])).values(),
  );
}

export function upsertTenderPlanReview(
  records: TenderPlanReviewRecord[],
  nextRecord: TenderPlanReviewRecord,
) {
  return [
    nextRecord,
    ...records.filter((record) => record.id !== nextRecord.id),
  ];
}

function samePlanRevisionScope(
  left: TenderPlanReviewRecord,
  right: TenderPlanReviewRecord,
) {
  return (
    left.tenderKey === right.tenderKey &&
    left.measurement.lineItemOrdinal === right.measurement.lineItemOrdinal &&
    (left.measurement.planNumber || left.measurement.planName) ===
      (right.measurement.planNumber || right.measurement.planName) &&
    left.measurement.pageNumber === right.measurement.pageNumber
  );
}

function hasDifferentRevision(
  left: TenderPlanReviewRecord,
  right: TenderPlanReviewRecord,
) {
  return (
    (left.measurement.planRevision || "") !==
      (right.measurement.planRevision || "") ||
    left.documentId !== right.documentId
  );
}

export function upsertTenderPlanReviewWithRevisionHistory(
  records: TenderPlanReviewRecord[],
  nextRecord: TenderPlanReviewRecord,
) {
  return [
    nextRecord,
    ...records
      .filter((record) => record.id !== nextRecord.id)
      .map((record) =>
        samePlanRevisionScope(record, nextRecord) &&
        hasDifferentRevision(record, nextRecord)
          ? {
              ...record,
              measurement: {
                ...record.measurement,
                revisionStatus: "superseded" as const,
              },
            }
          : record,
      ),
  ];
}

export function upsertTenderPlanPageCalibration(
  records: TenderPlanPageCalibrationRecord[],
  nextRecord: TenderPlanPageCalibrationRecord,
) {
  return [
    nextRecord,
    ...records.filter((record) => record.id !== nextRecord.id),
  ];
}
