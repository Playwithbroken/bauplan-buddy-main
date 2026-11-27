#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const { BRIDGE, isCentralWorkspaceReference, validateCentralWorkspaceBridge } = require("./central-workspace-boundary.cjs");

const rootDir = process.cwd();

const betaRoutes = [
  "/dashboard",
  "/projects",
  "/customers",
  "/quotes",
  "/invoices",
  "/calendar",
  "/operations",
  "/documents",
  "/access-control",
  "/settings",
];

const blockedRoutes = [
  "/admin",
  "/analytics",
  "/billing",
  "/chat",
  "/cloud-auth-callback",
  "/contacts",
  "/database",
  "/diagnostics",
  "/docs",
  "/bwa",
  "/delivery",
  "/field",
  "/documentation",
  "/inventory",
  "/organization",
  "/order-confirmations",
  "/procurement",
  "/resources",
  "/realtime-demo",
  "/settings/deployment",
  "/settings/storage",
  "/suppliers",
  "/teams",
];

const navigationGuardFiles = [
  "src/components/AppSidebar.tsx",
  "src/components/GlobalCommandMenu.tsx",
  "src/components/GlobalShortcutListener.tsx",
  "src/components/LayoutWithSidebar.tsx",
  "src/components/SearchBar.tsx",
  "src/components/search/GlobalSearch.tsx",
  "src/components/search-form.tsx",
  "src/components/layout/QuickActionsMenu.tsx",
  "src/components/mobile/MobileMenu.tsx",
  "src/components/mobile/MobileSearchDialog.tsx",
  "src/components/search/GlobalSearchModal.tsx",
  "src/components/settings/SettingsDialog.tsx",
  "src/components/ui/CommandBar.tsx",
  "src/components/ui/keyboard-shortcuts-panel.tsx",
  "src/components/dashboard/useDashboardPageState.ts",
  "src/services/keyboardShortcutService.ts",
  "src/services/searchService.ts",
];

const blockedEntryImports = [
  "@/pages/Admin",
  "@/pages/AIFeaturesDemo",
  "@/pages/Analytics",
  "@/pages/BillingSettings",
  "@/pages/BWA",
  "@/pages/Chat",
  "@/pages/CloudAuthCallbackPage",
  "@/pages/DatabaseConfigPage",
  "@/pages/Diagnostics",
  "@/pages/Documentation",
  "@/pages/FieldWorker",
  "@/pages/OrderConfirmations",
  "@/pages/OrganizationSettings",
  "@/pages/OrganizationSetup",
  "@/pages/Procurement",
  "@/pages/RealtimeDemoPage",
  "@/pages/Resources",
  "@/pages/SettingsDeploymentPage",
  "@/pages/SettingsStorage",
  "@/pages/SettingsStoragePage",
  "@/pages/Suppliers",
  "@/pages/TeamManagementPage",
  "@/pages/Teams",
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
  "@/pages/SuppliersWithSidebar",
  "@/pages/TeamsWithSidebar",
];

const blockedDesktopEntryServiceImports = [
  "@/components/realtime",
  "@/lib/api",
  "@/lib/api-client",
  "@/lib/supabase",
  "@/services/advancedDocumentService",
  "@/services/api",
  "@/services/api/projects.api",
  "@/services/api/quotes.api",
  "@/services/apiClient",
  "@/services/enhancedReportingService",
  "@/services/invoiceExportService",
  "@/services/websocketService",
];

const blockedDesktopEntryCorePageImports = [
  "@/pages/Dashboard",
  "@/pages/Projects",
  "@/pages/Customers",
  "@/pages/Quotes",
  "@/pages/Invoices",
  "@/pages/Calendar",
  "@/pages/CalendarSimple",
  "@/pages/CalendarTest",
  "@/pages/Documents",
  "@/pages/Settings",
  "@/pages/Index",
  "@/pages/LandingPage",
  "@/pages/Login",
  "@/pages/RegisterPage",
  "@/pages/ResetPasswordPage",
  "@/pages/ForgotPasswordPage",
  "@/pages/NotFound",
  "@/pages/Unauthorized",
];

const blockedDesktopEntryBootstrapImports = [
  "@/bootstrap",
  "../bootstrap",
  "./bootstrap",
  "src/bootstrap",
];

