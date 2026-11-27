import { useEffect, useState } from "react";
import { useAppStorage } from "@/hooks/useAppStorage";
import { useToast } from "@/hooks/use-toast";
import { cloudStorageService } from "@/services/cloudStorageService";
import type {
  CloudProvider,
  CloudStorageAuthState,
} from "@/types/cloudStorage";
import { AlertTriangle, CheckCircle, Info } from "lucide-react";

export function useSettingsStoragePageState() {
  const { toast } = useToast();
  const { storageStats, exportData, importData, clearAllData } =
    useAppStorage();

  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [googleDriveStatus, setGoogleDriveStatus] =
    useState<CloudStorageAuthState | null>(null);
  const [oneDriveStatus, setOneDriveStatus] =
    useState<CloudStorageAuthState | null>(null);
  const [dropboxStatus, setDropboxStatus] =
    useState<CloudStorageAuthState | null>(null);

  useEffect(() => {
    const fetchCloudStatuses = async () => {
      setGoogleDriveStatus(
        await cloudStorageService.getConnectionStatus("google_drive"),
      );
      setOneDriveStatus(
        await cloudStorageService.getConnectionStatus("onedrive"),
      );
      setDropboxStatus(
        await cloudStorageService.getConnectionStatus("dropbox"),
      );
    };
    fetchCloudStatuses();
  }, []);

  const handleCloudConnect = (provider: CloudProvider) => {
    try {
      cloudStorageService.connect(provider);
    } catch (error: unknown) {
      toast({
        title: "Fehlende Konfiguration",
        description:
          error instanceof Error
            ? error.message
            : "Verbindung konnte nicht vorbereitet werden.",
        variant: "destructive",
      });
    }
  };

  const handleCloudDisconnect = async (provider: CloudProvider) => {
    try {
      await cloudStorageService.disconnect(provider);
      toast({
        title: "Getrennt",
        description: "Die Cloud-Verbindung wurde erfolgreich getrennt.",
      });
      if (provider === "google_drive") {
        setGoogleDriveStatus({ provider, isConnected: false });
      }
      if (provider === "onedrive") {
        setOneDriveStatus({ provider, isConnected: false });
      }
      if (provider === "dropbox") {
        setDropboxStatus({ provider, isConnected: false });
      }
    } catch (error) {
      toast({
        title: "Fehler beim Trennen",
        description: "Die Verbindung konnte nicht beendet werden.",
        variant: "destructive",
      });
    }
  };

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes";
    const unit = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const index = Math.floor(Math.log(bytes) / Math.log(unit));
    return (
      Math.round((bytes / Math.pow(unit, index)) * 100) / 100 +
      " " +
      sizes[index]
    );
  };

  const handleExport = async () => {
    try {
      setIsExporting(true);
      const jsonData = await exportData();
      const blob = new Blob([jsonData], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `bauplan-buddy-backup-${
        new Date().toISOString().split("T")[0]
      }.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast({
        title: "Export erfolgreich",
        description:
          "Alle Daten (inkl. Offline-Datenbank) wurden erfolgreich exportiert.",
      });
    } catch (error) {
      toast({
        title: "Export fehlgeschlagen",
        description:
          error instanceof Error ? error.message : "Unbekannter Fehler",
        variant: "destructive",
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleImport = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = async (event) => {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (!file) return;

      try {
        setIsImporting(true);
        const text = await file.text();
        const success = await importData(text);

        if (!success) {
          throw new Error("Import fehlgeschlagen");
        }

        toast({
          title: "Import erfolgreich",
          description: "Alle Daten wurden erfolgreich importiert.",
        });
        setTimeout(() => window.location.reload(), 1000);
      } catch (error) {
        toast({
          title: "Import fehlgeschlagen",
          description:
            error instanceof Error ? error.message : "Ungültige Datei",
          variant: "destructive",
        });
      } finally {
        setIsImporting(false);
      }
    };
    input.click();
  };

  const handleClearAll = () => {
    if (
      !window.confirm(
        "Möchten Sie wirklich ALLE Daten löschen? Diese Aktion kann nicht rückgängig gemacht werden!",
      )
    ) {
      return;
    }

    try {
      setIsClearing(true);
      clearAllData();
      toast({
        title: "Daten gelöscht",
        description: "Alle lokalen Daten wurden erfolgreich gelöscht.",
      });
      setTimeout(() => window.location.reload(), 1000);
    } catch (error) {
      toast({
        title: "Fehler",
        description:
          error instanceof Error ? error.message : "Löschen fehlgeschlagen",
        variant: "destructive",
      });
    } finally {
      setIsClearing(false);
    }
  };

  const getStorageStatus = () => {
    if (storageStats.percentage > 80) {
      return { color: "destructive", icon: AlertTriangle, message: "Kritisch" };
    }
    if (storageStats.percentage > 60) {
      return { color: "default", icon: Info, message: "Warnung" };
    }
    return { color: "default", icon: CheckCircle, message: "Normal" };
  };

  return {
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
    storageStatus: getStorageStatus(),
  };
}
