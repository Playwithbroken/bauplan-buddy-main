import {
  createTenderPlanMeasurementProposal,
  type TenderPlanMeasurement,
  type TenderPlanQuantityUnit,
} from "@/domain/tenderPlanQuantity";

export type TenderPlanTextQuantityCandidate = {
  quantity: number;
  unit: TenderPlanQuantityUnit;
  label: string;
  confidence: TenderPlanMeasurement["confidence"];
  positionMatch?: "strong" | "partial" | "none";
  matchedPositionTerms?: string[];
};

export type TenderPlanCandidateAssignmentState =
  | "unique-strong"
  | "ambiguous-strong"
  | "partial-only"
  | "unmatched";

export type CreateTenderPlanTextProposalInput = {
  lineItemOrdinal: string;
  lvUnit: TenderPlanQuantityUnit;
  planText: string;
  planName: string;
  planNumber?: string;
  planRevision?: string;
  pageNumber: number;
};

const supportedTextUnits: TenderPlanQuantityUnit[] = ["St", "m", "m2", "m3"];

function normalizeUnit(value: string): TenderPlanQuantityUnit | null {
  const compact = value.toLocaleLowerCase("de-DE").replace(/\s+/g, "");
  if (["st", "stk", "stck", "stück", "stueck"].includes(compact)) return "St";
  if (compact === "m") return "m";
  if (["m2", "m²", "qm"].includes(compact)) return "m2";
  if (["m3", "m³", "cbm"].includes(compact)) return "m3";
  if (["st", "stk", "stck", "stück", "stueck"].includes(compact)) return "St";
  if (compact === "m") return "m";
  if (["m2", "m²", "qm"].includes(compact)) return "m2";
  if (["m3", "m³", "cbm"].includes(compact)) return "m3";
  return null;
}

function parseGermanNumber(value: string) {
  const normalized = value.trim().replace(/\./g, "").replace(",", ".");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? Math.round(parsed * 1000) / 1000 : null;
}

function normalizeSnippet(value: string) {
  return value.replace(/\s+/g, " ").trim().slice(0, 160);
}

const positionMatchStopWords = new Set([
  "anzahl",
  "einschl",
  "einschliesslich",
  "flache",
  "gesamt",
  "gesamtlaenge",
  "gemaess",
  "herstellen",
  "komplett",
  "flaeche",
  "liefern",
  "laenge",
  "lange",
  "menge",
  "montieren",
  "position",
  "stuck",
  "stueck",
  "umfang",
  "vorhanden",
]);

const technicalTermGroups = [
  ["gelander", "gelaender", "absturzsicherung", "umwehrung"],
  ["gitterrost", "rostbelag"],
  ["handlauf", "griffholm"],
  ["steigleiter", "ortsfesteleiter"],
  ["vordach", "uberdachung", "ueberdachung"],
  [
    "brandschutztur",
    "brandschutztuer",
    "feuerschutztur",
    "feuerschutztuer",
    "feuerabschluss",
  ],
  ["trittstufe", "treppenstufe"],
] as const;

function extractPositionTerms(value: string) {
  const terms = value
    .toLocaleLowerCase("de-DE")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss")
    .match(/[a-z0-9]+/g);
  return [
    ...new Set(
      (terms ?? []).filter(
        (term) =>
          term.length >= 4 &&
          !/^\d+$/.test(term) &&
          !positionMatchStopWords.has(term),
      ),
    ),
  ];
}

function directTermMatch(left: string, right: string) {
  return (
    left === right ||
    (left.length >= 5 &&
      right.length >= 5 &&
      (left.includes(right) || right.includes(left)))
  );
}

function technicalConceptIndex(term: string) {
  return technicalTermGroups.findIndex((aliases) =>
    aliases.some((alias) => directTermMatch(term, alias)),
  );
}

function termMatchKey(positionTerm: string, candidateTerm: string) {
  if (directTermMatch(positionTerm, candidateTerm)) {
    return `term:${positionTerm}`;
  }
  const positionConcept = technicalConceptIndex(positionTerm);
  const candidateConcept = technicalConceptIndex(candidateTerm);
  return positionConcept >= 0 && positionConcept === candidateConcept
    ? `concept:${positionConcept}`
    : null;
}

