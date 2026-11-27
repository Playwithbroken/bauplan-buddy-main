const fs = require('node:fs');
const path = require('node:path');

// Candidate release ownership, NOT a shipping approval or a coverage claim.
// Exact files only. Tests are related evidence; limitations remain release work.
const productGroups = [
  {
    id: 'company-account-shell',
    files: [
      'src/components/LayoutWithSidebar.tsx',
      'src/components/business-partner/CentralCompanyData.tsx',
      'src/components/onboarding/FirstLoginSetup.tsx',
      'src/components/auth/useLoginPageState.ts',
      'src/components/ui/password-visibility-toggle.tsx',
      'src/contexts/AccountWorkspace.tsx',
      'src/components/settings/TeamMembersBoard.tsx',
      'src/components/settings/TenantBrandingCard.tsx',
      'src/components/settings/CompanyProfileDialog.tsx',
      'src/domain/companyProfileDetails.ts',
      'src/components/ui/badge.tsx',
      'src/components/ui/page-patterns.tsx',
      'src/domain/authSecurity.ts',
      'src/domain/authSessionBoundary.ts',
      'src/hooks/useTheme.ts',
      'src/services/api/organizationProfile.api.ts',
      'src/services/api/companyStorage.api.ts',
      'src/services/brandingService.ts',
      'src/services/supabaseAuthService.ts',
      'src/services/accessibilityService.ts',
    ],
    tests: ['src/services/api/companyStorage.api.test.ts', 'src/domain/authSecurity.test.ts', 'src/components/auth/ProductAccountPages.test.tsx', 'src/components/onboarding/FirstLoginSetup.test.tsx', 'src/components/settings/TenantBrandingCard.test.tsx', 'src/components/settings/CompanyProfileDialog.test.tsx', 'src/domain/companyProfileDetails.test.ts', 'src/serviceWorkerProfileCache.test.ts', 'src/services/apiClient.session.test.ts', 'src/contexts/AuthContext.session.test.tsx', 'src/contexts/AccountWorkspace.test.tsx', 'src/domain/authSessionBoundary.test.ts', 'src/services/api/organizationProfile.api.test.ts', 'src/pages/LoginPage.test.tsx', 'src/app-capabilities.test.ts', 'src/components/business-partner/CentralCompanyData.test.tsx', 'src/services/accessibilityService.test.ts'],
    limitations: 'Direct first-login/profile/branding tests cover account changes, completion, colors-only patches and controlled company-details edits. Details use SQL compare-and-set for touched fields; old logo comparison uses a hash under the organization row lock. Session tests reject stale responses and guard logout/token renewal. Query clients and rendered windows are scoped by account, known authorization and login session; refresh retains the workspace. Default mutations fail offline rather than queue for reconnect. A shared/tab logout barrier blocks cookie/provider restoration after failed logout; verified explicit login alone advances the revision. API authentication requests have a ten-second network/body deadline, and rejected credentials survive UI remount. The expanded six-case Chromium probe also checks fresh reloads, two tabs and the real login form. This is local app isolation, not proof of server-wide revocation or bounded SDK operations. Three Chromium AuthProvider/query/dialog/draft cases use synthetic HTTP and blocked workers. Six separate real Chromium worker cases reproduce the old cross-account API cache and verify v3 update, network-only private requests and preserved unsent IndexedDB work. Legacy profile/color patches still use last-write-wins. Nine dedicated real local Supabase/JWT/gateway acceptance cases now pass in Chromium and a freshly built isolated Electron package: two tenants/windows, denied credentials, interrupted provider logout with still-valid remote session, blocked reload/native restart and deliberate re-login; no business mutation. Hosted-provider/cookie-API/physical-device acceptance, server-wide revocation, server-driven permission refresh, full local-data/global-singleton privacy, scoped offline replay, notifications and normal installer/update acceptance remain open. Register access is an external user-driven portal link, not an automatic search API.',
  },
  {
    id: 'dialog-draft-safety',
    files: [
      'src/components/invoice/DocumentDialog.tsx',
      'src/components/ui/dialog-safety.tsx',
      'src/components/ui/form-draft-notice.tsx',
      'src/contexts/DialogAccountContext.tsx',
      'src/domain/dialogDraftFields.ts',
      'src/domain/dialogWindowGeometry.ts',
      'src/hooks/useDialogFieldSafety.ts',
      'src/hooks/useFormChanges.ts',
      'src/hooks/useScopedFormDraft.ts',
    ],
    tests: ['src/components/invoice/DocumentDialog.test.tsx', 'src/components/ui/dialog-window.test.tsx', 'src/domain/dialogDraftFields.test.ts', 'src/domain/dialogWindowGeometry.test.ts'],
    limitations: 'Synthetic DOM/session-storage tests do not replace native Windows multi-window, touch, account-switch and interruption QA. A session draft is not a durable backup.',
  },
  {
    id: 'document-templates-pdf',
    files: [
      'src/components/business-partner/BusinessPartnerCustomerSelect.tsx',
      'src/components/invoice/InvoicePdfControls.tsx',
      'src/components/settings/DocumentTemplateFields.tsx',
      'src/components/settings/DocumentTemplateOverrideEditor.tsx',
      'src/components/settings/DocumentTemplateSettings.tsx',
      'src/components/settings/LetterheadPicker.tsx',
      'src/components/settings/PdfLetterheadToggle.tsx',
      'src/domain/letterheadImport.ts',
      'src/components/ui/signature-pad.tsx',
      'src/domain/businessPartnerAddress.ts',
      'src/domain/deliverySignature.ts',
      'src/domain/documentAdjustment.ts',
      'src/domain/documentOrientation.ts',
      'src/domain/documentTemplates.ts',
      'src/domain/invoicePdf.ts',
      'src/domain/quotePdf.ts',
      'src/services/api/documentTemplates.api.ts',
    ],
    tests: ['src/components/settings/DocumentTemplateSettings.test.tsx', 'src/services/api/documentTemplates.api.test.ts', 'src/components/settings/LetterheadPicker.test.tsx', 'src/components/settings/PdfLetterheadToggle.test.tsx', 'src/domain/letterheadImport.test.ts', 'src/components/ui/signature-pad.test.tsx', 'src/domain/invoicePdf.test.ts', 'src/domain/quotePdf.test.ts', 'src/domain/deliveryNotePdf.test.ts', 'src/domain/purchaseOrderPdf.test.ts', 'src/domain/postalAddress.test.ts'],
    limitations: 'Direct import/picker/paper-choice and API tests cover scope changes, decoding limits, atomic stationery requests and unknown acknowledgements. An isolated PostgreSQL rehearsal covers rollback and competing bulk/single saves; browser fixtures use the real settings/API client with synthetic HTTP and blocked service workers. Existing company preset remains an explicit optional choice. Provider/JWT, installed desktop, offline-cache behaviour, physical print, multi-device and phone-signature acceptance remain separate evidence, not legal or e-invoice certification.',
  },
  {
    id: 'quote-catalog-calculation',
    files: [
      'src/components/forms/EnhancedQuoteCreation.tsx',
      'src/components/position-catalog/CompanyPositionPicker.tsx',
      'src/components/position-catalog/positionCatalogForm.ts',
      'src/components/position-catalog/PositionCatalogPanel.tsx',
      'src/components/position-catalog/WageAndRecipeCatalogPanel.tsx',
      'src/components/quote/CentralCalculationAssistant.tsx',
      'src/components/quote/CentralDictationPanel.tsx',
      'src/components/quote/CentralTenderImportPanel.tsx',
      'src/components/quote/Model3dMeasurementDialog.tsx',
      'src/components/quote/companyTemplateQuoteItem.ts',
      'src/components/quote/QuoteDraftEditDialog.tsx',
      'src/components/quote/QuotePresence.tsx',
      'src/services/api/quotePresence.api.ts',
      'src/services/api/calculationCatalogApi.ts',
      'src/components/quote/QuoteItemsEditor.tsx',
      'src/components/quote/QuoteOverviewCard.tsx',
      'src/components/quote/QuoteRevisionComparisonDialog.tsx',
      'src/components/quote/QuoteRevisionDialog.tsx',
      'src/components/quote/TenderAutomaticCalculationPanel.tsx',
      'src/components/quote/useQuotesPageState.ts',
      'src/domain/actualCostLearning.ts',
      'src/domain/calculationAssistantDraft.ts',
      'src/domain/calculationAssistantRecovery.ts',
      'src/domain/calculationDictation.ts',
      'src/domain/calculationTenderImport.ts',
      'src/domain/model3dMeasurement.ts',
      'src/domain/quoteDraft.ts',
      'src/domain/quoteRevisionComparison.ts',
      'src/domain/tenderAutomaticCalculation.ts',
      'src/domain/tenderTechnicalMatch.ts',
      'src/pages/Quotes.tsx',
    ],
    tests: ['src/components/quote/QuotePresence.test.tsx', 'src/services/api/quotePresence.api.test.ts', 'src/components/quote/QuoteOverviewCard.test.tsx', 'src/components/forms/EnhancedQuoteCreation.test.tsx', 'src/components/position-catalog/CompanyPositionPicker.test.tsx', 'src/components/position-catalog/PositionCatalogPanel.test.tsx', 'src/components/position-catalog/WageAndRecipeCatalogPanel.test.tsx', 'src/components/position-catalog/positionCatalogForm.test.ts', 'src/components/quote/companyTemplateQuoteItem.test.ts', 'src/components/quote/CentralCalculationAssistant.test.tsx', 'src/components/quote/TenderAutomaticCalculationPanel.test.tsx', 'src/components/quote/QuoteDraftEditDialog.test.tsx', 'src/components/quote/QuoteRevisionDialog.test.tsx', 'src/components/quote/QuoteRevisionComparisonDialog.test.tsx', 'src/components/quote/useQuotesPageState.test.tsx', 'src/domain/actualCostLearning.test.ts', 'src/domain/calculationAssistantDraft.test.ts', 'src/domain/calculationDictation.test.ts', 'src/domain/calculationRecipes.test.ts', 'src/domain/calculationTenderImport.test.ts', 'src/domain/model3dMeasurement.test.ts', 'src/domain/quoteDraft.test.ts', 'src/domain/quoteRevisionComparison.test.ts', 'src/domain/tenderAutomaticCalculation.test.ts', 'src/components/modules/CentralWorkspacePage.test.tsx', 'src/services/api/quotes.api.test.ts'],
    limitations: 'Quotes remains a compatibility page behind the exact central-workspace boundary. Explicit catalog selection appends customer-facing text and selling values for the supported 19-percent quote context; private catalog costs are excluded. Internal labor rates can be manually overridden per row and restored from the scoped session draft; they are not a wage-group master or a centrally stored recipe. Real local JWT/gateway/SQL probes cover tenant/role/private-cost boundaries, catalog adoption, independent rates, recovery and one unsent quote in Chromium and the isolated Windows package. Suggestions and calculations still require reviewed firm data and real commercial acceptance; template/revision helpers are mocked in parts of the form tests. A separate quote-draft presence adapter uses the shared invoice lifecycle core and quote-bound expiring SQL leases. The quote editor publishes fixed focus keys for the three areas and for inputs of saved positions. ADMIN/MANAGER/USER use verified active membership. Read-only, used, revised and converting quotes report viewing. The write version remains authoritative. Versioned wage/material rates, central PDF/X83 linkage, dictation, hosted/installed company acceptance and persistent cost provenance remain open.',
  },
  {
    id: 'customer-confirmations',
    files: [
      'src/components/dialogs/OrderConfirmationDialog.tsx',
      'src/components/order-confirmation/CustomerOrderConfirmationBoard.tsx',
      'src/components/order-confirmation/CustomerOrderConfirmationDialog.tsx',
      'src/components/order-confirmation/documentAmount.ts',
      'src/services/api/customerOrderConfirmationApi.ts',
    ],
    tests: ['src/components/dialogs/OrderConfirmationDialog.test.tsx', 'src/components/order-confirmation/customerOrderConfirmation.test.tsx'],
    limitations: 'Client unit tests mock the API. Bounded real local JWT/gateway/SQL full-order chains pass in Chromium and an isolated fresh Windows package: replay races, frozen snapshots, selected role/tenant guards and targeted transport loss with explicit readback. Seven API monetary cases plus two UI chains additionally cover reverse-charge evidence/review, manual standard-zero notes, fixed/percentage terms, combined position/document adjustments and half-cent rounding. Zero-tax note/rate errors are blocked before creation; manual zero tax remains an unresolved XML category and central XML export stays disabled. Hosted/real-network/multi-device operation, offline queues, partial billing, conformity, tax applicability acceptance and installed company rollout remain separate gates; see BETA_TEST_GATE.md.',
  },
  {
    id: 'invoices-worksheets-payments',
    files: [
      'src/components/dialogs/InvoiceGenerationDialog.tsx',
      'src/components/invoice/InvoiceEmailDialog.tsx',
      'src/components/invoice/InvoicePaymentsDialog.tsx',
      'src/components/invoice/OriginalDocumentPreviewDialog.tsx',
      'src/components/invoice/PartialCancellationPreview.tsx',
      'src/components/invoice/SupplierAllocationHistory.tsx',
      'src/components/invoice/SupplierAllocationReviewDialog.tsx',
      'src/components/invoice/SupplierBankReviewDialog.tsx',
      'src/components/invoice/SupplierPaymentAction.tsx',
      'src/components/invoice/SupplierPaymentHistory.tsx',
      'src/components/invoice/WorkSheetBoard.tsx',
      'src/domain/invoiceCreationTotals.ts',
      'src/domain/bookkeepingView.ts',
      'src/domain/invoiceEInvoiceDetails.ts',
      'src/components/invoice/InvoiceEInvoiceDetailsDialog.tsx',
      'src/services/api/invoiceEInvoiceDetails.api.ts',
      'src/components/invoice/InvoiceXmlPreviewPanel.tsx',
      'src/services/api/invoiceXmlPreview.api.ts',
      'src/services/api/invoicePresence.api.ts',
      'src/components/invoice/InvoicePresence.tsx',
      'src/components/realtime/DocumentPresence.tsx',
      'src/services/api/documentPresenceOverview.ts',
      'src/pages/CentralInvoices.tsx',
      'src/services/api/fieldServiceApi.ts',
      'src/services/api/invoicePaymentsApi.ts',
      'src/services/api/invoiceWorkflowApi.ts',
      'src/services/api/supplierBankReviewApi.ts',
      'src/services/invoiceGenerationService.ts',
    ],
    tests: ['src/components/dialogs/InvoiceGenerationDialog.test.tsx', 'src/services/api/invoiceWorkflowApi.test.ts', 'src/domain/invoiceCreationTotals.test.ts', 'src/domain/orderBillingSchedule.test.ts', 'src/components/invoice/InvoiceEmailDialog.test.tsx', 'src/components/invoice/InvoicePaymentsDialog.test.tsx', 'src/components/invoice/WorkSheetBoard.test.tsx', 'src/pages/CentralInvoices.test.tsx', 'src/services/api/invoicePaymentsApi.test.ts', 'src/services/api/supplierBankReviewApi.test.ts', 'src/services/__tests__/invoiceGenerationService.test.ts', 'src/components/invoice/InvoiceEInvoiceDetailsDialog.test.tsx', 'src/services/api/invoiceEInvoiceDetails.api.test.ts', 'src/components/invoice/InvoiceXmlPreviewPanel.test.tsx', 'src/services/api/invoiceXmlPreview.api.test.ts', 'src/services/api/invoicePresence.api.test.ts', 'src/components/invoice/InvoicePresence.test.tsx'],
    limitations: 'Generation has direct UI/input/API-contract evidence; central-page tests still mock the dialog. A bounded real local JWT/gateway/SQL rehearsal verifies explicit versioned E-invoice facts, immutable history, lost-response readback and dispatch locking. The optional complete EM endpoint/contact group uses data format 2; format 1 stays readable and the service rejects downgrades that lose stored contacts. No deliverability or Peppol registration check. The lab queues one synthetic dispatch without a mail worker or external delivery. New PDF outputs render the saved facts with an explicit print policy; prior dispatches without that policy retain their previous output. Explicit temporary XML draft diagnostics run the pinned KoSIT validator for unused EUR/DE/V2 generic-V1 drafts with a saved German seller VAT ID and positive standard rates or explicitly evidenced/confirmed reverse charge with a frozen German buyer VAT ID. They bind the tax evidence, actor and confirmation timestamp and discard source changes during validation even if XML is identical. They do not persist a validation receipt or enable XML download, release or dispatch. A separate output-only adapter also verifies one hash-bound INVOICED format-1 AB and its exact invoice rows/parties/totals; original line VAT and NULL generic snapshot are retained. Actual KoSIT checks accept or reject the unchanged amounts. The verified single-rate AB path also supports fixed/percentage document allowances or charges with original line nets and the existing document VAT policy. Unknown legacy calculations, generic adjustment metadata and unclassified zero tax stay blocked. A separate explicit checkpoint command revalidates, locks/re-reads the source and stores an immutable versioned VALIDATED_XML_DRAFT copy with original XML/report bytes, exact hashes, actor/time and idempotent recovery. Authorized downloads return saved bytes, including clearly historical copies, without recalculation. It does not finalize the invoice or enable dispatch. Final issuance/archive approval, accounting, hosted multi-device and installed-update acceptance remain open. A separate authenticated invoice presence banner now uses shared expiring SQL leases with verified provider-to-internal-user mapping in preflight/details dialogs. It shows profile names and viewing/editing status, drops old-scope responses and reports uncertainty on failure. Five fixed invoice-details areas show a named color outline on peer input focus, with metadata-only keys and independent expiry per active area/tab. No position-field or planning presence, exclusive locks or collaborative value editing; existing write conflicts remain independent. Same-tab markers and client retries do not replace server idempotency.',
  },
  {
    id: 'bank-import-matching',
    files: [
      'src/components/invoice/BankCsvProfiles.tsx',
      'src/components/invoice/BankPaymentMatchDialog.tsx',
      'src/components/invoice/BankReceiptCreatePanel.tsx',
      'src/components/invoice/BankStatementImportDialog.tsx',
      'src/components/invoice/CamtDetailReviewPanel.tsx',
      'src/services/api/bankCamtDetailApi.ts',
      'src/services/api/bankCsvProfileApi.ts',
      'src/services/api/bankPaymentMatchApi.ts',
      'src/services/api/bankStatementApi.ts',
    ],
    tests: ['src/components/invoice/BankCsvProfiles.test.tsx', 'src/components/invoice/BankPaymentMatchDialog.test.tsx', 'src/components/invoice/BankReceiptCreatePanel.test.tsx', 'src/components/invoice/BankStatementImportDialog.test.tsx', 'src/services/api/bankCsvProfileApi.test.ts', 'src/services/api/bankPaymentMatchApi.test.ts', 'src/services/api/bankStatementApi.test.ts', 'src/domain/bankMatching.test.ts', 'src/domain/bankTransactions.test.ts'],
    limitations: 'Synthetic CSV and API tests, not a live bank connection or real payment posting. Multi-account isolation, retries and reconciliation need backend acceptance.',
  },
  {
    id: 'procurement-document-inbox',
    files: [
      'src/domain/businessPartnerSignature.ts',
      'src/components/operations/DocumentInboxPanel.tsx',
      'src/components/operations/DocumentInboxLinksDialog.tsx',
      'src/services/api/documentInboxLinks.api.ts',
      'src/components/operations/useDocumentInboxSearch.ts',
      'src/components/operations/DeliveryNoteAllocation.tsx',
      'src/components/operations/DeliveryNoteReviewDialog.tsx',
      'src/components/operations/DocumentInboxExtractionDialog.tsx',
      'src/components/operations/DocumentInboxReprocessDialog.tsx',
      'src/components/operations/OrderDocumentReviewDialog.tsx',
      'src/components/operations/SupplierDeliveryOverview.tsx',
      'src/domain/supplierDeliveryOverview.ts',
    ],
    tests: ['src/domain/businessPartnerSignature.test.ts', 'src/components/operations/useDocumentInboxSearch.test.tsx', 'src/services/api/documentInboxSearch.api.test.ts', 'src/components/operations/DocumentInboxLinksDialog.test.tsx', 'src/services/api/documentInboxLinks.api.test.ts', 'src/components/operations/DocumentInboxPanel.test.tsx', 'src/components/operations/DeliveryNoteAllocation.test.tsx', 'src/components/operations/DeliveryNoteReviewDialog.test.tsx', 'src/components/operations/DocumentInboxExtractionDialog.test.tsx', 'src/components/operations/DocumentInboxReprocessDialog.test.tsx', 'src/components/operations/OrderDocumentReviewDialog.test.tsx', 'src/components/operations/SupplierDeliveryOverview.test.tsx', 'src/domain/supplierDeliveryOverview.test.ts'],
    limitations: 'Supplier-document extraction, multi-order receipt and missing-quantity checks use mocked API fixtures. OCR/mail quality and transactional receipt/invoice matching need real documents and a real backend. The bounded local plain-text signature parser proposes source-backed contact fields; review fills only empty new-customer/supplier fields with atomic addresses and explicit country confirmation. It does not verify identity, enrich from the internet, connect a mailbox, import bank/tax data or modify existing partner records. Loaded-contact email/name hints require explicit review before a further creation and invalidate it after input or matched-record changes; they are not server-wide uniqueness or concurrent-create protection, and never merge roles or records. Signature/duplicate-review flags are excluded from commercial payloads and draft restoration; physical clipboard, broader real signatures and hosted company acceptance remain separate gates.',
  },
  {
    id: 'management-agenda',
    files: [
      'src/components/dashboard/CompanyWorkAndCapacityPanel.tsx',
      'src/components/dashboard/ManagementBankEvidencePanel.tsx',
      'src/components/dashboard/ManagementBankPaymentsPanel.tsx',
      'src/components/dashboard/ManagementBankSourceDialog.tsx',
      'src/components/dashboard/ManagementDocumentDialog.tsx',
      'src/components/dashboard/ManagementDuePanel.tsx',
      'src/components/dashboard/ManagementEvidencePanel.tsx',
      'src/components/dashboard/PersonalAgenda.tsx',
      'src/components/dashboard/SupplierPayablePanel.tsx',
      'src/domain/managementDue.ts',
      'src/domain/reportMoney.ts',
      'src/pages/CentralCalendar.tsx',
      'src/pages/CentralManagement.tsx',
      'src/services/api/managementReportApi.ts',
      'src/services/api/personalAgenda.api.ts',
    ],
    tests: ['src/pages/CentralManagement.test.tsx', 'src/components/dashboard/PersonalAgenda.test.tsx', 'src/services/api/managementReportApi.test.ts', 'src/services/api/personalAgenda.api.test.ts'],
    limitations: 'Monthly/yearly document reports and agenda tests use synthetic server responses. Document balance is not profit or a certified BWA; accounting reconciliation and real role isolation remain open.',
  },
  {
    id: 'central-project-cost-labor',
    files: [
      'src/hooks/api/useProjects.ts',
      'src/components/project/CentralProjectCostView.tsx',
      'src/components/project/CentralProjectLaborView.tsx',
      'src/components/project/PersonalProjectLabor.tsx',
      'src/services/api/personalLabor.api.ts',
        'src/components/project/CentralProjectTeam.tsx',
        'src/components/project/CentralProjectTasks.tsx',
        'src/pages/CentralProjectPlan.tsx',
        'src/pages/CentralWeekPlan.tsx',
        'src/components/project/PlanWindowButton.tsx',
        'src/services/api/companyWeekPlan.api.ts',
        'src/components/project/ProjectSurfaceWork.tsx',
        'src/components/project/ProjectSectionLogistics.tsx',
        'src/services/api/projectTaskPresence.api.ts',
        'src/components/project/CentralProjectCalendar.tsx',
        'src/components/project/CentralProjectCapacity.tsx',
        'src/services/api/projectCapacity.api.ts',
        'src/components/project/CentralProjectHours.tsx',
        'src/services/api/projectHours.api.ts',
        'src/components/project/CentralTaskHours.tsx',
        'src/services/api/taskHours.api.ts',
        'src/services/api/projectTasks.api.ts',
        'src/services/api/projectSurfaceWork.api.ts',
        'src/services/api/projectSectionLogistics.api.ts',
      'src/components/project/ProjectCreationForm.tsx',
      'src/components/project/ProjectOverviewCard.tsx',
      'src/components/project/SiteMonitorDialog.tsx',
      'src/components/project/projectOverview.ts',
      'src/components/project/useProjectsPageState.ts',
      'src/domain/siteMonitor.ts',
      'src/pages/Projects.tsx',
      'src/services/api/projectCosts.api.ts',
      'src/services/api/projectLabor.api.ts',
      'src/services/api/projects.api.ts',
      'src/services/projectService.ts',
    ],
    tests: ['src/components/project/ProjectOverviewCard.test.tsx', 'src/components/project/SiteMonitorDialog.test.tsx', 'src/domain/siteMonitor.test.ts', 'src/components/project/CentralProjectCostView.test.tsx', 'src/components/project/CentralProjectLaborView.test.tsx', 'src/components/project/PersonalProjectLabor.test.tsx', 'src/services/api/personalLabor.api.test.ts', 'src/components/project/CentralProjectTeam.test.tsx', 'src/components/project/CentralProjectTasks.test.tsx', 'src/components/project/CentralProjectCapacity.test.tsx', 'src/services/api/projectCapacity.api.test.ts', 'src/components/project/CentralProjectHours.test.tsx', 'src/services/api/projectHours.api.test.ts', 'src/components/project/CentralTaskHours.test.tsx', 'src/services/api/taskHours.api.test.ts', 'src/services/api/projectTasks.api.test.ts', 'src/pages/Projects.costs.test.tsx', 'src/services/api/projectCosts.api.test.ts', 'src/services/api/projectLabor.api.test.ts', 'src/components/modules/CentralWorkspacePage.test.tsx', 'src/hooks/__tests__/useProjects.api.test.tsx', 'src/services/projectService.test.ts', 'src/services/api/projects.api.test.ts', 'src/components/project/ProjectCreation.test.tsx'],
    limitations: 'Projects remains a compatibility page. Scoped UI/API/draft tests use synthetic fixtures; production-handler HTTP and run-owned PostgreSQL checks are not an existing-company rollout. Staff budgets/eligible-day allocations are not exact shifts. Full current project budget compares with approved time, pending/cancelled separate, missing plan unknown; monthly evidence uses work month/current approval, not historical close. Optional task attribution is explicit at labor creation, tenant/project-bound and immutable; historical unassigned records are not backfilled. Management UI selects task, keeps scoped draft/idempotency after uncertain creation. SELF shows own current tasks/own time, former links aggregate opaquely. No automatic matching, quote baseline, earned value or remaining-work forecast. Own USER entry/pending cancellation uses a cost-free read projection and immutable scoped retry drafts; real mobile acceptance remains open. Exact shifts/machines/automatic scheduling/critical path and measured progress remain open. Real local JWT/multi-account/browser and isolated unpacked Windows employee labs pass, including committed-response loss, own cancellation and draft isolation. USER project reads redact financial relations; physical phone/touch and real company upgrade/restore acceptance remain open; see PROJECT_DETAILS_CONTRACT.md.',
  },
  {
    id: 'compatibility-dependencies',
    files: [
      'src/components/dialogs/AdvancedDocumentManager.tsx',
      'src/components/dialogs/QuoteToProjectConverter.tsx',
      'src/components/RecurrenceOptions.tsx',
      'src/components/revisions/QuoteRevisionManager.tsx',
      'src/components/SyncStatusIndicator.tsx',
      'src/components/templates/QuoteTemplatesManager.tsx',
      'src/services/api.ts',
      'src/services/localFileStorageService.ts',
      'src/services/mobileUIService.ts',
      'src/services/procurementService.ts',
      'src/services/projectTemplateService.ts',
    ],
    tests: ['src/components/modules/CentralWorkspacePage.test.tsx', 'src/components/forms/EnhancedQuoteCreation.test.tsx', 'src/pages/Projects.costs.test.tsx', 'src/domain/appointments.test.ts'],
    limitations: 'Dependency ownership only: these tests mock several helpers or test adjacent domain logic, not the full implementations. The conservative graph also follows type imports. No new routes, legacy migration or multi-tenant/offline release approval is implied.',
  },
  {
    id: 'project-archive-budget-drawings',
    files: [
      'src/components/project/ProjectArchivePanel.tsx',
      'src/components/project/CentralProjectSollIstView.tsx',
      'src/components/project/CentralProjectCostPlan.tsx',
      'src/components/project/CentralProjectAdjustmentView.tsx',
      'src/components/project/CentralProjectDrawings.tsx',
      'src/services/api/projectDrawings.api.ts',
      'src/services/api/projectCostPlan.api.ts',
      'src/services/api/projectCostAdjustments.api.ts',
      'src/domain/quoteCalculationArchive.ts',
      'src/services/quoteCalculationArchive.ts',
      'src/hooks/useCalculationArchive.ts',
    ],
    tests: [
      'src/components/project/ProjectArchivePanel.test.tsx',
      'src/components/project/CentralProjectSollIstView.test.tsx',
      'src/components/project/CentralProjectCostPlan.test.tsx',
      'src/components/project/CentralProjectAdjustmentView.test.tsx',
      'src/components/project/CentralProjectDrawings.test.tsx',
      'src/domain/quoteCalculationArchive.test.ts',
    ],
    limitations: 'Existing project archive, cost/budget and drawing sources are now explicitly owned. UI tests use mocked company services; the archive test additionally writes and reads real temporary files through the Electron archive module. They cover the stated input, scope and display cases, not all HTTP endpoints, browser folder permissions, production migrations, financial correctness or workshop acceptance. No shipping permission is added.',
  },
  {
    id: 'order-project-handoff',
    files: [
      'src/components/order-confirmation/OrderAdvanceReceiptPreview.tsx',
      'src/components/quote/CentralQuoteProjectDialog.tsx',
    ],
    tests: [
      'src/components/order-confirmation/OrderAdvanceReceiptPreview.test.tsx',
      'src/components/quote/CentralQuoteProjectDialog.test.tsx',
    ],
    limitations: 'Mocked UI evidence covers date-bound advance receipt previews, stale replies and acknowledged accepted-offer conversion. Actual tax treatment, database idempotency and the production offer/order/invoice chain require their separate backend and company acceptance.',
  },
  {
    id: 'personal-dashboard-search',
    files: [
      'src/components/dashboard/PersonalDashboardPanel.tsx',
      'src/services/api/dashboardPreferences.api.ts',
      'src/services/api/sidebarSearch.api.ts',
    ],
    tests: [
      'src/components/dashboard/PersonalDashboardPanel.test.tsx',
      'src/components/search-form.test.tsx',
    ],
    limitations: 'Dashboard preferences and unified sidebar search are linked to their existing UI evidence. Mocked tests cover ordering, hiding, reset, empty results, partial failure and stale replies; they do not prove complete server-side authorization, production search coverage or connected local folder indexing.',
  },
  {
    id: 'update-draft-recovery',
    files: [
      'src/services/updateDraftGuard.ts',
      'src/components/UpdateRestartGuardDialog.tsx',
      'src/components/DraftRecoveryBanner.tsx',
    ],
    tests: [
      'src/services/updateDraftGuard.test.tsx',
      'src/components/DraftRecoveryBanner.test.tsx',
    ],
    limitations: 'Existing tests cover saved/failed drafts, in-flight restart blocking and account-scoped draft listings/discard. They are local UI/registry checks, not proof of native installer updates, power-loss recovery, cross-device draft transfer or full backup restoration.',
  },
];

