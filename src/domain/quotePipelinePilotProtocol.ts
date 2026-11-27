import type {
  QuotePipelinePilotReadiness,
  QuotePipelinePilotReadinessReason,
  QuotePipelinePilotReadinessStatus,
} from "@/domain/quotePipelineDiagnostics";

export const quotePipelinePilotProtocolStorageKey =
  "bauplan_quote_pipeline_pilot_protocol_v1";
export const quotePipelinePilotImportPendingStorageKey =
  "bauplan_quote_pipeline_pilot_import_pending_v1";
export const quotePipelinePilotImportArchiveStorageKey =
  "bauplan_quote_pipeline_pilot_import_archive_v1";

export type QuotePipelinePilotDecision = "go" | "observe" | "no_go";
export type QuotePipelinePilotPhase =
  | "not_configured"
  | "planned"
  | "active"
  | "ended";

export interface QuotePipelinePilotPeriod {
  startDate: string;
  endDate: string;
  revision: number;
}

export interface QuotePipelinePilotDecisionRecord {
  version: number;
  protocolRevision: number;
  periodRevision: number;
  decidedAt: string;
  decidedBy: string;
  decision: QuotePipelinePilotDecision;
  assessedStatus: QuotePipelinePilotReadinessStatus;
  reasons: QuotePipelinePilotReadinessReason[];
  sample: {
    loadAttempts: number;
    writeAttempts: number;
  };
}

export interface QuotePipelinePilotImportReceipt {
  schemaVersion: 1;
  receiptId: string;
  sourceHash: string;
  hashAlgorithm: "sha256";
  canonicalization: "bauplan-pilot-protocol-source-v1";
  sourceSchemaVersion: 1;
  sourceRevision: number;
  sourcePeriodRevision: number;
  sourceDecisionCount: number;
  importedAt: string;
  actorRecorded: boolean;
}

export type QuotePipelinePilotRolloutReason =
  | "explicit_activation"
  | "explicit_revocation"
  | "period_changed"
  | "decision_recorded";

export interface QuotePipelinePilotRolloutEvent {
  version: number;
  protocolRevision: number;
  action: "activated" | "revoked";
  reason: QuotePipelinePilotRolloutReason;
  decisionVersion: number | null;
  periodRevision: number | null;
  occurredAt: string;
  actorRecorded: boolean;
}

export interface QuotePipelinePilotRolloutAuthorization {
  active: true;
  eventVersion: number;
  protocolRevision: number;
  decisionVersion: number;
  periodRevision: number;
  authorizedAt: string;
  actorRecorded: boolean;
}

export interface QuotePipelinePilotProtocol {
  schemaVersion: 1;
  revision: number;
  createdAt: string;
  updatedAt: string;
  importReceipt: QuotePipelinePilotImportReceipt | null;
  rolloutAuthorization: QuotePipelinePilotRolloutAuthorization | null;
  rolloutEvents: QuotePipelinePilotRolloutEvent[];
  period: QuotePipelinePilotPeriod | null;
  decisions: QuotePipelinePilotDecisionRecord[];
}

export interface QuotePipelinePilotImportPending {
  schemaVersion: 1;
  expectedSourceHash: string;
  stagedAt: string;
  source: QuotePipelinePilotProtocol;
}

export interface QuotePipelinePilotImportArchive {
  schemaVersion: 1;
  expectedSourceHash: string;
  stagedAt: string;
  verifiedAt: string;
  source: QuotePipelinePilotProtocol;
  receipt: QuotePipelinePilotImportReceipt;
}

const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;
const isoTimestampPattern =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;
const decisions = new Set<QuotePipelinePilotDecision>([
  "go",
  "observe",
  "no_go",
]);
const readinessStatuses = new Set<QuotePipelinePilotReadinessStatus>([
  "insufficient_data",
  "go",
  "observe",
  "no_go",
]);
const readinessReasons = new Set<QuotePipelinePilotReadinessReason>([
  "minimum_load_sample_missing",
  "minimum_write_sample_missing",
  "load_failure_rate_elevated",
  "load_failure_rate_critical",
  "write_failure_rate_elevated",
  "write_failure_rate_critical",
  "conflict_rate_elevated",
  "conflict_rate_critical",
  "load_duration_elevated",
  "load_duration_critical",
  "mapping_block_observed",
]);

const isIsoDate = (value: unknown): value is string =>
  typeof value === "string" &&
  isoDatePattern.test(value) &&
  Number.isFinite(Date.parse(`${value}T00:00:00.000Z`));

const isIsoTimestamp = (value: unknown): value is string =>
  typeof value === "string" &&
  isoTimestampPattern.test(value) &&
  Number.isFinite(Date.parse(value));

const isPositiveInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value > 0;

const isNonNegativeInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0;

