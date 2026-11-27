import type {
  CompanyArchiveApprovedExperience,
  CompanyArchiveCommercialEvidence,
  CompanyArchiveContentAnalysis,
} from "@/domain/companyArchiveAnalysisModel";
import { assessCompanyArchiveUnitPriceEvidence } from "@/domain/companyArchiveAnalysisModel";

type EvidenceValueType = CompanyArchiveCommercialEvidence["valueType"];

const LABEL_PATTERNS: Array<{ pattern: RegExp; valueType: EvidenceValueType }> = [
  { pattern: /^(einheitspreis|ep(?:\s+netto)?|preis\s+pro\s+\S+)/i, valueType: "unit_price" },
  { pattern: /^(positionssumme|positionspreis|gesamtpreis\s+position)/i, valueType: "position_total" },
  { pattern: /^(angebotssumme|auftragssumme|vertragssumme|auftragswert|pauschal(?:fest)?preis)/i, valueType: "project_total" },
  { pattern: /^materialkosten/i, valueType: "material_cost" },
  { pattern: /^(lohnkosten|personalkosten)/i, valueType: "labor_cost" },
];

function stableHash(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function parseCompanyArchiveMoney(value: unknown) {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 && value <= 1_000_000_000
      ? Math.round(value * 100) / 100
      : null;
  }
  if (typeof value !== "string") return null;
  const match = value.replace(/\u00a0/g, " ").match(/-?\s*\d[\d.\s]*(?:,\d{1,2})?|-?\s*\d+(?:\.\d{1,2})?/);
  if (!match) return null;
  const raw = match[0].replace(/\s/g, "");
  const normalized = raw.includes(",")
    ? raw.replace(/\./g, "").replace(",", ".")
    : /^-?\d{1,3}(?:\.\d{3})+$/.test(raw)
      ? raw.replace(/\./g, "")
      : raw;
  const amount = Number(normalized);
  return Number.isFinite(amount) && amount > 0 && amount <= 1_000_000_000
    ? Math.round(amount * 100) / 100
    : null;
}

export function classifyCompanyArchiveCommercialLabel(value: string) {
  const normalized = value.replace(/\s+/g, " ").replace(/[:=]+$/, "").trim();
  const match = LABEL_PATTERNS.find(({ pattern }) => pattern.test(normalized));
  return match ? { label: normalized, valueType: match.valueType } : null;
}

export function createCompanyArchiveCommercialEvidence(input: {
  sourcePath: string;
  sourceKind: CompanyArchiveCommercialEvidence["sourceKind"];
  calculationCandidateId?: string;
  label: string;
  location: string;
  valueType: EvidenceValueType;
  amount: number;
  confidence: CompanyArchiveCommercialEvidence["confidence"];
}): CompanyArchiveCommercialEvidence {
  return {
    id: `commercial-${stableHash(`${input.sourcePath.toLocaleLowerCase("de-DE")}\0${input.location}\0${input.valueType}\0${Math.round(input.amount * 100)}`)}`,
    ...input,
    amount: Math.round(input.amount * 100) / 100,
    currency: "EUR",
    decision: "pending",
  };
}

export function extractCompanyArchiveCommercialEvidenceFromText(
  sourcePath: string,
  text: string,
) {
  const evidence: CompanyArchiveCommercialEvidence[] = [];
  const lines = text.split(/\r?\n/).map((line) => line.replace(/\s+/g, " ").trim());
  lines.forEach((line, index) => {
    for (const { pattern, valueType } of LABEL_PATTERNS) {
      const labelMatch = line.match(pattern);
      if (!labelMatch) continue;
      const amount = parseCompanyArchiveMoney(line.slice(labelMatch[0].length));
      if (amount === null) continue;
      evidence.push(createCompanyArchiveCommercialEvidence({
        sourcePath,
        sourceKind: "order",
        label: labelMatch[0].trim(),
        location: `Textzeile ${index + 1}`,
        valueType,
        amount,
        confidence: "medium",
      }));
      break;
    }
  });
  return evidence;
}

