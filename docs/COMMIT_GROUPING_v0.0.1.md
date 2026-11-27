# Historischer Commit-Gruppierungsplan


Diese Datei behaelt ihren historischen Namen `COMMIT_GROUPING_v0.0.1.md`.
Die exakte Liste im Abschnitt "Geplanter Umfang" wird weiterhin vom
Changeset-Guard geprueft. Aeltere Statusangaben sind historische Evidenz,
keine aktuelle Versandfreigabe. Das Beta-Ziel ist `0.0.2-beta.17`.

Aktuelle Einstiege sind die [Dokumentationsuebersicht](README.md), der
[Produktumfang](BETA_PRODUCT_SCOPE.md) und der [Pruefstand](BETA_TEST_GATE.md).
Die folgenden Fortschreibungen enthalten auch historische Zahlen. Nur die
exakte Dateizuordnung unter "Geplanter Umfang" ist die hier weiterhin
automatisiert verwendete Arbeitsgrundlage.

`docs/RELEASE_v0.0.1_CHECKLIST.md` bleibt nur als historisch benannte lokale
Beta-Checkliste erhalten.

## Aktueller Beta-Changeset

Ergaenzung 27.10.2026, Firmen-Onboarding: vorhandener Profilparser akzeptiert
zulaessige eingebettete Logos auch oberhalb der allgemeinen Textgrenze.
Vier direkte Parserfaelle; keine neue Route oder Migration, kein Deployment:

- `backend/services/invoice-service/src/domain/organizationProfile.ts`
- `backend/services/invoice-service/test/organizationProfile.test.ts`

Ergaenzung 18.10.2026, serverseitige Rechnungsanlage-Idempotenz (noch keine
Deploymentfreigabe, kein automatisches Staging):

- `backend/services/invoice-service/src/domain/invoiceCreation.ts`
- `backend/services/invoice-service/test/invoiceCreation.test.ts`
- `backend/scripts/rehearse-invoice-creation.ts`
- `backend/prisma/migrations/20261018010000_invoice_creation_idempotency/migration.sql`
- `backend/prisma/migrations/20261019010000_invoice_calculation_v1/migration.sql`
- `backend/common/src/invoiceCalculation.ts`
- `backend/services/invoice-service/src/domain/invoiceCalculation.ts`
- `backend/services/invoice-service/src/domain/invoiceEInvoicePreflight.ts`
- `backend/services/invoice-service/test/invoiceEInvoicePreflight.test.ts`
- `backend/services/invoice-service/test/invoiceCalculation.test.ts`

Der Kandidatenumfang enthaelt die bisherige lokale Desktop-Basis und die
einzeln zugeordneten gemeinsamen Web-/Desktop- und zentralen Fachfunktionen.
Die [Produktzuordnung vom 16.10.2026](BETA_PRODUCT_SCOPE.md) nennt elf Bereiche,
143 zusaetzliche Quelldateien, 107 unterschiedliche
Testbelege und ausdrueckliche Pruefluecken einschliesslich Firmen-Onboarding.
Die exakte Liste unten ist keine Versand-, Backend- oder
Mandantenfreigabe. Unabhaengige Dirty-Dateien bleiben ausserhalb des Plans.

Historischer Stand 10.07.2026 (nicht die heutige Abnahme):

- `npm run changeset:beta:list` listet 107 dokumentierte Beta-Dateien.
- `npm run changeset:beta:worktree` meldet weiterhin fremde/unabhaengige Dirty-
  Dateien ausserhalb dieses Changesets; diese bleiben unberuehrt.
- `npm run quality:desktop-beta:installer` laeuft nach dem konservativen
  Security-Override, Desktop-/Build-Update, den Backup-/Restore-Haertungen und
  dem lokalen Installer-Smoke gruen.
- Der GitHub-Haupt-CI-Workflow prueft jetzt denselben Beta-Scope-,
  Artefakt-Hygiene-, Changeset-, Security- und Test-Inventar-Rahmen wie das
  lokale Beta-Gate, bevor Build, Bundle-Check und Playwright-Smoke laufen.
- Aktuelles lokales Installer-Artefakt:
  `120014740` Bytes,
  SHA256 `1F1FE43DDBAB787A260840FEFC9B4D96529A8EDB19D9B3E9E95496E72DEB80A0`,
  Release-Date `2026-07-08T13:29:44.664Z`.

Dokumentationsordnung 28.10.2026: Die zehn frueheren Leitfaeden im Projektstamm
sind unter `docs/archive/legacy-root/` mit vollstaendig erhaltenem Text archiviert.
Die alten Rootpfade in der Liste unten bilden die entfernten Dateien bzw. den
beibehaltenen Deployment-Hinweis ab. `docs/README.md` ist der neue Einstieg;
Anwendungsfunktionen und Installer wurden dadurch nicht geaendert.

Geplanter Umfang vor einem expliziten `committen`:

## Ergänzte Quellzuordnung vom 27.11.2026

Diese konkreten Quellen und Testbelege ergänzen die bereits vorhandenen
Planungs-, Archiv-, Kosten-, Zeichnungs-, Dashboard- und Entwurfsfunktionen.
Die maschinenlesbare Zuordnung nennt deren getrennte Prüfgrenzen. Aufnahme in
den Kandidaten ist keine Produktiv-, Finanz- oder Installerfreigabe.

- `src/pages/CentralProjectPlan.tsx`
- `src/services/api/companyStorage.api.ts`
- `e2e/company-storage.spec.ts`
- `src/services/api/companyStorage.api.test.ts`
- `src/components/ui/password-visibility-toggle.tsx`
- `src/pages/CentralWeekPlan.tsx`
- `src/components/project/PlanWindowButton.tsx`
- `src/services/api/companyWeekPlan.api.ts`
- `src/components/project/ProjectSurfaceWork.tsx`
- `src/components/project/ProjectSectionLogistics.tsx`
- `src/services/api/projectSurfaceWork.api.ts`
- `src/services/api/projectSectionLogistics.api.ts`
- `src/components/project/ProjectArchivePanel.tsx`
- `src/components/project/CentralProjectSollIstView.tsx`
- `src/components/project/CentralProjectCostPlan.tsx`
- `src/components/project/CentralProjectAdjustmentView.tsx`
- `src/components/project/CentralProjectDrawings.tsx`
- `src/services/api/projectDrawings.api.ts`
- `src/services/api/projectCostPlan.api.ts`
- `src/services/api/projectCostAdjustments.api.ts`
- `src/domain/quoteCalculationArchive.ts`
- `src/services/quoteCalculationArchive.ts`
- `src/hooks/useCalculationArchive.ts`
- `src/components/order-confirmation/OrderAdvanceReceiptPreview.tsx`
- `src/components/quote/CentralQuoteProjectDialog.tsx`
- `src/components/dashboard/PersonalDashboardPanel.tsx`
- `src/services/api/dashboardPreferences.api.ts`
- `src/services/api/sidebarSearch.api.ts`
- `src/services/updateDraftGuard.ts`
- `src/components/UpdateRestartGuardDialog.tsx`
- `src/components/DraftRecoveryBanner.tsx`
- `src/components/project/ProjectArchivePanel.test.tsx`
- `src/components/project/CentralProjectSollIstView.test.tsx`
- `src/components/project/CentralProjectCostPlan.test.tsx`
- `src/components/project/CentralProjectAdjustmentView.test.tsx`
- `src/components/project/CentralProjectDrawings.test.tsx`
- `src/domain/quoteCalculationArchive.test.ts`
- `src/components/order-confirmation/OrderAdvanceReceiptPreview.test.tsx`
- `src/components/quote/CentralQuoteProjectDialog.test.tsx`
- `src/components/dashboard/PersonalDashboardPanel.test.tsx`
- `src/components/search-form.test.tsx`
- `src/services/updateDraftGuard.test.tsx`
- `src/components/DraftRecoveryBanner.test.tsx`

