import React from "react";
import { LayoutWithSidebar } from "@/components/LayoutWithSidebar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LogLevel } from "@/services/errorHandlingService";
import { RefreshCw, Trash2 } from "lucide-react";
import { useDiagnosticsPageState } from "@/components/diagnostics/useDiagnosticsPageState";
import { PageHeaderCard } from "@/components/ui/page-patterns";

const Diagnostics: React.FC = () => {
  const { logs, errors, state, syncing, pending, syncNow, clearOfflineData } =
    useDiagnosticsPageState();

  return (
    <LayoutWithSidebar
      breadcrumbItems={[
        { label: "Home", href: "/dashboard" },
        { label: "Diagnose" },
      ]}
    >
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <PageHeaderCard
          eyebrow="Systemdiagnose"
          title="Diagnose"
          description="Ueberwachen Sie Verbindungsstatus, Sync-Warteschlange, Fehlereintraege und Systemlogs in einer zentralen Ansicht."
          actions={
            <>
              <Button
                disabled={!state.isOnline || syncing}
                onClick={syncNow}
                className="w-full sm:w-auto"
              >
                <RefreshCw
                  className={`mr-2 h-4 w-4 ${syncing ? "animate-spin" : ""}`}
                />
                Jetzt synchronisieren
              </Button>
              <Button
                variant="outline"
                onClick={clearOfflineData}
                className="w-full sm:w-auto"
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Offline-Daten loeschen
              </Button>
            </>
          }
        />

        <Card>
          <CardHeader>
            <CardTitle>Systemstatus</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <Badge variant={state.isOnline ? "default" : "destructive"}>
                {state.isOnline ? "Online" : "Offline"}
              </Badge>
              <Badge variant="secondary">Pending Aktionen: {pending}</Badge>
              {state.lastSync && (
                <Badge>
                  Letzter Sync: {new Date(state.lastSync).toLocaleString()}
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>Logs</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="max-h-[400px] space-y-2 overflow-auto text-sm">
                {logs.map((log) => (
                  <div key={log.id} className="flex items-start gap-2">
                    <Badge
                      variant={
                        log.level >= LogLevel.ERROR ? "destructive" : "secondary"
                      }
                    >
                      {LogLevel[log.level]}
                    </Badge>
                    <div>
                      <div className="font-mono text-xs text-gray-500">
                        {new Date(log.timestamp).toLocaleString()} ? {log.category}
                      </div>
                      <div>{log.message}</div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Fehler</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="max-h-[400px] space-y-3 overflow-auto text-sm">
                {errors.map((error) => (
                  <div key={error.id} className="rounded border p-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="font-medium">{error.errorType}</div>
                      <Badge
                        variant={error.resolved ? "secondary" : "destructive"}
                      >
                        {error.severity}
                      </Badge>
                    </div>
                    <div className="text-xs text-gray-600">
                      {new Date(error.timestamp).toLocaleString()}
                    </div>
                    <div className="mt-1">{error.message}</div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </LayoutWithSidebar>
  );
};

export default Diagnostics;
