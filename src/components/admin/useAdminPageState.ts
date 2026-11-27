import { useMemo } from "react";
import { ErrorHandlingService } from "@/services/errorHandlingService";

export interface AdminSystemStats {
  totalUsers: number;
  activeProjects: number;
  systemErrors: number;
  lastBackup: string;
  storageUsed: number;
  systemUptime: string;
}

const systemStats: AdminSystemStats = {
  totalUsers: 12,
  activeProjects: 45,
  systemErrors: 3,
  lastBackup: "2024-01-15T10:30:00Z",
  storageUsed: 85.6,
  systemUptime: "99.8%",
};

export function useAdminPageState() {
  const recentLogs = useMemo(
    () => ErrorHandlingService.getLogs({ limit: 10 }),
    []
  );
  const recentErrors = useMemo(
    () =>
      ErrorHandlingService.getErrorReports({
        resolved: false,
        limit: 5,
      }),
    []
  );

  const handleExportLogs = () => {
    const logs = ErrorHandlingService.exportLogs("csv");
    const blob = new Blob([logs], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `bauplan-buddy-logs-${
      new Date().toISOString().split("T")[0]
    }.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleClearOldLogs = () => {
    ErrorHandlingService.clearOldLogs(30);
    alert("Alte Logs wurden erfolgreich geloescht.");
  };

  return {
    systemStats,
    recentLogs,
    recentErrors,
    handleExportLogs,
    handleClearOldLogs,
  };
}
