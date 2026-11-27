/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL: string
  readonly VITE_USE_API: string
  readonly VITE_USE_MOCK_BACKEND: string
  readonly VITE_QUOTE_SERVICE_URL: string
  readonly VITE_PROJECT_SERVICE_URL: string
  readonly VITE_DELIVERY_SERVICE_URL: string
  readonly VITE_INVOICE_SERVICE_URL: string
  readonly VITE_PROCUREMENT_MIGRATION_PILOT: string
  readonly VITE_PROCUREMENT_SERVER_REQUIRED: string
  readonly MODE: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

interface Window {
  desktop?: {
    isDesktop: boolean;
    ping: () => Promise<{ ok: boolean; platform: string; appVersion: string }>;
    openTearOff: (
      path: string,
      title?: string,
      width?: number,
      height?: number
    ) => Promise<{
      ok: boolean;
      reused?: boolean;
      windowId?: number;
      url?: string;
      reason?: "window_limit_reached" | string;
    }>;
    notify: (title: string, body?: string) => Promise<{ ok: boolean; reason?: string }>;
    openExternal: (url: string) => Promise<{ ok: boolean; reason?: string }>;
    openPath: (targetPath: string) => Promise<{ ok: boolean; reason?: string; message?: string }>;
    chooseCalculationArchive?: () => Promise<{ folder?: { id: string; name: string }; canceled?: boolean; reason?: string }>;
    writeCalculationArchive?: (payload: { id: string; yearFolder: string; letter: string; project: string; files: { filename: string; dataBase64: string }[] }) =>
      Promise<{ ok: boolean; path?: string; letter?: string; project?: string; reason?: string }>;
    projectArchiveFiles?: (payload: { id: string; yearFolder: string; letter: string; project: string; section: string } & (
      { action: 'list' } | { action: 'read'; filename: string } | { action: 'add'; filename: string; dataBase64: string }
    )) => Promise<{ ok: boolean; reason?: string; location?: { yearFolder: string; letter: string; project: string } | null;
      files?: string[]; truncated?: boolean; dataBase64?: string }>;
    openFileDialog: (
      filters?: Array<{ name: string; extensions: string[] }>,
      properties?: Array<"openFile" | "multiSelections">,
      title?: string
    ) => Promise<{ canceled: boolean; filePaths: string[] }>;
    readFile: (targetPath: string) => Promise<{
      ok: boolean;
      reason?: string;
      message?: string;
      path?: string;
      name?: string;
      mimeType?: string;
      size?: number;
      dataBase64?: string;
    }>;
    writeFile: (
      filename: string,
      dataBase64: string,
      directory?: string
    ) => Promise<{
      ok: boolean;
      reason?: string;
      message?: string;
      path?: string;
      name?: string;
      mimeType?: string;
    }>;
    deleteImportedFile: (targetPath: string) => Promise<{
      ok: boolean;
      deleted?: boolean;
      reason?: string;
      message?: string;
    }>;
    deleteEInvoiceArtifact: (targetPath: string) => Promise<{
      ok: boolean;
      deleted?: boolean;
      reason?: string;
      message?: string;
    }>;
    revokeFileAccess: (targetPath: string) => Promise<{
      ok: boolean;
      revoked?: boolean;
      reason?: string;
      message?: string;
    }>;
    fileExists: (targetPath: string) => Promise<{ ok: boolean; exists?: boolean; reason?: string }>;
    checkForUpdates: () => Promise<{
      ok: boolean;
      reason?: string;
      message?: string;
      update?: { version: string; releaseDate?: string } | null;
      updateReadyToInstall?: boolean;
    }>;
    downloadUpdate: () => Promise<{ ok: boolean; reason?: string; message?: string }>;
    installUpdate: () => Promise<{ ok: boolean; reason?: string; message?: string }>;
    getDiagnostics: () => Promise<{
      ok: boolean;
      platform: string;
      appVersion: string;
      startupLogPath: string;
      startupLogTail: string;
      currentUrl: string | null;
      updateReadyToInstall: boolean;
      isDev: boolean;
    }>;
    inspectAuditAnchor: (snapshot: DesktopAuditAnchorSnapshot) => Promise<DesktopAuditAnchorResult>;
    initializeAuditAnchor: (snapshot: DesktopAuditAnchorSnapshot) => Promise<DesktopAuditAnchorResult>;
    advanceAuditAnchor: (
      previous: DesktopAuditAnchorSnapshot,
      next: DesktopAuditAnchorSnapshot
    ) => Promise<DesktopAuditAnchorResult>;
    replaceAuditAnchorForRestore: (
      previous: DesktopAuditAnchorSnapshot,
      next: DesktopAuditAnchorSnapshot
    ) => Promise<DesktopAuditAnchorResult>;
    recoverAuditAnchorForRestore: (
      current: DesktopAuditAnchorSnapshot,
      next: DesktopAuditAnchorSnapshot
    ) => Promise<DesktopAuditAnchorResult>;
    getEInvoiceValidatorStatus: () => Promise<{
      ok: boolean;
      available: boolean;
      reason?: string;
      policy?: Record<string, string>;
    }>;
    validateEInvoiceXml: (targetPath: string) => Promise<{
      ok: boolean;
      accepted?: boolean;
      exitCode?: number | null;
      reason?: string;
      reportXmlPath?: string;
      reportHtmlPath?: string;
      policy?: Record<string, string>;
    }>;
    validateGeneratedEInvoiceXml: (
      invoiceId: string,
      xml: string
    ) => Promise<{
      ok: boolean;
      accepted?: boolean;
      exitCode?: number | null;
      reason?: string;
      invoiceId?: string;
      invoiceXmlPath?: string;
      reportXmlPath?: string;
      reportHtmlPath?: string;
      documentSha256?: string;
      reportXmlSha256?: string;
      reportHtmlSha256?: string;
      policy?: Record<string, string>;
    }>;
    onUpdaterEvent: (handler: (event: {
      type: string;
      version?: string | null;
      message?: string;
      progress?: {
        percent: number;
        bytesPerSecond: number;
        transferred: number;
        total: number;
      };
    }) => void) => () => void;
  };
}

interface DesktopAuditAnchorSnapshot {
  entryCount: number;
  headHash: string | null;
}

interface DesktopAuditAnchorResult {
  ok: boolean;
  status?: "uninitialized" | "initialized" | "match" | "mismatch" | "advanced" | "replaced" | "recovered";
  reason?: string;
  candidate?: DesktopAuditAnchorSnapshot;
  snapshot?: DesktopAuditAnchorSnapshot;
}