- `README.md`
- `docs/README.md`
- `docs/backend-messaging.md`
- `docs/backend-implementation-roadmap.md`
- `docs/backend-schema-and-events.md`
- `docs/frontend-integration-phasing.md`
- `docs/frontend-migration-plan.md`
- `docs/workflow-api-spec.md`
- `docs/workflow-architecture.md`
- `docs/roadmaps/notification-system-roadmap.md`
- `docs/smoke-tests/notification-settings-smoke.md`
- `docs/RELEASE_RENDERER_CHECK.md`
- `docs/CLOUDFLARE_STAGING_BESTAND.md`
- `docs/WINDOWS_LOCAL_BETA_ABNAHME_2026-10-05.md`
- `DEPLOYMENT_GUIDE.md`
- `ENVIRONMENT_CONFIG.md`
- `TESTING_README.md`
- `TESTING_SUMMARY.md`
- `TEST_COVERAGE_SUMMARY.md`
- `FILTERING_TESTING_GUIDE.md`
- `VALIDATION_CHECKLIST.md`
- `ENHANCED_REPORTING.md`
- `DELIVERY_NOTE_FEATURE.md`
- `drag-and-drop-implementation-summary.md`
- `docs/archive/legacy-root/DEPLOYMENT_GUIDE.md`
- `docs/archive/legacy-root/ENVIRONMENT_CONFIG.md`
- `docs/archive/legacy-root/TESTING_README.md`
- `docs/archive/legacy-root/TESTING_SUMMARY.md`
- `docs/archive/legacy-root/TEST_COVERAGE_SUMMARY.md`
- `docs/archive/legacy-root/FILTERING_TESTING_GUIDE.md`
- `docs/archive/legacy-root/VALIDATION_CHECKLIST.md`
- `docs/archive/legacy-root/ENHANCED_REPORTING.md`
- `docs/archive/legacy-root/DELIVERY_NOTE_FEATURE.md`
- `docs/archive/legacy-root/drag-and-drop-implementation-summary.md`
- `docs/MARKTREIFE_BESTANDSAUDIT.md`
- `.gitignore`
- `.gitattributes`
- `.env.production.example`
- `.github/workflows/ci-cd.yml`
- `.github/workflows/desktop-release.yml`
- `.github/workflows/security.yml`
- `electron/main.cjs`
- `electron/einvoice-validator.cjs`
- `electron/preload.cjs`
- `electron/security.cjs`
- `electron/audit-anchor.cjs`
- `electron/resources/einvoice-validator/manifest.json`
- `jest.config.cjs`
- `package.json`
- `package-lock.json`
- `playwright.config.ts`
- `playwright.planning.config.ts`
- `playwright.session-cache.config.ts`
- `e2e/session-cache.spec.ts`
- `playwright.workspace-isolation.config.ts`
- `e2e/workspace-isolation.spec.ts`
- `tailwind.config.ts`
- `src/index.css`
- `docs/COMMIT_GROUPING_v0.0.1.md`
- `docs/BETA_TEST_GATE.md`
- `docs/COMPLIANCE_AND_BANKING_ROADMAP.md`
- `docs/COMPANY_ARCHIVE_LEARNING.md`
- `docs/DESKTOP_BETA_IMPORT_GRAPH.md`
- `docs/DESKTOP_BETA_MANUAL_QA.md`
- `docs/DESKTOP_BETA_STATUS.md`
- `docs/DESKTOP_RELEASE_PIPELINE.md`
- `docs/OFFER_LV_CALCULATION_ROADMAP.md`
- `docs/PRODUCTION_ROLLOUT_BAUPLANBUDDY.md`
- `docs/PRE_RELEASE_FINANCE_CALCULATION_GATE.md`
- `docs/RELEASE_0.0.2-beta.17.md`
- `docs/RELEASE_v0.0.1_CHECKLIST.md`
- `e2e/beta-smoke.spec.ts`
- `e2e/company-stationery.spec.ts`
- `e2e/company-branding.spec.ts`
- `public/sw.js`
- `e2e/quote-pipeline-migration.spec.ts`
- `e2e/quote-project-conversion.spec.ts`
- `e2e/project-planning.spec.ts`
- `e2e/workforce-capacity.spec.ts`
- `e2e/project-risk.spec.ts`
- `e2e/steering-dashboard.spec.ts`
- `e2e/operations.spec.ts`
- `index.html`
- `public/manifest.json`
- `scripts/check-artifact-hygiene.cjs`
- `scripts/check-beta-bundle-size.cjs`
- `scripts/check-beta-changeset.cjs`
- `scripts/check-desktop-beta-scope.cjs`
- `scripts/central-workspace-boundary.cjs`
- `scripts/central-workspace-boundary.test.cjs`
- `scripts/check-einvoice-validator.cjs`
- `scripts/download-einvoice-validator.cjs`
- `scripts/prepare-einvoice-validator-runtime.cjs`
- `scripts/smoke-einvoice-validator-runtime.cjs`
- `scripts/check-beta-release-docs.cjs`
- `scripts/release-artifact-docs.cjs`
- `scripts/release-artifact-docs.test.cjs`
- `scripts/check-security-audit.cjs`
- `scripts/check-runtime.cjs`
- `scripts/check-test-inventory.cjs`
- `scripts/run-beta-tests.cjs`
- `scripts/run-beta-tests.test.cjs`
- `scripts/patch-electron-builder-windows.cjs`
- `scripts/run-exclusive-build.cjs`
- `scripts/planning-browser-setup.mjs`
- `scripts/smoke-desktop-installer.cjs`
- `scripts/verify-desktop-release.cjs`
- `src/app-capabilities.test.ts`
- `src/WebApp.tsx`
- `src/App.tsx`
- `src/main.tsx`
- `src/beta-smoke.test.ts`
- `src/components/AppointmentDialog.tsx`
- `src/components/AppSidebar.tsx`
- `src/components/ui/button.tsx`
- `src/components/GlobalCommandMenu.tsx`
- `src/components/GlobalShortcutListener.tsx`
- `src/components/ProtectedRoute.tsx`
- `src/components/dashboard/DesktopDashboardContent.tsx`
- `src/components/dashboard/ExecutiveDashboardBoard.tsx`
- `src/components/dashboard/SteeringDashboardBoard.tsx`
- `src/components/entity/CommercialConditionsPreview.tsx`
- `src/components/entity/CommercialLineItemsPreview.tsx`
- `src/components/entity/CustomerEditFields.tsx`
- `src/components/entity/CustomerContactPreview.tsx`
- `src/components/entity/DocumentFileBadges.tsx`
- `src/components/entity/EntityBasicEditFields.tsx`
- `src/components/entity/EntityItemControls.tsx`
- `src/components/entity/EntityItemHeader.tsx`
- `src/components/entity/EntityWorkspaceToolbar.tsx`
- `src/components/entity/InvoiceRequiredEditFields.tsx`
- `src/components/entity/QuoteConditionsEditFields.tsx`
- `src/components/modules/DesktopModuleSummary.tsx`
- `src/components/modules/CentralWorkspacePage.tsx`
- `src/components/modules/CentralWorkspacePage.test.tsx`
- `src/components/auth/CompanyRegistrationPage.tsx`
- `src/components/auth/PasswordRecoveryPage.tsx`
- `src/components/auth/PasswordResetPage.tsx`
- `src/components/auth/ProductAccountPages.test.tsx`
- `src/components/auth/useRegisterPageState.ts`
- `src/components/auth/useForgotPasswordState.ts`
- `src/components/auth/useResetPasswordState.ts`
- `src/components/operations/OperationsBoard.tsx`
- `src/components/operations/ServerDeliveryNotesPanel.tsx`
- `src/components/operations/ServerDeliveryNotesPanel.test.tsx`
- `src/components/operations/ServerDeliveryNoteHistoryDialog.tsx`
- `src/services/api/deliveryWorkflowApi.ts`
- `src/components/operations/ProcurementMigrationPilot.test.tsx`
- `src/components/operations/ProcurementMigrationPilot.tsx`
- `src/components/operations/ServerGoodsReceiptDialog.tsx`
- `src/components/operations/ServerGoodsReceiptDialog.test.tsx`
- `src/components/operations/ServerSupplierInvoiceDialog.tsx`
- `src/components/operations/ServerSupplierInvoiceDialog.test.tsx`
- `src/components/operations/ServerPurchaseOrderDialog.tsx`
- `src/components/operations/ServerPurchaseOrderDialog.test.tsx`
- `src/components/operations/ServerMasterDataDialog.tsx`
- `src/components/operations/ServerMasterDataDialog.test.tsx`
- `src/components/business-partner/CentralCompanyData.test.tsx`
- `src/components/operations/DocumentInboxPanel.test.tsx`
- `src/components/operations/useDocumentInboxSearch.test.tsx`
- `src/components/operations/DocumentInboxLinksDialog.test.tsx`
- `src/services/api/documentInboxLinks.api.test.ts`
- `src/services/api/documentInboxSearch.api.test.ts`
- `src/components/operations/ServerMasterDataHistory.tsx`
- `src/components/operations/ServerMasterDataHistory.test.tsx`
- `src/components/operations/ServerInvoiceReviewDialog.tsx`
- `src/components/operations/ServerInvoiceReviewDialog.test.tsx`
- `src/components/operations/ServerInvoiceRejectDialog.tsx`
- `src/components/operations/ServerInvoiceRejectDialog.test.tsx`
- `src/components/operations/ServerInvoiceHistoryDialog.tsx`
- `src/components/operations/ServerInvoiceHistoryDialog.test.tsx`
- `src/components/operations/ServerOrderRejectDialog.tsx`
- `src/components/operations/ServerOrderRejectDialog.test.tsx`
- `src/components/operations/ServerOrderCancelDialog.tsx`
- `src/components/operations/ServerOrderCancelDialog.test.tsx`
- `src/components/operations/ServerOrderHistoryDialog.tsx`
- `src/components/operations/ServerOrderHistoryDialog.test.tsx`
- `src/components/operations/ServerOrderExpectedDateDialog.tsx`
- `src/components/operations/ServerOrderExpectedDateDialog.test.tsx`
- `src/components/operations/ServerOrderCommercialAmendmentDialog.tsx`
- `src/components/operations/ServerOrderCommercialAmendmentDialog.test.tsx`
- `src/components/operations/ServerFollowUpOrderDialog.tsx`
- `src/components/operations/ServerFollowUpOrderDialog.test.tsx`
- `src/components/operations/ServerOrderDispatchDialog.tsx`
- `src/components/operations/ServerOrderDispatchDialog.test.tsx`
- `src/components/operations/ServerOrderEmailDialog.tsx`
- `src/components/operations/ServerOrderEmailDialog.test.tsx`
- `src/components/operations/ServerOrderConfirmationDialog.tsx`
- `src/components/operations/ServerOrderConfirmationDialog.test.tsx`
- `src/components/project/ProjectPlanningBoard.tsx`
- `src/components/project/ProjectActualHoursPanel.tsx`
- `src/components/project/ProjectDirectCostsPanel.tsx`
- `src/components/project/WorkforceCapacityBoard.tsx`
- `src/components/project/ProjectRiskBoard.tsx`
- `src/components/quote/TenderPositionWorkbench.tsx`
- `src/components/quote/TenderPlanMeasurementDialog.tsx`
- `src/components/quote/excelCalculationTemplates.ts`
- `src/components/quote/ExcelCalculationWorkbench.tsx`
- `src/components/quote/excelCalculationWorkflow.test.ts`
- `src/components/quote/excelCalculationWorkflow.ts`
- `src/components/quote/QuotePipelinePage.tsx`
- `src/components/quote/QuotePipelineMigrationDialog.tsx`
- `src/components/quote/QuotePipelineShadowStatus.tsx`
- `src/components/quote/QuotePipelineServerStatus.tsx`
- `src/components/quote/QuoteProjectConversionDialog.tsx`
- `src/components/quote/TenderTemplateManager.tsx`
- `src/components/quote/CompanyArchiveCommercialReviewPanel.tsx`
- `src/components/quote/CompanyArchiveImportPanel.tsx`
- `src/components/quote/CompanyArchivePositionMappingPanel.tsx`
- `src/components/quote/QuoteCalculationSnapshotPreview.tsx`
- `src/components/quote/TenderTabularProfileManager.tsx`
- `src/components/layout/QuickActionsMenu.tsx`
- `src/components/mobile/MobileMenu.tsx`
- `src/components/mobile/MobileSearchDialog.tsx`
- `src/components/SearchBar.tsx`
- `src/components/search-form.tsx`
- `src/components/search/GlobalSearch.tsx`
- `src/components/search/GlobalSearchModal.tsx`
- `src/components/settings/SettingsDialog.tsx`
- `src/components/settings/AccessControlBoard.tsx`
- `src/contexts/AuthContext.tsx`
- `src/contexts/LanguageContext.tsx`
- `src/desktop/DesktopBootstrapApp.tsx`
- `src/domain/bankMatching.test.ts`
- `src/domain/bankMatching.ts`
- `src/domain/bankTransactions.test.ts`
- `src/domain/bankTransactions.ts`
- `src/domain/eInvoiceReadiness.test.ts`
- `src/domain/eInvoiceReadiness.ts`
- `src/domain/eInvoiceBackup.test.ts`
- `src/domain/eInvoiceBackup.ts`
- `src/domain/eInvoiceUbl.test.ts`
- `src/domain/eInvoiceUbl.ts`
- `src/domain/executiveDashboard.test.ts`
- `src/domain/executiveDashboard.ts`
- `src/domain/postalAddress.test.ts`
- `src/domain/postalAddress.ts`
- `src/domain/repository.ts`
- `src/domain/calculationProfile.test.ts`
- `src/domain/calculationProfile.ts`
- `src/domain/companyArchive.test.ts`
- `src/domain/companyArchive.ts`
- `src/domain/companyArchiveAnalysisModel.ts`
- `src/domain/companyArchiveCommercial.test.ts`
- `src/domain/companyArchiveCommercial.ts`
- `src/domain/companyArchiveContent.test.ts`
- `src/domain/companyArchiveContent.ts`
- `src/domain/companyArchivePositionMapping.test.ts`
- `src/domain/companyArchivePositionMapping.ts`
- `src/domain/companyArchiveReviewRepository.test.ts`
- `src/domain/companyArchiveReviewRepository.ts`
- `src/domain/companyArchiveZip.test.ts`
- `src/domain/companyArchiveZip.ts`
- `src/domain/localStorageWorkspaceRepository.test.ts`
- `src/domain/localStorageWorkspaceRepository.ts`
- `src/domain/localPdfExport.test.ts`
- `src/domain/localPdfExport.ts`
- `src/domain/lineItems.test.ts`
- `src/domain/lineItems.ts`
- `src/domain/tenderLv.test.ts`
- `src/domain/tenderLv.ts`
- `src/domain/tenderPositionFilter.test.ts`
- `src/domain/tenderPositionFilter.ts`
- `src/domain/tenderPlanQuantity.test.ts`
- `src/domain/tenderPlanQuantity.ts`
- `src/domain/tenderPlanGeometry.test.ts`
- `src/domain/tenderPlanGeometry.ts`
- `src/domain/tenderPlanReview.test.ts`
- `src/domain/tenderPlanReview.ts`
- `src/domain/tenderCalculation.test.ts`
- `src/domain/tenderCalculation.ts`
- `src/domain/tenderLearning.test.ts`
- `src/domain/tenderLearning.ts`
- `src/domain/tenderImportSession.test.ts`
- `src/domain/tenderImportSession.ts`
- `src/domain/tenderQuoteDraft.test.ts`
- `src/domain/tenderQuoteDraft.ts`
- `src/domain/tenderPdfImport.test.ts`
- `src/domain/tenderPdfImport.ts`
- `src/domain/tenderPdfText.ts`
- `src/domain/tenderPdfVector.ts`
- `src/domain/tenderPlanAutoProposal.ts`
- `src/domain/tenderPlanQuantityProposal.ts`
- `src/domain/tenderGaebImport.test.ts`
- `src/domain/tenderGaebImport.ts`
- `src/domain/tenderTabularImport.test.ts`
- `src/domain/tenderTabularImport.ts`
- `src/domain/tenderTabularProfiles.ts`
- `src/domain/tenderReviewExport.test.ts`
- `src/domain/tenderReviewExport.ts`
- `src/domain/invoiceConditions.test.ts`
- `src/domain/invoiceConditions.ts`
- `src/domain/invoiceAuditConsistency.test.ts`
- `src/domain/invoiceAuditConsistency.ts`
- `src/domain/quoteConditions.test.ts`
- `src/domain/quoteConditions.ts`
- `src/domain/quotePipeline.test.ts`
- `src/domain/quotePipeline.ts`
- `src/domain/quotePipelineDiagnostics.test.ts`
- `src/domain/quotePipelineDiagnostics.ts`
- `src/domain/quotePipelinePilotProtocol.ts`
- `src/domain/quotePipelineMigration.test.ts`
- `src/domain/quotePipelineMigration.ts`
- `src/domain/quotePipelineRehearsal.test.ts`
- `src/domain/quotePipelineRehearsal.ts`
- `src/domain/quotePipelineRollout.test.ts`
- `src/domain/quotePipelineRollout.ts`
- `src/domain/quotePipelineShadow.test.ts`
- `src/domain/quotePipelineShadow.ts`
- `src/domain/quotePipelineServer.test.ts`
- `src/domain/quotePipelineServer.ts`
- `src/domain/quoteProjectConversion.test.ts`
- `src/domain/quoteProjectConversion.ts`
- `src/domain/projectPlanning.test.ts`
- `src/domain/projectPlanning.ts`
- `src/domain/projectPlanningNormalization.ts`
- `src/domain/projectAssignment.test.ts`
- `src/domain/projectAssignment.ts`
- `src/domain/projectActuals.test.ts`
- `src/domain/projectActuals.ts`
- `src/domain/projectDirectCosts.test.ts`
- `src/domain/projectDirectCosts.ts`
- `src/domain/projectCostControlling.test.ts`
- `src/domain/projectCostControlling.ts`
- `src/domain/projectProcurementControlling.test.ts`
- `src/domain/projectProcurementControlling.ts`
- `src/domain/projectBillingControlling.test.ts`
- `src/domain/projectBillingControlling.ts`
- `src/domain/internalCostRate.ts`
- `src/domain/workforceCapacity.test.ts`
- `src/domain/workforceCapacity.ts`
- `src/domain/workforceCapacityNormalization.ts`
- `src/domain/projectRisk.test.ts`
- `src/domain/projectRisk.ts`
- `src/domain/projectRiskNormalization.ts`
- `src/domain/planningApproval.ts`
- `src/domain/steeringDashboard.test.ts`
- `src/domain/steeringDashboard.ts`
- `src/domain/steeringDashboardNormalization.ts`
- `src/domain/documents.test.ts`
- `src/domain/documents.ts`
- `src/domain/documentBackup.ts`
- `src/domain/appointments.test.ts`
- `src/domain/appointments.ts`
- `src/domain/relationships.test.ts`
- `src/domain/relationships.ts`
- `src/domain/workspaceEntityRepository.test.ts`
- `src/domain/workspaceEntityRepository.ts`
- `src/domain/auditedWorkspaceTransaction.test.ts`
- `src/domain/auditedWorkspaceTransaction.ts`
- `src/domain/localStorageTransaction.test.ts`
- `src/domain/localStorageTransaction.ts`
- `src/domain/operations.test.ts`
- `src/domain/operations.ts`
- `src/domain/deliveryNotePdf.test.ts`
- `src/domain/deliveryNotePdf.ts`
- `src/domain/purchaseOrderPdf.test.ts`
- `src/domain/purchaseOrderPdf.ts`
- `src/domain/operationsWorkspace.test.ts`
- `src/domain/operationsWorkspace.ts`
- `src/domain/procurementMigration.test.ts`
- `src/domain/procurementMigration.ts`
- `src/domain/procurementMigrationRehearsal.test.ts`
- `src/domain/procurementMigrationRehearsal.ts`
- `src/domain/procurementRuntime.test.ts`
- `src/domain/procurementRuntime.ts`
- `src/domain/workspace.ts`
- `src/electron-security.test.ts`
- `src/electron-audit-anchor.test.ts`
- `src/einvoice-validator.test.ts`
- `src/hooks/useAppointments.ts`
- `src/hooks/useQuotePipelineServerSource.ts`
- `src/components/settings/DesktopUpdaterPanel.tsx`
- `src/components/settings/DesktopSettingsContent.tsx`
- `src/components/settings/PrintSettingsPreview.tsx`
- `src/components/settings/printLayout.ts`
- `src/components/settings/printSettingsTypes.ts`
- `src/components/ui/CommandBar.tsx`
- `src/components/ui/command.tsx`
- `src/components/ui/dialog.tsx`
- `src/components/ui/dropdown-menu.tsx`
- `src/components/ui/select.tsx`
- `src/components/ui/popover.tsx`
- `src/components/ui/input.tsx`
- `src/components/ui/textarea.tsx`
- `src/contexts/DialogManagerContext.tsx`
- `src/components/ui/dialog-frame.tsx`
- `src/components/ui/DraggableDialog.tsx`
- `src/components/ui/keyboard-shortcuts-panel.tsx`
- `src/components/ui/sidebar.tsx`
- `src/components/ui/switch.tsx`
- `src/components/ui/theme-import-dialog.tsx`
- `src/pages/LoginPage.tsx`
- `src/pages/RegisterPage.tsx`
- `src/pages/ForgotPasswordPage.tsx`
- `src/pages/ResetPasswordPage.tsx`
- `src/pages/DatabaseConfigPage.tsx`
- `src/services/appointmentAPI.ts`
- `src/services/appointmentService.ts`
- `src/services/advancedDocumentService.ts`
- `src/services/apiClient.ts`
- `src/services/databaseService.ts`
- `src/services/api/procurement.api.ts`
- `src/services/api/quotes.api.ts`
- `src/services/api/projectLabor.api.fixture.ts`
- `src/services/enhancedInvoiceService.ts`
- `src/services/keyboardShortcutService.ts`
- `src/services/performanceOptimizationService.ts`
- `src/services/invoiceFileTextExtraction.ts`
- `src/services/invoiceStructuredXml.ts`
- `src/services/invoiceOcrService.ts`
- `src/services/searchService.ts`
- `src/types/appointment.ts`
- `src/lib/supabase.ts`
- `src/setupTests.ts`
- `src/utils/appCapabilities.ts`
- `src/utils/env.ts`
- `src/utils/errorHandling.ts`
- `src/utils/routePreloader.ts`
- `src/vite-env.d.ts`
- `vite.config.ts`

