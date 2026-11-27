import { lazy, Suspense, useEffect, useState } from "react";
import {
  CircleX,
  FileSearch,
  Plus,
  RotateCcw,
  Ruler,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatEuroAmount as formatAmount } from "@/domain/lineItems";
import type { TenderCalculationRecipe } from "@/domain/tenderCalculation";
import type {
  TenderExperienceRecord,
  TenderPriceSuggestion,
} from "@/domain/tenderLearning";
import type { TenderLineItem, TenderLineItemType } from "@/domain/tenderLv";
import type { TenderPositionFilter } from "@/domain/tenderPositionFilter";
import type { TenderPlanMeasurementDialogResult } from "@/components/quote/TenderPlanMeasurementDialog";
import {
  compareTenderPlanQuantity,
  type TenderPlanMeasurementMethod,
  type TenderPlanQuantityScope,
  type TenderPlanQuantityUnit,
} from "@/domain/tenderPlanQuantity";
import { createTenderPlanQuantityProposal } from "@/domain/tenderPlanQuantityProposal";
import {
  createTenderPlanPageCalibrationId,
  createTenderPlanReviewId,
  type TenderPlanPageCalibrationRecord,
  type TenderPlanReviewRecord,
} from "@/domain/tenderPlanReview";
import type { WorkspaceItem } from "@/domain/workspace";
import { TenderAutomaticCalculationPanel } from "./TenderAutomaticCalculationPanel";
import type { TenderAutomaticCalculationPlan } from "@/domain/tenderAutomaticCalculation";

const TenderPlanMeasurementDialog = lazy(
  () => import("@/components/quote/TenderPlanMeasurementDialog"),
);

export type TenderRecipeDraft = Record<string, string>;

export type TenderItemDraft = {
  title: string;
  quantity: string;
  unit: string;
  type: TenderLineItemType;
};

type RecipeField = Exclude<keyof TenderCalculationRecipe, "lineItemOrdinal">;

const recipeFields: Array<{
  field: RecipeField;
  label: string;
  placeholder: string;
}> = [
  { field: "materialCost", label: "Materialkosten", placeholder: "Material" },
  { field: "laborHours", label: "Lohnstunden", placeholder: "Std." },
  { field: "laborRate", label: "Lohnsatz", placeholder: "Satz" },
  { field: "equipmentCost", label: "Gerätekosten", placeholder: "Gerät" },
  {
    field: "subcontractorCost",
    label: "Nachunternehmerkosten",
    placeholder: "NU",
  },
  {
    field: "overheadPercent",
    label: "Gemeinkosten in Prozent",
    placeholder: "GK %",
  },
  { field: "riskPercent", label: "Risiko in Prozent", placeholder: "Risiko %" },
  { field: "marginPercent", label: "Gewinnzuschlag auf Kosten in Prozent", placeholder: "Gewinn %" },
  {
    field: "explicitUnitPrice",
    label: "Einheitspreis direkt",
    placeholder: "EP direkt",
  },
];

function formatSuggestionFreshness(suggestion: TenderPriceSuggestion) {
  if (suggestion.freshness === "unknown") return "Originalpreisdatum unbekannt – Aktualität prüfen";
  if (suggestion.freshness === "stale") {
    return `Preisstand veraltet (${suggestion.priceAgeDays} Tage)`;
  }
  if (suggestion.freshness === "aging") {
    return `Preisstand prüfen (${suggestion.priceAgeDays} Tage)`;
  }
  return `Preisstand aktuell (${suggestion.priceAgeDays} Tage)`;
}

function formatSuggestionApprovalDate(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("de-DE").format(date)
    : "unbekannt";
}

