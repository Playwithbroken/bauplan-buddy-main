import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { QuotePipelineUpdate } from "@/domain/quotePipeline";
import {
  buildQuotePipelineServerPatch,
  buildQuotePipelineSettingsServerPatch,
  localQuotePipelineSettings,
  overlayQuotePipelineServerData,
} from "@/domain/quotePipelineServer";
import { decideQuotePipelineRollout } from "@/domain/quotePipelineRollout";
import {
  clearQuotePipelineDiagnostics,
  emptyQuotePipelineDiagnostics,
  persistQuotePipelineDiagnostics,
  readQuotePipelineDiagnostics,
  recordQuotePipelineDiagnostic,
  type QuotePipelineDiagnosticEventType,
} from "@/domain/quotePipelineDiagnostics";
import {
  finalizeQuotePipelinePilotImport,
  normalizeQuotePipelinePilotProtocol,
  persistQuotePipelinePilotProtocol,
  readQuotePipelinePilotImportArchive,
  readQuotePipelinePilotImportPending,
  readQuotePipelinePilotProtocol,
  stageQuotePipelinePilotImport,
  type QuotePipelinePilotDecision,
  type QuotePipelinePilotImportArchive,
  type QuotePipelinePilotProtocol,
} from "@/domain/quotePipelinePilotProtocol";
import type { QuotePipelinePilotReadiness } from "@/domain/quotePipelineDiagnostics";
import type {
  QuotePipelineMigrationMapping,
  QuotePipelineSettings,
  WorkspaceItem,
} from "@/domain/workspace";
import {
  quotePipelineApi,
  type QuotePipelinePilotImportPreview,
  type QuotePipelineRecord,
  type QuotePipelineSettingsRecord,
} from "@/services/api/quotes.api";
import { ApiError } from "@/services/apiClient";
import { getEnvVar } from "@/utils/env";
import { useAuth } from "@/contexts/AuthContext";

export type QuotePipelineServerState =
  | "disabled"
  | "loading"
  | "ready"
  | "offline"
  | "conflict"
  | "mapping_error";

export type QuotePipelinePilotProtocolState =
  | "disabled"
  | "loading"
  | "ready"
  | "offline"
  | "conflict"
  | "migration_required"
  | "integrity_error";

type Props = {
  localQuotes: WorkspaceItem[];
  localSettings: QuotePipelineSettings;
  mappings: QuotePipelineMigrationMapping[];
};

const requestOptions = { timeout: 8_000, retries: 0 };
const currentStorage = () => {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
};

