import { useEffect, useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { configService, migrationService } from "@/services/databaseService";
import apiServiceProvider from "@/services/api/index";

interface MigrationStatus {
  inProgress: boolean;
  progress: number;
  stage: string;
  completed: boolean;
  error?: string;
  results?: {
    users: number;
    projects: number;
    appointments: number;
    documents: number;
  };
}

interface HealthStatus {
  status: "healthy" | "degraded" | "unhealthy";
  services: Record<string, boolean>;
  timestamp: Date;
}

export function useDatabaseConfigPageState() {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [useApi, setUseApi] = useState(configService.shouldUseApi());
  const [healthStatus, setHealthStatus] = useState<HealthStatus | null>(null);
  const [migrationStatus, setMigrationStatus] = useState<MigrationStatus>({
    inProgress: false,
    progress: 0,
    stage: "",
    completed: false,
  });
  const [apiConfig, setApiConfig] = useState({
    baseUrl: configService.getApiConfig().baseUrl,
    timeout: configService.getApiConfig().timeout.toString(),
    retries: configService.getApiConfig().retries.toString(),
  });
  const [dbConfig] = useState({
    host: "localhost",
    port: "5432",
    database: "bauplan_buddy",
    username: "postgres",
  });

  const checkHealthStatus = async () => {
    try {
      setIsLoading(true);
      const status = await apiServiceProvider.healthCheck();
      setHealthStatus(status);
    } catch (error) {
      console.error("Health check failed:", error);
      setHealthStatus({
        status: "unhealthy",
        services: {
          appointments: false,
          projects: false,
          users: false,
          documents: false,
        },
        timestamp: new Date(),
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    checkHealthStatus();
  }, [useApi]);

  const handleToggleApiMode = () => {
    const newValue = !useApi;
    setUseApi(newValue);

    toast({
      title: newValue ? "API-Modus aktiviert" : "localStorage-Modus aktiviert",
      description:
        "Starten Sie die Anwendung neu, damit die Änderungen wirksam werden.",
      variant: "default",
    });
  };

  const handleMigrateData = async () => {
    try {
      setMigrationStatus({
        inProgress: true,
        progress: 0,
        stage: "Vorbereitung der Migration...",
        completed: false,
      });

      const stages = [
        "Daten aus localStorage extrahieren...",
        "Benutzer migrieren...",
        "Projekte migrieren...",
        "Termine migrieren...",
        "Dokumente migrieren...",
        "Migration abschließen...",
      ];

      for (let index = 0; index < stages.length; index += 1) {
        setMigrationStatus((previous) => ({
          ...previous,
          progress: ((index + 1) / stages.length) * 100,
          stage: stages[index],
        }));

        await new Promise((resolve) => setTimeout(resolve, 1500));
      }

      const result = await migrationService.migrateFromLocalStorage();

      if (!result.success) {
        throw new Error(result.message);
      }

      setMigrationStatus({
        inProgress: false,
        progress: 100,
        stage: "Migration abgeschlossen",
        completed: true,
        results: result.migrated,
      });

      toast({
        title: "Migration erfolgreich",
        description: `${result.migrated.users} Benutzer, ${result.migrated.projects} Projekte, ${result.migrated.appointments} Termine und ${result.migrated.documents} Dokumente wurden migriert.`,
        variant: "default",
      });
    } catch (error) {
      setMigrationStatus({
        inProgress: false,
        progress: 0,
        stage: "",
        completed: false,
        error:
          error instanceof Error ? error.message : "Migration fehlgeschlagen",
      });

      toast({
        title: "Migration fehlgeschlagen",
        description:
          error instanceof Error
            ? error.message
            : "Ein unbekannter Fehler ist aufgetreten.",
        variant: "destructive",
      });
    }
  };

  const handleCreateBackup = async () => {
    try {
      setIsLoading(true);
      const result = await migrationService.createBackup();

      if (!result.success) {
        throw new Error(result.message);
      }

      toast({
        title: "Backup erstellt",
        description: "Das Backup wurde erfolgreich heruntergeladen.",
        variant: "default",
      });
    } catch (error) {
      toast({
        title: "Backup fehlgeschlagen",
        description:
          error instanceof Error
            ? error.message
            : "Ein unbekannter Fehler ist aufgetreten.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearData = async () => {
    if (
      !confirm(
        "Sind Sie sicher, dass Sie alle Daten löschen möchten? Diese Aktion kann nicht rückgängig gemacht werden.",
      )
    ) {
      return;
    }

    try {
      setIsLoading(true);
      await apiServiceProvider.clearAllData();

      toast({
        title: "Daten gelöscht",
        description: "Alle Daten wurden erfolgreich gelöscht.",
        variant: "default",
      });

      await checkHealthStatus();
    } catch (error) {
      toast({
        title: "Fehler beim Löschen",
        description:
          error instanceof Error
            ? error.message
            : "Ein unbekannter Fehler ist aufgetreten.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return {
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
  };
}

export type { HealthStatus, MigrationStatus };
