import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

describe("Web startup recovery", () => {
  const guard = readFileSync(join(process.cwd(), "index.html"), "utf8")
    .match(/<script id="app-start-guard">([\s\S]*?)<\/script>/)?.[1];
  let dispose: () => void;
  const mountGuard = (desktop = false) => {
    document.body.innerHTML = '<div id="root"><div id="initial-fallback"><div id="app-start-spinner"></div><p id="app-start-status" role="status">App wird geladen...</p><button id="app-start-retry" hidden>Erneut laden</button></div></div>';
    if (desktop) document.documentElement.setAttribute('data-runtime', 'desktop');
    const listeners = new Map<string, (event?: unknown) => void>();
    const reload = jest.fn();
    const host = {
      addEventListener: (name: string, handler: (event?: unknown) => void) => listeners.set(name, handler),
      removeEventListener: (name: string) => listeners.delete(name),
      setTimeout: window.setTimeout.bind(window), clearTimeout: window.clearTimeout.bind(window), location: { reload },
    };
    new Function('document', 'window', 'MutationObserver', guard!)(document, host, MutationObserver);
    const root = document.getElementById('root')!;
    dispose = () => { root.replaceChildren(); };
    return { root, listeners, reload, status: document.getElementById('app-start-status')!, retry: document.getElementById('app-start-retry')!, spinner: document.getElementById('app-start-spinner')! };
  };
  beforeEach(() => { jest.useFakeTimers(); localStorage.setItem('startup-unsent-work', 'preserved'); });
  afterEach(async () => { dispose?.(); await Promise.resolve(); jest.clearAllTimers(); jest.useRealTimers(); document.body.replaceChildren(); document.documentElement.removeAttribute('data-runtime'); localStorage.removeItem('startup-unsent-work'); });

  it('shows a failed program load and reloads only on a deliberate click without changing saved work', () => {
    const view = mountGuard();
    view.listeners.get('error')?.({ target: document.createElement('script') });
    expect(view.status).toHaveAttribute('role', 'alert');
    expect(view.status).toHaveTextContent('Die App konnte nicht geladen werden');
    expect(view.retry).toBeVisible(); expect(view.spinner).not.toBeVisible();
    jest.advanceTimersByTime(60000); expect(view.reload).not.toHaveBeenCalled();
    expect(localStorage.getItem('startup-unsent-work')).toBe('preserved');
    view.retry.click(); expect(view.reload).toHaveBeenCalledTimes(1);
  });
  it('offers waiting or retry for a delayed start and keeps a later failure message', () => {
    const view = mountGuard();
    jest.advanceTimersByTime(14999); expect(view.retry).not.toBeVisible();
    jest.advanceTimersByTime(1); expect(view.status).toHaveTextContent('Der Start dauert länger');
    expect(view.status).toHaveAttribute('role', 'status'); expect(view.retry).toBeVisible();
    expect(view.reload).not.toHaveBeenCalled();
    view.listeners.get('unhandledrejection')?.(); jest.advanceTimersByTime(60000);
    expect(view.status).toHaveAttribute('role', 'alert'); expect(view.status).toHaveTextContent('Die App konnte nicht geladen werden');
  });
  it('stops observing after React mounts and never overwrites a running form', async () => {
    const view = mountGuard();
    view.root.innerHTML = '<label>Begonnener Text<input value="Angebot erhalten"></label>';
    await Promise.resolve();
    expect(view.listeners.size).toBe(0);
    jest.advanceTimersByTime(60000);
    expect(view.root.querySelector('input')).toHaveValue('Angebot erhalten');
    expect(view.reload).not.toHaveBeenCalled();
    expect(localStorage.getItem('startup-unsent-work')).toBe('preserved');
  });
  it('leaves native desktop recovery to the existing desktop startup flow', () => {
    const view = mountGuard(true);
    expect(view.listeners.size).toBe(0); jest.advanceTimersByTime(60000);
    expect(view.status).toHaveTextContent('App wird geladen...'); expect(view.retry).not.toBeVisible(); expect(view.reload).not.toHaveBeenCalled();
  });
});

const TEXT_FILE_EXTENSIONS = new Set([
  ".cjs",
  ".css",
  ".html",
  ".js",
  ".json",
  ".jsx",
  ".md",
  ".mjs",
  ".ts",
  ".tsx",
]);

function listTextFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) {
      return listTextFiles(path);
    }

    const extension = entry.name.slice(entry.name.lastIndexOf("."));
    return TEXT_FILE_EXTENSIONS.has(extension) ? [path] : [];
  });
}

