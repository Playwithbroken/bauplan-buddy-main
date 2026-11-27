import type {
  CompanyArchiveContentAnalysis,
  CompanyArchivePositionMapping,
} from "@/domain/companyArchiveAnalysisModel";

export type CompanyArchiveMappingReadiness = {
  confirmedPositions: number;
  mappedPositions: number;
  missingPositionIds: string[];
  complete: boolean;
};

export type CompanyArchiveSourceReviewReadiness = {
  confirmedPositions: number;
  pendingPositions: number;
  failedSources: number;
  complete: boolean;
};

export function getCompanyArchiveSourceReviewReadiness(
  analysis: CompanyArchiveContentAnalysis,
): CompanyArchiveSourceReviewReadiness {
  const confirmedPositions = analysis.positionProposals.filter(
    (proposal) => proposal.decision === "confirmed",
  ).length;
  const pendingPositions = analysis.positionProposals.filter(
    (proposal) => proposal.decision === "pending",
  ).length;
  const failedSources = analysis.sources.filter(
    (source) => source.status === "failed",
  ).length;
  return {
    confirmedPositions,
    pendingPositions,
    failedSources,
    complete:
      confirmedPositions > 0 && pendingPositions === 0 && failedSources === 0,
  };
}

export function getCompanyArchiveMappingReadiness(
  analysis: CompanyArchiveContentAnalysis,
): CompanyArchiveMappingReadiness {
  const candidateIds = new Set(
    analysis.calculationCandidates.map((candidate) => candidate.id),
  );
  const validMappings = new Map(
    analysis.positionMappings
      .filter((mapping) => candidateIds.has(mapping.calculationCandidateId))
      .map((mapping) => [mapping.positionProposalId, mapping]),
  );
  const confirmedPositions = analysis.positionProposals.filter(
    (proposal) => proposal.decision === "confirmed",
  );
  const missingPositionIds = confirmedPositions
    .filter((proposal) => !validMappings.has(proposal.id))
    .map((proposal) => proposal.id);
  return {
    confirmedPositions: confirmedPositions.length,
    mappedPositions: confirmedPositions.length - missingPositionIds.length,
    missingPositionIds,
    complete: confirmedPositions.length > 0 && missingPositionIds.length === 0,
  };
}

export function setCompanyArchivePositionMapping(
  analysis: CompanyArchiveContentAnalysis,
  positionProposalId: string,
  calculationCandidateId: string | null,
  mappedAt: string,
): CompanyArchiveContentAnalysis {
  if (!Number.isFinite(Date.parse(mappedAt))) {
    throw new Error("Der Zeitpunkt der Positionszuordnung ist ungültig.");
  }
  const proposal = analysis.positionProposals.find(
    (item) => item.id === positionProposalId,
  );
  if (!proposal || proposal.decision !== "confirmed") {
    throw new Error("Nur bestätigte LV-Positionen können zugeordnet werden.");
  }
  if (
    calculationCandidateId !== null &&
    !analysis.calculationCandidates.some(
      (candidate) => candidate.id === calculationCandidateId,
    )
  ) {
    throw new Error("Die ausgewählte Kalkulationsquelle ist nicht mehr verfügbar.");
  }
  const remaining = analysis.positionMappings.filter(
    (mapping) => mapping.positionProposalId !== positionProposalId,
  );
  const mapping: CompanyArchivePositionMapping[] = calculationCandidateId
    ? [{ positionProposalId, calculationCandidateId, mappedAt }]
    : [];
  return {
    ...analysis,
    positionMappings: [...remaining, ...mapping],
    commercialEvidence: analysis.commercialEvidence.map((evidence) => ({
      ...evidence,
      decision: "pending",
    })),
    approvedExperiences: [],
  };
}
