import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import {
  AlertTriangle,
  CheckCircle,
  Cloud,
  Database,
  Download,
  HardDrive,
  RefreshCw,
  Server,
  Settings,
  Upload,
  XCircle,
} from "lucide-react";
import { useDatabaseConfigPageState } from "@/components/database/useDatabaseConfigPageState";
import { PageHeaderCard } from "@/components/ui/page-patterns";

const DatabaseConfigPage: React.FC = () => {
  const {
    isLoading,
    useApi,
    healthStatus,
    migrationStatus,
    apiConfig,
    setApiConfig,
    dbConfig,
    checkHealthStatus,
    handleToggleApiMode,
    handleMigrateData,
    handleCreateBackup,
    handleClearData,
  } = useDatabaseConfigPageState();

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "healthy":
        return <CheckCircle className="h-5 w-5 text-green-500" />;
      case "degraded":
        return <AlertTriangle className="h-5 w-5 text-yellow-500" />;
      case "unhealthy":
        return <XCircle className="h-5 w-5 text-red-500" />;
      default:
        return <RefreshCw className="h-5 w-5 text-gray-500" />;
    }
  };

  const getStatusBadge = (isHealthy: boolean) => (
    <Badge variant={isHealthy ? "default" : "destructive"}>
      {isHealthy ? "Aktiv" : "Inaktiv"}
    </Badge>
  );

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeaderCard
        eyebrow="Datenbetrieb"
        title="Datenbank-Konfiguration"
        description="Verwalten Sie Backend-Einstellungen, API-Modus und Datenmigration in einer zentralen Administrationsansicht."
        actions={
          <Button
            onClick={checkHealthStatus}
            disabled={isLoading}
            className="w-full sm:w-auto"
          >
            <RefreshCw
              className={`mr-2 h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
            />
            Status aktualisieren
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Settings className="h-5 w-5" />
            Speicher-Modus
          </CardTitle>
          <CardDescription>
            Wählen Sie zwischen lokalem Speicher und API-Backend.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-4 rounded-lg border p-4 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1">
              <Label className="text-base font-medium">
                API-Backend verwenden
              </Label>
              <p className="text-sm text-muted-foreground">
                Aktivieren Sie diese Option, um das API-Backend anstelle von
                `localStorage` zu verwenden.
              </p>
            </div>
            <Switch checked={useApi} onCheckedChange={handleToggleApiMode} />
          </div>

          <div className="flex items-center gap-4 rounded-lg bg-muted p-4">
            {useApi ? (
              <>
                <Cloud className="h-6 w-6 text-blue-500" />
                <div>
                  <p className="font-medium">API-Backend-Modus</p>
                  <p className="text-sm text-muted-foreground">
                    Daten werden über API-Endpunkte verwaltet.
                  </p>
                </div>
              </>
            ) : (
              <>
                <HardDrive className="h-6 w-6 text-green-500" />
                <div>
                  <p className="font-medium">localStorage-Modus</p>
                  <p className="text-sm text-muted-foreground">
                    Daten werden lokal im Browser gespeichert.
                  </p>
                </div>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="h-5 w-5" />
            System-Status
          </CardTitle>
          <CardDescription>
            Überprüfen Sie den Zustand aller relevanten Systemdienste.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {healthStatus ? (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  {getStatusIcon(healthStatus.status)}
                  <span className="font-medium">Gesamtstatus</span>
                </div>
                <Badge
                  variant={
                    healthStatus.status === "healthy"
                      ? "default"
                      : healthStatus.status === "degraded"
                        ? "secondary"
                        : "destructive"
                  }
                >
                  {healthStatus.status === "healthy"
                    ? "Gesund"
                    : healthStatus.status === "degraded"
                      ? "Eingeschränkt"
                      : "Fehlerhaft"}
                </Badge>
              </div>

              <Separator />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <span className="text-sm">Termine</span>
                  {getStatusBadge(healthStatus.services.appointments)}
                </div>
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <span className="text-sm">Projekte</span>
                  {getStatusBadge(healthStatus.services.projects)}
                </div>
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <span className="text-sm">Benutzer</span>
                  {getStatusBadge(healthStatus.services.users)}
                </div>
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <span className="text-sm">Dokumente</span>
                  {getStatusBadge(healthStatus.services.documents)}
                </div>
              </div>

              <p className="text-xs text-muted-foreground">
                Letzter Check: {healthStatus.timestamp.toLocaleString("de-DE")}
              </p>
            </div>
          ) : (
            <div className="py-8 text-center text-muted-foreground">
              Status wird geladen...
            </div>
          )}
        </CardContent>
      </Card>

      {useApi && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Server className="h-5 w-5" />
              API-Konfiguration
            </CardTitle>
            <CardDescription>
              Konfigurieren Sie die API-Verbindungseinstellungen.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="api-url">Basis-URL</Label>
                <Input
                  id="api-url"
                  value={apiConfig.baseUrl}
                  onChange={(e) =>
                    setApiConfig((prev) => ({ ...prev, baseUrl: e.target.value }))
                  }
                  placeholder="http://localhost:4000/api"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="api-timeout">Timeout (ms)</Label>
                <Input
                  id="api-timeout"
                  type="number"
                  value={apiConfig.timeout}
                  onChange={(e) =>
                    setApiConfig((prev) => ({ ...prev, timeout: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="api-retries">Wiederholungen</Label>
                <Input
                  id="api-retries"
                  type="number"
                  value={apiConfig.retries}
                  onChange={(e) =>
                    setApiConfig((prev) => ({ ...prev, retries: e.target.value }))
                  }
                />
              </div>
            </div>

            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Hinweis</AlertTitle>
              <AlertDescription>
                API-Konfigurationsänderungen erfordern einen Neustart der
                Anwendung.
              </AlertDescription>
            </Alert>
          </CardContent>
        </Card>
      )}

      {useApi && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="h-5 w-5" />
              Datenbank-Konfiguration
            </CardTitle>
            <CardDescription>
              Aktuelle Datenbankverbindungseinstellungen.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Host</Label>
                <Input value={dbConfig.host} readOnly />
              </div>
              <div className="space-y-2">
                <Label>Port</Label>
                <Input value={dbConfig.port} readOnly />
              </div>
              <div className="space-y-2">
                <Label>Datenbank</Label>
                <Input value={dbConfig.database} readOnly />
              </div>
              <div className="space-y-2">
                <Label>Benutzername</Label>
                <Input value={dbConfig.username} readOnly />
              </div>
            </div>

            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Sicherheit</AlertTitle>
              <AlertDescription>
                Datenbankeinstellungen werden über Umgebungsvariablen
                konfiguriert.
              </AlertDescription>
            </Alert>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5" />
            Datenmigration
          </CardTitle>
          <CardDescription>
            Migrieren Sie Daten von localStorage zur Datenbank.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {migrationStatus.inProgress && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">
                  {migrationStatus.stage}
                </span>
                <span className="text-sm text-muted-foreground">
                  {Math.round(migrationStatus.progress)}%
                </span>
              </div>
              <Progress value={migrationStatus.progress} />
            </div>
          )}

          {migrationStatus.error && (
            <Alert variant="destructive">
              <XCircle className="h-4 w-4" />
              <AlertTitle>Migration fehlgeschlagen</AlertTitle>
              <AlertDescription>{migrationStatus.error}</AlertDescription>
            </Alert>
          )}

          {migrationStatus.completed && migrationStatus.results && (
            <Alert>
              <CheckCircle className="h-4 w-4" />
              <AlertTitle>Migration erfolgreich abgeschlossen</AlertTitle>
              <AlertDescription>
                {migrationStatus.results.users} Benutzer,{" "}
                {migrationStatus.results.projects} Projekte,{" "}
                {migrationStatus.results.appointments} Termine und{" "}
                {migrationStatus.results.documents} Dokumente wurden erfolgreich
                migriert.
              </AlertDescription>
            </Alert>
          )}

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Button
              onClick={handleMigrateData}
              disabled={migrationStatus.inProgress || !useApi}
              className="w-full sm:w-auto"
            >
              <Upload className="mr-2 h-4 w-4" />
              Daten migrieren
            </Button>

            <Button
              variant="outline"
              onClick={handleCreateBackup}
              disabled={isLoading}
              className="w-full sm:w-auto"
            >
              <Download className="mr-2 h-4 w-4" />
              Backup erstellen
            </Button>

            <Button
              variant="destructive"
              onClick={handleClearData}
              disabled={isLoading}
              className="w-full sm:w-auto"
            >
              Daten löschen
            </Button>
          </div>

          {!useApi && (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>API-Modus erforderlich</AlertTitle>
              <AlertDescription>
                Aktivieren Sie den API-Modus, um Daten zur Datenbank zu
                migrieren.
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default DatabaseConfigPage;
