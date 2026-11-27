export type CompanyArchiveSourceKind = "tender" | "calculation" | "order";

export type CompanyArchiveSourceAnalysis = {
  path: string;
  kind: CompanyArchiveSourceKind;
  status: "parsed" | "manual_review" | "failed";
  format: string;
  itemCount: number;
  pageCount?: number;
  sheetNames?: string[];
  indicators?: string[];
  warnings: string[];
};

export type CompanyArchivePositionProposal = {
  id: string;
  sourcePath: string;
  ordinal: string;
  title: string;
  description: string;
  quantity: number | null;
  unit: string | null;
  type: "normal" | "optional" | "note";
  confidence: "high" | "medium" | "low";
  warnings: string[];
  decision: "pending" | "confirmed" | "rejected";
};

export type CompanyArchiveCalculationCandidate = {
  id: string;
  sourcePath: string;
  label: string;
  sheetNames: string[];
  indicators: string[];
};

export type CompanyArchivePositionMapping = {
  positionProposalId: string;
  calculationCandidateId: string;
  mappedAt: string;
};

export type CompanyArchiveCommercialEvidence = {
  id: string;
  sourcePath: string;
  sourceKind: "calculation" | "order";
  calculationCandidateId?: string;
  label: string;
  location: string;
  valueType:
    | "unit_price"
    | "position_total"
    | "project_total"
    | "material_cost"
    | "labor_cost";
  amount: number;
  currency: "EUR";
  confidence: "high" | "medium";
  decision: "pending" | "confirmed" | "rejected";
};

export type CompanyArchiveApprovedExperience = {
  id: string;
  positionProposalId: string;
  calculationCandidateId: string;
  commercialEvidenceId: string;
  unitPrice: number;
  currency: "EUR";
  unit: string | null;
  approvedAt: string;
};

export type CompanyArchiveContentAnalysis = {
  analyzedAt: string;
  sources: CompanyArchiveSourceAnalysis[];
  positionProposals: CompanyArchivePositionProposal[];
  calculationCandidates: CompanyArchiveCalculationCandidate[];
  positionMappings: CompanyArchivePositionMapping[];
  commercialEvidence: CompanyArchiveCommercialEvidence[];
  approvedExperiences: CompanyArchiveApprovedExperience[];
};

export type CompanyArchiveUnitPriceAssessment = {
  learningEligible: boolean;
  status:
    | "eligible_without_total"
    | "consistent"
    | "not_unit_price"
    | "missing_mapping"
    | "ambiguous_mapping"
    | "ambiguous_unit_price"
    | "ambiguous_position_total"
    | "quantity_missing"
    | "conflict";
  expectedPositionTotal?: number;
  confirmedPositionTotal?: number;
  deviation?: number;
};

