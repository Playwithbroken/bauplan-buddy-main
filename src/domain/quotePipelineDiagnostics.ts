export const quotePipelineDiagnosticsStorageKey =
  "bauplan_quote_pipeline_pilot_diagnostics_v1";

export type QuotePipelineDiagnosticEventType =
  | "load_started"
  | "load_succeeded"
  | "load_failed"
  | "quote_write_started"
  | "quote_write_succeeded"
  | "quote_write_failed"
  | "quote_write_conflict"
  | "settings_write_started"
  | "settings_write_succeeded"
  | "settings_write_failed"
  | "settings_write_conflict"
  | "mapping_blocked";

export interface QuotePipelineDiagnosticEvent {
  type: QuotePipelineDiagnosticEventType;
  timestamp: string;
  durationMs?: number;
}

export interface QuotePipelineDiagnostics {
  schemaVersion: 1;
  createdAt: string;
  updatedAt: string;
  counters: {
    loadAttempts: number;
    loadSuccesses: number;
    loadFailures: number;
    quoteWriteAttempts: number;
    quoteWriteSuccesses: number;
    quoteWriteFailures: number;
    settingsWriteAttempts: number;
    settingsWriteSuccesses: number;
    settingsWriteFailures: number;
    conflicts: number;
    mappingBlocks: number;
  };
  loadDuration: {
    lastMs: number | null;
    maximumMs: number | null;
  };
  recentEvents: QuotePipelineDiagnosticEvent[];
}

export type QuotePipelinePilotReadinessStatus =
  | "insufficient_data"
  | "go"
  | "observe"
  | "no_go";

export type QuotePipelinePilotReadinessReason =
  | "minimum_load_sample_missing"
  | "minimum_write_sample_missing"
  | "load_failure_rate_elevated"
  | "load_failure_rate_critical"
  | "write_failure_rate_elevated"
  | "write_failure_rate_critical"
  | "conflict_rate_elevated"
  | "conflict_rate_critical"
  | "load_duration_elevated"
  | "load_duration_critical"
  | "mapping_block_observed";

export const quotePipelinePilotReadinessThresholds = {
  minimumLoadAttempts: 5,
  minimumWriteAttempts: 10,
  observeLoadFailurePercent: 5,
  noGoLoadFailurePercent: 20,
  observeWriteFailurePercent: 2,
  noGoWriteFailurePercent: 10,
  observeConflictPercent: 2,
  noGoConflictPercent: 5,
  observeLoadDurationMs: 4_000,
  noGoLoadDurationMs: 8_000,
} as const;

export interface QuotePipelinePilotReadiness {
  status: QuotePipelinePilotReadinessStatus;
  reasons: QuotePipelinePilotReadinessReason[];
  sample: {
    loadAttempts: number;
    writeAttempts: number;
    minimumLoadAttempts: number;
    minimumWriteAttempts: number;
  };
  metrics: {
    loadFailurePercent: number | null;
    writeFailurePercent: number | null;
    conflictPercent: number | null;
    maximumLoadDurationMs: number | null;
  };
  thresholds: typeof quotePipelinePilotReadinessThresholds;
}

type DiagnosticEventInput = {
  type: QuotePipelineDiagnosticEventType;
  timestamp: string;
  durationMs?: number;
};

const diagnosticEventTypes = new Set<QuotePipelineDiagnosticEventType>([
  "load_started",
  "load_succeeded",
  "load_failed",
  "quote_write_started",
  "quote_write_succeeded",
  "quote_write_failed",
  "quote_write_conflict",
  "settings_write_started",
  "settings_write_succeeded",
  "settings_write_failed",
  "settings_write_conflict",
  "mapping_blocked",
]);

const isIsoTimestamp = (value: unknown): value is string =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value) &&
  Number.isFinite(Date.parse(value));

const emptyCounters = (): QuotePipelineDiagnostics["counters"] => ({
  loadAttempts: 0,
  loadSuccesses: 0,
  loadFailures: 0,
  quoteWriteAttempts: 0,
  quoteWriteSuccesses: 0,
  quoteWriteFailures: 0,
  settingsWriteAttempts: 0,
  settingsWriteSuccesses: 0,
  settingsWriteFailures: 0,
  conflicts: 0,
  mappingBlocks: 0,
});

export function emptyQuotePipelineDiagnostics(
  timestamp: string,
): QuotePipelineDiagnostics {
  return {
    schemaVersion: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
    counters: emptyCounters(),
    loadDuration: { lastMs: null, maximumMs: null },
    recentEvents: [],
  };
}

const safeDuration = (value: number | undefined) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.round(value))
    : undefined;