### Produktzuordnung vom 12.10.2026 (Kandidat, keine Versandfreigabe)

- `scripts/beta-product-scope.cjs`
- `scripts/beta-product-scope.test.cjs`
- `docs/BETA_PRODUCT_SCOPE.md`

#### company-account-shell

Ergaenzung 19.10.2026: deutscher, nur bei Tastaturfokus sichtbarer
Hauptinhalt-Link und Sprung ohne Hash-Routenwechsel. Exakte Zuordnung,
keine breite Service-Pfadfreigabe:

- `src/services/accessibilityService.ts`
- `src/services/accessibilityService.test.ts`

- `src/components/LayoutWithSidebar.tsx`
- `src/components/business-partner/CentralCompanyData.tsx`
- `src/components/operations/DocumentInboxPanel.tsx`
- `src/components/operations/useDocumentInboxSearch.ts`
- `src/components/operations/DocumentInboxLinksDialog.tsx`
- `src/services/api/documentInboxLinks.api.ts`
- `src/components/onboarding/FirstLoginSetup.tsx`
- `src/components/auth/useLoginPageState.ts`
- `src/services/apiClient.session.test.ts`
- `src/contexts/AuthContext.session.test.tsx`
- `src/contexts/AccountWorkspace.tsx`
- `src/contexts/AccountWorkspace.test.tsx`
- `src/domain/authSessionBoundary.ts`
- `src/domain/authSessionBoundary.test.ts`
- `src/components/onboarding/FirstLoginSetup.test.tsx`
- `src/components/settings/TeamMembersBoard.tsx`
- `src/components/settings/TenantBrandingCard.tsx`
- `src/components/settings/CompanyProfileDialog.tsx`
- `src/components/settings/CompanyProfileDialog.test.tsx`
- `src/domain/companyProfileDetails.ts`
- `src/domain/companyProfileDetails.test.ts`
- `src/serviceWorkerProfileCache.test.ts`
- `src/components/settings/TenantBrandingCard.test.tsx`
- `src/components/ui/badge.tsx`
- `src/components/ui/page-patterns.tsx`
- `src/domain/authSecurity.ts`
- `src/hooks/useTheme.ts`
- `src/services/api/organizationProfile.api.ts`
- `src/services/api/organizationProfile.api.test.ts`
- `src/services/brandingService.ts`
- `src/services/supabaseAuthService.ts`
- `src/domain/authSecurity.test.ts`
- `src/pages/LoginPage.test.tsx`