const quarantinedWithSidebarPages = [
  "AnalyticsWithSidebar.tsx",
  "CalendarWithSidebar.tsx",
  "ChatWithSidebar.tsx",
  "CustomersWithSidebar.tsx",
  "DashboardWithSidebar.tsx",
  "DeliveryNotesWithSidebar.tsx",
  "DocumentationWithSidebar.tsx",
  "DocumentsWithSidebar.tsx",
  "FieldWorkerWithSidebar.tsx",
  "InvoicesWithSidebar.tsx",
  "OrderConfirmationsWithSidebar.tsx",
  "ProcurementWithSidebar.tsx",
  "ProjectsWithSidebar.tsx",
  "QuotesWithSidebar.tsx",
  "SuppliersWithSidebar.tsx",
  "TeamsWithSidebar.tsx",
];

const quarantinedLegacyPages = [
  "Admin.tsx",
  "AIFeaturesDemo.tsx",
  "Analytics.tsx",
  "BillingSettings.tsx",
  "BWA.tsx",
  "Chat.tsx",
  "CloudAuthCallbackPage.tsx",
  "DatabaseConfigPage.tsx",
  "Diagnostics.tsx",
  "Documentation.tsx",
  "FieldWorker.tsx",
  "OrderConfirmations.tsx",
  "OrganizationSettings.tsx",
  "OrganizationSetup.tsx",
  "Procurement.tsx",
  "RealtimeDemoPage.tsx",
  "Resources.tsx",
  "SettingsDeploymentPage.tsx",
  "SettingsStorage.tsx",
  "SettingsStoragePage.tsx",
  "Suppliers.tsx",
  "TeamManagementPage.tsx",
  "Teams.tsx",
  "admin/AuditLogViewer.tsx",
  "auth/LoginPage.tsx",
  "auth/RegisterPage.tsx",
  "delivery/DeliveryNotesPage.tsx",
];

const quarantinedOldCorePages = [
  "admin/AuditLogViewer.tsx",
  "auth/LoginPage.tsx",
  "auth/RegisterPage.tsx",
  "BWA.tsx",
  "Calendar.tsx",
  "CalendarSimple.tsx",
  "CalendarTest.tsx",
  "CloudAuthCallbackPage.tsx",
  "Customers.tsx",
  "Dashboard.tsx",
  "delivery/DeliveryNotesPage.tsx",
  "Diagnostics.tsx",
  "Documents.tsx",
  "ForgotPasswordPage.tsx",
  "Index.tsx",
  "Invoices.tsx",
  "LandingPage.tsx",
  "Login.tsx",
  "NotFound.tsx",
  "OrderConfirmations.tsx",
  "OrganizationSettings.tsx",
  "OrganizationSetup.tsx",
  "Procurement.tsx",
  "Projects.tsx",
  "Quotes.tsx",
  "RegisterPage.tsx",
  "ResetPasswordPage.tsx",
  "Settings.tsx",
  "SettingsDeploymentPage.tsx",
  "SettingsStorage.tsx",
  "SettingsStoragePage.tsx",
  "Unauthorized.tsx",
];

const quarantinedLayoutWrappers = [];

const removedLayoutWrapperImportBans = [
  "src/components/PageWithSidebar.tsx",
  "src/components/layout/Breadcrumbs.tsx",
];

const removedPageImportBans = ["legal/PrivacyPolicyPage.tsx"];

const quarantinedUiSharedComponents = ["src/components/ui/page-patterns.tsx"];

const quarantinedSharedTypeFiles = ["src/types/project.ts"];

const sharedTypeReferenceAllowlist = ["src/services/api/projectApiService.ts"];