function validateProductScope({ groups = productGroups, rootDir, baseFiles, backendFiles, testFiles }) {
  if (!Array.isArray(groups) || !groups.length) throw new Error('Product scope must contain explicit groups');
  const root = fs.realpathSync.native(rootDir);
  const sourceRoot = fs.realpathSync.native(path.join(root, 'src'));
  const sourceRelative = path.relative(root, sourceRoot);
  if (!sourceRelative || sourceRelative === '..' || sourceRelative.startsWith(`..${path.sep}`) || path.isAbsolute(sourceRelative)) {
    throw new Error('Product src must remain inside the workspace');
  }
  const base = new Set([...baseFiles].map(file => file.toLowerCase()));
  const backend = new Set([...backendFiles].map(file => file.toLowerCase()));
  const selectedTests = new Set(testFiles);
  const ids = new Set();
  const identities = new Set();
  const files = [];
  const tests = new Set();
  function checkFile(file, isTest) {
    if (typeof file !== 'string' || !/^src\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.tsx?$/.test(file) ||
        /(^|\/)\.\.?($|\/)/.test(file) || /\.(test|spec)\.tsx?$/.test(file) !== isTest) {
      throw new Error(`Invalid explicit product ${isTest ? 'test' : 'source'} path: ${file}`);
    }
    const full = path.join(root, file);
    const real = fs.realpathSync.native(full);
    const relative = path.relative(sourceRoot, real);
    if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative) || !fs.statSync(full).isFile()) {
      throw new Error(`Product file must remain inside src: ${file}`);
    }
    // Reject spelling/case aliases as well as symlinks to another source file.
    if (`src/${relative.replace(/\\/g, '/')}` !== file) throw new Error(`Product file must use its canonical path: ${file}`);
    if (backend.has(file.toLowerCase())) throw new Error(`Product/backend ownership overlap: ${file}`);
    if (isTest && !selectedTests.has(file)) throw new Error(`Product evidence test is outside the beta inventory: ${file}`);
  }
  for (const group of groups) {
    if (!group || typeof group !== 'object' || Array.isArray(group) ||
        Object.keys(group).sort().join(',') !== 'files,id,limitations,tests' ||
        typeof group.id !== 'string' || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(group.id) ||
        typeof group.limitations !== 'string' || !group.limitations.trim() ||
        !Array.isArray(group.files) || !group.files.length || !Array.isArray(group.tests) || !group.tests.length) {
      throw new Error('Product group requires an id, explicit files/tests and limitations');
    }
    if (ids.has(group.id)) throw new Error(`Duplicate product group: ${group.id}`);
    ids.add(group.id);
    for (const file of group.files) {
      checkFile(file, false);
      const identity = file.toLowerCase();
      if (identities.has(identity)) throw new Error(`Duplicate product source ownership: ${file}`);
      if (base.has(identity)) throw new Error(`Product/base ownership overlap: ${file}`);
      identities.add(identity); files.push(file);
    }
    const groupTests = new Set();
    for (const file of group.tests) {
      checkFile(file, true);
      if (groupTests.has(file)) throw new Error(`Duplicate evidence test in ${group.id}: ${file}`);
      groupTests.add(file); tests.add(file);
    }
  }
  const candidate = new Set([...baseFiles, ...files, ...tests]);
  for (const file of selectedTests) {
    if (!candidate.has(file)) throw new Error(`Declared beta test is outside the release candidate: ${file}`);
  }
  return { files, tests: [...tests] };
}

function findUnmappedReachable(entries, closure, allowedFiles, isBlockedPath) {
  return entries.filter(({ filePath }) => !isBlockedPath(filePath) && closure.has(filePath) && !allowedFiles.has(filePath));
}

module.exports = { productGroups, validateProductScope, findUnmappedReachable };