#### dialog-draft-safety

- `src/components/invoice/DocumentDialog.tsx`
- `src/components/ui/dialog-safety.tsx`
- `src/components/ui/form-draft-notice.tsx`
- `src/contexts/DialogAccountContext.tsx`
- `src/domain/dialogDraftFields.ts`
- `src/domain/dialogWindowGeometry.ts`
- `src/hooks/useDialogFieldSafety.ts`
- `src/hooks/useFormChanges.ts`
- `src/hooks/useScopedFormDraft.ts`
- `src/components/invoice/DocumentDialog.test.tsx`
- `src/components/ui/dialog-window.test.tsx`
- `src/components/ui/workspace-ui.test.tsx`
- `src/domain/dialogDraftFields.test.ts`
- `src/domain/dialogWindowGeometry.test.ts`

#### document-templates-pdf

- `src/components/business-partner/BusinessPartnerCustomerSelect.tsx`
- `src/components/invoice/InvoicePdfControls.tsx`
- `src/components/settings/DocumentTemplateFields.tsx`
- `src/components/settings/DocumentTemplateOverrideEditor.tsx`
- `src/components/settings/DocumentTemplateSettings.tsx`
- `src/components/settings/LetterheadPicker.tsx`
- `src/components/settings/PdfLetterheadToggle.tsx`
- `src/domain/letterheadImport.ts`
- `src/components/settings/LetterheadPicker.test.tsx`
- `src/components/settings/PdfLetterheadToggle.test.tsx`
- `src/domain/letterheadImport.test.ts`
- `src/components/ui/signature-pad.tsx`
- `src/domain/businessPartnerAddress.ts`
- `src/domain/businessPartnerSignature.ts`
- `src/domain/businessPartnerSignature.test.ts`
- `src/domain/deliverySignature.ts`
- `src/domain/documentAdjustment.ts`
- `src/domain/documentOrientation.ts`
- `src/domain/documentTemplates.ts`
- `src/domain/invoicePdf.ts`
- `src/domain/quotePdf.ts`
- `src/services/api/documentTemplates.api.ts`
- `src/services/api/documentTemplates.api.test.ts`
- `src/components/settings/DocumentTemplateSettings.test.tsx`
- `src/components/ui/signature-pad.test.tsx`
- `src/domain/invoicePdf.test.ts`
- `src/domain/quotePdf.test.ts`

#### quote-catalog-calculation

