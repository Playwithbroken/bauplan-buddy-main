import { isDesktopRuntime } from "@/utils/runtime";

export type AppCapabilityMode = "product" | "desktop-beta" | "recovery";

export type AppCapabilities = {
  mode: AppCapabilityMode;
  isDesktop: boolean;
  isLocalFirst: boolean;
  canUseLocalFiles: boolean;
  canReadLocalFiles: boolean;
  canWriteLocalFiles: boolean;
  canImportDocuments: boolean;
  canLinkDocuments: boolean;
  canOpenDocuments: boolean;
  canDeleteImportedDocuments: boolean;
  canDeleteEInvoiceArtifacts: boolean;
  canRestoreDocumentFiles: boolean;
  canCheckDesktopUpdates: boolean;
  showBetaNavigation: boolean;
  showGlobalSearch: boolean;
  showNotifications: boolean;
  showPresence: boolean;
  showStorageWarning: boolean;
  showLanguageSelector: boolean;
};

export function getAppCapabilities(
  mode: AppCapabilityMode = "product",
): AppCapabilities {
  const isDesktop = isDesktopRuntime();
  const isBetaSurface = mode === "desktop-beta";
  const desktopApi = typeof window === "undefined" ? undefined : window.desktop;
  const canPickFiles = Boolean(desktopApi?.openFileDialog);
  const canReadFiles = Boolean(desktopApi?.readFile);
  const canWriteFiles = Boolean(desktopApi?.writeFile);
  const canCheckFiles = Boolean(desktopApi?.fileExists);
  const canOpenFiles = Boolean(desktopApi?.openPath);
  const canDeleteImportedFiles = Boolean(desktopApi?.deleteImportedFile);
  const canDeleteEInvoiceArtifacts = Boolean(
    desktopApi?.deleteEInvoiceArtifact,
  );

  return {
    mode,
    isDesktop,
    isLocalFirst: isBetaSurface || mode === "recovery" || isDesktop,
    canUseLocalFiles: Boolean(desktopApi?.isDesktop && canPickFiles),
    canReadLocalFiles: Boolean(desktopApi?.isDesktop && canReadFiles),
    canWriteLocalFiles: Boolean(desktopApi?.isDesktop && canWriteFiles),
    canImportDocuments: Boolean(
      desktopApi?.isDesktop &&
        canPickFiles &&
        canReadFiles &&
        canWriteFiles &&
        canDeleteImportedFiles,
    ),
    canLinkDocuments: Boolean(desktopApi?.isDesktop && canPickFiles),
    canOpenDocuments: Boolean(desktopApi?.isDesktop && canCheckFiles && canOpenFiles),
    canDeleteImportedDocuments: Boolean(
      desktopApi?.isDesktop && canDeleteImportedFiles,
    ),
    canDeleteEInvoiceArtifacts: Boolean(
      desktopApi?.isDesktop && canDeleteEInvoiceArtifacts,
    ),
    canRestoreDocumentFiles: Boolean(desktopApi?.isDesktop && canWriteFiles),
    canCheckDesktopUpdates: Boolean(desktopApi?.isDesktop && desktopApi.checkForUpdates),
    showBetaNavigation: isBetaSurface,
    showGlobalSearch: !isBetaSurface && mode !== "recovery",
    showNotifications: !isBetaSurface && mode !== "recovery",
    showPresence: !isBetaSurface && mode !== "recovery",
    showStorageWarning: !isBetaSurface && mode !== "recovery",
    showLanguageSelector: !isBetaSurface && mode !== "recovery",
  };
}
