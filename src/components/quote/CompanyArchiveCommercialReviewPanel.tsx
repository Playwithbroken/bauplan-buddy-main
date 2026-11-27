import { BadgeEuro, CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  CompanyArchiveApprovedExperience,
  CompanyArchiveCommercialEvidence,
  CompanyArchiveUnitPriceAssessment,
} from "@/domain/companyArchiveAnalysisModel";
import { assessCompanyArchiveUnitPriceEvidence } from "@/domain/companyArchiveAnalysisModel";
import {
  approveCompanyArchiveCommercialEvidence,
  getCompanyArchiveCommercialReadiness,
  getRelevantCompanyArchiveCommercialEvidence,
  setCompanyArchiveCommercialEvidenceDecision,
} from "@/domain/companyArchiveCommercial";
import type { CompanyArchiveLearningReview } from "@/domain/companyArchiveZip";

type Props = {
  review: CompanyArchiveLearningReview;
  onUpdate: (review: CompanyArchiveLearningReview) => void;
  onApproveExperiences?: (
    review: CompanyArchiveLearningReview,
    experiences: CompanyArchiveApprovedExperience[],
  ) => void;
  onNotify?: (message: string) => void;
};

const valueTypeLabels: Record<CompanyArchiveCommercialEvidence["valueType"], string> = {
  unit_price: "Einheitspreis",
  position_total: "Positionssumme",
  project_total: "Projekt-/Vertragssumme",
  material_cost: "Materialkosten",
  labor_cost: "Lohnkosten",
};

function formatMoney(value: number) {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
  }).format(value);
}

function learningAssessmentText(assessment: CompanyArchiveUnitPriceAssessment) {
  switch (assessment.status) {
    case "consistent":
      return `Rechnerisch plausibel: Menge × Einheitspreis = ${formatMoney(assessment.expectedPositionTotal ?? 0)}`;
    case "conflict":
      return `Rechnerischer Konflikt: erwartet ${formatMoney(assessment.expectedPositionTotal ?? 0)}, erkannt ${formatMoney(assessment.confirmedPositionTotal ?? 0)}`;
    case "ambiguous_mapping":
      return "Mehrfachzuordnung: nicht als Erfahrungswert nutzbar";
    case "ambiguous_unit_price":
      return "Mehrere Einheitspreise erkannt: zuerst eindeutig verwerfen oder bestätigen";
    case "ambiguous_position_total":
      return "Mehrere Positionssummen erkannt: keine eindeutige Plausibilitätsprüfung";
    case "quantity_missing":
      return "Keine belastbare LV-Menge für eine Summenprüfung vorhanden";
    case "eligible_without_total":
      return "Keine Positionssumme erkannt; Einheitspreis bleibt einzeln prüfpflichtig";
    case "missing_mapping":
      return "Keine eindeutige Positionszuordnung vorhanden";
    default:
      return "Nur kaufmännischer Beleg, kein automatischer Erfahrungswert";
  }
}

