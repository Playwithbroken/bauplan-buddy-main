import {
  excelCalculationTemplates,
  type ExcelCalculationField,
  type ExcelCalculationTemplate,
} from "./excelCalculationTemplates";
import type { CommercialLineItem } from "@/domain/workspace";
import {
  defaultCalculationProfile,
  normalizeCalculationProfile,
  type CalculationProfile,
} from "@/domain/calculationProfile";

export type ExcelCalculationValues = Record<string, string | number | boolean>;
export type ExcelCalculationValueSource = "automatic" | "manual" | "missing";

const excelCalculationValueSourceLabels: Record<ExcelCalculationValueSource, string> = {
  automatic: "Automatisch erkannt",
  manual: "Manuell geändert",
  missing: "Fehlt",
};

export function getExcelCalculationValueSourceLabel(
  source: ExcelCalculationValueSource,
) {
  return excelCalculationValueSourceLabels[source];
}

export type ExcelCalculationPreparation = {
  template: ExcelCalculationTemplate | null;
  confidence: number;
  values: ExcelCalculationValues;
  warnings: string[];
  requiresManualReview: boolean;
  canPrepareExcelRun: boolean;
  missingRequiredFields: ExcelCalculationField[];
  excelInputMap: Array<{
    fieldId: string;
    label: string;
    excelCell: string;
    value: string;
    source: ExcelCalculationValueSource;
  }>;
  outputMap: ExcelCalculationTemplate["outputs"];
  generatedPosition: {
    title: string;
    description: string;
    lvText: string;
    quantity: number | null;
    unit: string;
    unitPriceSource: string;
    totalPriceSource: string;
  } | null;
};

export type ExcelCalculationHandoff = {
  schemaVersion: 2;
  templateId: string;
  templateName: string;
  workbookFile: string;
  quantityInputCell: string;
  calculationDefaults: CalculationProfile;
  requiresManualReview: boolean;
  warnings: string[];
  inputs: Array<
    ExcelCalculationPreparation["excelInputMap"][number] & {
      typedValue: string | number | boolean | null;
    }
  >;
  outputs: ExcelCalculationTemplate["outputs"];
  generatedPosition: NonNullable<ExcelCalculationPreparation["generatedPosition"]>;
};

export type ExcelCalculationResult = {
  values: Record<string, number>;
  missingOutputs: ExcelCalculationTemplate["outputs"];
  warnings: string[];
  isComplete: boolean;
};

export type ExcelCalculationQuoteDraft = {
  title: string;
  subtitle: string;
  amount: number;
  lineItems: CommercialLineItem[];
};

const dimensionNumberPattern =
  String.raw`(\d{1,3}(?:[. ]\d{3})*(?:,\d+)?|\d+(?:[.,]\d+)?)`;
const dimensionUnitPattern = String.raw`(mm|cm|m)?`;

const numberPatterns: Record<string, RegExp[]> = {
  length: [
    new RegExp(
      String.raw`(?:laenge|lange|gesamtlaenge|ausladung|\bl\b)[^0-9]{0,12}${dimensionNumberPattern}\s*${dimensionUnitPattern}\b`,
      "i",
    ),
    new RegExp(String.raw`${dimensionNumberPattern}\s*(mm|cm|m)\b`, "i"),
  ],
  height: [
    new RegExp(
      String.raw`(?:hoehe|hohe|\bh\b)[^0-9]{0,12}${dimensionNumberPattern}\s*${dimensionUnitPattern}\b`,
      "i",
    ),
  ],
  width: [
    new RegExp(
      String.raw`(?:breite|\bb\b)[^0-9]{0,12}${dimensionNumberPattern}\s*${dimensionUnitPattern}\b`,
      "i",
    ),
  ],
  fieldCount: [
    /(?:anzahl felder|felder|gelaenderfelder)[^0-9]{0,12}(\d+)/i,
    /(\d+)\s*(?:felder|gelaenderfelder)\b/i,
  ],
  stepCount: [/(?:stufen|stufenanzahl)[^0-9]{0,12}(\d+)/i],
  stairCount: [
    /(?:anzahl|stueck|stuck)[^0-9]{0,12}(\d+)/i,
    /(\d+)\s*(?:st|stk|stck|stueck|stuck)\b/i,
  ],
  quantity: [
    /(?:anzahl|stueck|stuck)[^0-9]{0,12}(\d+)/i,
    /(\d+)\s*(?:st|stk|stck|stueck|stuck)\b/i,
  ],
};

