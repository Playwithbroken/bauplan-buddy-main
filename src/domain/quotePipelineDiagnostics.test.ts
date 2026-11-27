import {
  assessQuotePipelinePilotReadiness,
  clearQuotePipelineDiagnostics,
  createQuotePipelineDiagnosticsExport,
  emptyQuotePipelineDiagnostics,
  normalizeQuotePipelineDiagnostics,
  persistQuotePipelineDiagnostics,
  quotePipelineDiagnosticsStorageKey,
  readQuotePipelineDiagnostics,
  recordQuotePipelineDiagnostic,
} from "@/domain/quotePipelineDiagnostics";
import {
  createQuotePipelinePilotImportReceiptExport,
  createQuotePipelinePilotProtocolExport,
  emptyQuotePipelinePilotProtocol,
  finalizeQuotePipelinePilotImport,
  normalizeQuotePipelinePilotProtocol,
  persistQuotePipelinePilotProtocol,
  quotePipelinePilotImportArchiveStorageKey,
  quotePipelinePilotImportPendingStorageKey,
  quotePipelinePilotPhase,
  quotePipelinePilotProtocolStorageKey,
  readQuotePipelinePilotImportArchive,
  readQuotePipelinePilotImportPending,
  readQuotePipelinePilotProtocol,
  recordQuotePipelinePilotDecision,
  stageQuotePipelinePilotImport,
  updateQuotePipelinePilotPeriod,
} from "@/domain/quotePipelinePilotProtocol";

