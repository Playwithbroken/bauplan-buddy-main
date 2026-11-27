import React, { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { getDesktopBootDiagnostics } from "@/desktop/bootMode";
import { UpdateRestartGuardDialog } from "@/components/UpdateRestartGuardDialog";
import {
  ArrowRight,
  Bell,
  Download,
  FolderOpen,
  FileText,
  MonitorCog,
  RefreshCw,
  Sparkles,
} from "lucide-react";

interface DesktopUpdaterPanelProps {
  className?: string;
}

const DESKTOP_UPDATE_LIMITATION =
  "Update-Checks sind in dieser lokalen Desktop-Version derzeit deaktiviert.";

const DesktopUpdaterPanel: React.FC<DesktopUpdaterPanelProps> = ({ className }) => {
  const { toast } = useToast();
  const [isCheckingDesktopUpdate, setIsCheckingDesktopUpdate] = useState(false);
  const [desktopUpdateStatus, setDesktopUpdateStatus] = useState("Noch nicht geprüft");
  const [selectedDesktopPath, setSelectedDesktopPath] = useState("");
  const [desktopDownloadProgress, setDesktopDownloadProgress] = useState(0);
  const [isDownloadingDesktopUpdate, setIsDownloadingDesktopUpdate] = useState(false);
  const [isInstallingDesktopUpdate, setIsInstallingDesktopUpdate] = useState(false);
  const [desktopUpdateReady, setDesktopUpdateReady] = useState(false);
  const [desktopUpdateAvailable, setDesktopUpdateAvailable] = useState(false);
  const [installGuardOpen, setInstallGuardOpen] = useState(false);
  const [isLoadingDiagnostics, setIsLoadingDiagnostics] = useState(false);
  const [bootDiagnostics, setBootDiagnostics] = useState(() => getDesktopBootDiagnostics());
  const [desktopDiagnostics, setDesktopDiagnostics] = useState<null | {
    appVersion: string;
    platform: string;
    startupLogPath: string;
    startupLogTail: string;
    currentUrl: string | null;
    updateReadyToInstall: boolean;
    isDev: boolean;
  }>(null);
  const isDesktopApp = Boolean(window.desktop?.isDesktop);

  const loadDiagnostics = async () => {
    setBootDiagnostics(getDesktopBootDiagnostics());

    if (!window.desktop?.getDiagnostics) {
      setDesktopDiagnostics(null);
      return;
    }

    setIsLoadingDiagnostics(true);
    try {
      const result = await window.desktop.getDiagnostics();
      if (result.ok) {
        setDesktopDiagnostics({
          appVersion: result.appVersion,
          platform: result.platform,
          startupLogPath: result.startupLogPath,
          startupLogTail: result.startupLogTail,
          currentUrl: result.currentUrl,
          updateReadyToInstall: result.updateReadyToInstall,
          isDev: result.isDev,
        });
      }
    } finally {
      setIsLoadingDiagnostics(false);
    }
  };

  useEffect(() => {
    if (!window.desktop?.onUpdaterEvent) {
      return;
    }

    return window.desktop.onUpdaterEvent((event) => {
      if (event.type === "checking-for-update") {
        setDesktopUpdateStatus("Suche nach Updates...");
      } else if (event.type === "update-available") {
        setDesktopUpdateReady(false);
        setDesktopUpdateAvailable(true);
        setDesktopUpdateStatus(
          event.version ? `Version ${event.version} verfügbar` : "Update verfügbar",
        );
      } else if (event.type === "update-not-available") {
        setDesktopUpdateReady(false);
        setDesktopUpdateAvailable(false);
        setIsDownloadingDesktopUpdate(false);
        setDesktopUpdateStatus("Keine Updates gefunden");
      } else if (event.type === "download-progress" && event.progress) {
        setIsDownloadingDesktopUpdate(true);
        setDesktopDownloadProgress(event.progress.percent || 0);
        setDesktopUpdateStatus(
          `Download läuft: ${Math.round(event.progress.percent || 0)}%`
        );
      } else if (event.type === "update-downloaded") {
        setIsDownloadingDesktopUpdate(false);
        setDesktopUpdateAvailable(false);
        setDesktopUpdateReady(true);
        setDesktopDownloadProgress(100);
        setDesktopUpdateStatus("Update heruntergeladen - bereit zur Installation");
        void loadDiagnostics();
      } else if (event.type === "error") {
        setIsDownloadingDesktopUpdate(false);
        setDesktopUpdateStatus(
          event.message ? `Update-Fehler: ${event.message}` : "Update-Fehler"
        );
      }
    });
  }, []);

  useEffect(() => {
    void loadDiagnostics();
  }, []);

  const handleDesktopFilePicker = async () => {
    if (!window.desktop?.openFileDialog) {
      toast({
        title: "Nur in der Desktop-App verfügbar",
        description: "Diese Funktion ist nur in der installierten Desktop-App aktiv.",
        variant: "destructive",
      });
      return;
    }

    const result = await window.desktop.openFileDialog(
      [{ name: "PDF-Dateien", extensions: ["pdf"] }],
      ["openFile"],
      "Lokale PDF auswählen"
    );

    if (result.canceled || result.filePaths.length === 0) {
      return;
    }

    const selectedPath = result.filePaths[0];
    setSelectedDesktopPath(selectedPath);
    toast({
      title: "Datei ausgewählt",
      description: selectedPath,
    });
  };

  const handleDesktopUpdateCheck = async () => {
    if (!window.desktop?.checkForUpdates) {
      toast({
        title: "Nur in der Desktop-App verfügbar",
        description: "Update-Checks sind nur in der installierten Desktop-App aktiv.",
        variant: "destructive",
      });
      return;
    }

    setIsCheckingDesktopUpdate(true);
    try {
      const result = await window.desktop.checkForUpdates();
      if (!result.ok) {
        if (result.reason === "dev_mode") {
          setDesktopUpdateStatus("Deaktiviert im Entwicklungsmodus");
        } else if (result.reason === "check_failed") {
          setDesktopUpdateStatus(DESKTOP_UPDATE_LIMITATION);
        } else if (result.reason === "operation_in_progress") {
          setDesktopUpdateStatus("Eine Update-Aktion läuft bereits.");
        } else {
          setDesktopUpdateStatus(
            result.message || "Update-Check konnte nicht ausgeführt werden"
          );
        }
        return;
      }

      if (result.updateReadyToInstall) {
        setDesktopUpdateReady(true);
        setDesktopUpdateAvailable(false);
        setDesktopUpdateStatus("Update ist installationsbereit");
      } else if (result.update?.version) {
        setDesktopUpdateAvailable(true);
        setDesktopUpdateStatus(`Version ${result.update.version} verfügbar`);
      } else {
        setDesktopUpdateAvailable(false);
        setDesktopUpdateStatus("Keine Updates gefunden");
      }
      toast({
        title: "Update-Check gestartet",
        description: "Der Desktop-Updater prüft auf neue Versionen.",
      });
    } finally {
      setIsCheckingDesktopUpdate(false);
    }
  };

  const handleDesktopNotificationTest = async () => {
    if (!window.desktop?.notify) {
      toast({
        title: "Nur in der Desktop-App verfügbar",
        description: "Desktop-Benachrichtigungen sind im Browser deaktiviert.",
        variant: "destructive",
      });
      return;
    }

    const result = await window.desktop.notify(
      "Bauplan Buddy",
      "Desktop-Benachrichtigungen sind erfolgreich verbunden."
    );

    if (!result.ok) {
      toast({
        title: "Benachrichtigung fehlgeschlagen",
        description: result.reason || "Nicht unterstützt auf diesem System.",
        variant: "destructive",
      });
      return;
    }

    toast({
      title: "Benachrichtigung gesendet",
      description: "Die Benachrichtigung wurde an das Betriebssystem gesendet.",
    });
  };

  const handleDesktopUpdateDownload = async () => {
    if (!window.desktop?.downloadUpdate) {
      toast({
        title: "Nur in der Desktop-App verfügbar",
        description: "Update-Downloads sind nur in der installierten Desktop-App aktiv.",
        variant: "destructive",
      });
      return;
    }

    setIsDownloadingDesktopUpdate(true);
    setDesktopDownloadProgress(0);
    setDesktopUpdateStatus("Download wird gestartet...");

    try {
      const result = await window.desktop.downloadUpdate();
      if (!result.ok) {
        const description =
          result.reason === "no_update_available"
            ? "Bitte zuerst nach einer neuen Version suchen."
            : result.reason === "already_downloaded"
              ? "Das Update wurde bereits heruntergeladen."
              : result.reason === "operation_in_progress"
                ? "Eine Update-Aktion läuft bereits."
                : result.message || "Update-Download fehlgeschlagen";
        setDesktopUpdateStatus(description);
        toast({
          title: "Download fehlgeschlagen",
          description,
          variant: "destructive",
        });
      }
    } finally {
      setIsDownloadingDesktopUpdate(false);
    }
  };

  const handleDesktopUpdateInstall = async () => {
    if (!window.desktop?.installUpdate) {
      toast({
        title: "Nur in der Desktop-App verfügbar",
        description: "Update-Installation ist nur in der installierten Desktop-App aktiv.",
        variant: "destructive",
      });
      return;
    }

    setIsInstallingDesktopUpdate(true);
    try {
      const result = await window.desktop.installUpdate();
      if (!result.ok) {
        toast({
          title: "Installation nicht möglich",
          description:
            result.reason === "no_downloaded_update"
              ? "Bitte zuerst das Update herunterladen."
              : result.message || result.reason || "Unbekannter Fehler",
          variant: "destructive",
        });
        setIsInstallingDesktopUpdate(false);
        return;
      }

      setDesktopUpdateStatus("Installation wird gestartet, App startet neu...");
    } catch (error) {
      setIsInstallingDesktopUpdate(false);
      toast({
        title: "Installation fehlgeschlagen",
        description: error instanceof Error ? error.message : "Unbekannter Fehler",
        variant: "destructive",
      });
    }
  };

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MonitorCog className="h-5 w-5 text-primary" />
          Desktop-Einstellungen
        </CardTitle>
        <CardDescription>
          Lokale Desktop-Funktionen für Dateiauswahl, Updates und Betriebssystem-Benachrichtigungen.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between p-3 border rounded-lg bg-muted/20">
          <div>
            <p className="font-medium">App-Modus</p>
            <p className="text-xs text-muted-foreground">
              {isDesktopApp ? "Desktop-App erkannt" : "Browser-Modus erkannt"}
            </p>
          </div>
          <Badge variant={isDesktopApp ? "default" : "secondary"}>
            {isDesktopApp ? "Desktop aktiv" : "Web aktiv"}
          </Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Button
            variant="outline"
            onClick={handleDesktopFilePicker}
            disabled={!isDesktopApp}
          >
            <FolderOpen className="h-4 w-4 mr-2" />
            PDF lokal wählen
          </Button>
          <Button
            variant="outline"
            onClick={handleDesktopUpdateCheck}
            disabled={!isDesktopApp || isCheckingDesktopUpdate}
          >
            {isCheckingDesktopUpdate ? (
              <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4 mr-2" />
            )}
            Updater pruefen
          </Button>
          <Button
            variant="outline"
            onClick={handleDesktopNotificationTest}
            disabled={!isDesktopApp}
          >
            <Bell className="h-4 w-4 mr-2" />
            Benachrichtigung prüfen
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Button
            variant="outline"
            onClick={handleDesktopUpdateDownload}
            disabled={
              !isDesktopApp ||
              !desktopUpdateAvailable ||
              isDownloadingDesktopUpdate
            }
          >
            {isDownloadingDesktopUpdate ? (
              <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Download className="h-4 w-4 mr-2" />
            )}
            Update herunterladen
          </Button>
          <Button
            onClick={() => setInstallGuardOpen(true)}
            disabled={!isDesktopApp || !desktopUpdateReady || isInstallingDesktopUpdate}
          >
            {isInstallingDesktopUpdate ? (
              <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <ArrowRight className="h-4 w-4 mr-2" />
            )}
            Jetzt installieren
          </Button>
        </div>

        <div className="space-y-2 text-sm">
          <p className="font-medium">Updater-Status</p>
          <p className="text-muted-foreground">{desktopUpdateStatus}</p>
          {isDownloadingDesktopUpdate && (
            <p className="text-xs text-muted-foreground">
              Download-Fortschritt: {Math.round(desktopDownloadProgress)}%
            </p>
          )}
          {desktopUpdateReady && (
            <Badge variant="default">Installationsbereit</Badge>
          )}
          {selectedDesktopPath && (
            <p className="text-xs text-muted-foreground break-all">
              Ausgewählte Datei: {selectedDesktopPath}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between rounded-lg border p-3 bg-muted/20">
          <div>
            <p className="font-medium">Desktop Diagnose</p>
            <p className="text-xs text-muted-foreground">
              Startmodus, letzter Fehler und Main-Process-Log für Support und Fehleranalyse.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadDiagnostics()}
            disabled={isLoadingDiagnostics}
          >
            {isLoadingDiagnostics ? (
              <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <FileText className="h-4 w-4 mr-2" />
            )}
            Aktualisieren
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div className="rounded-lg border p-4 space-y-2">
            <p className="font-medium">Startzustand</p>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Modus</span>
              <Badge variant={bootDiagnostics.mode === "normal" ? "default" : "secondary"}>
                {bootDiagnostics.mode === "normal" ? "Normal" : "Recovery"}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Fehlstarts</span>
              <span>{bootDiagnostics.failureCount}</span>
            </div>
            <div>
              <p className="text-muted-foreground">Letzter Fehler</p>
              <p className="break-words">
                {bootDiagnostics.lastFailure || "Kein registrierter Startfehler"}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Letzter Erfolg</p>
              <p>{bootDiagnostics.lastSuccessAt || "Noch kein erfolgreicher Normalstart"}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Letzter Versuch</p>
              <p>{bootDiagnostics.lastAttemptAt || "Noch kein Desktop-Start registriert"}</p>
            </div>
          </div>

          <div className="rounded-lg border p-4 space-y-2">
            <p className="font-medium">Desktop-Version</p>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Version</span>
              <span>{desktopDiagnostics?.appVersion || "-"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Plattform</span>
              <span>{desktopDiagnostics?.platform || "-"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Updater</span>
              <Badge variant={desktopDiagnostics?.updateReadyToInstall ? "default" : "secondary"}>
                {desktopDiagnostics?.updateReadyToInstall ? "Installationsbereit" : "Kein Download"}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Runtime</span>
              <span>{desktopDiagnostics?.isDev ? "Entwicklung" : "Gepackt"}</span>
            </div>
            <div>
              <p className="text-muted-foreground">Aktuelle URL</p>
              <p className="break-all">{desktopDiagnostics?.currentUrl || "-"}</p>
            </div>
          </div>
        </div>

        <div className="rounded-lg border p-4 space-y-2 text-sm">
          <p className="font-medium">Hauptprozess-Log</p>
          <p className="text-xs text-muted-foreground break-all">
            {desktopDiagnostics?.startupLogPath || "Kein Logpfad verfügbar"}
          </p>
          <pre className="max-h-64 overflow-auto rounded-md bg-muted p-3 text-xs leading-5 whitespace-pre-wrap break-words">
            {desktopDiagnostics?.startupLogTail || "Noch keine Logzeilen verfügbar"}
          </pre>
        </div>
      </CardContent>
      <UpdateRestartGuardDialog
        open={installGuardOpen}
        onOpenChange={setInstallGuardOpen}
        targetLabel="Windows-App aktualisieren"
        versionLabel={desktopDiagnostics?.appVersion}
        onConfirmRestart={async () => {
          setInstallGuardOpen(false);
          await handleDesktopUpdateInstall();
        }}
      />
    </Card>
  );
};

export default DesktopUpdaterPanel;
