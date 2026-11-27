#!/usr/bin/env node

const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const ts = require("typescript");
const { readBetaTestPlan } = require("./run-beta-tests.cjs");
const { validateProductScope, findUnmappedReachable } = require("./beta-product-scope.cjs");

const shouldCheckWorktree = process.argv.includes("--worktree");
const shouldListAllowedWorktree = process.argv.includes(
  "--list-allowed-worktree",
);
const shouldCheckAllowedDiff = process.argv.includes("--diff-check");
const shouldReportForeignWorktree = process.argv.includes(
  "--report-foreign-worktree",
);
const shouldReportWorktreeSummary = process.argv.includes(
  "--report-worktree-summary",
);
const shouldCheckImportClosure = process.argv.includes(
  "--check-import-closure",
);
const shouldCheckBackendStaged = process.argv.includes(
  "--check-backend-staged",
);
const shouldListBackendWorktree = process.argv.includes(
  "--list-backend-worktree",
);
const shouldCheckBackendDiff = process.argv.includes("--backend-diff-check");
const maxWorktreeErrorsToPrint = 40;
let failureCount = 0;

const allowedFiles = new Set([
  ".env.production.example",
  ".github/workflows/ci-cd.yml",
  ".github/workflows/desktop-release.yml",
  ".github/workflows/security.yml",
  ".gitattributes",
  ".gitignore",
  "README.md",
  "docs/README.md",
  "docs/backend-messaging.md",
  "docs/backend-implementation-roadmap.md",
  "docs/backend-schema-and-events.md",
  "docs/frontend-integration-phasing.md",
  "docs/frontend-migration-plan.md",
  "docs/workflow-api-spec.md",
  "docs/workflow-architecture.md",
  "docs/roadmaps/notification-system-roadmap.md",
  "docs/smoke-tests/notification-settings-smoke.md",
  "docs/RELEASE_RENDERER_CHECK.md",
  "docs/CLOUDFLARE_STAGING_BESTAND.md",
  "docs/WINDOWS_LOCAL_BETA_ABNAHME_2026-10-05.md",
  "DEPLOYMENT_GUIDE.md",
  "ENVIRONMENT_CONFIG.md",
  "TESTING_README.md",
  "TESTING_SUMMARY.md",
  "TEST_COVERAGE_SUMMARY.md",
  "FILTERING_TESTING_GUIDE.md",
  "VALIDATION_CHECKLIST.md",
  "ENHANCED_REPORTING.md",
  "DELIVERY_NOTE_FEATURE.md",
  "drag-and-drop-implementation-summary.md",
  "docs/archive/legacy-root/DEPLOYMENT_GUIDE.md",
  "docs/archive/legacy-root/ENVIRONMENT_CONFIG.md",
  "docs/archive/legacy-root/TESTING_README.md",
  "docs/archive/legacy-root/TESTING_SUMMARY.md",
  "docs/archive/legacy-root/TEST_COVERAGE_SUMMARY.md",
  "docs/archive/legacy-root/FILTERING_TESTING_GUIDE.md",
  "docs/archive/legacy-root/VALIDATION_CHECKLIST.md",
  "docs/archive/legacy-root/ENHANCED_REPORTING.md",
  "docs/archive/legacy-root/DELIVERY_NOTE_FEATURE.md",
  "docs/archive/legacy-root/drag-and-drop-implementation-summary.md",
  "docs/MARKTREIFE_BESTANDSAUDIT.md",
  "docs/COMMIT_GROUPING_v0.0.1.md",
  "docs/COMPLIANCE_AND_BANKING_ROADMAP.md",
  "docs/COMPANY_ARCHIVE_LEARNING.md",
  "docs/BETA_TEST_GATE.md",
  "docs/DESKTOP_BETA_IMPORT_GRAPH.md",
  "docs/DESKTOP_BETA_MANUAL_QA.md",
  "docs/DESKTOP_BETA_STATUS.md",
  "docs/DESKTOP_RELEASE_PIPELINE.md",
  "docs/OFFER_LV_CALCULATION_ROADMAP.md",
  "docs/RELEASE_0.0.2-beta.17.md",
  "docs/RELEASE_v0.0.1_CHECKLIST.md",
  "e2e/beta-smoke.spec.ts",
  "e2e/company-stationery.spec.ts",
  "e2e/company-branding.spec.ts",
  "public/sw.js",
  "e2e/operations.spec.ts",
    "e2e/quote-pipeline-migration.spec.ts",
    "e2e/quote-project-conversion.spec.ts",
  "e2e/project-planning.spec.ts",
  "e2e/company-storage.spec.ts",
  "e2e/workforce-capacity.spec.ts",
  "e2e/project-risk.spec.ts",
  "e2e/steering-dashboard.spec.ts",
  "electron/main.cjs",
  "electron/einvoice-validator.cjs",
  "electron/preload.cjs",
  "electron/security.cjs",
  "electron/resources/einvoice-validator/manifest.json",
  "index.html",
  "jest.config.cjs",
  "package-lock.json",
  "package.json",
  "playwright.config.ts",
  "playwright.planning.config.ts",
  "playwright.session-cache.config.ts",
  "e2e/session-cache.spec.ts",
  "playwright.workspace-isolation.config.ts",
  "e2e/workspace-isolation.spec.ts",
  "tailwind.config.ts",
  "src/index.css",
  "public/manifest.json",
  "scripts/check-artifact-hygiene.cjs",
  "scripts/check-beta-changeset.cjs",
  "scripts/beta-product-scope.cjs",
  "scripts/beta-product-scope.test.cjs",
  "docs/BETA_PRODUCT_SCOPE.md",
  "scripts/check-beta-bundle-size.cjs",
  "scripts/check-beta-release-docs.cjs",
  "scripts/release-artifact-docs.cjs",
  "scripts/release-artifact-docs.test.cjs",
  "scripts/check-security-audit.cjs",
  "scripts/check-desktop-beta-scope.cjs",
  "scripts/central-workspace-boundary.cjs",
  "scripts/central-workspace-boundary.test.cjs",
  "scripts/check-einvoice-validator.cjs",
  "scripts/download-einvoice-validator.cjs",
  "scripts/prepare-einvoice-validator-runtime.cjs",
  "scripts/smoke-einvoice-validator-runtime.cjs",
  "scripts/check-runtime.cjs",
  "scripts/check-test-inventory.cjs",
  "scripts/run-beta-tests.cjs",
  "scripts/run-beta-tests.test.cjs",
  "scripts/patch-electron-builder-windows.cjs",
  "scripts/run-exclusive-build.cjs",
  "scripts/planning-browser-setup.mjs",
  "scripts/smoke-desktop-installer.cjs",
  "scripts/verify-desktop-release.cjs",
  "src/WebApp.tsx",
  "src/components/ui/workspace-ui.test.tsx",
  "src/components/ui/button.tsx",
  "src/App.tsx",
  "src/main.tsx",
  "src/app-capabilities.test.ts",
  "src/beta-smoke.test.ts",
  "src/components/AppointmentDialog.tsx",
  "src/components/AppSidebar.tsx",
  "src/components/GlobalCommandMenu.tsx",
  "src/components/GlobalShortcutListener.tsx",
  "src/components/ProtectedRoute.tsx",
  "src/components/dashboard/DesktopDashboardContent.tsx",
  "src/components/dashboard/ExecutiveDashboardBoard.tsx",
  "src/components/dashboard/SteeringDashboardBoard.tsx",
  "src/components/operations/OperationsBoard.tsx",
  "src/components/operations/ServerDeliveryNotesPanel.tsx",
  "src/components/operations/ServerDeliveryNotesPanel.test.tsx",
  "src/components/operations/ServerDeliveryNoteHistoryDialog.tsx",
  "src/components/operations/ProcurementMigrationPilot.test.tsx",
  "src/components/operations/ProcurementMigrationPilot.tsx",
  "src/components/operations/ServerGoodsReceiptDialog.tsx",
  "src/components/operations/ServerGoodsReceiptDialog.test.tsx",
  "src/components/operations/ServerSupplierInvoiceDialog.tsx",
  "src/components/operations/ServerSupplierInvoiceDialog.test.tsx",
  "src/components/operations/ServerPurchaseOrderDialog.tsx",
  "src/components/operations/ServerPurchaseOrderDialog.test.tsx",
  "src/components/operations/ServerMasterDataDialog.tsx",
  "src/components/operations/ServerMasterDataDialog.test.tsx",
  "src/components/operations/ServerMasterDataHistory.tsx",
  "src/components/operations/ServerMasterDataHistory.test.tsx",
  "src/components/operations/ServerInvoiceReviewDialog.tsx",
  "src/components/operations/ServerInvoiceReviewDialog.test.tsx",
  "src/components/operations/ServerInvoiceRejectDialog.tsx",
  "src/components/operations/ServerInvoiceRejectDialog.test.tsx",
  "src/components/operations/ServerInvoiceHistoryDialog.tsx",
  "src/components/operations/ServerInvoiceHistoryDialog.test.tsx",
  "src/components/operations/ServerOrderRejectDialog.tsx",
  "src/components/operations/ServerOrderRejectDialog.test.tsx",
  "src/components/operations/ServerOrderCancelDialog.tsx",
  "src/components/operations/ServerOrderCancelDialog.test.tsx",
  "src/components/operations/ServerOrderHistoryDialog.tsx",
  "src/components/operations/ServerOrderHistoryDialog.test.tsx",
  "src/components/operations/ServerOrderExpectedDateDialog.tsx",
  "src/components/operations/ServerOrderExpectedDateDialog.test.tsx",
  "src/components/operations/ServerOrderCommercialAmendmentDialog.tsx",
  "src/components/operations/ServerOrderCommercialAmendmentDialog.test.tsx",
  "src/components/operations/ServerFollowUpOrderDialog.tsx",
  "src/components/operations/ServerFollowUpOrderDialog.test.tsx",
  "src/components/operations/ServerOrderDispatchDialog.tsx",
  "src/components/operations/ServerOrderDispatchDialog.test.tsx",
  "src/components/operations/ServerOrderEmailDialog.tsx",
  "src/components/operations/ServerOrderEmailDialog.test.tsx",
  "src/components/operations/ServerOrderConfirmationDialog.tsx",
  "src/components/operations/ServerOrderConfirmationDialog.test.tsx",
  "src/components/entity/CommercialConditionsPreview.tsx",
  "src/components/entity/CommercialLineItemsPreview.tsx",
  "src/components/entity/CustomerEditFields.tsx",
  "src/components/entity/CustomerContactPreview.tsx",
  "src/components/entity/DocumentFileBadges.tsx",
  "src/components/entity/EntityBasicEditFields.tsx",
  "src/components/entity/EntityItemControls.tsx",
  "src/components/entity/EntityItemHeader.tsx",
  "src/components/entity/EntityWorkspaceToolbar.tsx",
  "src/components/entity/InvoiceRequiredEditFields.tsx",
  "src/components/entity/QuoteConditionsEditFields.tsx",
  "src/components/modules/DesktopModuleSummary.tsx",
  "src/components/modules/CentralWorkspacePage.tsx",
  "src/components/modules/CentralWorkspacePage.test.tsx",
  "src/components/auth/CompanyRegistrationPage.tsx",
  "src/components/auth/PasswordRecoveryPage.tsx",
  "src/components/auth/PasswordResetPage.tsx",
  "src/components/auth/ProductAccountPages.test.tsx",
  "src/components/auth/useRegisterPageState.ts",
  "src/components/auth/useForgotPasswordState.ts",
  "src/components/auth/useResetPasswordState.ts",
  "src/components/project/ProjectPlanningBoard.tsx",
  "src/components/project/ProjectActualHoursPanel.tsx",
  "src/components/project/ProjectDirectCostsPanel.tsx",
  "src/components/project/WorkforceCapacityBoard.tsx",
  "src/components/project/ProjectRiskBoard.tsx",
  "src/components/quote/TenderTemplateManager.tsx",
  "src/components/quote/CompanyArchiveCommercialReviewPanel.tsx",
  "src/components/quote/CompanyArchiveImportPanel.tsx",
  "src/components/quote/CompanyArchivePositionMappingPanel.tsx",
  "src/components/quote/QuoteCalculationSnapshotPreview.tsx",
  "src/components/quote/TenderTabularProfileManager.tsx",
  "src/components/quote/TenderPositionWorkbench.tsx",
  "src/components/quote/TenderPlanMeasurementDialog.tsx",
  "src/components/quote/excelCalculationTemplates.ts",
  "src/components/quote/ExcelCalculationWorkbench.tsx",
  "src/components/quote/excelCalculationWorkflow.test.ts",
  "src/components/quote/excelCalculationWorkflow.ts",
    "src/components/quote/QuotePipelinePage.tsx",
    "src/components/quote/QuotePipelineMigrationDialog.tsx",
    "src/components/quote/QuotePipelineShadowStatus.tsx",
    "src/components/quote/QuotePipelineServerStatus.tsx",
    "src/components/quote/QuoteProjectConversionDialog.tsx",
  "src/components/layout/QuickActionsMenu.tsx",
  "src/components/mobile/MobileMenu.tsx",
  "src/components/mobile/MobileSearchDialog.tsx",
  "src/components/SearchBar.tsx",
  "src/components/search-form.tsx",
  "src/components/search/GlobalSearch.tsx",
  "src/components/search/GlobalSearchModal.tsx",
  "src/components/settings/DesktopUpdaterPanel.tsx",
  "src/components/settings/DesktopSettingsContent.tsx",
  "src/components/settings/AccessControlBoard.tsx",
  "src/components/settings/PrintSettingsPreview.tsx",
  "src/components/settings/SettingsDialog.tsx",
  "src/components/settings/printLayout.ts",
  "src/components/settings/printSettingsTypes.ts",
  "src/components/ui/CommandBar.tsx",
  "src/components/ui/command.tsx",
  "src/components/ui/dialog.tsx",
  "src/components/ui/dropdown-menu.tsx",
  "src/components/ui/select.tsx",
  "src/components/ui/popover.tsx",
  "src/components/ui/input.tsx",
  "src/components/ui/textarea.tsx",
  "src/contexts/DialogManagerContext.tsx",
  "src/components/ui/dialog-frame.tsx",
  "src/components/ui/DraggableDialog.tsx",
  "src/components/ui/keyboard-shortcuts-panel.tsx",
  "src/components/ui/sidebar.tsx",
  "src/components/ui/switch.tsx",
  "src/components/ui/theme-import-dialog.tsx",
  "src/contexts/AuthContext.tsx",
  "src/contexts/LanguageContext.tsx",
  "src/desktop/DesktopBootstrapApp.tsx",
  "src/domain/bankMatching.test.ts",
  "src/domain/bankMatching.ts",
  "src/domain/bankTransactions.test.ts",
  "src/domain/bankTransactions.ts",
  "src/domain/eInvoiceReadiness.test.ts",
  "src/domain/eInvoiceReadiness.ts",
  "src/domain/eInvoiceBackup.test.ts",
  "src/domain/eInvoiceBackup.ts",
  "src/domain/eInvoiceUbl.test.ts",
  "src/domain/eInvoiceUbl.ts",
  "src/domain/executiveDashboard.test.ts",
  "src/domain/executiveDashboard.ts",
  "src/domain/postalAddress.test.ts",
  "src/domain/postalAddress.ts",
  "src/domain/repository.ts",
  "src/domain/calculationProfile.test.ts",
  "src/domain/calculationProfile.ts",
  "src/domain/companyArchive.test.ts",
  "src/domain/companyArchive.ts",
  "src/domain/companyArchiveAnalysisModel.ts",
  "src/domain/companyArchiveCommercial.test.ts",
  "src/domain/companyArchiveCommercial.ts",
  "src/domain/companyArchiveContent.test.ts",
  "src/domain/companyArchiveContent.ts",
  "src/domain/companyArchivePositionMapping.test.ts",
  "src/domain/companyArchivePositionMapping.ts",
  "src/domain/companyArchiveReviewRepository.test.ts",
  "src/domain/companyArchiveReviewRepository.ts",
  "src/domain/companyArchiveZip.test.ts",
  "src/domain/companyArchiveZip.ts",
  "src/domain/localStorageWorkspaceRepository.test.ts",
  "src/domain/localStorageWorkspaceRepository.ts",
  "src/domain/localPdfExport.test.ts",
  "src/domain/localPdfExport.ts",
  "src/domain/operations.test.ts",
  "src/domain/operations.ts",
  "src/domain/deliveryNotePdf.test.ts",
  "src/domain/deliveryNotePdf.ts",
  "src/domain/purchaseOrderPdf.test.ts",
  "src/domain/purchaseOrderPdf.ts",
  "src/services/api/deliveryWorkflowApi.ts",
  "src/domain/operationsWorkspace.test.ts",
  "src/domain/operationsWorkspace.ts",
  "src/domain/procurementMigration.test.ts",
  "src/domain/procurementMigration.ts",
  "src/domain/procurementMigrationRehearsal.test.ts",
  "src/domain/procurementMigrationRehearsal.ts",
  "src/domain/procurementRuntime.test.ts",
  "src/domain/procurementRuntime.ts",
  "src/domain/lineItems.test.ts",
  "src/domain/lineItems.ts",
  "src/domain/tenderLv.test.ts",
  "src/domain/tenderLv.ts",
  "src/domain/tenderPositionFilter.test.ts",
  "src/domain/tenderPositionFilter.ts",
  "src/domain/tenderPlanQuantity.test.ts",
  "src/domain/tenderPlanQuantity.ts",
  "src/domain/tenderPlanGeometry.test.ts",
  "src/domain/tenderPlanGeometry.ts",
  "src/domain/tenderPlanReview.test.ts",
  "src/domain/tenderPlanReview.ts",
  "src/domain/tenderCalculation.test.ts",
  "src/domain/tenderCalculation.ts",
  "src/domain/tenderLearning.test.ts",
  "src/domain/tenderLearning.ts",
  "src/domain/tenderImportSession.test.ts",
  "src/domain/tenderImportSession.ts",
  "src/domain/tenderQuoteDraft.test.ts",
  "src/domain/tenderQuoteDraft.ts",
  "src/domain/tenderPdfImport.test.ts",
  "src/domain/tenderPdfImport.ts",
  "src/domain/tenderPdfText.ts",
  "src/domain/tenderPdfVector.ts",
  "src/domain/tenderPlanAutoProposal.ts",
  "src/domain/tenderPlanQuantityProposal.ts",
  "src/domain/tenderGaebImport.test.ts",
  "src/domain/tenderGaebImport.ts",
  "src/domain/tenderTabularImport.test.ts",
  "src/domain/tenderTabularImport.ts",
  "src/domain/tenderTabularProfiles.ts",
  "src/domain/tenderReviewExport.test.ts",
  "src/domain/tenderReviewExport.ts",
  "src/domain/invoiceConditions.test.ts",
  "src/domain/invoiceConditions.ts",
  "src/domain/invoiceAuditConsistency.test.ts",
  "src/domain/invoiceAuditConsistency.ts",
  "electron/audit-anchor.cjs",
  "src/domain/quoteConditions.test.ts",
  "src/domain/quoteConditions.ts",
  "src/domain/quotePipeline.test.ts",
  "src/domain/quotePipeline.ts",
  "src/domain/quotePipelineDiagnostics.test.ts",
  "src/domain/quotePipelineDiagnostics.ts",
  "src/domain/quotePipelinePilotProtocol.ts",
  "src/domain/quotePipelineMigration.test.ts",
  "src/domain/quotePipelineMigration.ts",
    "src/domain/quotePipelineRehearsal.test.ts",
    "src/domain/quotePipelineRehearsal.ts",
    "src/domain/quotePipelineRollout.test.ts",
    "src/domain/quotePipelineRollout.ts",
    "src/domain/quotePipelineShadow.test.ts",
    "src/domain/quotePipelineShadow.ts",
    "src/domain/quotePipelineServer.test.ts",
    "src/domain/quotePipelineServer.ts",
    "src/domain/quoteProjectConversion.test.ts",
    "src/domain/quoteProjectConversion.ts",
    "src/domain/projectPlanning.test.ts",
    "src/domain/projectPlanning.ts",
    "src/domain/projectPlanningNormalization.ts",
    "src/domain/projectAssignment.test.ts",
    "src/domain/projectAssignment.ts",
    "src/domain/projectActuals.test.ts",
    "src/domain/projectActuals.ts",
    "src/domain/projectDirectCosts.test.ts",
    "src/domain/projectDirectCosts.ts",
    "src/domain/projectCostControlling.test.ts",
    "src/domain/projectCostControlling.ts",
    "src/domain/projectProcurementControlling.test.ts",
    "src/domain/projectProcurementControlling.ts",
    "src/domain/projectBillingControlling.test.ts",
    "src/domain/projectBillingControlling.ts",
    "src/domain/internalCostRate.ts",
    "src/domain/workforceCapacity.test.ts",
    "src/domain/workforceCapacity.ts",
    "src/domain/workforceCapacityNormalization.ts",
    "src/domain/projectRisk.test.ts",
    "src/domain/projectRisk.ts",
    "src/domain/projectRiskNormalization.ts",
    "src/domain/planningApproval.ts",
    "src/domain/steeringDashboard.test.ts",
    "src/domain/steeringDashboard.ts",
    "src/domain/steeringDashboardNormalization.ts",
  "src/domain/documents.test.ts",
  "src/domain/documents.ts",
  "src/domain/documentBackup.ts",
  "src/domain/appointments.test.ts",
  "src/domain/appointments.ts",
  "src/domain/relationships.test.ts",
  "src/domain/relationships.ts",
  "src/domain/workspaceEntityRepository.test.ts",
  "src/domain/workspaceEntityRepository.ts",
  "src/domain/auditedWorkspaceTransaction.test.ts",
  "src/domain/auditedWorkspaceTransaction.ts",
  "src/domain/localStorageTransaction.test.ts",
  "src/domain/localStorageTransaction.ts",
  "src/domain/workspace.ts",
  "src/electron-security.test.ts",
  "src/electron-audit-anchor.test.ts",
  "src/einvoice-validator.test.ts",
  "src/hooks/useAppointments.ts",
  "src/hooks/useQuotePipelineServerSource.ts",
  "src/pages/LoginPage.tsx",
  "src/pages/RegisterPage.tsx",
  "src/pages/ForgotPasswordPage.tsx",
  "src/pages/ResetPasswordPage.tsx",
  "src/pages/DatabaseConfigPage.tsx",
  "src/services/appointmentAPI.ts",
  "src/services/appointmentService.ts",
  "src/services/advancedDocumentService.ts",
  "src/services/apiClient.ts",
  "src/services/databaseService.ts",
  "src/services/api/procurement.api.ts",
  "src/services/api/quotes.api.ts",
  "src/services/api/projectLabor.api.fixture.ts",
  "src/services/enhancedInvoiceService.ts",
  "src/services/keyboardShortcutService.ts",
  "src/services/performanceOptimizationService.ts",
  "src/services/invoiceFileTextExtraction.ts",
  "src/services/invoiceStructuredXml.ts",
  "src/services/invoiceOcrService.ts",
  "src/services/searchService.ts",
  "src/types/appointment.ts",
  "src/lib/supabase.ts",
  "src/setupTests.ts",
  "src/utils/appCapabilities.ts",
  "src/utils/env.ts",
  "src/utils/errorHandling.ts",
  "src/utils/routePreloader.ts",
  "src/vite-env.d.ts",
  "vite.config.ts",
  "docs/PRODUCTION_ROLLOUT_BAUPLANBUDDY.md",
  "docs/PRE_RELEASE_FINANCE_CALCULATION_GATE.md",
]);