const quarantinedLegacyComponents = [
  "src/components/admin/PermissionManagement.tsx",
  "src/components/admin/useAdminPageState.ts",
  "src/components/admin/useAuditLogViewerState.ts",
  "src/components/admin/useTenantManagementState.ts",
  "src/components/admin/useUserManagementState.ts",
  "src/components/ai/useAIFeaturesDemoState.ts",
  "src/components/analytics/useAnalyticsPageState.ts",
  "src/components/billing/useBillingSettingsState.ts",
  "src/components/chat/ChatInterface.tsx",
  "src/components/chat/useChatPageState.ts",
  "src/components/cloud/useCloudAuthCallbackState.ts",
  "src/components/database/useDatabaseConfigPageState.ts",
  "src/components/diagnostics/useDiagnosticsPageState.ts",
  "src/components/documentation/useDocumentationPageState.tsx",
  "src/components/field/fieldWorkerForms.ts",
  "src/components/field/useFieldWorkerPageState.ts",
  "src/components/finance/useBwaPageState.ts",
  "src/components/supplier/useSuppliersPageState.ts",
  "src/components/team/teamPageHelpers.tsx",
  "src/components/team/useTeamManagementPageState.ts",
  "src/components/team/useTeamsPageState.ts",
];

const quarantinedFeatureComponents = [
  "src/components/dialogs/AdvancedDocumentManager.tsx",
  "src/components/dialogs/IncomingInvoiceDialog.tsx",
  "src/components/dialogs/ItemTemplateLibrary.tsx",
  "src/components/dialogs/TemplatePickerButton.tsx",
  "src/components/export/ExportManager.tsx",
  "src/components/financial/BankReconciliation.tsx",
  "src/components/financial/index.ts",
  "src/components/financial/PaymentReminderManager.tsx",
  "src/components/forms/EnhancedQuoteCreation.tsx",
  "src/components/import/DataImportWizard.tsx",
  "src/components/integrations/CrmIntegration.tsx",
  "src/components/invoice/ComprehensiveInvoiceManager.tsx",
  "src/components/invoice/IncomingInvoiceManager.tsx",
  "src/components/invoice/InvoiceManagementDashboard.tsx",
  "src/components/invoice/invoicePageData.ts",
  "src/components/invoice/InvoiceExportManager.tsx",
  "src/components/invoice/InvoiceStatusManager.tsx",
  "src/components/invoice/InvoiceTemplateManager.tsx",
  "src/components/invoice/OcrInvoiceUpload.tsx",
  "src/components/invoice/useInvoicesPageState.ts",
  "src/components/mobile/BarcodeScanner.tsx",
  "src/components/mobile/MobileBottomNav.tsx",
  "src/components/mobile/MobileFAB.tsx",
  "src/components/mobile/MobileHeader.tsx",
  "src/components/mobile/MobileLayout.tsx",
  "src/components/mobile/MobileNav.tsx",
  "src/components/mobile/PhotoAnnotator.tsx",
  "src/components/mobile/SwipeableCard.tsx",
  "src/components/mobile/SyncStatusIndicator.tsx",
  "src/components/mobile/WeatherWidget.tsx",
  "src/components/mobile/index.ts",
  "src/components/procurement/ProcurementDashboard.tsx",
  "src/components/procurement/PurchaseOrderDialog.tsx",
  "src/components/procurement/SmartInvoiceDialog.tsx",
  "src/components/procurement/StockAdjustmentDialog.tsx",
  "src/components/procurement/SupplierPerformanceDialog.tsx",
  "src/components/resources/ResourceBooking.tsx",
  "src/components/resources/useResourcesPageState.ts",
  "src/components/revisions/QuoteRevisionManager.tsx",
  "src/components/templates/QuoteTemplatesManager.tsx",
  "src/components/time/TimeTracking.tsx",
];

const quarantinedFeatureServices = [
  "src/services/quoteRevisionService.ts",
  "src/services/quoteTemplatesService.ts",
];

const quarantinedComponentAltPaths = [
  "src/components/CalendarFilterBar.tsx",
  "src/components/delivery/DeliveryNoteDialog.tsx",
  "src/components/delivery/index.ts",
  "src/components/delivery/useDeliveryNotesPageState.ts",
  "src/components/FilterPresetManager.tsx",
  "src/components/landing/useIndexPageState.ts",
  "src/components/landing/useLandingPageState.ts",
  "src/components/onboarding/OnboardingWizard.tsx",
  "src/components/ProjectFilterBar.tsx",
  "src/components/realtime/useRealtimeDemoPageState.ts",
  "src/components/RecurrenceEditDialog.tsx",
];