function formatUnitPrice(value: number) {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function parsePlanQuantityUnit(value: string): TenderPlanQuantityUnit | null {
  const normalized = value.trim().toLocaleLowerCase("de-DE");
  if (["st", "stk", "stck", "stück", "stueck"].includes(normalized))
    return "St";
  if (normalized === "m") return "m";
  if (["m2", "m²", "qm"].includes(normalized)) return "m2";
  if (["m3", "m³"].includes(normalized)) return "m3";
  if (normalized === "kg") return "kg";
  if (["to", "t"].includes(normalized)) return "to";
  return null;
}

function measurementMethodForUnit(
  unit: TenderPlanQuantityUnit,
): TenderPlanMeasurementMethod {
  if (unit === "St") return "manual-count";
  if (unit === "m") return "manual-length";
  if (unit === "m2") return "manual-area";
  return "schedule";
}

function formatQuantity(value: number) {
  return new Intl.NumberFormat("de-DE", { maximumFractionDigits: 3 }).format(
    value,
  );
}

function parseCoverageLabels(value: string) {
  const seen = new Set<string>();
  return value
    .split(/[,;\n]/)
    .map((label) => label.trim().slice(0, 80))
    .filter((label) => {
      const key = label.toLocaleLowerCase("de-DE").replace(/\s+/g, " ");
      if (!label || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 50);
}

function getPlanEvidenceSourceLabel(method?: TenderPlanMeasurementMethod) {
  if (method === "ocr") return "Text-/OCR-Vorschlag";
  if (method === "vector") return "Vektorvorschlag";
  if (method === "manual-count") return "Manuelle Zählung";
  if (method === "manual-length") return "Manuelle Längenmessung";
  if (method === "manual-area") return "Manuelle Flächenmessung";
  if (method === "schedule") return "Mengenermittlung";
  return "Planbeleg";
}

function getPlanEvidenceReviewLabel(review?: string, revisionStatus?: string) {
  if (revisionStatus === "superseded") return "Alter Planstand";
  if (review === "confirmed") return "Geprüft";
  if (review === "rejected") return "Verworfen";
  return "Vorschlag, nicht geprüft";
}

function getPlanReviewSourceKey(
  method?: TenderPlanMeasurementMethod,
  quantityScope?: TenderPlanQuantityScope,
  coverageLabel?: string,
) {
  if (quantityScope === "partial" && coverageLabel?.trim()) {
    const segment = coverageLabel
      .trim()
      .toLocaleLowerCase("de-DE")
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9äöüß-]/g, "")
      .slice(0, 60);
    if (segment) return `partial-${segment}`;
  }
  if (method === "ocr" || method === "vector") return method;
  return undefined;
}

function isSamePlanEvidenceSource(
  left?: TenderPlanMeasurementMethod,
  right?: TenderPlanMeasurementMethod,
) {
  return Boolean(left && right && left === right);
}

function sortPlanReviewsForDisplay(reviews: TenderPlanReviewRecord[]) {
  const rank = (review: TenderPlanReviewRecord) => {
    if (review.measurement.revisionStatus === "superseded") return 3;
    if (review.measurement.review === "confirmed") return 0;
    if (review.measurement.review === "proposed") return 1;
    return 2;
  };
  return [...reviews].sort((left, right) => {
    const rankDiff = rank(left) - rank(right);
    if (rankDiff !== 0) return rankDiff;
    return right.updatedAt.localeCompare(left.updatedAt);
  });
}

function createPlanWorkspaceDocument(
  artifact: TenderPlanMeasurementDialogResult,
  planNumber: string,
  revision: string,
  timestamp: string,
): WorkspaceItem {
  return {
    id: artifact.documentId,
    title: artifact.fileName,
    subtitle: artifact.documentPath
      ? "Importierter LV-Planbeleg"
      : "Planbeleg ohne lokale Dateikopie",
    status: "Geprüft",
    date: timestamp.slice(0, 10),
    documentSource: artifact.documentPath ? "imported" : "manual",
    documentPath: artifact.documentPath,
    fileSize: artifact.fileSize,
    mimeType: artifact.mimeType,
    missing: false,
    documentKind: "tender-plan",
    planNumber: planNumber.trim() || undefined,
    planRevision: revision.trim(),
    pageCount: artifact.pageCount,
  };
}

function TenderPlanQuantityCell({
  item,
  itemDraft,
  tenderKey,
  initialReview,
  initialDocument,
  revisionHistory,
  planCalibrations,
  onAdoptPlanQuantity,
  onSavePlanReview,
}: {
  item: TenderLineItem;
  itemDraft: TenderItemDraft;
  tenderKey: string;
  initialReview?: TenderPlanReviewRecord;
  initialDocument?: WorkspaceItem;
  revisionHistory: TenderPlanReviewRecord[];
  planCalibrations: TenderPlanPageCalibrationRecord[];
  onAdoptPlanQuantity: (quantity: number) => void;
  onSavePlanReview?: (
    review: TenderPlanReviewRecord,
    document?: WorkspaceItem,
    calibration?: TenderPlanPageCalibrationRecord,
    replaceReviewId?: string,
  ) => void;
}) {
  const initialMeasurement = initialReview?.measurement;
  const [planName, setPlanName] = useState(initialMeasurement?.planName ?? "");
  const [planNumber, setPlanNumber] = useState(
    initialMeasurement?.planNumber ?? "",
  );
  const [revision, setRevision] = useState(
    initialMeasurement?.planRevision ?? "",
  );
  const [pageNumber, setPageNumber] = useState(
    String(initialMeasurement?.pageNumber ?? 1),
  );
  const [planQuantity, setPlanQuantity] = useState(
    typeof initialMeasurement?.quantity === "number"
      ? String(initialMeasurement.quantity)
      : "",
  );
  const [planEvidence, setPlanEvidence] = useState(
    initialMeasurement?.evidenceNote ?? "",
  );
  const [confirmed, setConfirmed] = useState(
    initialMeasurement?.review === "confirmed" &&
      initialMeasurement.revisionStatus === "current",
  );
  const [quantityScope, setQuantityScope] = useState<TenderPlanQuantityScope>(
    initialMeasurement?.quantityScope ?? "total",
  );
  const [coverageLabel, setCoverageLabel] = useState(
    initialMeasurement?.coverageLabel ?? "",
  );
  const revisionHistoryExpectedCoverageInput =
    revisionHistory
      .find((review) => review.expectedCoverageLabels?.length)
      ?.expectedCoverageLabels?.join(", ") ?? "";
  const [expectedCoverageInput, setExpectedCoverageInput] = useState(() =>
    initialReview?.expectedCoverageLabels?.join(", ") ??
    revisionHistoryExpectedCoverageInput,
  );
  const [planArtifact, setPlanArtifact] =
    useState<TenderPlanMeasurementDialogResult | null>(null);
  const [measurementDialogOpen, setMeasurementDialogOpen] = useState(false);
  const [isAddingPartial, setIsAddingPartial] = useState(false);
  const [savedDraftReviewId, setSavedDraftReviewId] = useState<string | null>(
    null,
  );
  useEffect(() => {
    const measurement = initialReview?.measurement;
    if (!measurement) return;

    setPlanName(measurement.planName);
    setPlanNumber(measurement.planNumber ?? "");
    setRevision(measurement.planRevision);
    setPageNumber(String(measurement.pageNumber));
    setPlanQuantity(String(measurement.quantity));
    setPlanEvidence(measurement.evidenceNote ?? "");
    setConfirmed(
      measurement.review === "confirmed" &&
        measurement.revisionStatus === "current",
    );
    setQuantityScope(measurement.quantityScope ?? "total");
    setCoverageLabel(measurement.coverageLabel ?? "");
    setExpectedCoverageInput(
      initialReview.expectedCoverageLabels?.join(", ") ??
        revisionHistoryExpectedCoverageInput,
    );
    setPlanArtifact(null);
    setIsAddingPartial(false);
    setSavedDraftReviewId(null);
  }, [initialReview, revisionHistoryExpectedCoverageInput]);

  const rejectPlanReview = (review: TenderPlanReviewRecord) => {
    if (
      !onSavePlanReview ||
      review.measurement.review === "rejected" ||
      !window.confirm(
        "Diesen Planbeleg verwerfen? Er bleibt als Historie sichtbar, wird aber nicht mehr in die Planmenge eingerechnet.",
      )
    ) {
      return;
    }

    const now = new Date().toISOString();
    if (review.id === initialReview?.id) setConfirmed(false);
    onSavePlanReview({
      ...review,
      measurement: {
        ...review.measurement,
        review: "rejected",
      },
      updatedAt: now,
    });
  };
  const supersededRevisionCount = revisionHistory.filter(
    (review) => review.measurement.revisionStatus === "superseded",
  ).length;
  const unit = parsePlanQuantityUnit(itemDraft.unit);
  const lvQuantity = Number(itemDraft.quantity.replace(",", "."));
  const measuredQuantity = Number(planQuantity.replace(",", "."));
  const page = Number(pageNumber);
  const canCompare =
    unit !== null &&
    itemDraft.quantity.trim().length > 0 &&
    planQuantity.trim().length > 0 &&
    Number.isFinite(lvQuantity) &&
    lvQuantity >= 0 &&
    Number.isFinite(measuredQuantity) &&
    measuredQuantity >= 0 &&
    planName.trim().length > 0 &&
    Number.isInteger(page) &&
    page > 0;

  const comparison =
    canCompare && unit
      ? compareTenderPlanQuantity({
          lineItemOrdinal: item.ordinal,
          lvQuantity,
          lvUnit: unit,
          expectedCoverageLabels: parseCoverageLabels(expectedCoverageInput),
          measurements: [
            ...revisionHistory
              .filter(
                (review) => isAddingPartial || review.id !== initialReview?.id,
              )
              .map((review) => review.measurement),
            {
              id:
                initialMeasurement?.id ?? `${item.ordinal}-current-plan-review`,
              lineItemOrdinal: item.ordinal,
              quantity: measuredQuantity,
              unit,
              planName,
              planNumber: planNumber.trim() || undefined,
              planRevision: revision.trim() || undefined,
              pageNumber: page,
              method:
                planArtifact?.measurementMethod ??
                initialMeasurement?.method ??
                measurementMethodForUnit(unit),
              confidence:
                planArtifact?.confidence ??
                initialMeasurement?.confidence ??
                "high",
              review:
                initialMeasurement?.review === "rejected" && !planArtifact
                  ? "rejected"
                  : confirmed
                    ? "confirmed"
                    : "proposed",
              revisionStatus: revision.trim() ? "current" : "unknown",
              quantityScope,
              coverageLabel:
                quantityScope === "partial"
                  ? coverageLabel.trim() || undefined
                  : undefined,
              evidenceNote: planEvidence || undefined,
            },
          ],
        })
      : null;
  const quantityProposal =
    comparison && unit
      ? createTenderPlanQuantityProposal(comparison, unit)
      : null;

  const statusText = !comparison
    ? "Planquelle und Menge vollständig erfassen."
    : comparison.issues.includes("incomplete-plan-coverage")
      ? `Noch nicht gemessen: ${comparison.missingCoverageLabels.join(", ")}.`
      : comparison.issues.includes("duplicate-coverage-label")
        ? "Mindestens ein Planbereich ist doppelt bestätigt."
        : comparison.issues.includes("unexpected-coverage-label")
          ? "Ein bestätigter Planbereich steht nicht in der erwarteten Liste."
          : comparison.issues.includes("missing-coverage-label")
            ? "Für jede Teilmenge muss ein Planbereich angegeben werden."
            : comparison.issues.includes("mixed-quantity-scope")
              ? "Gesamtmenge und Teilmengen sind gemischt und werden nicht addiert."
              : comparison.issues.includes("multiple-total-measurements")
                ? "Mehrere Gesamtmengen sind bestätigt. Mengenart der Belege prüfen."
                : comparison.status === "matches"
                  ? `Menge stimmt innerhalb der Toleranz überein (${formatQuantity(comparison.difference ?? 0)} ${unit}).`
                  : comparison.status === "deviation"
                    ? `Abweichung: ${formatQuantity(comparison.difference ?? 0)} ${unit} (${formatQuantity(comparison.differencePercent ?? 0)} %).`
                    : comparison.status === "review-required"
                      ? "Revision erfassen und Planmenge ausdrücklich bestätigen."
                      : comparison.status === "unit-conflict"
                        ? "Einheit von LV und Planmessung stimmt nicht überein."
                        : "Noch keine prüfbare Planmenge vorhanden.";

  return (
    <details className="min-w-64">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Ruler className="h-4 w-4" aria-hidden="true" />
        Planmenge prüfen
      </summary>
      <div className="mt-2 grid gap-2">
        {!unit ? (
          <p className="text-xs text-amber-700">
            Die Einheit „{itemDraft.unit || "ohne Einheit"}“ kann nicht direkt
            aus einem Plan gemessen werden.
          </p>
        ) : null}
        {unit === "St" || unit === "m" || unit === "m2" ? (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setIsAddingPartial(false);
                setSavedDraftReviewId(null);
                setMeasurementDialogOpen(true);
              }}
            >
              <FileSearch className="h-4 w-4" aria-hidden="true" />
              {initialReview
                ? "Gespeicherte Planmessung bearbeiten"
                : "Im Plan-PDF messen"}
            </Button>
            {initialReview ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setIsAddingPartial(true);
                  setSavedDraftReviewId(null);
                  setQuantityScope("partial");
                  setCoverageLabel("");
                  setPlanQuantity("");
                  setPlanEvidence("");
                  setConfirmed(false);
                  setPlanArtifact(null);
                  setMeasurementDialogOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Weitere Teilmessung
              </Button>
            ) : null}
            {measurementDialogOpen ? (
              <Suspense fallback={null}>
                <TenderPlanMeasurementDialog
                  open={measurementDialogOpen}
                  ordinal={item.ordinal}
                  positionText={`${itemDraft.title} ${item.description}`}
                  unit={unit}
                  initialReview={initialReview}
                  initialDocument={initialDocument}
                  startFresh={isAddingPartial}
                  sharedCalibrations={planCalibrations}
                  onOpenChange={setMeasurementDialogOpen}
                  onApply={(result) => {
                    setPlanArtifact(result);
                    setPlanName(result.planName);
                    setPlanNumber(result.planNumber);
                    setRevision(result.revision);
                    setPageNumber(String(result.pageNumber));
                    setPlanQuantity(String(result.quantity));
                    setPlanEvidence(result.evidenceNote);
                    setConfirmed(false);
                    if (
                      onSavePlanReview &&
                      (!isAddingPartial || coverageLabel.trim())
                    ) {
                      const now = new Date().toISOString();
                      const reviewId = createTenderPlanReviewId(
                        tenderKey,
                        item.ordinal,
                        result.documentId,
                        result.pageNumber,
                        getPlanReviewSourceKey(
                          result.measurementMethod,
                          quantityScope,
                          coverageLabel,
                        ),
                      );
                      const calibration =
                        result.geometry.calibration &&
                        result.geometry.calibrationPoints.length === 2
                          ? {
                              id: createTenderPlanPageCalibrationId(
                                result.documentId,
                                result.revision,
                                result.pageNumber,
                              ),
                              documentId: result.documentId,
                              planName: result.planName,
                              planNumber: result.planNumber || undefined,
                              planRevision: result.revision,
                              pageNumber: result.pageNumber,
                              pageWidth: result.geometry.pageWidth,
                              pageHeight: result.geometry.pageHeight,
                              calibration: result.geometry.calibration,
                              calibrationPoints:
                                result.geometry.calibrationPoints,
                              createdAt: now,
                              updatedAt: now,
                            }
                          : undefined;
                      const shouldSaveDraft =
                        !isAddingPartial || Boolean(coverageLabel.trim());
                      const replacedReviewId =
                        !isAddingPartial &&
                        initialReview &&
                        initialReview.id !== reviewId &&
                        isSamePlanEvidenceSource(
                          initialReview.measurement.method,
                          result.measurementMethod,
                        )
                          ? initialReview.id
                          : undefined;
                      setSavedDraftReviewId(shouldSaveDraft ? reviewId : null);
                      onSavePlanReview(
                        {
                          id: reviewId,
                          tenderKey,
                          documentId: result.documentId,
                          measurement: {
                            id: `${reviewId}::measurement`,
                            lineItemOrdinal: item.ordinal,
                            quantity: result.quantity,
                            unit,
                            planName: result.planName,
                            planNumber: result.planNumber || undefined,
                            planRevision: result.revision,
                            pageNumber: result.pageNumber,
                            method: result.measurementMethod,
                            confidence: result.confidence,
                            review: "proposed",
                            revisionStatus: "current",
                            quantityScope,
                            coverageLabel:
                              quantityScope === "partial"
                                ? coverageLabel.trim() || undefined
                                : undefined,
                            evidenceNote: result.evidenceNote,
                          },
                          expectedCoverageLabels: parseCoverageLabels(
                            expectedCoverageInput,
                          ),
                          geometry: result.geometry,
                          createdAt: now,
                          updatedAt: now,
                        },
                        createPlanWorkspaceDocument(
                          result,
                          result.planNumber,
                          result.revision,
                          now,
                        ),
                        calibration,
                        replacedReviewId,
                      );
                    }
                  }}
                />
              </Suspense>
            ) : null}
          </>
        ) : null}
        <Input
          aria-label={`Planname für LV-Position ${item.ordinal}`}
          value={planName}
          placeholder="Planname"
          onChange={(event) => {
            setPlanName(event.target.value);
            setPlanEvidence("");
            setConfirmed(false);
          }}
        />
        <div className="grid grid-cols-3 gap-2">
          <Input
            aria-label={`Plannummer für LV-Position ${item.ordinal}`}
            value={planNumber}
            placeholder="Plannr."
            onChange={(event) => {
              setPlanNumber(event.target.value);
              setPlanEvidence("");
              setConfirmed(false);
            }}
          />
          <Input
            aria-label={`Planrevision für LV-Position ${item.ordinal}`}
            value={revision}
            placeholder="Revision"
            onChange={(event) => {
              setRevision(event.target.value);
              setPlanEvidence("");
              setConfirmed(false);
            }}
          />
          <Input
            aria-label={`Planseite für LV-Position ${item.ordinal}`}
            inputMode="numeric"
            value={pageNumber}
            placeholder="Seite"
            onChange={(event) => {
              setPageNumber(event.target.value);
              setPlanEvidence("");
              setConfirmed(false);
            }}
          />
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_4rem] gap-2">
          <Input
            aria-label={`Ermittelter Planwert der LV-Position ${item.ordinal}`}
            inputMode="decimal"
            value={planQuantity}
            placeholder="Gemessene Planmenge"
            disabled={!unit}
            onChange={(event) => {
              setPlanQuantity(event.target.value);
              setPlanEvidence("");
              setConfirmed(false);
            }}
          />
          <div className="flex h-9 items-center justify-center border bg-muted text-sm">
            {unit ?? "–"}
          </div>
        </div>
        <label className="grid gap-1 text-xs text-muted-foreground">
          Mengenart
          <select
            aria-label={`Mengenart der Planmessung für LV-Position ${item.ordinal}`}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            value={quantityScope}
            onChange={(event) => {
              setQuantityScope(event.target.value as TenderPlanQuantityScope);
              setConfirmed(false);
            }}
          >
            <option value="total">Gesamtmenge der LV-Position</option>
            <option value="partial">Teilmenge aus diesem Planbereich</option>
          </select>
        </label>
        {quantityScope === "partial" ? (
          <div className="grid gap-2 rounded-md border bg-muted/30 p-2">
            <Input
              aria-label={`Planbereich der Teilmenge für LV-Position ${item.ordinal}`}
              value={coverageLabel}
              placeholder="Dieser Beleg: z. B. Haus A-D"
              onChange={(event) => {
                setCoverageLabel(event.target.value);
                setConfirmed(false);
              }}
            />
            <Input
              aria-label={`Erwartete Planbereiche für LV-Position ${item.ordinal}`}
              value={expectedCoverageInput}
              placeholder="Erwartet: Haus A-D, Haus E-H"
              onChange={(event) => {
                setExpectedCoverageInput(event.target.value);
                setConfirmed(false);
              }}
            />
            <p className="text-xs text-muted-foreground">
              Erwartete Bereiche mit Komma trennen. Nur bestätigte, eindeutige
              Teilbereiche werden addiert.
            </p>
          </div>
        ) : null}
        {planEvidence ? (
          <p className="text-xs text-muted-foreground">Beleg: {planEvidence}</p>
        ) : null}
        {initialMeasurement || planArtifact ? (
          <div className="flex flex-wrap gap-1 text-xs">
            <span className="rounded border bg-muted px-2 py-0.5 text-muted-foreground">
              {getPlanEvidenceSourceLabel(
                planArtifact?.measurementMethod ?? initialMeasurement?.method,
              )}
            </span>
            <span className="rounded border bg-muted px-2 py-0.5 text-muted-foreground">
              {quantityScope === "partial" ? "Teilmenge" : "Gesamtmenge"}
            </span>
            {quantityScope === "partial" && coverageLabel.trim() ? (
              <span className="rounded border bg-muted px-2 py-0.5 text-muted-foreground">
                {coverageLabel.trim()}
              </span>
            ) : null}
            <span
              className={`rounded border px-2 py-0.5 ${
                (initialMeasurement?.review === "confirmed" || confirmed) &&
                initialMeasurement?.revisionStatus !== "superseded"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-amber-200 bg-amber-50 text-amber-800"
              }`}
            >
              {getPlanEvidenceReviewLabel(
                confirmed ? "confirmed" : initialMeasurement?.review,
                initialMeasurement?.revisionStatus,
              )}
            </span>
            {initialReview &&
            initialMeasurement?.review !== "rejected" &&
            initialMeasurement?.revisionStatus !== "superseded" ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-destructive"
                aria-label={`Planbeleg ${initialReview.measurement.planName} verwerfen`}
                title="Planbeleg verwerfen"
                onClick={() => rejectPlanReview(initialReview)}
              >
                <CircleX className="h-4 w-4" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        ) : null}
        {initialReview?.geometry?.workArea ? (
          <p className="text-xs text-muted-foreground">
            Arbeitsbereich im Plan gespeichert.
          </p>
        ) : null}
        {supersededRevisionCount ? (
          <p className="text-xs text-amber-700">
            {supersededRevisionCount} alter Planstand bleibt als Historie
            gespeichert und wird nicht in die aktuelle Menge eingerechnet.
          </p>
        ) : null}
        {revisionHistory.length > 1 ? (
          <div className="rounded-md border bg-muted/40 p-2 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">Weitere Planbelege</p>
            <ul className="mt-1 space-y-1">
              {sortPlanReviewsForDisplay(revisionHistory)
                .filter((review) => review.id !== initialReview?.id)
                .slice(0, 4)
                .map((review) => (
                  <li
                    key={review.id}
                    className="flex flex-wrap items-center gap-1"
                  >
                    <span>
                      {formatQuantity(review.measurement.quantity)}{" "}
                      {review.measurement.unit}
                    </span>
                    <span>·</span>
                    <span>
                      {getPlanEvidenceSourceLabel(review.measurement.method)}
                    </span>
                    <span>·</span>
                    <span>
                      {review.measurement.quantityScope === "partial"
                        ? "Teilmenge"
                        : "Gesamtmenge"}
                    </span>
                    {review.measurement.coverageLabel ? (
                      <>
                        <span>·</span>
                        <span>{review.measurement.coverageLabel}</span>
                      </>
                    ) : null}
                    <span>·</span>
                    <span>
                      {getPlanEvidenceReviewLabel(
                        review.measurement.review,
                        review.measurement.revisionStatus,
                      )}
                    </span>
                    {review.measurement.review !== "rejected" &&
                    review.measurement.revisionStatus !== "superseded" ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="ml-auto h-6 w-6 text-muted-foreground hover:text-destructive"
                        aria-label={`Planbeleg ${review.measurement.planName} verwerfen`}
                        title="Planbeleg verwerfen"
                        onClick={() => rejectPlanReview(review)}
                      >
                        <CircleX className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    ) : null}
                  </li>
                ))}
            </ul>
          </div>
        ) : null}
        {comparison?.expectedCoverageLabels.length ? (
          <div className="rounded-md border bg-muted/30 p-2 text-xs text-muted-foreground">
            <p>Erwartet: {comparison.expectedCoverageLabels.join(", ")}</p>
            <p>
              Bestätigt: {comparison.coveredCoverageLabels.join(", ") || "–"}
            </p>
            {comparison.missingCoverageLabels.length ? (
              <p className="font-medium text-amber-700">
                Offen: {comparison.missingCoverageLabels.join(", ")}
              </p>
            ) : (
              <p className="font-medium text-emerald-700">
                Planumfang vollständig.
              </p>
            )}
          </div>
        ) : null}
        <label className="flex items-start gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-primary"
            aria-label={`Planstand und Messung für LV-Position ${item.ordinal} bestätigen`}
            checked={confirmed}
            disabled={
              !canCompare ||
              !revision.trim() ||
              (quantityScope === "partial" && !coverageLabel.trim())
            }
            onChange={(event) => {
              const nextConfirmed = event.target.checked;
              setConfirmed(nextConfirmed);
              if (
                !nextConfirmed ||
                !canCompare ||
                !unit ||
                !onSavePlanReview ||
                (!planArtifact && !initialReview)
              ) {
                return;
              }

              const documentId =
                planArtifact?.documentId ?? initialReview?.documentId ?? "";
              const reviewId = createTenderPlanReviewId(
                tenderKey,
                item.ordinal,
                documentId,
                page,
                getPlanReviewSourceKey(
                  planArtifact?.measurementMethod ??
                    initialReview?.measurement.method,
                  quantityScope,
                  coverageLabel,
                ),
              );
              const now = new Date().toISOString();
              const replacementReviewId =
                savedDraftReviewId && savedDraftReviewId !== reviewId
                  ? savedDraftReviewId
                  : !planArtifact &&
                      !isAddingPartial &&
                      initialReview &&
                      initialReview.id !== reviewId
                    ? initialReview.id
                    : undefined;
              onSavePlanReview(
                {
                  id: reviewId,
                  tenderKey,
                  documentId,
                  measurement: {
                    id: `${reviewId}::measurement`,
                    lineItemOrdinal: item.ordinal,
                    quantity: measuredQuantity,
                    unit,
                    planName: planName.trim(),
                    planNumber: planNumber.trim() || undefined,
                    planRevision: revision.trim(),
                    pageNumber: page,
                    method:
                      planArtifact?.measurementMethod ??
                      initialReview?.measurement.method ??
                      measurementMethodForUnit(unit),
                    confidence:
                      planArtifact?.confidence ??
                      initialReview?.measurement.confidence ??
                      "high",
                    review: "confirmed",
                    revisionStatus: "current",
                    quantityScope,
                    coverageLabel:
                      quantityScope === "partial"
                        ? coverageLabel.trim()
                        : undefined,
                    evidenceNote: planEvidence || undefined,
                  },
                  expectedCoverageLabels: parseCoverageLabels(
                    expectedCoverageInput,
                  ),
                  geometry: planArtifact?.geometry ?? initialReview?.geometry,
                  createdAt: isAddingPartial
                    ? now
                    : (initialReview?.createdAt ?? now),
                  updatedAt: now,
                },
                planArtifact
                  ? createPlanWorkspaceDocument(
                      planArtifact,
                      planNumber,
                      revision,
                      now,
                    )
                  : undefined,
                undefined,
                replacementReviewId,
              );
              setIsAddingPartial(false);
              setSavedDraftReviewId(null);
            }}
          />
          Planstand und Messung wurden geprüft.
        </label>
        <p
          className={`text-xs ${comparison?.status === "deviation" ? "font-medium text-amber-700" : "text-muted-foreground"}`}
          aria-live="polite"
        >
          {statusText}
        </p>
        {quantityProposal ? (
          <div
            className={`rounded-md border p-2 text-xs ${
              quantityProposal.tone === "warning"
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : quantityProposal.tone === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : "bg-muted/50 text-muted-foreground"
            }`}
          >
            <p className="font-medium">{quantityProposal.title}</p>
            <p className="mt-1">{quantityProposal.message}</p>
            {quantityProposal.canApplyToLvQuantity &&
            quantityProposal.suggestedQuantity !== null ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() =>
                  onAdoptPlanQuantity(quantityProposal.suggestedQuantity ?? 0)
                }
              >
                Planmenge ins LV übernehmen
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </details>
  );
}

