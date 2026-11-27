import { useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";

export interface AuditLogEntry {
  id: string;
  timestamp: Date;
  userId: string;
  user: {
    email: string;
    firstName?: string;
    lastName?: string;
  };
  action: string;
  resource?: string;
  resourceId?: string;
  changes?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}

export interface AuditLogFilters {
  action: string;
  resource: string;
  userId: string;
  startDate?: Date;
  endDate?: Date;
}

const PAGE_SIZE = 50;

const createMockLogs = (): AuditLogEntry[] => {
  const actions = [
    "user.login",
    "project.create",
    "invoice.update",
    "settings.change",
    "report.export",
  ];
  const resources = ["project", "invoice", "quote", "user", "system"];

  return Array.from({ length: 50 }).map((_, index) => ({
    id: `log-${Date.now()}-${index}`,
    timestamp: new Date(Date.now() - Math.floor(Math.random() * 1000000000)),
    userId: "u-1",
    user: {
      email: "demo@bauplan-buddy.de",
      firstName: "Max",
      lastName: "Mustermann",
    },
    action: actions[Math.floor(Math.random() * actions.length)],
    resource: resources[Math.floor(Math.random() * resources.length)],
    resourceId: `res-${Math.floor(Math.random() * 1000)}`,
    ipAddress: `192.168.1.${Math.floor(Math.random() * 255)}`,
    changes: { field: "status", oldValue: "pending", newValue: "active" },
  }));
};

export function useAuditLogViewerState() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<AuditLogFilters>({
    action: "",
    resource: "",
    userId: "",
    startDate: undefined,
    endDate: undefined,
  });
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 800));

      const filteredLogs = createMockLogs()
        .sort((left, right) => right.timestamp.getTime() - left.timestamp.getTime())
        .filter((log) => {
          if (filters.action && !log.action.includes(filters.action)) {
            return false;
          }
          if (filters.resource && log.resource !== filters.resource) {
            return false;
          }
          if (filters.userId && log.userId !== filters.userId) {
            return false;
          }
          if (filters.startDate && log.timestamp < filters.startDate) {
            return false;
          }
          if (filters.endDate && log.timestamp > filters.endDate) {
            return false;
          }
          return true;
        });

      setLogs(filteredLogs);
      setTotal(filteredLogs.length);
    } catch (error) {
      console.error("Failed to load audit logs:", error);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs, page]);

  const updateFilters = useCallback((patch: Partial<AuditLogFilters>) => {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(0);
  }, []);

  const getActionColor = useCallback((action: string) => {
    if (action.includes("create") || action.includes("POST")) {
      return "bg-green-100 text-green-800";
    }
    if (
      action.includes("update") ||
      action.includes("PUT") ||
      action.includes("PATCH")
    ) {
      return "bg-blue-100 text-blue-800";
    }
    if (action.includes("delete") || action.includes("DELETE")) {
      return "bg-red-100 text-red-800";
    }
    if (action.includes("login")) {
      return "bg-purple-100 text-purple-800";
    }
    return "bg-gray-100 text-gray-800";
  }, []);

  const exportLogs = useCallback(() => {
    const csv = [
      ["Timestamp", "User", "Action", "Resource", "Resource ID", "IP Address"].join(
        ","
      ),
      ...logs.map((log) =>
        [
          log.timestamp.toISOString(),
          log.user.email,
          log.action,
          log.resource || "",
          log.resourceId || "",
          log.ipAddress || "",
        ].join(",")
      ),
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `audit-logs-${format(new Date(), "yyyy-MM-dd")}.csv`;
    anchor.click();
  }, [logs]);

  const totalPages = useMemo(() => Math.ceil(total / PAGE_SIZE), [total]);

  return {
    logs,
    loading,
    filters,
    page,
    total,
    totalPages,
    setPage,
    updateFilters,
    loadLogs,
    getActionColor,
    exportLogs,
  };
}
