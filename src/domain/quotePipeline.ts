import type {
  QuotePipelineHistoryEntry,
  QuotePipelineSettings,
  QuotePipelineStatus,
  WorkspaceItem,
} from "@/domain/workspace";

export const quotePipelineStatuses: QuotePipelineStatus[] = [
  "Kalkulation in Bearbeitung",
  "Angebot abgegeben",
  "Angebot wird geprüft",
  "Rückfrage vom Kunden",
  "Nachverhandlung",
  "Entscheidung offen",
  "Mündlich zugesagt",
  "Auftrag erhalten",
  "Zurückgestellt",
  "Abgesagt",
  "Verloren",
];

export const quotePipelineDefaultProbabilities: Record<
  QuotePipelineStatus,
  number
> = {
  "Kalkulation in Bearbeitung": 10,
  "Angebot abgegeben": 20,
  "Angebot wird geprüft": 30,
  "Rückfrage vom Kunden": 40,
  Nachverhandlung: 60,
  "Entscheidung offen": 30,
  "Mündlich zugesagt": 80,
  "Auftrag erhalten": 100,
  Zurückgestellt: 10,
  Abgesagt: 0,
  Verloren: 0,
};

export const defaultQuotePipelineSettings: QuotePipelineSettings = {
  planningYear: 2026,
  targetUtilizationPercent: 85,
  constructionWeeklyHours: 80,
  workshopWeeklyHours: 400,
  assemblyWeeklyHours: 200,
};

export type QuoteCapacityArea =
  | "construction"
  | "workshop"
  | "assembly";

export const quoteCapacityAreas: Array<{
  id: QuoteCapacityArea;
  label: string;
  quoteField: "constructionHours" | "workshopHours" | "assemblyHours";
  settingsField:
    | "constructionWeeklyHours"
    | "workshopWeeklyHours"
    | "assemblyWeeklyHours";
}> = [
  {
    id: "construction",
    label: "Konstruktion",
    quoteField: "constructionHours",
    settingsField: "constructionWeeklyHours",
  },
  {
    id: "workshop",
    label: "Werkstatt",
    quoteField: "workshopHours",
    settingsField: "workshopWeeklyHours",
  },
  {
    id: "assembly",
    label: "Montage",
    quoteField: "assemblyHours",
    settingsField: "assemblyWeeklyHours",
  },
];

export type QuotePipelineUpdate = Pick<
  WorkspaceItem,
  | "pipelineStatus"
  | "winProbability"
  | "expectedDecisionDate"
  | "lastCustomerContact"
  | "nextFollowUpDate"
  | "responsibleEstimator"
  | "competitionSituation"
  | "rejectionReason"
  | "executionStart"
  | "executionEnd"
  | "constructionHours"
  | "workshopHours"
  | "assemblyHours"
  | "pipelineNotes"
>;

export type CapacityScenario = {
  secure: number;
  expected: number;
  maximum: number;
};

export type WeeklyCapacityPreview = CapacityScenario & {
  week: number;
  capacity: number;
};

export type QuotePipelineWarning = {
  code:
    | "follow_up_overdue"
    | "decision_overdue"
    | "validity_expired"
    | "execution_missing"
    | "execution_invalid"
    | "rejection_reason_missing";
  label: string;
  severity: "warning" | "critical";
};

export function buildQuotePipelineHistoryEntries(
  quote: WorkspaceItem,
  updates: Partial<QuotePipelineUpdate>,
  timestamp: string,
  createId: () => string,
): QuotePipelineHistoryEntry[] {
  const trackedFields = ["pipelineStatus", "winProbability"] as const;
  return trackedFields.flatMap((field) => {
    if (!(field in updates) || updates[field] === quote[field]) return [];
    return [
      {
        id: createId(),
        quoteId: quote.id,
        quoteTitle: quote.title,
        field,
        previousValue: quote[field] ?? null,
        nextValue: updates[field] ?? null,
        timestamp,
      },
    ];
  });
}

const clamp = (value: number, minimum: number, maximum: number) =>
  Math.min(maximum, Math.max(minimum, value));

const safeNumber = (value: unknown, fallback = 0) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, value)
    : fallback;

const isIsoDate = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

export function getDefaultPipelineStatus(quoteStatus: string) {
  if (quoteStatus === "Angenommen") return "Auftrag erhalten";
  if (quoteStatus === "Gesendet") return "Angebot abgegeben";
  return "Kalkulation in Bearbeitung";
}

export function getPipelineStatus(quote: WorkspaceItem): QuotePipelineStatus {
  return quote.pipelineStatus ?? getDefaultPipelineStatus(quote.status);
}

export function getWinProbability(quote: WorkspaceItem) {
  const status = getPipelineStatus(quote);
  return clamp(
    safeNumber(
      quote.winProbability,
      quotePipelineDefaultProbabilities[status],
    ),
    0,
    100,
  );
}

export function isWonQuote(quote: WorkspaceItem) {
  return getPipelineStatus(quote) === "Auftrag erhalten";
}

export function isClosedQuote(quote: WorkspaceItem) {
  const status = getPipelineStatus(quote);
  return status === "Abgesagt" || status === "Verloren";
}

export function getWeightedQuoteAmount(quote: WorkspaceItem) {
  const amount = safeNumber(quote.amount);
  if (isWonQuote(quote)) return amount;
  if (isClosedQuote(quote)) return 0;
  return amount * (getWinProbability(quote) / 100);
}

export function getQuoteTotalHours(quote: WorkspaceItem) {
  return (
    safeNumber(quote.constructionHours) +
    safeNumber(quote.workshopHours) +
    safeNumber(quote.assemblyHours)
  );
}