export function rankTenderPlanTextQuantityCandidates(
  candidates: TenderPlanTextQuantityCandidate[],
  positionText: string,
) {
  const positionTerms = extractPositionTerms(positionText);
  if (!positionTerms.length) {
    return candidates.map((candidate) => ({
      ...candidate,
      positionMatch: "none" as const,
      matchedPositionTerms: [],
    }));
  }

  const ranked = candidates.map((candidate, index) => {
    const candidateTerms = extractPositionTerms(candidate.label);
    const matchedConcepts = new Set<string>();
    const matchedPositionTerms = positionTerms.filter((positionTerm) => {
      const matchKey = candidateTerms
        .map((candidateTerm) => termMatchKey(positionTerm, candidateTerm))
        .find((key) => key !== null);
      if (!matchKey) return false;
      matchedConcepts.add(matchKey);
      return true;
    });
    return {
      candidate: {
        ...candidate,
        positionMatch:
          matchedConcepts.size >= 2
            ? ("strong" as const)
            : matchedConcepts.size === 1
              ? ("partial" as const)
              : ("none" as const),
        matchedPositionTerms,
      },
      index,
    };
  });

  const matchRank = { strong: 0, partial: 1, none: 2 } as const;
  return ranked
    .sort(
      (left, right) =>
        matchRank[left.candidate.positionMatch] -
          matchRank[right.candidate.positionMatch] || left.index - right.index,
    )
    .map(({ candidate }) => candidate);
}

export function assessTenderPlanCandidateAssignment(
  candidates: TenderPlanTextQuantityCandidate[],
): TenderPlanCandidateAssignmentState {
  const strongCount = candidates.filter(
    (candidate) => candidate.positionMatch === "strong",
  ).length;
  if (strongCount > 1) return "ambiguous-strong";
  if (strongCount === 1) return "unique-strong";
  if (
    candidates.some((candidate) => candidate.positionMatch === "partial")
  ) {
    return "partial-only";
  }
  return "unmatched";
}

export function extractTenderPlanTextQuantityCandidates(
  planText: string,
): TenderPlanTextQuantityCandidate[] {
  if (!planText.trim()) return [];
  const searchablePlanText = planText
    .replace(/länge/gi, "laenge")
    .replace(/fläche/gi, "flaeche")
    .replace(/stück/gi, "stueck")
    .replace(/m²/gi, "m2")
    .replace(/m³/gi, "m3");
  const candidates: TenderPlanTextQuantityCandidate[] = [];
  const seen = new Set<string>();
  const quantityPattern =
    /(?:menge|anzahl|länge|laenge|fläche|flaeche|umfang|gesamt)\s*[:=]?\s*(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:[,.]\d+)?)\s*(st(?:k|ck)?|stück|stueck|m\s*2|m²|qm|m\s*3|m³|cbm|m)\b/gi;

  for (const match of searchablePlanText.matchAll(quantityPattern)) {
    const quantity = parseGermanNumber(match[1] ?? "");
    const unit = normalizeUnit(match[2] ?? "");
    if (quantity === null || quantity <= 0 || !unit) continue;
    if (!supportedTextUnits.includes(unit)) continue;

    const start = Math.max(0, (match.index ?? 0) - 40);
    const end = Math.min(
      searchablePlanText.length,
      (match.index ?? 0) + match[0].length + 40,
    );
    const label = normalizeSnippet(searchablePlanText.slice(start, end));
    const key = `${quantity}:${unit}:${label.toLocaleLowerCase("de-DE")}`;
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push({
      quantity,
      unit,
      label,
      confidence: /menge|anzahl|gesamt/i.test(label) ? "medium" : "low",
    });
  }

  return candidates.slice(0, 20);
}

export function createTenderPlanTextMeasurementProposals({
  lineItemOrdinal,
  lvUnit,
  planText,
  planName,
  planNumber,
  planRevision,
  pageNumber,
}: CreateTenderPlanTextProposalInput): TenderPlanMeasurement[] {
  return extractTenderPlanTextQuantityCandidates(planText)
    .filter((candidate) => candidate.unit === lvUnit)
    .map((candidate) =>
      createTenderPlanMeasurementProposal({
        lineItemOrdinal,
        quantity: candidate.quantity,
        unit: candidate.unit,
        planName,
        planNumber,
        planRevision,
        pageNumber,
        method: "ocr",
        confidence: candidate.confidence,
        evidenceNote: `Textvorschlag aus Plan: ${candidate.label}. Manuelle Pruefung erforderlich.`,
      }),
    );
}