const sanitizeDecidedBy = (value: string) =>
  value.trim().replace(/\s+/g, " ").slice(0, 120);

export function emptyQuotePipelinePilotProtocol(
  timestamp: string,
): QuotePipelinePilotProtocol {
  return {
    schemaVersion: 1,
    revision: 0,
    createdAt: timestamp,
    updatedAt: timestamp,
    importReceipt: null,
    rolloutAuthorization: null,
    rolloutEvents: [],
    period: null,
    decisions: [],
  };
}

export function updateQuotePipelinePilotPeriod(
  current: QuotePipelinePilotProtocol,
  period: { startDate: string; endDate: string },
  timestamp: string,
): QuotePipelinePilotProtocol {
  if (!isIsoDate(period.startDate) || !isIsoDate(period.endDate)) {
    throw new Error("Pilotzeitraum benötigt gültige Datumswerte.");
  }
  if (period.endDate < period.startDate) {
    throw new Error("Das Pilotende darf nicht vor dem Start liegen.");
  }
  return {
    ...current,
    revision: current.revision + 1,
    updatedAt: timestamp,
    period: {
      startDate: period.startDate,
      endDate: period.endDate,
      revision: (current.period?.revision ?? 0) + 1,
    },
  };
}

export function recordQuotePipelinePilotDecision(
  current: QuotePipelinePilotProtocol,
  input: {
    decision: QuotePipelinePilotDecision;
    decidedBy: string;
    readiness: QuotePipelinePilotReadiness;
  },
  timestamp: string,
): QuotePipelinePilotProtocol {
  if (!current.period) {
    throw new Error("Vor einer Entscheidung muss ein Pilotzeitraum bestehen.");
  }
  const decidedBy = sanitizeDecidedBy(input.decidedBy);
  if (!decidedBy) {
    throw new Error("Eine verantwortliche Person muss angegeben werden.");
  }
  if (!decisions.has(input.decision)) {
    throw new Error("Ungültige Pilotentscheidung.");
  }
  const revision = current.revision + 1;
  const record: QuotePipelinePilotDecisionRecord = {
    version: (current.decisions.at(-1)?.version ?? 0) + 1,
    protocolRevision: revision,
    periodRevision: current.period.revision,
    decidedAt: timestamp,
    decidedBy,
    decision: input.decision,
    assessedStatus: input.readiness.status,
    reasons: [...input.readiness.reasons],
    sample: {
      loadAttempts: input.readiness.sample.loadAttempts,
      writeAttempts: input.readiness.sample.writeAttempts,
    },
  };
  return {
    ...current,
    revision,
    updatedAt: timestamp,
    decisions: [...current.decisions, record].slice(-50),
  };
}

export function quotePipelinePilotPhase(
  protocol: QuotePipelinePilotProtocol,
  date: string,
): QuotePipelinePilotPhase {
  if (!protocol.period) return "not_configured";
  if (date < protocol.period.startDate) return "planned";
  if (date > protocol.period.endDate) return "ended";
  return "active";
}