const quarantinedModuleStateComponents = [
  "src/components/auth/useUnauthorizedPageState.ts",
  "src/components/calendar/CalendarIntegration.tsx",
  "src/components/calendar/useCalendarPageState.ts",
  "src/components/calendar/useCalendarSimplePageState.ts",
  "src/components/customer/customerPageData.ts",
  "src/components/customer/useCustomersPageState.ts",
  "src/components/dashboard/useDashboardPageState.ts",
  "src/components/documents/useDocumentsPageState.ts",
  "src/components/order-confirmation/useOrderConfirmationsPageState.ts",
  "src/components/organization/useOrganizationSettingsState.ts",
  "src/components/organization/useOrganizationSetupState.ts",
  "src/components/project/NachkalkulationView.tsx",
  "src/components/project/ProjectCreationForm.tsx",
  "src/components/project/projectOverview.ts",
  "src/components/project/useProjectsPageState.ts",
  "src/components/quote/useQuotesPageState.ts",
  "src/components/settings/settingsBranding.ts",
  "src/components/settings/settingsCards.tsx",
  "src/components/settings/useSettingsDeploymentState.ts",
  "src/components/settings/useSettingsPageState.ts",
  "src/components/settings/useSettingsStoragePageState.ts",
  "src/components/status/useNotFoundPageState.ts",
];

const referenceAllowlist = [
  "scripts/check-beta-changeset.cjs",
  "scripts/check-desktop-beta-scope.cjs",
  "scripts/central-workspace-boundary.cjs",
  "scripts/central-workspace-boundary.test.cjs",
  // Tooling-only inventory strings, never runtime imports or route permission.
  "scripts/beta-product-scope.cjs",
  "scripts/fix-dialog-layouts.js",
  "src/beta-smoke.test.ts",
  "docs/DESKTOP_BETA_IMPORT_GRAPH.md",
  "docs/DESKTOP_BETA_STATUS.md",
  "docs/COMMIT_GROUPING_v0.0.1.md",
];

function isAllowedReference(relativePath) {
  return (
    referenceAllowlist.includes(relativePath) ||
    relativePath.includes("/__tests__/") ||
    /\.test\.(ts|tsx|js|jsx)$/.test(relativePath)
  );
}

function isQuarantinedSource(relativePath) {
  if (quarantinedLegacyComponents.includes(relativePath)) {
    return true;
  }

  if (quarantinedFeatureComponents.includes(relativePath)) {
    return true;
  }

  if (quarantinedFeatureServices.includes(relativePath)) {
    return true;
  }

  if (quarantinedComponentAltPaths.includes(relativePath)) {
    return true;
  }

  if (quarantinedModuleStateComponents.includes(relativePath)) {
    return true;
  }

  if (quarantinedLayoutWrappers.includes(relativePath)) {
    return true;
  }

  if (removedLayoutWrapperImportBans.includes(relativePath)) {
    return true;
  }

  if (quarantinedUiSharedComponents.includes(relativePath)) {
    return true;
  }

  if (quarantinedSharedTypeFiles.includes(relativePath)) {
    return true;
  }

  if (relativePath.startsWith("src/pages/")) {
    if (relativePath === "src/pages/LoginPage.tsx") {
      return false;
    }

    const pagePath = relativePath.replace(/^src\/pages\//, "");
    return (
      quarantinedLegacyPages.includes(pagePath) ||
      quarantinedWithSidebarPages.includes(pagePath) ||
      quarantinedOldCorePages.includes(pagePath) ||
      pagePath.endsWith(".tsx")
    );
  }

  return false;
}

function readSource(relativePath) {
  return fs.readFileSync(path.join(rootDir, relativePath), "utf8");
}

function fail(message) {
  process.stderr.write(`[desktop-beta-scope] ERROR: ${message}\n`);
  process.exitCode = 1;
}

function containsRouteLiteral(source, route) {
  const quotedRoute = [`"${route}"`, `'${route}'`, `\`${route}\``];
  return quotedRoute.some((literal) => source.includes(literal));
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsImportReference(source, importPath) {
  const escapedImportPath = escapeRegExp(importPath);
  return new RegExp(`${escapedImportPath}(?=["'\\)\\s;])`).test(source);
}

function containsPageReference(source, pageImportStem) {
  return [
    `@/pages/${pageImportStem}`,
    `../pages/${pageImportStem}`,
    `./pages/${pageImportStem}`,
    `pages/${pageImportStem}`,
  ].some((importPath) => containsImportReference(source, importPath));
}

function listSourceFiles(directory) {
  const entries = fs.readdirSync(directory, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      return listSourceFiles(fullPath);
    }
    if (!/\.(cjs|js|ts|tsx|md|json)$/.test(entry.name)) {
      return [];
    }
    return [fullPath];
  });
}

