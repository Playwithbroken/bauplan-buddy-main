export type ProcurementRuntimeMode =
  | "local"
  | "server-readonly"
  | "server-write"
  | "server-unavailable";

export const PROCUREMENT_RUNTIME_MODE_KEY = "bauplan-procurement-runtime-mode-v1";

export function readProcurementRuntimeMode(
  storage: Pick<Storage, "getItem">,
): ProcurementRuntimeMode {
  try {
    const value = storage.getItem(PROCUREMENT_RUNTIME_MODE_KEY);
    return value === "server-readonly" || value === "server-write" ? value : "local";
  } catch {
    return "local";
  }
}

export function saveProcurementRuntimeMode(
  storage: Pick<Storage, "setItem">,
  mode: ProcurementRuntimeMode,
) {
  try {
    if (mode === "server-unavailable") return;
    storage.setItem(PROCUREMENT_RUNTIME_MODE_KEY, mode);
  } catch {
    // A blocked browser store must never prevent the local fallback.
  }
}

export function resolveProcurementRuntimeMode(
  preferredMode: ProcurementRuntimeMode,
  rolloutActive: boolean,
  writeActive = false,
): ProcurementRuntimeMode {
  if (preferredMode === "local" || !rolloutActive) return "local";
  return writeActive ? "server-write" : "server-readonly";
}