interface TenderPositionWorkbenchProps {
  tenderKey: string;
  allItemCount: number;
  items: TenderLineItem[];
  suggestionsByOrdinal: Record<string, TenderPriceSuggestion[]>;
  warnings: string[];
  itemDrafts: Record<string, TenderItemDraft>;
  recipeDrafts: Record<string, TenderRecipeDraft>;
  recipes: TenderCalculationRecipe[];
  templates: TenderExperienceRecord[];
  reviewDirty: boolean;
  automaticPlan?: TenderAutomaticCalculationPlan;
  onApplyAutomaticPlan?: () => void;
  query: string;
  filter: TenderPositionFilter;
  selectedOrdinals: string[];
  bulkTemplateId: string;
  planReviews: TenderPlanReviewRecord[];
  planDocuments: WorkspaceItem[];
  planCalibrations: TenderPlanPageCalibrationRecord[];
  onQueryChange: (value: string) => void;
  onFilterChange: (value: TenderPositionFilter) => void;
  onResetFilters: () => void;
  onSelectVisible: () => void;
  onClearSelection: () => void;
  onToggleSelection: (ordinal: string) => void;
  onBulkTemplateChange: (id: string) => void;
  onApplyBulkTemplate: () => void;
  onItemChange: (
    ordinal: string,
    field: keyof TenderItemDraft,
    value: string,
  ) => void;
  onRecipeChange: (ordinal: string, field: RecipeField, value: string) => void;
  onApplySuggestion: (
    ordinal: string,
    suggestion: TenderPriceSuggestion,
  ) => void;
  onSaveTemplate?: (
    item: TenderLineItem,
    recipe: Partial<TenderCalculationRecipe>,
  ) => void;
  onSavePlanReview?: (
    review: TenderPlanReviewRecord,
    document?: WorkspaceItem,
    calibration?: TenderPlanPageCalibrationRecord,
    replaceReviewId?: string,
  ) => void;
}