const textOptionAliases: Record<string, Array<{ patterns: RegExp[]; options: string[] }>> = {
  material: [
    { patterns: [/\bedelstahl\b/i, /\bva\b/i], options: ["Edelstahl"] },
    { patterns: [/\baluminium\b/i, /\balu\b/i], options: ["Aluminium"] },
    { patterns: [/\bs\s*355(?:jr)?\b/i], options: ["Stahl S355", "S355"] },
    { patterns: [/\bs\s*235(?:jr)?\b/i], options: ["Stahl S235", "S235"] },
    {
      patterns: [
        /\bstahl\s+verzinkt\b/i,
        /\bverzinkt(?:e|er|es|em|en)?\s+stahl\b/i,
      ],
      options: ["Stahl verzinkt"],
    },
  ],
  surface: [
    {
      patterns: [/\bfeuerverzinkt\b/i, /\bfeuerverzink(?:t|ung)\b/i, /\bfvz\b/i, /\bverzinkt\b/i],
      options: ["verzinkt"],
    },
    { patterns: [/\bpulverbeschichtet\b/i, /\bpulverbeschichtung\b/i], options: ["pulverbeschichtet"] },
    { patterns: [/\blackiert\b/i, /\blackierung\b/i], options: ["lackiert"] },
    { patterns: [/\broh\b/i, /\bwalzblank\b/i], options: ["roh"] },
  ],
};

type InstallationExtraction = {
  value?: boolean;
  ambiguous: boolean;
};

function normalizeRequestText(value: string): string {
  return value
    .toLocaleLowerCase("de-DE")
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/\u00c3\u00a4/g, "ae")
    .replace(/\u00c3\u00b6/g, "oe")
    .replace(/\u00c3\u00bc/g, "ue")
    .replace(/\u00c3\u009f/g, "ss");
}

function normalizeNumber(raw: string, unitRaw?: string): number {
  const unit = unitRaw?.toLocaleLowerCase("de-DE");
  const compact = raw.replace(/\s+/g, "");
  const normalized =
    compact.includes(",") || /^\d{1,3}(?:\.\d{3})+$/.test(compact)
      ? compact.replace(/\./g, "").replace(",", ".")
      : compact.replace(",", ".");
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return parsed;
  if (unit === "mm") return Math.round((parsed / 1000) * 1000) / 1000;
  if (unit === "cm") return Math.round((parsed / 100) * 1000) / 1000;
  return parsed;
}

function isUsablePositiveNumber(value: number) {
  return Number.isFinite(value) && value > 0;
}