function toPosixRelative(filePath) {
  return path.relative(rootDir, filePath).replace(/\\/g, "/");
}

const webAppSource = readSource("src/WebApp.tsx");
try {
  validateCentralWorkspaceBridge(readSource(BRIDGE));
} catch (error) {
  fail(error.message);
}
const preloaderSource = readSource("src/utils/routePreloader.ts");
const performanceOptimizationSource = readSource(
  "src/services/performanceOptimizationService.ts"
);
const entrySource = [
  readSource("src/main.tsx"),
  readSource("src/App.tsx"),
  webAppSource,
].join("\n");
const desktopEntrySource = [
  readSource("src/main.tsx"),
  readSource("src/App.tsx"),
  webAppSource,
  preloaderSource,
  performanceOptimizationSource,
].join("\n");

for (const route of betaRoutes) {
  if (!webAppSource.includes(`path="${route}"`) && route !== "/dashboard") {
    fail(`WebApp.tsx is missing visible beta route ${route}`);
  }
  if (!preloaderSource.includes(`'${route}'`)) {
    fail(`routePreloader.ts is missing beta route ${route}`);
  }
}

if (!webAppSource.includes('path="/dashboard"')) {
  fail("WebApp.tsx is missing visible beta route /dashboard");
}

for (const route of blockedRoutes) {
  if (containsRouteLiteral(webAppSource, route)) {
    fail(`WebApp.tsx still exposes legacy route ${route}`);
  }
  if (preloaderSource.includes(`'${route}'`) || preloaderSource.includes(`"${route}"`)) {
    fail(`routePreloader.ts still contains legacy route ${route}`);
  }
}

for (const navigationFile of navigationGuardFiles) {
  const source = readSource(navigationFile);
  for (const route of blockedRoutes) {
    if (source.includes(route)) {
      fail(`${navigationFile} still exposes legacy route ${route}`);
    }
  }
}

for (const importPath of blockedEntryImports) {
  if (containsImportReference(entrySource, importPath)) {
    fail(`normal entry path imports legacy page ${importPath}`);
  }
}

for (const importPath of blockedDesktopEntryServiceImports) {
  if (containsImportReference(desktopEntrySource, importPath)) {
    fail(`desktop beta entry path imports legacy/cloud service ${importPath}`);
  }
}

for (const importPath of blockedDesktopEntryCorePageImports) {
  if (containsImportReference(desktopEntrySource, importPath)) {
    fail(`desktop beta entry path imports old src/pages product page ${importPath}`);
  }
}

for (const importPath of blockedDesktopEntryBootstrapImports) {
  if (containsImportReference(desktopEntrySource, importPath)) {
    fail(`desktop beta entry path imports emergency/bootstrap fallback ${importPath}`);
  }
}

for (const [relativePath, source] of [
  ["src/utils/routePreloader.ts", preloaderSource],
  ["src/services/performanceOptimizationService.ts", performanceOptimizationSource],
]) {
  if (source.includes("import('../pages/") || source.includes('import("../pages/')) {
    fail(`${relativePath} still preloads old src/pages chunks`);
  }
}

const pagesDir = path.join(rootDir, "src", "pages");

for (const pageName of quarantinedLegacyPages) {
  const absolutePath = path.join(pagesDir, pageName);
  if (!fs.existsSync(absolutePath)) {
    fail(`legacy quarantine manifest references missing page ${pageName}`);
  }
}

for (const pageName of quarantinedOldCorePages) {
  const absolutePath = path.join(pagesDir, pageName);
  if (!fs.existsSync(absolutePath)) {
    fail(`old core page quarantine manifest references missing page ${pageName}`);
  }
}

const searchableRoots = ["src", "scripts", "docs"].map((relativePath) =>
  path.join(rootDir, relativePath)
);
const searchableFiles = searchableRoots.flatMap(listSourceFiles);