export default function TenderPositionWorkbench({
  tenderKey,
  allItemCount,
  items,
  suggestionsByOrdinal,
  warnings,
  itemDrafts,
  recipeDrafts,
  recipes,
  templates,
  reviewDirty,
  automaticPlan,
  onApplyAutomaticPlan,
  query,
  filter,
  selectedOrdinals,
  bulkTemplateId,
  planReviews,
  planDocuments,
  planCalibrations,
  onQueryChange,
  onFilterChange,
  onResetFilters,
  onSelectVisible,
  onClearSelection,
  onToggleSelection,
  onBulkTemplateChange,
  onApplyBulkTemplate,
  onItemChange,
  onRecipeChange,
  onApplySuggestion,
  onSaveTemplate,
  onSavePlanReview,
}: TenderPositionWorkbenchProps) {
  return (
    <>
      {automaticPlan && onApplyAutomaticPlan ? <TenderAutomaticCalculationPanel plan={automaticPlan} disabled={reviewDirty} onApply={onApplyAutomaticPlan} /> : null}
      <div className="flex flex-col gap-2 rounded-md border bg-muted/30 p-2 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            aria-label="Geprüfte LV-Positionen durchsuchen"
            className="pl-8"
            value={query}
            placeholder="OZ, Position, Langtext oder Einheit suchen"
            onChange={(event) => onQueryChange(event.target.value)}
          />
        </div>
        <select
          aria-label="Arbeitsstatus der LV-Positionen filtern"
          className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          value={filter}
          onChange={(event) =>
            onFilterChange(event.target.value as TenderPositionFilter)
          }
        >
          <option value="all">Alle Positionen</option>
          <option value="open">Ohne Kalkulation</option>
          <option value="warnings">Mit Prüfhinweis</option>
          <option value="optional">Bedarfspositionen</option>
          <option value="calculated">Kalkuliert</option>
        </select>
        <p
          className="shrink-0 text-xs text-muted-foreground"
          aria-live="polite"
        >
          {items.length} von {allItemCount} sichtbar
        </p>
        {query || filter !== "all" ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onResetFilters}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Filter zurücksetzen
          </Button>
        ) : null}
      </div>

      {templates.length ? (
        <div className="flex flex-col gap-2 rounded-md border bg-background p-2 sm:flex-row sm:items-center">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!items.some((item) => item.type !== "note")}
              onClick={onSelectVisible}
            >
              Sichtbare auswählen
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!selectedOrdinals.length}
              onClick={onClearSelection}
            >
              Auswahl aufheben
            </Button>
          </div>
          <p className="shrink-0 text-xs text-muted-foreground">
            {selectedOrdinals.length} ausgewählt
          </p>
          <select
            aria-label="Kalkulationsvorlage für ausgewählte LV-Positionen"
            className="h-9 min-w-52 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            value={bulkTemplateId}
            onChange={(event) => onBulkTemplateChange(event.target.value)}
          >
            <option value="">Vorlage auswählen</option>
            {templates.map((template) => (
              <option key={template.id} value={template.id}>
                {template.templateName ?? template.lineItem.title}
                {template.lineItem.unit ? ` (${template.lineItem.unit})` : ""}
              </option>
            ))}
          </select>
          <Button
            type="button"
            size="sm"
            disabled={!selectedOrdinals.length || !bulkTemplateId}
            onClick={onApplyBulkTemplate}
          >
            Vorlage anwenden
          </Button>
          <p className="text-xs text-muted-foreground">
            Nur Positionen mit gleicher Einheit und Positionsart werden
            übernommen.
          </p>
        </div>
      ) : null}

      <div className="max-h-[32rem] min-w-0 max-w-full overflow-auto rounded-md border">
        <table className="min-w-[1480px] w-full text-left text-sm">
          <thead className="bg-muted text-xs text-muted-foreground">
            <tr>
              <th className="p-2 font-medium">Auswahl / OZ</th>
              <th className="p-2 font-medium">Position</th>
              <th className="p-2 font-medium">Menge</th>
              <th className="p-2 font-medium">Planabgleich</th>
              <th className="p-2 font-medium">Kalkulation</th>
              <th className="p-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const suggestions = suggestionsByOrdinal[item.ordinal] ?? [];
              const recipeDraft = recipeDrafts[item.ordinal] ?? {};
              const itemDraft = itemDrafts[item.ordinal] ?? {
                title: item.title,
                quantity:
                  typeof item.quantity === "number"
                    ? String(item.quantity)
                    : "",
                unit: item.unit ?? "",
                type: item.type,
              };
              const revisionHistory = planReviews.filter(
                (review) =>
                  review.tenderKey === tenderKey &&
                  review.measurement.lineItemOrdinal === item.ordinal,
              );
              const sortedRevisionHistory =
                sortPlanReviewsForDisplay(revisionHistory);
              const initialPlanReview = sortedRevisionHistory[0];
              return (
                <tr key={item.ordinal} className="border-t">
                  <td className="p-2 align-top font-mono text-xs">
                    <label className="flex min-w-24 items-center gap-2">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-primary"
                        aria-label={`LV-Position ${item.ordinal} auswählen`}
                        checked={selectedOrdinals.includes(item.ordinal)}
                        disabled={item.type === "note"}
                        onChange={() => onToggleSelection(item.ordinal)}
                      />
                      <span>{item.ordinal}</span>
                    </label>
                  </td>
                  <td className="p-2 align-top">
                    <Input
                      aria-label={`Bezeichnung für LV-Position ${item.ordinal}`}
                      className="min-w-56 font-medium"
                      value={itemDraft.title}
                      onChange={(event) =>
                        onItemChange(item.ordinal, "title", event.target.value)
                      }
                    />
                    {suggestions.length ? (
                      <div className="mt-2 rounded-md border bg-muted/40 p-2">
                        <p className="text-xs text-muted-foreground">
                          {suggestions[0].origin === "company-archive"
                            ? "Geprüfter Firmenarchivwert aus "
                            : "Vorschlag aus "}
                          {suggestions[0].source === "template"
                            ? `Vorlage ${suggestions[0].templateName ?? "Kalkulation"}`
                            : (suggestions[0].sourceProjectName ??
                              "lokalen Erfahrungswerten")}{" "}
                          ({suggestions[0].confidence}, Score{" "}
                          {suggestions[0].score})
                        </p>
                        <p
                          className={`mt-1 text-xs font-medium ${
                            suggestions[0].freshness === "current"
                              ? "text-emerald-700"
                              : "text-amber-700"
                          }`}
                        >
                          {formatSuggestionFreshness(suggestions[0])}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Richtwert {formatUnitPrice(suggestions[0].suggestedUnitPrice)}
                          {itemDraft.unit ? ` je ${itemDraft.unit}` : ""} ·{" "}
                          {suggestions[0].comparisonSourceCount}{" "}
                          Preisquelle
                          {suggestions[0].comparisonSourceCount === 1 ? "" : "n"}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Fachlich freigegeben am{" "}
                          {formatSuggestionApprovalDate(
                            suggestions[0].sourceAcceptedAt,
                          )}
                          {suggestions[0].sourceCustomerName
                            ? ` · Kunde ${suggestions[0].sourceCustomerName}`
                            : ""}
                        </p>
                        {suggestions[0].priceAssessment === "outlier" ? (
                          <p className="mt-1 text-xs font-medium text-destructive">
                            Preisausreißer: {suggestions[0].priceDeviationPercent} %
                            Abweichung vom Median. Ansatz besonders prüfen.
                          </p>
                        ) : suggestions[0].priceAssessment ===
                          "insufficient-data" ? (
                          <p className="mt-1 text-xs text-amber-700">
                            Noch keine belastbare Preisbandbreite aus mindestens
                            drei Quellen.
                          </p>
                        ) : null}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="mt-2"
                          onClick={() =>
                            onApplySuggestion(
                              item.ordinal,
                              suggestions[0],
                            )
                          }
                        >
                          Vorschlag übernehmen
                        </Button>
                      </div>
                    ) : null}
                  </td>
                  <td className="p-2 align-top">
                    <div className="grid min-w-40 grid-cols-[minmax(0,1fr)_4.5rem] gap-2">
                      <Input
                        aria-label={`Menge für LV-Position ${item.ordinal}`}
                        inputMode="decimal"
                        value={itemDraft.quantity}
                        placeholder="Menge"
                        onChange={(event) =>
                          onItemChange(
                            item.ordinal,
                            "quantity",
                            event.target.value,
                          )
                        }
                      />
                      <Input
                        aria-label={`Einheit für LV-Position ${item.ordinal}`}
                        value={itemDraft.unit}
                        placeholder="Einheit"
                        onChange={(event) =>
                          onItemChange(item.ordinal, "unit", event.target.value)
                        }
                      />
                    </div>
                    {typeof item.unitPrice === "number" ? (
                      <div className="mt-1 space-y-1">
                        <p className="text-xs text-muted-foreground">
                          LV-EP {formatAmount(item.unitPrice)}
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            onRecipeChange(
                              item.ordinal,
                              "explicitUnitPrice",
                              String(item.unitPrice),
                            )
                          }
                        >
                          LV-EP übernehmen
                        </Button>
                      </div>
                    ) : null}
                    {typeof item.totalPrice === "number" ? (
                      <p className="text-xs text-muted-foreground">
                        LV-GB {formatAmount(item.totalPrice)}
                      </p>
                    ) : null}
                  </td>
                  <td className="p-2 align-top">
                    <TenderPlanQuantityCell
                      item={item}
                      itemDraft={itemDraft}
                      tenderKey={tenderKey}
                      initialReview={initialPlanReview}
                      revisionHistory={revisionHistory}
                      initialDocument={planDocuments.find(
                        (document) =>
                          document.id === initialPlanReview?.documentId,
                      )}
                      planCalibrations={planCalibrations}
                      onAdoptPlanQuantity={(quantity) =>
                        onItemChange(
                          item.ordinal,
                          "quantity",
                          String(quantity).replace(".", ","),
                        )
                      }
                      onSavePlanReview={onSavePlanReview}
                    />
                  </td>
                  <td className="min-w-80 p-2 align-top">
                    <div className="grid gap-2 sm:grid-cols-3">
                      {recipeFields.map(({ field, label, placeholder }) => (
                        <Input
                          key={field}
                          aria-label={`${label} für LV-Position ${item.ordinal}`}
                          inputMode="decimal"
                          value={recipeDraft[field] ?? ""}
                          placeholder={placeholder}
                          onChange={(event) =>
                            onRecipeChange(
                              item.ordinal,
                              field,
                              event.target.value,
                            )
                          }
                        />
                      ))}
                    </div>
                    {onSaveTemplate ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-2"
                        disabled={reviewDirty}
                        onClick={() =>
                          onSaveTemplate(
                            item,
                            recipes.find(
                              (recipe) =>
                                recipe.lineItemOrdinal === item.ordinal,
                            ) ?? { lineItemOrdinal: item.ordinal },
                          )
                        }
                      >
                        Kalkulation als Vorlage speichern
                      </Button>
                    ) : null}
                  </td>
                  <td className="p-2 align-top">
                    <label className="grid min-w-36 gap-1 text-xs text-muted-foreground">
                      Positionsart
                      <select
                        aria-label={`Positionsart für LV-Position ${item.ordinal}`}
                        className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        value={itemDraft.type}
                        onChange={(event) =>
                          onItemChange(item.ordinal, "type", event.target.value)
                        }
                      >
                        <option value="normal">Normalposition</option>
                        <option value="optional">Bedarfsposition</option>
                        <option value="note">Hinweis, nicht kalkulieren</option>
                      </select>
                    </label>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {item.confidence === "high"
                        ? "Sicher erkannt"
                        : "Bitte prüfen"}
                    </p>
                  </td>
                </tr>
              );
            })}
            {!items.length ? (
              <tr className="border-t">
                <td
                  className="p-6 text-center text-muted-foreground"
                  colSpan={6}
                >
                  Keine LV-Position passt zu Suche und Arbeitsstatus.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {warnings.length ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-medium">Prüfhinweise</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {warnings.slice(0, 5).map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
