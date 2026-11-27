import { useState } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CompanyArchiveLearningReview } from "@/domain/companyArchiveZip";
import {
  getCompanyArchiveMappingReadiness,
  setCompanyArchivePositionMapping,
} from "@/domain/companyArchivePositionMapping";

type Props = {
  review: CompanyArchiveLearningReview;
  onUpdate: (review: CompanyArchiveLearningReview) => void;
  onNotify?: (message: string) => void;
};

export default function CompanyArchivePositionMappingPanel({
  review,
  onUpdate,
  onNotify,
}: Props) {
  const [page, setPage] = useState(0);
  const analysis = review.analysis;
  if (!analysis || !review.gates.sourceReviewComplete) return null;

  const confirmed = analysis.positionProposals.filter(
    (proposal) => proposal.decision === "confirmed",
  );
  const pageSize = 20;
  const pageCount = Math.max(1, Math.ceil(confirmed.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const visible = confirmed.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const readiness = getCompanyArchiveMappingReadiness(analysis);
  const candidateUse = new Map<string, number>();
  analysis.positionMappings.forEach((mapping) => {
    candidateUse.set(
      mapping.calculationCandidateId,
      (candidateUse.get(mapping.calculationCandidateId) ?? 0) + 1,
    );
  });

  const updateMapping = (positionProposalId: string, candidateId: string) => {
    const now = new Date().toISOString();
    try {
      const updatedAnalysis = setCompanyArchivePositionMapping(
        analysis,
        positionProposalId,
        candidateId || null,
        now,
      );
      onUpdate({
        ...review,
        updatedAt: now,
        status: "position_mapping",
        gates: {
          ...review.gates,
          positionMappingComplete: false,
          commercialApprovalComplete: false,
        },
        analysis: updatedAnalysis,
      });
    } catch (reason) {
      onNotify?.(
        reason instanceof Error
          ? reason.message
          : "Die Positionszuordnung konnte nicht gespeichert werden.",
      );
    }
  };

  const completeMapping = () => {
    if (!readiness.complete) return;
    const now = new Date().toISOString();
    onUpdate({
      ...review,
      updatedAt: now,
      status: "commercial_review",
      gates: { ...review.gates, positionMappingComplete: true },
    });
    onNotify?.(
      "Positionszuordnung abgeschlossen. Kalkulationswerte bleiben bis zur kaufmännischen Freigabe gesperrt.",
    );
  };

  return (
    <div className="space-y-3 border-t pt-3 lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h5 className="flex items-center gap-2 text-sm font-semibold">
            <Link2 className="h-4 w-4" aria-hidden="true" />
            Positionszuordnung
          </h5>
          <p className="text-xs text-muted-foreground">
            {readiness.mappedPositions} von {readiness.confirmedPositions} bestätigten LV-Positionen zugeordnet
          </p>
        </div>
        {pageCount > 1 ? (
          <div className="flex items-center gap-1">
            <Button type="button" size="icon" variant="ghost" aria-label="Vorherige Zuordnungsseite" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <span className="min-w-20 text-center text-xs text-muted-foreground">Seite {currentPage + 1} von {pageCount}</span>
            <Button type="button" size="icon" variant="ghost" aria-label="Nächste Zuordnungsseite" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        ) : null}
      </div>

      {!analysis.calculationCandidates.length ? (
        <p className="text-sm text-amber-700">
          Keine lesbare Kalkulationsquelle vorhanden. Die Positionszuordnung bleibt gesperrt.
        </p>
      ) : (
        <div className="divide-y rounded-md border">
          {visible.map((proposal) => {
            const mapping = analysis.positionMappings.find(
              (item) => item.positionProposalId === proposal.id,
            );
            const reuseCount = mapping
              ? candidateUse.get(mapping.calculationCandidateId) ?? 0
              : 0;
            return (
              <div key={proposal.id} className="grid gap-2 p-3 md:grid-cols-[minmax(0,0.9fr)_minmax(15rem,1.1fr)] md:items-center">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{proposal.ordinal} · {proposal.title}</p>
                  <p className="text-xs text-muted-foreground">{proposal.quantity ?? "Menge offen"} {proposal.unit ?? ""}</p>
                </div>
                <div className="min-w-0">
                  <label className="sr-only" htmlFor={`${review.id}-${proposal.id}-mapping`}>
                    Kalkulationsquelle für LV-Position {proposal.ordinal}
                  </label>
                  <select
                    id={`${review.id}-${proposal.id}-mapping`}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    value={mapping?.calculationCandidateId ?? ""}
                    onChange={(event) => updateMapping(proposal.id, event.target.value)}
                    disabled={review.gates.positionMappingComplete}
                  >
                    <option value="">Kalkulationsquelle auswählen</option>
                    {analysis.calculationCandidates.map((candidate) => (
                      <option key={candidate.id} value={candidate.id}>
                        {candidate.label}
                      </option>
                    ))}
                  </select>
                  {mapping && reuseCount > 1 ? (
                    <p className="mt-1 text-xs text-amber-700">
                      Diese Kalkulationsquelle ist {reuseCount}-fach zugeordnet. Fachlich prüfen.
                    </p>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Zuordnungen enthalten keine Preise und verändern kein Angebot.
        </p>
        <Button
          type="button"
          size="sm"
          disabled={!readiness.complete || review.gates.positionMappingComplete}
          onClick={completeMapping}
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          {review.gates.positionMappingComplete
            ? "Positionszuordnung abgeschlossen"
            : "Positionszuordnung abschließen"}
        </Button>
      </div>
    </div>
  );
}