describe("quote pipeline pilot diagnostics", () => {
  const timestamp = "2026-07-31T12:00:00.000Z";

  it("aggregates technical outcomes and keeps only the latest 20 events", () => {
    let result = emptyQuotePipelineDiagnostics(timestamp);
    result = recordQuotePipelineDiagnostic(result, {
      type: "load_started",
      timestamp,
    });
    result = recordQuotePipelineDiagnostic(result, {
      type: "load_succeeded",
      timestamp: "2026-07-31T12:00:01.000Z",
      durationMs: 1000.4,
    });
    result = recordQuotePipelineDiagnostic(result, {
      type: "quote_write_conflict",
      timestamp: "2026-07-31T12:01:00.000Z",
      durationMs: 25,
    });
    for (let index = 0; index < 20; index += 1) {
      result = recordQuotePipelineDiagnostic(result, {
        type: "quote_write_succeeded",
        timestamp: `2026-07-31T12:02:${String(index).padStart(2, "0")}.000Z`,
      });
    }

    expect(result.counters).toEqual(
      expect.objectContaining({
        loadAttempts: 1,
        loadSuccesses: 1,
        quoteWriteFailures: 1,
        quoteWriteSuccesses: 20,
        conflicts: 1,
      }),
    );
    expect(result.loadDuration).toEqual({ lastMs: 1000, maximumMs: 1000 });
    expect(result.recentEvents).toHaveLength(20);
    expect(result.recentEvents[0].type).toBe("quote_write_succeeded");
  });

  it("persists, reads and clears the versioned local protocol", () => {
    const diagnostics = recordQuotePipelineDiagnostic(
      emptyQuotePipelineDiagnostics(timestamp),
      { type: "mapping_blocked", timestamp },
    );
    persistQuotePipelineDiagnostics(localStorage, diagnostics);
    expect(readQuotePipelineDiagnostics(localStorage, timestamp)).toEqual(
      diagnostics,
    );
    clearQuotePipelineDiagnostics(localStorage);
    expect(localStorage.getItem(quotePipelineDiagnosticsStorageKey)).toBeNull();
  });

  it("rejects malformed persisted data without partial recovery", () => {
    expect(
      normalizeQuotePipelineDiagnostics(
        {
          schemaVersion: 1,
          createdAt: timestamp,
          updatedAt: timestamp,
          counters: { conflicts: -1 },
          recentEvents: [],
        },
        timestamp,
      ),
    ).toEqual(emptyQuotePipelineDiagnostics(timestamp));
  });

  it("removes manipulated event names and timestamps before export", () => {
    const diagnostics = emptyQuotePipelineDiagnostics(timestamp);
    const manipulated = {
      ...diagnostics,
      recentEvents: [
        {
          type: "ANG-secret-customer",
          timestamp: "customer@example.com",
        },
      ],
    } as typeof diagnostics;
    const payload = createQuotePipelineDiagnosticsExport(manipulated);

    expect(payload.diagnostics.recentEvents).toEqual([]);
    expect(JSON.stringify(payload)).not.toContain("ANG-secret");
    expect(JSON.stringify(payload)).not.toContain("customer@example.com");
  });

  it("exports explicit privacy guarantees without business identifiers", () => {
    const payload = createQuotePipelineDiagnosticsExport(
      emptyQuotePipelineDiagnostics(timestamp),
    );
    expect(payload.privacy).toEqual({
      containsUserIdentifiers: false,
      containsQuoteIdentifiers: false,
      containsCustomerData: false,
      containsFreeText: false,
    });
    expect(JSON.stringify(payload)).not.toContain("ANG-");
  });

  it("requires a minimum sample before returning go", () => {
    const assessment = assessQuotePipelinePilotReadiness(
      emptyQuotePipelineDiagnostics(timestamp),
    );

    expect(assessment.status).toBe("insufficient_data");
    expect(assessment.reasons).toEqual([
      "minimum_load_sample_missing",
      "minimum_write_sample_missing",
    ]);
  });

  it("returns go for a sufficient clean pilot sample", () => {
    const diagnostics = emptyQuotePipelineDiagnostics(timestamp);
    diagnostics.counters.loadAttempts = 5;
    diagnostics.counters.loadSuccesses = 5;
    diagnostics.counters.quoteWriteAttempts = 8;
    diagnostics.counters.quoteWriteSuccesses = 8;
    diagnostics.counters.settingsWriteAttempts = 2;
    diagnostics.counters.settingsWriteSuccesses = 2;
    diagnostics.loadDuration.maximumMs = 1200;

    expect(assessQuotePipelinePilotReadiness(diagnostics)).toEqual(
      expect.objectContaining({ status: "go", reasons: [] }),
    );
  });

  it("returns observe for warning signals and no-go for critical rates", () => {
    const observe = emptyQuotePipelineDiagnostics(timestamp);
    observe.counters.loadAttempts = 5;
    observe.counters.loadSuccesses = 5;
    observe.counters.quoteWriteAttempts = 10;
    observe.counters.quoteWriteSuccesses = 10;
    observe.counters.mappingBlocks = 1;
    expect(assessQuotePipelinePilotReadiness(observe)).toEqual(
      expect.objectContaining({
        status: "observe",
        reasons: ["mapping_block_observed"],
      }),
    );

    const noGo = emptyQuotePipelineDiagnostics(timestamp);
    noGo.counters.loadAttempts = 5;
    noGo.counters.loadSuccesses = 3;
    noGo.counters.loadFailures = 2;
    noGo.counters.quoteWriteAttempts = 10;
    noGo.counters.quoteWriteSuccesses = 10;
    const result = assessQuotePipelinePilotReadiness(noGo);
    expect(result.status).toBe("no_go");
    expect(result.reasons).toContain("load_failure_rate_critical");
    expect(result.metrics.loadFailurePercent).toBe(40);
  });
});