export function recordQuotePipelineDiagnostic(
  current: QuotePipelineDiagnostics,
  input: DiagnosticEventInput,
): QuotePipelineDiagnostics {
  const counters = { ...current.counters };
  const durationMs = safeDuration(input.durationMs);

  switch (input.type) {
    case "load_started":
      counters.loadAttempts += 1;
      break;
    case "load_succeeded":
      counters.loadSuccesses += 1;
      break;
    case "load_failed":
      counters.loadFailures += 1;
      break;
    case "quote_write_started":
      counters.quoteWriteAttempts += 1;
      break;
    case "quote_write_succeeded":
      counters.quoteWriteSuccesses += 1;
      break;
    case "quote_write_failed":
      counters.quoteWriteFailures += 1;
      break;
    case "quote_write_conflict":
      counters.quoteWriteFailures += 1;
      counters.conflicts += 1;
      break;
    case "settings_write_started":
      counters.settingsWriteAttempts += 1;
      break;
    case "settings_write_succeeded":
      counters.settingsWriteSuccesses += 1;
      break;
    case "settings_write_failed":
      counters.settingsWriteFailures += 1;
      break;
    case "settings_write_conflict":
      counters.settingsWriteFailures += 1;
      counters.conflicts += 1;
      break;
    case "mapping_blocked":
      counters.mappingBlocks += 1;
      break;
  }

  const completedLoad =
    input.type === "load_succeeded" || input.type === "load_failed";
  const loadDuration =
    completedLoad && durationMs !== undefined
      ? {
          lastMs: durationMs,
          maximumMs: Math.max(current.loadDuration.maximumMs ?? 0, durationMs),
        }
      : current.loadDuration;
  const event: QuotePipelineDiagnosticEvent = {
    type: input.type,
    timestamp: input.timestamp,
    ...(durationMs === undefined ? {} : { durationMs }),
  };

  return {
    schemaVersion: 1,
    createdAt: current.createdAt,
    updatedAt: input.timestamp,
    counters,
    loadDuration,
    recentEvents: [...current.recentEvents, event].slice(-20),
  };
}

const nonNegativeInteger = (value: unknown) =>
  typeof value === "number" && Number.isInteger(value) && value >= 0;

export function normalizeQuotePipelineDiagnostics(
  value: unknown,
  timestamp: string,
): QuotePipelineDiagnostics {
  if (!value || typeof value !== "object") {
    return emptyQuotePipelineDiagnostics(timestamp);
  }
  const source = value as Partial<QuotePipelineDiagnostics>;
  if (
    source.schemaVersion !== 1 ||
    !isIsoTimestamp(source.createdAt) ||
    !isIsoTimestamp(source.updatedAt) ||
    !source.counters ||
    !Object.values(source.counters).every(nonNegativeInteger) ||
    !Array.isArray(source.recentEvents)
  ) {
    return emptyQuotePipelineDiagnostics(timestamp);
  }

  return {
    schemaVersion: 1,
    createdAt: source.createdAt,
    updatedAt: source.updatedAt,
    counters: { ...emptyCounters(), ...source.counters },
    loadDuration: {
      lastMs:
        typeof source.loadDuration?.lastMs === "number"
          ? safeDuration(source.loadDuration.lastMs) ?? null
          : null,
      maximumMs:
        typeof source.loadDuration?.maximumMs === "number"
          ? safeDuration(source.loadDuration.maximumMs) ?? null
          : null,
    },
    recentEvents: source.recentEvents
      .filter(
        (event): event is QuotePipelineDiagnosticEvent =>
          Boolean(
            event &&
              diagnosticEventTypes.has(event.type) &&
              isIsoTimestamp(event.timestamp),
          ),
      )
      .slice(-20)
      .map((event) => ({
        type: event.type,
        timestamp: event.timestamp,
        ...(safeDuration(event.durationMs) === undefined
          ? {}
          : { durationMs: safeDuration(event.durationMs) }),
      })),
  };
}

const percent = (part: number, total: number) =>
  total > 0 ? Math.round((part / total) * 10_000) / 100 : null;