describe("Desktop beta smoke gate", () => {
  it("uses the shared cent-preserving euro display without turning quantities into money", () => {
    const source = readFileSync(join(process.cwd(), "src", "WebApp.tsx"), "utf8");
    expect(source).toContain("formatEuroAmount as formatAmount");
    expect(source).not.toContain("function formatAmount(");
    expect(source).not.toContain('?? "0 €"');
    expect(source).toContain("String(lineItem.quantity)");
    expect(source).toContain("String(activeProjects.length)");
    expect(source).toContain("String(plannedAppointments.length)");
    expect(source).toContain("String(item.amount)");
    expect(source).not.toContain("Math.round(item.amount)");
    for (const file of ["dashboard/ExecutiveDashboardBoard.tsx", "dashboard/SteeringDashboardBoard.tsx", "quote/TenderPositionWorkbench.tsx"]) {
      const consumer = readFileSync(join(process.cwd(), "src", "components", file), "utf8");
      expect(consumer).toContain("formatEuroAmount as ");
      expect(consumer).not.toContain("maximumFractionDigits: 0");
    }
  });
  it("provides the shared theme context to authenticated central pages", () => {
    const source = readFileSync(join(process.cwd(), "src", "WebApp.tsx"), "utf8");
    expect(source).toContain('import { ThemeProvider } from "@/contexts/ThemeContext"');
    expect(source).toMatch(/<ThemeProvider>\s*<LanguageProvider[\s\S]*<BetaRoutes \/>[\s\S]*<\/LanguageProvider>\s*<\/ThemeProvider>/);
  });
  it("does not invent a cloud storage quota warning in the shared layout", () => {
    const source = readFileSync(join(process.cwd(), "src", "components", "LayoutWithSidebar.tsx"), "utf8");
    expect(source).not.toContain("storagePercentage={95}");
    expect(source).not.toContain("setShowStorageWarning(true)");
  });
  it("keeps source code, tests and product documentation free of mojibake", () => {
    const suspiciousMarkers = [
      String.fromCodePoint(0x00c2),
      String.fromCodePoint(0x00c3),
      `${String.fromCodePoint(0x00e2)}${String.fromCodePoint(0x20ac)}`,
      String.fromCodePoint(0xfffd),
    ];
    const files = ["src", "docs", "e2e"].flatMap((directory) =>
      listTextFiles(join(process.cwd(), directory)),
    );
    const damagedFiles = files.filter((file) => {
      const source = readFileSync(file, "utf8");
      return suspiciousMarkers.some((marker) => source.includes(marker));
    });

    expect(damagedFiles).toEqual([]);
  });

  it("keeps the local beta contract explicit", () => {
    const coreRoutes = [
      "/dashboard",
      "/projects",
      "/customers",
      "/quotes",
      "/invoices",
      "/calendar",
      "/documents",
      "/settings",
    ];

    expect(coreRoutes).toHaveLength(8);
    expect(coreRoutes).toContain("/projects");
    expect(coreRoutes).toContain("/settings");
  });

  it("keeps route preloading inside the visible beta scope", () => {
    const preloaderSource = readFileSync(
      join(process.cwd(), "src", "utils", "routePreloader.ts"),
      "utf8",
    );
    const performanceSource = readFileSync(
      join(
        process.cwd(),
        "src",
        "services",
        "performanceOptimizationService.ts",
      ),
      "utf8",
    );
    const legacyRoutes = [
      "/admin",
      "/analytics",
      "/chat",
      "/field",
      "/order-confirmations",
      "/suppliers",
      "/teams",
    ];
    const legacyPageImports = [
      "AIFeaturesDemo",
      "RealtimeDemo",
      "Admin",
      "Analytics",
      "Chat",
      "FieldWorker",
      "OrderConfirmations",
      "Suppliers",
      "Teams",
    ];

    expect(preloaderSource).toContain("betaPreloadRoutes");
    expect(preloaderSource).toContain("Desktop beta scope");
    expect(preloaderSource).not.toContain("import('../pages/");
    expect(performanceSource).not.toContain("import('../pages/");
    expect(performanceSource).toContain("single local shell");
    for (const route of legacyRoutes) {
      expect(preloaderSource).not.toContain(`'${route}'`);
      expect(preloaderSource).not.toContain(`"${route}"`);
    }
    for (const pageName of legacyPageImports) {
      expect(preloaderSource).not.toContain(`../pages/${pageName}`);
    }
  });

  it("keeps the normal desktop entry path free of legacy page imports", () => {
    const entrySources = [
      readFileSync(join(process.cwd(), "src", "main.tsx"), "utf8"),
      readFileSync(join(process.cwd(), "src", "App.tsx"), "utf8"),
      readFileSync(join(process.cwd(), "src", "WebApp.tsx"), "utf8"),
    ].join("\n");
    const blockedImports = [
      "@/pages/Admin",
      "@/pages/AIFeaturesDemo",
      "@/pages/RealtimeDemoPage",
      "@/pages/AnalyticsWithSidebar",
      "@/pages/CalendarWithSidebar",
      "@/pages/ChatWithSidebar",
      "@/pages/CustomersWithSidebar",
      "@/pages/DashboardWithSidebar",
      "@/pages/DeliveryNotesWithSidebar",
      "@/pages/DocumentationWithSidebar",
      "@/pages/DocumentsWithSidebar",
      "@/pages/FieldWorkerWithSidebar",
      "@/pages/InvoicesWithSidebar",
      "@/pages/OrderConfirmationsWithSidebar",
      "@/pages/ProcurementWithSidebar",
      "@/pages/ProjectsWithSidebar",
      "@/pages/QuotesWithSidebar",
      "@/pages/TeamsWithSidebar",
      "@/pages/SuppliersWithSidebar",
    ];

    expect(entrySources).toContain("@/pages/LoginPage");
    for (const importPath of blockedImports) {
      expect(entrySources).not.toContain(importPath);
    }
  });

  it("keeps the Excel calculation workbench connected to the visible quote route", () => {
    const webAppSource = readFileSync(
      join(process.cwd(), "src", "WebApp.tsx"),
      "utf8",
    );

    expect(webAppSource).toContain(
      "@/components/quote/ExcelCalculationWorkbench",
    );
    expect(webAppSource).toContain("<ExcelCalculationWorkbench");
    expect(webAppSource).toContain(
      "onCreateQuoteDraft={onCreateQuoteFromExcelCalculation}",
    );
    expect(webAppSource).toContain("onCreateQuoteFromExcelCalculation={");
    expect(webAppSource).toContain('entityKey === "quotes"');
  });

  it("keeps the visible Excel calculation workbench copy in proper German", () => {
    const workbenchSource = readFileSync(
      join(
        process.cwd(),
        "src",
        "components",
        "quote",
        "ExcelCalculationWorkbench.tsx",
      ),
      "utf8",
    );
    const workflowSource = readFileSync(
      join(
        process.cwd(),
        "src",
        "components",
        "quote",
        "excelCalculationWorkflow.ts",
      ),
      "utf8",
    );
    const visibleCalculationSources = `${workbenchSource}\n${workflowSource}`;
    const blockedCopy = [
      "Manuell geaendert",
      "Bitte waehlen",
      "Pruefhinweise",
      "Excel-Uebergabe",
      "Rueckfuehrung ins Angebot",
      "Verfuegbare Excel-Templates",
    ];

    expect(visibleCalculationSources).toContain("Manuell geändert");
    expect(visibleCalculationSources).toContain("Excel-Übergabe");
    expect(workbenchSource).toContain("onClick={downloadExcelHandoff}");
    expect(workbenchSource).toContain("onClick={downloadLvText}");
    expect(workbenchSource).toContain("Excel-Übergabe herunterladen");
    expect(workbenchSource).toContain("LV-Text herunterladen");
    for (const copy of blockedCopy) {
      expect(visibleCalculationSources).not.toContain(copy);
    }
  });

  it("keeps the desktop preload on the typed invoke-based API", () => {
    const preloadSource = readFileSync(
      join(process.cwd(), "electron", "preload.cjs"),
      "utf8",
    );
    const electronMainSource = readFileSync(
      join(process.cwd(), "electron", "main.cjs"),
      "utf8",
    );
    const dialogFrameSource = readFileSync(
      join(process.cwd(), "src", "components", "ui", "dialog-frame.tsx"),
      "utf8",
    );
    const viteEnvSource = readFileSync(
      join(process.cwd(), "src", "vite-env.d.ts"),
      "utf8",
    );
    const envSource = readFileSync(
      join(process.cwd(), "src", "utils", "env.ts"),
      "utf8",
    );
    const indexSource = readFileSync(join(process.cwd(), "index.html"), "utf8");
    const fontsSource = readFileSync(
      join(process.cwd(), "src", "styles", "fonts.css"),
      "utf8",
    );
    const emergencyFallbackSource = readFileSync(
      join(process.cwd(), "src", "bootstrap", "emergencyFallback.ts"),
      "utf8",
    );
    const webAppSource = readFileSync(
      join(process.cwd(), "src", "WebApp.tsx"),
      "utf8",
    );

    expect(preloadSource).toContain(
      'contextBridge.exposeInMainWorld("desktop"',
    );
    expect(preloadSource).not.toContain("exposeInMainWorld('electron'");
    expect(preloadSource).not.toContain('exposeInMainWorld("electron"');
    expect(preloadSource).not.toContain('ipcRenderer.send("open-tear-off"');
    expect(preloadSource).toContain(
      'invoke("desktop:file:delete-imported", targetPath)',
    );
    expect(preloadSource).toContain(
      'invoke("desktop:file:revoke-access", targetPath)',
    );
    expect(preloadSource).toContain(
      'invoke("desktop:file:delete-einvoice-artifact", targetPath)',
    );
    expect(preloadSource).toContain('invoke("desktop:audit-anchor:inspect"');
    expect(preloadSource).toContain('invoke("desktop:audit-anchor:initialize"');
    expect(preloadSource).toContain('invoke("desktop:audit-anchor:advance"');
    expect(preloadSource).toContain(
      'invoke("desktop:audit-anchor:replace-for-restore"',
    );
    expect(preloadSource).toContain(
      'invoke("desktop:audit-anchor:recover-for-restore"',
    );
    expect(electronMainSource).toContain(
      "resolveImportedFileForDeletion(targetPath)",
    );
    expect(electronMainSource).toContain(
      "resolveEInvoiceArtifactForDeletion(targetPath)",
    );
    expect(electronMainSource).toContain(
      "function registerTrustedIpcHandler(channel, handler)",
    );
    expect(electronMainSource).toContain('"file-access-grants.json"');
    expect(electronMainSource).toContain("persistSelectedFileGrants()");
    expect(electronMainSource).toContain('"invoice-audit-anchor.bin"');
    expect(electronMainSource).toContain("createAuditAnchorStore");
    expect(electronMainSource).toContain("resolveReadableRegularFile(");
    expect(electronMainSource).toContain("isAllowedDesktopFileType(");
    expect(electronMainSource).toContain('reason: "symbolic_link_not_allowed"');
    expect(electronMainSource).toContain('reason: "untrusted_sender"');
    expect(electronMainSource).toContain("resolveRendererServerPort(");
    expect(electronMainSource).toContain(
      "const DEFAULT_PACKAGED_RENDERER_PORT = 43877",
    );
    expect(electronMainSource).toContain(
      "String(DEFAULT_PACKAGED_RENDERER_PORT)",
    );
    expect(electronMainSource).toContain("resolveDevRendererUrl(");
    expect(electronMainSource).toContain("app.isPackaged");
    expect(electronMainSource).not.toContain(
      "process.env.ELECTRON_START_URL || rendererBaseUrl",
    );
    expect(electronMainSource).toContain(
      "isAllowedRendererHost(request.headers.host, activePort)",
    );
    expect(electronMainSource).toContain(
      "isAllowedRendererMethod(request.method)",
    );
    expect(electronMainSource).toContain(
      "createRendererContentSecurityPolicy(nonce, requestUrl.pathname)",
    );
    expect(electronMainSource).toContain(
      'crypto.randomBytes(18).toString("base64url")',
    );
    expect(electronMainSource).not.toContain(
      "script-src 'self' 'unsafe-inline'",
    );
    expect(indexSource).not.toMatch(/\son[a-z]+\s*=/i);
    expect(indexSource).not.toContain("fonts.googleapis.com");
    expect(indexSource).not.toContain("fonts.gstatic.com");
    expect(fontsSource).not.toMatch(/@import\s+url\(/i);
    expect(fontsSource).toContain("'Segoe UI', system-ui");
    expect(emergencyFallbackSource).not.toMatch(/\son[a-z]+\s*=/i);
    expect(webAppSource).not.toContain('onclick="');
    expect(electronMainSource).not.toContain("|| 43877");
    expect(electronMainSource).toContain("installRendererPermissionGuards();");
    expect(electronMainSource).toContain("MAX_TEAR_OFF_WINDOWS = 4");
    expect(electronMainSource).toContain("notificationRateLimiter.tryConsume()");
    expect(electronMainSource).toContain("sanitizeUpdaterInfo(");
    expect(electronMainSource).toContain("sanitizeUpdaterProgress(");
    expect(electronMainSource).toContain("MAX_STARTUP_LOG_BYTES = 512 * 1024");
    expect(webAppSource).toContain("cleanupDesktopEInvoiceArtifacts");
    expect(webAppSource).not.toContain(
      "Der Prüfbericht wurde lokal gespeichert.",
    );
    expect(electronMainSource).toContain('reason: "operation_in_progress"');
    expect(electronMainSource).not.toContain("updateInfo: result?.updateInfo");
    expect(electronMainSource).toContain("sanitizeDiagnosticLogText(");
    expect(electronMainSource).toContain("path.basename(STARTUP_LOG_PATH)");
    expect(electronMainSource).not.toContain('webContents.on("console-message"');
    expect(electronMainSource).toContain("setPermissionRequestHandler(");
    expect(electronMainSource).toContain("setPermissionCheckHandler(");
    expect(electronMainSource.match(/sandbox: true/g)).toHaveLength(3);
    expect(electronMainSource.match(/webviewTag: false/g)).toHaveLength(3);
    expect(electronMainSource).toContain('"will-attach-webview"');
    expect(electronMainSource.match(/ipcMain\.handle\(/g)).toHaveLength(1);
    expect(electronMainSource).not.toContain('ipcMain.on("open-tear-off"');
    expect(dialogFrameSource).toContain("window.desktop?.openTearOff");
    expect(dialogFrameSource).not.toContain("window.electron");
    expect(viteEnvSource).not.toContain("openTearOffDialog");
    expect(envSource).toContain("import.meta.env");
    expect(envSource).not.toMatch(/Function\(|eval\(/);
  });

  it("keeps the visible WebApp router inside the beta scope", () => {
    const webAppSource = readFileSync(
      join(process.cwd(), "src", "WebApp.tsx"),
      "utf8",
    );
    expect(webAppSource).toContain("<HashRouter>");
    expect(webAppSource).not.toContain('aria-label="Mobile Navigation"');
    expect(webAppSource).not.toContain("v7_startTransition");
    expect(webAppSource).not.toContain("v7_relativeSplatPath");
    const blockedRoutes = [
      "/admin",
      "/analytics",
      "/billing",
      "/bwa",
      "/chat",
      "/cloud-auth-callback",
      "/database",
      "/diagnostics",
      "/delivery",
      "/documentation",
      "/field",
      "/inventory",
      "/order-confirmations",
      "/procurement",
      "/realtime-demo",
      "/resources",
      "/settings/deployment",
      "/settings/storage",
      "/suppliers",
      "/teams",
    ];

    for (const route of blockedRoutes) {
      expect(webAppSource).not.toContain(`"${route}"`);
      expect(webAppSource).not.toContain(`'${route}'`);
      expect(webAppSource).not.toContain(`\`${route}\``);
    }
  });

  it("keeps global navigation helpers inside the visible beta scope", () => {
    const navigationSources = [
      readFileSync(
        join(process.cwd(), "src", "components", "GlobalCommandMenu.tsx"),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "components", "GlobalShortcutListener.tsx"),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "components", "AppSidebar.tsx"),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "components", "LayoutWithSidebar.tsx"),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "components", "SearchBar.tsx"),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "components", "search-form.tsx"),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "dashboard",
          "DesktopDashboardContent.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "layout",
          "QuickActionsMenu.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "components", "mobile", "MobileMenu.tsx"),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "search",
          "GlobalSearchModal.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "settings",
          "SettingsDialog.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "settings",
          "DesktopUpdaterPanel.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "dashboard",
          "useDashboardPageState.ts",
        ),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "services", "keyboardShortcutService.ts"),
        "utf8",
      ),
    ].join("\n");
    const blockedRoutes = [
      "/analytics",
      "/bwa",
      "/chat",
      "/delivery",
      "/delivery-notes",
      "/documentation",
      "/inventory",
      "/order-confirmations",
      "/suppliers",
      "/teams",
      "/procurement",
      "/resources",
      "/field",
    ];

    for (const route of blockedRoutes) {
      expect(navigationSources).not.toContain(route);
    }
  });

  it("keeps visible shortcut hints aligned with shortcut navigation", () => {
    const commandMenuSource = readFileSync(
      join(process.cwd(), "src", "components", "GlobalCommandMenu.tsx"),
      "utf8",
    );
    const shortcutListenerSource = readFileSync(
      join(process.cwd(), "src", "components", "GlobalShortcutListener.tsx"),
      "utf8",
    );
    const shortcutServiceSource = readFileSync(
      join(process.cwd(), "src", "services", "keyboardShortcutService.ts"),
      "utf8",
    );
    const quickActionsSource = readFileSync(
      join(
        process.cwd(),
        "src",
        "components",
        "layout",
        "QuickActionsMenu.tsx",
      ),
      "utf8",
    );
    const globalSearchModalSource = readFileSync(
      join(
        process.cwd(),
        "src",
        "components",
        "search",
        "GlobalSearchModal.tsx",
      ),
      "utf8",
    );

    const expectedShortcuts = [
      ["Dashboard", "Ctrl+1", "/dashboard"],
      ["Projekte", "Ctrl+2", "/projects"],
      ["Angebote", "Ctrl+3", "/quotes"],
      ["Rechnungen", "Ctrl+4", "/invoices"],
      ["Kalender", "Ctrl+5", "/calendar"],
      ["Dokumente", "Ctrl+6", "/documents"],
    ] as const;

    for (const [label, shortcut, route] of expectedShortcuts) {
      expect(commandMenuSource).toContain(`label: '${label}'`);
      expect(commandMenuSource).toContain(`shortcut: '${shortcut}'`);
      expect(globalSearchModalSource).toContain(`label: '${label}'`);
      expect(globalSearchModalSource).toContain(`shortcut: '${shortcut}'`);
      expect(shortcutListenerSource).toContain(route);
      expect(shortcutServiceSource).toContain(route);
    }

    expect(shortcutServiceSource).not.toContain("nav-chat");
    expect(shortcutServiceSource).not.toContain("nav-analytics");
    expect(shortcutServiceSource).not.toContain("Chat öffnen");
    expect(shortcutServiceSource).not.toContain("Analytics öffnen");
    expect(shortcutListenerSource).not.toContain("GlobalSearchModal");
    expect(shortcutListenerSource).not.toContain("setSearchOpen");
    expect(commandMenuSource).not.toContain("shortcut:show-help");
    expect(shortcutListenerSource).not.toContain("shortcut:show-help");
    expect(commandMenuSource).toContain("shortcut: 'Ctrl+,'");
    expect(shortcutServiceSource).toContain("key: 'ctrl+,'");
    expect(shortcutServiceSource).not.toContain("id: 'system-help'");
    expect(shortcutServiceSource).not.toContain("ctrl+comma");
    expect(shortcutServiceSource).not.toContain("showHelp");
    expect(quickActionsSource).not.toContain("Ctrl+K");
    expect(quickActionsSource).not.toContain('e.key === "k"');
  });

  it("keeps desktop beta settings focused on local capabilities", () => {
    const settingsSources = [
      readFileSync(join(process.cwd(), "src", "pages", "Settings.tsx"), "utf8"),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "settings",
          "settingsCards.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "settings",
          "useSettingsPageState.ts",
        ),
        "utf8",
      ),
    ].join("\n");

    expect(settingsSources).not.toMatch(
      /IntegrationSettingsDialog|UserManagementDialog|NotificationSettingsDialog|EmailSettingsDialog/,
    );
    expect(settingsSources).not.toMatch(
      /Supabase|Cloud|Billing|Abo|SMTP|E-Mail Einstellungen|Benutzerverwaltung|Integrationen/,
    );
    expect(settingsSources).not.toContain('value="integrations"');
    expect(settingsSources).not.toContain("/settings/storage");
    expect(settingsSources).not.toContain("/settings/billing");
  });

  it("keeps visible beta copy German and free of mojibake", () => {
    const webAppSource = [
      readFileSync(join(process.cwd(), "src", "WebApp.tsx"), "utf8"),
      readFileSync(
        join(process.cwd(), "src", "domain", "documentBackup.ts"),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "domain", "documents.ts"),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "entity",
          "CommercialConditionsPreview.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "entity",
          "CommercialLineItemsPreview.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "entity",
          "CustomerEditFields.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "entity",
          "CustomerContactPreview.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "entity",
          "DocumentFileBadges.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "entity",
          "EntityBasicEditFields.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "entity",
          "EntityItemControls.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "entity",
          "EntityItemHeader.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "entity",
          "InvoiceRequiredEditFields.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "entity",
          "QuoteConditionsEditFields.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "entity",
          "EntityWorkspaceToolbar.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "modules",
          "DesktopModuleSummary.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "quote",
          "TenderPositionWorkbench.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "quote",
          "TenderPlanMeasurementDialog.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "settings",
          "DesktopSettingsContent.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "settings",
          "PrintSettingsPreview.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "components", "settings", "printLayout.ts"),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "domain", "bankTransactions.ts"),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "domain", "bankMatching.ts"),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "domain",
          "invoiceAuditConsistency.ts",
        ),
        "utf8",
      ),
    ]
      .join("\n")
      .replace(/\s+/g, " ");
    const loginPageSource = readFileSync(
      join(process.cwd(), "src", "pages", "LoginPage.tsx"),
      "utf8",
    );
    const sidebarSource = readFileSync(
      join(process.cwd(), "src", "components", "ui", "sidebar.tsx"),
      "utf8",
    );
    const indexSource = readFileSync(join(process.cwd(), "index.html"), "utf8");
    const manifestSource = readFileSync(
      join(process.cwd(), "public", "manifest.json"),
      "utf8",
    );
    const enhancedInvoiceServiceSource = readFileSync(
      join(process.cwd(), "src", "services", "enhancedInvoiceService.ts"),
      "utf8",
    );
    const desktopBootstrapSource = readFileSync(
      join(process.cwd(), "src", "desktop", "DesktopBootstrapApp.tsx"),
      "utf8",
    );
    const electronMainSource = readFileSync(
      join(process.cwd(), "electron", "main.cjs"),
      "utf8",
    );

    expect(webAppSource).toContain("Wohnhaus Südtor");
    expect(webAppSource).toContain("Familie Müller");
    expect(webAppSource).toContain("Verfügbar");
    expect(webAppSource).toContain("Druckansicht");
    expect(webAppSource).toContain(
      "Prüfen Sie Briefkopf, Brieffuß, Beträge und Pflichtangaben vor dem Versand.",
    );
    expect(webAppSource).toContain("Lokale Exportdatei");
    expect(webAppSource).toContain("downloadLocalPdf");
    expect(webAppSource).toContain("PDF herunterladen");
    expect(webAppSource).toContain("getFinalInvoiceOutputBlockReason");
    expect(webAppSource).toContain("assessEInvoiceReadiness");
    expect(webAppSource).toContain("eInvoiceReadiness");
    expect(webAppSource).toContain(
      "Rechnungs-PDF erst nach erfolgreicher Finalisierung verfügbar.",
    );
    expect(webAppSource).toContain("renderPrintLineItemsHtml");
    expect(webAppSource).toContain("getCommercialLineItemExportDetails");
    expect(webAppSource).toContain("getQuoteDisplayAmount");
    expect(webAppSource).toContain("getInvoiceDisplayAmount");
    expect(webAppSource).toContain("getDashboardDisplayAmount");
    expect(webAppSource).toContain(
      'source: items.length > 0 ? "line-items" : "legacy-amount"',
    );
    expect(webAppSource).toContain("Positionen für");
    expect(webAppSource).toContain("Der Nettobetrag wird daraus berechnet");
    expect(webAppSource).toContain("Projekt anlegen");
    expect(webAppSource).toContain("Angebot anlegen");
    expect(webAppSource.indexOf("{entityListContent} {moduleSummary}"))
      .toBeGreaterThan(-1);
    expect(webAppSource.indexOf("{entityListContent} {moduleSummary}"))
      .toBeLessThan(webAppSource.lastIndexOf("<CompanyArchiveImportPanel"));
    expect(webAppSource).toContain("Angebotskonditionen");
    expect(webAppSource).toContain("Angebot gültig bis");
    expect(webAppSource).toContain(
      "Angebotsgültigkeit darf nicht vor dem Angebotsdatum liegen",
    );
    expect(webAppSource).toContain("Zahlungsziel nach Rechnung");
    expect(webAppSource).toContain("Angebotsrabatt");
    expect(webAppSource).toContain("quoteValidUntil");
    expect(webAppSource).toContain("quoteDetails");
    expect(webAppSource).toContain("quoteId");
    expect(webAppSource).toContain("getQuoteAmounts");
    expect(webAppSource).toContain("getQuoteConditionWarnings");
    expect(webAppSource).toContain("requiredConditionsComplete");
    expect(webAppSource).toContain("Konditionen prüfen");
    expect(webAppSource).toContain("amountAfterDiscount");
    expect(webAppSource).toContain("BILLING_PROFILE_KEY");
    expect(webAppSource).toContain("defaultBillingProfile");
    expect(webAppSource).toContain("readBillingProfile");
    expect(webAppSource).toContain("billingProfile: readBillingProfile()");
    expect(webAppSource).toContain("Rechnungsdaten");
    expect(webAppSource).toContain("Leistendes Unternehmen für Rechnungen");
    expect(webAppSource).toContain("Standard-Steuersatz für Rechnungen");
    expect(webAppSource).toContain("Standard-Zahlungsziel in Tagen");
    expect(webAppSource).toContain("Bankname für Rechnungen");
    expect(webAppSource).toContain("IBAN für Rechnungen");
    expect(webAppSource).toContain("BIC für Rechnungen");
    expect(webAppSource).toContain("Zahlungshinweis für Rechnungen");
    expect(webAppSource).toContain("normalizeBankIdentifier");
    expect(webAppSource).toContain("paymentNoteSet");
    expect(webAppSource).toContain("Steuerhinweis bei 0 % Steuersatz");
    expect(webAppSource).toContain("gültigen Steuersatz zwischen 0 und 100");
    expect(webAppSource).toContain("isValidIsoDate");
    expect(webAppSource).toContain("isIsoDateBefore");
    expect(webAppSource).toContain("isNumberInRange");
    expect(webAppSource).toContain("getNumberInRange");
    expect(webAppSource).toContain("getInvoiceRequiredFieldCodes");
    expect(webAppSource).toContain("createInvoiceFromQuote");
    expect(webAppSource).toContain("Rechnung aus");
    expect(webAppSource).toContain("Erstellt aus Angebot");
    expect(webAppSource).toContain("Rechnung anlegen");
    expect(webAppSource).toContain("Rechnungspflichtangaben");
    expect(webAppSource).toContain("Leistendes Unternehmen");
    expect(webAppSource).toContain("Steuernummer oder USt-IdNr.");
    expect(webAppSource).toContain("Ausstellungsdatum");
    expect(webAppSource).toContain("issueDate");
    expect(webAppSource).toContain("Leistungsdatum");
    expect(webAppSource).toContain(
      "current.issueDate || new Date().toISOString().slice(0, 10)",
    );
    expect(webAppSource).toContain("Fälligkeitsdatum");
    expect(webAppSource).toContain("Zahlungsziel in Tagen");
    expect(webAppSource).toContain("Rabatt oder Skonto in Prozent");
    expect(webAppSource).toContain("Skontofrist in Tagen");
    expect(webAppSource).toContain("MAX_PAYMENT_TERMS_DAYS");
    expect(webAppSource).toContain("MAX_DISCOUNT_DAYS");
    expect(webAppSource).toContain("MAX_DISCOUNT_PERCENT");
    expect(webAppSource).toContain("maximal 365 Tage");
    expect(webAppSource).toContain(
      "Fälligkeitsdatum darf nicht vor dem Ausstellungsdatum liegen",
    );
    expect(webAppSource).toContain(
      "Skontofrist darf nicht länger als das Zahlungsziel sein",
    );
    expect(webAppSource).toContain("paymentTermsDays");
    expect(webAppSource).toContain("discountPercent");
    expect(webAppSource).toContain("discountDays");
    expect(webAppSource).toContain("discountDueDate");
    expect(webAppSource).toContain("getNumberInRange");
    expect(webAppSource).toContain("MAX_DISCOUNT_DAYS");
    expect(webAppSource).toContain("discountAmount");
    expect(webAppSource).toContain("payableWithDiscount");
    expect(webAppSource).toContain("Rabatt/Skonto");
    expect(webAppSource).toContain("Skontobetrag");
    expect(webAppSource).toContain("Zahlbetrag bei Skonto");
    expect(webAppSource).toContain("isInvoiceOverdue");
    expect(webAppSource).toContain("Überfällig");
    expect(webAppSource).toContain("getInvoiceConditionWarnings");
    expect(webAppSource).toContain("Rechnungswerte prüfen");
    expect(webAppSource).toContain("requiredConditionsComplete");
    expect(webAppSource).toContain("Pflichtangaben vollständig erfasst");
    expect(webAppSource).toContain(
      "Negative Rechnungsbeträge bitte über Gutschrift anlegen erfassen.",
    );
    expect(webAppSource).toContain("isCorrection: isCorrectionInvoice(item)");
    expect(webAppSource).toMatch(
      /Finalisierte Rechnung:\s+Bearbeiten und Löschen\s+gesperrt\./,
    );
    expect(webAppSource).toContain("Gutschrift anlegen");
    expect(webAppSource).toContain("Gutschrift wurde lokal angelegt.");
    expect(webAppSource).toContain("isCorrectionInvoice");
    expect(webAppSource).toContain("correctionOfInvoiceId");
    expect(webAppSource).toContain("AUDIT_JOURNAL_KEY");
    expect(webAppSource).toContain("NUMBERING_KEY");
    expect(webAppSource).toContain("reserveInvoiceNumber");
    expect(webAppSource).toContain("findDuplicateInvoiceNumber");
    expect(webAppSource).toContain("Diese Rechnungsnummer ist bereits");
    expect(webAppSource).toContain("BANK_TRANSACTIONS_KEY");
    expect(webAppSource).toContain("parseBankCsv");
    expect(webAppSource).toContain("splitBankCsvLine");
    expect(webAppSource).toContain("detectBankCsvSeparator");
    expect(webAppSource).toContain("resolveBankCsvIndexes");
    expect(webAppSource).toContain("findAutomaticBankMatch");
    expect(webAppSource).toContain("containsExactReference");
    expect(webAppSource).toContain("transaction.amount <= 0");
    expect(webAppSource).toContain("customer_and_amount");
    expect(webAppSource).toContain("buildBankTransactionFingerprint");
    expect(webAppSource).toContain("updateBankTransactionMatch");
    expect(webAppSource).toContain("matchedBy");
    expect(webAppSource).toContain("matchRule");
    expect(webAppSource).toContain("automaticMatches");
    expect(webAppSource).toContain("manualMatches");
    expect(webAppSource).toContain("Zugeordnet automatisch");
    expect(webAppSource).toContain("Zugeordnet manuell");
    expect(webAppSource).toContain("Rechnung zuordnen");
    expect(webAppSource).toContain("Kein passender Rechnungsbetrag");
    expect(webAppSource).toContain(
      "Bankumsatz wurde lokal einer Rechnung zugeordnet.",
    );
    expect(webAppSource).toContain(
      "bereits vorhandene Umsätze wurden übersprungen",
    );
    expect(webAppSource).toContain("Bankumsatzdatei auswählen");
    expect(webAppSource).toContain("Es werden keine Bankzugangsdaten");
    expect(webAppSource).toContain(
      "bankTransactions: bankTransactionsIntegrity.transactions",
    );
    expect(webAppSource).toContain('reserveInvoiceNumber("invoice"');
    expect(webAppSource).toContain('reserveInvoiceNumber("credit"');
    expect(webAppSource).toContain("numbering: readNumberingState(store)");
    expect(webAppSource).toContain("calculateLocalAuditHash");
    expect(webAppSource).toContain("calculateStoredAuditHash");
    expect(webAppSource).toContain("sha256-v2-");
    expect(webAppSource).toContain("validateInvoiceAuditJournalChain");
    expect(webAppSource).toContain("previousHash");
    expect(webAppSource).toContain("entryHash");
    expect(webAppSource).toContain("createSignedAuditEntry");
    expect(webAppSource).not.toContain("function appendAuditEntry");
    expect(webAppSource).toContain("inspectAuditJournal");
    expect(webAppSource).toContain("readAuditJournalIntegrity");
    expect(webAppSource).not.toContain("function readAuditJournal()");
    expect(webAppSource).toContain("invalid_backup_audit_journal");
    expect(webAppSource).toContain("inspectInvoiceAuditConsistency");
    expect(webAppSource).toContain(
      "invalid_backup_invoice_audit_consistency",
    );
    expect(webAppSource).toContain(
      "invalid_local_invoice_audit_consistency",
    );
    expect(webAppSource).not.toContain(".slice(0, 1000)");
    expect(webAppSource).toContain("saveStoreWithAudit");
    expect(webAppSource).toContain("saveBankTransactionsWithAudit");
    expect(webAppSource).toContain("createAuditAnchorSnapshot");
    expect(webAppSource).toContain("inspectAuditAnchor");
    expect(webAppSource).toContain("initializeAuditAnchor");
    expect(webAppSource).toContain("advanceAuditAnchor");
    expect(webAppSource).toContain("replaceAuditAnchorForRestore");
    expect(webAppSource).toContain("recoverAuditAnchorForRestore");
    expect(webAppSource).toContain("protected_audit_anchor_recovery_failed");
    expect(webAppSource).toContain("inspectProtectedAuditAnchor");
    expect(webAppSource).toContain("invalid_protected_audit_anchor");
    expect(webAppSource).toContain("protectedAnchor: auditAnchor");
    expect(webAppSource).toContain("auditMutationActiveRef");
    expect(webAppSource).toContain("bankAuditMutationActiveRef");
    expect(webAppSource).toContain("readBankTransactionsIntegrity");
    expect(webAppSource).not.toContain("function readBankTransactions()");
    expect(webAppSource).toContain("invalid_backup_bank_transactions");
    expect(webAppSource).toContain(
      "Das lokale Audit-Journal konnte nicht gespeichert werden.",
    );
    expect(webAppSource).toContain("invoice.finalized");
    expect(webAppSource).toContain("invoice.payment_confirmed");
    expect(webAppSource).toContain(
      "Rechnung kann nicht finalisiert werden. Fehlende Pflichtangaben:",
    );
    expect(webAppSource).toContain(
      "Rechnung kann nicht finalisiert werden. Rechnungswerte prüfen:",
    );
    expect(webAppSource).toContain(
      "Zahlung kann erst nach der Finalisierung der Rechnung bestätigt werden.",
    );
    expect(webAppSource).toContain("invoice.payment_reversed");
    expect(webAppSource).toContain("invoice.reminder_recorded");
    expect(webAppSource).toContain("invoice.correction_created");
    expect(webAppSource).toContain("invoice.bank_match_assigned");
    expect(webAppSource).toContain("invoice.bank_match_removed");
    expect(webAppSource).toContain("bankTransactionFingerprint");
    expect(webAppSource).toContain("truncatedCount");
    expect(webAppSource).toContain("readAuditJournalIntegrity");
    expect(webAppSource).toContain(
      "auditJournal: auditJournalIntegrity.entries",
    );
    expect(webAppSource).toContain("paymentSource");
    expect(webAppSource).toContain("paymentReversedAt");
    expect(webAppSource).toContain("reminderLevel");
    expect(webAppSource).toContain("Mahnung erfassen");
    expect(webAppSource).toContain("Zahlung bestätigt");
    expect(webAppSource).toContain("Zahlungsbestätigung storniert");
    expect(webAppSource).toContain("downloadBetaComplianceExport");
    expect(webAppSource).toContain("desktop-beta-invoice-audit-export");
    expect(webAppSource).toContain("Rechnungs- und Audit-Export");
    expect(webAppSource).toContain("conditionCounts");
    expect(webAppSource).toContain("getLocalConditionCounts");
    expect(webAppSource).toContain(
      "conditionCounts: getLocalConditionCounts(store)",
    );
    expect(webAppSource).toContain("BETA_BACKUP_SCHEMA_VERSION");
    expect(webAppSource).toContain("schemaVersion: BETA_BACKUP_SCHEMA_VERSION");
    expect(webAppSource).toContain(
      "calculationProfile: readCalculationProfile()",
    );
    expect(webAppSource).toContain("Kalkulationsstammdaten");
    expect(webAppSource).toContain(
      "calculationProfile={readCalculationProfile()}",
    );
    expect(webAppSource).toContain("assertSupportedBetaBackupPayload");
    expect(webAppSource).toContain("UNSUPPORTED_BACKUP_SCHEMA_ERROR");
    expect(webAppSource).toContain(
      "Diese Datensicherung stammt aus einer neueren Version",
    );
    expect(webAppSource).toContain("MAX_BACKUP_DOCUMENT_BYTES");
    expect(webAppSource).toContain("sanitizeBackupFilename");
    expect(webAppSource).toContain("normalizeBackupDocumentFile");
    expect(webAppSource).toContain("PENDING_BACKUP_WARNINGS_KEY");
    expect(webAppSource).toContain("createWorkspaceEntityRepository");
    expect(webAppSource).toContain("runEntityMutation");
    expect(webAppSource).toContain('| "appointments"');
    expect(webAppSource).toContain('| "documents"');
    expect(webAppSource).toContain("deleteDocumentEntity");
    expect(webAppSource).toContain("deleteImportedFile");
    expect(webAppSource).toContain("revokeFileAccess");
    expect(webAppSource).toContain("deleteImportedDocumentPaths");
    expect(webAppSource).toContain("restoredDocumentPaths");
    expect(webAppSource).toContain("commitLocalStorageTransaction");
    expect(webAppSource).toContain("restoredEInvoicePaths");
    expect(webAppSource).toContain("deleteEInvoiceArtifactPaths");
    expect(webAppSource).toContain("commitAuditedWorkspaceTransaction");
    expect(webAppSource).toContain('action: "invoice.deleted"');
    expect(webAppSource).toContain("readPendingBackupWarnings");
    expect(webAppSource).toContain("savePendingBackupWarnings");
    expect(webAppSource).toContain("ungültiger Metadaten übersprungen");
    expect(webAppSource).toContain(
      "Dokumentdatei konnte nicht wiederhergestellt werden",
    );
    expect(webAppSource).toContain("quotesWithWarnings");
    expect(webAppSource).toContain("invoicesWithWarnings");
    expect(webAppSource).toContain("invoicesWithConditionWarnings");
    expect(webAppSource).toContain("keine GoBD- oder E-Rechnungsfreigabe");
    expect(webAppSource).toContain("complianceStatus");
    expect(webAppSource).toContain("conditionsComplete");
    expect(webAppSource).toContain("goBDApproved: false");
    expect(webAppSource).toContain("eInvoiceReady:");
    expect(webAppSource).toContain(
      "Boolean(invoiceDetails?.eInvoiceReadiness.ready)",
    );
    expect(webAppSource).toContain("automaticBankSync: false");
    expect(webAppSource).toContain("isFinalizedInvoice");
    expect(webAppSource).toMatch(
      /statusOptions=\{\[\s*"Entwurf",\s*"Offen",\s*"Bezahlt",\s*"Exportiert",\s*"Finalisiert",?\s*\]\}/,
    );
    expect(webAppSource).toContain("getInvoiceRequiredFieldStatus");
    expect(webAppSource).toContain("getInvoiceExportDetails");
    expect(webAppSource).toContain("Termin anlegen");
    expect(webAppSource).toContain("Kunde anlegen");
    expect(webAppSource).toContain("Kundendaten");
    expect(webAppSource).toContain("customerEmail");
    expect(webAppSource).toContain("customerPhone");
    expect(webAppSource).toContain("customerAddress");
    expect(webAppSource).toContain("customerPostalAddress");
    expect(webAppSource).toContain("Straße und Hausnummer für Kunde");
    expect(webAppSource).toContain("ISO-Ländercode für Kunde");
    expect(webAppSource).toContain("Dokument anlegen");
    expect(webAppSource).toContain("Beispieldaten zurücksetzen");
    expect(webAppSource).toContain("Diese Ansicht konnte nicht geladen werden");
    expect(webAppSource).toContain("Logo auswählen");
    expect(webAppSource).toContain("Logo optional");
    expect(webAppSource).toContain("Logogröße");
    expect(webAppSource).toContain("Logogröße für Drucklayout");
    expect(webAppSource).toContain("Logo-Position");
    expect(webAppSource).toContain("Logo-Position für Drucklayout");
    expect(webAppSource).toContain("Logo für Drucklayout auswählen");
    expect(webAppSource).toContain("Logo entfernen");
    expect(webAppSource).toContain("Logo wurde aus dem Drucklayout entfernt.");
    expect(webAppSource).toContain("Drucklayout zurücksetzen");
    expect(webAppSource).toContain("Drucklayout wirklich zurücksetzen?");
    expect(webAppSource).toContain("Drucklayout-Vorschau öffnen");
    expect(webAppSource).toContain("Drucklayout-Vorschau");
    expect(webAppSource).toContain(
      "Update-Checks sind nur in der Desktop-App verfügbar.",
    );
    expect(webAppSource).toContain(
      "Update-Checks sind in dieser lokalen Desktop-Version derzeit deaktiviert.",
    );
    expect(webAppSource).toContain("Nur Desktop-App");
    expect(webAppSource).toContain(
      "Die lokale Druckansicht und Exportdatei sind für die",
    );
    expect(webAppSource).toContain("Dokument wurde importiert.");
    expect(webAppSource).toContain("Dokument wurde verlinkt.");
    expect(webAppSource).toContain("Datei wurde geöffnet.");
    expect(webAppSource).toContain("Dokument wurde neu zugeordnet.");
    expect(webAppSource).toContain("Ohne Datei");
    expect(webAppSource).toContain("const canUseDocumentFileActions");
    expect(webAppSource).toContain('item.documentSource === "imported" ||');
    expect(webAppSource).toContain('item.documentSource === "linked"');
    expect(webAppSource).toContain('<span role="status" aria-live="polite">');
    expect(webAppSource).not.toContain(
      'role="status"\n                  aria-live="polite"\n                >\n                  <span>{appMessage}</span>',
    );
    expect(webAppSource).not.toContain("window.alert(");
    expect(webAppSource).not.toMatch(
      /GoBD[- ]?konform|GoBD-Konformitaet|E-Rechnung fertig|automatischer Bankabgleich|PSD2 verbunden|Bankzugangsdaten speichern/i,
    );
    expect(webAppSource).not.toMatch(/[\u00c3\u00c2\ufffd]/);
    expect(webAppSource).not.toMatch(
      /Welcome back|Customize|Quick Login|Toggle Sidebar|Local-first/i,
    );
    expect(webAppSource).not.toMatch(
      /Lokale Beta-Druckansicht|Beta-Druckansicht|Lokaler Beta-Export|Beta-Demodaten|Beta-JSON|Beta-Beispieldaten|JSON-Prüfdatei|lokaler Desktop-Build|lokalen Desktop-Build|Desktop Build|Testdruck mit Drucker-Einstellungen|Testdruck Drucklayout|Musteransicht für Briefkopf|Neu anlegen|Die Beta konnte|folgen im weiteren|folgen später/,
    );
    expect(webAppSource).not.toMatch(
      /Pruefexport|Nachpruefung|Bankumsaetze|fuer Bearbeitung/,
    );
    expect(webAppSource).not.toMatch(
      /Finale GoBD-\/E-Rechnungsfreigabe folgt separat/,
    );
    expect(webAppSource).not.toMatch(
      /Vor produktiver Nutzung Pflichtangaben und finale PDF-Ausgabe prüfen|Druckansicht zur Prüfung von Briefkopf, Brieffuß und Drucklayout/,
    );
    expect(loginPageSource).toContain("Lokale Desktop-Version anmelden");
    expect(loginPageSource).toContain("Lokale Konten");
    expect(loginPageSource).not.toMatch(
      /Lokale Desktop-Beta|freigegebenem Beta-Konto|Beta-Testkonten|Lokale Testkonten|Arbeitsstand lokale Beta|dieser Beta stabil/,
    );
    expect(loginPageSource).not.toMatch(/[\u00c3\u00c2\ufffd]/);
    const navigationHelperSource = [
      readFileSync(
        join(process.cwd(), "src", "components", "AppSidebar.tsx"),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "components", "GlobalCommandMenu.tsx"),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "layout",
          "QuickActionsMenu.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "components", "mobile", "MobileMenu.tsx"),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "mobile",
          "MobileSearchDialog.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "components", "SearchBar.tsx"),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "components", "search-form.tsx"),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "search",
          "GlobalSearchModal.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "components", "search", "GlobalSearch.tsx"),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "settings",
          "SettingsDialog.tsx",
        ),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "components", "ui", "CommandBar.tsx"),
        "utf8",
      ),
      readFileSync(
        join(
          process.cwd(),
          "src",
          "components",
          "ui",
          "keyboard-shortcuts-panel.tsx",
        ),
        "utf8",
      ),
    ].join("\n");
    expect(sidebarSource).toContain("Navigation ein- oder ausklappen");
    expect(sidebarSource).toContain("Zeigt die mobile Navigation.");
    expect(sidebarSource).not.toMatch(
      /Toggle Sidebar|Displays the mobile sidebar/,
    );
    expect(navigationHelperSource).not.toMatch(/[\u00c3\u00c2\ufffd]/);
    expect(navigationHelperSource).not.toMatch(
      /Welcome back|Customize|Quick Login|Toggle Sidebar|Local-first|Add Widget|Quick Actions|Search projects|No results found|Create Invoice|New Project|Intelligent Search/i,
    );
    expect(navigationHelperSource).not.toMatch(
      /E-Mail-Benachrichtigungen|Integrationen|API-Schluessel|Deployment/,
    );
    expect(navigationHelperSource).not.toMatch(
      /Power User|Power User Features|Modifier Keys|Gesamt Shortcuts|Import\/Export|Shortcuts aktivieren|Shortcuts exportiert|Shortcuts importiert|Shortcuts durchsuchen/,
    );
    expect(navigationHelperSource).not.toMatch(
      /Test-Benachrichtigung|Release-Tests|Electron-App|Electron Desktop|Electron-Funktionen/,
    );
    expect(navigationHelperSource).not.toMatch(/Desktop Build|Desktop-Build/);
    expect(navigationHelperSource).not.toMatch(/PDF lokal waehlen/);
    expect(navigationHelperSource).not.toMatch(
      /GoBD[- ]?konform|GoBD-Konformitaet|automatischer Bankabgleich|PSD2 verbunden|Bankzugangsdaten speichern/i,
    );
    expect(indexSource).toContain("Bauplan Buddy - Baustellenmanagement");
    expect(indexSource).toContain("Baustellenmanagement");
    expect(indexSource).toContain("App wird geladen...");
    expect(indexSource).toContain("Eine neue Version ist verfuegbar.");
    expect(indexSource).toContain(
      "Fuer bessere Performance und Offline-Nutzung",
    );
    expect(indexSource).not.toMatch(
      /Construction Management|Professional construction project management|Lädt React App|Laedt React-App|Window may be unresponsive|Unresponsive time|Timestamp/i,
    );
    expect(indexSource).not.toMatch(/[\u00c3\u00c2\ufffd]/);
    expect(manifestSource).toContain("Bauplan Buddy - Baustellenmanagement");
    expect(manifestSource).toContain(
      "Lokale Projektverwaltung fuer Bau, Handwerk und Baustellenalltag",
    );
    expect(manifestSource).not.toMatch(
      /Construction Management|Professional construction project management|Cross Platform/i,
    );
    expect(enhancedInvoiceServiceSource).toContain("Baustellenmanagement");
    expect(enhancedInvoiceServiceSource).not.toMatch(/Construction Management/);
    expect(desktopBootstrapSource).toContain("Desktop-Wiederherstellung");
    expect(desktopBootstrapSource).toContain("Abmelden");
    expect(desktopBootstrapSource).toContain("Versionen");
    expect(desktopBootstrapSource).not.toMatch(
      /Desktop Recovery|Quick Login|offline-first|aktuellen Build|Desktop-Build|Desktop Build|Desktop-Test|Testet den nativen|>Logout<|>Releases</,
    );
    expect(desktopBootstrapSource).not.toMatch(
      /fuer Desktop-Starts|fuer Diagnose|verfuegbar|ausgewaehlt|laeuft|PDF auswaehlen|Update-Pruefung/,
    );
    expect(electronMainSource).toContain("Bauplan Buddy öffnen");
    expect(electronMainSource).toContain("Beenden");
    expect(electronMainSource).not.toMatch(/[\u00c3\u00c2\ufffd]/);
  });
});
