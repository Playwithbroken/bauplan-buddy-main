import { useEffect, useMemo, useState } from "react";
import {
  ErrorHandlingService,
  type ErrorReport,
  type PerformanceMetric,
} from "@/services/errorHandlingService";
import { offlineSync, type OfflineState } from "@/services/offlineSyncService";

export function useDiagnosticsPageState() {
  const [logs, setLogs] = useState(() =>
    ErrorHandlingService.getLogs({ limit: 100 })
  );
  const [errors, setErrors] = useState<ErrorReport[]>(() =>
    ErrorHandlingService.getErrorReports({ limit: 100 })
  );
  const [metrics, setMetrics] = useState<PerformanceMetric[]>(() =>
    ErrorHandlingService.getPerformanceMetrics({ limit: 50 })
  );
  const [state, setState] = useState<OfflineState>(() =>
    offlineSync.getOfflineState()
  );
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    const unsubscribe = offlineSync.addStateListener(setState);
    const interval = window.setInterval(() => {
      setLogs(ErrorHandlingService.getLogs({ limit: 100 }));
      setErrors(ErrorHandlingService.getErrorReports({ limit: 100 }));
      setMetrics(ErrorHandlingService.getPerformanceMetrics({ limit: 50 }));
    }, 2000);
    return () => {
      unsubscribe();
      window.clearInterval(interval);
    };
  }, []);

  const pending = useMemo(() => state.pendingActions.length, [state.pendingActions]);

  const syncNow = async () => {
    setSyncing(true);
    await offlineSync.syncNow();
    setSyncing(false);
  };

  const clearOfflineData = () => {
    offlineSync.clearOfflineData();
  };

  return {
    logs,
    errors,
    metrics,
    state,
    syncing,
    pending,
    syncNow,
    clearOfflineData,
  };
}