export function getRelevantCompanyArchiveCommercialEvidence(
  analysis: CompanyArchiveContentAnalysis,
) {
  const mappedCandidateIds = new Set(
    analysis.positionMappings.map((mapping) => mapping.calculationCandidateId),
  );
  return analysis.commercialEvidence.filter(
    (evidence) =>
      evidence.sourceKind === "order" ||
      Boolean(
        evidence.calculationCandidateId &&
        mappedCandidateIds.has(evidence.calculationCandidateId),
      ),
  );
}

export function setCompanyArchiveCommercialEvidenceDecision(
  analysis: CompanyArchiveContentAnalysis,
  evidenceId: string,
  decision: "confirmed" | "rejected",
) {
  if (!analysis.commercialEvidence.some((evidence) => evidence.id === evidenceId)) {
    throw new Error("Der kaufmännische Prüfwert ist nicht mehr verfügbar.");
  }
  return {
    ...analysis,
    approvedExperiences: [],
    commercialEvidence: analysis.commercialEvidence.map((evidence) =>
      evidence.id === evidenceId ? { ...evidence, decision } : evidence,
    ),
  };
}

export function getCompanyArchiveCommercialReadiness(
  analysis: CompanyArchiveContentAnalysis,
) {
  const relevant = getRelevantCompanyArchiveCommercialEvidence(analysis);
  const pending = relevant.filter((evidence) => evidence.decision === "pending").length;
  const confirmed = relevant.filter((evidence) => evidence.decision === "confirmed").length;
  return {
    evidenceCount: relevant.length,
    pending,
    confirmed,
    complete: relevant.length > 0 && pending === 0 && confirmed > 0,
  };
}

export function approveCompanyArchiveCommercialEvidence(
  analysis: CompanyArchiveContentAnalysis,
  approvedAt: string,
): CompanyArchiveContentAnalysis {
  if (!Number.isFinite(Date.parse(approvedAt))) {
    throw new Error("Der Freigabezeitpunkt ist ungültig.");
  }
  if (!getCompanyArchiveCommercialReadiness(analysis).complete) {
    throw new Error("Die kaufmännische Prüfung ist noch nicht vollständig.");
  }
  const mappingsByCandidate = new Map<string, typeof analysis.positionMappings>();
  analysis.positionMappings.forEach((mapping) => {
    mappingsByCandidate.set(mapping.calculationCandidateId, [
      ...(mappingsByCandidate.get(mapping.calculationCandidateId) ?? []),
      mapping,
    ]);
  });
  const proposals = new Map(
    analysis.positionProposals.map((proposal) => [proposal.id, proposal]),
  );
  const approvedExperiences: CompanyArchiveApprovedExperience[] = [];
  getRelevantCompanyArchiveCommercialEvidence(analysis).forEach((evidence) => {
    if (
      evidence.decision !== "confirmed" ||
      evidence.valueType !== "unit_price" ||
      !evidence.calculationCandidateId
    ) return;
    const mappings = mappingsByCandidate.get(evidence.calculationCandidateId) ?? [];
    if (mappings.length !== 1) return;
    const mapping = mappings[0];
    const proposal = proposals.get(mapping.positionProposalId);
    if (!proposal || proposal.decision !== "confirmed") return;
    if (!assessCompanyArchiveUnitPriceEvidence(analysis, evidence).learningEligible) return;
    approvedExperiences.push({
      id: `archive-experience-${stableHash(`${mapping.positionProposalId}\0${evidence.id}`)}`,
      positionProposalId: mapping.positionProposalId,
      calculationCandidateId: evidence.calculationCandidateId,
      commercialEvidenceId: evidence.id,
      unitPrice: evidence.amount,
      currency: "EUR",
      unit: proposal.unit,
      approvedAt,
    });
  });
  return { ...analysis, approvedExperiences };
}
