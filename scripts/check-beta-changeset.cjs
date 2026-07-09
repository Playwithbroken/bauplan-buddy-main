#!/usr/bin/env node

const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const shouldCheckWorktree = process.argv.includes("--worktree");
const shouldListAllowedWorktree = process.argv.includes("--list-allowed-worktree");
const shouldCheckAllowedDiff = process.argv.includes("--diff-check");
const shouldReportForeignWorktree = process.argv.includes("--report-foreign-worktree");
const maxWorktreeErrorsToPrint = 40;
let failureCount = 0;

const allowedFiles = new Set([
  ".github/workflows/ci-cd.yml",
  ".github/workflows/desktop-release.yml",
  ".github/workflows/security.yml",
  ".gitattributes",
  ".gitignore",
  "README.md",
  "docs/COMMIT_GROUPING_v0.0.1.md",
  "docs/COMPLIANCE_AND_BANKING_ROADMAP.md",
  "docs/DESKTOP_BETA_IMPORT_GRAPH.md",
  "docs/DESKTOP_BETA_MANUAL_QA.md",
  "docs/DESKTOP_BETA_STATUS.md",
  "docs/DESKTOP_RELEASE_PIPELINE.md",
  "docs/RELEASE_0.0.2-beta.17.md",
  "docs/RELEASE_v0.0.1_CHECKLIST.md",
  "e2e/beta-smoke.spec.ts",
  "electron/main.cjs",
  "electron/preload.cjs",
  "electron/security.cjs",
  "index.html",
  "jest.config.cjs",
  "package-lock.json",
  "package.json",
  "public/manifest.json",
  "scripts/check-artifact-hygiene.cjs",
  "scripts/check-beta-changeset.cjs",
  "scripts/check-beta-bundle-size.cjs",
  "scripts/check-beta-release-docs.cjs",
  "scripts/check-security-audit.cjs",
  "scripts/check-desktop-beta-scope.cjs",
  "scripts/check-runtime.cjs",
  "scripts/check-test-inventory.cjs",
  "scripts/smoke-desktop-installer.cjs",
  "scripts/verify-desktop-release.cjs",
  "src/WebApp.tsx",
  "src/app-capabilities.test.ts",
  "src/beta-smoke.test.ts",
  "src/components/AppointmentDialog.tsx",
  "src/components/AppSidebar.tsx",
  "src/components/GlobalCommandMenu.tsx",
  "src/components/GlobalShortcutListener.tsx",
  "src/components/ProtectedRoute.tsx",
  "src/components/layout/QuickActionsMenu.tsx",
  "src/components/mobile/MobileMenu.tsx",
  "src/components/mobile/MobileSearchDialog.tsx",
  "src/components/SearchBar.tsx",
  "src/components/search-form.tsx",
  "src/components/search/GlobalSearch.tsx",
  "src/components/search/GlobalSearchModal.tsx",
  "src/components/settings/DesktopUpdaterPanel.tsx",
  "src/components/settings/SettingsDialog.tsx",
  "src/components/ui/CommandBar.tsx",
  "src/components/ui/command.tsx",
  "src/components/ui/dialog.tsx",
  "src/components/ui/dialog-frame.tsx",
  "src/components/ui/DraggableDialog.tsx",
  "src/components/ui/keyboard-shortcuts-panel.tsx",
  "src/components/ui/sidebar.tsx",
  "src/components/ui/switch.tsx",
  "src/components/ui/theme-import-dialog.tsx",
  "src/contexts/AuthContext.tsx",
  "src/contexts/LanguageContext.tsx",
  "src/desktop/DesktopBootstrapApp.tsx",
  "src/electron-security.test.ts",
  "src/hooks/useAppointments.ts",
  "src/pages/LoginPage.tsx",
  "src/services/appointmentAPI.ts",
  "src/services/appointmentService.ts",
  "src/services/enhancedInvoiceService.ts",
  "src/services/keyboardShortcutService.ts",
  "src/services/performanceOptimizationService.ts",
  "src/services/searchService.ts",
  "src/types/appointment.ts",
  "src/utils/appCapabilities.ts",
  "src/utils/env.ts",
  "src/utils/errorHandling.ts",
  "src/utils/routePreloader.ts",
  "src/vite-env.d.ts",
  "vite.config.ts",
]);