- `src/components/forms/EnhancedQuoteCreation.tsx`
- `src/components/position-catalog/CompanyPositionPicker.tsx`
- `src/components/position-catalog/positionCatalogForm.ts`
- `src/components/position-catalog/PositionCatalogPanel.tsx`
- `src/components/quote/CentralCalculationAssistant.tsx`
- `src/components/quote/companyTemplateQuoteItem.ts`
- `src/components/quote/QuoteDraftEditDialog.tsx`
- `src/components/quote/QuoteItemsEditor.tsx`
- `src/components/quote/QuoteOverviewCard.tsx`
- `src/components/quote/QuoteRevisionComparisonDialog.tsx`
- `src/components/position-catalog/WageAndRecipeCatalogPanel.tsx`
- `src/components/position-catalog/WageAndRecipeCatalogPanel.test.tsx`
- `src/components/quote/CentralDictationPanel.tsx`
- `src/components/quote/CentralTenderImportPanel.tsx`
- `src/components/quote/Model3dMeasurementDialog.tsx`
- `src/services/api/calculationCatalogApi.ts`
- `src/domain/actualCostLearning.ts`
- `src/domain/actualCostLearning.test.ts`
- `src/domain/calculationDictation.ts`
- `src/domain/calculationDictation.test.ts`
- `src/domain/calculationRecipes.test.ts`
- `src/domain/calculationTenderImport.ts`
- `src/domain/calculationTenderImport.test.ts`
- `src/domain/model3dMeasurement.ts`
- `src/domain/model3dMeasurement.test.ts`
- `src/components/quote/QuoteRevisionDialog.tsx`
- `src/components/quote/TenderAutomaticCalculationPanel.tsx`
- `src/components/quote/useQuotesPageState.ts`
- `src/domain/calculationAssistantDraft.ts`
- `src/domain/calculationAssistantRecovery.ts`
- `src/domain/quoteDraft.ts`
- `src/domain/quoteRevisionComparison.ts`
- `src/domain/tenderAutomaticCalculation.ts`
- `src/domain/tenderTechnicalMatch.ts`
- `src/pages/Quotes.tsx`
- `src/components/forms/EnhancedQuoteCreation.test.tsx`
- `src/components/position-catalog/CompanyPositionPicker.test.tsx`
- `src/components/position-catalog/PositionCatalogPanel.test.tsx`
- `src/components/position-catalog/positionCatalogForm.test.ts`
- `src/components/quote/companyTemplateQuoteItem.test.ts`
- `src/components/quote/CentralCalculationAssistant.test.tsx`
- `src/components/quote/TenderAutomaticCalculationPanel.test.tsx`
- `src/components/quote/QuoteDraftEditDialog.test.tsx`
- `src/components/quote/QuoteRevisionDialog.test.tsx`
- `src/components/quote/QuoteRevisionComparisonDialog.test.tsx`
- `src/components/quote/useQuotesPageState.test.tsx`
- `src/components/quote/QuoteOverviewCard.test.tsx`
- `src/domain/calculationAssistantDraft.test.ts`
- `src/domain/quoteDraft.test.ts`
- `src/domain/quoteRevisionComparison.test.ts`
- `src/domain/tenderAutomaticCalculation.test.ts`
- `src/services/api/quotes.api.test.ts`

#### customer-confirmations

- `src/components/dialogs/OrderConfirmationDialog.tsx`
- `src/components/order-confirmation/CustomerOrderConfirmationBoard.tsx`
- `src/components/order-confirmation/CustomerOrderConfirmationDialog.tsx`
- `src/components/order-confirmation/documentAmount.ts`
- `src/services/api/customerOrderConfirmationApi.ts`
- `src/components/dialogs/OrderConfirmationDialog.test.tsx`
- `src/components/order-confirmation/customerOrderConfirmation.test.tsx`

#### invoices-worksheets-payments

- `src/components/dialogs/InvoiceGenerationDialog.tsx`
- `src/components/dialogs/InvoiceGenerationDialog.test.tsx`
- `src/services/api/invoiceWorkflowApi.test.ts`
- `src/domain/invoiceCreationTotals.ts`
- `src/domain/invoiceCreationTotals.test.ts`
- `src/components/invoice/OriginalDocumentPreviewDialog.tsx`
- `src/components/invoice/PartialCancellationPreview.tsx`
- `src/components/invoice/SupplierAllocationHistory.tsx`
- `src/components/invoice/SupplierAllocationReviewDialog.tsx`
- `src/components/invoice/SupplierBankReviewDialog.tsx`
- `src/components/invoice/SupplierPaymentAction.tsx`
- `src/components/invoice/SupplierPaymentHistory.tsx`
- `src/services/api/supplierBankReviewApi.ts`
- `src/services/api/supplierBankReviewApi.test.ts`
- `src/domain/orderBillingSchedule.test.ts`
- `src/components/invoice/InvoiceEmailDialog.tsx`
- `src/components/invoice/InvoicePaymentsDialog.tsx`
- `src/components/invoice/WorkSheetBoard.tsx`
- `src/domain/bookkeepingView.ts`
- `src/pages/CentralInvoices.tsx`
- `src/domain/invoiceEInvoiceDetails.ts`
- `src/components/invoice/InvoiceEInvoiceDetailsDialog.tsx`
- `src/services/api/invoiceEInvoiceDetails.api.ts`
- `src/components/invoice/InvoiceEInvoiceDetailsDialog.test.tsx`
- `src/components/invoice/InvoiceXmlPreviewPanel.tsx`
- `src/services/api/invoiceXmlPreview.api.ts`
- `src/components/invoice/InvoiceXmlPreviewPanel.test.tsx`
- `src/services/api/invoiceXmlPreview.api.test.ts`
- `src/services/api/invoicePresence.api.ts`
- `src/services/api/invoicePresence.api.test.ts`
- `src/components/invoice/InvoicePresence.tsx`
- `src/components/invoice/InvoicePresence.test.tsx`
- `src/components/realtime/DocumentPresence.tsx`
- `src/services/api/documentPresenceOverview.ts`
- `src/components/quote/QuotePresence.tsx`
- `src/components/quote/QuotePresence.test.tsx`
- `src/services/api/quotePresence.api.ts`
- `src/services/api/quotePresence.api.test.ts`
- `src/services/api/invoiceEInvoiceDetails.api.test.ts`
- `src/services/api/fieldServiceApi.ts`
- `src/services/api/invoicePaymentsApi.ts`
- `src/services/api/invoiceWorkflowApi.ts`
- `src/services/invoiceGenerationService.ts`
- `src/components/invoice/InvoiceEmailDialog.test.tsx`
- `src/components/invoice/InvoicePaymentsDialog.test.tsx`
- `src/components/invoice/WorkSheetBoard.test.tsx`
- `src/pages/CentralInvoices.test.tsx`
- `src/services/api/invoicePaymentsApi.test.ts`
- `src/services/__tests__/invoiceGenerationService.test.ts`

#### bank-import-matching

- `src/components/invoice/BankCsvProfiles.tsx`
- `src/components/invoice/CamtDetailReviewPanel.tsx`
- `src/services/api/bankCamtDetailApi.ts`
- `src/components/invoice/BankPaymentMatchDialog.tsx`
- `src/components/invoice/BankReceiptCreatePanel.tsx`
- `src/components/invoice/BankStatementImportDialog.tsx`
- `src/services/api/bankCsvProfileApi.ts`
- `src/services/api/bankPaymentMatchApi.ts`
- `src/services/api/bankStatementApi.ts`
- `src/components/invoice/BankCsvProfiles.test.tsx`
- `src/components/invoice/BankPaymentMatchDialog.test.tsx`
- `src/components/invoice/BankReceiptCreatePanel.test.tsx`
- `src/components/invoice/BankStatementImportDialog.test.tsx`
- `src/services/api/bankCsvProfileApi.test.ts`
- `src/services/api/bankPaymentMatchApi.test.ts`
- `src/services/api/bankStatementApi.test.ts`

#### procurement-document-inbox

- `src/components/operations/DeliveryNoteAllocation.tsx`
- `src/components/operations/DeliveryNoteReviewDialog.tsx`
- `src/components/operations/DocumentInboxExtractionDialog.tsx`
- `src/components/operations/DocumentInboxReprocessDialog.tsx`
- `src/components/operations/OrderDocumentReviewDialog.tsx`
- `src/components/operations/SupplierDeliveryOverview.tsx`
- `src/domain/supplierDeliveryOverview.ts`
- `src/components/operations/DeliveryNoteAllocation.test.tsx`
- `src/components/operations/DeliveryNoteReviewDialog.test.tsx`
- `src/components/operations/DocumentInboxExtractionDialog.test.tsx`
- `src/components/operations/DocumentInboxReprocessDialog.test.tsx`
- `src/components/operations/OrderDocumentReviewDialog.test.tsx`
- `src/components/operations/SupplierDeliveryOverview.test.tsx`
- `src/domain/supplierDeliveryOverview.test.ts`

#### management-agenda

- `src/components/dashboard/CompanyWorkAndCapacityPanel.tsx`
- `src/components/dashboard/ManagementBankEvidencePanel.tsx`
- `src/components/dashboard/ManagementBankPaymentsPanel.tsx`
- `src/components/dashboard/ManagementBankSourceDialog.tsx`
- `src/components/dashboard/SupplierPayablePanel.tsx`
- `src/components/dashboard/ManagementDocumentDialog.tsx`
- `src/components/dashboard/ManagementDuePanel.tsx`
- `src/components/dashboard/ManagementEvidencePanel.tsx`
- `src/components/dashboard/PersonalAgenda.tsx`
- `src/domain/managementDue.ts`
- `src/domain/reportMoney.ts`
- `src/pages/CentralCalendar.tsx`
- `src/pages/CentralManagement.tsx`
- `src/services/api/managementReportApi.ts`
- `src/services/api/personalAgenda.api.ts`
- `src/pages/CentralManagement.test.tsx`
- `src/components/dashboard/PersonalAgenda.test.tsx`
- `src/services/api/managementReportApi.test.ts`
- `src/services/api/personalAgenda.api.test.ts`

#### central-project-cost-labor