for (const pageName of quarantinedWithSidebarPages) {
  const importStem = pageName.replace(/\.tsx$/, "");
  for (const filePath of searchableFiles) {
    const relativePath = toPosixRelative(filePath);
    if (isAllowedReference(relativePath)) {
      continue;
    }

    const source = fs.readFileSync(filePath, "utf8");
    if (
      source.includes(`@/pages/${importStem}`) ||
      source.includes(`../pages/${importStem}`) ||
      source.includes(`./pages/${importStem}`) ||
      source.includes(`pages/${importStem}`)
    ) {
      fail(`quarantined page ${pageName} is referenced by ${relativePath}`);
    }
  }
}

for (const pageName of quarantinedLegacyPages) {
  const importStem = pageName.replace(/\.tsx$/, "");
  const normalizedImportStem = importStem.replace(/\\/g, "/");
  for (const filePath of searchableFiles) {
    const relativePath = toPosixRelative(filePath);
    if (isAllowedReference(relativePath)) {
      continue;
    }
    if (relativePath === `src/pages/${normalizedImportStem}.tsx`) {
      continue;
    }

    const source = fs.readFileSync(filePath, "utf8");
    if (
      source.includes(`@/pages/${normalizedImportStem}`) ||
      source.includes(`../pages/${normalizedImportStem}`) ||
      source.includes(`./pages/${normalizedImportStem}`) ||
      source.includes(`pages/${normalizedImportStem}`)
    ) {
      fail(`quarantined legacy page ${pageName} is referenced by ${relativePath}`);
    }
  }
}

for (const pageName of quarantinedOldCorePages) {
  const importStem = pageName.replace(/\.tsx$/, "");
  const normalizedImportStem = importStem.replace(/\\/g, "/");
  for (const filePath of searchableFiles) {
    const relativePath = toPosixRelative(filePath);
    if (isAllowedReference(relativePath)) {
      continue;
    }
    if (relativePath === `src/pages/${normalizedImportStem}.tsx`) {
      continue;
    }
    if (isQuarantinedSource(relativePath)) {
      continue;
    }

    const source = fs.readFileSync(filePath, "utf8");
    if (containsPageReference(source, normalizedImportStem) && !isCentralWorkspaceReference(relativePath, normalizedImportStem)) {
      fail(`quarantined old core page ${pageName} is referenced by ${relativePath}`);
    }
  }
}

for (const pageName of removedPageImportBans) {
  const importStem = pageName.replace(/\.tsx$/, "");
  const normalizedImportStem = importStem.replace(/\\/g, "/");
  for (const filePath of searchableFiles) {
    const relativePath = toPosixRelative(filePath);
    if (isAllowedReference(relativePath)) {
      continue;
    }
    if (isQuarantinedSource(relativePath)) {
      continue;
    }

    const source = fs.readFileSync(filePath, "utf8");
    if (containsPageReference(source, normalizedImportStem)) {
      fail(`removed page ${pageName} is referenced by ${relativePath}`);
    }
  }
}