const backendSecurityFiles = new Set([
  "backend/common/src/companyProfileDetails.ts",
  "backend/services/invoice-service/src/domain/companyProfileDetails.ts",
  "backend/common/src/documentTemplates.ts",
  "backend/services/invoice-service/src/domain/companyStationery.ts",
  "backend/services/invoice-service/src/routes/documentTemplates.ts",
  "backend/services/invoice-service/test/companyStationeryRoutes.test.ts",
  "backend/scripts/rehearse-company-stationery.ts",
  "backend/services/invoice-service/src/domain/organizationProfile.ts",
  "backend/services/invoice-service/test/organizationProfile.test.ts",
  "backend/services/invoice-service/src/domain/invoiceCreation.ts",
  "backend/services/invoice-service/test/invoiceCreation.test.ts",
  "backend/scripts/rehearse-invoice-creation.ts",
  "backend/prisma/migrations/20261018010000_invoice_creation_idempotency/migration.sql",
  "backend/prisma/migrations/20261019010000_invoice_calculation_v1/migration.sql",
  "backend/common/src/invoiceCalculation.ts",
  "backend/services/invoice-service/src/domain/invoiceCalculation.ts",
  "backend/services/invoice-service/src/domain/invoiceEInvoicePreflight.ts",
  "backend/services/invoice-service/test/invoiceEInvoicePreflight.test.ts",
  "backend/services/invoice-service/test/invoiceCalculation.test.ts",
  ".github/workflows/backend-security.yml",
  "backend/.env.example",
  "backend/.env.production.example",
  "backend/.gitignore",
  "backend/docker-compose.yml",
  "backend/package.json",
  "backend/pnpm-lock.yaml",
  "backend/pnpm-workspace.yaml",
  "backend/README.md",
  "backend/local-auth/README.md",
  "backend/scripts/migration-preflight-core.ts",
  "backend/scripts/migration-preflight.test.ts",
  "backend/scripts/migration-preflight.ts",
  "backend/scripts/pilot-preflight-core.ts",
  "backend/scripts/pilot-preflight.test.ts",
  "backend/scripts/pilot-preflight.ts",
  "backend/scripts/pilot-runtime-environment.ts",
  "backend/scripts/pilot-runtime-environment.test.ts",
  "backend/scripts/pilot-services.ts",
  "backend/scripts/isolated-quote-database-test.ts",
  "backend/scripts/isolated-procurement-database-test.ts",
  "backend/scripts/procurement-rehearsal-core.test.ts",
  "backend/scripts/procurement-rehearsal-core.ts",
  "backend/scripts/quote-pipeline-rehearsal-core.test.ts",
  "backend/scripts/quote-pipeline-rehearsal-core.ts",
  "backend/prisma/schema.prisma",
  "backend/prisma/migrations/20261127120000_company_storage_confirmation/migration.sql",
  "backend/services/api-gateway/src/domain/companyStorage.ts",
  "backend/services/api-gateway/test/companyStorage.test.ts",
  "backend/services/api-gateway/src/routes/auth.ts",
  "backend/scripts/test-company-storage-isolated.ts",
  "backend/prisma/migrations/migration_lock.toml",
  "backend/prisma/migrations/20260724000000_baseline/migration.sql",
  "backend/prisma/migrations/20260724010000_unique_project_per_tenant_quote/migration.sql",
  "backend/prisma/migrations/20260730010000_quote_pipeline_capacity/migration.sql",
  "backend/prisma/migrations/20260731010000_quote_tenant_integrity/migration.sql",
  "backend/prisma/migrations/20260803010000_quote_pipeline_pilot_protocol/migration.sql",
  "backend/prisma/migrations/20260830010000_procurement_three_way_match/migration.sql",
  "backend/prisma/migrations/20260830020000_procurement_local_import/migration.sql",
  "backend/prisma/migrations/20260831010000_procurement_rollout_governance/migration.sql",
  "backend/prisma/migrations/20260901010000_procurement_runtime_parity_gate/migration.sql",
  "backend/prisma/migrations/20260901020000_procurement_write_rollout/migration.sql",
  "backend/prisma/migrations/20260905010000_procurement_follow_up_orders/migration.sql",
  "backend/prisma/migrations/20260907010000_purchase_order_dispatch_confirmation/migration.sql",
  "backend/prisma/migrations/20260907020000_purchase_order_email_queue/migration.sql",
  "backend/prisma/migrations/20260907030000_delivery_note_governance/migration.sql",
  "backend/prisma/migrations/20260908010000_delivery_acceptance_outcome/migration.sql",
  "backend/prisma/migrations/20260908020000_delivery_reservation_resolution/migration.sql",
  "backend/prisma/migrations/20260908030000_delivery_item_acceptance/migration.sql",
  "backend/prisma/migrations/20260909010000_supplier_invoice_original/migration.sql",
  "backend/prisma/migrations/20260909020000_business_partner_master_data/migration.sql",
  "backend/libs/database/package.json",
  "backend/libs/database/scripts/copy-prisma-client.cjs",
  "backend/libs/messaging/src/index.ts",
  "backend/services/api-gateway/package.json",
  "backend/services/api-gateway/src/middleware/auth.ts",
  "backend/services/api-gateway/src/cors.ts",
  "backend/services/api-gateway/src/index.ts",
  "backend/services/api-gateway/src/readiness.ts",
  "backend/services/api-gateway/src/routes/stripe.ts",
  "backend/services/api-gateway/test/auth.test.ts",
  "backend/services/api-gateway/test/cors.test.ts",
  "backend/services/api-gateway/test/readiness.test.ts",
  "backend/services/billing-service/package.json",
  "backend/services/quote-service/package.json",
  "backend/services/project-service/src/server.ts",
  "backend/services/project-service/src/middleware/organization.ts",
  "backend/services/project-service/src/routes/projects.ts",
  "backend/services/project-service/src/routes/labor.ts",
  "backend/services/project-service/src/domain/projectLabor.ts",
  "backend/services/project-service/src/routes/projectCrud.ts",
  "backend/services/project-service/tsconfig.test.json",
  "backend/services/project-service/src/domain/projectRecord.ts",
  "backend/services/project-service/test/projectCrud.test.ts",
  "backend/services/project-service/test/projectRecord.test.ts",
  "backend/services/project-service/test/agenda.test.ts",
  "backend/scripts/test-project-details-isolated.ts",
  "backend/scripts/rehearse-personal-project-labor.ts",
  "backend/scripts/rehearse-dialog-windows.ts",
  "backend/scripts/rehearse-workspace-ui.ts",
  "backend/scripts/test-local-auth-gateway.ts",
  "backend/scripts/rehearse-auth-session.ts",
  "backend/scripts/rehearse-commercial-chain.ts",
  "backend/scripts/rehearse-commercial-tax-cases.ts",
  "backend/common/src/invoiceEInvoiceDetails.ts",
  "backend/prisma/migrations/20261029010000_invoice_einvoice_details/migration.sql",
  "backend/services/invoice-service/src/domain/invoiceEInvoiceDetails.ts",
  "backend/services/invoice-service/src/routes/invoiceEInvoiceDetails.ts",
  "backend/services/invoice-service/test/invoiceEInvoiceDetails.test.ts",
  "backend/scripts/rehearse-invoice-einvoice-details.ts",
  "backend/scripts/rehearse-invoice-details-pdf.ts",
  "backend/scripts/rehearse-invoice-xml-preview.ts",
  "backend/services/invoice-service/src/domain/invoiceXmlPreview.ts",
  "backend/services/invoice-service/src/domain/invoiceXmlCalculation.ts",
  "backend/services/invoice-service/src/security/invoiceXmlValidator.ts",
  "backend/services/invoice-service/src/routes/invoiceXmlPreview.ts",
  "backend/services/invoice-service/test/invoiceXmlPreview.test.ts",
  "backend/services/invoice-service/src/domain/invoiceXmlArtifact.ts",
  "backend/services/invoice-service/src/domain/invoicePresence.ts",
  "backend/scripts/rehearse-invoice-presence.ts",
  "backend/services/invoice-service/src/routes/invoicePresence.ts",
  "backend/services/quote-service/src/routes/quotePresence.ts",
  "backend/services/quote-service/src/domain/quotePresence.ts",
  "backend/services/quote-service/test/quotePresence.test.ts",
  "backend/scripts/rehearse-quote-presence.ts",
  "backend/prisma/migrations/20261104040000_quote_presence/migration.sql",
  "backend/prisma/migrations/20261105020000_quote_position_presence/migration.sql",
  "backend/prisma/migrations/20261105030000_quote_position_field_presence/migration.sql",
  "backend/services/invoice-service/test/invoicePresence.test.ts",
  "backend/prisma/migrations/20261104020000_invoice_presence/migration.sql",
  "backend/prisma/migrations/20261104030000_invoice_presence_fields/migration.sql",
  "backend/services/invoice-service/test/invoiceXmlArtifact.test.ts",
  "backend/prisma/migrations/20261104010000_invoice_xml_artifact/migration.sql",
  "backend/prisma/migrations/20261106010000_invoice_release/migration.sql",
  "backend/prisma/migrations/20261106020000_released_invoice_email/migration.sql",
  "backend/prisma/migrations/20261106030000_invoice_cancellation_draft/migration.sql",
  "backend/prisma/migrations/20261106040000_invoice_cancellation_approval/migration.sql",
  "backend/prisma/migrations/20261106050000_invoice_cancellation_booking/migration.sql",
  "backend/scripts/rehearse-project-labor.ts",
  "backend/prisma/migrations/20261012010000_project_details/migration.sql",
  "backend/prisma/migrations/20261012020000_project_archive/migration.sql",
  "backend/prisma/migrations/20261014010000_project_team/migration.sql",
  "backend/services/project-service/src/routes/projectTeam.ts",
  "backend/services/project-service/test/projectTeam.test.ts",
  "backend/prisma/migrations/20261014020000_project_tasks/migration.sql",
  "backend/prisma/migrations/20261014030000_project_task_dependencies/migration.sql",
  "backend/prisma/migrations/20261014040000_project_work_calendar/migration.sql",
  "backend/services/project-service/src/domain/projectWorkCalendar.ts",
  "backend/services/project-service/test/projectWorkCalendar.test.ts",
  "backend/prisma/migrations/20261014050000_project_capacity/migration.sql",
  "backend/services/project-service/src/domain/projectCapacity.ts",
  "backend/services/project-service/src/routes/projectCapacity.ts",
  "backend/services/project-service/test/projectCapacity.test.ts",
  "backend/services/project-service/src/domain/projectHours.ts",
  "backend/services/project-service/src/routes/projectHours.ts",
  "backend/services/project-service/test/projectHours.test.ts",
  "backend/prisma/migrations/20261015010000_project_labor_task/migration.sql",
  "backend/services/project-service/src/domain/taskHours.ts",
  "backend/services/project-service/src/routes/taskHours.ts",
  "backend/services/project-service/src/routes/personalLabor.ts",
  "backend/services/project-service/test/laborTask.test.ts",
  "backend/services/project-service/src/domain/projectTask.ts",
  "backend/services/project-service/src/routes/projectTasks.ts",
  "backend/services/project-service/src/routes/projectTaskPresence.ts",
  "backend/scripts/rehearse-project-task-presence.ts",
  "backend/prisma/migrations/20261105010000_project_task_presence/migration.sql",
  "backend/services/project-service/test/projectTasks.test.ts",
  "backend/services/invoice-service/src/server.ts",
  "backend/services/invoice-service/src/middleware/organization.ts",
  "backend/services/invoice-service/src/routes/invoices.ts",
  "backend/services/quote-service/src/domain/quotePipeline.ts",
  "backend/services/quote-service/src/domain/quotePipelineAccess.ts",
  "backend/services/quote-service/src/domain/quotePipelineMigration.ts",
  "backend/services/quote-service/src/domain/quotePipelinePilotProtocol.ts",
  "backend/services/quote-service/src/domain/quoteSafety.ts",
  "backend/services/quote-service/src/middleware/organization.ts",
  "backend/services/quote-service/src/middleware/quotePipelineAccess.ts",
  "backend/services/quote-service/src/routes/quotePipeline.ts",
  "backend/services/quote-service/src/routes/quotes.ts",
  "backend/services/quote-service/src/server.ts",
  "backend/services/quote-service/test/quotePipeline.test.ts",
  "backend/services/quote-service/test/quotePipelineAccess.test.ts",
  "backend/services/quote-service/test/quotePipelineMigration.test.ts",
  "backend/services/quote-service/test/quoteSafety.test.ts",
  "backend/services/procurement-service/package.json",
  "backend/services/procurement-service/tsconfig.json",
  "backend/services/procurement-service/src/server.ts",
  "backend/services/procurement-service/src/domain/procurementAccess.ts",
  "backend/services/procurement-service/src/domain/procurementMasterData.ts",
  "backend/services/procurement-service/src/domain/documentInboxSearch.ts",
  "backend/services/procurement-service/src/domain/documentInboxLinks.ts",
  "backend/services/procurement-service/src/routes/documentInboxLinks.ts",
  "backend/services/procurement-service/src/domain/procurementMigration.ts",
  "backend/services/procurement-service/src/domain/procurementMigrationVerification.ts",
  "backend/services/procurement-service/src/domain/procurementRollout.ts",
  "backend/services/procurement-service/src/domain/threeWayMatch.ts",
  "backend/services/procurement-service/src/domain/supplierInvoiceOriginal.ts",
  "backend/services/procurement-service/src/middleware/context.ts",
  "backend/services/procurement-service/src/routes/procurement.ts",
  "backend/services/procurement-service/test/procurementAccess.test.ts",
  "backend/services/procurement-service/src/domain/purchaseOrderDispatch.ts",
  "backend/services/procurement-service/test/purchaseOrderDispatch.test.ts",
  "backend/services/procurement-service/src/domain/purchaseOrderEmail.ts",
  "backend/services/procurement-service/src/messaging/orderEmailWorker.ts",
  "backend/services/procurement-service/test/purchaseOrderEmail.test.ts",
  "backend/services/procurement-service/test/procurementMasterData.test.ts",
  "backend/services/procurement-service/test/documentInboxSearch.test.ts",
  "backend/services/procurement-service/test/documentInboxLinks.test.ts",
  "backend/services/procurement-service/test/procurementMigration.test.ts",
  "backend/services/procurement-service/test/procurementMigrationVerification.test.ts",
  "backend/services/procurement-service/test/procurementRollout.test.ts",
  "backend/services/procurement-service/test/schemaContract.test.ts",
  "backend/services/procurement-service/test/supplierInvoiceOriginal.test.ts",
  "backend/services/procurement-service/test/threeWayMatch.test.ts",
  "backend/services/delivery-service/package.json",
  "backend/services/delivery-service/tsconfig.json",
  "backend/services/delivery-service/src/server.ts",
  "backend/services/delivery-service/src/domain/deliveryNotePdf.ts",
  "backend/services/delivery-service/src/middleware/organization.ts",
  "backend/services/delivery-service/src/routes/deliveryNotes.ts",
  "backend/services/delivery-service/src/repositories/deliveryNoteRepository.ts",
  "backend/services/delivery-service/test/deliveryAccess.test.ts",
  "backend/services/delivery-service/test/deliveryNotePdf.test.ts",
  "backend/services/delivery-service/test/schemaContract.test.ts",
  "docs/backend-database.md",
  "docs/QUOTE_PIPELINE_CAPACITY_ROADMAP.md",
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
  "src/components/EmailSystemSettings.tsx",
  "src/components/FilterPresetManager.tsx",
  "src/components/landing/useIndexPageState.ts",
  "src/components/landing/useLandingPageState.ts",
  "src/components/onboarding/OnboardingWizard.tsx",
  "src/components/ProjectFilterBar.tsx",
  "src/components/realtime/useRealtimeDemoPageState.ts",
  "src/components/RecurrenceEditDialog.tsx",
]);

