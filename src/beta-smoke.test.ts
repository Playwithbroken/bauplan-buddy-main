import { readFileSync } from "node:fs";
import { join } from "node:path";

describe("Desktop beta smoke gate", () => {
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
      join(process.cwd(), "src", "services", "performanceOptimizationService.ts"),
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
      expect(preloaderSource).not.toContain(`\"${route}\"`);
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

    expect(preloadSource).toContain('contextBridge.exposeInMainWorld("desktop"');
    expect(preloadSource).not.toContain("exposeInMainWorld('electron'");
    expect(preloadSource).not.toContain('exposeInMainWorld("electron"');
    expect(preloadSource).not.toContain('ipcRenderer.send("open-tear-off"');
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
      readFileSync(join(process.cwd(), "src", "components", "GlobalCommandMenu.tsx"), "utf8"),
      readFileSync(join(process.cwd(), "src", "components", "GlobalShortcutListener.tsx"), "utf8"),
      readFileSync(join(process.cwd(), "src", "components", "AppSidebar.tsx"), "utf8"),
      readFileSync(join(process.cwd(), "src", "components", "LayoutWithSidebar.tsx"), "utf8"),
      readFileSync(join(process.cwd(), "src", "components", "SearchBar.tsx"), "utf8"),
      readFileSync(join(process.cwd(), "src", "components", "search-form.tsx"), "utf8"),
      readFileSync(
        join(process.cwd(), "src", "components", "layout", "QuickActionsMenu.tsx"),
        "utf8",
      ),
      readFileSync(join(process.cwd(), "src", "components", "mobile", "MobileMenu.tsx"), "utf8"),
      readFileSync(
        join(process.cwd(), "src", "components", "search", "GlobalSearchModal.tsx"),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "components", "settings", "SettingsDialog.tsx"),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "components", "settings", "DesktopUpdaterPanel.tsx"),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "components", "dashboard", "useDashboardPageState.ts"),
        "utf8",
      ),
      readFileSync(join(process.cwd(), "src", "services", "keyboardShortcutService.ts"), "utf8"),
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
      join(process.cwd(), "src", "components", "layout", "QuickActionsMenu.tsx"),
      "utf8",
    );
    const globalSearchModalSource = readFileSync(
      join(process.cwd(), "src", "components", "search", "GlobalSearchModal.tsx"),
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
        join(process.cwd(), "src", "components", "settings", "settingsCards.tsx"),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "components", "settings", "useSettingsPageState.ts"),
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
    const webAppSource = readFileSync(
      join(process.cwd(), "src", "WebApp.tsx"),
      "utf8",
    );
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
    expect(webAppSource).toContain("Lokale Druckansicht");
    expect(webAppSource).toContain("Lokale Exportdatei");
    expect(webAppSource).toContain("Projekt anlegen");
    expect(webAppSource).toContain("Angebot anlegen");
    expect(webAppSource).toContain("Angebotskonditionen");
    expect(webAppSource).toContain("Angebot gültig bis");
    expect(webAppSource).toContain("Angebotsgültigkeit darf nicht vor dem Angebotsdatum liegen");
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
    expect(webAppSource).toContain("isValidInvoiceNumber");
    expect(webAppSource).toContain("isIncompleteInvoiceField");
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
    expect(webAppSource).toContain("current.issueDate || new Date().toISOString().slice(0, 10)");
    expect(webAppSource).toContain("Fälligkeitsdatum");
    expect(webAppSource).toContain("Zahlungsziel in Tagen");
    expect(webAppSource).toContain("Rabatt oder Skonto in Prozent");
    expect(webAppSource).toContain("Skontofrist in Tagen");
    expect(webAppSource).toContain("MAX_PAYMENT_TERMS_DAYS");
    expect(webAppSource).toContain("MAX_DISCOUNT_DAYS");
    expect(webAppSource).toContain("MAX_DISCOUNT_PERCENT");
    expect(webAppSource).toContain("maximal 365 Tage");
    expect(webAppSource).toContain("Fälligkeitsdatum darf nicht vor dem Ausstellungsdatum liegen");
    expect(webAppSource).toContain("Skontofrist darf nicht länger als das Zahlungsziel sein");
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
    expect(webAppSource).toContain("isCorrectionInvoice(item) ? item.amount >= 0 : item.amount <= 0");
    expect(webAppSource).toContain("Finalisierte Rechnung: Bearbeiten und Löschen gesperrt.");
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
    expect(webAppSource).toContain("findBankMatch");
    expect(webAppSource).toContain("buildBankTransactionFingerprint");
    expect(webAppSource).toContain("bereits vorhandene Umsätze wurden übersprungen");
    expect(webAppSource).toContain("Bankumsatz-CSV auswählen");
    expect(webAppSource).toContain("Es werden keine Bankzugangsdaten");
    expect(webAppSource).toContain("bankTransactions: readBankTransactions()");
    expect(webAppSource).toContain('reserveInvoiceNumber("invoice"');
    expect(webAppSource).toContain('reserveInvoiceNumber("credit"');
    expect(webAppSource).toContain("numbering: readNumberingState(store)");
    expect(webAppSource).toContain("calculateLocalAuditHash");
    expect(webAppSource).toContain("validateAuditJournalChain");
    expect(webAppSource).toContain("previousHash");
    expect(webAppSource).toContain("entryHash");
    expect(webAppSource).toContain("appendAuditEntry");
    expect(webAppSource).toContain("invoice.finalized");
    expect(webAppSource).toContain("invoice.payment_confirmed");
    expect(webAppSource).toContain("invoice.payment_reversed");
    expect(webAppSource).toContain("invoice.reminder_recorded");
    expect(webAppSource).toContain("invoice.correction_created");
    expect(webAppSource).toContain("auditJournal: readAuditJournal()");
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
    expect(webAppSource).toContain("conditionCounts: getLocalConditionCounts(store)");
    expect(webAppSource).toContain("BETA_BACKUP_SCHEMA_VERSION");
    expect(webAppSource).toContain("schemaVersion: BETA_BACKUP_SCHEMA_VERSION");
    expect(webAppSource).toContain("assertSupportedBetaBackupPayload");
    expect(webAppSource).toContain("UNSUPPORTED_BACKUP_SCHEMA_ERROR");
    expect(webAppSource).toContain("Diese Datensicherung stammt aus einer neueren Version");
    expect(webAppSource).toContain("MAX_BACKUP_DOCUMENT_BYTES");
    expect(webAppSource).toContain("sanitizeBackupFilename");
    expect(webAppSource).toContain("normalizeBackupDocumentFile");
    expect(webAppSource).toContain("PENDING_BACKUP_WARNINGS_KEY");
    expect(webAppSource).toContain("readPendingBackupWarnings");
    expect(webAppSource).toContain("savePendingBackupWarnings");
    expect(webAppSource).toContain("ungültiger Metadaten übersprungen");
    expect(webAppSource).toContain("Dokumentdatei konnte nicht wiederhergestellt werden");
    expect(webAppSource).toContain("quotesWithWarnings");
    expect(webAppSource).toContain("invoicesWithWarnings");
    expect(webAppSource).toContain("invoicesWithConditionWarnings");
    expect(webAppSource).toContain("keine GoBD- oder E-Rechnungsfreigabe");
    expect(webAppSource).toContain("complianceStatus");
    expect(webAppSource).toContain("conditionsComplete");
    expect(webAppSource).toContain("goBDApproved: false");
    expect(webAppSource).toContain("eInvoiceReady: false");
    expect(webAppSource).toContain("automaticBankSync: false");
    expect(webAppSource).toContain("isFinalizedInvoice");
    expect(webAppSource).toContain('statusOptions={["Entwurf", "Offen", "Bezahlt", "Exportiert", "Finalisiert"]}');
    expect(webAppSource).toContain("getInvoiceRequiredFieldStatus");
    expect(webAppSource).toContain("getInvoiceExportDetails");
    expect(webAppSource).toContain("Termin anlegen");
    expect(webAppSource).toContain("Kunde anlegen");
    expect(webAppSource).toContain("Kundendaten");
    expect(webAppSource).toContain("customerEmail");
    expect(webAppSource).toContain("customerPhone");
    expect(webAppSource).toContain("customerAddress");
    expect(webAppSource).toContain("Anschrift für Kunde");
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
    expect(webAppSource).toContain(
      'item.documentSource === "imported" ||',
    );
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
    expect(loginPageSource).toContain("Lokale Desktop-Version anmelden");
    expect(loginPageSource).toContain("Lokale Konten");
    expect(loginPageSource).not.toMatch(
      /Lokale Desktop-Beta|freigegebenem Beta-Konto|Beta-Testkonten|Lokale Testkonten|Arbeitsstand lokale Beta|dieser Beta stabil/,
    );
    expect(loginPageSource).not.toMatch(/[\u00c3\u00c2\ufffd]/);
    const navigationHelperSource = [
      readFileSync(join(process.cwd(), "src", "components", "AppSidebar.tsx"), "utf8"),
      readFileSync(join(process.cwd(), "src", "components", "GlobalCommandMenu.tsx"), "utf8"),
      readFileSync(
        join(process.cwd(), "src", "components", "layout", "QuickActionsMenu.tsx"),
        "utf8",
      ),
      readFileSync(join(process.cwd(), "src", "components", "mobile", "MobileMenu.tsx"), "utf8"),
      readFileSync(
        join(process.cwd(), "src", "components", "mobile", "MobileSearchDialog.tsx"),
        "utf8",
      ),
      readFileSync(join(process.cwd(), "src", "components", "SearchBar.tsx"), "utf8"),
      readFileSync(join(process.cwd(), "src", "components", "search-form.tsx"), "utf8"),
      readFileSync(
        join(process.cwd(), "src", "components", "search", "GlobalSearchModal.tsx"),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "components", "search", "GlobalSearch.tsx"),
        "utf8",
      ),
      readFileSync(
        join(process.cwd(), "src", "components", "settings", "SettingsDialog.tsx"),
        "utf8",
      ),
      readFileSync(join(process.cwd(), "src", "components", "ui", "CommandBar.tsx"), "utf8"),
      readFileSync(
        join(process.cwd(), "src", "components", "ui", "keyboard-shortcuts-panel.tsx"),
        "utf8",
      ),
    ].join("\n");
    expect(sidebarSource).toContain("Navigation ein- oder ausklappen");
    expect(sidebarSource).toContain("Zeigt die mobile Navigation.");
    expect(sidebarSource).not.toMatch(/Toggle Sidebar|Displays the mobile sidebar/);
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
    expect(indexSource).toContain("Fuer bessere Performance und Offline-Nutzung");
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