- `src/hooks/api/useProjects.ts`
- `src/hooks/__tests__/useProjects.api.test.tsx`
- `src/services/projectService.test.ts`
- `src/services/api/projects.api.test.ts`
- `src/components/project/ProjectCreation.test.tsx`
- `src/components/project/CentralProjectCostView.tsx`
- `src/components/project/CentralProjectLaborView.tsx`
- `src/components/project/PersonalProjectLabor.tsx`
- `src/services/api/personalLabor.api.ts`
- `src/components/project/CentralProjectTeam.tsx`
- `src/components/project/CentralProjectTasks.tsx`
- `src/services/api/projectTaskPresence.api.ts`
- `src/components/project/CentralProjectCalendar.tsx`
- `src/components/project/CentralProjectCapacity.tsx`
- `src/services/api/projectCapacity.api.ts`
- `src/components/project/CentralProjectHours.tsx`
- `src/services/api/projectHours.api.ts`
- `src/components/project/CentralTaskHours.tsx`
- `src/services/api/taskHours.api.ts`
- `src/services/api/projectTasks.api.ts`
- `src/components/project/ProjectCreationForm.tsx`
- `src/components/project/ProjectOverviewCard.tsx`
- `src/components/project/ProjectOverviewCard.test.tsx`
- `src/components/project/SiteMonitorDialog.tsx`
- `src/components/project/SiteMonitorDialog.test.tsx`
- `src/domain/siteMonitor.ts`
- `src/domain/siteMonitor.test.ts`
- `src/components/project/projectOverview.ts`
- `src/components/project/useProjectsPageState.ts`
- `src/pages/Projects.tsx`
- `src/services/api/projectCosts.api.ts`
- `src/services/api/projectLabor.api.ts`
- `src/services/api/projects.api.ts`
- `src/services/projectService.ts`
- `src/components/project/CentralProjectCostView.test.tsx`
- `src/components/project/CentralProjectLaborView.test.tsx`
- `src/components/project/PersonalProjectLabor.test.tsx`
- `src/services/api/personalLabor.api.test.ts`
- `src/components/project/CentralProjectTeam.test.tsx`
- `src/components/project/CentralProjectTasks.test.tsx`
- `src/components/project/CentralProjectCapacity.test.tsx`
- `src/services/api/projectCapacity.api.test.ts`
- `src/components/project/CentralProjectHours.test.tsx`
- `src/services/api/projectHours.api.test.ts`
- `src/components/project/CentralTaskHours.test.tsx`
- `src/services/api/taskHours.api.test.ts`
- `src/services/api/projectTasks.api.test.ts`
- `src/pages/Projects.costs.test.tsx`
- `src/services/api/projectCosts.api.test.ts`
- `src/services/api/projectLabor.api.test.ts`

#### compatibility-dependencies

- `src/components/dialogs/AdvancedDocumentManager.tsx`
- `src/components/dialogs/QuoteToProjectConverter.tsx`
- `src/components/RecurrenceOptions.tsx`
- `src/components/revisions/QuoteRevisionManager.tsx`
- `src/components/SyncStatusIndicator.tsx`
- `src/components/templates/QuoteTemplatesManager.tsx`
- `src/services/api.ts`
- `src/services/localFileStorageService.ts`
- `src/services/mobileUIService.ts`
- `src/services/procurementService.ts`
- `src/services/projectTemplateService.ts`

Nicht Teil dieses Changesets:

- generierte lokale Ausgaben in `dist/`
- generierte Release-Artefakte in `release/`
- Playwright-Ausgaben in `playwright-report/`, `playwright-beta-report/`,
  `.playwright-mcp/`, `test-results/` und `test-results-beta/`
- historische Coverage-Ausgaben
- geloeschte Alt-/Backup-Dateien wie `src/App.tsx.backup`,
  `IntegrationSettingsDialog-DESKTOP-GCVHI5O.tsx`,
  `TemplateUploadDialog-DESKTOP-GCVHI5O.tsx` und `src/pages/Projects.clean.tsx`;
  diese bleiben ein eigener Cleanup-Commit
- fremde oder unabhaengige Dirty-Worktree-Dateien ausserhalb der Liste oben

## Separater Backend-Sicherheitsblock

Firmenbezogene Speicherbestätigung (Code und isolierter Prüfumfang; kein
Deployment und keine Änderung an einer vorhandenen Firmendatenbank):

- `backend/prisma/migrations/20261127120000_company_storage_confirmation/migration.sql`
- `backend/services/api-gateway/src/domain/companyStorage.ts`
- `backend/services/api-gateway/test/companyStorage.test.ts`
- `backend/services/api-gateway/src/routes/auth.ts`
- `backend/scripts/test-company-storage-isolated.ts`

Geschuetzte Firmenstammdaten nach der Ersteinrichtung:

- `backend/common/src/companyProfileDetails.ts`
- `backend/services/invoice-service/src/domain/companyProfileDetails.ts`

Der bestehende Invoice-Router und die bereits erfasste isolierte
Briefpapier-Datenbankprobe pruefen auch den neuen Details-PATCH.
Keine Schemaaenderung; alle veraenderten Werte werden beim SQL-Update
mit ihrem gelesenen Ausgangswert verglichen.

Atomare Firmenbriefpapier-Uebernahme, separat vom Renderer geprueft:

- `backend/common/src/documentTemplates.ts`
- `backend/services/invoice-service/src/domain/companyStationery.ts`
- `backend/services/invoice-service/src/routes/documentTemplates.ts`
- `backend/services/invoice-service/test/companyStationeryRoutes.test.ts`
- `backend/scripts/rehearse-company-stationery.ts`

Der neue HTTP-Weg verwendet eine Transaktion und dieselben Advisory Locks wie
Einzelspeicherungen. Die Laborprobe startet nur einen eigenen PostgreSQL-Container
mit zufaelligem Namen und lokalem Port und entfernt ausschliesslich diesen.
Keine neue Migration und keine Versandfreigabe.

Stand 24.07.2026 bleibt die Backend-Haertung bewusst ein eigener Changeset und
wird nicht mit dem Desktop-Beta-UI-Patch gestaged:

- `backend/.gitignore`
- `backend/.env.example`
- `backend/.env.production.example`
- `backend/docker-compose.yml`
- `backend/package.json`
- `backend/pnpm-lock.yaml`
- `backend/pnpm-workspace.yaml`
- `backend/README.md`
- `backend/local-auth/README.md`
- `backend/scripts/migration-preflight-core.ts`
- `backend/scripts/migration-preflight.test.ts`
- `backend/scripts/migration-preflight.ts`
- `backend/scripts/pilot-preflight-core.ts`
- `backend/scripts/pilot-preflight.test.ts`
- `backend/scripts/pilot-preflight.ts`
- `backend/scripts/pilot-runtime-environment.ts`
- `backend/scripts/pilot-runtime-environment.test.ts`
- `backend/scripts/pilot-services.ts`
- `backend/scripts/isolated-quote-database-test.ts`
- `backend/scripts/isolated-procurement-database-test.ts`
- `backend/scripts/procurement-rehearsal-core.test.ts`
- `backend/scripts/procurement-rehearsal-core.ts`
- `backend/scripts/quote-pipeline-rehearsal-core.test.ts`
- `backend/scripts/quote-pipeline-rehearsal-core.ts`
- `backend/prisma/schema.prisma`
- `backend/prisma/migrations/migration_lock.toml`
- `backend/prisma/migrations/20260724000000_baseline/migration.sql`
- `backend/prisma/migrations/20260724010000_unique_project_per_tenant_quote/migration.sql`
- `backend/prisma/migrations/20260730010000_quote_pipeline_capacity/migration.sql`
- `backend/prisma/migrations/20260731010000_quote_tenant_integrity/migration.sql`
- `backend/prisma/migrations/20260803010000_quote_pipeline_pilot_protocol/migration.sql`
- `backend/prisma/migrations/20260830010000_procurement_three_way_match/migration.sql`
- `backend/prisma/migrations/20260830020000_procurement_local_import/migration.sql`
- `backend/prisma/migrations/20260831010000_procurement_rollout_governance/migration.sql`
- `backend/prisma/migrations/20260901010000_procurement_runtime_parity_gate/migration.sql`
- `backend/prisma/migrations/20260901020000_procurement_write_rollout/migration.sql`
- `backend/prisma/migrations/20260905010000_procurement_follow_up_orders/migration.sql`
- `backend/prisma/migrations/20260907010000_purchase_order_dispatch_confirmation/migration.sql`
- `backend/prisma/migrations/20260907020000_purchase_order_email_queue/migration.sql`
- `backend/prisma/migrations/20260907030000_delivery_note_governance/migration.sql`
- `backend/prisma/migrations/20260908010000_delivery_acceptance_outcome/migration.sql`
- `backend/prisma/migrations/20260908020000_delivery_reservation_resolution/migration.sql`
- `backend/prisma/migrations/20260908030000_delivery_item_acceptance/migration.sql`
- `backend/prisma/migrations/20260909010000_supplier_invoice_original/migration.sql`
- `backend/prisma/migrations/20260909020000_business_partner_master_data/migration.sql`
- `backend/libs/database/package.json`
- `backend/libs/database/scripts/copy-prisma-client.cjs`
- `backend/libs/messaging/src/index.ts`
- `backend/services/api-gateway/package.json`
- `backend/services/api-gateway/src/middleware/auth.ts`
- `backend/services/api-gateway/src/cors.ts`
- `backend/services/api-gateway/src/index.ts`
- `backend/services/api-gateway/src/readiness.ts`
- `backend/services/api-gateway/src/routes/stripe.ts`
- `backend/services/api-gateway/test/auth.test.ts`
- `backend/services/api-gateway/test/cors.test.ts`
- `backend/services/api-gateway/test/readiness.test.ts`
- `backend/services/project-service/src/server.ts`
- `backend/services/project-service/src/middleware/organization.ts`
- `backend/services/project-service/src/routes/projects.ts`
- `backend/services/project-service/src/routes/labor.ts`
- `backend/services/project-service/src/domain/projectLabor.ts`
- `backend/services/project-service/src/routes/projectCrud.ts`
- `backend/services/project-service/tsconfig.test.json`
- `backend/services/project-service/src/domain/projectRecord.ts`
- `backend/services/project-service/test/projectCrud.test.ts`
- `backend/services/project-service/test/projectRecord.test.ts`
- `backend/services/project-service/test/agenda.test.ts`
- `backend/scripts/test-project-details-isolated.ts`
- `backend/scripts/rehearse-personal-project-labor.ts`
- `backend/scripts/rehearse-dialog-windows.ts`
- `backend/scripts/rehearse-workspace-ui.ts`
- `backend/scripts/test-local-auth-gateway.ts`
- `backend/scripts/rehearse-auth-session.ts`
- `backend/scripts/rehearse-commercial-chain.ts`
- `backend/scripts/rehearse-commercial-tax-cases.ts`
- `backend/common/src/invoiceEInvoiceDetails.ts`
- `backend/prisma/migrations/20261029010000_invoice_einvoice_details/migration.sql`
- `backend/services/invoice-service/src/domain/invoiceEInvoiceDetails.ts`
- `backend/services/invoice-service/src/routes/invoiceEInvoiceDetails.ts`
- `backend/services/invoice-service/test/invoiceEInvoiceDetails.test.ts`
- `backend/scripts/rehearse-invoice-einvoice-details.ts`
- `backend/scripts/rehearse-invoice-details-pdf.ts`
- `backend/scripts/rehearse-invoice-xml-preview.ts`
- `backend/services/invoice-service/src/domain/invoiceXmlPreview.ts`
- `backend/services/invoice-service/src/domain/invoiceXmlCalculation.ts`
- `backend/services/invoice-service/src/security/invoiceXmlValidator.ts`
- `backend/services/invoice-service/src/routes/invoiceXmlPreview.ts`
- `backend/services/invoice-service/test/invoiceXmlPreview.test.ts`
- `backend/services/invoice-service/src/domain/invoiceXmlArtifact.ts`
- `backend/services/invoice-service/src/domain/invoicePresence.ts`
- `backend/scripts/rehearse-invoice-presence.ts`
- `backend/services/invoice-service/src/routes/invoicePresence.ts`
- `backend/services/quote-service/src/routes/quotePresence.ts`
- `backend/services/quote-service/src/domain/quotePresence.ts`
- `backend/services/quote-service/test/quotePresence.test.ts`
- `backend/scripts/rehearse-quote-presence.ts`
- `backend/prisma/migrations/20261104040000_quote_presence/migration.sql`
- `backend/prisma/migrations/20261105020000_quote_position_presence/migration.sql`
- `backend/prisma/migrations/20261105030000_quote_position_field_presence/migration.sql`
- `backend/services/invoice-service/test/invoicePresence.test.ts`
- `backend/prisma/migrations/20261104020000_invoice_presence/migration.sql`
- `backend/prisma/migrations/20261104030000_invoice_presence_fields/migration.sql`
- `backend/services/invoice-service/test/invoiceXmlArtifact.test.ts`
- `backend/prisma/migrations/20261104010000_invoice_xml_artifact/migration.sql`
- `backend/prisma/migrations/20261106010000_invoice_release/migration.sql`
- `backend/prisma/migrations/20261106020000_released_invoice_email/migration.sql`
- `backend/prisma/migrations/20261106030000_invoice_cancellation_draft/migration.sql`
- `backend/prisma/migrations/20261106040000_invoice_cancellation_approval/migration.sql`
- `backend/prisma/migrations/20261106050000_invoice_cancellation_booking/migration.sql`
- `backend/prisma/migrations/20261106060000_invoice_cancellation_email/migration.sql`
- `backend/prisma/migrations/20261107010000_cancellation_after_payment_correction/migration.sql`
- `backend/prisma/migrations/20261108010000_paid_cancellation_credit/migration.sql`
- `backend/prisma/migrations/20261108020000_invoice_refund_evidence/migration.sql`
- `backend/prisma/migrations/20261108030000_bank_refund_matching/migration.sql`
- `backend/prisma/migrations/20261108040000_bank_refund_creation/migration.sql`
- `backend/prisma/migrations/20261108050000_bank_refund_allocations/migration.sql`
- `backend/scripts/rehearse-project-labor.ts`
- `backend/prisma/migrations/20261012010000_project_details/migration.sql`
- `backend/prisma/migrations/20261012020000_project_archive/migration.sql`
- `backend/prisma/migrations/20261014010000_project_team/migration.sql`
- `backend/services/project-service/src/routes/projectTeam.ts`
- `backend/services/project-service/test/projectTeam.test.ts`
- `backend/prisma/migrations/20261014020000_project_tasks/migration.sql`
- `backend/prisma/migrations/20261014030000_project_task_dependencies/migration.sql`
- `backend/prisma/migrations/20261014040000_project_work_calendar/migration.sql`
- `backend/services/project-service/src/domain/projectWorkCalendar.ts`
- `backend/services/project-service/test/projectWorkCalendar.test.ts`
- `backend/prisma/migrations/20261014050000_project_capacity/migration.sql`
- `backend/services/project-service/src/domain/projectCapacity.ts`
- `backend/services/project-service/src/routes/projectCapacity.ts`
- `backend/services/project-service/test/projectCapacity.test.ts`
- `backend/services/project-service/src/domain/projectHours.ts`
- `backend/services/project-service/src/routes/projectHours.ts`
- `backend/services/project-service/test/projectHours.test.ts`
- `backend/prisma/migrations/20261015010000_project_labor_task/migration.sql`
- `backend/services/project-service/src/domain/taskHours.ts`
- `backend/services/project-service/src/routes/taskHours.ts`
- `backend/services/project-service/src/routes/personalLabor.ts`
- `backend/services/project-service/test/laborTask.test.ts`
- `backend/services/project-service/src/domain/projectTask.ts`
- `backend/services/project-service/src/routes/projectTasks.ts`
- `backend/services/project-service/src/routes/projectTaskPresence.ts`
- `backend/scripts/rehearse-project-task-presence.ts`
- `backend/prisma/migrations/20261105010000_project_task_presence/migration.sql`
- `backend/services/project-service/test/projectTasks.test.ts`
- `backend/services/invoice-service/src/server.ts`
- `backend/services/invoice-service/src/middleware/organization.ts`
- `backend/services/invoice-service/src/routes/invoices.ts`
- `backend/services/billing-service/package.json`
- `backend/services/quote-service/package.json`
- `backend/services/quote-service/src/domain/quotePipeline.ts`
- `backend/services/quote-service/src/domain/quotePipelineAccess.ts`
- `backend/services/quote-service/src/domain/quotePipelineMigration.ts`
- `backend/services/quote-service/src/domain/quotePipelinePilotProtocol.ts`
- `backend/services/quote-service/src/domain/quoteSafety.ts`
- `backend/services/quote-service/src/middleware/organization.ts`
- `backend/services/quote-service/src/middleware/quotePipelineAccess.ts`
- `backend/services/quote-service/src/routes/quotePipeline.ts`
- `backend/services/quote-service/src/routes/quotes.ts`
- `backend/services/quote-service/src/server.ts`
- `backend/services/quote-service/test/quotePipeline.test.ts`
- `backend/services/quote-service/test/quotePipelineAccess.test.ts`
- `backend/services/quote-service/test/quotePipelineMigration.test.ts`
- `backend/services/quote-service/test/quoteSafety.test.ts`
- `backend/services/procurement-service/package.json`
- `backend/services/procurement-service/tsconfig.json`
- `backend/services/procurement-service/src/server.ts`
- `backend/services/procurement-service/src/domain/procurementAccess.ts`
- `backend/services/procurement-service/src/domain/procurementMasterData.ts`
- `backend/services/procurement-service/src/domain/documentInboxSearch.ts`
- `backend/services/procurement-service/src/domain/documentInboxLinks.ts`
- `backend/services/procurement-service/src/routes/documentInboxLinks.ts`
- `backend/services/procurement-service/src/domain/procurementMigration.ts`
- `backend/services/procurement-service/src/domain/procurementMigrationVerification.ts`
- `backend/services/procurement-service/src/domain/procurementRollout.ts`
- `backend/services/procurement-service/src/domain/threeWayMatch.ts`
- `backend/services/procurement-service/src/domain/supplierInvoiceOriginal.ts`
- `backend/services/procurement-service/src/middleware/context.ts`
- `backend/services/procurement-service/src/routes/procurement.ts`
- `backend/services/procurement-service/test/procurementAccess.test.ts`
- `backend/services/procurement-service/src/domain/purchaseOrderDispatch.ts`
- `backend/services/procurement-service/test/purchaseOrderDispatch.test.ts`
- `backend/services/procurement-service/src/domain/purchaseOrderEmail.ts`
- `backend/services/procurement-service/src/messaging/orderEmailWorker.ts`
- `backend/services/procurement-service/test/purchaseOrderEmail.test.ts`
- `backend/services/procurement-service/test/procurementMasterData.test.ts`
- `backend/services/procurement-service/test/documentInboxSearch.test.ts`
- `backend/services/procurement-service/test/documentInboxLinks.test.ts`
- `backend/services/procurement-service/test/procurementMigration.test.ts`
- `backend/services/procurement-service/test/procurementMigrationVerification.test.ts`
- `backend/services/procurement-service/test/procurementRollout.test.ts`
- `backend/services/procurement-service/test/schemaContract.test.ts`
- `backend/services/procurement-service/test/supplierInvoiceOriginal.test.ts`
- `backend/services/procurement-service/test/threeWayMatch.test.ts`
- `backend/services/delivery-service/package.json`
- `backend/services/delivery-service/tsconfig.json`
- `backend/services/delivery-service/src/server.ts`
- `backend/services/delivery-service/src/domain/deliveryNotePdf.ts`
- `backend/services/delivery-service/src/middleware/organization.ts`
- `backend/services/delivery-service/src/routes/deliveryNotes.ts`
- `backend/services/delivery-service/src/repositories/deliveryNoteRepository.ts`
- `backend/services/delivery-service/test/deliveryAccess.test.ts`
- `backend/services/delivery-service/test/deliveryNotePdf.test.ts`
- `backend/services/delivery-service/test/schemaContract.test.ts`
- `docs/backend-database.md`
- `docs/QUOTE_PIPELINE_CAPACITY_ROADMAP.md`
- `.github/workflows/backend-security.yml`