for (const wrapperPath of quarantinedLayoutWrappers) {
  const absolutePath = path.join(rootDir, wrapperPath);
  if (!fs.existsSync(absolutePath)) {
    fail(`layout wrapper quarantine manifest references missing file ${wrapperPath}`);
    continue;
  }

  for (const filePath of searchableFiles) {
    const relativePath = toPosixRelative(filePath);
    if (relativePath === wrapperPath || isAllowedReference(relativePath)) {
      continue;
    }

    const source = fs.readFileSync(filePath, "utf8");
    const importStem = wrapperPath
      .replace(/^src\//, "")
      .replace(/\.(ts|tsx)$/, "");
    const localName = path.basename(importStem);

    if (
      source.includes(`@/${importStem}`) ||
      source.includes(`../${importStem}`) ||
      source.includes(`../../${importStem}`) ||
      source.includes(`./${localName}`)
    ) {
      fail(`quarantined layout wrapper ${wrapperPath} is referenced by ${relativePath}`);
    }
  }
}

for (const wrapperPath of removedLayoutWrapperImportBans) {
  for (const filePath of searchableFiles) {
    const relativePath = toPosixRelative(filePath);
    if (isAllowedReference(relativePath)) {
      continue;
    }

    const source = fs.readFileSync(filePath, "utf8");
    const importStem = wrapperPath
      .replace(/^src\//, "")
      .replace(/\.(ts|tsx)$/, "");
    const localName = path.basename(importStem);

    if (
      source.includes(`@/${importStem}`) ||
      source.includes(`../${importStem}`) ||
      source.includes(`../../${importStem}`) ||
      source.includes(`./${localName}`)
    ) {
      fail(`removed layout wrapper ${wrapperPath} is referenced by ${relativePath}`);
    }
  }
}

for (const componentPath of quarantinedUiSharedComponents) {
  const absolutePath = path.join(rootDir, componentPath);
  if (!fs.existsSync(absolutePath)) {
    fail(`shared UI quarantine manifest references missing file ${componentPath}`);
    continue;
  }

  const importStem = componentPath
    .replace(/^src\//, "")
    .replace(/\.(ts|tsx)$/, "");
  const localName = path.basename(importStem);

  for (const filePath of searchableFiles) {
    const relativePath = toPosixRelative(filePath);
    if (
      relativePath === componentPath ||
      // Reviewed API-only customer/document routes reuse just the shared header.
      (componentPath === "src/components/ui/page-patterns.tsx" && relativePath === "src/components/business-partner/CentralCompanyData.tsx") ||
      isAllowedReference(relativePath) ||
      isQuarantinedSource(relativePath)
    ) {
      continue;
    }

    const source = fs.readFileSync(filePath, "utf8");
    if (
      source.includes(`@/${importStem}`) ||
      source.includes(`../${importStem}`) ||
      (localName !== "index" && source.includes(`./${localName}`)) ||
      (localName !== "index" && source.includes(`/${localName}`))
    ) {
      fail(`quarantined shared UI component ${componentPath} is referenced by ${relativePath}`);
    }
  }
}

for (const typePath of quarantinedSharedTypeFiles) {
  const absolutePath = path.join(rootDir, typePath);
  if (!fs.existsSync(absolutePath)) {
    fail(`shared type quarantine manifest references missing file ${typePath}`);
    continue;
  }

  const importStem = typePath
    .replace(/^src\//, "")
    .replace(/\.(ts|tsx)$/, "");

  for (const filePath of searchableFiles) {
    const relativePath = toPosixRelative(filePath);
    if (
      relativePath === typePath ||
      isAllowedReference(relativePath) ||
      isQuarantinedSource(relativePath) ||
      sharedTypeReferenceAllowlist.includes(relativePath)
    ) {
      continue;
    }

    const source = fs.readFileSync(filePath, "utf8");
    if (
      source.includes(`@/${importStem}`) ||
      source.includes(`../${importStem}`) ||
      source.includes(`../../${importStem}`) ||
      source.includes(`../../../${importStem}`) ||
      source.includes(`./${importStem}`)
    ) {
      fail(`quarantined shared type ${typePath} is referenced by ${relativePath}`);
    }
  }
}

for (const componentPath of quarantinedFeatureComponents) {
  const absolutePath = path.join(rootDir, componentPath);
  if (!fs.existsSync(absolutePath)) {
    fail(`feature component quarantine manifest references missing file ${componentPath}`);
    continue;
  }

  const importStem = componentPath
    .replace(/^src\//, "")
    .replace(/\.(ts|tsx)$/, "");
  const localName = path.basename(importStem);

  for (const filePath of searchableFiles) {
    const relativePath = toPosixRelative(filePath);
    if (
      relativePath === componentPath ||
      isAllowedReference(relativePath) ||
      isQuarantinedSource(relativePath)
    ) {
      continue;
    }

    const source = fs.readFileSync(filePath, "utf8");
    if (
      source.includes(`@/${importStem}`) ||
      source.includes(`../${importStem}`) ||
      (localName !== "index" && source.includes(`./${localName}`))
    ) {
      fail(`quarantined feature component ${componentPath} is referenced by ${relativePath}`);
    }
  }
}

for (const servicePath of quarantinedFeatureServices) {
  const absolutePath = path.join(rootDir, servicePath);
  if (!fs.existsSync(absolutePath)) {
    fail(`feature service quarantine manifest references missing file ${servicePath}`);
    continue;
  }

  const importStem = servicePath
    .replace(/^src\//, "")
    .replace(/\.(ts|tsx)$/, "");
  const localName = path.basename(importStem);

  for (const filePath of searchableFiles) {
    const relativePath = toPosixRelative(filePath);
    if (
      relativePath === servicePath ||
      isAllowedReference(relativePath) ||
      isQuarantinedSource(relativePath)
    ) {
      continue;
    }

    const source = fs.readFileSync(filePath, "utf8");
    if (
      source.includes(`@/${importStem}`) ||
      source.includes(`../${importStem}`) ||
      (localName !== "index" && source.includes(`./${localName}`)) ||
      (localName !== "index" && source.includes(`/${localName}`))
    ) {
      fail(`quarantined feature service ${servicePath} is referenced by ${relativePath}`);
    }
  }
}

for (const componentPath of quarantinedComponentAltPaths) {
  const absolutePath = path.join(rootDir, componentPath);
  if (!fs.existsSync(absolutePath)) {
    fail(`component quarantine manifest references missing file ${componentPath}`);
    continue;
  }

  const importStem = componentPath
    .replace(/^src\//, "")
    .replace(/\.(ts|tsx)$/, "");
  const localName = path.basename(importStem);

  for (const filePath of searchableFiles) {
    const relativePath = toPosixRelative(filePath);
    if (
      relativePath === componentPath ||
      isAllowedReference(relativePath) ||
      isQuarantinedSource(relativePath)
    ) {
      continue;
    }

    const source = fs.readFileSync(filePath, "utf8");
    if (
      source.includes(`@/${importStem}`) ||
      source.includes(`../${importStem}`) ||
      (localName !== "index" && source.includes(`./${localName}`)) ||
      (localName !== "index" && source.includes(`/${localName}`))
    ) {
      fail(`quarantined component ${componentPath} is referenced by ${relativePath}`);
    }
  }
}

for (const componentPath of quarantinedLegacyComponents) {
  const absolutePath = path.join(rootDir, componentPath);
  if (!fs.existsSync(absolutePath)) {
    fail(`legacy component quarantine manifest references missing file ${componentPath}`);
    continue;
  }

  const importStem = componentPath
    .replace(/^src\//, "")
    .replace(/\.(ts|tsx)$/, "");
  const localName = path.basename(importStem);

  for (const filePath of searchableFiles) {
    const relativePath = toPosixRelative(filePath);
    if (
      relativePath === componentPath ||
      isAllowedReference(relativePath) ||
      isQuarantinedSource(relativePath)
    ) {
      continue;
    }

    const source = fs.readFileSync(filePath, "utf8");
    if (
      source.includes(`@/${importStem}`) ||
      source.includes(`../${importStem}`) ||
      (localName !== "index" && source.includes(`./${localName}`)) ||
      (localName !== "index" && source.includes(`/${localName}`))
    ) {
      fail(`quarantined legacy component ${componentPath} is referenced by ${relativePath}`);
    }
  }
}

for (const componentPath of quarantinedModuleStateComponents) {
  const absolutePath = path.join(rootDir, componentPath);
  if (!fs.existsSync(absolutePath)) {
    fail(`module-state quarantine manifest references missing file ${componentPath}`);
    continue;
  }

  const importStem = componentPath
    .replace(/^src\//, "")
    .replace(/\.(ts|tsx)$/, "");
  const localName = path.basename(importStem);

  for (const filePath of searchableFiles) {
    const relativePath = toPosixRelative(filePath);
    if (
      relativePath === componentPath ||
      isAllowedReference(relativePath) ||
      isQuarantinedSource(relativePath)
    ) {
      continue;
    }

    const source = fs.readFileSync(filePath, "utf8");
    if (
      source.includes(`@/${importStem}`) ||
      source.includes(`../${importStem}`) ||
      (localName !== "index" && source.includes(`./${localName}`))
    ) {
      fail(`quarantined module-state component ${componentPath} is referenced by ${relativePath}`);
    }
  }
}

if (process.exitCode) {
  process.exit(process.exitCode);
}

process.stdout.write("[desktop-beta-scope] OK: local routes, shared account screens and the reviewed central workspace boundary match; legacy routes remain blocked\n");