const blockedPathPatterns = [
  /^dist\//,
  /^release\//,
  /^coverage\//,
  /^playwright-report\//,
  /^playwright-beta-report\//,
  /^\.playwright-mcp\//,
  /^test-results\//,
  /^test-results-beta\//,
  /^\.claude\//,
  /^desktop-beta-.*\.png$/,
];

const oldCorePageFiles = new Set([
  "src/pages/admin/AuditLogViewer.tsx",
  "src/pages/auth/LoginPage.tsx",
  "src/pages/auth/RegisterPage.tsx",
  "src/pages/BWA.tsx",
  "src/pages/Calendar.tsx",
  "src/pages/CalendarSimple.tsx",
  "src/pages/CalendarTest.tsx",
  "src/pages/CloudAuthCallbackPage.tsx",
  "src/pages/Customers.tsx",
  "src/pages/Dashboard.tsx",
  "src/pages/delivery/DeliveryNotesPage.tsx",
  "src/pages/Diagnostics.tsx",
  "src/pages/Documents.tsx",
  "src/pages/ForgotPasswordPage.tsx",
  "src/pages/Index.tsx",
  "src/pages/Invoices.tsx",
  "src/pages/LandingPage.tsx",
  "src/pages/legal/PrivacyPolicyPage.tsx",
  "src/pages/Login.tsx",
  "src/pages/NotFound.tsx",
  "src/pages/OrderConfirmations.tsx",
  "src/pages/OrganizationSettings.tsx",
  "src/pages/OrganizationSetup.tsx",
  "src/pages/Procurement.tsx",
  "src/pages/Projects.tsx",
  "src/pages/Quotes.tsx",
  "src/pages/RegisterPage.tsx",
  "src/pages/ResetPasswordPage.tsx",
  "src/pages/Settings.tsx",
  "src/pages/SettingsDeploymentPage.tsx",
  "src/pages/SettingsStorage.tsx",
  "src/pages/SettingsStoragePage.tsx",
  "src/pages/Unauthorized.tsx",
]);

const componentAltFiles = new Set([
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
]);

const changesetDocPath = path.join(process.cwd(), "docs/COMMIT_GROUPING_v0.0.1.md");