function titleCase(value: string): string {
  return value
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function stringifyValue(value: string | number | boolean | undefined) {
  if (typeof value === "boolean") {
    return value ? "ja" : "nein";
  }
  return value === undefined || value === "" ? "-" : String(value);
}

function extractDimensionPair(normalized: string) {
  const match = normalized.match(
    new RegExp(
      String.raw`(?:b\s*x\s*(?:t|tiefe|laenge)|bxt|breite\s*x\s*(?:tiefe|laenge|ausladung))[^0-9]{0,12}${dimensionNumberPattern}\s*x\s*${dimensionNumberPattern}\s*(mm|cm|m)?\b`,
      "i",
    ),
  );
  if (!match?.[1] || !match?.[2]) return null;
  const width = normalizeNumber(match[1], match[3]);
  const length = normalizeNumber(match[2], match[3]);
  if (!isUsablePositiveNumber(width) || !isUsablePositiveNumber(length)) {
    return null;
  }
  return {
    width,
    length,
  };
}

function hasDimensionPairNotation(normalized: string) {
  return /(?:b\s*x\s*(?:t|tiefe|laenge)|bxt|breite\s*x\s*(?:tiefe|laenge|ausladung))/i.test(
    normalized,
  );
}

function extractInstallation(normalized: string): InstallationExtraction {
  const positive = [
    /\binkl\.?\s*montage\b/i,
    /\binklusive\s+montage\b/i,
    /\beinschl(?:iesslich|\.)?\s+montage\b/i,
    /\bmit\s+montage\b/i,
    /\bmontage\s+(?:ja|enthalten|inklusive)\b/i,
    /(?:^|[,;])\s*montage\s*(?:[,;.]|$)/i,
  ].some((pattern) => pattern.test(normalized));
  const negative = [
    /\bohne\s+montage\b/i,
    /\bnur\s+lieferung\b/i,
    /\bmontage\s+bauseits\b/i,
    /\bbauseitige\s+montage\b/i,
    /\bmontage\s+durch\s+(?:den\s+)?auftraggeber\b/i,
  ].some((pattern) => pattern.test(normalized));
  const hasMontageReference = /\bmontage\b/i.test(normalized);

  if (positive !== negative && (positive || negative)) {
    return { value: positive, ambiguous: false };
  }
  return {
    ambiguous: hasMontageReference,
  };
}

function extractTextOption(
  field: ExcelCalculationField,
  normalized: string,
): string | undefined {
  const aliases = textOptionAliases[field.id] ?? [];
  for (const alias of aliases) {
    if (!alias.patterns.some((pattern) => pattern.test(normalized))) continue;
    const allowedOption = alias.options.find((option) =>
      field.options?.some(
        (fieldOption) => fieldOption.toLocaleLowerCase("de-DE") === option.toLocaleLowerCase("de-DE"),
      ),
    );
    if (allowedOption) return field.options?.find(
      (fieldOption) => fieldOption.toLocaleLowerCase("de-DE") === allowedOption.toLocaleLowerCase("de-DE"),
    );
  }
  return undefined;
}

function extractLocation(requestText: string): string | undefined {
  const labelledLocation = requestText.match(
    /\b(?:ort|baustelle|standort)\s*[:=-]?\s*([^,;.\r\n]{1,100})/iu,
  );
  const contextualLocation = requestText.match(
    /\b(?:montage|lieferung|einbau)\s+in\s+([^,;.\r\n]{1,100})/iu,
  );
  const location = labelledLocation?.[1] ?? contextualLocation?.[1];
  const cleaned = location?.trim().replace(/\s+/g, " ");
  return cleaned || undefined;
}

function buildRequestWarnings(
  normalized: string,
  values: ExcelCalculationValues,
) {
  const warnings: string[] = [];
  const hasExtractedNumber = Object.values(values).some(
    (value) => typeof value === "number",
  );

  if (
    hasExtractedNumber &&
    /(?:\bca\.?\b|\bcirca\b|\betwa\b|~)/i.test(normalized)
  ) {
    warnings.push(
      "Anfrage enthält Circa-Maße. Werte vor der Excel-Übergabe fachlich prüfen.",
    );
  }
  if (/(?:gem\.?\s*plan|gemaess\s*plan|laut\s*plan|planunterlagen)/i.test(normalized)) {
    warnings.push(
      "Anfrage verweist auf Planunterlagen. Fehlende oder abgeleitete Maße mit Planbeleg prüfen.",
    );
  }
  if (extractInstallation(normalized).ambiguous) {
    warnings.push(
      "Montageumfang ist nicht eindeutig. Vor der Kalkulation als enthalten oder bauseits festlegen.",
    );
  }

  return warnings;
}

function normalizePreparedValues(
  template: ExcelCalculationTemplate,
  values: ExcelCalculationValues,
) {
  const normalized: ExcelCalculationValues = {};
  for (const field of template.fields) {
    const value = values[field.id];
    if (field.type === "number") {
      const parsed =
        typeof value === "number"
          ? value
          : typeof value === "string" && value.trim()
            ? Number(value.trim().replace(",", "."))
            : NaN;
      if (isUsablePositiveNumber(parsed)) {
        normalized[field.id] = parsed;
      }
      continue;
    }
    if (field.type === "boolean") {
      if (typeof value === "boolean") normalized[field.id] = value;
      continue;
    }
    if (typeof value === "string" && value.trim()) {
      normalized[field.id] = value.trim();
    }
  }
  return normalized;
}

function adjustConfidenceForReviewState(
  confidence: number,
  warningCount: number,
  missingRequiredCount: number,
) {
  if (missingRequiredCount > 0) return Math.min(confidence, 0.45);
  if (warningCount > 0) return Math.min(confidence, 0.65);
  return confidence;
}

function buildLvText(
  template: ExcelCalculationTemplate,
  values: ExcelCalculationValues,
): string {
  const parts: string[] = [template.bauteilType];

  const material = values.material ? `aus ${values.material}` : null;
  const surface = values.surface ? String(values.surface) : null;
  const profile = values.profile ? `Profil ${values.profile}` : null;
  const height = values.height ? `Höhe ${values.height} m` : null;
  const width = values.width ? `Breite ${values.width} m` : null;
  const length = values.length ? `Länge ${values.length} m` : null;
  const special = values.specialExecution ? String(values.specialExecution) : null;
  const installation =
    values.installation === true
      ? "inkl. Montage vor Ort"
      : values.installation === false
        ? "ohne Montage"
        : null;

  for (const value of [material, profile, surface, height, width, length, special, installation]) {
    if (value) {
      parts.push(value);
    }
  }

  return `${parts.join(", ")}.`;
}

export function detectExcelCalculationTemplate(requestText: string): {
  template: ExcelCalculationTemplate | null;
  confidence: number;
} {
  const normalized = normalizeRequestText(requestText);
  let bestMatch: { template: ExcelCalculationTemplate | null; score: number } = {
    template: null,
    score: 0,
  };

  for (const template of excelCalculationTemplates) {
    const score = template.requestKeywords.reduce((sum, keyword) => {
      return normalized.includes(keyword) ? sum + 1 : sum;
    }, 0);

    if (score > bestMatch.score) {
      bestMatch = { template, score };
    }
  }

  if (!bestMatch.template) {
    return { template: null, confidence: 0 };
  }

  return {
    template: bestMatch.template,
    confidence: Math.min(0.98, 0.35 + bestMatch.score * 0.18),
  };
}

export function extractExcelCalculationValues(
  requestText: string,
  template: ExcelCalculationTemplate,
): ExcelCalculationValues {
  const normalized = normalizeRequestText(requestText);
  const values: ExcelCalculationValues = {};
  const dimensionPair = extractDimensionPair(normalized);
  const hasPairNotation = hasDimensionPairNotation(normalized);
  const hasWidthField = template.fields.some((field) => field.id === "width");
  const hasLengthField = template.fields.some((field) => field.id === "length");
  if (dimensionPair && hasWidthField) values.width = dimensionPair.width;
  if (dimensionPair && hasLengthField) values.length = dimensionPair.length;

  for (const field of template.fields) {
    if (field.type === "number") {
      if (values[field.id] !== undefined) continue;
      if (
        hasPairNotation &&
        !dimensionPair &&
        (field.id === "width" || field.id === "length")
      ) {
        continue;
      }
      const patterns = numberPatterns[field.id] ?? [];
      for (const pattern of patterns) {
        const match = normalized.match(pattern);
        if (match?.[1]) {
          const parsed = normalizeNumber(match[1], match[2]);
          if (isUsablePositiveNumber(parsed)) {
            values[field.id] = parsed;
          }
          break;
        }
      }
      continue;
    }

    if (field.type === "boolean") {
      const installation = extractInstallation(normalized);
      if (installation.value !== undefined) values[field.id] = installation.value;
      continue;
    }

    if (field.id === "location") {
      const location = extractLocation(requestText);
      if (location) values[field.id] = location;
      continue;
    }

    if (field.id === "profile") {
      const profileMatch = requestText.match(/\b(HEA\s*\d+|HEB\s*\d+|IPE\s*\d+)\b/i);
      if (profileMatch?.[1]) {
        values[field.id] = profileMatch[1].toUpperCase().replace(/\s+/g, " ");
      }
      continue;
    }

    if (field.id === "specialExecution") {
      const flags = ["glas", "sonder", "abdeckung", "blech", "gitterrost"];
      const matches = flags.filter((flag) => normalized.includes(flag));
      if (matches.length > 0) {
        values[field.id] = titleCase(matches.join(", "));
      }
      continue;
    }

    const found = extractTextOption(field, normalized);
    if (found) values[field.id] = found;
  }

  return values;
}

export function prepareExcelCalculation(
  requestText: string,
  overrides: ExcelCalculationValues = {},
): ExcelCalculationPreparation {
  const detection = detectExcelCalculationTemplate(requestText);
  if (!detection.template) {
    return {
      template: null,
      confidence: 0,
      values: overrides,
      warnings: [],
      requiresManualReview: false,
      canPrepareExcelRun: false,
      missingRequiredFields: [],
      excelInputMap: [],
      outputMap: [],
      generatedPosition: null,
    };
  }

  const extracted = extractExcelCalculationValues(requestText, detection.template);
  const values = normalizePreparedValues(detection.template, {
    ...extracted,
    ...overrides,
  });
  const warnings = buildRequestWarnings(normalizeRequestText(requestText), values);
  const missingRequiredFields = detection.template.fields.filter(
    (field) =>
      field.required &&
      (values[field.id] === undefined || values[field.id] === null || values[field.id] === ""),
  );

  const excelInputMap = detection.template.fields.map((field) => ({
    fieldId: field.id,
    label: field.label,
    excelCell: field.excelCell,
    value: stringifyValue(values[field.id]),
    source: (
      values[field.id] === undefined
        ? "missing"
        : Object.prototype.hasOwnProperty.call(overrides, field.id)
          ? "manual"
          : "automatic"
    ) as ExcelCalculationValueSource,
  }));

  const quantityValue = values[detection.template.quantityFieldId];
  const descriptionParts = detection.template.fields
    .filter((field) => ["material", "surface", "height", "length", "width", "location", "specialExecution", "profile"].includes(field.id))
    .map((field) => {
      const value = values[field.id];
      if (value === undefined || value === "") {
        return null;
      }
      const suffix = field.unit ? ` ${field.unit}` : "";
      return `${field.label}: ${value}${suffix}`;
    })
    .filter(Boolean);

  return {
    template: detection.template,
    confidence: adjustConfidenceForReviewState(
      detection.confidence,
      warnings.length,
      missingRequiredFields.length,
    ),
    values,
    warnings,
    requiresManualReview: warnings.length > 0,
    canPrepareExcelRun: missingRequiredFields.length === 0,
    missingRequiredFields,
    excelInputMap,
    outputMap: detection.template.outputs,
    generatedPosition: {
      title: detection.template.bauteilType,
      description: `${detection.template.bauteilType} - ${descriptionParts.join(" | ")}`,
      lvText: buildLvText(detection.template, values),
      quantity: typeof quantityValue === "number" ? quantityValue : null,
      unit: detection.template.unit,
      unitPriceSource: `kommt aus Excel (${detection.template.outputs.find((output) => output.id === "unitPrice")?.excelCell ?? "-"})`,
      totalPriceSource: `kommt aus Excel (${detection.template.outputs.find((output) => output.id === "totalPrice")?.excelCell ?? "-"})`,
    },
  };
}

export function buildExcelCalculationHandoff(
  preparation: ExcelCalculationPreparation,
  calculationProfile: CalculationProfile = defaultCalculationProfile,
): ExcelCalculationHandoff | null {
  if (
    !preparation.template ||
    !preparation.generatedPosition ||
    !preparation.canPrepareExcelRun
  ) {
    return null;
  }

  return {
    schemaVersion: 2,
    templateId: preparation.template.id,
    templateName: preparation.template.name,
    workbookFile: preparation.template.workbookFile,
    quantityInputCell:
      preparation.template.fields.find(
        (field) => field.id === preparation.template?.quantityFieldId,
      )?.excelCell ?? "B5",
    calculationDefaults: normalizeCalculationProfile(calculationProfile),
    requiresManualReview: preparation.requiresManualReview,
    warnings: [...preparation.warnings],
    inputs: preparation.excelInputMap.map((entry) => ({
      ...entry,
      typedValue: preparation.values[entry.fieldId] ?? null,
    })),
    outputs: preparation.outputMap.map((entry) => ({ ...entry })),
    generatedPosition: { ...preparation.generatedPosition },
  };
}

export function buildExcelCalculationQuoteDraft(
  preparation: ExcelCalculationPreparation,
  result: ExcelCalculationResult,
): ExcelCalculationQuoteDraft | null {
  const position = preparation.generatedPosition;
  const unitPrice = result.values.unitPrice;
  const quantity = position?.quantity;

  if (
    !preparation.canPrepareExcelRun ||
    preparation.requiresManualReview ||
    !position ||
    !result.isComplete ||
    result.warnings.length > 0 ||
    typeof quantity !== "number" ||
    !Number.isFinite(quantity) ||
    quantity <= 0 ||
    typeof unitPrice !== "number" ||
    !Number.isFinite(unitPrice) ||
    unitPrice <= 0 ||
    typeof result.values.totalPrice !== "number" ||
    !Number.isFinite(result.values.totalPrice) ||
    result.values.totalPrice <= 0
  ) {
    return null;
  }

  const roundedAmount = Math.round(quantity * unitPrice * 100) / 100;
  return {
    title: `Angebot ${position.title}`,
    subtitle: `Aus gepr\u00fcfter Excel-Kalkulation: ${preparation.template?.name ?? position.title}`,
    amount: roundedAmount,
    lineItems: [
      {
        id: "POS-001",
        description: position.lvText,
        quantity,
        unitPrice,
        unit: position.unit,
      },
    ],
  };
}

export async function buildExcelCalculationWorkbook(
  handoff: ExcelCalculationHandoff,
) {
  const XLSX = await import("@e965/xlsx");
  const workbook = XLSX.utils.book_new();
  const calculationSheet = XLSX.utils.aoa_to_sheet([
    ["Bauplan Buddy Excel-Übergabe"],
    ["Vorlage", handoff.templateName],
    ["Workbook-Ziel", handoff.workbookFile],
    ["Schema-Version", handoff.schemaVersion],
    [
      "Hinweis",
      "Kostenansätze je Einheit in Spalte I eintragen. Es sind keine Preise vorbelegt.",
    ],
    [
      "Rückimport",
      "Berechnung in Excel prüfen und die Arbeitsmappe vor dem Rückimport speichern.",
    ],
  ]);

  for (const input of handoff.inputs) {
    const row = input.excelCell.match(/\d+$/)?.[0];
    if (row) {
      XLSX.utils.sheet_add_aoa(calculationSheet, [[input.label]], {
        origin: `A${row}`,
      });
    }
    XLSX.utils.sheet_add_aoa(
      calculationSheet,
      [[input.typedValue === null ? "" : input.typedValue]],
      { origin: input.excelCell },
    );
  }

  for (const output of handoff.outputs) {
    const row = output.excelCell.match(/\d+$/)?.[0];
    if (row) {
      XLSX.utils.sheet_add_aoa(calculationSheet, [[output.label]], {
        origin: `E${row}`,
      });
    }
  }

  XLSX.utils.sheet_add_aoa(
    calculationSheet,
    [
      ["Kalkulationsansatz je Einheit", "Wert"],
      ["Materialkosten", ""],
      ["Lohnstunden", ""],
      ["Lohnsatz EUR/Std.", ""],
      ["Gerätekosten", ""],
      ["Nachunternehmerkosten", ""],
      ["Gemeinkosten %", ""],
      ["Risiko %", ""],
      ["Marge %", ""],
      ["Direkte Kosten", ""],
      ["Gemeinkostenbetrag", ""],
      ["Risikobetrag", ""],
      ["Margenbetrag", ""],
      ["Verkaufspreis je Einheit", ""],
    ],
    { origin: "H3" },
  );

  const companyDefaults = handoff.calculationDefaults;
  calculationSheet.I6 = {
    t: "n",
    v: companyDefaults.laborRate || "",
  };
  calculationSheet.I9 = {
    t: "n",
    v: companyDefaults.overheadPercent || "",
  };
  calculationSheet.I10 = {
    t: "n",
    v: companyDefaults.riskPercent || "",
  };
  calculationSheet.I11 = {
    t: "n",
    v: companyDefaults.marginPercent || "",
  };

  calculationSheet.I12 = { t: "n", f: "ROUND(SUM(I4,I5*I6,I7,I8),2)" };
  calculationSheet.I13 = { t: "n", f: "ROUND(I12*I9/100,2)" };
  calculationSheet.I14 = { t: "n", f: "ROUND((I12+I13)*I10/100,2)" };
  calculationSheet.I15 = {
    t: "n",
    f: "ROUND((I12+I13+I14)*I11/100,2)",
  };
  calculationSheet.I16 = { t: "n", f: "ROUND(SUM(I12:I15),2)" };
  calculationSheet.F5 = { t: "n", f: "ROUND(I12,2)" };
  calculationSheet.F6 = { t: "n", f: "ROUND(I16,2)" };
  calculationSheet.F7 = { t: "n", f: "ROUND(I16,2)" };
  calculationSheet.F8 = {
    t: "n",
    f: `ROUND(F7*${handoff.quantityInputCell},2)`,
  };

  calculationSheet["!cols"] = [
    { wch: 28 },
    { wch: 18 },
    { wch: 4 },
    { wch: 4 },
    { wch: 24 },
    { wch: 18 },
    { wch: 4 },
    { wch: 30 },
    { wch: 18 },
  ];

  const overviewSheet = XLSX.utils.aoa_to_sheet([
    ["Feld", "Excel-Zelle", "Wert", "Herkunft"],
    ...handoff.inputs.map((input) => [
      input.label,
      input.excelCell,
      input.typedValue ?? "",
      getExcelCalculationValueSourceLabel(input.source),
    ]),
    [],
    ["Erwartete Rückgabe", "Excel-Zelle"],
    ...handoff.outputs.map((output) => [output.label, output.excelCell]),
    [],
    ["LV-Text", handoff.generatedPosition.lvText],
    [
      "Rückimport",
      "Berechnung prüfen und die Arbeitsmappe vor dem Rückimport speichern.",
    ],
    [],
    ["Firmenstammdaten", "Wert"],
    ["Lohnsatz EUR/Std.", companyDefaults.laborRate || "nicht vorbelegt"],
    [
      "Gemeinkosten %",
      companyDefaults.overheadPercent || "nicht vorbelegt",
    ],
    ["Risiko %", companyDefaults.riskPercent || "nicht vorbelegt"],
    ["Marge %", companyDefaults.marginPercent || "nicht vorbelegt"],
    [
      "Prüfstatus",
      handoff.requiresManualReview ? "Prüfung erforderlich" : "Vollständig",
    ],
    ...handoff.warnings.map((warning) => ["Prüfhinweis", warning]),
  ]);

  XLSX.utils.book_append_sheet(workbook, calculationSheet, "Kalkulation");
  XLSX.utils.book_append_sheet(workbook, overviewSheet, "Übersicht");
  return XLSX.write(workbook, {
    bookType: "xlsx",
    type: "array",
  });
}

function parseExcelResultNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  if (typeof value !== "string" || !value.trim()) return null;
  const compact = value.trim().replace(/\s/g, "").replace(/(?:EUR|€)$/i, "");
  const normalized = compact.includes(",")
    ? compact.replace(/\./g, "").replace(",", ".")
    : compact;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export async function parseExcelCalculationWorkbook(
  data: ArrayBuffer | Uint8Array,
  handoff: ExcelCalculationHandoff,
): Promise<ExcelCalculationResult> {
  const XLSX = await import("@e965/xlsx");
  const workbook = XLSX.read(data, { type: "array" });
  const calculationSheet = workbook.Sheets.Kalkulation;
  if (!calculationSheet) {
    return {
      values: {},
      missingOutputs: handoff.outputs.map((output) => ({ ...output })),
      warnings: ["Das Tabellenblatt 'Kalkulation' fehlt."],
      isComplete: false,
    };
  }
  const workbookTemplateName = String(calculationSheet.B2?.v ?? "").trim();
  if (workbookTemplateName !== handoff.templateName) {
    return {
      values: {},
      missingOutputs: handoff.outputs.map((output) => ({ ...output })),
      warnings: [
        `Excel-Datei gehört nicht zur Vorlage ${handoff.templateName}.`,
      ],
      isComplete: false,
    };
  }

  const values: Record<string, number> = {};
  const missingOutputs = handoff.outputs.filter((output) => {
    const parsed = parseExcelResultNumber(calculationSheet[output.excelCell]?.v);
    if (parsed === null) return true;
    values[output.id] = parsed;
    return false;
  });
  const warnings: string[] = [];
  const quantity = handoff.generatedPosition.quantity;
  const unitPrice = values.unitPrice;
  const totalPrice = values.totalPrice;

  if (
    typeof quantity === "number" &&
    quantity > 0 &&
    unitPrice !== undefined &&
    totalPrice !== undefined
  ) {
    const expectedTotal = quantity * unitPrice;
    const tolerance = Math.max(0.02, expectedTotal * 0.005);
    if (Math.abs(expectedTotal - totalPrice) > tolerance) {
      warnings.push(
        "Gesamtpreis weicht von Menge × Einheitspreis ab. Excel-Formeln fachlich prüfen.",
      );
    }
  }

  return {
    values,
    missingOutputs,
    warnings,
    isComplete: missingOutputs.length === 0,
  };
}