Der Block behebt drei konkrete Risiken: PATCH-Anfragen ohne `status` erhalten
den bestehenden Angebotsstatus, Angebotsnummern werden aus der hoechsten
Jahresnummer mit datenbankgestuetztem Kollisions-Retry vergeben und
Conversion-Job-Status ist nur fuer den zugehoerigen Mandanten sichtbar.
Zusaetzlich sind der zuvor unvollstaendige pnpm-Workspace, sein Lockfile und
zwei fehlerhafte interne Paketverweise korrigiert.

Am 30.08.2026 wurde dieser Block um den mandantenfaehigen Einkaufsservice
erweitert. Die neue Migration und der Service bilden Bestellungen,
Teilwareneingaenge, Lieferantenrechnungen, Drei-Wege-Abgleich,
Versionskonflikte und append-only Audit-Ereignisse als spaetere gemeinsame
Web-/Desktop-Datenquelle ab. Die lokale Desktop-Beta bleibt bis zur separaten
PostgreSQL-Pilotabnahme unveraendert local-first.

Eine Prisma-Baseline und eine getrennte Constraint-Migration erzwingen
datenbankseitig genau ein Projekt je Mandant und Angebot. Die Migration bricht
auf einer Bestandsdatenbank jetzt bereits vor Prisma fail-closed ab, solange
keine explizite Reconciliation mit verifiziertem Backup, vollstaendigen
Baseline-Objekten und bereinigten Dubletten erfolgt ist. Der normale Fresh-
Deploy akzeptiert nur ein leeres Anwendungsschema. Die Skripte loeschen oder
verschmelzen keine Geschaeftsdaten.
Der Backend-CI-Job prueft den Fresh-Deploy auf PostgreSQL 15.

Geprueft:

```bash
cd backend
pnpm install --frozen-lockfile --ignore-scripts
pnpm test:migration-preflight
pnpm --filter @bauplan/database build
pnpm --filter quote-service test:quote-safety
pnpm --filter quote-service build
pnpm audit --prod --audit-level high
```

Ergebnis: 11 Quote-Sicherheitstests gruen, Quote-Service-TypeScript-Build gruen
und keine bekannten produktiven Backend-Schwachstellen. Der Fresh-Deploy wird
im Backend-CI-Job mit `MIGRATION_BASELINE_MODE=fresh` gegen PostgreSQL 15
geprueft; lokal war Docker Desktop bei der Abschlusskontrolle nicht gestartet.

Vor einem separaten Backend-Commit:

```bash
npm run changeset:backend:list
npm run changeset:backend:diff
npm run changeset:backend
```

Das Backend-Gate validiert ausschliesslich gestagte Dateien gegen die
dokumentierten Backend-Sicherheitsdateien. Beta- und Backend-Allowlist duerfen
keine Datei gemeinsam enthalten.

## Empfohlenes Vorgehen Vor Commit

Vor einem spaeteren Commit nur nach ausdruecklichem Befehl `committen`:

```bash
npm run quality:beta
npm run changeset:beta
npm run changeset:beta:worktree
npm run changeset:beta:foreign
npm run changeset:summary
npm run changeset:beta:list
npm run changeset:beta:imports
npm run changeset:beta:diff
```

`npm run changeset:beta:worktree` prueft den gesamten Dirty-Worktree und darf
rot sein, solange bewusst fremde oder unabhaengige Dateien ausserhalb dieses
Beta-Changesets offen bleiben. Das Commit-Gate bleibt `npm run
changeset:beta`, weil es nur die tatsaechlich gestagten Dateien blockiert.
`npm run changeset:beta:list` gibt die dirty Beta-Dateien aus, die laut Guard
zum dokumentierten Changeset gehoeren, staged aber nichts.
`npm run changeset:beta:foreign` gibt die fremden Dirty-Dateien gruppiert aus,
ohne rot zu laufen und ohne Dateien zu veraendern. Das ist die Sortierhilfe
fuer die separaten Cleanup-Bloecke. Der Report zeigt Git-Statuskennzeichen.
Stand 24.07.2026 sind es 157 fremde Dateien: 99 geaenderte und 58
ungetrackte. Der dokumentierte Beta-Block enthaelt 103 Dirty-Dateien; seine
TypeScript-Import-Closure ist vollstaendig. Von den Fremddateien bilden 18 den eigenen geprueften
Backend-Sicherheitsblock. Lokale Audit- und PDF-Pruefausgaben unter `tmp/` sind ignoriert
und kein Staging-Kandidat mehr. Der Report trennt
Navigation/Suche, Modul-State-Hooks, alte Kernseiten (`old-core-page`),
eindeutig ausgeblendete Komponenten (`component-alt`) und gemeinsame
UI-Komponenten. Ausserdem werden Bootstrap-Fallback,
gemeinsame Context-Dateien und gemeinsame Type-Reexports separat ausgewiesen,
damit der Page-/Component-Cleanup nicht mit Legacy-, Service- oder
Release-Arbeit vermischt wird. Backend-Security und alte Cloud-Frontend-
Services sind eigene Gruppen. Sichtbar benoetigte LV-Kalkulationsdateien sind
nach Import-Closure in den Beta-Block verschoben; generische `page`,
`component`, `lv-calculation` oder `other`-Restgruppen bleiben nicht uebrig.
`npm run changeset:summary` gibt denselben Stand kompakt mit Gesamt-, Beta-,
Fremd- und Staging-Zahl sowie den Gruppensummen aus.
`npm run changeset:beta:imports` folgt TypeScript-Alias-, statischen und
dynamischen Imports ab `src/main.tsx` und blockiert erreichbare Dirty-Dateien,
die in der Beta-Allowlist fehlen. Der Check ist Bestandteil von
`npm run quality:beta`.
`FilterPresetManager` und `RecurrenceEditDialog` laufen
nun unter `component-alt`, weil sie nur an alten Kalender-/Projekt-Altpfaden
haengen. `ProtectedRoute` ist wegen des sichtbaren Desktop-Beta-Einstiegs Teil
des dokumentierten Beta-Changesets; `AppointmentDialog` und die Termin-Services
sind wegen der entkoppelten `AppointmentFormData`-Typen ebenfalls Teil dieses
Changesets.
`npm run changeset:beta:diff` fuehrt `git diff --check` nur fuer die
dokumentierten Beta-Dateien aus. Der volle `git diff --check` bleibt erst nach
Bereinigung der fremden Dirty-Worktree-Dateien sinnvoll.

Falls der Installer-Kandidat final abgenommen werden soll:

```bash
npm run quality:desktop-beta:installer
npm run release:beta:docs
```

Das Installer-Gate fuehrt `npm run release:beta:docs:update` bereits aus und
aktualisiert ausschliesslich den markierten Beobachtungsblock in `docs/RELEASE_0.0.2-beta.17.md`,
`docs/DESKTOP_BETA_STATUS.md`, `docs/DESKTOP_BETA_MANUAL_QA.md` und
`docs/RELEASE_v0.0.1_CHECKLIST.md`. `npm run release:beta:docs` bleibt die
schnelle reine Nachpruefung gegen die Installer-Datei und `release/beta.yml`.
Beide Befehle fuehren vorher `test:release-artifact-docs` aus. Historische
QA-Daten und Freigaben werden nicht aktualisiert; siehe [Release-Pipeline](DESKTOP_RELEASE_PIPELINE.md).

## Commit-Vorschlag

Wenn der Benutzer ausdruecklich `committen` sagt, waere fuer diesen
zusammenhaengenden Beta-Patch ein passender Commit:

```bash
git commit -m "stabilize(beta): harden desktop release gates"
```

Kein automatisches Staging, kein Commit und kein Push ohne diesen expliziten
Befehl.