export function normalizeQuotePipelinePilotProtocol(
  value: unknown,
  timestamp: string,
): QuotePipelinePilotProtocol {
  if (!value || typeof value !== "object") {
    return emptyQuotePipelinePilotProtocol(timestamp);
  }
  const source = value as Partial<QuotePipelinePilotProtocol>;
  if (
    source.schemaVersion !== 1 ||
    !isNonNegativeInteger(source.revision) ||
    !isIsoTimestamp(source.createdAt) ||
    !isIsoTimestamp(source.updatedAt) ||
    !Array.isArray(source.decisions)
  ) {
    return emptyQuotePipelinePilotProtocol(timestamp);
  }
  const period = source.period;
  if (
    period !== null &&
    (!period ||
      !isIsoDate(period.startDate) ||
      !isIsoDate(period.endDate) ||
      period.endDate < period.startDate ||
      !isPositiveInteger(period.revision))
  ) {
    return emptyQuotePipelinePilotProtocol(timestamp);
  }
  const normalizedDecisions = source.decisions.filter(
    (record): record is QuotePipelinePilotDecisionRecord =>
      Boolean(
        record &&
          isPositiveInteger(record.version) &&
          isPositiveInteger(record.protocolRevision) &&
          isPositiveInteger(record.periodRevision) &&
          isIsoTimestamp(record.decidedAt) &&
          typeof record.decidedBy === "string" &&
          sanitizeDecidedBy(record.decidedBy) &&
          decisions.has(record.decision) &&
          readinessStatuses.has(record.assessedStatus) &&
          Array.isArray(record.reasons) &&
          record.reasons.every((reason) => readinessReasons.has(reason)) &&
          isNonNegativeInteger(record.sample?.loadAttempts) &&
          isNonNegativeInteger(record.sample?.writeAttempts),
      ),
  );
  const receipt = source.importReceipt;
  const normalizedReceipt: QuotePipelinePilotImportReceipt | null =
    receipt &&
    receipt.schemaVersion === 1 &&
    typeof receipt.receiptId === "string" &&
    receipt.receiptId.length > 0 &&
    /^[a-f0-9]{64}$/.test(receipt.sourceHash) &&
    receipt.hashAlgorithm === "sha256" &&
    receipt.canonicalization === "bauplan-pilot-protocol-source-v1" &&
    receipt.sourceSchemaVersion === 1 &&
    isPositiveInteger(receipt.sourceRevision) &&
    isPositiveInteger(receipt.sourcePeriodRevision) &&
    isNonNegativeInteger(receipt.sourceDecisionCount) &&
    receipt.sourceDecisionCount <= 50 &&
    isIsoTimestamp(receipt.importedAt) &&
    typeof receipt.actorRecorded === "boolean"
      ? { ...receipt }
      : null;
  const rolloutReasons = new Set<QuotePipelinePilotRolloutReason>([
    "explicit_activation",
    "explicit_revocation",
    "period_changed",
    "decision_recorded",
  ]);
  let previousRolloutVersion = 0;
  const normalizedRolloutEvents = Array.isArray(source.rolloutEvents)
    ? source.rolloutEvents
        .filter((event): event is QuotePipelinePilotRolloutEvent => {
          const valid = Boolean(
            event &&
              isPositiveInteger(event.version) &&
              event.version > previousRolloutVersion &&
              isPositiveInteger(event.protocolRevision) &&
              (event.action === "activated" || event.action === "revoked") &&
              rolloutReasons.has(event.reason) &&
              (event.decisionVersion === null ||
                isPositiveInteger(event.decisionVersion)) &&
              (event.periodRevision === null || isPositiveInteger(event.periodRevision)) &&
              isIsoTimestamp(event.occurredAt) &&
              typeof event.actorRecorded === "boolean",
          );
          if (valid) previousRolloutVersion = event.version;
          return valid;
        })
        .slice(-100)
        .map((event) => ({ ...event }))
    : [];
  const latestRolloutEvent = normalizedRolloutEvents.at(-1);
  const rolloutAuthorization: QuotePipelinePilotRolloutAuthorization | null =
    latestRolloutEvent?.action === "activated" &&
    isPositiveInteger(latestRolloutEvent.decisionVersion) &&
    isPositiveInteger(latestRolloutEvent.periodRevision)
      ? {
          active: true,
          eventVersion: latestRolloutEvent.version,
          protocolRevision: latestRolloutEvent.protocolRevision,
          decisionVersion: latestRolloutEvent.decisionVersion,
          periodRevision: latestRolloutEvent.periodRevision,
          authorizedAt: latestRolloutEvent.occurredAt,
          actorRecorded: latestRolloutEvent.actorRecorded,
        }
      : null;
  return {
    schemaVersion: 1,
    revision: source.revision,
    createdAt: source.createdAt,
    updatedAt: source.updatedAt,
    importReceipt: normalizedReceipt,
    rolloutAuthorization,
    rolloutEvents: normalizedRolloutEvents,
    period: period ? { ...period } : null,
    decisions: normalizedDecisions.slice(-50).map((record) => ({
      ...record,
      decidedBy: sanitizeDecidedBy(record.decidedBy),
      reasons: [...record.reasons],
      sample: { ...record.sample },
    })),
  };
}

export function readQuotePipelinePilotProtocol(
  storage: Pick<Storage, "getItem"> | null,
  timestamp: string,
): QuotePipelinePilotProtocol {
  if (!storage) return emptyQuotePipelinePilotProtocol(timestamp);
  try {
    const raw = storage.getItem(quotePipelinePilotProtocolStorageKey);
    return normalizeQuotePipelinePilotProtocol(
      raw ? JSON.parse(raw) : null,
      timestamp,
    );
  } catch {
    return emptyQuotePipelinePilotProtocol(timestamp);
  }
}

export function persistQuotePipelinePilotProtocol(
  storage: Pick<Storage, "setItem"> | null,
  protocol: QuotePipelinePilotProtocol,
) {
  try {
    storage?.setItem(
      quotePipelinePilotProtocolStorageKey,
      JSON.stringify(protocol),
    );
  } catch {
    // Governance logging must never interrupt pipeline work.
  }
}

const validSourceHash = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{64}$/.test(value);