const changesetDocPath = path.join(
  process.cwd(),
  "docs/COMMIT_GROUPING_v0.0.1.md",
);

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
    fail(
      "could not find planned changeset section in docs/COMMIT_GROUPING_v0.0.1.md",
    );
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
      fail(
        `allowed file is missing from docs/COMMIT_GROUPING_v0.0.1.md: ${filePath}`,
      );
    }
  }

  for (const filePath of documentedFiles) {
    if (!allowedFiles.has(filePath)) {
      fail(`documented file is missing from beta changeset guard: ${filePath}`);
    }
  }
}

function validateBackendAllowlist() {
  if (!fs.existsSync(changesetDocPath)) {
    fail("commit grouping document is missing");
    return;
  }

  const content = fs.readFileSync(changesetDocPath, "utf8");
  for (const filePath of backendSecurityFiles) {
    if (!content.includes(`- \`${filePath}\``)) {
      fail(`backend allowlist file is missing from commit grouping document: ${filePath}`);
    }
    if (allowedFiles.has(filePath)) {
      fail(`file must not belong to both beta and backend changesets: ${filePath}`);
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
  const output = gitRaw([
    "status",
    "--porcelain=v1",
    "-z",
    "--untracked-files=all",
  ]);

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
  if (/^tmp\//.test(filePath)) {
    return "local-artifact";
  }

  if (
    /^backend\//.test(filePath) ||
    filePath === ".github/workflows/backend-security.yml" ||
    filePath === "docs/backend-database.md"
  ) {
    return "backend-security";
  }

  if (
    /^src\/domain\/(calculationProfile|tenderPdfVector|tenderPlanAutoProposal|tenderPlanQuantityProposal)(\.test)?\.ts$/.test(
      filePath,
    )
  ) {
    return "lv-calculation";
  }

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

  if (
    /^src\/components\/(auth|calendar|customer|dashboard|documents|order-confirmation|organization|project|quote|settings|status)\//.test(
      filePath,
    )
  ) {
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

  if (
    /^src\/pages\/(AI|Realtime|Admin|Analytics|Chat|Team|Teams|Suppliers|Resources|FieldWorker|Procurement|Billing|Database|Documentation)/.test(
      filePath,
    )
  ) {
    return "legacy-page";
  }

  if (
    /^src\/components\/(admin|ai|analytics|billing|chat|cloud|database|diagnostics|documentation|field|finance|supplier|team)\//.test(
      filePath,
    )
  ) {
    return "legacy-component";
  }

  if (
    /^src\/components\/(dialogs|invoice|financial|procurement|resources|revisions|templates|time|mobile|export|import|integrations)\//.test(
      filePath,
    )
  ) {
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

  if (
    /^src\/services\//.test(filePath) ||
    /^src\/lib\//.test(filePath)
  ) {
    return "cloud-service-quarantine";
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

  process.stdout.write(
    `[beta-changeset] foreign dirty files: ${foreignFiles.length}\n`,
  );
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

function reportWorktreeSummary(entries) {
  const relevantEntries = entries.filter(
    ({ filePath }) => !isBlockedPath(filePath),
  );
  const betaEntries = relevantEntries.filter(({ filePath }) =>
    allowedFiles.has(filePath),
  );
  const foreignEntries = relevantEntries.filter(
    ({ filePath }) => !allowedFiles.has(filePath),
  );
  const categoryCounts = new Map();

  for (const { filePath } of foreignEntries) {
    const category = getCategory(filePath);
    categoryCounts.set(category, (categoryCounts.get(category) || 0) + 1);
  }

  process.stdout.write(
    `[beta-changeset] worktree=${relevantEntries.length} beta=${betaEntries.length} foreign=${foreignEntries.length} staged=${getStagedEntries().length}\n`,
  );
  for (const [category, count] of Array.from(categoryCounts.entries()).sort()) {
    process.stdout.write(`[beta-changeset] ${category}=${count}\n`);
  }
}

function getBetaImportClosure() {
  const configPath = path.join(process.cwd(), "tsconfig.app.json");
  const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
  if (configFile.error) {
    throw new Error(
      ts.flattenDiagnosticMessageText(configFile.error.messageText, "\n"),
    );
  }

  const parsedConfig = ts.parseJsonConfigFileContent(
    configFile.config,
    ts.sys,
    process.cwd(),
  );
  const workspaceRoot = path.resolve(process.cwd());
  const sourceRoot = path.join(workspaceRoot, "src");
  const pending = [path.join(sourceRoot, "main.tsx")];
  const visited = new Set();

  while (pending.length > 0) {
    const absolutePath = path.resolve(pending.pop());
    if (visited.has(absolutePath) || !fs.existsSync(absolutePath)) {
      continue;
    }
    visited.add(absolutePath);

    const source = fs.readFileSync(absolutePath, "utf8");
    const imports = ts.preProcessFile(source, true, true).importedFiles;
    for (const importedFile of imports) {
      const resolved = ts.resolveModuleName(
        importedFile.fileName,
        absolutePath,
        parsedConfig.options,
        ts.sys,
      ).resolvedModule;
      if (!resolved || resolved.isExternalLibraryImport) {
        continue;
      }

      const resolvedPath = path.resolve(resolved.resolvedFileName);
      if (
        resolvedPath === sourceRoot ||
        resolvedPath.startsWith(`${sourceRoot}${path.sep}`)
      ) {
        pending.push(resolvedPath);
      }
    }
  }

  return new Set(
    Array.from(visited).map((filePath) =>
      normalizePath(path.relative(workspaceRoot, filePath)),
    ),
  );
}

function checkImportClosure(entries) {
  const closure = getBetaImportClosure();
  const reachableForeign = findUnmappedReachable(entries, closure, allowedFiles, isBlockedPath);

  if (reachableForeign.length > 0) {
    for (const { filePath } of reachableForeign) {
      process.stderr.write(
        `[beta-changeset] ERROR: reachable dirty file is missing from beta allowlist: ${filePath}\n`,
      );
    }
    process.exitCode = 1;
    return;
  }

  process.stdout.write(
    `[beta-changeset] OK: ${closure.size} source file(s) in beta import closure; no reachable dirty file is outside the allowlist\n`,
  );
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
      fail(
        `${noun} file is outside the documented beta changeset: ${filePath}`,
      );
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
    execFileSync(
      "git",
      ["diff", "--cached", "--check", "--", ...allowedFileList],
      {
        stdio: "inherit",
      },
    );
  } catch (error) {
    process.exit(error.status || 1);
  }

  process.stdout.write(
    "[beta-changeset] OK: documented beta changeset diff is clean\n",
  );
}

function checkBackendDiff() {
  const backendFileList = Array.from(backendSecurityFiles).sort();

  try {
    execFileSync("git", ["diff", "--check", "--", ...backendFileList], {
      stdio: "inherit",
    });
    execFileSync(
      "git",
      ["diff", "--cached", "--check", "--", ...backendFileList],
      { stdio: "inherit" },
    );
  } catch (error) {
    process.exit(error.status || 1);
  }

  process.stdout.write(
    "[backend-changeset] OK: documented backend security diff is clean\n",
  );
}

function validateBackendEntries(entries, noun) {
  let allowedCount = 0;

  for (const entry of entries) {
    const filePath = typeof entry === "string" ? entry : entry.filePath;
    if (!backendSecurityFiles.has(filePath)) {
      fail(`${noun} file is outside the backend security changeset: ${filePath}`);
      continue;
    }
    allowedCount += 1;
  }

  return allowedCount;
}

// Extend ownership only from the separately reviewed, exact product inventory.
// Do not derive permissions from the current import graph or dirty file list.
try {
  const rootDir = process.cwd();
  const testFiles = readBetaTestPlan(rootDir, require(path.join(rootDir, "jest.config.cjs")))
    .map(file => normalizePath(path.relative(rootDir, file)));
  const productScope = validateProductScope({ rootDir, baseFiles: allowedFiles, backendFiles: backendSecurityFiles, testFiles });
  for (const file of [...productScope.files, ...productScope.tests]) allowedFiles.add(file);
} catch (error) {
  fail(`invalid product scope: ${error.message}`);
}

validateDocumentedAllowlist();
validateBackendAllowlist();

if (shouldCheckBackendDiff) {
  if (process.exitCode) {
    process.exit(process.exitCode);
  }

  checkBackendDiff();
  process.exit(0);
}

if (shouldListBackendWorktree) {
  if (process.exitCode) {
    process.exit(process.exitCode);
  }

  const backendDirtyFiles = getWorktreeFiles().filter((filePath) =>
    backendSecurityFiles.has(filePath),
  );
  process.stdout.write(`${backendDirtyFiles.join("\n")}\n`);
  process.stderr.write(
    `[backend-changeset] OK: listed ${backendDirtyFiles.length} dirty backend security file(s)\n`,
  );
  process.exit(0);
}

if (shouldCheckBackendStaged) {
  if (process.exitCode) {
    process.exit(process.exitCode);
  }

  const stagedEntries = getStagedEntries();
  if (stagedEntries.length === 0) {
    process.stdout.write(
      "[backend-changeset] OK: no staged files to validate\n",
    );
    process.exit(0);
  }

  const allowedCount = validateBackendEntries(stagedEntries, "staged");
  if (process.exitCode) {
    process.exit(process.exitCode);
  }
  process.stdout.write(
    `[backend-changeset] OK: ${allowedCount} staged backend security file(s) match the documented changeset\n`,
  );
  process.exit(0);
}

if (shouldCheckAllowedDiff) {
  if (process.exitCode) {
    process.exit(process.exitCode);
  }

  checkAllowedDiff();
  process.exit(0);
}

const filesToCheck =
  shouldCheckWorktree ||
  shouldListAllowedWorktree ||
  shouldReportForeignWorktree ||
  shouldReportWorktreeSummary ||
  shouldCheckImportClosure
    ? getWorktreeFiles()
    : getStagedEntries();
const noun =
  shouldCheckWorktree || shouldListAllowedWorktree ? "dirty" : "staged";

if (shouldReportForeignWorktree) {
  if (process.exitCode) {
    process.exit(process.exitCode);
  }

  reportForeignWorktree(getWorktreeEntries());
  process.exit(0);
}

if (shouldReportWorktreeSummary) {
  if (process.exitCode) {
    process.exit(process.exitCode);
  }

  reportWorktreeSummary(getWorktreeEntries());
  process.exit(0);
}

if (shouldCheckImportClosure) {
  if (process.exitCode) {
    process.exit(process.exitCode);
  }

  checkImportClosure(getWorktreeEntries());
  process.exit(process.exitCode || 0);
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