export function assessCompanyArchiveUnitPriceEvidence(
  analysis: Pick<
    CompanyArchiveContentAnalysis,
    "positionProposals" | "positionMappings" | "commercialEvidence"
  >,
  evidence: CompanyArchiveCommercialEvidence,
): CompanyArchiveUnitPriceAssessment {
  if (evidence.valueType !== "unit_price" || !evidence.calculationCandidateId) {
    return { learningEligible: false, status: "not_unit_price" };
  }
  const mappings = analysis.positionMappings.filter(
    (mapping) => mapping.calculationCandidateId === evidence.calculationCandidateId,
  );
  if (!mappings.length) {
    return { learningEligible: false, status: "missing_mapping" };
  }
  if (mappings.length > 1) {
    return { learningEligible: false, status: "ambiguous_mapping" };
  }
  const activeUnitPrices = analysis.commercialEvidence.filter(
    (item) =>
      item.calculationCandidateId === evidence.calculationCandidateId &&
      item.valueType === "unit_price" &&
      item.decision !== "rejected",
  );
  if (activeUnitPrices.length !== 1 || activeUnitPrices[0]?.id !== evidence.id) {
    return { learningEligible: false, status: "ambiguous_unit_price" };
  }
  const activePositionTotals = analysis.commercialEvidence.filter(
    (item) =>
      item.calculationCandidateId === evidence.calculationCandidateId &&
      item.valueType === "position_total" &&
      item.decision !== "rejected",
  );
  if (activePositionTotals.length > 1) {
    return { learningEligible: false, status: "ambiguous_position_total" };
  }
  const proposal = analysis.positionProposals.find(
    (item) => item.id === mappings[0].positionProposalId && item.decision === "confirmed",
  );
  if (!proposal?.quantity || proposal.quantity <= 0) {
    return { learningEligible: true, status: "quantity_missing" };
  }
  if (!activePositionTotals.length) {
    return { learningEligible: true, status: "eligible_without_total" };
  }
  const confirmedPositionTotal = activePositionTotals[0].amount;
  const expectedPositionTotal = Math.round(proposal.quantity * evidence.amount * 100) / 100;
  const deviation = Math.round(Math.abs(expectedPositionTotal - confirmedPositionTotal) * 100) / 100;
  const tolerance = Math.max(0.02, confirmedPositionTotal * 0.005);
  return deviation <= tolerance
    ? {
        learningEligible: true,
        status: "consistent",
        expectedPositionTotal,
        confirmedPositionTotal,
        deviation,
      }
    : {
        learningEligible: false,
        status: "conflict",
        expectedPositionTotal,
        confirmedPositionTotal,
        deviation,
      };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function strings(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

export function normalizeCompanyArchiveContentAnalysis(
  value: unknown,
): CompanyArchiveContentAnalysis | undefined {
  if (
    !isRecord(value) ||
    typeof value.analyzedAt !== "string" ||
    !Number.isFinite(Date.parse(value.analyzedAt)) ||
    !Array.isArray(value.sources) ||
    !Array.isArray(value.positionProposals)
  ) {
    return undefined;
  }

  const sources = value.sources.flatMap((source) => {
    if (
      !isRecord(source) ||
      typeof source.path !== "string" ||
      !["tender", "calculation", "order"].includes(String(source.kind)) ||
      !["parsed", "manual_review", "failed"].includes(String(source.status))
    ) {
      return [];
    }
    return [{
      path: source.path,
      kind: source.kind as CompanyArchiveSourceKind,
      status: source.status as CompanyArchiveSourceAnalysis["status"],
      format: typeof source.format === "string" ? source.format : "unbekannt",
      itemCount: typeof source.itemCount === "number" && source.itemCount >= 0
        ? source.itemCount
        : 0,
      ...(typeof source.pageCount === "number" ? { pageCount: source.pageCount } : {}),
      ...(Array.isArray(source.sheetNames) ? { sheetNames: strings(source.sheetNames) } : {}),
      ...(Array.isArray(source.indicators) ? { indicators: strings(source.indicators) } : {}),
      warnings: strings(source.warnings),
    }];
  });

  const positionProposals = value.positionProposals.flatMap((proposal) => {
    if (
      !isRecord(proposal) ||
      typeof proposal.id !== "string" ||
      typeof proposal.sourcePath !== "string" ||
      typeof proposal.ordinal !== "string" ||
      typeof proposal.title !== "string" ||
      !["normal", "optional", "note"].includes(String(proposal.type)) ||
      !["high", "medium", "low"].includes(String(proposal.confidence)) ||
      !["pending", "confirmed", "rejected"].includes(String(proposal.decision))
    ) {
      return [];
    }
    return [{
      id: proposal.id,
      sourcePath: proposal.sourcePath,
      ordinal: proposal.ordinal,
      title: proposal.title,
      description: typeof proposal.description === "string" ? proposal.description : "",
      quantity: typeof proposal.quantity === "number" && Number.isFinite(proposal.quantity)
        ? proposal.quantity
        : null,
      unit: typeof proposal.unit === "string" ? proposal.unit : null,
      type: proposal.type as CompanyArchivePositionProposal["type"],
      confidence: proposal.confidence as CompanyArchivePositionProposal["confidence"],
      warnings: strings(proposal.warnings),
      decision: proposal.decision as CompanyArchivePositionProposal["decision"],
    }];
  });

  const calculationCandidates = (Array.isArray(value.calculationCandidates)
    ? value.calculationCandidates
    : []).flatMap((candidate) => {
    if (
      !isRecord(candidate) ||
      typeof candidate.id !== "string" ||
      typeof candidate.sourcePath !== "string" ||
      typeof candidate.label !== "string"
    ) {
      return [];
    }
    return [{
      id: candidate.id,
      sourcePath: candidate.sourcePath,
      label: candidate.label,
      sheetNames: strings(candidate.sheetNames),
      indicators: strings(candidate.indicators),
    }];
  });
  const confirmedProposalIds = new Set(
    positionProposals
      .filter((proposal) => proposal.decision === "confirmed")
      .map((proposal) => proposal.id),
  );
  const candidateIds = new Set(calculationCandidates.map((candidate) => candidate.id));
  const seenProposalIds = new Set<string>();
  const positionMappings = (Array.isArray(value.positionMappings)
    ? value.positionMappings
    : []).flatMap((mapping) => {
    if (
      !isRecord(mapping) ||
      typeof mapping.positionProposalId !== "string" ||
      typeof mapping.calculationCandidateId !== "string" ||
      typeof mapping.mappedAt !== "string" ||
      !Number.isFinite(Date.parse(mapping.mappedAt)) ||
      !confirmedProposalIds.has(mapping.positionProposalId) ||
      !candidateIds.has(mapping.calculationCandidateId) ||
      seenProposalIds.has(mapping.positionProposalId)
    ) {
      return [];
    }
    seenProposalIds.add(mapping.positionProposalId);
    return [{
      positionProposalId: mapping.positionProposalId,
      calculationCandidateId: mapping.calculationCandidateId,
      mappedAt: mapping.mappedAt,
    }];
  });

  const commercialEvidence = (Array.isArray(value.commercialEvidence)
    ? value.commercialEvidence
    : []).flatMap((evidence) => {
    if (
      !isRecord(evidence) ||
      typeof evidence.id !== "string" ||
      typeof evidence.sourcePath !== "string" ||
      !["calculation", "order"].includes(String(evidence.sourceKind)) ||
      typeof evidence.label !== "string" ||
      typeof evidence.location !== "string" ||
      ![
        "unit_price",
        "position_total",
        "project_total",
        "material_cost",
        "labor_cost",
      ].includes(String(evidence.valueType)) ||
      typeof evidence.amount !== "number" ||
      !Number.isFinite(evidence.amount) ||
      evidence.amount <= 0 ||
      evidence.currency !== "EUR" ||
      !["high", "medium"].includes(String(evidence.confidence)) ||
      !["pending", "confirmed", "rejected"].includes(String(evidence.decision))
    ) {
      return [];
    }
    const calculationCandidateId = typeof evidence.calculationCandidateId === "string"
      && candidateIds.has(evidence.calculationCandidateId)
      ? evidence.calculationCandidateId
      : undefined;
    if (evidence.sourceKind === "calculation" && !calculationCandidateId) return [];
    return [{
      id: evidence.id,
      sourcePath: evidence.sourcePath,
      sourceKind: evidence.sourceKind as CompanyArchiveCommercialEvidence["sourceKind"],
      ...(calculationCandidateId ? { calculationCandidateId } : {}),
      label: evidence.label,
      location: evidence.location,
      valueType: evidence.valueType as CompanyArchiveCommercialEvidence["valueType"],
      amount: Math.round(evidence.amount * 100) / 100,
      currency: "EUR" as const,
      confidence: evidence.confidence as CompanyArchiveCommercialEvidence["confidence"],
      decision: evidence.decision as CompanyArchiveCommercialEvidence["decision"],
    }];
  });
  const evidenceIds = new Set(commercialEvidence.map((evidence) => evidence.id));
  const evidenceById = new Map(
    commercialEvidence.map((evidence) => [evidence.id, evidence]),
  );
  const proposalById = new Map(
    positionProposals.map((proposal) => [proposal.id, proposal]),
  );
  const mappingByPosition = new Map(
    positionMappings.map((mapping) => [mapping.positionProposalId, mapping]),
  );
  const mappingCountByCandidate = new Map<string, number>();
  positionMappings.forEach((mapping) => {
    mappingCountByCandidate.set(
      mapping.calculationCandidateId,
      (mappingCountByCandidate.get(mapping.calculationCandidateId) ?? 0) + 1,
    );
  });
  const normalizedAnalysis = {
    positionProposals,
    positionMappings,
    commercialEvidence,
  };
  const approvedExperiences = (Array.isArray(value.approvedExperiences)
    ? value.approvedExperiences
    : []).flatMap((experience) => {
    const evidence = typeof experience.commercialEvidenceId === "string"
      ? evidenceById.get(experience.commercialEvidenceId)
      : undefined;
    const proposal = typeof experience.positionProposalId === "string"
      ? proposalById.get(experience.positionProposalId)
      : undefined;
    if (
      !isRecord(experience) ||
      typeof experience.id !== "string" ||
      typeof experience.positionProposalId !== "string" ||
      typeof experience.calculationCandidateId !== "string" ||
      typeof experience.commercialEvidenceId !== "string" ||
      typeof experience.unitPrice !== "number" ||
      !Number.isFinite(experience.unitPrice) ||
      experience.unitPrice <= 0 ||
      experience.currency !== "EUR" ||
      !(typeof experience.unit === "string" || experience.unit === null) ||
      typeof experience.approvedAt !== "string" ||
      !Number.isFinite(Date.parse(experience.approvedAt)) ||
      !evidenceIds.has(experience.commercialEvidenceId) ||
      mappingByPosition.get(experience.positionProposalId)?.calculationCandidateId !==
        experience.calculationCandidateId ||
      !evidence ||
      evidence.decision !== "confirmed" ||
      evidence.valueType !== "unit_price" ||
      evidence.calculationCandidateId !== experience.calculationCandidateId ||
      Math.round(evidence.amount * 100) !== Math.round(experience.unitPrice * 100) ||
      mappingCountByCandidate.get(experience.calculationCandidateId) !== 1 ||
      !assessCompanyArchiveUnitPriceEvidence(
        normalizedAnalysis,
        evidence,
      ).learningEligible ||
      !proposal ||
      proposal.decision !== "confirmed" ||
      (typeof experience.unit === "string" ? experience.unit : null) !== proposal.unit
    ) {
      return [];
    }
    return [{
      id: experience.id,
      positionProposalId: experience.positionProposalId,
      calculationCandidateId: experience.calculationCandidateId,
      commercialEvidenceId: experience.commercialEvidenceId,
      unitPrice: Math.round(experience.unitPrice * 100) / 100,
      currency: "EUR" as const,
      unit: typeof experience.unit === "string" ? experience.unit : null,
      approvedAt: experience.approvedAt,
    }];
  });

  return {
    analyzedAt: value.analyzedAt,
    sources,
    positionProposals,
    calculationCandidates,
    positionMappings,
    commercialEvidence,
    approvedExperiences,
  };
}