export function stageQuotePipelinePilotImport(
  storage: Pick<Storage, "setItem"> | null,
  source: QuotePipelinePilotProtocol,
  expectedSourceHash: string,
  stagedAt: string,
): boolean {
  if (!storage || !validSourceHash(expectedSourceHash) || !isIsoTimestamp(stagedAt)) {
    return false;
  }
  const normalized = normalizeQuotePipelinePilotProtocol(source, stagedAt);
  if (normalized.revision === 0 || !normalized.period) return false;
  try {
    storage.setItem(
      quotePipelinePilotImportPendingStorageKey,
      JSON.stringify({
        schemaVersion: 1,
        expectedSourceHash,
        stagedAt,
        source: { ...normalized, importReceipt: null },
      } satisfies QuotePipelinePilotImportPending),
    );
    return true;
  } catch {
    return false;
  }
}

export function readQuotePipelinePilotImportPending(
  storage: Pick<Storage, "getItem"> | null,
  timestamp: string,
): QuotePipelinePilotImportPending | null {
  try {
    const raw = storage?.getItem(quotePipelinePilotImportPendingStorageKey);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<QuotePipelinePilotImportPending>;
    if (
      value.schemaVersion !== 1 ||
      !validSourceHash(value.expectedSourceHash) ||
      !isIsoTimestamp(value.stagedAt)
    ) {
      return null;
    }
    const source = normalizeQuotePipelinePilotProtocol(value.source, timestamp);
    if (source.revision === 0 || !source.period) return null;
    return {
      schemaVersion: 1,
      expectedSourceHash: value.expectedSourceHash,
      stagedAt: value.stagedAt,
      source: { ...source, importReceipt: null },
    };
  } catch {
    return null;
  }
}

export function readQuotePipelinePilotImportArchive(
  storage: Pick<Storage, "getItem"> | null,
  timestamp: string,
): QuotePipelinePilotImportArchive | null {
  try {
    const raw = storage?.getItem(quotePipelinePilotImportArchiveStorageKey);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<QuotePipelinePilotImportArchive>;
    if (
      value.schemaVersion !== 1 ||
      !validSourceHash(value.expectedSourceHash) ||
      !isIsoTimestamp(value.stagedAt) ||
      !isIsoTimestamp(value.verifiedAt)
    ) {
      return null;
    }
    const source = normalizeQuotePipelinePilotProtocol(value.source, timestamp);
    const receiptProtocol = normalizeQuotePipelinePilotProtocol(
      { ...source, importReceipt: value.receipt },
      timestamp,
    );
    if (
      source.revision === 0 ||
      !source.period ||
      !receiptProtocol.importReceipt ||
      receiptProtocol.importReceipt.sourceHash !== value.expectedSourceHash
    ) {
      return null;
    }
    return {
      schemaVersion: 1,
      expectedSourceHash: value.expectedSourceHash,
      stagedAt: value.stagedAt,
      verifiedAt: value.verifiedAt,
      source: { ...source, importReceipt: null },
      receipt: receiptProtocol.importReceipt,
    };
  } catch {
    return null;
  }
}

export function finalizeQuotePipelinePilotImport(
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null,
  central: QuotePipelinePilotProtocol,
  verifiedAt: string,
): "none" | "verified" | "mismatch" | "storage_error" {
  if (!storage || !isIsoTimestamp(verifiedAt)) return "storage_error";
  const pending = readQuotePipelinePilotImportPending(storage, verifiedAt);
  if (!pending) return "none";
  if (
    !central.importReceipt ||
    central.importReceipt.sourceHash !== pending.expectedSourceHash
  ) {
    return "mismatch";
  }
  const archive: QuotePipelinePilotImportArchive = {
    schemaVersion: 1,
    expectedSourceHash: pending.expectedSourceHash,
    stagedAt: pending.stagedAt,
    verifiedAt,
    source: pending.source,
    receipt: central.importReceipt,
  };
  try {
    storage.setItem(quotePipelinePilotImportArchiveStorageKey, JSON.stringify(archive));
    storage.removeItem(quotePipelinePilotImportPendingStorageKey);
    return "verified";
  } catch {
    return "storage_error";
  }
}

export function createQuotePipelinePilotProtocolExport(
  protocol: QuotePipelinePilotProtocol,
) {
  const exportedAt = new Date().toISOString();
  return {
    exportType: "bauplan-buddy-quote-pipeline-pilot-protocol",
    exportedAt,
    privacy: {
      containsApproverName: true,
      containsUserIdentifiers: false,
      containsQuoteIdentifiers: false,
      containsCustomerData: false,
      containsFreeText: false,
    },
    protocol: normalizeQuotePipelinePilotProtocol(protocol, exportedAt),
  };
}

export function createQuotePipelinePilotImportReceiptExport(
  receipt: QuotePipelinePilotImportReceipt,
) {
  return {
    exportType: "bauplan-buddy-quote-pipeline-pilot-import-receipt",
    exportedAt: new Date().toISOString(),
    privacy: {
      containsUserIdentifiers: false,
      containsQuoteIdentifiers: false,
      containsCustomerData: false,
      containsFreeText: false,
    },
    receipt: { ...receipt },
  };
}