function git(args) {
  return execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function gitRaw(args) {
  return execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function fail(message) {
  failureCount += 1;

  if (!shouldCheckWorktree || failureCount <= maxWorktreeErrorsToPrint) {
    process.stderr.write(`[beta-changeset] ERROR: ${message}\n`);
  }

  process.exitCode = 1;
}

function validateDocumentedAllowlist() {
  const source = fs.readFileSync(changesetDocPath, "utf8");
  const sectionMatch = source.match(
    /Geplanter Umfang vor einem expliziten `committen`:\r?\n\r?\n([\s\S]*?)\r?\nNicht Teil dieses Changesets:/,
  );

  if (!sectionMatch) {
    fail("could not find planned changeset section in docs/COMMIT_GROUPING_v0.0.1.md");
    return;
  }

  const documentedFiles = new Set(
    sectionMatch[1]
      .split(/\r?\n/)
      .map((line) => line.trim().match(/^- `(.+)`$/)?.[1])
      .filter(Boolean),
  );

  for (const filePath of allowedFiles) {
    if (!documentedFiles.has(filePath)) {
      fail(`allowed file is missing from docs/COMMIT_GROUPING_v0.0.1.md: ${filePath}`);
    }
  }

  for (const filePath of documentedFiles) {
    if (!allowedFiles.has(filePath)) {
      fail(`documented file is missing from beta changeset guard: ${filePath}`);
    }
  }
}

function normalizePath(filePath) {
  return filePath.replace(/\\/g, "/").trim();
}

function getStagedFiles() {
  return git(["diff", "--cached", "--name-only", "--diff-filter=ACMRTD"])
    .split(/\r?\n/)
    .map(normalizePath)
    .filter(Boolean);
}

function getStagedEntries() {
  return git(["diff", "--cached", "--name-status", "--diff-filter=ACMRTD"])
    .split(/\r?\n/)
    .map((line) => {
      const [status, ...filePathParts] = line.split(/\t/);
      const filePath = normalizePath(filePathParts.at(-1) || "");
      return filePath ? { filePath, status } : null;
    })
    .filter(Boolean);
}

function getWorktreeFiles() {
  return getWorktreeEntries().map((entry) => entry.filePath);
}

function getWorktreeEntries() {
  const output = gitRaw(["status", "--porcelain=v1", "-z", "--untracked-files=all"]);

  if (!output) {
    return [];
  }

  const entries = output.split("\0").filter(Boolean);
  const files = new Map();

  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    const status = entry.slice(0, 2);
    const filePath = normalizePath(entry.slice(3));

    if (filePath) {
      files.set(filePath, { filePath, status: status.trim() || "M" });
    }

    if (status.includes("R") || status.includes("C")) {
      index += 1;
    }
  }

  return Array.from(files.values()).sort((left, right) =>
    left.filePath.localeCompare(right.filePath),
  );
}

function isBlockedPath(filePath) {
  return blockedPathPatterns.some((pattern) => pattern.test(filePath));
}

function getCategory(filePath) {
  if (
    filePath.endsWith(".backup") ||
    filePath.includes("-DESKTOP-") ||
    filePath.endsWith(".clean.tsx")
  ) {
    return "temp-backup";
  }

  if (
    [
      "src/components/AppSidebar.tsx",
      "src/components/GlobalCommandMenu.tsx",
      "src/components/GlobalShortcutListener.tsx",
      "src/components/SearchBar.tsx",
      "src/components/search-form.tsx",
      "src/components/search/GlobalSearch.tsx",
      "src/components/search/GlobalSearchModal.tsx",
      "src/components/layout/QuickActionsMenu.tsx",
      "src/components/mobile/MobileMenu.tsx",
      "src/components/mobile/MobileSearchDialog.tsx",
      "src/components/ui/CommandBar.tsx",
      "src/components/ui/keyboard-shortcuts-panel.tsx",
      "src/services/searchService.ts",
    ].includes(filePath)
  ) {
    return "navigation-search";
  }

  if (/^src\/components\/(auth|calendar|customer|dashboard|documents|order-confirmation|organization|project|quote|settings|status)\//.test(filePath)) {
    return "module-state";
  }

  if (componentAltFiles.has(filePath)) {
    return "component-alt";
  }

  if (/^src\/components\/ui\//.test(filePath)) {
    return "ui-shared";
  }

  if (filePath.includes("WithSidebar")) {
    return "legacy-sidebar";
  }

  if (oldCorePageFiles.has(filePath)) {
    return "old-core-page";
  }

  if (/^src\/pages\/(AI|Realtime|Admin|Analytics|Chat|Team|Teams|Suppliers|Resources|FieldWorker|Procurement|Billing|Database|Documentation)/.test(filePath)) {
    return "legacy-page";
  }

  if (/^src\/components\/(admin|ai|analytics|billing|chat|cloud|database|diagnostics|documentation|field|finance|supplier|team)\//.test(filePath)) {
    return "legacy-component";
  }

  if (/^src\/components\/(dialogs|invoice|financial|procurement|resources|revisions|templates|time|mobile|export|import|integrations)\//.test(filePath)) {
    return "feature-component";
  }

  if (/^src\/bootstrap\//.test(filePath)) {
    return "bootstrap-fallback";
  }

  if (/^src\/contexts\//.test(filePath)) {
    return "shared-context";
  }

  if (/^src\/types\//.test(filePath)) {
    return "shared-type";
  }

  if (/^src\/services\//.test(filePath) || /^src\/lib\//.test(filePath) || /^backend\//.test(filePath)) {
    return "service-backend";
  }

  if (/^src\/pages\//.test(filePath)) {
    return "page";
  }

  if (/^src\/components\//.test(filePath)) {
    return "component";
  }

  return "other";
}

function reportForeignWorktree(entries) {
  const foreignFiles = entries
    .filter(({ filePath }) => !isBlockedPath(filePath))
    .filter(({ filePath }) => !allowedFiles.has(filePath));
  const groupedFiles = new Map();
  const statusCounts = new Map();

  for (const { filePath, status } of foreignFiles) {
    const category = getCategory(filePath);
    const group = groupedFiles.get(category) || [];
    group.push({ filePath, status });
    groupedFiles.set(category, group);
    statusCounts.set(status, (statusCounts.get(status) || 0) + 1);
  }

  process.stdout.write(`[beta-changeset] foreign dirty files: ${foreignFiles.length}\n`);
  process.stdout.write(
    `[beta-changeset] status summary: ${Array.from(statusCounts.entries())
      .sort()
      .map(([status, count]) => `${status}=${count}`)
      .join(", ")}\n`,
  );

  for (const [category, group] of Array.from(groupedFiles.entries()).sort()) {
    process.stdout.write(`\n## ${category} (${group.length})\n`);
    for (const { filePath, status } of group) {
      process.stdout.write(`- ${status.padEnd(2, " ")} ${filePath}\n`);
    }
  }
}

function validateFiles(files, noun) {
  let allowedCount = 0;

  for (const entry of files) {
    const filePath = typeof entry === "string" ? entry : entry.filePath;
    const status = typeof entry === "string" ? "" : entry.status;

    if (isBlockedPath(filePath)) {
      if (status === "D") {
        allowedCount += 1;
        continue;
      }

      fail(`generated or local artifact is ${noun}: ${filePath}`);
      continue;
    }

    if (!allowedFiles.has(filePath)) {
      fail(`${noun} file is outside the documented beta changeset: ${filePath}`);
      continue;
    }

    allowedCount += 1;
  }

  return allowedCount;
}

function checkAllowedDiff() {
  const allowedFileList = Array.from(allowedFiles).sort();

  try {
    execFileSync("git", ["diff", "--check", "--", ...allowedFileList], {
      stdio: "inherit",
    });
    execFileSync("git", ["diff", "--cached", "--check", "--", ...allowedFileList], {
      stdio: "inherit",
    });
  } catch (error) {
    process.exit(error.status || 1);
  }

  process.stdout.write("[beta-changeset] OK: documented beta changeset diff is clean\n");
}

validateDocumentedAllowlist();

if (shouldCheckAllowedDiff) {
  if (process.exitCode) {
    process.exit(process.exitCode);
  }

  checkAllowedDiff();
  process.exit(0);
}

const filesToCheck =
  shouldCheckWorktree || shouldListAllowedWorktree || shouldReportForeignWorktree
    ? getWorktreeFiles()
    : getStagedEntries();
const noun = shouldCheckWorktree || shouldListAllowedWorktree ? "dirty" : "staged";

if (shouldReportForeignWorktree) {
  if (process.exitCode) {
    process.exit(process.exitCode);
  }

  reportForeignWorktree(getWorktreeEntries());
  process.exit(0);
}

if (shouldListAllowedWorktree) {
  if (process.exitCode) {
    process.exit(process.exitCode);
  }

  const allowedDirtyFiles = filesToCheck
    .filter((filePath) => !isBlockedPath(filePath))
    .filter((filePath) => allowedFiles.has(filePath));

  process.stdout.write(`${allowedDirtyFiles.join("\n")}\n`);
  process.stderr.write(
    `[beta-changeset] OK: listed ${allowedDirtyFiles.length} dirty beta file(s) from the documented changeset\n`,
  );
  process.exit(0);
}

if (filesToCheck.length === 0) {
  if (process.exitCode) {
    process.exit(process.exitCode);
  }

  process.stdout.write(`[beta-changeset] OK: no ${noun} files to validate\n`);
  process.exit(0);
}

const allowedCount = validateFiles(filesToCheck, noun);

if (process.exitCode) {
  if (shouldCheckWorktree && failureCount > maxWorktreeErrorsToPrint) {
    process.stderr.write(
      `[beta-changeset] ... ${failureCount - maxWorktreeErrorsToPrint} additional dirty file(s) omitted from this worktree report.\n`,
    );
  }

  process.stderr.write(
    "[beta-changeset] Review docs/COMMIT_GROUPING_v0.0.1.md before staging unrelated files.\n",
  );
  process.stderr.write(
    `[beta-changeset] ${allowedCount} ${noun} beta file(s) match the documented changeset; ${failureCount} require review.\n`,
  );
  process.exit(process.exitCode);
}

process.stdout.write(
  `[beta-changeset] OK: ${allowedCount} ${noun} beta file(s) match the documented changeset\n`,
);
