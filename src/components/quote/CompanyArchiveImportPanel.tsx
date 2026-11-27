import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  Archive,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSearch,
  Loader2,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  createCompanyArchiveLearningReview,
  inspectCompanyArchiveZip,
  type CompanyArchiveInspection,
  type CompanyArchiveLearningReview,
} from "@/domain/companyArchiveZip";
import { analyzeCompanyArchiveReviewSources } from "@/domain/companyArchiveContent";
import CompanyArchivePositionMappingPanel from "@/components/quote/CompanyArchivePositionMappingPanel";
import CompanyArchiveCommercialReviewPanel from "@/components/quote/CompanyArchiveCommercialReviewPanel";
import type { CompanyArchiveApprovedExperience } from "@/domain/companyArchiveAnalysisModel";
import { getCompanyArchiveSourceReviewReadiness } from "@/domain/companyArchivePositionMapping";
import {
  deleteCompanyArchiveLearningReview,
  loadCompanyArchiveLearningReviews,
  saveCompanyArchiveLearningReview,
} from "@/domain/companyArchiveReviewRepository";

type CompanyArchiveImportPanelProps = {
  onNotify?: (message: string) => void;
  onApproveExperiences?: (
    review: CompanyArchiveLearningReview,
    experiences: CompanyArchiveApprovedExperience[],
  ) => void;
  onReconcileExperiences?: (activeExperienceIds: string[]) => void;
};

function formatBytes(value: number) {
  if (value < 1_000_000) return `${Math.max(1, Math.round(value / 1_000))} KB`;
  if (value < 1_000_000_000) return `${(value / 1_000_000).toFixed(1)} MB`;
  return `${(value / 1_000_000_000).toFixed(1)} GB`;
}