export function assessQuotePipelinePilotReadiness(
  diagnostics: QuotePipelineDiagnostics,
): QuotePipelinePilotReadiness {
  const counters = diagnostics.counters;
  const thresholds = quotePipelinePilotReadinessThresholds;
  const writeAttempts =
    counters.quoteWriteAttempts + counters.settingsWriteAttempts;
  const writeFailures =
    counters.quoteWriteFailures + counters.settingsWriteFailures;
  const loadFailurePercent = percent(
    counters.loadFailures,
    counters.loadAttempts,
  );
  const writeFailurePercent = percent(writeFailures, writeAttempts);
  const conflictPercent = percent(counters.conflicts, writeAttempts);
  const critical: QuotePipelinePilotReadinessReason[] = [];
  const observe: QuotePipelinePilotReadinessReason[] = [];
  const insufficient: QuotePipelinePilotReadinessReason[] = [];

  if (counters.loadAttempts < thresholds.minimumLoadAttempts) {
    insufficient.push("minimum_load_sample_missing");
  } else if (
    (loadFailurePercent ?? 0) > thresholds.noGoLoadFailurePercent
  ) {
    critical.push("load_failure_rate_critical");
  } else if (
    (loadFailurePercent ?? 0) > thresholds.observeLoadFailurePercent
  ) {
    observe.push("load_failure_rate_elevated");
  }

  if (writeAttempts < thresholds.minimumWriteAttempts) {
    insufficient.push("minimum_write_sample_missing");
  } else {
    if ((writeFailurePercent ?? 0) > thresholds.noGoWriteFailurePercent) {
      critical.push("write_failure_rate_critical");
    } else if (
      (writeFailurePercent ?? 0) > thresholds.observeWriteFailurePercent
    ) {
      observe.push("write_failure_rate_elevated");
    }
    if ((conflictPercent ?? 0) > thresholds.noGoConflictPercent) {
      critical.push("conflict_rate_critical");
    } else if (
      (conflictPercent ?? 0) > thresholds.observeConflictPercent
    ) {
      observe.push("conflict_rate_elevated");
    }
  }

  if (
    (diagnostics.loadDuration.maximumMs ?? 0) >
    thresholds.noGoLoadDurationMs
  ) {
    critical.push("load_duration_critical");
  } else if (
    (diagnostics.loadDuration.maximumMs ?? 0) >
    thresholds.observeLoadDurationMs
  ) {
    observe.push("load_duration_elevated");
  }
  if (counters.mappingBlocks > 0) {
    observe.push("mapping_block_observed");
  }

  const status: QuotePipelinePilotReadinessStatus = critical.length
    ? "no_go"
    : observe.length
      ? "observe"
      : insufficient.length
        ? "insufficient_data"
        : "go";

  return {
    status,
    reasons: [...critical, ...observe, ...insufficient],
    sample: {
      loadAttempts: counters.loadAttempts,
      writeAttempts,
      minimumLoadAttempts: thresholds.minimumLoadAttempts,
      minimumWriteAttempts: thresholds.minimumWriteAttempts,
    },
    metrics: {
      loadFailurePercent,
      writeFailurePercent,
      conflictPercent,
      maximumLoadDurationMs: diagnostics.loadDuration.maximumMs,
    },
    thresholds,
  };
}

export function readQuotePipelineDiagnostics(
  storage: Pick<Storage, "getItem"> | null,
  timestamp: string,
): QuotePipelineDiagnostics {
  if (!storage) return emptyQuotePipelineDiagnostics(timestamp);
  try {
    const raw = storage.getItem(quotePipelineDiagnosticsStorageKey);
    return normalizeQuotePipelineDiagnostics(
      raw ? JSON.parse(raw) : null,
      timestamp,
    );
  } catch {
    return emptyQuotePipelineDiagnostics(timestamp);
  }
}

export function persistQuotePipelineDiagnostics(
  storage: Pick<Storage, "setItem"> | null,
  diagnostics: QuotePipelineDiagnostics,
) {
  try {
    storage?.setItem(
      quotePipelineDiagnosticsStorageKey,
      JSON.stringify(diagnostics),
    );
  } catch {
    // Diagnostics must never interrupt pipeline work.
  }
}

export function clearQuotePipelineDiagnostics(
  storage: Pick<Storage, "removeItem"> | null,
) {
  try {
    storage?.removeItem(quotePipelineDiagnosticsStorageKey);
  } catch {
    // Diagnostics cleanup is best effort.
  }
}

export function createQuotePipelineDiagnosticsExport(
  diagnostics: QuotePipelineDiagnostics,
) {
  const exportedAt = new Date().toISOString();
  const normalized = normalizeQuotePipelineDiagnostics(
    diagnostics,
    exportedAt,
  );
  return {
    exportType: "bauplan-buddy-quote-pipeline-pilot-diagnostics",
    exportedAt,
    privacy: {
      containsUserIdentifiers: false,
      containsQuoteIdentifiers: false,
      containsCustomerData: false,
      containsFreeText: false,
    },
    readiness: assessQuotePipelinePilotReadiness(normalized),
    diagnostics: normalized,
  };
}
