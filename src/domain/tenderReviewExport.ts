import {
  calculateTenderSummary,
  normalizeTenderCalculationRecipe,
} from "@/domain/tenderCalculation";
import type {
  TenderCalculationRecipe,
  TenderCalculationResult,
} from "@/domain/tenderCalculation";
import type { TenderImportSession } from "@/domain/tenderImportSession";
import type { TenderLineItem } from "@/domain/tenderLv";

export const TENDER_REVIEW_EXPORT_SCHEMA_VERSION = 1;

export interface TenderReviewExportItem {
  ordinal: string;
  title: string;
  description: string;
  type: TenderLineItem["type"];
  quantity: number | null;
  unit: string | null;
  sourceUnitPrice: number | null;
  sourceTotalPrice: number | null;
  confidence: TenderLineItem["confidence"];
  corrected: boolean;
  recipe: TenderCalculationRecipe | null;
  calculation: TenderCalculationResult;
  warnings: string[];
}

export interface TenderReviewExport {
  app: "Bauplan Buddy";
  type: "tender-review";
  schemaVersion: typeof TENDER_REVIEW_EXPORT_SCHEMA_VERSION;
  exportedAt: string;
  sourceFilename?: string;
  tender: {
    projectNumber?: string;
    projectName?: string;
    lvNumber?: string;
    lvName?: string;
  };
  sections: TenderImportSession["parseResult"]["document"]["sections"];
  items: TenderReviewExportItem[];
  summary: {
    netTotal: number;
    optionalTotal: number;
    itemCount: number;
    reviewRequired: boolean;
  };
  warnings: string[];
}

function escapeCsvCell(value: unknown) {
  if (value === null || value === undefined) return "";
  const rawText = Array.isArray(value) ? value.join(" | ") : String(value);
  const text = /^[=+\-@]/.test(rawText) ? `'${rawText}` : rawText;
  return `"${text.replace(/"/g, '""')}"`;
}

function csvNumber(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value)
    ? value.toFixed(2).replace(".", ",")
    : "";
}

export function buildTenderReviewExport(
  session: TenderImportSession,
  options: { exportedAt?: string; sourceFilename?: string } = {},
): TenderReviewExport {
  const document = session.parseResult.document;
  const recipeByOrdinal = new Map(
    session.appliedRecipes.map((recipe) => {
      const normalized = normalizeTenderCalculationRecipe(recipe);
      return [normalized.lineItemOrdinal, normalized] as const;
    }),
  );
  const calculation = calculateTenderSummary(
    document.items,
    session.appliedRecipes,
  );
  const calculationByOrdinal = new Map(
    calculation.items.map((item) => [item.lineItemOrdinal, item]),
  );

  const items = document.items.map((item) => ({
    ordinal: item.ordinal,
    title: item.title,
    description: item.description,
    type: item.type,
    quantity: item.quantity,
    unit: item.unit,
    sourceUnitPrice: item.unitPrice,
    sourceTotalPrice: item.totalPrice,
    confidence: item.confidence,
    corrected: session.correctedOrdinals.includes(item.ordinal),
    recipe: recipeByOrdinal.get(item.ordinal) ?? null,
    calculation: calculationByOrdinal.get(item.ordinal)!,
    warnings: calculationByOrdinal.get(item.ordinal)?.warnings ?? item.warnings,
  }));

  return {
    app: "Bauplan Buddy",
    type: "tender-review",
    schemaVersion: TENDER_REVIEW_EXPORT_SCHEMA_VERSION,
    exportedAt: options.exportedAt ?? new Date().toISOString(),
    ...(options.sourceFilename
      ? { sourceFilename: options.sourceFilename.trim() }
      : {}),
    tender: {
      ...(document.projectNumber ? { projectNumber: document.projectNumber } : {}),
      ...(document.projectName ? { projectName: document.projectName } : {}),
      ...(document.lvNumber ? { lvNumber: document.lvNumber } : {}),
      ...(document.lvName ? { lvName: document.lvName } : {}),
    },
    sections: document.sections,
    items,
    summary: {
      netTotal: calculation.netTotal,
      optionalTotal: calculation.optionalTotal,
      itemCount: items.length,
      reviewRequired: session.needsReview,
    },
    warnings: session.warnings,
  };
}

export function tenderReviewExportToCsv(value: TenderReviewExport) {
  const header = [
    "OZ",
    "Kurztext",
    "Langtext",
    "Positionsart",
    "Menge",
    "Einheit",
    "LV-EP",
    "LV-GB",
    "Material",
    "Lohnstunden",
    "Lohnsatz",
    "Gerät",
    "Nachunternehmer",
    "Gemeinkosten %",
    "Risiko %",
    "Marge %",
    "EP direkt",
    "Kalkulierter EP",
    "Positionssumme",
    "Korrigiert",
    "Erkennung",
    "Prüfhinweise",
  ];
  const rows = value.items.map((item) => {
    const recipe = item.recipe;
    return [
      item.ordinal,
      item.title,
      item.description,
      item.type,
      csvNumber(item.quantity),
      item.unit,
      csvNumber(item.sourceUnitPrice),
      csvNumber(item.sourceTotalPrice),
      csvNumber(recipe?.materialCost),
      csvNumber(recipe?.laborHours),
      csvNumber(recipe?.laborRate),
      csvNumber(recipe?.equipmentCost),
      csvNumber(recipe?.subcontractorCost),
      csvNumber(recipe?.overheadPercent),
      csvNumber(recipe?.riskPercent),
      csvNumber(recipe?.marginPercent),
      csvNumber(recipe?.explicitUnitPrice),
      csvNumber(item.calculation.unitPrice),
      csvNumber(item.calculation.totalPrice),
      item.corrected ? "ja" : "nein",
      item.confidence,
      item.warnings,
    ].map(escapeCsvCell);
  });

  return `\uFEFF${[header.map(escapeCsvCell), ...rows]
    .map((row) => row.join(";"))
    .join("\r\n")}`;
}

export function getTenderReviewFilenameStem(session: TenderImportSession) {
  const document = session.parseResult.document;
  const source = document.lvNumber || document.lvName || document.projectName || "lv";
  const safe = source
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .toLocaleLowerCase("de-DE");
  return `bauplan-buddy-lv-pruefung-${safe || "lv"}`;
}