function downloadReview(review: CompanyArchiveLearningReview) {
  const blob = new Blob([JSON.stringify(review, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${review.projectPath.split(/[\\/]/).at(-1) ?? "lernpruefung"}-lernpruefung.json`
    .replace(/[^a-z0-9._-]+/gi, "-")
    .replace(/-+/g, "-");
  anchor.click();
  URL.revokeObjectURL(url);
}

function formatReviewDate(value: string) {
  return new Intl.DateTimeFormat("de-DE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

const gateLabels: Array<{
  key: keyof CompanyArchiveLearningReview["gates"];
  label: string;
}> = [
  { key: "sourceReviewComplete", label: "Quellenprüfung" },
  { key: "positionMappingComplete", label: "Positionszuordnung" },
  { key: "commercialApprovalComplete", label: "Kaufmännische Freigabe" },
];

export default function CompanyArchiveImportPanel({
  onNotify,
  onApproveExperiences,
  onReconcileExperiences,
}: CompanyArchiveImportPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const analysisInputRef = useRef<HTMLInputElement>(null);
  const [inspection, setInspection] = useState<CompanyArchiveInspection | null>(
    null,
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [reviews, setReviews] = useState<CompanyArchiveLearningReview[]>(
    () => loadCompanyArchiveLearningReviews(localStorage),
  );
  const [expandedReviewId, setExpandedReviewId] = useState<string | null>(null);
  const [analysisReviewId, setAnalysisReviewId] = useState<string | null>(null);
  const [proposalPages, setProposalPages] = useState<Record<string, number>>({});
  const reconciledExperienceKey = useRef<string | null>(null);

  useEffect(() => {
    const activeExperienceIds = reviews
      .flatMap((review) => review.analysis?.approvedExperiences ?? [])
      .map((experience) => experience.id)
      .sort();
    const key = activeExperienceIds.join("\0");
    if (reconciledExperienceKey.current === key) return;
    reconciledExperienceKey.current = key;
    onReconcileExperiences?.(activeExperienceIds);
  }, [onReconcileExperiences, reviews]);

  const handleArchive = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setPending(true);
    setError("");
    setInspection(null);
    try {
      const result = await inspectCompanyArchiveZip(file);
      setInspection(result);
      onNotify?.(
        `${result.entryCount} Dateien lokal geprüft. ${result.index.learningCandidates} Projekt${result.index.learningCandidates === 1 ? "" : "e"} für die Lernprüfung geeignet.`,
      );
    } catch (reason) {
      const message =
        reason instanceof Error
          ? reason.message
          : "Das Firmenarchiv konnte nicht geprüft werden.";
      setError(message);
      onNotify?.(message);
    } finally {
      setPending(false);
    }
  };

  const selectAnalysisArchive = (reviewId: string) => {
    setAnalysisReviewId(reviewId);
    analysisInputRef.current?.click();
  };

  const handleAnalysisArchive = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    const review = reviews.find((item) => item.id === analysisReviewId);
    if (!file || !review) {
      setAnalysisReviewId(null);
      return;
    }
    setPending(true);
    setError("");
    try {
      const analysis = await analyzeCompanyArchiveReviewSources(file, review);
      const previousDecisions = new Map(
        review.analysis?.positionProposals.map((proposal) => [proposal.id, proposal.decision]),
      );
      const previousCommercialDecisions = new Map(
        review.analysis?.commercialEvidence.map((evidence) => [evidence.id, evidence.decision]),
      );
      const proposalIds = new Set(analysis.positionProposals.map((proposal) => proposal.id));
      const candidateIds = new Set(analysis.calculationCandidates.map((candidate) => candidate.id));
      const retainedMappings = (review.analysis?.positionMappings ?? []).filter(
        (mapping) =>
          proposalIds.has(mapping.positionProposalId) &&
          candidateIds.has(mapping.calculationCandidateId),
      );
      const updated: CompanyArchiveLearningReview = {
        ...review,
        updatedAt: analysis.analyzedAt,
        status: "source_review",
        gates: {
          sourceReviewComplete: false,
          positionMappingComplete: false,
          commercialApprovalComplete: false,
        },
        analysis: {
          ...analysis,
          positionProposals: analysis.positionProposals.map((proposal) => ({
            ...proposal,
            decision: previousDecisions.get(proposal.id) ?? proposal.decision,
          })),
          positionMappings: retainedMappings,
          commercialEvidence: analysis.commercialEvidence.map((evidence) => ({
            ...evidence,
            decision:
              previousCommercialDecisions.get(evidence.id) ?? evidence.decision,
          })),
          approvedExperiences: [],
        },
      };
      setReviews(saveCompanyArchiveLearningReview(localStorage, updated));
      setExpandedReviewId(review.id);
      setProposalPages((current) => ({ ...current, [review.id]: 0 }));
      onNotify?.(
        `${analysis.sources.length} Quellen analysiert und ${analysis.positionProposals.length} Positionsvorschlag${analysis.positionProposals.length === 1 ? "" : "e"} zur Prüfung bereitgestellt.`,
      );
    } catch (reason) {
      const message = reason instanceof Error
        ? reason.message
        : "Die ausgewählten Quellen konnten nicht analysiert werden.";
      setError(message);
      onNotify?.(message);
    } finally {
      setPending(false);
      setAnalysisReviewId(null);
    }
  };

  const updateProposalDecision = (
    review: CompanyArchiveLearningReview,
    proposalId: string,
    decision: "confirmed" | "rejected",
  ) => {
    if (!review.analysis) return;
    const positionProposals = review.analysis.positionProposals.map((proposal) =>
      proposal.id === proposalId ? { ...proposal, decision } : proposal,
    );
    const confirmedIds = new Set(
      positionProposals
        .filter((proposal) => proposal.decision === "confirmed")
        .map((proposal) => proposal.id),
    );
    const updated: CompanyArchiveLearningReview = {
      ...review,
      updatedAt: new Date().toISOString(),
      status: "source_review",
      gates: {
        sourceReviewComplete: false,
        positionMappingComplete: false,
        commercialApprovalComplete: false,
      },
      analysis: {
        ...review.analysis,
        positionProposals,
        positionMappings: review.analysis.positionMappings.filter((mapping) =>
          confirmedIds.has(mapping.positionProposalId),
        ),
        commercialEvidence: review.analysis.commercialEvidence.map((evidence) => ({
          ...evidence,
          decision: "pending",
        })),
        approvedExperiences: [],
      },
    };
    setReviews(saveCompanyArchiveLearningReview(localStorage, updated));
  };

  const completeSourceReview = (review: CompanyArchiveLearningReview) => {
    if (!review.analysis) return;
    if (!getCompanyArchiveSourceReviewReadiness(review.analysis).complete) return;
    const updated: CompanyArchiveLearningReview = {
      ...review,
      updatedAt: new Date().toISOString(),
      status: "position_mapping",
      gates: {
        sourceReviewComplete: true,
        positionMappingComplete: false,
        commercialApprovalComplete: false,
      },
    };
    setReviews(saveCompanyArchiveLearningReview(localStorage, updated));
    onNotify?.("Quellenprüfung abgeschlossen. Als Nächstes folgt die Positionszuordnung.");
  };

  const updateReview = (review: CompanyArchiveLearningReview) => {
    setReviews(saveCompanyArchiveLearningReview(localStorage, review));
  };

  const prepareReview = (projectPath: string) => {
    if (!inspection) return;
    const project = inspection.index.projects.find(
      (item) => item.projectPath === projectPath,
    );
    if (!project?.learningCandidate) return;
    const review = createCompanyArchiveLearningReview(
      inspection,
      project,
      new Date().toISOString(),
    );
    try {
      setReviews(saveCompanyArchiveLearningReview(localStorage, review));
      setExpandedReviewId(review.id);
      onNotify?.(
        "Lernprüfung lokal vorgemerkt. Preise und Positionen bleiben bis zur fachlichen Freigabe unverändert.",
      );
    } catch {
      onNotify?.(
        "Die Lernprüfung konnte nicht lokal gespeichert werden. Bitte freien Speicher prüfen.",
      );
    }
  };

  const deleteReview = (review: CompanyArchiveLearningReview) => {
    if (
      !window.confirm(
        `Lernprüfung für „${review.projectPath}“ wirklich löschen? Quelldateien und andere lokale Daten bleiben erhalten.`,
      )
    ) {
      return;
    }
    setReviews(deleteCompanyArchiveLearningReview(localStorage, review.id));
    if (expandedReviewId === review.id) setExpandedReviewId(null);
    onNotify?.("Lernprüfung wurde gelöscht.");
  };

  return (
    <Card>
      <CardHeader className="gap-2 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="text-lg">Firmenarchiv auswerten</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              Lokale Prüfung von LV, Kalkulation, Plänen und Auftrag
              {reviews.length
                ? ` · ${reviews.length} offene Lernprüfung${reviews.length === 1 ? "" : "en"}`
                : ""}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => inputRef.current?.click()}
          >
            <Archive className="h-4 w-4" aria-hidden="true" />
            {pending ? "Archiv wird geprüft" : "ZIP-Archiv auswählen"}
          </Button>
        </div>
        <input
          ref={inputRef}
          className="hidden"
          type="file"
          accept=".zip,application/zip"
          aria-label="Firmenarchiv als ZIP-Datei auswählen"
          onChange={handleArchive}
        />
        <input
          ref={analysisInputRef}
          className="hidden"
          type="file"
          accept=".zip,application/zip"
          aria-label="Ursprüngliches ZIP-Archiv für die Quellenanalyse auswählen"
          onChange={handleAnalysisArchive}
        />
      </CardHeader>
      {error ? (
        <CardContent className="px-4 pb-4 pt-0">
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        </CardContent>
      ) : null}
      {inspection ? (
        <CardContent className="space-y-4 px-4 pb-4 pt-0">
          <div className="grid gap-2 text-sm sm:grid-cols-4">
            <div>
              <p className="text-xs text-muted-foreground">Archiv</p>
              <p className="truncate font-medium" title={inspection.archiveName}>
                {inspection.archiveName}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Dateien</p>
              <p className="font-medium">{inspection.entryCount}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Entpackte Größe</p>
              <p className="font-medium">
                {formatBytes(inspection.totalUncompressedSize)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Lernkandidaten</p>
              <p className="font-medium">{inspection.index.learningCandidates}</p>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-md border border-emerald-600/30 bg-emerald-500/5 p-3 text-sm">
            <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
              aria-hidden="true"
            />
            <p>
              Quelldateien bleiben lokal. Preise werden erst nach Positionsabgleich
              und kaufmännischer Freigabe als Erfahrungswert übernommen.
            </p>
          </div>

          <div className="divide-y rounded-md border">
            {inspection.index.projects.map((project) => {
              const prepared = reviews.some(
                (review) =>
                  review.archiveName === inspection.archiveName &&
                  review.projectPath === project.projectPath,
              );
              return (
                <div
                  key={project.projectPath}
                  className="flex flex-col gap-3 p-3 md:flex-row md:items-center md:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium" title={project.projectPath}>
                      {project.projectPath}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {project.tenderFiles.length} LV · {project.calculationFiles.length}{" "}
                      Kalkulation · {project.planFiles.length} Pläne ·{" "}
                      {project.orderFiles.length} Auftrag/Nachtrag
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={prepared ? "outline" : "default"}
                      disabled={!project.learningCandidate || prepared}
                      onClick={() => prepareReview(project.projectPath)}
                    >
                      {prepared ? (
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      ) : null}
                      {prepared
                        ? "Vorgemerkt"
                        : project.learningCandidate
                          ? "Lernprüfung vormerken"
                          : "Quellen unvollständig"}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      ) : null}
      {reviews.length ? (
        <CardContent className="space-y-2 px-4 pb-4 pt-0">
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-sm font-semibold">Offene Lernprüfungen</h4>
            <span className="text-xs text-muted-foreground">
              {reviews.length} lokal gespeichert
            </span>
          </div>
          <div className="divide-y rounded-md border">
            {reviews.map((review) => {
              const expanded = expandedReviewId === review.id;
              const evidenceCount =
                review.evidence.tenderFiles.length +
                review.evidence.calculationFiles.length +
                review.evidence.planFiles.length +
                review.evidence.orderFiles.length;
              return (
                <div key={review.id} className="p-3">
                  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <button
                      type="button"
                      className="flex min-w-0 items-start gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-expanded={expanded}
                      aria-controls={`${review.id}-details`}
                      onClick={() => setExpandedReviewId(expanded ? null : review.id)}
                    >
                      {expanded ? (
                        <ChevronDown className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      )}
                      <span className="min-w-0">
                        <span className="block truncate font-medium">
                          {review.projectPath}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {evidenceCount} Quellen · {review.archiveName} · {formatReviewDate(review.updatedAt)}
                        </span>
                      </span>
                    </button>
                    <div className="flex shrink-0 gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() => selectAnalysisArchive(review.id)}
                      >
                        {pending && analysisReviewId === review.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <FileSearch className="h-4 w-4" aria-hidden="true" />
                        )}
                        {review.analysis ? "Neu analysieren" : "Quellen analysieren"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => downloadReview(review)}
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />
                        Prüfdatei
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        title="Lernprüfung löschen"
                        aria-label={`Lernprüfung ${review.projectPath} löschen`}
                        onClick={() => deleteReview(review)}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                  {expanded ? (
                    <div
                      id={`${review.id}-details`}
                      className="mt-3 grid gap-3 border-t pt-3 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,0.55fr)]"
                    >
                      <dl className="grid gap-2 text-sm sm:grid-cols-2">
                        <div>
                          <dt className="text-xs text-muted-foreground">Leistungsverzeichnisse</dt>
                          <dd className="font-medium">{review.evidence.tenderFiles.length}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Kalkulationen</dt>
                          <dd className="font-medium">{review.evidence.calculationFiles.length}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Pläne</dt>
                          <dd className="font-medium">{review.evidence.planFiles.length}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Aufträge und Nachträge</dt>
                          <dd className="font-medium">{review.evidence.orderFiles.length}</dd>
                        </div>
                      </dl>
                      <div className="space-y-2">
                        {gateLabels.map((gate) => (
                          <div
                            key={gate.key}
                            className="flex items-center justify-between gap-3 text-sm"
                          >
                            <span>{gate.label}</span>
                            <span
                              className={
                                review.gates[gate.key]
                                  ? "font-medium text-emerald-700"
                                  : "font-medium text-amber-700"
                              }
                            >
                              {review.gates[gate.key] ? "Abgeschlossen" : "Offen"}
                            </span>
                          </div>
                        ))}
                      </div>
                      {review.analysis ? (
                        <div className="space-y-3 border-t pt-3 lg:col-span-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <h5 className="text-sm font-semibold">Lokale Quellenanalyse</h5>
                              <p className="text-xs text-muted-foreground">
                                {review.analysis.sources.length} Quellen · {review.analysis.positionProposals.length} Positionsvorschlag{review.analysis.positionProposals.length === 1 ? "" : "e"}
                              </p>
                            </div>
                            <span className="text-xs text-muted-foreground">
                              {formatReviewDate(review.analysis.analyzedAt)}
                            </span>
                          </div>
                          <div className="divide-y rounded-md border">
                            {review.analysis.sources.map((source) => (
                              <div key={`${source.kind}-${source.path}`} className="grid gap-1 p-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto]">
                                <div className="min-w-0">
                                  <p className="truncate font-medium" title={source.path}>{source.path}</p>
                                  <p className="text-xs text-muted-foreground">
                                    {source.kind === "tender" ? "LV" : source.kind === "calculation" ? "Kalkulation" : "Auftrag"}
                                    {source.itemCount ? ` · ${source.itemCount} Positionen` : ""}
                                    {source.indicators?.length ? ` · ${source.indicators.join(", ")}` : ""}
                                  </p>
                                </div>
                                <span className={source.status === "failed" ? "text-xs font-medium text-destructive" : source.status === "parsed" ? "text-xs font-medium text-emerald-700" : "text-xs font-medium text-amber-700"}>
                                  {source.status === "failed" ? "Fehler" : source.status === "parsed" ? "Gelesen" : "Manuell prüfen"}
                                </span>
                              </div>
                            ))}
                          </div>
                          {review.analysis.positionProposals.length ? (() => {
                            const pageSize = 25;
                            const pageCount = Math.ceil(review.analysis.positionProposals.length / pageSize);
                            const page = Math.min(proposalPages[review.id] ?? 0, pageCount - 1);
                            const proposals = review.analysis.positionProposals.slice(page * pageSize, (page + 1) * pageSize);
                            const sourceReadiness = getCompanyArchiveSourceReviewReadiness(review.analysis);
                            const pendingCount = sourceReadiness.pendingPositions;
                            const canComplete = sourceReadiness.complete;
                            return (
                              <div className="space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="text-sm font-medium">Positionsprüfung · {pendingCount} offen</p>
                                  <div className="flex items-center gap-1">
                                    <Button type="button" size="icon" variant="ghost" aria-label="Vorherige Positionsseite" disabled={page === 0} onClick={() => setProposalPages((current) => ({ ...current, [review.id]: page - 1 }))}>
                                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                                    </Button>
                                    <span className="min-w-20 text-center text-xs text-muted-foreground">Seite {page + 1} von {pageCount}</span>
                                    <Button type="button" size="icon" variant="ghost" aria-label="Nächste Positionsseite" disabled={page + 1 >= pageCount} onClick={() => setProposalPages((current) => ({ ...current, [review.id]: page + 1 }))}>
                                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                                    </Button>
                                  </div>
                                </div>
                                <div className="divide-y rounded-md border">
                                  {proposals.map((proposal) => (
                                    <div key={proposal.id} className="grid gap-2 p-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                                      <div className="min-w-0 text-sm">
                                        <p className="font-medium">{proposal.ordinal} · {proposal.title}</p>
                                        <p className="text-xs text-muted-foreground">
                                          {proposal.quantity ?? "Menge offen"} {proposal.unit ?? ""} · Erkennung {proposal.confidence === "high" ? "hoch" : proposal.confidence === "medium" ? "mittel" : "niedrig"}
                                        </p>
                                      </div>
                                      <div className="flex gap-1">
                                        <Button type="button" size="sm" variant={proposal.decision === "confirmed" ? "default" : "outline"} onClick={() => updateProposalDecision(review, proposal.id, "confirmed")}>
                                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                                          Bestätigen
                                        </Button>
                                        <Button type="button" size="sm" variant={proposal.decision === "rejected" ? "destructive" : "outline"} onClick={() => updateProposalDecision(review, proposal.id, "rejected")}>
                                          <XCircle className="h-4 w-4" aria-hidden="true" />
                                          Verwerfen
                                        </Button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                                <div className="flex justify-end">
                                  <Button type="button" size="sm" disabled={!canComplete || review.gates.sourceReviewComplete} onClick={() => completeSourceReview(review)}>
                                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                                    {review.gates.sourceReviewComplete ? "Quellenprüfung abgeschlossen" : "Quellenprüfung abschließen"}
                                  </Button>
                                </div>
                                {!pendingCount && !sourceReadiness.confirmedPositions ? (
                                  <p className="text-sm text-amber-700">
                                    Mindestens eine passende LV-Position muss bestätigt werden.
                                  </p>
                                ) : null}
                              </div>
                            );
                          })() : (
                            <p className="text-sm text-amber-700">Keine LV-Positionen sicher erkannt. Bitte die Quellen manuell prüfen oder ein anderes LV-Format verwenden.</p>
                          )}
                        </div>
                      ) : null}
                      <CompanyArchivePositionMappingPanel
                        review={review}
                        onUpdate={updateReview}
                        onNotify={onNotify}
                      />
                      <CompanyArchiveCommercialReviewPanel
                        review={review}
                        onUpdate={updateReview}
                        onApproveExperiences={onApproveExperiences}
                        onNotify={onNotify}
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </CardContent>
      ) : null}
    </Card>
  );
}