export function getWeightedQuoteHours(quote: WorkspaceItem) {
  const hours = getQuoteTotalHours(quote);
  if (isWonQuote(quote)) return hours;
  if (isClosedQuote(quote)) return 0;
  return hours * (getWinProbability(quote) / 100);
}

export function getQuotePipelineWarnings(
  quote: WorkspaceItem,
  todayIso: string,
): QuotePipelineWarning[] {
  const warnings: QuotePipelineWarning[] = [];
  const status = getPipelineStatus(quote);

  if (
    (status === "Abgesagt" || status === "Verloren") &&
    !quote.rejectionReason?.trim()
  ) {
    warnings.push({
      code: "rejection_reason_missing",
      label: "Absagegrund fehlt",
      severity: "warning",
    });
    return warnings;
  }
  if (status === "Auftrag erhalten") return warnings;

  if (isIsoDate(quote.nextFollowUpDate) && quote.nextFollowUpDate < todayIso) {
    warnings.push({
      code: "follow_up_overdue",
      label: "Nachfassen überfällig",
      severity: "critical",
    });
  }
  if (
    isIsoDate(quote.expectedDecisionDate) &&
    quote.expectedDecisionDate < todayIso
  ) {
    warnings.push({
      code: "decision_overdue",
      label: "Entscheidung überfällig",
      severity: "warning",
    });
  }
  if (isIsoDate(quote.quoteValidUntil) && quote.quoteValidUntil < todayIso) {
    warnings.push({
      code: "validity_expired",
      label: "Bindefrist abgelaufen",
      severity: "warning",
    });
  }
  if (!isIsoDate(quote.executionStart) || !isIsoDate(quote.executionEnd)) {
    warnings.push({
      code: "execution_missing",
      label: "Ausführungszeitraum fehlt",
      severity: "warning",
    });
  } else if (quote.executionStart > quote.executionEnd) {
    warnings.push({
      code: "execution_invalid",
      label: "Ausführungszeitraum ungültig",
      severity: "critical",
    });
  }

  return warnings;
}

function isoWeekData(date: Date) {
  const utcDate = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const day = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - day);
  const year = utcDate.getUTCFullYear();
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const week = Math.ceil(
    ((utcDate.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7,
  );
  return { year, week };
}

export function getIsoWeeksInYear(year: number) {
  return isoWeekData(new Date(Date.UTC(year, 11, 28))).week;
}

function executionWeeks(quote: WorkspaceItem, planningYear: number) {
  if (!isIsoDate(quote.executionStart) || !isIsoDate(quote.executionEnd)) {
    return [];
  }

  const start = new Date(`${quote.executionStart}T12:00:00Z`);
  const end = new Date(`${quote.executionEnd}T12:00:00Z`);
  if (start.getTime() > end.getTime()) return [];

  const result = new Set<number>();
  const cursor = new Date(start);
  while (cursor.getTime() <= end.getTime()) {
    const data = isoWeekData(cursor);
    if (data.year === planningYear) result.add(data.week);
    cursor.setUTCDate(cursor.getUTCDate() + 7);
  }
  const endWeek = isoWeekData(end);
  if (endWeek.year === planningYear) result.add(endWeek.week);
  return Array.from(result).sort((a, b) => a - b);
}

export function buildWeeklyCapacityPreview(
  quotes: WorkspaceItem[],
  area: QuoteCapacityArea,
  settings: QuotePipelineSettings,
): WeeklyCapacityPreview[] {
  const areaDefinition = quoteCapacityAreas.find((item) => item.id === area);
  if (!areaDefinition) return [];

  const capacity = safeNumber(settings[areaDefinition.settingsField]);
  const result = Array.from(
    { length: getIsoWeeksInYear(settings.planningYear) },
    (_, index) => ({
      week: index + 1,
      capacity,
      secure: 0,
      expected: 0,
      maximum: 0,
    }),
  );

  for (const quote of quotes) {
    if (isClosedQuote(quote)) continue;
    const weeks = executionWeeks(quote, settings.planningYear);
    if (!weeks.length) continue;

    const totalHours = safeNumber(quote[areaDefinition.quoteField]);
    const hoursPerWeek = totalHours / weeks.length;
    const probability = getWinProbability(quote) / 100;

    for (const week of weeks) {
      const row = result[week - 1];
      if (!row) continue;
      if (isWonQuote(quote)) {
        row.secure += hoursPerWeek;
        row.expected += hoursPerWeek;
        row.maximum += hoursPerWeek;
      } else {
        row.expected += hoursPerWeek * probability;
        row.maximum += hoursPerWeek;
      }
    }
  }

  return result;
}

export function normalizeQuotePipelineSettings(
  value: unknown,
): QuotePipelineSettings {
  const source =
    value && typeof value === "object"
      ? (value as Partial<QuotePipelineSettings>)
      : {};
  const planningYear = Math.round(
    safeNumber(source.planningYear, defaultQuotePipelineSettings.planningYear),
  );

  return {
    planningYear: clamp(planningYear, 2020, 2100),
    targetUtilizationPercent: clamp(
      safeNumber(
        source.targetUtilizationPercent,
        defaultQuotePipelineSettings.targetUtilizationPercent,
      ),
      1,
      100,
    ),
    constructionWeeklyHours: safeNumber(
      source.constructionWeeklyHours,
      defaultQuotePipelineSettings.constructionWeeklyHours,
    ),
    workshopWeeklyHours: safeNumber(
      source.workshopWeeklyHours,
      defaultQuotePipelineSettings.workshopWeeklyHours,
    ),
    assemblyWeeklyHours: safeNumber(
      source.assemblyWeeklyHours,
      defaultQuotePipelineSettings.assemblyWeeklyHours,
    ),
  };
}
