#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const { readBetaTestPlan } = require("./run-beta-tests.cjs");

const rootDir = process.cwd();
const sourceDir = path.join(rootDir, "src");

const expectedBetaTests = [
  "src/app-capabilities.test.ts",
  "src/beta-smoke.test.ts",
  "src/electron-audit-anchor.test.ts",
  "src/electron-security.test.ts",
  "src/einvoice-validator.test.ts",
  "src/services/accessibilityService.test.ts",
  "src/components/invoice/InvoiceEmailDialog.test.tsx",
  "src/components/invoice/WorkSheetBoard.test.tsx",
  "src/components/invoice/DocumentDialog.test.tsx",
  "src/components/ui/dialog-window.test.tsx",
  "src/components/dialogs/InvoiceGenerationDialog.test.tsx",
  "src/services/api/invoiceWorkflowApi.test.ts",
  "src/domain/invoiceCreationTotals.test.ts",
  "src/components/ui/workspace-ui.test.tsx",
  "src/components/business-partner/CentralCompanyData.test.tsx",
  "src/components/operations/DocumentInboxPanel.test.tsx",
  "src/components/operations/useDocumentInboxSearch.test.tsx",
  "src/components/operations/DocumentInboxLinksDialog.test.tsx",
  "src/services/api/documentInboxLinks.api.test.ts",
  "src/services/api/documentInboxSearch.api.test.ts",
  "src/domain/dialogWindowGeometry.test.ts",
  "src/domain/dialogDraftFields.test.ts",
  "src/components/invoice/InvoicePaymentsDialog.test.tsx",
  "src/components/invoice/InvoiceEInvoiceDetailsDialog.test.tsx",
  "src/components/invoice/InvoiceXmlPreviewPanel.test.tsx",
  "src/services/api/invoiceXmlPreview.api.test.ts",
  "src/services/api/invoicePresence.api.test.ts",
  "src/components/invoice/InvoicePresence.test.tsx",
  "src/components/quote/QuotePresence.test.tsx",
  "src/services/api/quotePresence.api.test.ts",
  "src/services/api/invoiceEInvoiceDetails.api.test.ts",
  "src/services/api/invoicePaymentsApi.test.ts",
  "src/services/api/bankStatementApi.test.ts",
  "src/services/api/supplierBankReviewApi.test.ts",
  "src/services/api/bankCsvProfileApi.test.ts",
  "src/components/invoice/BankCsvProfiles.test.tsx",
  "src/services/api/bankPaymentMatchApi.test.ts",
  "src/components/invoice/BankPaymentMatchDialog.test.tsx",
  "src/components/invoice/BankReceiptCreatePanel.test.tsx",
  "src/components/invoice/BankStatementImportDialog.test.tsx",
  "src/pages/CentralInvoices.test.tsx",
  "src/pages/CentralManagement.test.tsx",
  "src/pages/LoginPage.test.tsx",
  "src/components/auth/ProductAccountPages.test.tsx",
  "src/components/onboarding/FirstLoginSetup.test.tsx",
  "src/components/settings/TenantBrandingCard.test.tsx",
  "src/components/settings/CompanyProfileDialog.test.tsx",
  "src/domain/companyProfileDetails.test.ts",
  "src/serviceWorkerProfileCache.test.ts",
  "src/services/apiClient.session.test.ts",
  "src/contexts/AuthContext.session.test.tsx",
  "src/contexts/AccountWorkspace.test.tsx",
  "src/domain/authSessionBoundary.test.ts",
  "src/components/settings/LetterheadPicker.test.tsx",
  "src/components/settings/PdfLetterheadToggle.test.tsx",
  "src/domain/letterheadImport.test.ts",
  "src/services/api/documentTemplates.api.test.ts",
  "src/services/api/organizationProfile.api.test.ts",
  "src/services/api/companyStorage.api.test.ts",
  "src/components/modules/CentralWorkspacePage.test.tsx",
  "src/components/dashboard/PersonalAgenda.test.tsx",
  "src/components/dashboard/PersonalDashboardPanel.test.tsx",
  "src/components/search-form.test.tsx",
  "src/services/updateDraftGuard.test.tsx",
  "src/components/DraftRecoveryBanner.test.tsx",
  "src/domain/quoteCalculationArchive.test.ts",
  "src/services/api/personalAgenda.api.test.ts",
  "src/services/api/managementReportApi.test.ts",
  "src/services/api/projectCosts.api.test.ts",
  "src/services/api/projectLabor.api.test.ts",
  "src/components/project/CentralProjectLaborView.test.tsx",
  "src/components/project/PersonalProjectLabor.test.tsx",
  "src/services/api/personalLabor.api.test.ts",
  "src/components/project/CentralProjectTeam.test.tsx",
  "src/components/project/CentralProjectTasks.test.tsx",
  "src/components/project/CentralProjectDrawings.test.tsx",
  "src/components/project/ProjectArchivePanel.test.tsx",
  "src/components/quote/CentralQuoteProjectDialog.test.tsx",
  "src/components/project/SiteMonitorDialog.test.tsx",
  "src/components/project/CentralProjectCapacity.test.tsx",
  "src/components/project/CentralProjectHours.test.tsx",
  "src/services/api/projectHours.api.test.ts",
  "src/components/project/CentralTaskHours.test.tsx",
  "src/services/api/taskHours.api.test.ts",
  "src/services/api/projectCapacity.api.test.ts",
  "src/services/api/projectTasks.api.test.ts",
  "src/components/project/CentralProjectCostView.test.tsx",
  "src/components/project/CentralProjectSollIstView.test.tsx",
  "src/components/project/CentralProjectCostPlan.test.tsx",
  "src/components/project/CentralProjectAdjustmentView.test.tsx",
  "src/pages/Projects.costs.test.tsx",
  "src/components/project/ProjectOverviewCard.test.tsx",
  "src/hooks/__tests__/useProjects.api.test.tsx",
  "src/services/projectService.test.ts",
  "src/services/api/projects.api.test.ts",
  "src/components/project/ProjectCreation.test.tsx",
  "src/components/ui/signature-pad.test.tsx",
  "src/components/dialogs/OrderConfirmationDialog.test.tsx",
  "src/components/order-confirmation/customerOrderConfirmation.test.tsx",
  "src/components/order-confirmation/OrderAdvanceReceiptPreview.test.tsx",
  "src/components/operations/ProcurementMigrationPilot.test.tsx",
  "src/components/operations/DocumentInboxReprocessDialog.test.tsx",
  "src/components/operations/DocumentInboxExtractionDialog.test.tsx",
  "src/components/operations/DeliveryNoteReviewDialog.test.tsx",
  "src/components/operations/DeliveryNoteAllocation.test.tsx",
  "src/components/operations/ServerGoodsReceiptDialog.test.tsx",
  "src/components/operations/ServerDeliveryNotesPanel.test.tsx",
  "src/components/operations/ServerSupplierInvoiceDialog.test.tsx",
  "src/components/operations/ServerPurchaseOrderDialog.test.tsx",
  "src/components/operations/ServerMasterDataDialog.test.tsx",
  "src/domain/businessPartnerSignature.test.ts",
  "src/components/operations/ServerMasterDataHistory.test.tsx",
  "src/components/operations/ServerInvoiceReviewDialog.test.tsx",
  "src/components/operations/ServerInvoiceRejectDialog.test.tsx",
  "src/components/operations/ServerInvoiceHistoryDialog.test.tsx",
  "src/components/operations/ServerOrderRejectDialog.test.tsx",
  "src/components/operations/ServerOrderCancelDialog.test.tsx",
  "src/components/operations/ServerOrderHistoryDialog.test.tsx",
  "src/components/operations/ServerOrderExpectedDateDialog.test.tsx",
  "src/components/operations/ServerOrderCommercialAmendmentDialog.test.tsx",
  "src/components/operations/ServerFollowUpOrderDialog.test.tsx",
  "src/components/operations/ServerOrderDispatchDialog.test.tsx",
  "src/components/operations/ServerOrderEmailDialog.test.tsx",
  "src/components/operations/ServerOrderConfirmationDialog.test.tsx",
  "src/components/operations/OrderDocumentReviewDialog.test.tsx",
  "src/components/operations/SupplierDeliveryOverview.test.tsx",
  "src/domain/supplierDeliveryOverview.test.ts",
  "src/components/quote/excelCalculationWorkflow.test.ts",
  "src/components/quote/companyTemplateQuoteItem.test.ts",
  "src/components/position-catalog/positionCatalogForm.test.ts",
  "src/components/position-catalog/PositionCatalogPanel.test.tsx",
  "src/components/position-catalog/WageAndRecipeCatalogPanel.test.tsx",
  "src/components/position-catalog/CompanyPositionPicker.test.tsx",
  "src/components/forms/EnhancedQuoteCreation.test.tsx",
  "src/components/quote/QuoteDraftEditDialog.test.tsx",
  "src/components/quote/QuoteRevisionDialog.test.tsx",
  "src/components/quote/QuoteRevisionComparisonDialog.test.tsx",
  "src/domain/quoteRevisionComparison.test.ts",
  "src/domain/quoteDraft.test.ts",
  "src/components/quote/useQuotesPageState.test.tsx",
  "src/components/quote/QuoteOverviewCard.test.tsx",
  "src/services/api/quotes.api.test.ts",
  "src/components/settings/DocumentTemplateSettings.test.tsx",
  "src/domain/calculationProfile.test.ts",
  "src/domain/authSecurity.test.ts",
  "src/services/__tests__/invoiceGenerationService.test.ts",
  "src/domain/companyArchive.test.ts",
  "src/domain/companyArchiveCommercial.test.ts",
  "src/domain/companyArchiveContent.test.ts",
  "src/domain/companyArchivePositionMapping.test.ts",
  "src/domain/companyArchiveReviewRepository.test.ts",
  "src/domain/companyArchiveZip.test.ts",
  "src/domain/localStorageWorkspaceRepository.test.ts",
  "src/domain/localPdfExport.test.ts",
  "src/domain/invoicePdf.test.ts",
  "src/domain/orderBillingSchedule.test.ts",
  "src/domain/calculationRecipes.test.ts",
  "src/domain/siteMonitor.test.ts",
  "src/domain/quotePdf.test.ts",
  "src/domain/operations.test.ts",
  "src/domain/deliveryNotePdf.test.ts",
  "src/domain/purchaseOrderPdf.test.ts",
  "src/domain/operationsWorkspace.test.ts",
  "src/domain/procurementMigration.test.ts",
  "src/domain/procurementMigrationRehearsal.test.ts",
  "src/domain/procurementRuntime.test.ts",
  "src/domain/lineItems.test.ts",
  "src/domain/tenderLv.test.ts",
  "src/domain/tenderPositionFilter.test.ts",
  "src/domain/tenderPlanQuantity.test.ts",
  "src/domain/tenderPlanGeometry.test.ts",
  "src/domain/tenderPlanReview.test.ts",
  "src/domain/tenderCalculation.test.ts",
  "src/domain/tenderLearning.test.ts",
  "src/domain/tenderAutomaticCalculation.test.ts",
  "src/domain/actualCostLearning.test.ts",
  "src/domain/calculationAssistantDraft.test.ts",
  "src/domain/calculationDictation.test.ts",
  "src/domain/calculationTenderImport.test.ts",
  "src/domain/model3dMeasurement.test.ts",
  "src/components/quote/CentralCalculationAssistant.test.tsx",
  "src/components/quote/TenderAutomaticCalculationPanel.test.tsx",
  "src/domain/tenderImportSession.test.ts",
  "src/domain/tenderQuoteDraft.test.ts",
  "src/domain/tenderPdfImport.test.ts",
  "src/domain/tenderGaebImport.test.ts",
  "src/domain/tenderTabularImport.test.ts",
  "src/domain/tenderReviewExport.test.ts",
  "src/domain/invoiceConditions.test.ts",
  "src/domain/invoiceAuditConsistency.test.ts",
  "src/domain/auditedWorkspaceTransaction.test.ts",
  "src/domain/localStorageTransaction.test.ts",
  "src/domain/quoteConditions.test.ts",
  "src/domain/quotePipelineDiagnostics.test.ts",
  "src/domain/quotePipeline.test.ts",
    "src/domain/quotePipelineMigration.test.ts",
    "src/domain/quotePipelineRehearsal.test.ts",
    "src/domain/quotePipelineRollout.test.ts",
    "src/domain/quotePipelineShadow.test.ts",
    "src/domain/quotePipelineServer.test.ts",
    "src/domain/quoteProjectConversion.test.ts",
    "src/domain/projectPlanning.test.ts",
    "src/domain/projectAssignment.test.ts",
    "src/domain/projectActuals.test.ts",
    "src/domain/projectDirectCosts.test.ts",
    "src/domain/projectCostControlling.test.ts",
    "src/domain/projectProcurementControlling.test.ts",
    "src/domain/projectBillingControlling.test.ts",
    "src/domain/workforceCapacity.test.ts",
    "src/domain/projectRisk.test.ts",
    "src/domain/steeringDashboard.test.ts",
    "src/domain/documents.test.ts",
  "src/domain/eInvoiceBackup.test.ts",
  "src/domain/eInvoiceReadiness.test.ts",
  "src/domain/eInvoiceUbl.test.ts",
  "src/domain/executiveDashboard.test.ts",
  "src/domain/postalAddress.test.ts",
  "src/domain/appointments.test.ts",
  "src/domain/bankMatching.test.ts",
  "src/domain/bankTransactions.test.ts",
  "src/domain/relationships.test.ts",
  "src/domain/workspaceEntityRepository.test.ts",
];