describe("quote pipeline pilot governance protocol", () => {
  const timestamp = "2026-08-03T08:00:00.000Z";

  it("versions period changes and derives the current phase", () => {
    const initial = emptyQuotePipelinePilotProtocol(timestamp);
    const planned = updateQuotePipelinePilotPeriod(
      initial,
      { startDate: "2026-08-10", endDate: "2026-08-24" },
      "2026-08-03T08:01:00.000Z",
    );
    const revised = updateQuotePipelinePilotPeriod(
      planned,
      { startDate: "2026-08-11", endDate: "2026-08-25" },
      "2026-08-03T08:02:00.000Z",
    );

    expect(revised.revision).toBe(2);
    expect(revised.period?.revision).toBe(2);
    expect(quotePipelinePilotPhase(revised, "2026-08-03")).toBe("planned");
    expect(quotePipelinePilotPhase(revised, "2026-08-15")).toBe("active");
    expect(quotePipelinePilotPhase(revised, "2026-08-26")).toBe("ended");
  });

  it("rejects invalid periods and decisions without an owner", () => {
    const initial = emptyQuotePipelinePilotProtocol(timestamp);
    expect(() =>
      updateQuotePipelinePilotPeriod(
        initial,
        { startDate: "2026-08-10", endDate: "2026-08-09" },
        timestamp,
      ),
    ).toThrow("Pilotende");
    expect(() =>
      recordQuotePipelinePilotDecision(
        initial,
        {
          decision: "go",
          decidedBy: "",
          readiness: assessQuotePipelinePilotReadiness(
            emptyQuotePipelineDiagnostics(timestamp),
          ),
        },
        timestamp,
      ),
    ).toThrow("Pilotzeitraum");
  });

  it("keeps an append-only version history with the assessment snapshot", () => {
    const diagnostics = emptyQuotePipelineDiagnostics(timestamp);
    diagnostics.counters.loadAttempts = 5;
    diagnostics.counters.loadSuccesses = 5;
    diagnostics.counters.quoteWriteAttempts = 10;
    diagnostics.counters.quoteWriteSuccesses = 10;
    const readiness = assessQuotePipelinePilotReadiness(diagnostics);
    const period = updateQuotePipelinePilotPeriod(
      emptyQuotePipelinePilotProtocol(timestamp),
      { startDate: "2026-08-03", endDate: "2026-08-17" },
      timestamp,
    );
    const first = recordQuotePipelinePilotDecision(
      period,
      { decision: "observe", decidedBy: "  Max Mustermann  ", readiness },
      "2026-08-04T08:00:00.000Z",
    );
    const second = recordQuotePipelinePilotDecision(
      first,
      { decision: "go", decidedBy: "Max Mustermann", readiness },
      "2026-08-05T08:00:00.000Z",
    );

    expect(second.revision).toBe(3);
    expect(second.decisions).toHaveLength(2);
    expect(second.decisions[0]).toEqual(
      expect.objectContaining({
        version: 1,
        decidedBy: "Max Mustermann",
        decision: "observe",
        assessedStatus: "go",
        sample: { loadAttempts: 5, writeAttempts: 10 },
      }),
    );
    expect(second.decisions[1].version).toBe(2);
  });

  it("persists separately and declares the approver name in its export", () => {
    const protocol = updateQuotePipelinePilotPeriod(
      emptyQuotePipelinePilotProtocol(timestamp),
      { startDate: "2026-08-03", endDate: "2026-08-17" },
      timestamp,
    );
    persistQuotePipelinePilotProtocol(localStorage, protocol);
    expect(localStorage.getItem(quotePipelinePilotProtocolStorageKey)).not.toBeNull();
    expect(readQuotePipelinePilotProtocol(localStorage, timestamp)).toEqual(protocol);
    expect(createQuotePipelinePilotProtocolExport(protocol).privacy).toEqual(
      expect.objectContaining({ containsApproverName: true }),
    );
  });

  it("rejects manipulated protocol records", () => {
    const normalized = normalizeQuotePipelinePilotProtocol(
      {
        schemaVersion: 1,
        revision: 1,
        createdAt: timestamp,
        updatedAt: timestamp,
        period: {
          startDate: "2026-08-03",
          endDate: "2026-08-17",
          revision: 1,
        },
        decisions: [
          {
            version: 1,
            protocolRevision: 2,
            periodRevision: 1,
            decidedAt: timestamp,
            decidedBy: "Person",
            decision: "go",
            assessedStatus: "go",
            reasons: ["secret-customer-reference"],
            sample: { loadAttempts: 5, writeAttempts: 10 },
          },
        ],
      },
      timestamp,
    );

    expect(normalized.decisions).toEqual([]);
  });

  it("normalizes and exports a privacy-safe central import receipt", () => {
    const normalized = normalizeQuotePipelinePilotProtocol(
      {
        schemaVersion: 1,
        revision: 3,
        createdAt: timestamp,
        updatedAt: timestamp,
        period: { startDate: "2026-08-03", endDate: "2026-08-17", revision: 1 },
        decisions: [],
        importReceipt: {
          schemaVersion: 1,
          receiptId: "receipt-1",
          sourceHash: "a".repeat(64),
          hashAlgorithm: "sha256",
          canonicalization: "bauplan-pilot-protocol-source-v1",
          sourceSchemaVersion: 1,
          sourceRevision: 3,
          sourcePeriodRevision: 1,
          sourceDecisionCount: 2,
          importedAt: timestamp,
          actorRecorded: true,
        },
      },
      timestamp,
    );

    expect(normalized.importReceipt?.sourceHash).toBe("a".repeat(64));
    expect(
      createQuotePipelinePilotImportReceiptExport(normalized.importReceipt!).privacy,
    ).toEqual(expect.objectContaining({ containsUserIdentifiers: false }));
  });

  it("keeps the local source pending until a reloaded receipt hash matches", () => {
    localStorage.removeItem(quotePipelinePilotImportPendingStorageKey);
    localStorage.removeItem(quotePipelinePilotImportArchiveStorageKey);
    const source = updateQuotePipelinePilotPeriod(
      emptyQuotePipelinePilotProtocol(timestamp),
      { startDate: "2026-08-03", endDate: "2026-08-17" },
      timestamp,
    );
    const hash = "b".repeat(64);
    expect(stageQuotePipelinePilotImport(localStorage, source, hash, timestamp)).toBe(
      true,
    );
    expect(readQuotePipelinePilotImportPending(localStorage, timestamp)?.source).toEqual(
      source,
    );

    const mismatched = {
      ...source,
      importReceipt: {
        schemaVersion: 1 as const,
        receiptId: "receipt-mismatch",
        sourceHash: "c".repeat(64),
        hashAlgorithm: "sha256" as const,
        canonicalization: "bauplan-pilot-protocol-source-v1" as const,
        sourceSchemaVersion: 1 as const,
        sourceRevision: source.revision,
        sourcePeriodRevision: source.period!.revision,
        sourceDecisionCount: 0,
        importedAt: timestamp,
        actorRecorded: true,
      },
    };
    expect(finalizeQuotePipelinePilotImport(localStorage, mismatched, timestamp)).toBe(
      "mismatch",
    );
    expect(readQuotePipelinePilotImportPending(localStorage, timestamp)).not.toBeNull();

    const matching = {
      ...mismatched,
      importReceipt: { ...mismatched.importReceipt, receiptId: "receipt-match", sourceHash: hash },
    };
    expect(finalizeQuotePipelinePilotImport(localStorage, matching, timestamp)).toBe(
      "verified",
    );
    expect(readQuotePipelinePilotImportPending(localStorage, timestamp)).toBeNull();
    expect(
      readQuotePipelinePilotImportArchive(localStorage, timestamp)?.receipt.receiptId,
    ).toBe("receipt-match");
  });

  it("derives rollout authorization only from the latest valid append-only event", () => {
    const base = {
      schemaVersion: 1,
      revision: 3,
      createdAt: timestamp,
      updatedAt: timestamp,
      importReceipt: null,
      period: { startDate: "2026-08-03", endDate: "2026-08-17", revision: 1 },
      decisions: [],
      rolloutEvents: [
        {
          version: 1,
          protocolRevision: 3,
          action: "activated",
          reason: "explicit_activation",
          decisionVersion: 1,
          periodRevision: 1,
          occurredAt: timestamp,
          actorRecorded: true,
        },
      ],
    };
    const active = normalizeQuotePipelinePilotProtocol(base, timestamp);
    expect(active.rolloutAuthorization).toEqual(
      expect.objectContaining({ active: true, decisionVersion: 1 }),
    );

    const revoked = normalizeQuotePipelinePilotProtocol(
      {
        ...base,
        revision: 4,
        rolloutEvents: [
          ...base.rolloutEvents,
          {
            version: 2,
            protocolRevision: 4,
            action: "revoked",
            reason: "decision_recorded",
            decisionVersion: null,
            periodRevision: null,
            occurredAt: timestamp,
            actorRecorded: true,
          },
        ],
      },
      timestamp,
    );
    expect(revoked.rolloutAuthorization).toBeNull();
    expect(revoked.rolloutEvents).toHaveLength(2);
  });
});