export function useQuotePipelineServerSource({
  localQuotes,
  localSettings,
  mappings,
}: Props) {
  const { user } = useAuth();
  const rollout = decideQuotePipelineRollout(
    getEnvVar("VITE_QUOTE_PIPELINE_ROLLOUT_MODE"),
    getEnvVar("VITE_QUOTE_PIPELINE_SERVER_PILOT_IDS"),
    user?.id,
  );
  const enabled = rollout.effectiveMode === "server";
  const [loadState, setLoadState] =
    useState<Exclude<QuotePipelineServerState, "mapping_error">>(
      enabled ? "loading" : "disabled",
    );
  const [remoteQuotes, setRemoteQuotes] = useState<QuotePipelineRecord[]>([]);
  const [remoteSettings, setRemoteSettings] =
    useState<QuotePipelineSettingsRecord | null>(null);
  const [optimisticQuotes, setOptimisticQuotes] = useState<
    Record<string, Partial<QuotePipelineUpdate>>
  >({});
  const [optimisticSettings, setOptimisticSettings] =
    useState<Partial<QuotePipelineSettings>>({});
  const remoteQuotesRef = useRef(remoteQuotes);
  const remoteSettingsRef = useRef(remoteSettings);
  const mountedRef = useRef(true);
  const blockedRef = useRef(!enabled);
  const quoteQueuesRef = useRef(new Map<string, Promise<void>>());
  const quoteVersionsRef = useRef(new Map<string, number>());
  const settingsQueueRef = useRef<Promise<void>>(Promise.resolve());
  const settingsVersionRef = useRef(0);
  const initialDiagnosticsRef = useRef(
    readQuotePipelineDiagnostics(currentStorage(), new Date().toISOString()),
  );
  const diagnosticsRef = useRef(initialDiagnosticsRef.current);
  const [diagnostics, setDiagnostics] = useState(initialDiagnosticsRef.current);
  const mappingBlockedRef = useRef(false);
  const initialPilotProtocolRef = useRef(
    readQuotePipelinePilotProtocol(
      currentStorage(),
      new Date().toISOString(),
    ),
  );
  const pilotProtocolRef = useRef(initialPilotProtocolRef.current);
  const [pilotProtocol, setPilotProtocol] = useState(
    initialPilotProtocolRef.current,
  );
  const [pilotProtocolState, setPilotProtocolState] =
    useState<QuotePipelinePilotProtocolState>(enabled ? "loading" : "disabled");
  const [pilotImportArchive, setPilotImportArchive] =
    useState<QuotePipelinePilotImportArchive | null>(() =>
      readQuotePipelinePilotImportArchive(currentStorage(), new Date().toISOString()),
    );
  const canManagePilotProtocol =
    user?.role === "ADMIN" || user?.role === "MANAGER";
  const canAuthorizePilotRollout = user?.role === "ADMIN";

  const recordDiagnostic = useCallback(
    (
      type: QuotePipelineDiagnosticEventType,
      durationMs?: number,
    ) => {
      const next = recordQuotePipelineDiagnostic(diagnosticsRef.current, {
        type,
        timestamp: new Date().toISOString(),
        durationMs,
      });
      diagnosticsRef.current = next;
      persistQuotePipelineDiagnostics(currentStorage(), next);
      if (mountedRef.current) setDiagnostics(next);
    },
    [],
  );

  const clearDiagnostics = useCallback(() => {
    const next = emptyQuotePipelineDiagnostics(new Date().toISOString());
    diagnosticsRef.current = next;
    clearQuotePipelineDiagnostics(currentStorage());
    if (mountedRef.current) setDiagnostics(next);
  }, []);

  const replacePilotProtocol = useCallback(
    (value: QuotePipelinePilotProtocol) => {
      const next = normalizeQuotePipelinePilotProtocol(
        value,
        new Date().toISOString(),
      );
      pilotProtocolRef.current = next;
      persistQuotePipelinePilotProtocol(currentStorage(), next);
      if (mountedRef.current) setPilotProtocol(next);
    },
    [],
  );

  const reloadPilotProtocol = useCallback(async () => {
    if (!enabled) return;
    if (mountedRef.current) setPilotProtocolState("loading");
    try {
      const next = await quotePipelineApi.getPilotProtocol(requestOptions);
      if (!mountedRef.current) return;
      const storage = currentStorage();
      const timestamp = new Date().toISOString();
      const pending = readQuotePipelinePilotImportPending(storage, timestamp);
      const archive = readQuotePipelinePilotImportArchive(storage, timestamp);
      if (
        (pending &&
          next.revision > 0 &&
          finalizeQuotePipelinePilotImport(storage, next, timestamp) !== "verified") ||
        (archive && archive.expectedSourceHash !== next.importReceipt?.sourceHash)
      ) {
        setPilotProtocolState("integrity_error");
        return;
      }
      if (pending && next.revision === 0) {
        setPilotProtocolState("migration_required");
        return;
      }
      setPilotImportArchive(
        readQuotePipelinePilotImportArchive(storage, timestamp) ?? archive,
      );
      if (
        next.revision === 0 &&
        pilotProtocolRef.current.revision > 0
      ) {
        setPilotProtocolState("migration_required");
        return;
      }
      replacePilotProtocol(next);
      setPilotProtocolState("ready");
    } catch (error) {
      console.warn("Quote pipeline pilot protocol unavailable", error);
      if (mountedRef.current) setPilotProtocolState("offline");
    }
  }, [enabled, replacePilotProtocol]);

  const replaceRemoteQuotes = useCallback((next: QuotePipelineRecord[]) => {
    remoteQuotesRef.current = next;
    if (mountedRef.current) setRemoteQuotes(next);
  }, []);

  const replaceRemoteSettings = useCallback(
    (next: QuotePipelineSettingsRecord | null) => {
      remoteSettingsRef.current = next;
      if (mountedRef.current) setRemoteSettings(next);
    },
    [],
  );

  const reload = useCallback(async () => {
    if (!enabled) return;
    const startedAt = Date.now();
    recordDiagnostic("load_started");
    blockedRef.current = true;
    setLoadState("loading");
    setOptimisticQuotes({});
    setOptimisticSettings({});
    try {
      const [nextQuotes, nextSettings] = await Promise.all([
        quotePipelineApi.getOverview(requestOptions),
        quotePipelineApi.getSettings(requestOptions),
      ]);
      if (!mountedRef.current) return;
      replaceRemoteQuotes(nextQuotes);
      replaceRemoteSettings(nextSettings);
      blockedRef.current = false;
      setLoadState("ready");
      recordDiagnostic("load_succeeded", Date.now() - startedAt);
    } catch (error) {
      console.warn("Quote pipeline server source unavailable", error);
      if (!mountedRef.current) return;
      blockedRef.current = true;
      setLoadState("offline");
      recordDiagnostic("load_failed", Date.now() - startedAt);
    }
  }, [
    enabled,
    recordDiagnostic,
    replaceRemoteQuotes,
    replaceRemoteSettings,
  ]);

  useEffect(() => {
    mountedRef.current = true;
    if (!enabled) {
      blockedRef.current = true;
      setLoadState("disabled");
      setOptimisticQuotes({});
      setOptimisticSettings({});
      return () => {
        mountedRef.current = false;
      };
    }
    void reload();
    return () => {
      mountedRef.current = false;
    };
  }, [enabled, reload]);

  useEffect(() => {
    if (!enabled) {
      setPilotProtocolState("disabled");
      return;
    }
    void reloadPilotProtocol();
  }, [enabled, reloadPilotProtocol]);

  const overlay = useMemo(
    () =>
      enabled && remoteSettings
        ? overlayQuotePipelineServerData(localQuotes, remoteQuotes, mappings)
        : {
            quotes: localQuotes,
            unmappedLocalQuoteIds: [],
            missingServerQuoteIds: [],
          },
    [enabled, localQuotes, mappings, remoteQuotes, remoteSettings],
  );

  const mappingError =
    enabled &&
    loadState === "ready" &&
    (overlay.unmappedLocalQuoteIds.length > 0 ||
      overlay.missingServerQuoteIds.length > 0);
  const state: QuotePipelineServerState = mappingError
    ? "mapping_error"
    : loadState;
  blockedRef.current = !enabled || state !== "ready";

  useEffect(() => {
    if (mappingError && !mappingBlockedRef.current) {
      mappingBlockedRef.current = true;
      recordDiagnostic("mapping_blocked");
    } else if (!mappingError) {
      mappingBlockedRef.current = false;
    }
  }, [mappingError, recordDiagnostic]);

  const quotes = useMemo(
    () =>
      overlay.quotes.map((quote) => ({
        ...quote,
        ...(optimisticQuotes[quote.id] ?? {}),
      })),
    [optimisticQuotes, overlay.quotes],
  );
  const settings = useMemo(
    () => ({
      ...(enabled && remoteSettings
        ? localQuotePipelineSettings(remoteSettings)
        : localSettings),
      ...optimisticSettings,
    }),
    [enabled, localSettings, optimisticSettings, remoteSettings],
  );

  const failWrite = useCallback((error: unknown) => {
    blockedRef.current = true;
    if (!mountedRef.current) return;
    setLoadState(error instanceof ApiError && error.statusCode === 409
      ? "conflict"
      : "offline");
  }, []);

  const updateQuote = useCallback(
    (localQuoteId: string, updates: Partial<QuotePipelineUpdate>) => {
      if (!enabled || blockedRef.current) return;
      const mapping = mappings.find(
        (candidate) => candidate.localQuoteId === localQuoteId,
      );
      if (!mapping) return;

      const version = (quoteVersionsRef.current.get(localQuoteId) ?? 0) + 1;
      quoteVersionsRef.current.set(localQuoteId, version);
      setOptimisticQuotes((current) => ({
        ...current,
        [localQuoteId]: { ...current[localQuoteId], ...updates },
      }));

      const previous =
        quoteQueuesRef.current.get(localQuoteId) ?? Promise.resolve();
      const next = previous
        .catch(() => undefined)
        .then(async () => {
          if (blockedRef.current) return;
          const currentRecord = remoteQuotesRef.current.find(
            (record) => record.quoteId === mapping.remoteQuoteId,
          );
          if (!currentRecord) return;
          const startedAt = Date.now();
          recordDiagnostic("quote_write_started");
          let updated: QuotePipelineRecord;
          try {
            updated = await quotePipelineApi.updateByQuoteId(
              mapping.remoteQuoteId,
              buildQuotePipelineServerPatch(
                updates,
                currentRecord.updatedAt,
              ),
              requestOptions,
            );
            recordDiagnostic(
              "quote_write_succeeded",
              Date.now() - startedAt,
            );
          } catch (error) {
            recordDiagnostic(
              error instanceof ApiError && error.statusCode === 409
                ? "quote_write_conflict"
                : "quote_write_failed",
              Date.now() - startedAt,
            );
            throw error;
          }
          replaceRemoteQuotes(
            remoteQuotesRef.current.map((record) =>
              record.quoteId === updated.quoteId ? updated : record,
            ),
          );
          if (
            mountedRef.current &&
            quoteVersionsRef.current.get(localQuoteId) === version
          ) {
            setOptimisticQuotes((current) => {
              const nextOptimistic = { ...current };
              delete nextOptimistic[localQuoteId];
              return nextOptimistic;
            });
          }
        })
        .catch((error) => {
          console.warn("Quote pipeline server write failed", error);
          if (mountedRef.current) {
            setOptimisticQuotes((current) => {
              const nextOptimistic = { ...current };
              delete nextOptimistic[localQuoteId];
              return nextOptimistic;
            });
          }
          failWrite(error);
        });
      quoteQueuesRef.current.set(localQuoteId, next);
    },
    [
      enabled,
      failWrite,
      mappings,
      recordDiagnostic,
      replaceRemoteQuotes,
    ],
  );

  const updateSettings = useCallback(
    (updates: Partial<QuotePipelineSettings>) => {
      if (!enabled || blockedRef.current) return;
      const version = settingsVersionRef.current + 1;
      settingsVersionRef.current = version;
      setOptimisticSettings((current) => ({ ...current, ...updates }));

      settingsQueueRef.current = settingsQueueRef.current
        .catch(() => undefined)
        .then(async () => {
          if (blockedRef.current) return;
          const current = remoteSettingsRef.current;
          if (!current) return;
          const startedAt = Date.now();
          recordDiagnostic("settings_write_started");
          let updated: QuotePipelineSettingsRecord;
          try {
            updated = await quotePipelineApi.updateSettings(
              buildQuotePipelineSettingsServerPatch(
                updates,
                current.updatedAt,
              ),
              requestOptions,
            );
            recordDiagnostic(
              "settings_write_succeeded",
              Date.now() - startedAt,
            );
          } catch (error) {
            recordDiagnostic(
              error instanceof ApiError && error.statusCode === 409
                ? "settings_write_conflict"
                : "settings_write_failed",
              Date.now() - startedAt,
            );
            throw error;
          }
          replaceRemoteSettings(updated);
          if (
            mountedRef.current &&
            settingsVersionRef.current === version
          ) {
            setOptimisticSettings({});
          }
        })
        .catch((error) => {
          console.warn("Quote pipeline settings server write failed", error);
          if (mountedRef.current) setOptimisticSettings({});
          failWrite(error);
        });
    },
    [enabled, failWrite, recordDiagnostic, replaceRemoteSettings],
  );

  const savePilotPeriod = useCallback(
    async (period: { startDate: string; endDate: string }) => {
      if (!enabled || !canManagePilotProtocol || pilotProtocolState !== "ready") {
        throw new Error("Das zentrale Pilotprotokoll ist nicht schreibbereit.");
      }
      setPilotProtocolState("loading");
      try {
        const next = await quotePipelineApi.updatePilotPeriod(
          {
            expectedRevision: pilotProtocolRef.current.revision,
            ...period,
          },
          requestOptions,
        );
        replacePilotProtocol(next);
        if (mountedRef.current) setPilotProtocolState("ready");
      } catch (error) {
        if (mountedRef.current) {
          setPilotProtocolState(
            error instanceof ApiError && error.statusCode === 409
              ? "conflict"
              : "offline",
          );
        }
        throw error;
      }
    },
    [
      canManagePilotProtocol,
      enabled,
      pilotProtocolState,
      replacePilotProtocol,
    ],
  );

  const previewPilotProtocolImport = useCallback(async () => {
    if (
      !enabled ||
      !canManagePilotProtocol ||
      pilotProtocolState !== "migration_required"
    ) {
      throw new Error("Für diesen Stand ist keine zentrale Übernahme zulässig.");
    }
    return quotePipelineApi.previewPilotProtocolImport(
      pilotProtocolRef.current,
      requestOptions,
    ) as Promise<QuotePipelinePilotImportPreview>;
  }, [canManagePilotProtocol, enabled, pilotProtocolState]);

  const importPilotProtocol = useCallback(async () => {
    if (
      !enabled ||
      !canManagePilotProtocol ||
      pilotProtocolState !== "migration_required"
    ) {
      throw new Error("Für diesen Stand ist keine zentrale Übernahme zulässig.");
    }
    const source = pilotProtocolRef.current;
    const preview = await quotePipelineApi.previewPilotProtocolImport(
      source,
      requestOptions,
    );
    if (
      !stageQuotePipelinePilotImport(
        currentStorage(),
        source,
        preview.sourceHash,
        new Date().toISOString(),
      )
    ) {
      throw new Error(
        "Lokale Sicherheitskopie konnte nicht angelegt werden. Übernahme abgebrochen.",
      );
    }
    setPilotProtocolState("loading");
    try {
      await quotePipelineApi.importPilotProtocol(source, requestOptions);
      const next = await quotePipelineApi.getPilotProtocol(requestOptions);
      const timestamp = new Date().toISOString();
      const verification = finalizeQuotePipelinePilotImport(
        currentStorage(),
        next,
        timestamp,
      );
      if (verification !== "verified") {
        if (mountedRef.current) setPilotProtocolState("integrity_error");
        throw new Error(
          "Zentraler Importbeleg stimmt nicht mit dem lokalen Altstand überein.",
        );
      }
      setPilotImportArchive(
        readQuotePipelinePilotImportArchive(currentStorage(), timestamp),
      );
      replacePilotProtocol(next);
      if (mountedRef.current) setPilotProtocolState("ready");
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 409) {
        try {
          const next = await quotePipelineApi.getPilotProtocol(requestOptions);
          const timestamp = new Date().toISOString();
          if (
            finalizeQuotePipelinePilotImport(currentStorage(), next, timestamp) ===
            "verified"
          ) {
            setPilotImportArchive(
              readQuotePipelinePilotImportArchive(currentStorage(), timestamp),
            );
            replacePilotProtocol(next);
            if (mountedRef.current) setPilotProtocolState("ready");
            return;
          }
        } catch {
          // Keep the staged local source for a later controlled reconciliation.
        }
      }
      if (mountedRef.current) {
        const integrityError =
          error instanceof Error && error.message.includes("Importbeleg stimmt nicht");
        setPilotProtocolState(
          integrityError
            ? "integrity_error"
            : error instanceof ApiError && error.statusCode === 409
            ? "conflict"
            : "migration_required",
        );
      }
      throw error;
    }
  }, [canManagePilotProtocol, enabled, pilotProtocolState, replacePilotProtocol]);

  const savePilotDecision = useCallback(
    async (input: {
      decision: QuotePipelinePilotDecision;
      decidedBy: string;
      readiness: QuotePipelinePilotReadiness;
    }) => {
      if (!enabled || !canManagePilotProtocol || pilotProtocolState !== "ready") {
        throw new Error("Das zentrale Pilotprotokoll ist nicht schreibbereit.");
      }
      setPilotProtocolState("loading");
      try {
        const next = await quotePipelineApi.recordPilotDecision(
          {
            expectedRevision: pilotProtocolRef.current.revision,
            ...input,
          },
          requestOptions,
        );
        replacePilotProtocol(next);
        if (mountedRef.current) setPilotProtocolState("ready");
      } catch (error) {
        if (mountedRef.current) {
          setPilotProtocolState(
            error instanceof ApiError && error.statusCode === 409
              ? "conflict"
              : "offline",
          );
        }
        throw error;
      }
    },
    [
      canManagePilotProtocol,
      enabled,
      pilotProtocolState,
      replacePilotProtocol,
    ],
  );

  const changePilotRolloutAuthorization = useCallback(
    async (action: "activate" | "revoke") => {
      if (!enabled || !canAuthorizePilotRollout || pilotProtocolState !== "ready") {
        throw new Error("Die zentrale Rollout-Freigabe ist nicht schreibbereit.");
      }
      setPilotProtocolState("loading");
      try {
        const next =
          action === "activate"
            ? await quotePipelineApi.activatePilotRolloutAuthorization(
                pilotProtocolRef.current.revision,
                requestOptions,
              )
            : await quotePipelineApi.revokePilotRolloutAuthorization(
                pilotProtocolRef.current.revision,
                requestOptions,
              );
        replacePilotProtocol(next);
        if (mountedRef.current) setPilotProtocolState("ready");
      } catch (error) {
        if (mountedRef.current) {
          setPilotProtocolState(
            error instanceof ApiError && error.statusCode === 409
              ? "conflict"
              : "ready",
          );
        }
        throw error;
      }
    },
    [
      canAuthorizePilotRollout,
      enabled,
      pilotProtocolState,
      replacePilotProtocol,
    ],
  );

  return {
    enabled,
    serverRequested: rollout.serverRequested,
    pilotAllowed: rollout.pilotAllowed,
    state,
    quotes,
    settings,
    editingDisabled: enabled && state !== "ready",
    unmappedLocalQuoteIds: overlay.unmappedLocalQuoteIds,
    missingServerQuoteIds: overlay.missingServerQuoteIds,
    diagnostics,
    clearDiagnostics,
    pilotProtocol,
    pilotProtocolState,
    pilotImportArchive,
    canManagePilotProtocol,
    canAuthorizePilotRollout,
    savePilotPeriod,
    savePilotDecision,
    activatePilotRollout: () => changePilotRolloutAuthorization("activate"),
    revokePilotRollout: () => changePilotRolloutAuthorization("revoke"),
    previewPilotProtocolImport,
    importPilotProtocol,
    reloadPilotProtocol,
    updateQuote,
    updateSettings,
    reload,
  };
}