function toPosix(filePath) {
  return filePath.replace(/\\/g, "/");
}

function toRelative(filePath) {
  return toPosix(path.relative(rootDir, filePath));
}

function listFiles(directory) {
  if (!fs.existsSync(directory)) {
    return [];
  }

  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      return listFiles(fullPath);
    }

    return [fullPath];
  });
}

function normalizeTestMatch(value) {
  return value.replace("<rootDir>/", "").replace(/\\/g, "/");
}

const allTestFiles = listFiles(sourceDir)
  .map(toRelative)
  .filter(
    (filePath) =>
      /(^|\/)__tests__\/.*\.(test|spec)\.(ts|tsx|js|jsx)$/.test(filePath) ||
      /\.(test|spec)\.(ts|tsx|js|jsx)$/.test(filePath),
  )
  .sort();

const jestConfig = require(path.join(rootDir, "jest.config.cjs"));
const configuredBetaTests = (jestConfig.testMatch || [])
  .map(normalizeTestMatch)
  .sort();
const expectedSorted = [...expectedBetaTests].sort();

let hasError = false;

function fail(message) {
  hasError = true;
  process.stderr.write(`[test-inventory] ERROR: ${message}\n`);
}

if (configuredBetaTests.join("\n") !== expectedSorted.join("\n")) {
  fail(
    `jest.config.cjs beta testMatch changed. Expected ${expectedSorted.join(", ")}, got ${configuredBetaTests.join(", ")}`,
  );
}

for (const testPath of expectedBetaTests) {
  if (!allTestFiles.includes(testPath)) {
    fail(`configured beta test file is missing: ${testPath}`);
  }
}

try {
  readBetaTestPlan(rootDir, jestConfig);
} catch (error) {
  fail(`explicit beta test plan is invalid: ${error.message}`);
}

const legacyTestFiles = allTestFiles.filter(
  (filePath) => !expectedBetaTests.includes(filePath),
);

if (hasError) {
  process.exit(1);
}

process.stdout.write(
  `[test-inventory] OK: ${expectedBetaTests.length} declared, readable beta test file(s), ${legacyTestFiles.length} legacy/full-suite test file(s) kept outside npm run test; npm test verifies actual execution\n`,
);
