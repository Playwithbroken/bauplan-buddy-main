import { useEffect, useState } from "react";
import { useToast } from "@/hooks/use-toast";
import DeploymentConfigService, {
  type DeploymentMode,
  type DeploymentConfig,
} from "@/services/deploymentConfigService";
import { HardDrive, Server, Cloud } from "lucide-react";

export function useSettingsDeploymentState() {
  const { toast } = useToast();
  const deploymentService = DeploymentConfigService.getInstance();

  const [config, setConfig] = useState<DeploymentConfig>(
    deploymentService.getConfig(),
  );
  const [isTesting, setIsTesting] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<{
    mode: DeploymentMode;
    success: boolean;
    latency?: number;
    error?: string;
  } | null>(null);

  useEffect(() => {
    const handleConfigChange = (event: CustomEvent<DeploymentConfig>) => {
      setConfig(event.detail);
    };

    window.addEventListener(
      "deploymentConfigChanged",
      handleConfigChange as EventListener,
    );
    return () => {
      window.removeEventListener(
        "deploymentConfigChanged",
        handleConfigChange as EventListener,
      );
    };
  }, []);

  const handleModeChange = (mode: DeploymentMode) => {
    deploymentService.setDeploymentMode(mode);
    setConfig(deploymentService.getConfig());

    toast({
      title: "Deployment-Modus geändert",
      description: `Umstellung auf ${getModeLabel(mode)} erfolgreich.`,
    });
  };

  const handleTestConnection = async (mode: DeploymentMode) => {
    setIsTesting(true);
    setConnectionStatus(null);

    try {
      const result = await deploymentService.testConnection(mode);
      setConnectionStatus({ mode, ...result });

      if (result.success) {
        toast({
          title: "Verbindung erfolgreich",
          description: result.latency
            ? `Latenz: ${result.latency}ms`
            : "Lokaler Modus funktioniert",
        });
      } else {
        toast({
          title: "Verbindung fehlgeschlagen",
          description: result.error,
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Test fehlgeschlagen",
        description:
          error instanceof Error ? error.message : "Unbekannter Fehler",
        variant: "destructive",
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSaveLocal = () => {
    deploymentService.configureLocal(config.local);
    toast({
      title: "Einstellungen gespeichert",
      description: "Lokale Einstellungen wurden aktualisiert.",
    });
  };

  const handleSaveSelfHosted = () => {
    deploymentService.configureSelfHosted(config.selfHosted);
    toast({
      title: "Einstellungen gespeichert",
      description: "Self-Hosted Einstellungen wurden aktualisiert.",
    });
  };

  const handleSaveCloud = () => {
    deploymentService.configureCloud(config.cloud);
    toast({
      title: "Einstellungen gespeichert",
      description: "Cloud Einstellungen wurden aktualisiert.",
    });
  };

  const getModeLabel = (mode: DeploymentMode): string => {
    switch (mode) {
      case "local":
        return "Lokal (Browser)";
      case "self-hosted":
        return "Eigener Server";
      case "cloud":
        return "Cloud (SaaS)";
    }
  };

  const getModeIcon = (mode: DeploymentMode) => {
    switch (mode) {
      case "local":
        return HardDrive;
      case "self-hosted":
        return Server;
      case "cloud":
        return Cloud;
    }
  };

  return {
    config,
    setConfig,
    isTesting,
    connectionStatus,
    handleModeChange,
    handleTestConnection,
    handleSaveLocal,
    handleSaveSelfHosted,
    handleSaveCloud,
    getModeLabel,
    getModeIcon,
  };
}
