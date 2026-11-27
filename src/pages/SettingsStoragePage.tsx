import React from "react";
import { LayoutWithSidebar } from "@/components/LayoutWithSidebar";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import SyncStatusWidget from "@/components/SyncStatusWidget";
import {
  Cloud,
  Database,
  Download,
  HardDrive,
  Info,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import DesktopUpdaterPanel from "@/components/settings/DesktopUpdaterPanel";
import { useSettingsStoragePageState } from "@/components/settings/useSettingsStoragePageState";

const SettingsStoragePage: React.FC = () => {
  const {
    storageStats,
    isExporting,
    isImporting,
    isClearing,
    googleDriveStatus,
    oneDriveStatus,
    dropboxStatus,
    handleCloudConnect,
    handleCloudDisconnect,
    formatBytes,
    handleExport,
    handleImport,
    handleClearAll,
    storageStatus,
  } = useSettingsStoragePageState();

  const StatusIcon = storageStatus.icon;

  return (
    <LayoutWithSidebar
      breadcrumbItems={[
        { label: "Home", href: "/dashboard" },
        { label: "Einstellungen" },
        { label: "Speicher" },
      ]}
    >
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-3xl space-y-2">
            <h1 className="text-3xl font-semibold tracking-tight">
              Speicher & Backups
            </h1>
            <p className="text-muted-foreground">
              Verwalten Sie lokale Daten, Backups und Cloud-Anbindungen in einer
              zentralen Speicheransicht.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              onClick={handleExport}
              disabled={isExporting}
              className="w-full sm:w-auto"
              variant="outline"
            >
              {isExporting ? (
                <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Download className="mr-2 h-4 w-4" />
              )}
              Daten exportieren
            </Button>
            <Button
              onClick={handleImport}
              disabled={isImporting}
              className="w-full sm:w-auto"
            >
              {isImporting ? (
                <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Upload className="mr-2 h-4 w-4" />
              )}
              Daten importieren
            </Button>
          </div>
        </div>

        <div className="mb-8">
          <SyncStatusWidget />
        </div>

        <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Speichernutzung
              </CardTitle>
              <HardDrive className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {formatBytes(storageStats.used)}
              </div>
              <p className="text-xs text-muted-foreground">
                von {formatBytes(storageStats.available)}
              </p>
              <Progress value={storageStats.percentage} className="mt-2" />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Gespeicherte Elemente
              </CardTitle>
              <Database className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {storageStats.items.length}
              </div>
              <p className="text-xs text-muted-foreground">
                LocalStorage Einträge
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Status</CardTitle>
              <StatusIcon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{storageStatus.message}</div>
              <p className="text-xs text-muted-foreground">
                {storageStats.percentage.toFixed(1)}% ausgelastet
              </p>
            </CardContent>
          </Card>
        </div>

        <Card className="mb-8 overflow-hidden border-sidebar-border shadow-layered-md">
          <div className="absolute left-0 top-0 h-1 w-full bg-gradient-to-r from-blue-500 via-indigo-500 to-primary" />
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Cloud className="h-5 w-5 text-primary" />
              Bring Your Own Cloud
            </CardTitle>
            <CardDescription>
              Verbinden Sie Ihren eigenen Cloud-Speicher für Dokumente und
              Rechnungen. Das spart Datenbankspeicher und hält Ihre Dateien in
              Ihrer eigenen Infrastruktur.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-4 rounded-lg border border-border/50 bg-card p-4 transition-colors hover:bg-accent/30 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="rounded-md bg-blue-50 p-2 dark:bg-blue-900/20">
                  <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      d="M15.341 12H21.5L15.341 1.33203L12.261 6.66603L18.419 17.334H21.5L15.341 12Z"
                      fill="#4285F4"
                    />
                    <path
                      d="M8.65997 12L2.49997 12L8.65997 22.668L11.74 17.334L5.58097 6.66602H2.49997L8.65997 12Z"
                      fill="#34A853"
                    />
                    <path
                      d="M11.74 17.334L14.82 22.668H21.5L18.42 17.334H11.74Z"
                      fill="#FBBC04"
                    />
                    <path
                      d="M5.58097 6.66602L8.66097 1.33203H2.49997L5.58097 6.66602Z"
                      fill="#EA4335"
                    />
                  </svg>
                </div>
                <div>
                  <h4 className="text-sm font-semibold">Google Drive</h4>
                  <p className="text-xs text-muted-foreground">
                    {googleDriveStatus?.isConnected
                      ? `Verbunden ${
                          googleDriveStatus.email
                            ? `(${googleDriveStatus.email})`
                            : ""
                        }`
                      : "Nicht verbunden"}
                  </p>
                </div>
              </div>
              <Button
                variant={googleDriveStatus?.isConnected ? "destructive" : "outline"}
                size="sm"
                className="w-full sm:w-auto"
                onClick={() =>
                  googleDriveStatus?.isConnected
                    ? handleCloudDisconnect("google_drive")
                    : handleCloudConnect("google_drive")
                }
              >
                {googleDriveStatus?.isConnected ? "Trennen" : "Verbinden"}
              </Button>
            </div>

            <div className="flex flex-col gap-4 rounded-lg border border-border/50 bg-card p-4 transition-colors hover:bg-accent/30 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="rounded-md bg-blue-50 p-2 dark:bg-blue-900/20">
                  <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      d="M11.4 10.4C11.4 9.15 12.05 8 13.05 7.45L8.4 2L2 9.15V19.9H11.4V10.4Z"
                      fill="#0078D4"
                    />
                    <path
                      d="M22 10.4C22 7.75 19.8 5.6 17.15 5.6C16.9 5.6 16.6 5.6 16.35 5.65C15.6 3.15 13.3 1.35 10.65 1.35C7.9 1.35 5.55 3.25 4.95 5.85C4.7 5.8 4.45 5.75 4.2 5.75C1.9 5.75 0 7.65 0 9.95C0 12.25 1.9 14.15 4.2 14.15H17.15C19.8 14.15 22 12.05 22 9.4V10.4Z"
                      fill="#0078D4"
                    />
                  </svg>
                </div>
                <div>
                  <h4 className="text-sm font-semibold">Microsoft OneDrive</h4>
                  <p className="text-xs text-muted-foreground">
                    {oneDriveStatus?.isConnected
                      ? `Verbunden ${
                          oneDriveStatus.email ? `(${oneDriveStatus.email})` : ""
                        }`
                      : "Nicht verbunden"}
                  </p>
                </div>
              </div>
              <Button
                variant={oneDriveStatus?.isConnected ? "destructive" : "outline"}
                size="sm"
                className="w-full sm:w-auto"
                onClick={() =>
                  oneDriveStatus?.isConnected
                    ? handleCloudDisconnect("onedrive")
                    : handleCloudConnect("onedrive")
                }
              >
                {oneDriveStatus?.isConnected ? "Trennen" : "Verbinden"}
              </Button>
            </div>

            <div className="flex flex-col gap-4 rounded-lg border border-border/50 bg-card p-4 transition-colors hover:bg-accent/30 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="rounded-md bg-blue-50 p-2 dark:bg-blue-900/20">
                  <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path d="M7 1.5L0 6L7 10.5L14 6L7 1.5Z" fill="#0061FE" />
                    <path d="M7 19.5L0 15L7 10.5L14 15L7 19.5Z" fill="#0061FE" />
                    <path d="M24 6L17 1.5L10 6L17 10.5L24 6Z" fill="#0061FE" />
                    <path d="M17 19.5L10 15L17 10.5L24 15L17 19.5Z" fill="#0061FE" />
                    <path d="M17 21L12 24L7 21V16.5L12 19.5L17 16.5V21Z" fill="#0061FE" />
                  </svg>
                </div>
                <div>
                  <h4 className="text-sm font-semibold">Dropbox</h4>
                  <p className="text-xs text-muted-foreground">
                    {dropboxStatus?.isConnected
                      ? `Verbunden ${
                          dropboxStatus.email ? `(${dropboxStatus.email})` : ""
                        }`
                      : "Nicht verbunden"}
                  </p>
                </div>
              </div>
              <Button
                variant={dropboxStatus?.isConnected ? "destructive" : "outline"}
                size="sm"
                className="w-full sm:w-auto"
                onClick={() =>
                  dropboxStatus?.isConnected
                    ? handleCloudDisconnect("dropbox")
                    : handleCloudConnect("dropbox")
                }
              >
                {dropboxStatus?.isConnected ? "Trennen" : "Verbinden"}
              </Button>
            </div>
          </CardContent>
        </Card>

        <DesktopUpdaterPanel className="mb-8" />

        <Card className="mb-8">
          <CardHeader>
            <CardTitle>Aktionen</CardTitle>
            <CardDescription>
              Sichern, wiederherstellen oder löschen Sie Ihre Daten.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Button
                onClick={handleExport}
                disabled={isExporting}
                className="w-full"
                variant="outline"
              >
                {isExporting ? (
                  <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Download className="mr-2 h-4 w-4" />
                )}
                Daten exportieren
              </Button>

              <Button
                onClick={handleImport}
                disabled={isImporting}
                className="w-full"
                variant="outline"
              >
                {isImporting ? (
                  <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="mr-2 h-4 w-4" />
                )}
                Daten importieren
              </Button>

              <Button
                onClick={handleClearAll}
                disabled={isClearing}
                className="w-full"
                variant="destructive"
              >
                {isClearing ? (
                  <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="mr-2 h-4 w-4" />
                )}
                Alle Daten löschen
              </Button>
            </div>

            <div className="rounded-lg bg-muted/50 p-4">
              <div className="flex items-start space-x-2">
                <Info className="mt-0.5 h-5 w-5 text-muted-foreground" />
                <div className="text-sm">
                  <p className="mb-1 font-medium">Hinweis</p>
                  <p className="text-muted-foreground">
                    Alle Daten werden lokal in Ihrem Browser gespeichert.
                    Erstellen Sie regelmäßig Backups, um Datenverlust zu
                    vermeiden. Die exportierte JSON-Datei enthält Angebote,
                    Projekte, Termine, Rechnungen und Einstellungen.
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Speicherdetails</CardTitle>
            <CardDescription>
              Übersicht über die größten Speicherverbraucher.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {storageStats.items.slice(0, 10).map((item, index) => (
                <div
                  key={index}
                  className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex-1">
                    <div className="text-sm font-medium">{item.key}</div>
                    <div className="flex items-center space-x-2">
                      <Progress
                        value={(item.size / storageStats.used) * 100}
                        className="h-2 w-32"
                      />
                      <span className="text-xs text-muted-foreground">
                        {((item.size / storageStats.used) * 100).toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <Badge variant="outline">{formatBytes(item.size)}</Badge>
                </div>
              ))}
              {storageStats.items.length > 10 && (
                <div className="pt-2 text-center text-sm text-muted-foreground">
                  + {storageStats.items.length - 10} weitere Einträge
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </LayoutWithSidebar>
  );
};

export default SettingsStoragePage;