export default function CompanyArchiveCommercialReviewPanel({
  review,
  onUpdate,
  onApproveExperiences,
  onNotify,
}: Props) {
  const analysis = review.analysis;
  if (!analysis || !review.gates.positionMappingComplete) return null;
  const evidence = getRelevantCompanyArchiveCommercialEvidence(analysis);
  const readiness = getCompanyArchiveCommercialReadiness(analysis);

  const decide = (
    evidenceId: string,
    decision: "confirmed" | "rejected",
  ) => {
    try {
      const updatedAnalysis = setCompanyArchiveCommercialEvidenceDecision(
        analysis,
        evidenceId,
        decision,
      );
      onUpdate({
        ...review,
        updatedAt: new Date().toISOString(),
        status: "commercial_review",
        gates: { ...review.gates, commercialApprovalComplete: false },
        analysis: updatedAnalysis,
      });
    } catch (reason) {
      onNotify?.(
        reason instanceof Error
          ? reason.message
          : "Der kaufmännische Prüfwert konnte nicht gespeichert werden.",
      );
    }
  };

  const approve = () => {
    if (!readiness.complete) return;
    const approvedAt = new Date().toISOString();
    try {
      const updatedAnalysis = approveCompanyArchiveCommercialEvidence(
        analysis,
        approvedAt,
      );
      const updatedReview: CompanyArchiveLearningReview = {
        ...review,
        updatedAt: approvedAt,
        status: "approved",
        gates: { ...review.gates, commercialApprovalComplete: true },
        analysis: updatedAnalysis,
      };
      onUpdate(updatedReview);
      onApproveExperiences?.(updatedReview, updatedAnalysis.approvedExperiences);
      const experienceCount = updatedAnalysis.approvedExperiences.length;
      onNotify?.(
        experienceCount === 1
          ? "1 geprüfter Einheitspreis wurde als lokaler Erfahrungswert gespeichert."
          : experienceCount > 1
            ? `${experienceCount} geprüfte Einheitspreise wurden als lokale Erfahrungswerte gespeichert.`
          : "Kaufmännische Prüfung abgeschlossen. Die bestätigten Summen bleiben reine Projektbelege.",
      );
    } catch (reason) {
      onNotify?.(
        reason instanceof Error
          ? reason.message
          : "Die kaufmännische Prüfung konnte nicht abgeschlossen werden.",
      );
    }
  };

  return (
    <div className="space-y-3 border-t pt-3 lg:col-span-2">
      <div>
        <h5 className="flex items-center gap-2 text-sm font-semibold">
          <BadgeEuro className="h-4 w-4" aria-hidden="true" />
          Kaufmännische Prüfung
        </h5>
        <p className="text-xs text-muted-foreground">
          {readiness.confirmed} bestätigt · {readiness.pending} offen · {evidence.length} Prüfwerte
        </p>
      </div>

      {!evidence.length ? (
        <p className="text-sm text-amber-700">
          Keine eindeutig beschrifteten Beträge erkannt. Die kaufmännische Freigabe bleibt gesperrt.
        </p>
      ) : (
        <div className="divide-y rounded-md border">
          {evidence.map((item) => {
            const assessment = assessCompanyArchiveUnitPriceEvidence(analysis, item);
            const learningEligible = assessment.learningEligible;
            return (
              <div key={item.id} className="grid gap-3 p-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <p className="font-medium">{formatMoney(item.amount)}</p>
                    <span className="text-xs text-muted-foreground">
                      {valueTypeLabels[item.valueType]}
                    </span>
                  </div>
                  <p className="truncate text-xs text-muted-foreground" title={item.sourcePath}>
                    {item.sourcePath} · {item.location}
                  </p>
                  <p className={learningEligible ? "text-xs text-emerald-700" : "text-xs text-muted-foreground"}>
                    {learningAssessmentText(assessment)}
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button type="button" size="sm" variant={item.decision === "confirmed" ? "default" : "outline"} aria-label={`${valueTypeLabels[item.valueType]} ${formatMoney(item.amount)} bestätigen`} disabled={review.gates.commercialApprovalComplete} onClick={() => decide(item.id, "confirmed")}>
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Bestätigen
                  </Button>
                  <Button type="button" size="sm" variant={item.decision === "rejected" ? "destructive" : "outline"} aria-label={`${valueTypeLabels[item.valueType]} ${formatMoney(item.amount)} verwerfen`} disabled={review.gates.commercialApprovalComplete} onClick={() => decide(item.id, "rejected")}>
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    Verwerfen
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Projekt- und Gesamtsummen werden niemals als Einheitspreis gelernt.
        </p>
        <Button type="button" size="sm" disabled={!readiness.complete || review.gates.commercialApprovalComplete} onClick={approve}>
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          {review.gates.commercialApprovalComplete
            ? "Kaufmännische Prüfung abgeschlossen"
            : "Kaufmännische Prüfung abschließen"}
        </Button>
      </div>
    </div>
  );
}
