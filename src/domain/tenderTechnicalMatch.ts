import type { TenderLineItem } from "./tenderLv";
import { normalizeCalculationUnit } from '../../backend/common/src/purchaseCostEvidence';
export { normalizeCalculationUnit };

type Position = Pick<TenderLineItem, "title" | "description" | "unit" | "type">;

function text(position: Position) {
  // Keep decimals, signs and word order: 1,5 and 15 / "ohne Montage" and
  // "mit Montage" must not become the same technical specification.
  return `${position.title}\n${position.description}`.toLocaleLowerCase("de-DE")
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/(\d),(?=\d)/g, "$1.").replace(/\s+/g, " ").trim();
}

function materials(value: string) {
  return [
    /\b(?:edelstahl|v2a|v4a|1\.4301|1\.4404)\b/.test(value) ? "Edelstahl" : "",
    /\b(?:stahl|s235(?:jr)?|s355(?:jr)?)\b/.test(value) ? "Stahl" : "",
    /\b(?:aluminium|aluminum|alu)\b/.test(value) ? "Aluminium" : "",
  ].filter(Boolean);
}

export interface TenderTechnicalMatch {
  kind: "exact" | "similar" | "conflict";
  reasons: string[];
}

export function assessTenderTechnicalMatch(target: Position, source: Position): TenderTechnicalMatch {
  const reasons: string[] = [];
  if (!normalizeCalculationUnit(target.unit) || normalizeCalculationUnit(target.unit) !== normalizeCalculationUnit(source.unit)) {
    reasons.push("Einheiten stimmen nicht überein.");
  }
  if (target.type !== source.type || target.type === "note") reasons.push("Positionsarten stimmen nicht überein.");
  const targetText = text(target);
  const sourceText = text(source);
  const leftMaterials = materials(targetText);
  const rightMaterials = materials(sourceText);
  if (leftMaterials.length && rightMaterials.length && !leftMaterials.some(value => rightMaterials.includes(value))) {
    reasons.push("Abweichender Werkstoff.");
  }
  // Known steel grades and RAL colours are price-relevant even when almost
  // every word overlaps. Unknown specifications stay manual, not guessed.
  for (const [pattern, label] of [
    [/\bs(?:235|355)(?:jr)?\b/g, "Stahlgüte"],
    [/\bral\s*\d{4}\b/g, "RAL-Farbe"],
  ] as const) {
    const left = targetText.match(pattern)?.map(value => value.replace(/\s/g, "")) ?? [];
    const right = sourceText.match(pattern)?.map(value => value.replace(/\s/g, "")) ?? [];
    if (left.length && right.length && !left.some(value => right.includes(value))) reasons.push(`Abweichende ${label}.`);
  }
  if (reasons.length) return { kind: "conflict", reasons };
  return targetText === sourceText
    ? { kind: "exact", reasons: [] }
    : { kind: "similar", reasons: ["Langtext, Maße, Oberfläche und Montageumfang fachlich vergleichen."] };
}
