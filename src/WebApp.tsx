import { parseDocumentLetterhead } from '@/domain/documentTemplates';
import {
  ChangeEvent,
  Component,
  ComponentPropsWithoutRef,
  ErrorInfo,
  forwardRef,
  lazy,
  ReactNode,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  HashRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  BarChart3,
  BriefcaseBusiness,
  Calendar,
  Download,
  FileText,
  FolderOpen,
  LogOut,
  Printer,
  Receipt,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Upload,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { LayoutWithSidebar } from "@/components/LayoutWithSidebar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { FirstLoginSetup } from "@/components/onboarding/FirstLoginSetup";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { applyOrganizationProfile, organizationProfileApi, type OrganizationProfile } from "@/services/api/organizationProfile.api";
import { getEnvVar } from "@/utils/env";
import { LanguageProvider } from "@/contexts/LanguageContext";
import {
  APPOINTMENT_STATUSES,
  getAppointmentSummary,
} from "@/domain/appointments";
import { getDocumentPath, getFileNameFromPath } from "@/domain/documents";
import type { BackupDocumentFile } from "@/domain/documents";
import type { EInvoiceBackupArtifact } from "@/domain/eInvoiceBackup";
import { parseDeliverySignatureDataUrl } from "@/domain/deliverySignature";
import {
  buildTenderCalculationSnapshot,
  normalizeTenderCalculationSnapshot,
  type TenderCalculationRecipe,
} from "@/domain/tenderCalculation";
import {
  defaultCalculationProfile,
  normalizeCalculationProfile,
  type CalculationProfile,
} from "@/domain/calculationProfile";
import {
  formatEuroAmount as formatAmount,
  formatCommercialLineItem,
  getCommercialLineItems,
  getCommercialLineItemsNetAmount,
  parseCommercialLineItemsText,
  serializeCommercialLineItems,
} from "@/domain/lineItems";
import {
  getInvoiceAmounts,
  getInvoiceDiscountDays,
  getInvoiceDiscountPercent,
  getInvoicePaymentTermsDays,
  getInvoiceRequiredFieldCodes,
  getInvoiceTaxRate,
  getNumberInRange,
  isInvoiceOverdue,
  isIsoDateBefore,
  isNumberInRange,
  isValidIsoDate,
  MAX_DISCOUNT_DAYS,
  MAX_DISCOUNT_PERCENT,
  MAX_PAYMENT_TERMS_DAYS,
  localReverseChargeIssue,
} from "@/domain/invoiceConditions";
import type { InvoiceRequiredFieldCode } from "@/domain/invoiceConditions";
import { ThemeProvider } from "@/contexts/ThemeContext";
import {
  buildInvoiceAuditHashPayload,
  calculateLocalAuditHash,
  inspectInvoiceAuditConsistency,
  validateInvoiceAuditJournalChain,
} from "@/domain/invoiceAuditConsistency";
import {
  AuditedWorkspaceTransactionError,
  commitAuditedWorkspaceTransaction,
} from "@/domain/auditedWorkspaceTransaction";
import {
  commitLocalStorageTransaction,
  LocalStorageTransactionError,
} from "@/domain/localStorageTransaction";
import { createLocalStorageWorkspaceRepository } from "@/domain/localStorageWorkspaceRepository";
import { createWorkspaceEntityRepository } from "@/domain/workspaceEntityRepository";
import {
  assessEInvoiceReadiness,
  germanVatIdentifier,
  mapCommercialUnitToUneceCode,
  normalizeReverseChargeConfirmation,
  resolveVatCategoryCode,
  reverseChargeNotice,
} from "@/domain/eInvoiceReadiness";
import type {
  EInvoiceReadinessInput,
  EInvoiceValidatorState,
} from "@/domain/eInvoiceReadiness";
import {
  getQuoteAmounts,
  getQuoteDiscountPercent,
  getQuotePaymentTermsDays,
} from "@/domain/quoteConditions";
import { convertWonQuoteToProject } from "@/domain/quoteProjectConversion";
import { normalizeProjectPhases } from "@/domain/projectPlanningNormalization";
import {
  getMemberDailyActualHours,
  normalizeProjectTimeEntries,
} from "@/domain/projectActuals";
import { normalizeProjectDirectCostEntries } from "@/domain/projectDirectCosts";
import {
  normalizeWorkforceCapacityEvents,
  normalizeWorkforceMembers,
} from "@/domain/workforceCapacityNormalization";
import {
  normalizeProjectBufferPlan,
  normalizeProjectRiskCatalog,
  normalizeProjectRisks,
} from "@/domain/projectRiskNormalization";
import { normalizeWeeklyPlanningApprovals } from "@/domain/steeringDashboardNormalization";
import {
  getIsoWeekForDate,
  getPlanningReleaseGate,
} from "@/domain/planningApproval";
import type {
  ProjectBufferPlan,
  ProjectDirectCostEntry,
  ProjectPhase,
  ProjectRisk,
  ProjectRiskCatalogItem,
  ProjectTimeEntry,
  WeeklyPlanningApproval,
  WorkforceCapacityEvent,
  WorkforceMember,
} from "@/domain/workspace";
import {
  deleteWorkspaceItem,
  updateWorkspaceRelation,
} from "@/domain/relationships";
import { buildTenderImportSession } from "@/domain/tenderImportSession";
import { buildTenderAutomaticCalculationPlan } from "@/domain/tenderAutomaticCalculation";
import type {
  TenderImportSession,
  TenderLineItemCorrection,
} from "@/domain/tenderImportSession";
import type { TenderLineItem } from "@/domain/tenderLv";
import type {
  TenderItemDraft,
  TenderRecipeDraft,
} from "@/components/quote/TenderPositionWorkbench";
import CustomerContactPreview from "@/components/entity/CustomerContactPreview";
import DocumentFileBadges from "@/components/entity/DocumentFileBadges";
import EntityItemHeader, {
  getEntityStatusBadgeClass,
} from "@/components/entity/EntityItemHeader";
import EntityBasicEditFields from "@/components/entity/EntityBasicEditFields";
import CustomerEditFields from "@/components/entity/CustomerEditFields";
import QuoteConditionsEditFields from "@/components/entity/QuoteConditionsEditFields";
import EntityWorkspaceToolbar, {
  type EntitySortMode,
} from "@/components/entity/EntityWorkspaceToolbar";
import { filterTenderLineItems } from "@/domain/tenderPositionFilter";
import type { TenderPositionFilter } from "@/domain/tenderPositionFilter";
import {
  normalizeTenderPlanPageCalibrationRecord,
  normalizeTenderPlanPageCalibrationRecords,
  normalizeTenderPlanReviewRecord,
  normalizeTenderPlanReviewRecords,
  upsertTenderPlanPageCalibration,
  upsertTenderPlanReviewWithRevisionHistory,
} from "@/domain/tenderPlanReview";
import type {
  TenderPlanPageCalibrationRecord,
  TenderPlanReviewRecord,
} from "@/domain/tenderPlanReview";
import {
  createTenderTabularProfile,
  listTenderTabularProfiles,
  normalizeTenderTabularProfile,
} from "@/domain/tenderTabularProfiles";
import type {
  TenderTabularColumnKey,
  TenderTabularProfile,
  TenderTabularProfileSelection,
} from "@/domain/tenderTabularProfiles";
import {
  buildTenderReviewExport,
  getTenderReviewFilenameStem,
  tenderReviewExportToCsv,
} from "@/domain/tenderReviewExport";
import {
  buildBulkTenderTemplateApplication,
  createTenderExperienceRecord,
  createTenderSuggestionAdoption,
  getTenderRecipeTemplateId,
  listTenderRecipeTemplates,
  normalizeTenderExperienceRecord,
  normalizeTenderSuggestionAdoptions,
  reconcileCompanyArchiveExperienceRecords,
  updateTenderRecipeTemplate as updateTenderRecipeTemplateRecord,
} from "@/domain/tenderLearning";
import type {
  TenderExperienceRecord,
  TenderPriceSuggestion,
  TenderSuggestionAdoption,
} from "@/domain/tenderLearning";
import type { CompanyArchiveApprovedExperience } from "@/domain/companyArchiveAnalysisModel";
import type { CompanyArchiveLearningReview } from "@/domain/companyArchiveZip";
import type {
  LocalWorkspace,
  QuotePipelineHistoryEntry,
  QuotePipelineMigrationMapping,
  QuotePipelineSettings,
  WorkspaceCollection,
  WorkspaceItem,
} from "@/domain/workspace";
import {
  defaultQuotePipelineSettings,
  buildQuotePipelineHistoryEntries,
  getQuotePipelineWarnings,
  getWeightedQuoteAmount,
  isClosedQuote,
  isWonQuote,
  normalizeQuotePipelineSettings,
  quotePipelineStatuses,
  type QuotePipelineUpdate,
} from "@/domain/quotePipeline";
import {
  createEmptyPostalAddress,
  formatPostalAddress,
  normalizeOptionalPostalAddress,
  normalizePostalAddress,
} from "@/domain/postalAddress";
import {
  inspectBankTransactions,
  mergeBankTransactions,
  parseBankImport,
} from "@/domain/bankTransactions";
import type { BankTransaction } from "@/domain/bankTransactions";
import { findAutomaticBankMatch } from "@/domain/bankMatching";
import type { ExcelCalculationQuoteDraft } from "@/components/quote/excelCalculationWorkflow";
import { getPrintLayout } from "@/components/settings/printLayout";
import {
  canTransitionDeliveryNote,
  canTransitionPurchaseOrder,
  canTransitionSupplierInvoice,
  buildSupplierInvoiceMatch,
  defaultCostCenters,
  defaultRoleProfiles,
  getOpenPurchaseCommitment,
  hasOperationsPermission,
  normalizeCostCenters,
  normalizeDeliveryNotes,
  normalizeGoodsReceipts,
  normalizePurchaseOrders,
  normalizeRoleProfiles,
  normalizeSupplierInvoices,
  reconcilePurchaseOrdersWithGoodsReceipts,
  type CreateGoodsReceiptInput,
  type CreateDeliveryNoteInput,
  type CreatePurchaseOrderInput,
  type CreateSupplierInvoiceInput,
  type DeliveryNoteStatus,
  type OperationsPermission,
  type PurchaseOrderStatus,
  type SupplierInvoiceStatus,
  type WorkspaceRoleProfile,
} from "@/domain/operations";
import type {
  BillingProfile,
  PrintSettings,
} from "@/components/settings/printSettingsTypes";
import { recordGoodsReceiptInWorkspace } from "@/domain/operationsWorkspace";
import { cn } from "@/lib/utils";
import ProductLoginPage from "@/pages/LoginPage";
import ProductRegisterPage from "@/components/auth/CompanyRegistrationPage";
import ForgotPasswordPage from "@/components/auth/PasswordRecoveryPage";
import ResetPasswordPage from "@/components/auth/PasswordResetPage";
import { getAppCapabilities } from "@/utils/appCapabilities";
import { isDesktopRuntime } from "@/utils/runtime";

const TenderTemplateManager = lazy(
  () => import("@/components/quote/TenderTemplateManager"),
);
const CompanyArchiveImportPanel = lazy(
  () => import("@/components/quote/CompanyArchiveImportPanel"),
);
const TenderTabularProfileManager = lazy(
  () => import("@/components/quote/TenderTabularProfileManager"),
);
const TenderPositionWorkbench = lazy(
  () => import("@/components/quote/TenderPositionWorkbench"),
);
const QuoteCalculationSnapshotPreview = lazy(
  () => import("@/components/quote/QuoteCalculationSnapshotPreview"),
);
const QuoteConditionsPreview = lazy(() =>
  import("@/components/entity/CommercialConditionsPreview").then((module) => ({
    default: module.QuoteConditionsPreview,
  })),
);
const InvoiceConditionsPreview = lazy(() =>
  import("@/components/entity/CommercialConditionsPreview").then((module) => ({
    default: module.InvoiceConditionsPreview,
  })),
);
const InvoiceRequiredEditFields = lazy(
  () => import("@/components/entity/InvoiceRequiredEditFields"),
);
const EntityItemControls = lazy(
  () => import("@/components/entity/EntityItemControls"),
);
const ExcelCalculationWorkbench = lazy(() =>
  import("@/components/quote/ExcelCalculationWorkbench").then((module) => ({
    default: module.ExcelCalculationWorkbench,
  })),
);
const DesktopSettingsContent = lazy(
  () => import("@/components/settings/DesktopSettingsContent"),
);
const DesktopDashboardContent = lazy(
  () => import("@/components/dashboard/DesktopDashboardContent"),
);
const SteeringDashboardBoard = lazy(
  () => import("@/components/dashboard/SteeringDashboardBoard"),
);
const ExecutiveDashboardBoard = lazy(
  () => import("@/components/dashboard/ExecutiveDashboardBoard"),
);
const DesktopModuleSummary = lazy(
  () => import("@/components/modules/DesktopModuleSummary"),
);
const ProjectPlanningBoard = lazy(
  () => import("@/components/project/ProjectPlanningBoard"),
);
const WorkforceCapacityBoard = lazy(
  () => import("@/components/project/WorkforceCapacityBoard"),
);
const ProjectRiskBoard = lazy(
  () => import("@/components/project/ProjectRiskBoard"),
);
const QuotePipelinePage = lazy(
  () => import("@/components/quote/QuotePipelinePage"),
);
const OperationsBoard = lazy(
  () => import("@/components/operations/OperationsBoard"),
);
const AccessControlBoard = lazy(
  () => import("@/components/settings/AccessControlBoard"),
);
const TeamMembersBoard = lazy(() => import("@/components/settings/TeamMembersBoard"));
const CentralWorkspacePage = lazy(() => import("@/components/modules/CentralWorkspacePage"));
const CentralInvoicesPage = lazy(() => import("@/pages/CentralInvoices"));
const CentralManagementPage = lazy(() => import("@/pages/CentralManagement"));
const CentralCompanyData = lazy(() => import("@/components/business-partner/CentralCompanyData"));
const CentralCalendarPage = lazy(() => import("@/pages/CentralCalendar"));
const CentralProjectPlanPage = lazy(() => import("@/pages/CentralProjectPlan"));
const CentralWeekPlanPage = lazy(() => import("@/pages/CentralWeekPlan"));

// Temporary compatibility aliases while the local store is moved behind a repository.
type BetaEntity = WorkspaceItem;

type BetaUser = {
  email: string;
  name: string;
  role: "Admin" | "Projektleitung" | "Team";
};

type BetaStore = LocalWorkspace;

async function cleanupDesktopEInvoiceArtifacts(paths: string[]) {
  const uniquePaths = [...new Set(paths.filter(Boolean))];
  if (!uniquePaths.length) return [] as string[];
  const deleteArtifact = window.desktop?.deleteEInvoiceArtifact;
  if (!deleteArtifact) {
    return uniquePaths.map(
      (targetPath) =>
        `${getFileNameFromPath(targetPath)}: lokale E-Rechnungsdatei konnte nicht entfernt werden.`,
    );
  }

  const warnings: string[] = [];
  for (const targetPath of uniquePaths) {
    try {
      const result = await deleteArtifact(targetPath);
      if (result.ok) continue;
    } catch {
      // The warning below keeps cleanup failures inside the visible flow.
    }
    warnings.push(
      `${getFileNameFromPath(targetPath)}: lokale E-Rechnungsdatei konnte nicht entfernt werden.`,
    );
  }
  return warnings;
}

function parseTenderDraftNumber(value: string) {
  const compact = value.trim().replace(/\s/g, "");
  if (!compact) return null;
  const normalized = compact.includes(",")
    ? compact.replace(/\./g, "").replace(",", ".")
    : compact;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function tenderRecipeToDraft(
  recipe: TenderCalculationRecipe,
): TenderRecipeDraft {
  return {
    materialCost: String(recipe.materialCost),
    laborHours: String(recipe.laborHours),
    laborRate: String(recipe.laborRate),
    equipmentCost: String(recipe.equipmentCost),
    subcontractorCost: String(recipe.subcontractorCost),
    overheadPercent: String(recipe.overheadPercent),
    riskPercent: String(recipe.riskPercent),
    marginPercent: String(recipe.marginPercent),
    explicitUnitPrice: String(recipe.explicitUnitPrice),
  };
}

function getTenderWorkspaceKey(
  session: TenderImportSession,
  sourceFilename: string,
) {
  const document = session.parseResult.document;
  const normalizePart = (value: string | undefined, fallback: string) =>
    (value?.trim() || fallback)
      .toLocaleLowerCase("de-DE")
      .replace(/\.pdf$/i, "")
      .replace(/[^a-z0-9äöüß]+/gi, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 100);

  return [
    normalizePart(
      document.projectNumber || document.projectName,
      "projekt-unbekannt",
    ),
    normalizePart(
      document.lvNumber || document.lvName || sourceFilename,
      "lv-unbekannt",
    ),
  ].join("::");
}

interface WebAppProps {
  onDesktopReady?: () => void;
  onDesktopError?: (error: Error, errorInfo: ErrorInfo) => void;
}

type BetaBackupFile = BackupDocumentFile;

type BetaAuditAction =
  | "invoice.created"
  | "invoice.updated"
  | "invoice.deleted"
  | "invoice.finalized"
  | "invoice.payment_confirmed"
  | "invoice.payment_reversed"
  | "invoice.reminder_recorded"
  | "invoice.correction_created"
  | "invoice.bank_match_assigned"
  | "invoice.bank_match_removed"
  | "invoice.einvoice_validated";

type BetaAuditEntry = {
  id: string;
  action: BetaAuditAction;
  entityType: "invoice";
  entityId: string;
  entityNumber?: string;
  timestamp: string;
  userEmail?: string;
  userRole?: string;
  details: Record<string, unknown>;
  previousHash?: string;
  entryHash?: string;
};

type BetaAuditMutation = {
  action: BetaAuditAction;
  item: BetaEntity;
  details?: Record<string, unknown>;
};

type NumberingState = {
  invoiceNext: number;
  creditNext: number;
};

type BetaBackupPayload = {
  app: "Bauplan Buddy";
  type: "desktop-beta-backup";
  schemaVersion: number;
  version: string;
  exportedAt: string;
  store: BetaStore;
  printSettings: PrintSettings;
  billingProfile: BillingProfile;
  calculationProfile: CalculationProfile;
  conditionCounts: LocalConditionCounts;
  numbering: NumberingState;
  auditJournal: BetaAuditEntry[];
  auditAnchor: ProtectedAuditAnchorStatus;
  bankTransactions: BankTransaction[];
  companyArchiveReviews: CompanyArchiveLearningReview[];
  documentStorage: string;
  documentFiles: BetaBackupFile[];
  documentFileWarnings: string[];
  eInvoiceFiles: EInvoiceBackupArtifact[];
  eInvoiceFileWarnings: string[];
};

type LocalConditionCounts = {
  quotesWithWarnings: number;
  invoicesWithWarnings: number;
  incompleteInvoices: number;
};

const USER_KEY = "bauplan_beta_user";
const STORE_KEY = "bauplan_beta_store";
const PRINT_SETTINGS_KEY = "bauplan_beta_print_settings";
const BILLING_PROFILE_KEY = "bauplan_beta_billing_profile";
const CALCULATION_PROFILE_KEY = "bauplan_beta_calculation_profile";
const AUDIT_JOURNAL_KEY = "bauplan_beta_audit_journal";
const NUMBERING_KEY = "bauplan_beta_numbering";
const BANK_TRANSACTIONS_KEY = "bauplan_beta_bank_transactions";
const PENDING_BACKUP_WARNINGS_KEY = "bauplan_beta_pending_backup_warnings";
const BETA_BACKUP_SCHEMA_VERSION = 13;
const UNSUPPORTED_BACKUP_SCHEMA_ERROR = "unsupported backup schema";
const DESKTOP_BETA_UPDATE_LIMITATION =
  "Update-Checks sind in dieser lokalen Desktop-Version derzeit deaktiviert.";
const MAX_PRINT_LOGO_BYTES = 1024 * 1024;
const MAX_BACKUP_DOCUMENT_BYTES = 25 * 1024 * 1024;
const PRINT_LOGO_MIME_TYPES = ["image/png", "image/jpeg", "image/webp"];

const defaultPrintSettings: PrintSettings = {
  logoDataUrl: "",
  logoName: "",
  logoSize: "medium",
  logoPlacement: "beside",
  letterhead: "Bauplan Buddy\nMusterstraße 12\n12345 Musterstadt",
  footer:
    "Vielen Dank für Ihr Vertrauen.\nBankverbindung und rechtliche Pflichtangaben bitte vor produktiver Nutzung ergänzen.",
  paperSize: "A4",
  orientation: "portrait",
  marginPreset: "normal",
};

const defaultBillingProfile: BillingProfile = {
  supplierName: "Bauplan Buddy GmbH",
  supplierAddress: "Musterstraße 12\n12345 Musterstadt",
  supplierPostalAddress: createEmptyPostalAddress(),
  supplierTaxId: "",
  supplierPhone: "",
  supplierElectronicAddress: "",
  supplierElectronicAddressScheme: "",
  bankName: "",
  iban: "",
  bic: "",
  paymentMeansCode: "58",
  paymentNote: "",
  defaultTaxRate: 19,
  defaultPaymentTermsDays: 14,
};

const defaultStore: BetaStore = {
  projects: [
    {
      id: "PRJ-001",
      title: "Wohnhaus Südtor",
      subtitle: "Rohbau und Ausbaukoordination",
      status: "Aktiv",
      amount: 450000,
      date: "2026-05-16",
      customerId: "KND-001",
    },
  ],
  quotes: [
    {
      id: "ANG-001",
      title: "Metallbau Eingangsanlage",
      subtitle: "Familie Müller",
      status: "Entwurf",
      amount: 18500,
      lineItems: [
        {
          id: "POS-001",
          description: "Metallbau Eingangsanlage",
          quantity: 1,
          unitPrice: 18500,
          unit: "Pauschal",
        },
      ],
      date: "2026-05-16",
      customerId: "KND-001",
      projectId: "PRJ-001",
      quoteValidUntil: "2026-06-15",
      paymentTermsDays: 14,
      discountPercent: 0,
      pipelineStatus: "Angebot abgegeben",
      winProbability: 20,
      expectedDecisionDate: "2026-06-25",
      nextFollowUpDate: "2026-06-10",
      lastCustomerContact: "2026-06-02",
      responsibleEstimator: "M. Höfelmeyer",
      competitionSituation: "Normal",
      executionStart: "2026-08-03",
      executionEnd: "2026-08-28",
      constructionHours: 32,
      workshopHours: 180,
      assemblyHours: 64,
    },
  ],
  invoices: [
    {
      id: "RE-001",
      title: "Abschlagsrechnung Rohbau",
      subtitle: "Wohnhaus Südtor",
      status: "Offen",
      amount: 32000,
      lineItems: [
        {
          id: "POS-001",
          description: "Abschlagsrechnung Rohbau",
          quantity: 1,
          unitPrice: 32000,
          unit: "Pauschal",
        },
      ],
      date: "2026-05-16",
      customerId: "KND-001",
      projectId: "PRJ-001",
      supplierName: "Bauplan Buddy GmbH",
      supplierAddress: "Musterstraße 12\n12345 Musterstadt",
      supplierPostalAddress: {
        street: "Musterstraße 12",
        postalCode: "12345",
        city: "Musterstadt",
        countryCode: "DE",
      },
      supplierTaxId: "St.-Nr. bitte ersetzen",
      recipientName: "Familie Müller",
      recipientAddress: "Adresse bitte ergänzen",
      recipientPostalAddress: {
        street: "",
        postalCode: "",
        city: "",
        countryCode: "DE",
      },
      invoiceNumber: "RE-001",
      serviceDate: "2026-05-16",
      dueDate: "2026-05-30",
      paymentTermsDays: 14,
      discountPercent: 0,
      discountDays: 0,
      serviceDescription: "Abschlagsrechnung Rohbau",
      taxRate: 19,
    },
  ],
  customers: [
    {
      id: "KND-001",
      title: "Familie Müller",
      subtitle: "muster@example.de",
      status: "Aktiv",
      date: "2026-05-16",
      customerEmail: "muster@example.de",
      customerPhone: "+49 30 123456",
      customerAddress: "Kundenweg 4\n12345 Musterstadt",
      customerPostalAddress: {
        street: "Kundenweg 4",
        postalCode: "12345",
        city: "Musterstadt",
        countryCode: "DE",
      },
    },
  ],
  appointments: [
    {
      id: "TER-001",
      title: "Baustellenbegehung",
      subtitle: "Wohnhaus Südtor, 08:30 Uhr",
      status: "Geplant",
      date: "2026-05-16",
      customerId: "KND-001",
      projectId: "PRJ-001",
    },
  ],
  documents: [
    {
      id: "DOK-001",
      title: "Bauzeitenplan.pdf",
      subtitle: "Beispieleintrag ohne Datei",
      status: "Verfügbar",
      date: "2026-05-16",
      projectId: "PRJ-001",
      documentSource: "manual",
    },
  ],
  tenderExperiences: [],
  tenderTabularProfiles: [],
  tenderPlanReviews: [],
  tenderPlanCalibrations: [],
  quotePipelineSettings: defaultQuotePipelineSettings,
  quotePipelineHistory: [],
  quotePipelineMigrationMappings: [],
  workforceMembers: [],
  workforceCapacityEvents: [],
  projectRiskCatalog: [],
  weeklyPlanningApprovals: [],
  projectTimeEntries: [],
  projectDirectCostEntries: [],
  costCenters: defaultCostCenters,
  purchaseOrders: [],
  goodsReceipts: [],
  supplierInvoices: [],
  deliveryNotes: [],
  roleProfiles: defaultRoleProfiles,
};

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: BarChart3 },
  { href: "/projects", label: "Projekte", icon: FolderOpen },
  { href: "/customers", label: "Kunden", icon: Users },
  { href: "/quotes", label: "Angebote", icon: FileText },
  {
    href: "/quote-pipeline",
    label: "Angebotspipeline",
    icon: BriefcaseBusiness,
  },
  { href: "/invoices", label: "Rechnungen", icon: Receipt },
  { href: "/calendar", label: "Kalender", icon: Calendar },
  {
    href: "/operations",
    label: "Einkauf & Lieferungen",
    icon: ShoppingCart,
  },
  { href: "/documents", label: "Dokumente", icon: Upload },
  {
    href: "/team",
    label: "Team & Benutzer",
    icon: Users,
    roles: ["Admin", "Projektleitung"] as BetaUser["role"][],
  },
  {
    href: "/access-control",
    label: "Rollen & Rechte",
    icon: ShieldCheck,
    roles: ["Admin"] as BetaUser["role"][],
  },
  { href: "/settings", label: "Einstellungen", icon: Settings },
];

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? ({ ...fallback, ...JSON.parse(raw) } as T) : fallback;
  } catch {
    return fallback;
  }
}

function readPendingBackupWarnings() {
  try {
    const raw = sessionStorage.getItem(PENDING_BACKUP_WARNINGS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function savePendingBackupWarnings(warnings: string[]) {
  if (!warnings.length) {
    sessionStorage.removeItem(PENDING_BACKUP_WARNINGS_KEY);
    return;
  }
  sessionStorage.setItem(PENDING_BACKUP_WARNINGS_KEY, JSON.stringify(warnings));
}

function normalizeEInvoiceEvidence(
  value: BetaEntity["eInvoiceEvidence"],
): BetaEntity["eInvoiceEvidence"] {
  if (!value || typeof value !== "object" || value.accepted !== true) {
    return undefined;
  }
  const requiredStrings = [
    value.invoiceId,
    value.invoiceNumber,
    value.validatedAt,
    value.invoiceXmlPath,
    value.reportXmlPath,
    value.reportHtmlPath,
    value.documentSha256,
    value.reportXmlSha256,
    value.reportHtmlSha256,
  ];
  if (
    requiredStrings.some((entry) => typeof entry !== "string" || !entry) ||
    !/^[a-f0-9]{64}$/.test(value.documentSha256) ||
    !/^[a-f0-9]{64}$/.test(value.reportXmlSha256) ||
    !/^[a-f0-9]{64}$/.test(value.reportHtmlSha256) ||
    (value.profile !== "EN16931_CORE" && value.profile !== "XRECHNUNG") ||
    !value.policy ||
    typeof value.policy !== "object"
  ) {
    return undefined;
  }
  return value;
}

function normalizeBetaEntity(value: unknown, fallback: BetaEntity): BetaEntity {
  if (!value || typeof value !== "object") return fallback;
  const source = value as Partial<BetaEntity>;
  const projectId =
    typeof source.id === "string" && source.id ? source.id : fallback.id;
  const projectPhases = normalizeProjectPhases(source.projectPhases, projectId);
  return {
    id: typeof source.id === "string" && source.id ? source.id : fallback.id,
    title:
      typeof source.title === "string" && source.title
        ? source.title
        : fallback.title,
    subtitle:
      typeof source.subtitle === "string" ? source.subtitle : fallback.subtitle,
    status:
      typeof source.status === "string" && source.status
        ? source.status
        : fallback.status,
    amount: typeof source.amount === "number" ? source.amount : fallback.amount,
    lineItems: Array.isArray(source.lineItems)
      ? getCommercialLineItems({ ...fallback, lineItems: source.lineItems })
      : undefined,
    tenderSuggestionAdoptions: normalizeTenderSuggestionAdoptions(
      source.tenderSuggestionAdoptions,
    ),
    tenderCalculationSnapshot:
      normalizeTenderCalculationSnapshot(source.tenderCalculationSnapshot) ??
      undefined,
    date:
      typeof source.date === "string" && source.date
        ? source.date
        : fallback.date,
    customerId:
      typeof source.customerId === "string"
        ? source.customerId
        : fallback.customerId,
    projectId:
      typeof source.projectId === "string"
        ? source.projectId
        : fallback.projectId,
    quoteId:
      typeof source.quoteId === "string" ? source.quoteId : fallback.quoteId,
    customerEmail:
      typeof source.customerEmail === "string"
        ? source.customerEmail
        : fallback.customerEmail,
    customerPhone:
      typeof source.customerPhone === "string"
        ? source.customerPhone
        : fallback.customerPhone,
    customerAddress:
      typeof source.customerAddress === "string"
        ? source.customerAddress
        : fallback.customerAddress,
    customerPostalAddress: normalizeOptionalPostalAddress(
      source.customerPostalAddress,
    ),
    quoteValidUntil:
      typeof source.quoteValidUntil === "string"
        ? source.quoteValidUntil
        : fallback.quoteValidUntil,
    pipelineStatus:
      source.pipelineStatus &&
      quotePipelineStatuses.includes(source.pipelineStatus)
        ? source.pipelineStatus
        : fallback.pipelineStatus,
    winProbability:
      typeof source.winProbability === "number" &&
      Number.isFinite(source.winProbability)
        ? Math.min(100, Math.max(0, source.winProbability))
        : fallback.winProbability,
    expectedDecisionDate:
      typeof source.expectedDecisionDate === "string"
        ? source.expectedDecisionDate
        : fallback.expectedDecisionDate,
    lastCustomerContact:
      typeof source.lastCustomerContact === "string"
        ? source.lastCustomerContact
        : fallback.lastCustomerContact,
    nextFollowUpDate:
      typeof source.nextFollowUpDate === "string"
        ? source.nextFollowUpDate
        : fallback.nextFollowUpDate,
    responsibleEstimator:
      typeof source.responsibleEstimator === "string"
        ? source.responsibleEstimator
        : fallback.responsibleEstimator,
    competitionSituation:
      source.competitionSituation === "Unbekannt" ||
      source.competitionSituation === "Gering" ||
      source.competitionSituation === "Normal" ||
      source.competitionSituation === "Stark"
        ? source.competitionSituation
        : fallback.competitionSituation,
    rejectionReason:
      typeof source.rejectionReason === "string"
        ? source.rejectionReason
        : fallback.rejectionReason,
    executionStart:
      typeof source.executionStart === "string"
        ? source.executionStart
        : fallback.executionStart,
    executionEnd:
      typeof source.executionEnd === "string"
        ? source.executionEnd
        : fallback.executionEnd,
    constructionHours:
      typeof source.constructionHours === "number" &&
      Number.isFinite(source.constructionHours)
        ? Math.max(0, source.constructionHours)
        : fallback.constructionHours,
    workshopHours:
      typeof source.workshopHours === "number" &&
      Number.isFinite(source.workshopHours)
        ? Math.max(0, source.workshopHours)
        : fallback.workshopHours,
    assemblyHours:
      typeof source.assemblyHours === "number" &&
      Number.isFinite(source.assemblyHours)
        ? Math.max(0, source.assemblyHours)
        : fallback.assemblyHours,
    pipelineNotes:
      typeof source.pipelineNotes === "string"
        ? source.pipelineNotes
        : fallback.pipelineNotes,
    supplierName:
      typeof source.supplierName === "string"
        ? source.supplierName
        : fallback.supplierName,
    supplierAddress:
      typeof source.supplierAddress === "string"
        ? source.supplierAddress
        : fallback.supplierAddress,
    supplierPostalAddress: normalizeOptionalPostalAddress(
      source.supplierPostalAddress,
    ),
    supplierTaxId:
      typeof source.supplierTaxId === "string"
        ? source.supplierTaxId
        : fallback.supplierTaxId,
    supplierPhone:
      typeof source.supplierPhone === "string"
        ? source.supplierPhone
        : fallback.supplierPhone,
    supplierElectronicAddress:
      typeof source.supplierElectronicAddress === "string"
        ? source.supplierElectronicAddress
        : fallback.supplierElectronicAddress,
    supplierElectronicAddressScheme:
      typeof source.supplierElectronicAddressScheme === "string"
        ? source.supplierElectronicAddressScheme
        : fallback.supplierElectronicAddressScheme,
    recipientName:
      typeof source.recipientName === "string"
        ? source.recipientName
        : fallback.recipientName,
    recipientAddress:
      typeof source.recipientAddress === "string"
        ? source.recipientAddress
        : fallback.recipientAddress,
    recipientPostalAddress: normalizeOptionalPostalAddress(
      source.recipientPostalAddress,
    ),
    recipientElectronicAddress:
      typeof source.recipientElectronicAddress === "string"
        ? source.recipientElectronicAddress
        : fallback.recipientElectronicAddress,
    recipientElectronicAddressScheme:
      typeof source.recipientElectronicAddressScheme === "string"
        ? source.recipientElectronicAddressScheme
        : fallback.recipientElectronicAddressScheme,
    recipientTaxId:
      typeof source.recipientTaxId === "string" ? source.recipientTaxId : fallback.recipientTaxId,
    buyerReference:
      typeof source.buyerReference === "string"
        ? source.buyerReference
        : fallback.buyerReference,
    invoiceNumber:
      typeof source.invoiceNumber === "string"
        ? source.invoiceNumber
        : fallback.invoiceNumber,
    serviceDate:
      typeof source.serviceDate === "string"
        ? source.serviceDate
        : fallback.serviceDate,
    dueDate:
      typeof source.dueDate === "string" ? source.dueDate : fallback.dueDate,
    paymentTermsDays:
      typeof source.paymentTermsDays === "number"
        ? source.paymentTermsDays
        : fallback.paymentTermsDays,
    discountPercent:
      typeof source.discountPercent === "number"
        ? source.discountPercent
        : fallback.discountPercent,
    discountDays:
      typeof source.discountDays === "number"
        ? source.discountDays
        : fallback.discountDays,
    serviceDescription:
      typeof source.serviceDescription === "string"
        ? source.serviceDescription
        : fallback.serviceDescription,
    taxRate:
      typeof source.taxRate === "number" ? source.taxRate : fallback.taxRate,
    reductionNote:
      typeof source.reductionNote === "string"
        ? source.reductionNote
        : fallback.reductionNote,
    taxExemptionNote:
      typeof source.taxExemptionNote === "string"
        ? source.taxExemptionNote
        : fallback.taxExemptionNote,
    reverseChargeNote:
      typeof source.reverseChargeNote === "string"
        ? source.reverseChargeNote
        : fallback.reverseChargeNote,
    reverseChargeConfirmation: normalizeReverseChargeConfirmation(source.reverseChargeConfirmation),
    finalizedAt:
      typeof source.finalizedAt === "string"
        ? source.finalizedAt
        : fallback.finalizedAt,
    correctionOfInvoiceId:
      typeof source.correctionOfInvoiceId === "string"
        ? source.correctionOfInvoiceId
        : fallback.correctionOfInvoiceId,
    correctionCreatedAt:
      typeof source.correctionCreatedAt === "string"
        ? source.correctionCreatedAt
        : fallback.correctionCreatedAt,
    paidAt: typeof source.paidAt === "string" ? source.paidAt : fallback.paidAt,
    paymentSource:
      source.paymentSource === "bank_match" || source.paymentSource === "manual"
        ? source.paymentSource
        : fallback.paymentSource,
    paymentReversedAt:
      typeof source.paymentReversedAt === "string"
        ? source.paymentReversedAt
        : fallback.paymentReversedAt,
    reminderLevel:
      typeof source.reminderLevel === "number"
        ? source.reminderLevel
        : fallback.reminderLevel,
    reminderDate:
      typeof source.reminderDate === "string"
        ? source.reminderDate
        : fallback.reminderDate,
    eInvoiceEvidence: normalizeEInvoiceEvidence(source.eInvoiceEvidence),
    documentSource:
      source.documentSource === "imported" ||
      source.documentSource === "linked" ||
      source.documentSource === "manual"
        ? source.documentSource
        : fallback.documentSource,
    documentPath:
      typeof source.documentPath === "string"
        ? source.documentPath
        : fallback.documentPath,
    originalPath:
      typeof source.originalPath === "string"
        ? source.originalPath
        : fallback.originalPath,
    fileSize:
      typeof source.fileSize === "number" ? source.fileSize : fallback.fileSize,
    mimeType:
      typeof source.mimeType === "string" ? source.mimeType : fallback.mimeType,
    missing:
      typeof source.missing === "boolean" ? source.missing : fallback.missing,
    documentKind:
      source.documentKind === "tender-plan" || source.documentKind === "general"
        ? source.documentKind
        : fallback.documentKind,
    planNumber:
      typeof source.planNumber === "string"
        ? source.planNumber
        : fallback.planNumber,
    planRevision:
      typeof source.planRevision === "string"
        ? source.planRevision
        : fallback.planRevision,
    pageCount:
      typeof source.pageCount === "number" &&
      Number.isInteger(source.pageCount) &&
      source.pageCount > 0
        ? source.pageCount
        : fallback.pageCount,
    projectPhases,
    projectBuffers: normalizeProjectBufferPlan(source.projectBuffers),
    projectRisks: normalizeProjectRisks(
      source.projectRisks,
      projectId,
      projectPhases?.map((phase) => phase.id) ?? [],
    ),
  };
}

function normalizeBetaEntityList(
  value: unknown,
  fallback: BetaEntity[],
): BetaEntity[] {
  if (!Array.isArray(value)) return fallback;
  const fallbackById = new Map(fallback.map((item) => [item.id, item]));
  const emptyFallback: BetaEntity = {
    id: "",
    title: "",
    subtitle: "",
    status: "",
    date: "",
  };
  return value
    .map((item) => {
      const sourceId =
        item &&
        typeof item === "object" &&
        typeof (item as Partial<BetaEntity>).id === "string"
          ? (item as Partial<BetaEntity>).id
          : "";
      return normalizeBetaEntity(
        item,
        fallbackById.get(sourceId) ?? emptyFallback,
      );
    })
    .filter(
      (item) =>
        Boolean(item.id) &&
        Boolean(item.title) &&
        Boolean(item.status) &&
        Boolean(item.date),
    );
}

function normalizeTenderExperienceRecords(value: unknown) {
  if (!Array.isArray(value)) return defaultStore.tenderExperiences;
  return value
    .map(normalizeTenderExperienceRecord)
    .filter((item): item is NonNullable<typeof item> => item !== null);
}

function normalizeTenderTabularProfiles(value: unknown) {
  if (!Array.isArray(value)) return defaultStore.tenderTabularProfiles;
  const normalized = value
    .map(normalizeTenderTabularProfile)
    .filter((item): item is NonNullable<typeof item> => item !== null);
  return Array.from(
    new Map(normalized.map((profile) => [profile.id, profile])).values(),
  );
}

function normalizeQuotePipelineHistory(
  value: unknown,
): QuotePipelineHistoryEntry[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (entry): entry is Record<string, unknown> =>
        Boolean(entry) && typeof entry === "object",
    )
    .map((entry) => {
      const field =
        entry.field === "pipelineStatus" || entry.field === "winProbability"
          ? entry.field
          : null;
      if (
        !field ||
        typeof entry.id !== "string" ||
        typeof entry.quoteId !== "string" ||
        typeof entry.quoteTitle !== "string" ||
        typeof entry.timestamp !== "string" ||
        Number.isNaN(Date.parse(entry.timestamp))
      ) {
        return null;
      }
      const normalizeValue = (item: unknown) =>
        typeof item === "string" || typeof item === "number" ? item : null;
      return {
        id: entry.id,
        quoteId: entry.quoteId,
        quoteTitle: entry.quoteTitle,
        field,
        previousValue: normalizeValue(entry.previousValue),
        nextValue: normalizeValue(entry.nextValue),
        timestamp: entry.timestamp,
      };
    })
    .filter((entry): entry is QuotePipelineHistoryEntry => entry !== null)
    .slice(0, 500);
}

function normalizeQuotePipelineMigrationMappings(
  value: unknown,
): QuotePipelineMigrationMapping[] {
  if (!Array.isArray(value)) return [];
  const localQuoteIds = new Set<string>();
  const remoteQuoteIds = new Set<string>();
  const mappings: QuotePipelineMigrationMapping[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const source = item as Record<string, unknown>;
    if (
      typeof source.localQuoteId !== "string" ||
      typeof source.remoteQuoteId !== "string" ||
      typeof source.remoteQuoteNumber !== "string" ||
      typeof source.confirmedAt !== "string" ||
      Number.isNaN(Date.parse(source.confirmedAt))
    ) {
      continue;
    }
    const mapping = {
      localQuoteId: source.localQuoteId.trim(),
      remoteQuoteId: source.remoteQuoteId.trim(),
      remoteQuoteNumber: source.remoteQuoteNumber.trim(),
      confirmedAt: source.confirmedAt,
    };
    if (
      !mapping.localQuoteId ||
      !mapping.remoteQuoteId ||
      !mapping.remoteQuoteNumber ||
      localQuoteIds.has(mapping.localQuoteId) ||
      remoteQuoteIds.has(mapping.remoteQuoteId)
    ) {
      continue;
    }
    localQuoteIds.add(mapping.localQuoteId);
    remoteQuoteIds.add(mapping.remoteQuoteId);
    mappings.push(mapping);
    if (mappings.length >= 1_000) break;
  }
  return mappings;
}

function normalizeBetaStore(value: unknown): BetaStore {
  const source =
    value && typeof value === "object" ? (value as Partial<BetaStore>) : {};

  const workforceMembers = normalizeWorkforceMembers(source.workforceMembers);
  const projects = normalizeBetaEntityList(
    source.projects,
    defaultStore.projects,
  );
  const customers = normalizeBetaEntityList(
    source.customers,
    defaultStore.customers,
  );
  const costCenters = normalizeCostCenters(source.costCenters);
  const purchaseOrders = normalizePurchaseOrders(
    source.purchaseOrders,
    projects,
    costCenters,
  );
  const goodsReceipts = normalizeGoodsReceipts(source.goodsReceipts, purchaseOrders);
  const reconciledPurchaseOrders = source.goodsReceipts === undefined
    ? purchaseOrders
    : reconcilePurchaseOrdersWithGoodsReceipts(purchaseOrders, goodsReceipts);
  const roleProfiles = normalizeRoleProfiles(source.roleProfiles);
  const migratedRoleProfiles =
    source.goodsReceipts === undefined && source.supplierInvoices === undefined
      ? roleProfiles.map((profile) => {
          const defaults = defaultRoleProfiles.find((item) => item.id === profile.id);
          const newPermissions = defaults?.permissions.filter((permission) =>
            permission.startsWith("supplier_invoice."),
          ) ?? [];
          return {
            ...profile,
            permissions: [...new Set([...profile.permissions, ...newPermissions])],
          };
        })
      : roleProfiles;
  return {
    projects,
    quotes: normalizeBetaEntityList(source.quotes, defaultStore.quotes),
    invoices: normalizeBetaEntityList(source.invoices, defaultStore.invoices),
    customers,
    appointments: normalizeBetaEntityList(
      source.appointments,
      defaultStore.appointments,
    ),
    documents: normalizeBetaEntityList(
      source.documents,
      defaultStore.documents,
    ),
    tenderExperiences: normalizeTenderExperienceRecords(
      source.tenderExperiences,
    ),
    tenderTabularProfiles: normalizeTenderTabularProfiles(
      source.tenderTabularProfiles,
    ),
    tenderPlanReviews: normalizeTenderPlanReviewRecords(
      source.tenderPlanReviews,
    ),
    tenderPlanCalibrations: normalizeTenderPlanPageCalibrationRecords(
      source.tenderPlanCalibrations,
    ),
    quotePipelineSettings: normalizeQuotePipelineSettings(
      source.quotePipelineSettings,
    ),
    quotePipelineHistory: normalizeQuotePipelineHistory(
      source.quotePipelineHistory,
    ),
    quotePipelineMigrationMappings: normalizeQuotePipelineMigrationMappings(
      source.quotePipelineMigrationMappings,
    ),
    workforceMembers,
    workforceCapacityEvents: normalizeWorkforceCapacityEvents(
      source.workforceCapacityEvents,
      workforceMembers,
    ),
    projectRiskCatalog: normalizeProjectRiskCatalog(source.projectRiskCatalog),
    weeklyPlanningApprovals: normalizeWeeklyPlanningApprovals(
      source.weeklyPlanningApprovals,
    ),
    projectTimeEntries: normalizeProjectTimeEntries(
      source.projectTimeEntries,
      projects,
      workforceMembers,
    ),
    projectDirectCostEntries: normalizeProjectDirectCostEntries(
      source.projectDirectCostEntries,
      projects,
    ),
    costCenters,
    purchaseOrders: reconciledPurchaseOrders,
    goodsReceipts,
    supplierInvoices: normalizeSupplierInvoices(
      source.supplierInvoices,
      reconciledPurchaseOrders,
    ),
    deliveryNotes: normalizeDeliveryNotes(
      source.deliveryNotes,
      projects,
      customers,
    ),
    roleProfiles: migratedRoleProfiles,
  };
}

function assertSupportedBetaBackupPayload(value: unknown): asserts value is {
  app?: unknown;
  type?: unknown;
  schemaVersion?: unknown;
  store: BetaStore;
  printSettings?: unknown;
  billingProfile?: unknown;
  calculationProfile?: unknown;
  numbering?: unknown;
  auditJournal?: unknown;
  bankTransactions?: unknown;
  companyArchiveReviews?: unknown;
  documentFiles?: BetaBackupFile[];
  eInvoiceFiles?: EInvoiceBackupArtifact[];
} {
  if (!value || typeof value !== "object") {
    throw new Error("invalid backup");
  }

  const payload = value as {
    app?: unknown;
    type?: unknown;
    schemaVersion?: unknown;
    store?: unknown;
  };

  if (payload.app && payload.app !== "Bauplan Buddy") {
    throw new Error("invalid backup app");
  }

  if (payload.type && payload.type !== "desktop-beta-backup") {
    throw new Error("invalid backup type");
  }

  const schemaVersion =
    typeof payload.schemaVersion === "number" ? payload.schemaVersion : 1;
  if (
    !Number.isInteger(schemaVersion) ||
    schemaVersion < 1 ||
    schemaVersion > BETA_BACKUP_SCHEMA_VERSION
  ) {
    throw new Error(UNSUPPORTED_BACKUP_SCHEMA_ERROR);
  }

  if (!payload.store) {
    throw new Error("missing store");
  }
}

function readBetaStore(): BetaStore {
  return getBetaWorkspaceRepository().read();
}

let betaWorkspaceRepository:
  ReturnType<typeof createLocalStorageWorkspaceRepository> | undefined;

function getBetaWorkspaceRepository() {
  if (!betaWorkspaceRepository) {
    betaWorkspaceRepository = createLocalStorageWorkspaceRepository({
      storage: localStorage,
      key: STORE_KEY,
      fallback: defaultStore,
      normalize: normalizeBetaStore,
    });
  }

  return betaWorkspaceRepository;
}

function normalizePrintSettings(value: unknown): PrintSettings {
  const source =
    value && typeof value === "object" ? (value as Partial<PrintSettings>) : {};
  const logoDataUrl =
    typeof source.logoDataUrl === "string" &&
    PRINT_LOGO_MIME_TYPES.some((mimeType) =>
      source.logoDataUrl?.startsWith(`data:${mimeType};base64,`),
    )
      ? source.logoDataUrl
      : "";
  const paperSize = source.paperSize === "Letter" ? "Letter" : "A4";
  const orientation =
    source.orientation === "landscape" ? "landscape" : "portrait";
  const marginPreset =
    source.marginPreset === "compact" || source.marginPreset === "wide"
      ? source.marginPreset
      : "normal";
  const logoSize =
    source.logoSize === "small" || source.logoSize === "large"
      ? source.logoSize
      : "medium";
  const logoPlacement = source.logoPlacement === "above" ? "above" : "beside";

  return {
    paper: source.paper === 'letterhead' ? 'letterhead' : 'digital',
    letterheadBackground: parseDocumentLetterhead(source.letterheadBackground) ?? undefined,
    logoDataUrl,
    logoName:
      logoDataUrl && typeof source.logoName === "string" && source.logoName
        ? source.logoName
        : "",
    logoSize,
    logoPlacement,
    letterhead:
      typeof source.letterhead === "string"
        ? source.letterhead
        : defaultPrintSettings.letterhead,
    footer:
      typeof source.footer === "string"
        ? source.footer
        : defaultPrintSettings.footer,
    paperSize,
    orientation,
    marginPreset,
  };
}

function readPrintSettings(): PrintSettings {
  try {
    const raw = localStorage.getItem(PRINT_SETTINGS_KEY);
    return normalizePrintSettings(raw ? JSON.parse(raw) : defaultPrintSettings);
  } catch {
    return defaultPrintSettings;
  }
}

function savePrintSettings(settings: PrintSettings) {
  localStorage.setItem(PRINT_SETTINGS_KEY, JSON.stringify(settings));
}

function clampNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
) {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value.replace(",", "."))
        : Number.NaN;

  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed * 100) / 100));
}

function normalizeBankIdentifier(value: unknown) {
  return typeof value === "string"
    ? value.replace(/\s+/g, "").toLocaleUpperCase("de-DE")
    : "";
}

function normalizeBillingProfile(value: unknown): BillingProfile {
  const source =
    value && typeof value === "object"
      ? (value as Partial<BillingProfile>)
      : {};

  const supplierPostalAddress = normalizePostalAddress(
    source.supplierPostalAddress,
  );
  const structuredSupplierAddress = formatPostalAddress(
    normalizeOptionalPostalAddress(supplierPostalAddress),
  );

  return {
    supplierName:
      typeof source.supplierName === "string"
        ? source.supplierName
        : defaultBillingProfile.supplierName,
    supplierAddress:
      structuredSupplierAddress ||
      (typeof source.supplierAddress === "string"
        ? source.supplierAddress
        : defaultBillingProfile.supplierAddress),
    supplierPostalAddress,
    supplierTaxId:
      typeof source.supplierTaxId === "string"
        ? source.supplierTaxId
        : defaultBillingProfile.supplierTaxId,
    supplierPhone:
      typeof source.supplierPhone === "string"
        ? source.supplierPhone
        : defaultBillingProfile.supplierPhone,
    supplierElectronicAddress:
      typeof source.supplierElectronicAddress === "string"
        ? source.supplierElectronicAddress
        : defaultBillingProfile.supplierElectronicAddress,
    supplierElectronicAddressScheme:
      typeof source.supplierElectronicAddressScheme === "string"
        ? source.supplierElectronicAddressScheme
        : defaultBillingProfile.supplierElectronicAddressScheme,
    bankName:
      typeof source.bankName === "string"
        ? source.bankName
        : defaultBillingProfile.bankName,
    iban:
      typeof source.iban === "string"
        ? normalizeBankIdentifier(source.iban)
        : defaultBillingProfile.iban,
    bic:
      typeof source.bic === "string"
        ? normalizeBankIdentifier(source.bic)
        : defaultBillingProfile.bic,
    paymentMeansCode:
      source.paymentMeansCode === "30" || source.paymentMeansCode === "58"
        ? source.paymentMeansCode
        : defaultBillingProfile.paymentMeansCode,
    eInvoiceProfile:
      source.eInvoiceProfile === "EN16931_CORE" ||
      source.eInvoiceProfile === "XRECHNUNG"
        ? source.eInvoiceProfile
        : undefined,
    paymentNote:
      typeof source.paymentNote === "string"
        ? source.paymentNote
        : defaultBillingProfile.paymentNote,
    defaultTaxRate: clampNumber(
      source.defaultTaxRate,
      defaultBillingProfile.defaultTaxRate,
      0,
      MAX_DISCOUNT_PERCENT,
    ),
    defaultPaymentTermsDays: Math.round(
      clampNumber(
        source.defaultPaymentTermsDays,
        defaultBillingProfile.defaultPaymentTermsDays,
        0,
        MAX_PAYMENT_TERMS_DAYS,
      ),
    ),
  };
}

function readBillingProfile(): BillingProfile {
  try {
    const raw = localStorage.getItem(BILLING_PROFILE_KEY);
    return normalizeBillingProfile(
      raw ? JSON.parse(raw) : defaultBillingProfile,
    );
  } catch {
    return defaultBillingProfile;
  }
}

function saveBillingProfile(profile: BillingProfile) {
  localStorage.setItem(
    BILLING_PROFILE_KEY,
    JSON.stringify(normalizeBillingProfile(profile)),
  );
}

function readCalculationProfile(): CalculationProfile {
  try {
    const raw = localStorage.getItem(CALCULATION_PROFILE_KEY);
    return normalizeCalculationProfile(
      raw ? JSON.parse(raw) : defaultCalculationProfile,
    );
  } catch {
    return defaultCalculationProfile;
  }
}

function saveCalculationProfile(profile: CalculationProfile) {
  localStorage.setItem(
    CALCULATION_PROFILE_KEY,
    JSON.stringify(normalizeCalculationProfile(profile)),
  );
}

function signAuditEntry(
  entry: BetaAuditEntry,
  previousHash?: string,
): BetaAuditEntry {
  const nextEntry = {
    ...entry,
    previousHash,
  };

  return {
    ...nextEntry,
    entryHash: calculateLocalAuditHash(buildInvoiceAuditHashPayload(nextEntry)),
  };
}

function normalizeAuditEntry(value: unknown): BetaAuditEntry | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Partial<BetaAuditEntry>;
  const allowedActions: BetaAuditAction[] = [
    "invoice.created",
    "invoice.updated",
    "invoice.deleted",
    "invoice.finalized",
    "invoice.payment_confirmed",
    "invoice.payment_reversed",
    "invoice.reminder_recorded",
    "invoice.correction_created",
    "invoice.bank_match_assigned",
    "invoice.bank_match_removed",
    "invoice.einvoice_validated",
  ];

  if (
    typeof source.id !== "string" ||
    !source.id ||
    !allowedActions.includes(source.action as BetaAuditAction) ||
    source.entityType !== "invoice" ||
    typeof source.entityId !== "string" ||
    !source.entityId ||
    typeof source.timestamp !== "string"
  ) {
    return null;
  }

  return {
    id: source.id,
    action: source.action as BetaAuditAction,
    entityType: "invoice",
    entityId: source.entityId,
    entityNumber:
      typeof source.entityNumber === "string" ? source.entityNumber : undefined,
    timestamp: source.timestamp,
    userEmail:
      typeof source.userEmail === "string" ? source.userEmail : undefined,
    userRole: typeof source.userRole === "string" ? source.userRole : undefined,
    details:
      source.details && typeof source.details === "object"
        ? source.details
        : {},
    previousHash:
      typeof source.previousHash === "string" ? source.previousHash : undefined,
    entryHash:
      typeof source.entryHash === "string" ? source.entryHash : undefined,
  };
}

function inspectAuditJournal(value: unknown) {
  if (!Array.isArray(value)) {
    return {
      entries: [] as BetaAuditEntry[],
      checked: 0,
      valid: false,
      invalidEntries: ["journal: invalid_structure"],
    };
  }

  const normalizedEntries = value.map(normalizeAuditEntry);
  if (normalizedEntries.some((entry) => !entry)) {
    return {
      entries: [] as BetaAuditEntry[],
      checked: value.length,
      valid: false,
      invalidEntries: ["journal: invalid_entry"],
    };
  }

  const entries = normalizedEntries as BetaAuditEntry[];
  return {
    entries,
    ...validateInvoiceAuditJournalChain(entries),
  };
}

function readAuditJournalIntegrity() {
  try {
    const raw = localStorage.getItem(AUDIT_JOURNAL_KEY);
    if (raw === null) return inspectAuditJournal([]);
    return inspectAuditJournal(JSON.parse(raw));
  } catch {
    return {
      entries: [] as BetaAuditEntry[],
      checked: 0,
      valid: false,
      invalidEntries: ["journal: invalid_json"],
    };
  }
}

function saveAuditJournal(entries: BetaAuditEntry[]) {
  localStorage.setItem(AUDIT_JOURNAL_KEY, JSON.stringify(entries));
}

function createAuditAnchorSnapshot(entries: BetaAuditEntry[]): DesktopAuditAnchorSnapshot {
  return {
    entryCount: entries.length,
    headHash: entries[0]?.entryHash ?? null,
  };
}

type ProtectedAuditAnchorStatus = {
  required: boolean;
  available: boolean;
  valid: boolean;
  status: string;
  reason?: string;
};

async function inspectProtectedAuditAnchor(
  entries: BetaAuditEntry[],
): Promise<ProtectedAuditAnchorStatus> {
  if (!isDesktopRuntime()) {
    return {
      required: false,
      available: false,
      valid: true,
      status: "not_desktop",
    };
  }
  const desktop = window.desktop;
  if (!desktop?.inspectAuditAnchor || !desktop.initializeAuditAnchor) {
    return {
      required: true,
      available: false,
      valid: false,
      status: "api_unavailable",
      reason: "desktop_api_unavailable",
    };
  }
  try {
    const snapshot = createAuditAnchorSnapshot(entries);
    let result = await desktop.inspectAuditAnchor(snapshot);
    if (result.ok && result.status === "uninitialized") {
      result = await desktop.initializeAuditAnchor(snapshot);
    }
    const valid =
      result.ok && ["match", "initialized"].includes(result.status ?? "");
    return {
      required: true,
      available: result.reason !== "encryption_unavailable",
      valid,
      status: result.status ?? (result.ok ? "unknown" : "error"),
      ...(result.reason ? { reason: result.reason } : {}),
    };
  } catch {
    return {
      required: true,
      available: false,
      valid: false,
      status: "ipc_failed",
      reason: "desktop_ipc_failed",
    };
  }
}

function highestNumericSuffix(
  values: Array<string | undefined>,
  prefix: string,
) {
  return values.reduce((max, value) => {
    if (!value) return max;
    const match = value.match(new RegExp(`^${prefix}-(\\d+)$`));
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
}

function normalizeNumberingState(
  value: unknown,
  store = readBetaStore(),
): NumberingState {
  const source =
    value && typeof value === "object"
      ? (value as Partial<NumberingState>)
      : {};
  const invoiceHighest = highestNumericSuffix(
    store.invoices
      .filter((item) => !isCorrectionInvoice(item))
      .map((item) => item.invoiceNumber || item.id),
    "RE",
  );
  const creditHighest = highestNumericSuffix(
    store.invoices
      .filter((item) => isCorrectionInvoice(item))
      .map((item) => item.invoiceNumber || item.id),
    "GS",
  );

  return {
    invoiceNext: Math.max(
      typeof source.invoiceNext === "number" ? source.invoiceNext : 1,
      invoiceHighest + 1,
    ),
    creditNext: Math.max(
      typeof source.creditNext === "number" ? source.creditNext : 1,
      creditHighest + 1,
    ),
  };
}

function readNumberingState(store = readBetaStore()): NumberingState {
  try {
    const raw = localStorage.getItem(NUMBERING_KEY);
    return normalizeNumberingState(raw ? JSON.parse(raw) : {}, store);
  } catch {
    return normalizeNumberingState({}, store);
  }
}

function saveNumberingState(numbering: NumberingState) {
  localStorage.setItem(NUMBERING_KEY, JSON.stringify(numbering));
}

function reserveInvoiceNumber(
  kind: "invoice" | "credit",
  store = readBetaStore(),
) {
  const numbering = readNumberingState(store);
  const prefix = kind === "credit" ? "GS" : "RE";
  const current =
    kind === "credit" ? numbering.creditNext : numbering.invoiceNext;
  const nextNumber = `${prefix}-${String(current).padStart(3, "0")}`;
  saveNumberingState({
    invoiceNext: kind === "invoice" ? current + 1 : numbering.invoiceNext,
    creditNext: kind === "credit" ? current + 1 : numbering.creditNext,
  });
  return nextNumber;
}

function readBankTransactionsIntegrity() {
  try {
    const raw = localStorage.getItem(BANK_TRANSACTIONS_KEY);
    return inspectBankTransactions(raw === null ? [] : JSON.parse(raw));
  } catch {
    return {
      transactions: [] as BankTransaction[],
      valid: false,
      invalidEntries: 1,
      issue: "invalid_structure" as const,
    };
  }
}

function saveBankTransactions(transactions: BankTransaction[]) {
  localStorage.setItem(BANK_TRANSACTIONS_KEY, JSON.stringify(transactions));
}

function createSignedAuditEntry(
  action: BetaAuditAction,
  item: BetaEntity,
  details: Record<string, unknown>,
  previousHash?: string,
) {
  const user = readJson<BetaUser | null>(USER_KEY, null);
  const persistedDetails = JSON.parse(JSON.stringify(details)) as Record<
    string,
    unknown
  >;
  const entry: BetaAuditEntry = {
    id: crypto.randomUUID(),
    action,
    entityType: "invoice",
    entityId: item.id,
    entityNumber: item.invoiceNumber || item.id,
    timestamp: new Date().toISOString(),
    userEmail: user?.email,
    userRole: user?.role,
    details: persistedDetails,
  };

  return signAuditEntry(entry, previousHash);
}

function readLogoFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("invalid_logo_result"));
      }
    };
    reader.onerror = () => reject(new Error("logo_read_failed"));
    reader.readAsDataURL(file);
  });
}

function nextEntityId(items: BetaEntity[], prefix: string) {
  const highest = items.reduce((max, item) => {
    const match = item.id.match(new RegExp(`^${prefix}-(\\d+)$`));
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);

  return `${prefix}-${String(highest + 1).padStart(3, "0")}`;
}

function parseLocalAmountInput(
  value: string,
): { ok: true; value: number | null } | { ok: false } {
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: null };

  const compact = trimmed.replace(/\s/g, "").replace(/€/g, "");
  if (!/^\d[\d.,]*$/.test(compact)) return { ok: false };

  const lastComma = compact.lastIndexOf(",");
  const lastDot = compact.lastIndexOf(".");
  let normalized = compact;

  if (lastComma >= 0 && lastDot >= 0) {
    normalized =
      lastComma > lastDot
        ? compact.replace(/\./g, "").replace(",", ".")
        : compact.replace(/,/g, "");
  } else if (lastComma >= 0) {
    normalized = compact.replace(",", ".");
  } else if (lastDot >= 0) {
    const parts = compact.split(".");
    normalized =
      parts.length > 2 || parts.at(-1)?.length === 3
        ? compact.replace(/\./g, "")
        : compact;
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return { ok: false };
  return { ok: true, value: Math.round(parsed * 100) / 100 };
}

function formatFileSize(value?: number) {
  if (typeof value !== "number" || value < 0) return null;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

function findEntityTitle(items: BetaEntity[], id?: string) {
  if (!id) return null;
  return items.find((item) => item.id === id)?.title ?? null;
}

function getEntityContextLabel(
  item: BetaEntity,
  projects: BetaEntity[] = [],
  customers: BetaEntity[] = [],
) {
  const labels = [
    findEntityTitle(customers, item.customerId),
    findEntityTitle(projects, item.projectId),
  ].filter(Boolean);

  return labels.length ? labels.join(" / ") : null;
}

function getEntityExportContext(item: BetaEntity, store: BetaStore) {
  const customerTitle = findEntityTitle(store.customers, item.customerId);
  const projectTitle = findEntityTitle(store.projects, item.projectId);
  const quoteTitle = findEntityTitle(store.quotes, item.quoteId);

  return {
    customerId: item.customerId,
    customerTitle,
    projectId: item.projectId,
    projectTitle,
    quoteId: item.quoteId,
    quoteTitle,
    label: getEntityContextLabel(item, store.projects, store.customers),
  };
}

function addDaysToIsoDate(date: string, days: number) {
  const [year, month, day] = date.split("-").map(Number);
  if (!year || !month || !day) return date;
  const parsed = new Date(Date.UTC(year, month - 1, day));
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

function getInvoiceRequiredFieldStatus(item: BetaEntity) {
  const labels: Record<InvoiceRequiredFieldCode, string> = {
    supplier_name: "Leistendes Unternehmen",
    supplier_address: "Anschrift leistendes Unternehmen",
    supplier_tax_id: "Steuernummer oder USt-IdNr.",
    recipient_name: "Rechnungsempfänger",
    recipient_address: "Anschrift Rechnungsempfänger",
    invoice_number: "Rechnungsnummer",
    issue_date: "Ausstellungsdatum",
    service_date: "Leistungsdatum",
    due_date: "Fälligkeitsdatum",
    service_description: "Leistungsbeschreibung",
    net_amount: "Nettoentgelt",
    tax_rate: "Steuersatz",
    payment_terms: "Zahlungsziel",
    discount_percent: "Rabatt/Skonto",
    discount_days: "Skontofrist",
    tax_explanation: "Steuerhinweis bei 0 % Steuersatz",
  };
  const missing = getInvoiceRequiredFieldCodes(item, {
    isCorrection: isCorrectionInvoice(item),
  }).map((code) => labels[code]);

  return {
    complete: missing.length === 0,
    missing,
  };
}

function getInvoiceConditionWarnings(item: BetaEntity) {
  const warnings: string[] = [];
  if (!isNumberInRange(item.taxRate, 0, MAX_DISCOUNT_PERCENT)) {
    warnings.push("Steuersatz außerhalb des erlaubten Bereichs");
  }
  if (!isNumberInRange(item.paymentTermsDays, 0, MAX_PAYMENT_TERMS_DAYS)) {
    warnings.push("Zahlungsziel außerhalb des erlaubten Bereichs");
  }
  if (!isNumberInRange(item.discountPercent ?? 0, 0, MAX_DISCOUNT_PERCENT)) {
    warnings.push("Rabatt/Skonto außerhalb des erlaubten Bereichs");
  }
  if (!isNumberInRange(item.discountDays ?? 0, 0, MAX_DISCOUNT_DAYS)) {
    warnings.push("Skontofrist außerhalb des erlaubten Bereichs");
  }
  if (
    isNumberInRange(item.paymentTermsDays, 0, MAX_PAYMENT_TERMS_DAYS) &&
    isNumberInRange(item.discountDays ?? 0, 0, MAX_DISCOUNT_DAYS) &&
    typeof item.discountDays === "number" &&
    item.discountDays > 0 &&
    typeof item.paymentTermsDays === "number" &&
    item.discountDays > item.paymentTermsDays
  ) {
    warnings.push("Skontofrist länger als Zahlungsziel");
  }
  return warnings;
}

function getInvoiceDiscountDueDate(item: BetaEntity) {
  const discountDays = getInvoiceDiscountDays(item);
  if (discountDays === null || discountDays <= 0) return undefined;
  return addDaysToIsoDate(item.date, Math.round(discountDays));
}

function getQuoteConditionWarnings(item: BetaEntity) {
  const warnings: string[] = [];
  if (
    typeof item.paymentTermsDays === "number" &&
    !isNumberInRange(item.paymentTermsDays, 0, MAX_PAYMENT_TERMS_DAYS)
  ) {
    warnings.push("Zahlungsziel außerhalb des erlaubten Bereichs");
  }
  if (
    typeof item.discountPercent === "number" &&
    !isNumberInRange(item.discountPercent, 0, MAX_DISCOUNT_PERCENT)
  ) {
    warnings.push("Rabatt außerhalb des erlaubten Bereichs");
  }
  return warnings;
}

function getQuoteDisplayAmount(item: BetaEntity) {
  const amounts = getQuoteAmounts(item);
  return amounts.amountAfterDiscount ?? amounts.baseAmount ?? item.amount;
}

function getInvoiceDisplayAmount(item: BetaEntity) {
  const amounts = getInvoiceAmounts(item);
  return amounts.grossAmount ?? item.amount;
}

function getEntityDisplayAmount(
  entityKey: WorkspaceCollection | undefined,
  item: BetaEntity,
) {
  if (entityKey === "quotes") return getQuoteDisplayAmount(item);
  if (entityKey === "invoices") return getInvoiceDisplayAmount(item);
  return item.amount;
}

function getDashboardDisplayAmount(store: BetaStore, item: BetaEntity) {
  if (store.quotes.some((quote) => quote.id === item.id)) {
    return getQuoteDisplayAmount(item);
  }
  if (store.invoices.some((invoice) => invoice.id === item.id)) {
    return getInvoiceDisplayAmount(item);
  }
  return item.amount;
}

function getCommercialLineItemExportDetails(item: BetaEntity) {
  const items = getCommercialLineItems(item).map((lineItem) => ({
    id: lineItem.id,
    description: lineItem.description,
    quantity: lineItem.quantity,
    unit: lineItem.unit,
    unitPrice: lineItem.unitPrice,
    netAmount: Math.round(lineItem.quantity * lineItem.unitPrice * 100) / 100,
  }));

  return {
    items,
    netAmount: getCommercialLineItemsNetAmount(item),
    source: items.length > 0 ? "line-items" : "legacy-amount",
  };
}

function getQuoteExportDetails(item: BetaEntity) {
  const amounts = getQuoteAmounts(item);
  const conditionWarnings = getQuoteConditionWarnings(item);
  const lineItems = getCommercialLineItemExportDetails(item);

  return {
    quote: {
      validUntil: item.quoteValidUntil,
      paymentTermsDays: getQuotePaymentTermsDays(item),
      discountPercent: amounts.discountPercent,
      baseAmount: amounts.baseAmount,
      discountAmount: amounts.discountAmount,
      amountAfterDiscount: amounts.amountAfterDiscount,
      lineItems,
      suggestionAdoptions: item.tenderSuggestionAdoptions ?? [],
      calculationSnapshot: item.tenderCalculationSnapshot,
      conditionWarnings,
      requiredConditionsComplete: conditionWarnings.length === 0,
    },
  };
}

function getLocalConditionCounts(store: BetaStore): LocalConditionCounts {
  return {
    quotesWithWarnings: store.quotes.filter(
      (item) => getQuoteConditionWarnings(item).length > 0,
    ).length,
    invoicesWithWarnings: store.invoices.filter(
      (item) => getInvoiceConditionWarnings(item).length > 0,
    ).length,
    incompleteInvoices: store.invoices.filter(
      (item) => !getInvoiceRequiredFieldStatus(item).complete,
    ).length,
  };
}

let desktopEInvoiceValidatorState: EInvoiceValidatorState = {
  available: false,
};

function getEInvoiceReadinessInput(
  item: BetaEntity,
  validator: EInvoiceValidatorState,
): EInvoiceReadinessInput {
  const amounts = getInvoiceAmounts(item);
  const billingProfile = readBillingProfile();
  const lineItems = getCommercialLineItemExportDetails(item);
  const reverseCharge = Boolean(item.reverseChargeConfirmation || item.reverseChargeNote?.trim());
  return {
    profile: billingProfile.eInvoiceProfile,
    validator,
    finalized: isFinalizedInvoice(item),
    invoiceNumber: item.invoiceNumber || item.id,
    issueDate: item.date,
    serviceDate: item.serviceDate,
    dueDate: item.dueDate,
    currencyCode: "EUR",
    reverseCharge,
    reverseChargeConfirmation: item.reverseChargeConfirmation,
    seller: {
      name: item.supplierName,
      taxIdentifier: item.supplierTaxId,
      contactTelephone: item.supplierPhone,
      electronicAddress: item.supplierElectronicAddress,
      electronicAddressScheme: item.supplierElectronicAddressScheme,
      postalAddress: item.supplierPostalAddress,
    },
    buyer: {
      name: item.recipientName,
      taxIdentifier: item.recipientTaxId,
      electronicAddress: item.recipientElectronicAddress,
      electronicAddressScheme: item.recipientElectronicAddressScheme,
      postalAddress: item.recipientPostalAddress,
    },
    buyerReference: item.buyerReference,
    lines: lineItems.items.map((lineItem) => ({
      id: lineItem.id,
      description: lineItem.description,
      quantity: lineItem.quantity,
      unitPrice: lineItem.unitPrice,
      netAmount: lineItem.netAmount,
      unitCode: mapCommercialUnitToUneceCode(lineItem.unit),
      vatCategoryCode: resolveVatCategoryCode(amounts.taxRate, reverseCharge),
      vatRate: amounts.taxRate,
    })),
    paymentMeansCode: billingProfile.paymentMeansCode,
    paymentAccountIdentifier: billingProfile.iban,
    netAmount: amounts.netAmount,
    taxAmount: amounts.taxAmount,
    grossAmount: amounts.grossAmount,
  };
}

function getInvoiceExportDetails(item: BetaEntity) {
  const requiredFieldStatus = getInvoiceRequiredFieldStatus(item);
  const amounts = getInvoiceAmounts(item);
  const billingProfile = readBillingProfile();
  const conditionWarnings = getInvoiceConditionWarnings(item);
  const lineItems = getCommercialLineItemExportDetails(item);
  const evidence = item.eInvoiceEvidence;
  const documentValidated = Boolean(
    evidence?.accepted &&
    evidence.invoiceId === item.id &&
    evidence.invoiceNumber === (item.invoiceNumber || item.id) &&
    evidence.profile === billingProfile.eInvoiceProfile,
  );
  const eInvoiceReadiness = assessEInvoiceReadiness(
    getEInvoiceReadinessInput(item, {
      ...desktopEInvoiceValidatorState,
      documentValidated,
    }),
  );

  return {
    requiredFieldStatus,
    eInvoiceReadiness,
    supplier: {
      name: item.supplierName,
      address: item.supplierAddress,
      postalAddress: item.supplierPostalAddress,
      taxId: item.supplierTaxId,
      phone: item.supplierPhone,
      electronicAddress: item.supplierElectronicAddress,
      electronicAddressScheme: item.supplierElectronicAddressScheme,
    },
    recipient: {
      name: item.recipientName,
      address: item.recipientAddress,
      postalAddress: item.recipientPostalAddress,
      electronicAddress: item.recipientElectronicAddress,
      electronicAddressScheme: item.recipientElectronicAddressScheme,
      buyerReference: item.buyerReference,
    },
    payment: {
      bankName: billingProfile.bankName,
      iban: billingProfile.iban,
      bic: billingProfile.bic,
      meansCode: billingProfile.paymentMeansCode,
      note: billingProfile.paymentNote,
    },
    invoice: {
      number: item.invoiceNumber || item.id,
      issueDate: item.date,
      serviceDate: item.serviceDate,
      dueDate: item.dueDate,
      paymentTermsDays: getInvoicePaymentTermsDays(item),
      discountPercent: getInvoiceDiscountPercent(item),
      discountDays: getInvoiceDiscountDays(item),
      discountDueDate: getInvoiceDiscountDueDate(item),
      conditionWarnings,
      requiredConditionsComplete: conditionWarnings.length === 0,
      serviceDescription: item.serviceDescription || item.subtitle,
      reductionNote: item.reductionNote,
      taxExemptionNote: item.taxExemptionNote,
      reverseChargeNote: item.reverseChargeNote,
      finalizedAt: item.finalizedAt,
      paidAt: item.paidAt,
      paymentSource: item.paymentSource,
      paymentReversedAt: item.paymentReversedAt,
      reminderLevel: item.reminderLevel,
      reminderDate: item.reminderDate,
      correctionOfInvoiceId: item.correctionOfInvoiceId,
      correctionCreatedAt: item.correctionCreatedAt,
      netAmount: amounts.netAmount,
      lineItems,
      taxRate: amounts.taxRate,
      taxAmount: amounts.taxAmount,
      grossAmount: amounts.grossAmount,
      discountAmount: amounts.discountAmount,
      payableWithDiscount: amounts.payableWithDiscount,
    },
  };
}

function isFinalizedInvoice(item: BetaEntity) {
  return item.status === "Finalisiert" || Boolean(item.finalizedAt);
}

function isCorrectionInvoice(item: BetaEntity) {
  return item.status === "Gutschrift" || Boolean(item.correctionOfInvoiceId);
}

function getFinalInvoiceOutputBlockReason(item: BetaEntity) {
  if (!isFinalizedInvoice(item)) {
    return "Rechnungs-PDF erst nach erfolgreicher Finalisierung verfügbar.";
  }

  const requiredFieldStatus = getInvoiceRequiredFieldStatus(item);
  if (!requiredFieldStatus.complete) {
    return `Rechnungs-PDF blockiert. Fehlende Pflichtangaben: ${requiredFieldStatus.missing.join(", ")}.`;
  }

  const conditionWarnings = getInvoiceConditionWarnings(item);
  if (conditionWarnings.length > 0) {
    return `Rechnungs-PDF blockiert. Rechnungswerte prüfen: ${conditionWarnings.join(", ")}.`;
  }

  return null;
}

function findDuplicateInvoiceNumber(
  invoices: BetaEntity[],
  invoiceNumber: string,
  currentId?: string,
) {
  const normalized = invoiceNumber.trim().toLocaleLowerCase("de-DE");
  if (!normalized) return null;

  return (
    invoices.find(
      (item) =>
        item.id !== currentId &&
        (item.invoiceNumber || item.id).trim().toLocaleLowerCase("de-DE") ===
          normalized,
    ) ?? null
  );
}

async function buildBetaBackup(): Promise<BetaBackupPayload> {
  const { loadCompanyArchiveLearningReviews } =
    await import("@/domain/companyArchiveReviewRepository");
  const store = readBetaStore();
  const auditJournalIntegrity = readAuditJournalIntegrity();
  if (!auditJournalIntegrity.valid) {
    throw new Error("invalid_local_audit_journal");
  }
  const invoiceAuditConsistency = inspectInvoiceAuditConsistency(
    store.invoices,
    auditJournalIntegrity.entries,
  );
  if (!invoiceAuditConsistency.valid) {
    throw new Error("invalid_local_invoice_audit_consistency");
  }
  const auditAnchor = await inspectProtectedAuditAnchor(
    auditJournalIntegrity.entries,
  );
  if (!auditAnchor.valid) {
    throw new Error("invalid_protected_audit_anchor");
  }
  const bankTransactionsIntegrity = readBankTransactionsIntegrity();
  if (!bankTransactionsIntegrity.valid) {
    throw new Error("invalid_local_bank_transactions");
  }
  const { collectDocumentBackupFiles } =
    await import("@/domain/documentBackup");
  const capabilities = getAppCapabilities("desktop-beta");
  const { documentFiles, documentFileWarnings } =
    await collectDocumentBackupFiles(
      store.documents,
      capabilities.canReadLocalFiles && window.desktop?.readFile
        ? (targetPath) => window.desktop!.readFile(targetPath)
        : undefined,
    );
  const { collectEInvoiceBackupArtifacts } =
    await import("@/domain/eInvoiceBackup");
  const { artifacts: eInvoiceFiles, warnings: eInvoiceFileWarnings } =
    await collectEInvoiceBackupArtifacts(
      store.invoices,
      capabilities.canReadLocalFiles && window.desktop?.readFile
        ? (targetPath) => window.desktop!.readFile(targetPath)
        : undefined,
      MAX_BACKUP_DOCUMENT_BYTES,
    );

  return {
    app: "Bauplan Buddy",
    type: "desktop-beta-backup",
    schemaVersion: BETA_BACKUP_SCHEMA_VERSION,
    version: "0.0.2-beta.17",
    exportedAt: new Date().toISOString(),
    store,
    printSettings: readPrintSettings(),
    billingProfile: readBillingProfile(),
    calculationProfile: readCalculationProfile(),
    conditionCounts: getLocalConditionCounts(store),
    numbering: readNumberingState(store),
    auditJournal: auditJournalIntegrity.entries,
    auditAnchor,
    bankTransactions: bankTransactionsIntegrity.transactions,
    companyArchiveReviews: loadCompanyArchiveLearningReviews(localStorage),
    documentStorage:
      "Metadaten, verfügbare lokale Dokumentdateien und vollständige E-Rechnungsnachweise werden gesichert.",
    documentFiles,
    documentFileWarnings,
    eInvoiceFiles,
    eInvoiceFileWarnings,
  };
}

async function downloadBetaBackup() {
  downloadJsonFile("bauplan-buddy-beta-backup", await buildBetaBackup());
}

function downloadJsonFile(filenamePrefix: string, payload: unknown) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function downloadCsvFile(filenamePrefix: string, content: string) {
  const blob = new Blob([content], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

async function downloadBetaSupportReport() {
  const store = readBetaStore();
  const user = readJson<BetaUser | null>(USER_KEY, null);
  const printSettings = readPrintSettings();
  const billingProfile = readBillingProfile();
  const numbering = readNumberingState(store);
  const auditChain = readAuditJournalIntegrity();
  const auditJournal = auditChain.entries;
  const auditAnchor = await inspectProtectedAuditAnchor(auditJournal);
  const bankTransactionsIntegrity = readBankTransactionsIntegrity();
  const bankTransactions = bankTransactionsIntegrity.transactions;
  const conditionCounts = getLocalConditionCounts(store);
  downloadJsonFile("bauplan-buddy-beta-supportbericht", {
    app: "Bauplan Buddy",
    type: "desktop-beta-support-report",
    version: "0.0.2-beta.17",
    createdAt: new Date().toISOString(),
    runtime: {
      desktop: isDesktopRuntime(),
      userAgent: window.navigator.userAgent,
      language: window.navigator.language,
      route: window.location.hash || window.location.pathname,
    },
    user: user
      ? {
          authenticated: true,
          role: user.role,
        }
      : null,
    dataCounts: {
      projects: store.projects.length,
      quotes: store.quotes.length,
      invoices: store.invoices.length,
      customers: store.customers.length,
      appointments: store.appointments.length,
      documents: store.documents.length,
      tenderPlanReviews: store.tenderPlanReviews.length,
      projectTimeEntries: store.projectTimeEntries.length,
      projectDirectCostEntries: store.projectDirectCostEntries.length,
    },
    conditionCounts,
    documentCounts: {
      imported: store.documents.filter(
        (item) => item.documentSource === "imported",
      ).length,
      linked: store.documents.filter((item) => item.documentSource === "linked")
        .length,
      missing: store.documents.filter((item) => item.missing).length,
      assigned: store.documents.filter(
        (item) => item.projectId || item.customerId,
      ).length,
    },
    auditCounts: {
      entries: auditJournal.length,
      invoiceEvents: auditJournal.filter(
        (entry) => entry.entityType === "invoice",
      ).length,
      lastEntryAt: auditJournal[0]?.timestamp,
      chainValid: auditChain.valid,
      chainChecked: auditChain.checked,
      chainInvalidEntries: auditChain.invalidEntries.length,
      protectedAnchor: auditAnchor,
    },
    numbering: {
      invoiceNext: numbering.invoiceNext,
      creditNext: numbering.creditNext,
    },
    bankImport: {
      storageValid: bankTransactionsIntegrity.valid,
      invalidEntries: bankTransactionsIntegrity.invalidEntries,
      transactions: bankTransactions.length,
      matched: bankTransactions.filter((item) => item.matchedInvoiceId).length,
      automaticMatches: bankTransactions.filter(
        (item) => item.matchedBy === "auto",
      ).length,
      manualMatches: bankTransactions.filter(
        (item) => item.matchedBy === "manual",
      ).length,
    },
    printLayout: {
      paperSize: printSettings.paperSize,
      orientation: printSettings.orientation,
      marginPreset: printSettings.marginPreset,
      hasLogo: Boolean(printSettings.logoDataUrl),
      logoSize: printSettings.logoSize,
      logoPlacement: printSettings.logoPlacement,
      hasLetterhead: Boolean(printSettings.letterhead.trim()),
      hasFooter: Boolean(printSettings.footer.trim()),
    },
    billingProfile: {
      supplierNameSet: Boolean(billingProfile.supplierName.trim()),
      supplierAddressSet: Boolean(billingProfile.supplierAddress.trim()),
      supplierStructuredAddressComplete: Boolean(
        billingProfile.supplierPostalAddress.street.trim() &&
        billingProfile.supplierPostalAddress.postalCode.trim() &&
        billingProfile.supplierPostalAddress.city.trim() &&
        /^[A-Z]{2}$/.test(
          billingProfile.supplierPostalAddress.countryCode.trim(),
        ),
      ),
      supplierTaxIdSet: Boolean(billingProfile.supplierTaxId.trim()),
      eInvoiceProfile: billingProfile.eInvoiceProfile,
      supplierElectronicAddressSet: Boolean(
        billingProfile.supplierElectronicAddress.trim(),
      ),
      supplierElectronicAddressSchemeSet: Boolean(
        billingProfile.supplierElectronicAddressScheme.trim(),
      ),
      bankNameSet: Boolean(billingProfile.bankName.trim()),
      ibanSet: Boolean(billingProfile.iban.trim()),
      bicSet: Boolean(billingProfile.bic.trim()),
      paymentMeansCode: billingProfile.paymentMeansCode,
      paymentNoteSet: Boolean(billingProfile.paymentNote.trim()),
      defaultTaxRate: billingProfile.defaultTaxRate,
      defaultPaymentTermsDays: billingProfile.defaultPaymentTermsDays,
    },
  });
}

async function downloadBetaComplianceExport() {
  const store = readBetaStore();
  const auditChain = readAuditJournalIntegrity();
  const auditJournal = auditChain.entries;
  const auditAnchor = await inspectProtectedAuditAnchor(auditJournal);
  if (!auditChain.valid || !auditAnchor.valid) {
    return false;
  }
  const bankTransactionsIntegrity = readBankTransactionsIntegrity();
  const bankTransactions = bankTransactionsIntegrity.transactions;
  const numbering = readNumberingState(store);
  const conditionCounts = getLocalConditionCounts(store);

  downloadJsonFile("bauplan-buddy-beta-rechnungs-audit-export", {
    app: "Bauplan Buddy",
    type: "desktop-beta-invoice-audit-export",
    version: "0.0.2-beta.17",
    exportedAt: new Date().toISOString(),
    notice:
      "Lokaler Beta-Prüfexport. Keine GoBD-, E-Rechnungs- oder steuerliche Produktivfreigabe.",
    numbering,
    invoices: store.invoices.map((invoice) => ({
      id: invoice.id,
      title: invoice.title,
      status: invoice.status,
      customerId: invoice.customerId,
      projectId: invoice.projectId,
      date: invoice.date,
      amount: invoice.amount,
      invoiceDetails: getInvoiceExportDetails(invoice),
    })),
    customers: store.customers.map((customer) => ({
      id: customer.id,
      title: customer.title,
      subtitle: customer.subtitle,
      status: customer.status,
    })),
    projects: store.projects.map((project) => ({
      id: project.id,
      title: project.title,
      subtitle: project.subtitle,
      status: project.status,
      customerId: project.customerId,
    })),
    auditJournal,
    auditChain,
    auditAnchor,
    bankTransactions,
    bankTransactionsIntegrity: {
      valid: bankTransactionsIntegrity.valid,
      invalidEntries: bankTransactionsIntegrity.invalidEntries,
      issue: bankTransactionsIntegrity.issue,
    },
    summary: {
      invoices: store.invoices.length,
      finalizedInvoices: store.invoices.filter(isFinalizedInvoice).length,
      corrections: store.invoices.filter(isCorrectionInvoice).length,
      auditEntries: auditJournal.length,
      bankTransactions: bankTransactions.length,
      matchedBankTransactions: bankTransactions.filter(
        (transaction) => transaction.matchedInvoiceId,
      ).length,
      remindedInvoices: store.invoices.filter(
        (invoice) => invoice.reminderLevel,
      ).length,
      incompleteInvoices: conditionCounts.incompleteInvoices,
      invoicesWithConditionWarnings: conditionCounts.invoicesWithWarnings,
    },
  });
  return true;
}

function downloadBetaEntityExport(
  entityKey: WorkspaceCollection,
  item: BetaEntity,
) {
  const store = readBetaStore();
  const invoiceDetails =
    entityKey === "invoices" ? getInvoiceExportDetails(item) : undefined;
  const exportLabels: Record<WorkspaceCollection, string> = {
    projects: "projekt",
    quotes: "angebot",
    invoices: "rechnung",
    customers: "kunde",
    appointments: "termin",
    documents: "dokument",
  };

  downloadJsonFile(`bauplan-buddy-beta-${exportLabels[entityKey]}-${item.id}`, {
    app: "Bauplan Buddy",
    type: `desktop-beta-${exportLabels[entityKey]}-export`,
    version: "0.0.2-beta.17",
    exportedAt: new Date().toISOString(),
    betaNotice:
      "Lokale Exportdatei. Nicht als finales Rechnungs- oder Angebotsdokument verwenden.",
    complianceStatus: {
      runtime: "desktop-local-storage",
      localExport: true,
      goBDApproved: false,
      automaticBankSync: false,
      requiredFieldsComplete:
        entityKey === "invoices"
          ? invoiceDetails?.requiredFieldStatus.complete
          : undefined,
      eInvoiceReady:
        entityKey === "invoices"
          ? Boolean(invoiceDetails?.eInvoiceReadiness.ready)
          : false,
      conditionsComplete:
        entityKey === "invoices"
          ? getInvoiceConditionWarnings(item).length === 0
          : entityKey === "quotes"
            ? getQuoteConditionWarnings(item).length === 0
            : undefined,
    },
    printSettings: readPrintSettings(),
    context: getEntityExportContext(item, store),
    quoteDetails:
      entityKey === "quotes" ? getQuoteExportDetails(item) : undefined,
    invoiceDetails,
    record: item,
  });
}

async function downloadBetaEntityPdf(
  entityKey: "quotes" | "invoices",
  item: BetaEntity,
  notify?: (message: string) => void,
) {
  if (entityKey === "invoices") {
    const blockReason = getFinalInvoiceOutputBlockReason(item);
    if (blockReason) {
      notify?.(blockReason);
      return;
    }
  }

  const store = readBetaStore();
  const context = getEntityExportContext(item, store);
  const printSettings = readPrintSettings();

  try {
    const { downloadLocalPdf } = await import("@/domain/localPdfExport");
    if (entityKey === "quotes") {
      const details = getQuoteExportDetails(item);
      const amounts = getQuoteAmounts(item);
      const lineItems = getCommercialLineItems(item);
      const { buildQuotePdfDocument } = await import("@/domain/quotePdf");
      await downloadLocalPdf(buildQuotePdfDocument({
        number: item.id,
        customerNumber: item.customerId,
        customerName: context.customerTitle || item.subtitle,
        customerAddress: item.customerAddress,
        customerContact: item.customerPhone ? `Tel.: ${item.customerPhone}` : undefined,
        projectName: context.projectTitle || item.title,
        issueDate: item.date,
        validUntil: details.quote.validUntil,
        status: item.status,
        lines: lineItems,
        baseAmount: amounts.baseAmount ?? item.amount ?? 0,
        discountPercent: amounts.discountPercent,
        discountAmount: amounts.discountAmount ?? undefined,
        totalAmount: amounts.amountAfterDiscount ?? item.amount ?? 0,
        paymentTermsDays: details.quote.paymentTermsDays,
        taxTreatment: item.reverseChargeNote ? "reverse_charge_13b" : "standard",
        taxRate: item.taxRate ?? readBillingProfile().defaultTaxRate,
        notes: details.quote.conditionWarnings.length
          ? `Konditionen prüfen: ${details.quote.conditionWarnings.join(", ")}.`
          : undefined,
      }, printSettings, readBillingProfile()));
    } else {
      const details = getInvoiceExportDetails(item);
      const amounts = getInvoiceAmounts(item);
      const { buildInvoicePdfDocument } = await import("@/domain/invoicePdf");
      await downloadLocalPdf(buildInvoicePdfDocument(
        item,
        context,
        amounts,
        printSettings,
        readBillingProfile(),
      ));
    }
    notify?.("PDF wurde heruntergeladen.");
  } catch {
    notify?.("Die PDF-Datei konnte nicht erstellt werden.");
  }
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatPrintBlock(value: string) {
  return escapeHtml(value).replace(/\n/g, "<br />");
}

function getPrintLogoClass(settings: PrintSettings) {
  return `brand-logo brand-logo-${settings.logoSize}`;
}

function getPrintBrandClass(settings: PrintSettings) {
  return settings.logoPlacement === "above" ? "brand brand-above" : "brand";
}

function renderPrintLogoHtml(settings: PrintSettings) {
  if (!settings.logoDataUrl) return "";

  const alt = settings.logoName ? `Logo ${settings.logoName}` : "Logo";

  return `<img class="${getPrintLogoClass(settings)}" src="${escapeHtml(settings.logoDataUrl)}" alt="${escapeHtml(alt)}" />`;
}

function renderPrintLineItemsHtml(item: BetaEntity) {
  const lineItems = getCommercialLineItems(item);
  if (!lineItems.length) return "";

  const rows = lineItems
    .map(
      (lineItem, index) => `
        <tr>
          <td>${index + 1}</td>
          <td>${escapeHtml(lineItem.description)}</td>
          <td class="numeric">${escapeHtml(String(lineItem.quantity))}</td>
          <td>${escapeHtml(lineItem.unit || "")}</td>
          <td class="numeric">${escapeHtml(formatAmount(lineItem.unitPrice) || "")}</td>
          <td class="numeric">${escapeHtml(formatAmount(lineItem.quantity * lineItem.unitPrice) || "")}</td>
        </tr>`,
    )
    .join("");

  return `
    <section class="line-items" aria-label="Positionen">
      <h2>Positionen</h2>
      <table>
        <thead>
          <tr>
            <th>Nr.</th>
            <th>Beschreibung</th>
            <th class="numeric">Menge</th>
            <th>Einheit</th>
            <th class="numeric">Einzelpreis</th>
            <th class="numeric">Summe</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </section>`;
}

function openBetaPrintPreview(
  entityKey: WorkspaceCollection,
  item: BetaEntity,
  notify?: (message: string) => void,
) {
  const store = readBetaStore();
  const printSettings = readPrintSettings();
  const printLayout = getPrintLayout(printSettings);
  const documentLabels: Record<WorkspaceCollection, string> = {
    projects: "Projekt",
    quotes: "Angebot",
    invoices: "Rechnung",
    customers: "Kunde",
    appointments: "Termin",
    documents: "Dokument",
  };
  const amount = formatAmount(getEntityDisplayAmount(entityKey, item));
  const context = getEntityExportContext(item, store);
  const quoteDetails =
    entityKey === "quotes" ? getQuoteExportDetails(item) : null;
  const quoteAmounts = quoteDetails ? getQuoteAmounts(item) : null;
  const invoiceDetails =
    entityKey === "invoices" ? getInvoiceExportDetails(item) : null;
  const invoiceAmounts = invoiceDetails ? getInvoiceAmounts(item) : null;
  const lineItemsHtml =
    entityKey === "quotes" || entityKey === "invoices"
      ? renderPrintLineItemsHtml(item)
      : "";
  const preview = window.open("", "_blank", "width=980,height=760");

  if (!preview) {
    notify?.("Die Druckansicht konnte nicht geöffnet werden.");
    return;
  }

  preview.document.write(`<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8" />
  <title>${documentLabels[entityKey]} ${escapeHtml(item.id)}</title>
  <style>
    @page {
      size: ${printSettings.paperSize} ${printSettings.orientation};
      margin: ${printLayout.marginMm}mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      color: #111827;
      background: #f3f4f6;
      font-family: Arial, Helvetica, sans-serif;
      line-height: 1.45;
    }
    .toolbar {
      position: sticky;
      top: 0;
      display: flex;
      gap: 8px;
      justify-content: flex-end;
      padding: 12px 18px;
      background: #111827;
    }
    .toolbar button {
      border: 0;
      border-radius: 6px;
      padding: 9px 14px;
      color: #111827;
      background: #ffffff;
      font-weight: 600;
      cursor: pointer;
    }
    .page {
      width: ${printLayout.pageWidth};
      min-height: ${printLayout.pageHeight};
      margin: 18px auto;
      padding: ${printLayout.marginMm}mm;
      background: #ffffff;
      box-shadow: 0 14px 45px rgba(15, 23, 42, 0.18);
    }
    header {
      display: flex;
      justify-content: space-between;
      gap: 24px;
      border-bottom: 1px solid #d1d5db;
      padding-bottom: 18px;
      white-space: pre-line;
    }
    .brand {
      display: flex;
      align-items: flex-start;
      gap: 14px;
      min-width: 0;
    }
    .brand-above {
      flex-direction: column;
      gap: 8px;
    }
    .brand-logo {
      max-width: 42mm;
      max-height: 22mm;
      object-fit: contain;
      flex: 0 0 auto;
    }
    .brand-logo-small {
      max-width: 30mm;
      max-height: 16mm;
    }
    .brand-logo-large {
      max-width: 54mm;
      max-height: 28mm;
    }
    .doc-type {
      text-align: right;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #4b5563;
      font-size: 12px;
      font-weight: 700;
    }
    h1 { margin: 34px 0 8px; font-size: 28px; }
    .meta {
      display: grid;
      grid-template-columns: 140px 1fr;
      gap: 8px 18px;
      margin: 28px 0;
    }
	    .meta dt { color: #6b7280; }
	    .meta dd { margin: 0; font-weight: 600; }
	    .line-items {
	      margin: 28px 0;
	    }
	    .line-items h2 {
	      margin: 0 0 10px;
	      font-size: 16px;
	    }
	    .line-items table {
	      width: 100%;
	      border-collapse: collapse;
	      font-size: 12px;
	    }
	    .line-items th,
	    .line-items td {
	      border-bottom: 1px solid #e5e7eb;
	      padding: 8px 6px;
	      text-align: left;
	      vertical-align: top;
	    }
	    .line-items th {
	      color: #4b5563;
	      background: #f9fafb;
	      font-weight: 700;
	    }
	    .line-items .numeric {
	      text-align: right;
	      white-space: nowrap;
	    }
	    .notice {
      margin-top: 24px;
      border: 1px solid #fde68a;
      background: #fffbeb;
      padding: 12px;
      color: #92400e;
      font-size: 13px;
    }
    footer {
      margin-top: 70mm;
      border-top: 1px solid #d1d5db;
      padding-top: 14px;
      color: #4b5563;
      font-size: 12px;
      white-space: pre-line;
    }
    @media print {
      body { background: #ffffff; }
      .toolbar { display: none; }
      .page {
        width: auto;
        min-height: auto;
        margin: 0;
        padding: 0;
        box-shadow: none;
      }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <button id="print-document" type="button">Drucker-Einstellungen &ouml;ffnen</button>
    <button id="close-print-preview" type="button">Schließen</button>
  </div>
  <main class="page">
    <header>
      <div class="${getPrintBrandClass(printSettings)}">
        ${renderPrintLogoHtml(printSettings)}
        <div>${formatPrintBlock(printSettings.letterhead)}</div>
      </div>
      <div class="doc-type">Druckansicht<br />${documentLabels[entityKey]}<br />${printLayout.label}</div>
    </header>
    <h1>${escapeHtml(item.title)}</h1>
    <p>${escapeHtml(item.subtitle)}</p>
    <dl class="meta">
      <dt>Nummer</dt><dd>${escapeHtml(item.id)}</dd>
      <dt>Status</dt><dd>${escapeHtml(item.status)}</dd>
      <dt>Datum</dt><dd>${escapeHtml(item.date)}</dd>
      ${context.customerTitle ? `<dt>Kunde</dt><dd>${escapeHtml(context.customerTitle)}</dd>` : ""}
      ${context.projectTitle ? `<dt>Projekt</dt><dd>${escapeHtml(context.projectTitle)}</dd>` : ""}
      ${amount ? `<dt>Betrag</dt><dd>${escapeHtml(amount)}</dd>` : ""}
      ${
        quoteDetails
          ? `
      <dt>Angebot gültig bis</dt><dd>${escapeHtml(quoteDetails.quote.validUntil || "")}</dd>
      ${
        quoteDetails.quote.conditionWarnings.length > 0
          ? `<dt>Konditionen prüfen</dt><dd>${escapeHtml(quoteDetails.quote.conditionWarnings.join(", "))}</dd>`
          : ""
      }
      <dt>Zahlungsziel nach Rechnung</dt><dd>${escapeHtml(typeof quoteDetails.quote.paymentTermsDays === "number" ? `${quoteDetails.quote.paymentTermsDays} Tage` : "")}</dd>
      ${
        quoteDetails.quote.discountPercent &&
        quoteDetails.quote.discountPercent > 0
          ? `<dt>Angebotsrabatt</dt><dd>${escapeHtml(`${quoteDetails.quote.discountPercent} %`)}</dd>`
          : ""
      }
      ${
        quoteAmounts?.discountAmount && quoteAmounts.amountAfterDiscount
          ? `<dt>Rabattbetrag</dt><dd>${escapeHtml(formatAmount(quoteAmounts.discountAmount) || "")}</dd><dt>Angebot nach Rabatt</dt><dd>${escapeHtml(formatAmount(quoteAmounts.amountAfterDiscount) || "")}</dd>`
          : ""
      }`
          : ""
      }
      ${
        invoiceDetails
          ? `
      <dt>Rechnungsnummer</dt><dd>${escapeHtml(invoiceDetails.invoice.number)}</dd>
      <dt>Ausstellungsdatum</dt><dd>${escapeHtml(invoiceDetails.invoice.issueDate || "")}</dd>
      <dt>Leistungsdatum</dt><dd>${escapeHtml(invoiceDetails.invoice.serviceDate || "")}</dd>
      <dt>Fällig am</dt><dd>${escapeHtml(invoiceDetails.invoice.dueDate || "")}</dd>
      ${
        invoiceDetails.invoice.conditionWarnings.length > 0
          ? `<dt>Rechnungswerte prüfen</dt><dd>${escapeHtml(invoiceDetails.invoice.conditionWarnings.join(", "))}</dd>`
          : ""
      }
      <dt>Zahlungsziel</dt><dd>${escapeHtml(typeof invoiceDetails.invoice.paymentTermsDays === "number" ? `${invoiceDetails.invoice.paymentTermsDays} Tage` : "")}</dd>
      ${
        invoiceDetails.invoice.discountPercent &&
        invoiceDetails.invoice.discountPercent > 0
          ? `<dt>Rabatt / Skonto</dt><dd>${escapeHtml(`${invoiceDetails.invoice.discountPercent} %${invoiceDetails.invoice.discountDays ? ` innerhalb ${invoiceDetails.invoice.discountDays} Tagen` : ""}${invoiceDetails.invoice.discountDueDate ? ` bis ${invoiceDetails.invoice.discountDueDate}` : ""}`)}</dd>`
          : ""
      }
      <dt>Leistung</dt><dd>${escapeHtml(invoiceDetails.invoice.serviceDescription || "")}</dd>
      <dt>Leistendes Unternehmen</dt><dd>${formatPrintBlock(invoiceDetails.supplier.name || "")}<br />${formatPrintBlock(invoiceDetails.supplier.address || "")}</dd>
      <dt>Steuernummer / USt-IdNr.</dt><dd>${escapeHtml(invoiceDetails.supplier.taxId || "")}</dd>
      <dt>Rechnungsempfänger</dt><dd>${formatPrintBlock(invoiceDetails.recipient.name || "")}<br />${formatPrintBlock(invoiceDetails.recipient.address || "")}</dd>
      <dt>Netto</dt><dd>${escapeHtml(formatAmount(invoiceAmounts?.netAmount ?? undefined) || "")}</dd>
      <dt>Steuersatz</dt><dd>${escapeHtml(String(invoiceDetails.invoice.taxRate ?? ""))} %</dd>
      <dt>Steuerbetrag</dt><dd>${escapeHtml(formatAmount(invoiceAmounts?.taxAmount ?? undefined) || "")}</dd>
      <dt>Brutto</dt><dd>${escapeHtml(formatAmount(invoiceAmounts?.grossAmount ?? undefined) || "")}</dd>
      ${
        invoiceAmounts?.discountAmount && invoiceAmounts.payableWithDiscount
          ? `<dt>Skontobetrag</dt><dd>${escapeHtml(formatAmount(invoiceAmounts.discountAmount) || "")}</dd><dt>Zahlbetrag bei Skonto</dt><dd>${escapeHtml(formatAmount(invoiceAmounts.payableWithDiscount) || "")}</dd>`
          : ""
      }
      ${
        invoiceDetails.payment.bankName ||
        invoiceDetails.payment.iban ||
        invoiceDetails.payment.bic ||
        invoiceDetails.payment.meansCode ||
        invoiceDetails.payment.note
          ? `<dt>Zahlungsdaten</dt><dd>${formatPrintBlock(
              [
                invoiceDetails.payment.bankName
                  ? `Bank: ${invoiceDetails.payment.bankName}`
                  : "",
                invoiceDetails.payment.meansCode === "58"
                  ? "Zahlungsart: SEPA-Überweisung (58)"
                  : "Zahlungsart: Überweisung (30)",
                invoiceDetails.payment.iban
                  ? `IBAN: ${invoiceDetails.payment.iban}`
                  : "",
                invoiceDetails.payment.bic
                  ? `BIC: ${invoiceDetails.payment.bic}`
                  : "",
                invoiceDetails.payment.note,
              ]
                .filter(Boolean)
                .join("\n"),
            )}</dd>`
          : ""
      }
      ${
        invoiceDetails.invoice.finalizedAt
          ? `<dt>Finalisiert am</dt><dd>${escapeHtml(new Date(invoiceDetails.invoice.finalizedAt).toLocaleString("de-DE"))}</dd>`
          : ""
      }
      ${
        invoiceDetails.invoice.paidAt
          ? `<dt>Zahlung bestätigt am</dt><dd>${escapeHtml(new Date(invoiceDetails.invoice.paidAt).toLocaleString("de-DE"))}</dd>`
          : ""
      }
      ${
        invoiceDetails.invoice.paymentSource
          ? `<dt>Zahlungsquelle</dt><dd>${escapeHtml(invoiceDetails.invoice.paymentSource === "bank_match" ? "Bankzuordnung" : "Manuelle Bestätigung")}</dd>`
          : ""
      }
      ${
        invoiceDetails.invoice.paymentReversedAt
          ? `<dt>Zahlungsstorno am</dt><dd>${escapeHtml(new Date(invoiceDetails.invoice.paymentReversedAt).toLocaleString("de-DE"))}</dd>`
          : ""
      }
      ${
        invoiceDetails.invoice.reminderLevel
          ? `<dt>Mahnstufe</dt><dd>${escapeHtml(String(invoiceDetails.invoice.reminderLevel))}</dd>`
          : ""
      }
      ${
        invoiceDetails.invoice.reminderDate
          ? `<dt>Letzte Mahnung</dt><dd>${escapeHtml(invoiceDetails.invoice.reminderDate)}</dd>`
          : ""
      }
      ${
        invoiceDetails.invoice.correctionOfInvoiceId
          ? `<dt>Korrektur zu</dt><dd>${escapeHtml(invoiceDetails.invoice.correctionOfInvoiceId)}</dd>`
          : ""
      }
      ${
        invoiceDetails.invoice.reductionNote
          ? `<dt>Minderung</dt><dd>${escapeHtml(invoiceDetails.invoice.reductionNote)}</dd>`
          : ""
      }
      ${
        invoiceDetails.invoice.taxExemptionNote
          ? `<dt>Steuerhinweis</dt><dd>${escapeHtml(invoiceDetails.invoice.taxExemptionNote)}</dd>`
          : ""
      }
      ${
        invoiceDetails.invoice.reverseChargeNote
          ? `<dt>Reverse Charge</dt><dd>${escapeHtml(invoiceDetails.invoice.reverseChargeNote)}</dd>`
          : ""
      }`
          : ""
      }
	    </dl>
	    ${lineItemsHtml}
	    <div class="notice">
      Prüfen Sie Briefkopf, Brieffuß, Beträge und Pflichtangaben vor dem Versand.
      ${
        invoiceDetails && !invoiceDetails.requiredFieldStatus.complete
          ? `<br />Fehlende Pflichtangaben: ${escapeHtml(invoiceDetails.requiredFieldStatus.missing.join(", "))}.`
          : ""
      }
      ${
        invoiceDetails?.invoice.finalizedAt
          ? "<br />Diese Rechnung wurde lokal finalisiert und ist in der App für Bearbeitung gesperrt."
          : ""
      }
      ${
        invoiceDetails?.invoice.correctionOfInvoiceId
          ? `<br />Diese Gutschrift bezieht sich auf Rechnung ${escapeHtml(invoiceDetails.invoice.correctionOfInvoiceId)}.`
          : ""
      }
    </div>
    <footer>${formatPrintBlock(printSettings.footer)}</footer>
  </main>
</body>
</html>`);
  preview.document.close();
  preview.document
    .getElementById("print-document")
    ?.addEventListener("click", () => preview.print());
  preview.document
    .getElementById("close-print-preview")
    ?.addEventListener("click", () => preview.close());
  preview.focus();
}

function openPrintSettingsTestPreview() {
  openBetaPrintPreview("invoices", {
    id: "DRUCK-VORSCHAU",
    title: "Drucklayout-Vorschau",
    subtitle: "Ansicht für Briefkopf, Brieffuß, Papierformat und Druckränder.",
    status: "Vorschau",
    amount: 1234.56,
    date: new Date().toISOString().slice(0, 10),
  });
}

class BetaErrorBoundary extends Component<
  {
    children: ReactNode;
    onError?: (error: Error, errorInfo: ErrorInfo) => void;
  },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    this.props.onError?.(error, errorInfo);
    console.error("Bauplan Buddy beta error:", error, errorInfo);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <main className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
        <Card className="w-full max-w-xl">
          <CardHeader>
            <CardTitle>Diese Ansicht konnte nicht geladen werden</CardTitle>
            <p className="text-sm text-muted-foreground">
              Ihre lokalen Daten bleiben auf diesem Gerät gespeichert. Sichern
              Sie die Daten, laden Sie die App neu oder kontaktieren Sie den
              Support mit einer kurzen Beschreibung des letzten Schritts.
            </p>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <Button onClick={() => window.location.reload()}>Neu laden</Button>
            <Button variant="outline" onClick={() => void downloadBetaBackup()}>
              Daten sichern
            </Button>
            <Button variant="outline" onClick={downloadBetaSupportReport}>
              Supportbericht herunterladen
            </Button>
            <Button variant="outline" asChild>
              <a href="mailto:support@bauplanbuddy.com">Support kontaktieren</a>
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }
}

function useBetaStore(notify?: (message: string) => void) {
  const [store, setStore] = useState<BetaStore>(() => readBetaStore());
  const auditMutationActiveRef = useRef(false);

  const saveStore = (next: BetaStore) => {
    try {
      getBetaWorkspaceRepository().write(next);
      setStore(next);
      return true;
    } catch {
      notify?.(
        "Die lokalen Daten konnten nicht gespeichert werden. Bitte Speicherplatz prüfen und eine Datensicherung erstellen.",
      );
      return false;
    }
  };

  const runEntityMutation = (
    collection:
      "projects" | "customers" | "quotes" | "appointments" | "documents",
    mutation: (
      repository: ReturnType<typeof createWorkspaceEntityRepository>,
    ) => void,
  ) => {
    try {
      mutation(
        createWorkspaceEntityRepository(
          getBetaWorkspaceRepository(),
          collection,
        ),
      );
      setStore(readBetaStore());
      return true;
    } catch {
      notify?.(
        "Die lokalen Daten konnten nicht gespeichert werden. Bitte Speicherplatz prüfen und eine Datensicherung erstellen.",
      );
      return false;
    }
  };

  const deleteImportedFileCopy = async (targetPath: string) => {
    const deleteImportedFile = window.desktop?.deleteImportedFile;
    if (!deleteImportedFile) {
      return { ok: false, reason: "desktop_api_unavailable" };
    }
    try {
      return await deleteImportedFile(targetPath);
    } catch {
      return { ok: false, reason: "desktop_ipc_failed" };
    }
  };

  const saveStoreWithAudit = async (
    next: BetaStore,
    mutations: BetaAuditMutation[],
  ) => {
    if (auditMutationActiveRef.current) {
      notify?.(
        "Eine Rechnungsänderung wird bereits sicher gespeichert. Bitte warten Sie einen Moment.",
      );
      return false;
    }
    auditMutationActiveRef.current = true;
    const auditIntegrity = readAuditJournalIntegrity();
    if (!auditIntegrity.valid) {
      notify?.(
        "Das lokale Audit-Journal ist beschädigt oder unvollständig. Die Rechnungsänderung wurde blockiert. Bitte Supportbericht herunterladen und den Support kontaktieren.",
      );
      auditMutationActiveRef.current = false;
      return false;
    }
    const previousJournal = auditIntegrity.entries;
    const previousAnchor = createAuditAnchorSnapshot(previousJournal);
    const anchorApi = window.desktop;
    if (anchorApi?.inspectAuditAnchor && anchorApi.initializeAuditAnchor) {
      try {
        let anchorStatus = await anchorApi.inspectAuditAnchor(previousAnchor);
        if (anchorStatus.ok && anchorStatus.status === "uninitialized") {
          anchorStatus = await anchorApi.initializeAuditAnchor(previousAnchor);
        }
        if (
          !anchorStatus.ok ||
          !["match", "initialized"].includes(anchorStatus.status ?? "")
        ) {
          notify?.(
            "Der geschützte Rechnungs-Prüfpunkt passt nicht zum lokalen Audit-Journal. Die Änderung wurde blockiert. Bitte Supportbericht herunterladen und den Support kontaktieren.",
          );
          auditMutationActiveRef.current = false;
          return false;
        }
      } catch {
        notify?.(
          "Der geschützte Rechnungs-Prüfpunkt konnte nicht gelesen werden. Die Änderung wurde vorsorglich blockiert.",
        );
        auditMutationActiveRef.current = false;
        return false;
      }
    }
    let nextJournal = previousJournal;
    try {
      for (const mutation of mutations) {
        const signedEntry = createSignedAuditEntry(
          mutation.action,
          mutation.item,
          mutation.details ?? {},
          nextJournal[0]?.entryHash,
        );
        nextJournal = [signedEntry, ...nextJournal];
      }
    } catch {
      notify?.(
        "Der Audit-Eintrag konnte nicht vorbereitet werden. Die Rechnungsänderung wurde nicht übernommen. Bitte den Supportbericht herunterladen.",
      );
      auditMutationActiveRef.current = false;
      return false;
    }

    try {
      commitAuditedWorkspaceTransaction({
        nextWorkspace: next,
        previousJournal,
        nextJournal,
        writeJournal: saveAuditJournal,
        writeWorkspace: (workspace) =>
          getBetaWorkspaceRepository().write(workspace),
      });
      if (anchorApi?.advanceAuditAnchor) {
        const nextAnchor = createAuditAnchorSnapshot(nextJournal);
        let anchorAdvanced = false;
        try {
          const result = await anchorApi.advanceAuditAnchor(
            previousAnchor,
            nextAnchor,
          );
          anchorAdvanced = result.ok && result.status === "advanced";
          if (!anchorAdvanced && anchorApi.inspectAuditAnchor) {
            const verification = await anchorApi.inspectAuditAnchor(nextAnchor);
            anchorAdvanced = verification.ok && verification.status === "match";
          }
        } catch {
          anchorAdvanced = false;
        }
        if (!anchorAdvanced) {
          commitAuditedWorkspaceTransaction({
            nextWorkspace: store,
            previousJournal: nextJournal,
            nextJournal: previousJournal,
            writeJournal: saveAuditJournal,
            writeWorkspace: (workspace) =>
              getBetaWorkspaceRepository().write(workspace),
          });
          notify?.(
            "Der geschützte Rechnungs-Prüfpunkt konnte nicht fortgeschrieben werden. Die Rechnungsänderung wurde zurückgesetzt.",
          );
          auditMutationActiveRef.current = false;
          return false;
        }
      }
      setStore(next);
      auditMutationActiveRef.current = false;
      return true;
    } catch (error) {
      if (
        error instanceof AuditedWorkspaceTransactionError &&
        error.phase === "journal_rollback"
      ) {
        notify?.(
          "Das Audit-Journal konnte nach dem Speicherfehler nicht zurückgesetzt werden. Bitte keine weiteren Rechnungsänderungen vornehmen und den Supportbericht herunterladen.",
        );
      } else if (
        error instanceof AuditedWorkspaceTransactionError &&
        error.phase === "workspace_write"
      ) {
        notify?.(
          "Die Rechnungsdaten konnten nicht gespeichert werden. Der Audit-Eintrag wurde zurückgesetzt. Bitte Speicherplatz prüfen und eine Datensicherung erstellen.",
        );
      } else {
        notify?.(
          "Das lokale Audit-Journal konnte nicht gespeichert werden. Die Rechnungsänderung wurde nicht übernommen. Bitte Speicherplatz prüfen und eine Datensicherung erstellen.",
        );
      }
      auditMutationActiveRef.current = false;
      return false;
    }
  };

  const addEntity = async (key: WorkspaceCollection, title: string, customerId?: string) => {
    const prefix: Record<WorkspaceCollection, string> = {
      projects: "PRJ",
      quotes: "ANG",
      invoices: "RE",
      customers: "KND",
      appointments: "TER",
      documents: "DOK",
    };
    const initialStatus: Record<WorkspaceCollection, string> = {
      projects: "Aktiv",
      quotes: "Entwurf",
      invoices: "Entwurf",
      customers: "Aktiv",
      appointments: APPOINTMENT_STATUSES[0],
      documents: "Verfügbar",
    };
    const nextId = nextEntityId(store[key], prefix[key]);
    const today = new Date().toISOString().slice(0, 10);
    const billingProfile = readBillingProfile();
    const reservedInvoiceNumber =
      key === "invoices" ? reserveInvoiceNumber("invoice", store) : undefined;
    const quoteDefaults =
      key === "quotes"
        ? {
            quoteValidUntil: addDaysToIsoDate(today, 30),
            paymentTermsDays: 14,
            discountPercent: 0,
          }
        : {};
    const invoiceDefaults =
      key === "invoices"
        ? {
            invoiceNumber: reservedInvoiceNumber,
            supplierName: billingProfile.supplierName,
            supplierAddress: billingProfile.supplierAddress,
            supplierPostalAddress: normalizeOptionalPostalAddress(
              billingProfile.supplierPostalAddress,
            ),
            supplierTaxId: billingProfile.supplierTaxId,
            supplierPhone: billingProfile.supplierPhone,
            supplierElectronicAddress: billingProfile.supplierElectronicAddress,
            supplierElectronicAddressScheme:
              billingProfile.supplierElectronicAddressScheme,
            serviceDate: today,
            dueDate: addDaysToIsoDate(
              today,
              billingProfile.defaultPaymentTermsDays,
            ),
            paymentTermsDays: billingProfile.defaultPaymentTermsDays,
            discountPercent: 0,
            discountDays: 0,
            serviceDescription: title,
            taxRate: billingProfile.defaultTaxRate,
          }
        : {};
    const nextEntity: BetaEntity = {
      id: nextId,
      title,
      subtitle: "Lokal gespeichert",
      status: initialStatus[key],
      date: today,
      ...quoteDefaults,
      ...invoiceDefaults,
    };
    if (key === "projects" || key === "quotes" || key === "invoices") {
      const customer = store.customers.find((entry) => entry.id === customerId);
      if (!customer) {
        notify?.("Der ausgewählte Kunde wurde nicht gefunden. Bitte die Firmendaten neu laden.");
        return;
      }
      nextEntity.customerId = customer.id;
      nextEntity.subtitle = customer.title;
      nextEntity.customerEmail = customer.customerEmail;
      nextEntity.customerPhone = customer.customerPhone;
      nextEntity.customerAddress = customer.customerAddress;
      nextEntity.customerPostalAddress = customer.customerPostalAddress;
      if (key === "invoices") {
        nextEntity.recipientName = customer.title;
        nextEntity.recipientAddress = customer.customerAddress;
        nextEntity.recipientPostalAddress = customer.customerPostalAddress;
        nextEntity.recipientElectronicAddress = customer.customerEmail;
      }
    }
    if (
      key === "projects" ||
      key === "customers" ||
      key === "quotes" ||
      key === "appointments" ||
      key === "documents"
    ) {
      runEntityMutation(key, (repository) => {
        repository.create(nextEntity);
      });
      return;
    }
    const nextList = [nextEntity, ...store[key]];
    const nextStore = { ...store, [key]: nextList };
    const saved =
      key === "invoices"
        ? await saveStoreWithAudit(nextStore, [
            {
              action: "invoice.created",
              item: nextEntity,
              details: {
                status: nextEntity.status,
                invoiceNumber: nextEntity.invoiceNumber,
              },
            },
          ])
        : saveStore(nextStore);
    if (!saved) return;
  };

  const updateEntityStatus = async (
    key: WorkspaceCollection,
    id: string,
    status: string,
  ) => {
    const currentItem = store[key].find((item) => item.id === id);
    if (!currentItem) return;

    if (
      key === "projects" ||
      key === "customers" ||
      key === "quotes" ||
      key === "appointments" ||
      key === "documents"
    ) {
      runEntityMutation(key, (repository) => {
        repository.update(id, { status });
      });
      return;
    }

    if (
      key === "invoices" &&
      status === "Finalisiert" &&
      !isFinalizedInvoice(currentItem)
    ) {
      const requiredFieldStatus = getInvoiceRequiredFieldStatus(currentItem);
      if (!requiredFieldStatus.complete) {
        notify?.(
          `Rechnung kann nicht finalisiert werden. Fehlende Pflichtangaben: ${requiredFieldStatus.missing.join(", ")}.`,
        );
        return;
      }
      const conditionWarnings = getInvoiceConditionWarnings(currentItem);
      if (conditionWarnings.length) {
        notify?.(
          `Rechnung kann nicht finalisiert werden. Rechnungswerte prüfen: ${conditionWarnings.join(", ")}.`,
        );
        return;
      }
      const reverseIssue = localReverseChargeIssue(currentItem);
      if (reverseIssue) {
        notify?.(reverseIssue);
        return;
      }
    }
    if (
      key === "invoices" &&
      status === "Bezahlt" &&
      !isFinalizedInvoice(currentItem)
    ) {
      notify?.(
        "Zahlung kann erst nach der Finalisierung der Rechnung bestätigt werden.",
      );
      return;
    }

    const now = new Date().toISOString();
    const bankTransactionsIntegrity =
      key === "invoices" && status === "Bezahlt"
        ? readBankTransactionsIntegrity()
        : undefined;
    if (bankTransactionsIntegrity && !bankTransactionsIntegrity.valid) {
      notify?.(
        "Der lokale Bankumsatzspeicher ist beschädigt oder unvollständig. Die Zahlungsbestätigung wurde blockiert. Bitte Supportbericht herunterladen und den Support kontaktieren.",
      );
      return;
    }
    const bankMatch =
      key === "invoices" && status === "Bezahlt"
        ? bankTransactionsIntegrity?.transactions.find(
            (transaction) => transaction.matchedInvoiceId === id,
          )
        : null;

    if (key === "invoices" && status === "Bezahlt" && !currentItem.paidAt) {
      const confirmed = window.confirm(
        bankMatch
          ? `Zahlung für "${currentItem.title}" mit zugeordnetem Bankumsatz bestätigen?`
          : `Zahlung für "${currentItem.title}" manuell bestätigen? Ohne zugeordneten Bankumsatz wird dies als lokale manuelle Zahlungsbestätigung protokolliert.`,
      );
      if (!confirmed) return;
    }
    if (key === "invoices" && status !== "Bezahlt" && currentItem.paidAt) {
      const confirmed = window.confirm(
        `Zahlungsbestätigung für "${currentItem.title}" stornieren? Die Rechnung bleibt erhalten und die Stornierung wird im Audit-Journal protokolliert.`,
      );
      if (!confirmed) return;
    }

    let updatedInvoiceForAudit: BetaEntity | null = null;
    const nextStore = {
      ...store,
      [key]: store[key].map((item) =>
        item.id === id
          ? (() => {
              const nextItem = {
                ...item,
                status:
                  isFinalizedInvoice(item) &&
                  key === "invoices" &&
                  status !== "Bezahlt"
                    ? "Finalisiert"
                    : status,
                finalizedAt:
                  key === "invoices" && status === "Finalisiert"
                    ? item.finalizedAt || now
                    : item.finalizedAt,
                paidAt:
                  key === "invoices" && status === "Bezahlt"
                    ? item.paidAt || now
                    : key === "invoices" && item.paidAt
                      ? undefined
                      : item.paidAt,
                paymentSource:
                  key === "invoices" && status === "Bezahlt"
                    ? item.paymentSource ||
                      (bankMatch ? "bank_match" : "manual")
                    : key === "invoices" && item.paidAt
                      ? undefined
                      : item.paymentSource,
                paymentReversedAt:
                  key === "invoices" && status !== "Bezahlt" && item.paidAt
                    ? now
                    : item.paymentReversedAt,
              };
              if (key === "invoices") updatedInvoiceForAudit = nextItem;
              return nextItem;
            })()
          : item,
      ),
    };
    let auditMutation: BetaAuditMutation | undefined;
    if (
      key === "invoices" &&
      status === "Finalisiert" &&
      !isFinalizedInvoice(currentItem) &&
      updatedInvoiceForAudit
    ) {
      auditMutation = {
        action: "invoice.finalized",
        item: updatedInvoiceForAudit,
        details: {
          previousStatus: currentItem.status,
          nextStatus: "Finalisiert",
        },
      };
    } else if (
      key === "invoices" &&
      status === "Bezahlt" &&
      !currentItem.paidAt &&
      updatedInvoiceForAudit
    ) {
      auditMutation = {
        action: "invoice.payment_confirmed",
        item: updatedInvoiceForAudit,
        details: {
          previousStatus: currentItem.status,
          nextStatus: "Bezahlt",
          paymentSource: updatedInvoiceForAudit.paymentSource,
          bankTransactionId: bankMatch?.id,
        },
      };
    } else if (
      key === "invoices" &&
      status !== "Bezahlt" &&
      currentItem.paidAt &&
      updatedInvoiceForAudit
    ) {
      auditMutation = {
        action: "invoice.payment_reversed",
        item: updatedInvoiceForAudit,
        details: {
          previousStatus: currentItem.status,
          nextStatus: updatedInvoiceForAudit.status,
          previousPaidAt: currentItem.paidAt,
          previousPaymentSource: currentItem.paymentSource,
        },
      };
    }
    const saved = auditMutation
      ? await saveStoreWithAudit(nextStore, [auditMutation])
      : saveStore(nextStore);
    if (!saved) return;
  };

  const updateEntityTitle = async (
    key: WorkspaceCollection,
    id: string,
    title: string,
    subtitle?: string,
    amount?: number | null,
    updates: Partial<BetaEntity> = {},
  ) => {
    const nextTitle = title.trim();
    if (!nextTitle) return;
    const nextSubtitle = subtitle?.trim();
    const currentItem = store[key].find((item) => item.id === id);
    if (key === "invoices" && currentItem && isFinalizedInvoice(currentItem)) {
      notify?.(
        "Finalisierte Rechnungen können nicht mehr bearbeitet werden. Erstellen Sie für Korrekturen eine Gutschrift.",
      );
      return;
    }
    if (
      key === "invoices" &&
      typeof updates.invoiceNumber === "string" &&
      findDuplicateInvoiceNumber(store.invoices, updates.invoiceNumber, id)
    ) {
      notify?.("Diese Rechnungsnummer ist bereits vergeben.");
      return;
    }

    const entityChanges: Partial<BetaEntity> = {
      ...updates,
      title: nextTitle,
      ...(subtitle === undefined
        ? {}
        : { subtitle: nextSubtitle || "Keine Beschreibung" }),
      ...(amount === undefined
        ? {}
        : { amount: amount === null ? undefined : amount }),
    };
    const updatedItem = currentItem
      ? {
          ...currentItem,
          ...entityChanges,
        }
      : undefined;
    if (
      (key === "projects" ||
        key === "customers" ||
        key === "quotes" ||
        key === "appointments" ||
        key === "documents") &&
      updatedItem
    ) {
      runEntityMutation(key, (repository) => {
        repository.update(id, entityChanges);
      });
      return;
    }
    const nextStore = {
      ...store,
      [key]: store[key].map((item) =>
        item.id === id && updatedItem ? updatedItem : item,
      ),
    };
    const shouldAudit =
      key === "invoices" &&
      currentItem &&
      updatedItem &&
      !isFinalizedInvoice(currentItem);
    const saved = shouldAudit
      ? await saveStoreWithAudit(nextStore, [
          {
            action: "invoice.updated",
            item: updatedItem,
            details: {
              changedFields: Object.keys(updates).concat([
                "title",
                ...(subtitle === undefined ? [] : ["subtitle"]),
                ...(amount === undefined ? [] : ["amount"]),
              ]),
            },
          },
        ])
      : saveStore(nextStore);
    if (!saved) return;
  };

  const recordInvoiceReminder = async (id: string) => {
    const currentItem = store.invoices.find((item) => item.id === id);
    if (!currentItem) return;
    if (!isInvoiceOverdue(currentItem)) {
      notify?.(
        "Mahnung ist nur für überfällige, unbezahlte Rechnungen möglich.",
      );
      return;
    }

    const nextReminderLevel = Math.min((currentItem.reminderLevel ?? 0) + 1, 3);
    const reminderDate = new Date().toISOString().slice(0, 10);
    const confirmed = window.confirm(
      `Mahnstufe ${nextReminderLevel} für "${currentItem.title}" erfassen? Es wird keine E-Mail versendet; die Mahnung wird nur lokal protokolliert.`,
    );
    if (!confirmed) return;

    const nextItem = {
      ...currentItem,
      reminderLevel: nextReminderLevel,
      reminderDate,
    };
    const saved = await saveStoreWithAudit(
      {
        ...store,
        invoices: store.invoices.map((item) =>
          item.id === id ? nextItem : item,
        ),
      },
      [
        {
          action: "invoice.reminder_recorded",
          item: nextItem,
          details: {
            previousReminderLevel: currentItem.reminderLevel ?? 0,
            nextReminderLevel,
            reminderDate,
          },
        },
      ],
    );
    if (!saved) return;
    notify?.(`Mahnstufe ${nextReminderLevel} wurde lokal erfasst.`);
  };

  const updateEntityRelation = async (
    key: WorkspaceCollection,
    id: string,
    relation: "customerId" | "projectId",
    value: string,
  ) => {
    if (
      key === "projects" ||
      key === "customers" ||
      key === "quotes" ||
      key === "appointments" ||
      key === "documents"
    ) {
      runEntityMutation(key, (repository) => {
        repository.update(id, { [relation]: value || undefined });
      });
      return;
    }
    const currentItem = store[key].find((item) => item.id === id);
    if (!currentItem) return;
    if (key === "invoices" && isFinalizedInvoice(currentItem)) {
      notify?.(
        "Finalisierte Rechnungen können nicht mehr zugeordnet werden. Erstellen Sie für Korrekturen eine Gutschrift.",
      );
      return;
    }
    const nextStore = updateWorkspaceRelation(store, key, id, relation, value);
    if (key === "invoices") {
      const nextItem = nextStore.invoices.find((item) => item.id === id);
      if (!nextItem) return;
      await saveStoreWithAudit(nextStore, [
        {
          action: "invoice.updated",
          item: nextItem,
          details: {
            changedFields: [relation],
            previousValue: currentItem[relation] ?? null,
            nextValue: value || null,
          },
        },
      ]);
      return;
    }
    saveStore(nextStore);
  };

  const updateQuotePipeline = (
    id: string,
    updates: Partial<QuotePipelineUpdate>,
  ) => {
    const currentQuote = store.quotes.find((item) => item.id === id);
    if (!currentQuote) return;
    const timestamp = new Date().toISOString();
    const historyEntries = buildQuotePipelineHistoryEntries(
      currentQuote,
      updates,
      timestamp,
      () => crypto.randomUUID(),
    );
    saveStore({
      ...store,
      quotes: store.quotes.map((item) =>
        item.id === id ? { ...item, ...updates } : item,
      ),
      quotePipelineHistory: [
        ...historyEntries,
        ...store.quotePipelineHistory,
      ].slice(0, 500),
    });
  };

  const updateQuotePipelineSettings = (
    updates: Partial<QuotePipelineSettings>,
  ) => {
    saveStore({
      ...store,
      quotePipelineSettings: normalizeQuotePipelineSettings({
        ...store.quotePipelineSettings,
        ...updates,
      }),
    });
  };

  const updateQuotePipelineMigrationMappings = (
    mappings: QuotePipelineMigrationMapping[],
  ) => {
    return saveStore({
      ...store,
      quotePipelineMigrationMappings:
        normalizeQuotePipelineMigrationMappings(mappings),
    });
  };

  const saveWorkforceMember = (member: WorkforceMember) => {
    const candidate = {
      ...member,
      id: member.id || `MA-${crypto.randomUUID()}`,
    };
    const normalized = normalizeWorkforceMembers([candidate])[0];
    if (
      !normalized ||
      (normalized.activeFrom &&
        normalized.activeUntil &&
        normalized.activeFrom > normalized.activeUntil)
    ) {
      notify?.("Bitte gueltige Mitarbeiterstammdaten eingeben.");
      return false;
    }
    const saved = saveStore({
      ...store,
      workforceMembers: [
        ...store.workforceMembers.filter((item) => item.id !== normalized.id),
        normalized,
      ].sort((left, right) => left.name.localeCompare(right.name, "de")),
    });
    if (saved) notify?.("Mitarbeiterkapazitaet wurde lokal gespeichert.");
    return saved;
  };

  const deleteWorkforceMember = (memberId: string) => {
    if (store.projectTimeEntries.some((entry) => entry.memberId === memberId)) {
      notify?.(
        "Mitarbeiter mit erfassten Ist-Stunden können nicht gelöscht werden. Setzen Sie den Mitarbeiter stattdessen auf inaktiv.",
      );
      return false;
    }
    const saved = saveStore({
      ...store,
      workforceMembers: store.workforceMembers.filter(
        (member) => member.id !== memberId,
      ),
      workforceCapacityEvents: store.workforceCapacityEvents.filter(
        (event) => event.memberId !== memberId,
      ),
    });
    if (saved)
      notify?.("Mitarbeiter wurde aus der Kapazitaetsplanung entfernt.");
    return saved;
  };

  const saveWorkforceCapacityEvent = (event: WorkforceCapacityEvent) => {
    const candidate = {
      ...event,
      id: event.id || `KAP-${crypto.randomUUID()}`,
    };
    const normalized = normalizeWorkforceCapacityEvents(
      [candidate],
      store.workforceMembers,
    )[0];
    if (!normalized) {
      notify?.("Bitte gueltige Kapazitaetsdaten eingeben.");
      return false;
    }
    const saved = saveStore({
      ...store,
      workforceCapacityEvents: [
        ...store.workforceCapacityEvents.filter(
          (item) => item.id !== normalized.id,
        ),
        normalized,
      ].sort((left, right) => left.start.localeCompare(right.start)),
    });
    if (saved) notify?.("Kapazitaetsaenderung wurde lokal gespeichert.");
    return saved;
  };

  const deleteWorkforceCapacityEvent = (eventId: string) => {
    const saved = saveStore({
      ...store,
      workforceCapacityEvents: store.workforceCapacityEvents.filter(
        (event) => event.id !== eventId,
      ),
    });
    if (saved) notify?.("Kapazitaetsaenderung wurde geloescht.");
    return saved;
  };

  const saveProjectBuffers = (
    projectId: string,
    buffers: ProjectBufferPlan,
  ) => {
    const normalized = normalizeProjectBufferPlan(buffers);
    if (!normalized) return false;
    const saved = saveStore({
      ...store,
      projects: store.projects.map((project) =>
        project.id === projectId
          ? { ...project, projectBuffers: normalized }
          : project,
      ),
    });
    if (saved) notify?.("Projektpuffer wurden lokal gespeichert.");
    return saved;
  };

  const saveProjectRisk = (projectId: string, risk: ProjectRisk) => {
    const project = store.projects.find((item) => item.id === projectId);
    if (!project) return false;
    const candidate = {
      ...risk,
      id: risk.id || `${projectId}-RSK-${crypto.randomUUID()}`,
      identifiedAt: risk.identifiedAt || new Date().toISOString(),
    };
    const normalized = normalizeProjectRisks(
      [candidate],
      projectId,
      project.projectPhases?.map((phase) => phase.id) ?? [],
    )[0];
    if (!normalized) {
      notify?.(
        "Risiko benoetigt Grund, Gegenmassnahme, Verantwortlichen und gegebenenfalls eine betroffene Phase.",
      );
      return false;
    }
    const saved = saveStore({
      ...store,
      projects: store.projects.map((item) =>
        item.id === projectId
          ? {
              ...item,
              projectRisks: [
                ...(item.projectRisks ?? []).filter(
                  (entry) => entry.id !== normalized.id,
                ),
                normalized,
              ],
            }
          : item,
      ),
    });
    if (saved) notify?.("Projektrisiko wurde lokal gespeichert.");
    return saved;
  };

  const deleteProjectRisk = (projectId: string, riskId: string) => {
    const saved = saveStore({
      ...store,
      projects: store.projects.map((project) =>
        project.id === projectId
          ? {
              ...project,
              projectRisks: project.projectRisks?.filter(
                (risk) => risk.id !== riskId,
              ),
            }
          : project,
      ),
    });
    if (saved) notify?.("Projektrisiko wurde geloescht.");
    return saved;
  };

  const saveProjectRiskCatalogItem = (item: ProjectRiskCatalogItem) => {
    const candidate = {
      ...item,
      id: item.id || `RSKCAT-${crypto.randomUUID()}`,
    };
    const normalized = normalizeProjectRiskCatalog([candidate])[0];
    if (!normalized) return false;
    const saved = saveStore({
      ...store,
      projectRiskCatalog: [
        ...store.projectRiskCatalog.filter(
          (entry) => entry.id !== normalized.id,
        ),
        normalized,
      ].sort((left, right) => left.title.localeCompare(right.title, "de")),
    });
    if (saved) notify?.("Risikovorlage wurde lokal gespeichert.");
    return saved;
  };

  const deleteProjectRiskCatalogItem = (itemId: string) => {
    const saved = saveStore({
      ...store,
      projectRiskCatalog: store.projectRiskCatalog.filter(
        (item) => item.id !== itemId,
      ),
    });
    if (saved) notify?.("Risikovorlage wurde geloescht.");
    return saved;
  };

  const saveWeeklyPlanningApproval = (approval: WeeklyPlanningApproval) => {
    const normalized = normalizeWeeklyPlanningApprovals([approval])[0];
    if (!normalized) {
      notify?.(
        "Die Planungsfreigabe ist unvollständig und wurde nicht gespeichert.",
      );
      return false;
    }
    const saved = saveStore({
      ...store,
      weeklyPlanningApprovals: normalizeWeeklyPlanningApprovals([
        normalized,
        ...store.weeklyPlanningApprovals.filter(
          (entry) =>
            entry.week !== normalized.week || entry.role !== normalized.role,
        ),
      ]),
    });
    if (saved) notify?.("Planungsstand wurde lokal gespeichert.");
    return saved;
  };

  const deleteEntity = async (key: WorkspaceCollection, id: string) => {
    if (
      key === "projects" &&
      (store.projectTimeEntries.some((entry) => entry.projectId === id) ||
        store.projectDirectCostEntries.some((entry) => entry.projectId === id) ||
        store.purchaseOrders.some((order) => order.projectId === id) ||
        store.deliveryNotes.some((note) => note.projectId === id))
    ) {
      notify?.(
        "Projekte mit Ist-Stunden, Direktkosten, Bestellungen oder Lieferscheinen können nicht gelöscht werden. Schließen oder pausieren Sie das Projekt stattdessen.",
      );
      return false;
    }
    if (
      key === "customers" &&
      store.deliveryNotes.some((note) => note.customerId === id)
    ) {
      notify?.(
        "Kunden mit Lieferscheinen können nicht gelöscht werden. Archivieren Sie den Kunden stattdessen.",
      );
      return false;
    }
    if (
      key === "projects" ||
      key === "customers" ||
      key === "quotes" ||
      key === "appointments"
    ) {
      return runEntityMutation(key, (repository) => {
        repository.delete(id);
      });
    }
    if (key === "invoices") {
      const currentItem = store.invoices.find((item) => item.id === id);
      if (!currentItem) return false;
      if (isFinalizedInvoice(currentItem)) {
        notify?.(
          "Finalisierte Rechnungen können nicht gelöscht werden. Erstellen Sie für Korrekturen eine Gutschrift.",
        );
        return false;
      }
      return saveStoreWithAudit(deleteWorkspaceItem(store, key, id), [
        {
          action: "invoice.deleted",
          item: currentItem,
          details: {
            previousStatus: currentItem.status,
            invoiceNumber: currentItem.invoiceNumber,
          },
        },
      ]);
    }
    return saveStore(deleteWorkspaceItem(store, key, id));
  };

  const deleteDocumentEntity = (id: string) => {
    const documentItem = store.documents.find((item) => item.id === id);
    if (!documentItem) return false;

    const deleted = runEntityMutation("documents", (repository) => {
      repository.delete(id);
    });
    if (!deleted) return false;

    if (
      documentItem.documentSource === "imported" &&
      documentItem.documentPath
    ) {
      if (!window.desktop?.deleteImportedFile) {
        notify?.(
          "Der Dokumenteintrag wurde gelöscht. Die lokale Dateikopie konnte nicht automatisch entfernt werden.",
        );
        return true;
      }
      void deleteImportedFileCopy(documentItem.documentPath).then((result) => {
        if (!result.ok) {
          notify?.(
            "Der Dokumenteintrag wurde gelöscht, die lokale Dateikopie konnte jedoch nicht entfernt werden.",
          );
        }
      });
    }

    if (
      documentItem.documentSource === "linked" &&
      documentItem.originalPath &&
      window.desktop?.revokeFileAccess
    ) {
      void window.desktop
        .revokeFileAccess(documentItem.originalPath)
        .then((result) => {
          if (!result.ok) {
            notify?.(
              "Der Dokumenteintrag wurde gelöscht, die alte Dateifreigabe konnte jedoch nicht entfernt werden.",
            );
          }
        });
    }

    return true;
  };

  const saveProjectTimeEntry = (entry: ProjectTimeEntry) => {
    const existing = store.projectTimeEntries.find(
      (candidate) => candidate.id === entry.id,
    );
    const candidateMember = store.workforceMembers.find(
      (member) => member.id === entry.memberId,
    );
    const now = new Date().toISOString();
    const candidate: ProjectTimeEntry = {
      ...entry,
      id: entry.id || `ZEIT-${crypto.randomUUID()}`,
      hourlyCostRateSnapshot: existing
        ? existing.hourlyCostRateSnapshot
        : candidateMember?.internalHourlyCostRate,
      createdAt: existing?.createdAt || entry.createdAt || now,
      updatedAt: now,
    };
    const normalized = normalizeProjectTimeEntries(
      [candidate],
      store.projects,
      store.workforceMembers,
    )[0];
    const member = store.workforceMembers.find(
      (item) => item.id === normalized?.memberId,
    );
    if (!normalized || !member?.active) {
      notify?.(
        "Bitte gültige Ist-Stunden für ein bestehendes Projekt, eine Phase und einen aktiven Mitarbeiter eingeben.",
      );
      return false;
    }
    const dailyHours = getMemberDailyActualHours(
      store.projectTimeEntries,
      normalized.memberId,
      normalized.workDate,
      normalized.id,
    );
    if (dailyHours + normalized.hours > 24) {
      notify?.(
        `Für ${member.name} dürfen je Kalendertag insgesamt höchstens 24 Stunden erfasst werden.`,
      );
      return false;
    }
    const saved = saveStore({
      ...store,
      projectTimeEntries: normalizeProjectTimeEntries(
        [
          normalized,
          ...store.projectTimeEntries.filter(
            (item) => item.id !== normalized.id,
          ),
        ],
        store.projects,
        store.workforceMembers,
      ),
    });
    if (saved) notify?.("Ist-Stunden wurden lokal gespeichert.");
    return saved;
  };

  const deleteProjectTimeEntry = (entryId: string) => {
    const saved = saveStore({
      ...store,
      projectTimeEntries: store.projectTimeEntries.filter(
        (entry) => entry.id !== entryId,
      ),
    });
    if (saved) notify?.("Ist-Stunden wurden gelöscht.");
    return saved;
  };

  const saveProjectDirectCostEntry = (entry: ProjectDirectCostEntry) => {
    const existing = store.projectDirectCostEntries.find(
      (candidate) => candidate.id === entry.id,
    );
    const now = new Date().toISOString();
    const candidate: ProjectDirectCostEntry = {
      ...entry,
      id: entry.id || `KOST-${crypto.randomUUID()}`,
      createdAt: existing?.createdAt || entry.createdAt || now,
      updatedAt: now,
    };
    const normalized = normalizeProjectDirectCostEntries(
      [candidate],
      store.projects,
    )[0];
    if (!normalized) {
      notify?.(
        "Bitte gültige Direktkosten für ein bestehendes Projekt und eine bestehende Phase eingeben.",
      );
      return false;
    }
    const saved = saveStore({
      ...store,
      projectDirectCostEntries: normalizeProjectDirectCostEntries(
        [
          normalized,
          ...store.projectDirectCostEntries.filter(
            (item) => item.id !== normalized.id,
          ),
        ],
        store.projects,
      ),
    });
    if (saved) notify?.("Direktkosten wurden lokal gespeichert.");
    return saved;
  };

  const deleteProjectDirectCostEntry = (entryId: string) => {
    const saved = saveStore({
      ...store,
      projectDirectCostEntries: store.projectDirectCostEntries.filter(
        (entry) => entry.id !== entryId,
      ),
    });
    if (saved) notify?.("Direktkosten wurden gelöscht.");
    return saved;
  };

  const createInvoiceCorrection = async (id: string) => {
    const source = store.invoices.find((item) => item.id === id);
    if (!source || !isFinalizedInvoice(source)) {
      notify?.("Gutschrift ist nur für finalisierte Rechnungen möglich.");
      return;
    }

    const existingCorrection = store.invoices.find(
      (item) => item.correctionOfInvoiceId === source.id,
    );
    if (existingCorrection) {
      notify?.("Für diese Rechnung gibt es bereits eine Gutschrift.");
      return;
    }

    const nextId = nextEntityId(store.invoices, "RE");
    const nextInvoiceNumber = reserveInvoiceNumber("credit", store);
    const now = new Date().toISOString();
    const correction: BetaEntity = {
      ...source,
      id: nextId,
      title: `Gutschrift zu ${source.invoiceNumber || source.id}`,
      subtitle: `Korrektur für ${source.title}`,
      status: "Gutschrift",
      amount:
        typeof source.amount === "number"
          ? -Math.abs(source.amount)
          : source.amount,
      lineItems: undefined,
      date: now.slice(0, 10),
      invoiceNumber: nextInvoiceNumber,
      serviceDescription: `Gutschrift zu Rechnung ${source.invoiceNumber || source.id}`,
      finalizedAt: now,
      correctionOfInvoiceId: source.id,
      correctionCreatedAt: now,
    };

    const saved = await saveStoreWithAudit(
      {
        ...store,
        invoices: [correction, ...store.invoices],
      },
      [
        {
          action: "invoice.correction_created",
          item: correction,
          details: {
            originalInvoiceId: source.id,
            originalInvoiceNumber: source.invoiceNumber || source.id,
            correctionAmount: correction.amount,
          },
        },
      ],
    );
    if (!saved) return;
    notify?.("Gutschrift wurde lokal angelegt.");
  };

  const createInvoiceFromQuote = async (id: string) => {
    const source = store.quotes.find((item) => item.id === id);
    if (!source) return;
    if (source.status !== "Angenommen") {
      notify?.(
        "Rechnung kann nur aus einem angenommenen Angebot erzeugt werden.",
      );
      return;
    }
    if (store.invoices.some((invoice) => invoice.quoteId === source.id)) {
      notify?.("Für dieses Angebot gibt es bereits eine Rechnung.");
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const billingProfile = readBillingProfile();
    const quoteAmounts = getQuoteAmounts(source);
    const customer = store.customers.find(
      (item) => item.id === source.customerId,
    );
    const amount =
      quoteAmounts.amountAfterDiscount ?? quoteAmounts.baseAmount ?? undefined;
    const invoiceNumber = reserveInvoiceNumber("invoice", store);
    const paymentTermsDays = Math.round(
      getNumberInRange(
        source.paymentTermsDays,
        0,
        MAX_PAYMENT_TERMS_DAYS,
        billingProfile.defaultPaymentTermsDays,
      ),
    );
    const nextInvoice: BetaEntity = {
      id: nextEntityId(store.invoices, "RE"),
      title: `Rechnung zu ${source.title}`,
      subtitle: source.subtitle || source.title,
      status: "Entwurf",
      amount,
      lineItems:
        typeof amount === "number"
          ? [
              {
                id: "POS-001",
                description: `Abrechnung zu Angebot ${source.id}`,
                quantity: 1,
                unitPrice: amount,
                unit: "Pauschal",
              },
            ]
          : undefined,
      date: today,
      customerId: source.customerId,
      projectId: source.projectId,
      quoteId: source.id,
      invoiceNumber,
      supplierName: billingProfile.supplierName,
      supplierAddress: billingProfile.supplierAddress,
      supplierPostalAddress: normalizeOptionalPostalAddress(
        billingProfile.supplierPostalAddress,
      ),
      supplierTaxId: billingProfile.supplierTaxId,
      supplierPhone: billingProfile.supplierPhone,
      supplierElectronicAddress: billingProfile.supplierElectronicAddress,
      supplierElectronicAddressScheme:
        billingProfile.supplierElectronicAddressScheme,
      recipientName: customer?.title || source.subtitle || "",
      recipientAddress: customer?.customerAddress || "",
      recipientPostalAddress: customer?.customerPostalAddress,
      serviceDate: today,
      dueDate: addDaysToIsoDate(today, paymentTermsDays),
      paymentTermsDays,
      discountPercent: 0,
      discountDays: 0,
      taxRate: billingProfile.defaultTaxRate,
      serviceDescription: `Abrechnung zu Angebot ${source.id}: ${source.title}`,
    };

    const saved = await saveStoreWithAudit(
      {
        ...store,
        invoices: [nextInvoice, ...store.invoices],
      },
      [
        {
          action: "invoice.created",
          item: nextInvoice,
          details: {
            status: nextInvoice.status,
            invoiceNumber,
            sourceQuoteId: source.id,
            sourceQuoteTitle: source.title,
          },
        },
      ],
    );
    if (!saved) return;
    notify?.("Rechnung wurde aus dem Angebot lokal angelegt.");
  };

  const convertQuoteToProject = (id: string) => {
    const source = store.quotes.find((quote) => quote.id === id);
    const planningWeek = getIsoWeekForDate(source?.executionStart);
    if (!planningWeek) {
      notify?.(
        "Vor der Projektanlage muss ein gültiger Ausführungsbeginn im Angebot stehen.",
      );
      return false;
    }
    const release = getPlanningReleaseGate(store, planningWeek);
    if (!release.released) {
      notify?.(
        `Projektanlage blockiert. Für ${planningWeek} fehlen aktuelle Freigaben: ${release.missingRoles.join(", ")}.`,
      );
      return false;
    }
    const result = convertWonQuoteToProject(
      store,
      id,
      nextEntityId(store.projects, "PRJ"),
      new Date().toISOString().slice(0, 10),
    );
    if (result.reason === "not_found") {
      notify?.("Das Angebot wurde nicht gefunden.");
      return false;
    }
    if (result.reason === "not_won") {
      notify?.(
        'Nur Angebote mit dem Pipeline-Status "Auftrag erhalten" können als Projekt übernommen werden.',
      );
      return false;
    }
    if (result.reason === "already_converted") {
      if (result.workspace !== store && !saveStore(result.workspace)) {
        return false;
      }
      notify?.("Für dieses Angebot besteht bereits ein Projekt.");
      return true;
    }
    if (!saveStore(result.workspace)) return false;
    notify?.(`Projekt ${result.project?.id} wurde lokal angelegt.`);
    return true;
  };

  const initializeProjectPlan = async (id: string) => {
    const project = store.projects.find((item) => item.id === id);
    if (!project) {
      notify?.("Das Projekt wurde nicht gefunden.");
      return false;
    }
    if (project.projectPhases?.length) {
      notify?.("Für dieses Projekt besteht bereits ein Phasenplan.");
      return true;
    }
    const today = new Date().toISOString().slice(0, 10);
    const { createMetalworkProjectPlan } =
      await import("@/domain/projectPlanning");
    const projectPhases = createMetalworkProjectPlan(project, today);
    const saved = saveStore({
      ...store,
      projects: store.projects.map((item) =>
        item.id === id
          ? {
              ...item,
              projectPhases,
              executionStart: projectPhases[0].plannedStart,
              executionEnd: projectPhases.at(-1)?.plannedEnd,
            }
          : item,
      ),
    });
    if (saved) notify?.("Metallbauplan wurde lokal angelegt.");
    return saved;
  };

  const updateProjectPhase = async (
    projectId: string,
    phaseId: string,
    updates: Partial<ProjectPhase>,
  ) => {
    const project = store.projects.find((item) => item.id === projectId);
    if (!project?.projectPhases?.length) {
      notify?.("Der Projektplan wurde nicht gefunden.");
      return false;
    }
    const currentPhase = project.projectPhases.find(
      (phase) => phase.id === phaseId,
    );
    const updatesWithCostSnapshots: Partial<ProjectPhase> = {
      ...updates,
      assignments: updates.assignments?.map((assignment) => {
        const existingAssignment = currentPhase?.assignments?.find(
          (current) => current.memberId === assignment.memberId,
        );
        return {
          ...assignment,
          hourlyCostRateSnapshot: existingAssignment
            ? existingAssignment.hourlyCostRateSnapshot
            : store.workforceMembers.find(
                (member) => member.id === assignment.memberId,
              )?.internalHourlyCostRate,
        };
      }),
    };
    const { updateProjectPhasePlan } = await import("@/domain/projectPlanning");
    const updated = updateProjectPhasePlan(
      project.projectPhases,
      phaseId,
      updatesWithCostSnapshots,
    );
    const projectPhases = normalizeProjectPhases(updated, project.id);
    if (!projectPhases) {
      notify?.("Die Phasenänderung enthält ungültige Planungsdaten.");
      return false;
    }
    const updatedPhase = projectPhases.find((phase) => phase.id === phaseId);
    const { assessPhaseAssignments } =
      await import("@/domain/projectAssignment");
    if (
      !updatedPhase ||
      !assessPhaseAssignments(updatedPhase, store.workforceMembers).valid
    ) {
      notify?.(
        "Die Mitarbeiterzuweisung enthält Überplanung oder fachlich ungültige Zuordnungen.",
      );
      return false;
    }
    const saved = saveStore({
      ...store,
      projects: store.projects.map((item) =>
        item.id === projectId
          ? {
              ...item,
              projectPhases,
              executionStart: projectPhases[0].plannedStart,
              executionEnd: projectPhases.at(-1)?.plannedEnd,
            }
          : item,
      ),
    });
    if (saved) notify?.("Projektphase wurde lokal aktualisiert.");
    return saved;
  };

  const createQuoteFromTenderText = (
    sourceText: string,
    recipes: Partial<TenderCalculationRecipe>[] = [],
    lineItemCorrections: Record<string, TenderLineItemCorrection> = {},
    suggestionAdoptions: TenderSuggestionAdoption[] = [],
  ) => {
    return createQuoteFromTenderTextWithRecipes(
      sourceText,
      recipes,
      lineItemCorrections,
      suggestionAdoptions,
    );
  };

  const createQuoteFromExcelCalculation = (
    draft: ExcelCalculationQuoteDraft,
  ) => {
    const today = new Date().toISOString().slice(0, 10);
    const saved = runEntityMutation("quotes", (repository) => {
      repository.create({
        id: nextEntityId(repository.list(), "ANG"),
        title: draft.title,
        subtitle: draft.subtitle,
        status: "Entwurf",
        amount: draft.amount,
        lineItems: draft.lineItems,
        date: today,
        quoteValidUntil: addDaysToIsoDate(today, 30),
        paymentTermsDays: 14,
        discountPercent: 0,
      });
    });
    if (!saved) return;
    notify?.("Angebotsentwurf aus der Excel-Kalkulation wurde lokal angelegt.");
  };

  const createQuoteFromTenderTextWithRecipes = (
    sourceText: string,
    recipes: Partial<TenderCalculationRecipe>[] = [],
    lineItemCorrections: Record<string, TenderLineItemCorrection> = {},
    suggestionAdoptions: TenderSuggestionAdoption[] = [],
  ) => {
    const normalizedSourceText = sourceText.trim();
    if (!normalizedSourceText) {
      notify?.("Bitte LV-Text einfügen.");
      return;
    }

    const session = buildTenderImportSession({
      sourceText: normalizedSourceText,
      recipes,
      lineItemCorrections,
      experienceRecords: store.tenderExperiences,
    });
    if (!session.parseResult.document.items.length) {
      notify?.("Aus dem LV-Text wurden keine Positionen erkannt.");
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const acceptedAt = new Date().toISOString();
    const appliedOrdinals = new Set(
      session.appliedRecipes.map((recipe) => recipe.lineItemOrdinal),
    );
    const experienceById = new Map(
      store.tenderExperiences.map((record) => [record.id, record]),
    );
    const verifiedSuggestionAdoptions = normalizeTenderSuggestionAdoptions(
      suggestionAdoptions,
    ).filter((adoption) => {
      const source = experienceById.get(adoption.sourceRecordId);
      return (
        appliedOrdinals.has(adoption.lineItemOrdinal) &&
        source?.acceptedAt === adoption.sourceAcceptedAt
      );
    });
    const tenderCalculationSnapshot = buildTenderCalculationSnapshot(
      session.parseResult.document.items,
      session.appliedRecipes,
      acceptedAt,
    );
    const nextQuote: BetaEntity = {
      id: nextEntityId(store.quotes, "ANG"),
      title: session.quoteDraft.title,
      subtitle: session.quoteDraft.subtitle,
      status: "Entwurf",
      amount: session.quoteDraft.amount,
      lineItems: session.quoteDraft.lineItems,
      tenderSuggestionAdoptions: verifiedSuggestionAdoptions,
      tenderCalculationSnapshot: tenderCalculationSnapshot.items.length
        ? tenderCalculationSnapshot
        : undefined,
      date: today,
      quoteValidUntil: addDaysToIsoDate(today, 30),
      paymentTermsDays: 14,
      discountPercent: 0,
    };
    const itemByOrdinal = new Map(
      session.parseResult.document.items.map((item) => [item.ordinal, item]),
    );
    const nextTenderExperiences = session.appliedRecipes.flatMap((recipe) => {
      const lineItem = itemByOrdinal.get(recipe.lineItemOrdinal);
      const hasCost =
        recipe.materialCost > 0 ||
        recipe.laborHours > 0 ||
        recipe.laborRate > 0 ||
        recipe.equipmentCost > 0 ||
        recipe.subcontractorCost > 0 ||
        recipe.explicitUnitPrice > 0;
      if (!lineItem || !hasCost) return [];

      return [
        createTenderExperienceRecord({
          id: `${nextQuote.id}-${lineItem.ordinal}`,
          sourceProjectId: session.parseResult.document.projectNumber,
          sourceProjectName:
            session.parseResult.document.projectName ??
            session.parseResult.document.lvName ??
            nextQuote.title,
          lineItem,
          recipe,
          acceptedAt,
        }),
      ];
    });

    const saved = saveStore({
      ...store,
      quotes: [nextQuote, ...store.quotes],
      tenderExperiences: [
        ...nextTenderExperiences,
        ...store.tenderExperiences.filter(
          (record) =>
            !nextTenderExperiences.some(
              (nextRecord) => nextRecord.id === record.id,
            ),
        ),
      ],
    });
    if (!saved) return;

    const suggestionCount = Object.values(session.suggestionsByOrdinal).reduce(
      (sum, suggestions) => sum + suggestions.length,
      0,
    );
    notify?.(
      suggestionCount
        ? `Angebotsentwurf aus LV angelegt. ${suggestionCount} Erfahrungswert-Vorschlag/Vorschläge wurden gefunden und müssen geprüft werden.`
        : session.needsReview
          ? "Angebotsentwurf aus LV angelegt. Bitte Positionen und Kalkulationsansätze prüfen."
          : "Angebotsentwurf aus LV angelegt.",
    );
  };

  const previewQuoteFromTenderText = (
    sourceText: string,
    recipes: Partial<TenderCalculationRecipe>[] = [],
    lineItemCorrections: Record<string, TenderLineItemCorrection> = {},
  ) => {
    const normalizedSourceText = sourceText.trim();
    if (!normalizedSourceText) {
      notify?.("Bitte LV-Text einfügen.");
      return null;
    }

    return buildTenderImportSession({
      sourceText: normalizedSourceText,
      recipes,
      lineItemCorrections,
      experienceRecords: store.tenderExperiences,
    });
  };

  const saveTenderRecipeTemplate = (
    lineItem: TenderLineItem,
    recipe: Partial<TenderCalculationRecipe>,
  ) => {
    const template = createTenderExperienceRecord({
      id: getTenderRecipeTemplateId(lineItem),
      kind: "template",
      templateName: lineItem.title,
      lineItem,
      recipe,
      acceptedAt: new Date().toISOString(),
    });
    const hasCost =
      template.recipe.materialCost > 0 ||
      template.recipe.laborHours > 0 ||
      template.recipe.laborRate > 0 ||
      template.recipe.equipmentCost > 0 ||
      template.recipe.subcontractorCost > 0 ||
      template.recipe.explicitUnitPrice > 0;
    if (!hasCost) {
      notify?.("Bitte zuerst einen Kalkulationsansatz erfassen.");
      return;
    }

    saveStore({
      ...store,
      tenderExperiences: [
        template,
        ...store.tenderExperiences.filter(
          (record) => record.id !== template.id,
        ),
      ],
    });
    notify?.("Kalkulationsvorlage wurde lokal gespeichert.");
  };

  const saveCompanyArchiveExperiences = (
    review: CompanyArchiveLearningReview,
    experiences: CompanyArchiveApprovedExperience[],
  ) => {
    const proposals = new Map(
      review.analysis?.positionProposals.map((proposal) => [
        proposal.id,
        proposal,
      ]),
    );
    const records = experiences.flatMap((experience) => {
      const proposal = proposals.get(experience.positionProposalId);
      if (!proposal || proposal.decision !== "confirmed") return [];
      return [
        createTenderExperienceRecord({
          id: experience.id,
          origin: "company-archive",
          sourceProjectId: review.id,
          sourceProjectName: review.projectPath,
          lineItem: {
            ordinal: proposal.ordinal,
            title: proposal.title,
            description: proposal.description,
            unit: proposal.unit,
            type: proposal.type,
          },
          recipe: { explicitUnitPrice: experience.unitPrice },
          acceptedAt: experience.approvedAt,
        }),
      ];
    });
    const nextRecords = [
      ...records,
      ...store.tenderExperiences.filter(
        (record) =>
          record.sourceProjectId !== review.id &&
          !records.some((next) => next.id === record.id),
      ),
    ];
    if (
      nextRecords.length === store.tenderExperiences.length &&
      nextRecords.every(
        (record, index) => record === store.tenderExperiences[index],
      )
    )
      return;
    saveStore({
      ...store,
      tenderExperiences: nextRecords,
    });
  };

  const reconcileCompanyArchiveExperiences = (
    activeExperienceIds: string[],
  ) => {
    const tenderExperiences = reconcileCompanyArchiveExperienceRecords(
      store.tenderExperiences,
      activeExperienceIds,
    );
    if (tenderExperiences.length === store.tenderExperiences.length) return;
    saveStore({ ...store, tenderExperiences });
  };

  const updateTenderRecipeTemplate = (
    id: string,
    updates: {
      templateName: string;
      trade?: string;
      recipe: Partial<TenderCalculationRecipe>;
    },
  ) => {
    const current = store.tenderExperiences.find((record) => record.id === id);
    const updated = updateTenderRecipeTemplateRecord(current, {
      ...updates,
      updatedAt: new Date().toISOString(),
    });
    if (!updated) {
      notify?.("Kalkulationsvorlage konnte nicht gespeichert werden.");
      return;
    }
    const hasCost =
      updated.recipe.materialCost > 0 ||
      updated.recipe.laborHours > 0 ||
      updated.recipe.laborRate > 0 ||
      updated.recipe.equipmentCost > 0 ||
      updated.recipe.subcontractorCost > 0 ||
      updated.recipe.explicitUnitPrice > 0;
    if (!hasCost) {
      notify?.("Mindestens ein Kostenansatz muss größer als 0 sein.");
      return;
    }

    saveStore({
      ...store,
      tenderExperiences: store.tenderExperiences.map((record) =>
        record.id === id ? updated : record,
      ),
    });
    notify?.("Kalkulationsvorlage wurde aktualisiert.");
  };

  const deleteTenderRecipeTemplate = (id: string) => {
    const template = store.tenderExperiences.find(
      (record) => record.id === id && record.kind === "template",
    );
    if (!template) {
      notify?.("Kalkulationsvorlage wurde nicht gefunden.");
      return;
    }
    saveStore({
      ...store,
      tenderExperiences: store.tenderExperiences.filter(
        (record) => record.id !== id,
      ),
    });
    notify?.("Kalkulationsvorlage wurde gelöscht.");
  };

  const saveTenderTabularProfile = (
    existingId: string | null,
    input: {
      name: string;
      customer?: string;
      headerAliases: Partial<Record<TenderTabularColumnKey, string[]>>;
    },
  ) => {
    const profile = createTenderTabularProfile(input);
    if (!profile) {
      notify?.(
        "Eigenes Tabellenprofil benötigt einen Namen, OZ und Kurztext oder Menge.",
      );
      return;
    }
    const nextProfile = existingId?.startsWith("custom-")
      ? { ...profile, id: existingId }
      : profile;
    saveStore({
      ...store,
      tenderTabularProfiles: [
        nextProfile,
        ...store.tenderTabularProfiles.filter(
          (item) => item.id !== nextProfile.id && item.id !== profile.id,
        ),
      ],
    });
    notify?.(
      existingId
        ? "Tabellenprofil wurde aktualisiert."
        : "Tabellenprofil wurde lokal gespeichert.",
    );
  };

  const deleteTenderTabularProfile = (id: string) => {
    if (!id.startsWith("custom-")) {
      notify?.("Eingebaute Tabellenprofile können nicht gelöscht werden.");
      return;
    }
    const exists = store.tenderTabularProfiles.some(
      (profile) => profile.id === id,
    );
    if (!exists) {
      notify?.("Eigenes Tabellenprofil wurde nicht gefunden.");
      return;
    }
    saveStore({
      ...store,
      tenderTabularProfiles: store.tenderTabularProfiles.filter(
        (profile) => profile.id !== id,
      ),
    });
    notify?.("Tabellenprofil wurde gelöscht.");
  };

  const saveTenderPlanReview = (
    review: TenderPlanReviewRecord,
    document?: WorkspaceItem,
    calibration?: TenderPlanPageCalibrationRecord,
    replaceReviewId?: string,
  ) => {
    const normalizedReview = normalizeTenderPlanReviewRecord(review);
    if (!normalizedReview) {
      notify?.("Der Planbeleg ist unvollständig und wurde nicht gespeichert.");
      return;
    }
    const normalizedCalibration = calibration
      ? normalizeTenderPlanPageCalibrationRecord(calibration)
      : null;

    const existingReviews =
      replaceReviewId && replaceReviewId !== normalizedReview.id
        ? store.tenderPlanReviews.filter(
            (existingReview) => existingReview.id !== replaceReviewId,
          )
        : store.tenderPlanReviews;

    saveStore({
      ...store,
      tenderPlanReviews: upsertTenderPlanReviewWithRevisionHistory(
        existingReviews,
        normalizedReview,
      ),
      tenderPlanCalibrations: normalizedCalibration
        ? upsertTenderPlanPageCalibration(
            store.tenderPlanCalibrations,
            normalizedCalibration,
          )
        : store.tenderPlanCalibrations,
      documents: document
        ? [
            document,
            ...store.documents.filter((item) => item.id !== document.id),
          ]
        : store.documents,
    });
    notify?.("Planmessung und Prüfbeleg wurden lokal gespeichert.");
  };

  const addImportedDocument = async () => {
    const capabilities = getAppCapabilities("desktop-beta");
    notify?.("");

    if (
      !capabilities.canImportDocuments ||
      !window.desktop?.openFileDialog ||
      !window.desktop.readFile ||
      !window.desktop.writeFile
    ) {
      notify?.("Datei-Import ist nur in der Desktop-App verfügbar.");
      return;
    }

    const selection = await window.desktop.openFileDialog(
      [
        {
          name: "Dokumente",
          extensions: ["pdf", "png", "jpg", "jpeg", "docx", "xlsx", "txt"],
        },
      ],
      ["openFile"],
      "Dokument importieren",
    );
    const sourcePath = selection.filePaths[0];
    if (selection.canceled || !sourcePath) return;

    const readResult = await window.desktop.readFile(sourcePath);
    if (!readResult.ok || !readResult.dataBase64) {
      notify?.(readResult.message || "Die Datei konnte nicht gelesen werden.");
      return;
    }

    const safeName = `${Date.now()}-${
      readResult.name || getFileNameFromPath(sourcePath)
    }`;
    const writeResult = await window.desktop.writeFile(
      safeName,
      readResult.dataBase64,
    );
    if (!writeResult.ok || !writeResult.path) {
      notify?.(
        writeResult.message || "Die Datei konnte nicht importiert werden.",
      );
      return;
    }

    const nextDocument: BetaEntity = {
      id: nextEntityId(store.documents, "DOK"),
      title: readResult.name || getFileNameFromPath(sourcePath),
      subtitle: "Importiert in Bauplan Buddy",
      status: "Verfügbar",
      date: new Date().toISOString().slice(0, 10),
      documentSource: "imported",
      documentPath: writeResult.path,
      originalPath: sourcePath,
      fileSize: readResult.size,
      mimeType: readResult.mimeType || writeResult.mimeType,
      missing: false,
    };
    const saved = runEntityMutation("documents", (repository) => {
      repository.create(nextDocument);
    });
    if (!saved) {
      const cleanup = await deleteImportedFileCopy(writeResult.path);
      if (!cleanup.ok) {
        notify?.(
          "Die Dokumentdaten konnten nicht gespeichert und die angelegte Dateikopie konnte nicht entfernt werden. Bitte Supportbericht herunterladen.",
        );
      }
      return;
    }
    notify?.("Dokument wurde importiert.");
  };

  const addLinkedDocument = async () => {
    const capabilities = getAppCapabilities("desktop-beta");
    notify?.("");

    if (!capabilities.canLinkDocuments || !window.desktop?.openFileDialog) {
      notify?.("Datei-Verlinkung ist nur in der Desktop-App verfügbar.");
      return;
    }

    const selection = await window.desktop.openFileDialog(
      [
        {
          name: "Dokumente",
          extensions: ["pdf", "png", "jpg", "jpeg", "docx", "xlsx", "txt"],
        },
      ],
      ["openFile"],
      "Dokument verlinken",
    );
    const sourcePath = selection.filePaths[0];
    if (selection.canceled || !sourcePath) return;

    const nextDocument: BetaEntity = {
      id: nextEntityId(store.documents, "DOK"),
      title: getFileNameFromPath(sourcePath),
      subtitle: "Verlinkte lokale Datei",
      status: "Verfügbar",
      date: new Date().toISOString().slice(0, 10),
      documentSource: "linked",
      originalPath: sourcePath,
      missing: false,
    };
    const saved = runEntityMutation("documents", (repository) => {
      repository.create(nextDocument);
    });
    if (!saved) return;
    notify?.("Dokument wurde verlinkt.");
  };

  const updateDocumentMissing = (id: string, missing: boolean) => {
    runEntityMutation("documents", (repository) => {
      repository.update(id, { missing });
    });
  };

  const openDocument = async (id: string) => {
    const capabilities = getAppCapabilities("desktop-beta");
    notify?.("");
    const documentItem = store.documents.find((item) => item.id === id);
    const targetPath = documentItem ? getDocumentPath(documentItem) : undefined;
    if (!documentItem || !targetPath) {
      notify?.("Für diesen Dokumenteintrag ist noch keine Datei hinterlegt.");
      return;
    }
    if (
      !capabilities.canOpenDocuments ||
      !window.desktop?.fileExists ||
      !window.desktop.openPath
    ) {
      notify?.("Dateien können nur in der Desktop-App geöffnet werden.");
      return;
    }

    const exists = await window.desktop.fileExists(targetPath);
    if (!exists.ok || !exists.exists) {
      updateDocumentMissing(id, true);
      notify?.(
        exists.reason === "path_not_allowed"
          ? "Die Datei muss aus Sicherheitsgründen einmal neu zugeordnet werden."
          : "Die verknüpfte Datei wurde nicht gefunden. Bitte neu zuordnen.",
      );
      return;
    }

    const opened = await window.desktop.openPath(targetPath);
    if (!opened.ok) {
      notify?.(opened.message || "Die Datei konnte nicht geöffnet werden.");
      return;
    }
    if (documentItem.missing) updateDocumentMissing(id, false);
    notify?.("Datei wurde geöffnet.");
  };

  const relinkDocument = async (id: string) => {
    const capabilities = getAppCapabilities("desktop-beta");
    notify?.("");

    if (!capabilities.canLinkDocuments || !window.desktop?.openFileDialog) {
      notify?.("Neu zuordnen ist nur in der Desktop-App verfügbar.");
      return;
    }

    const selection = await window.desktop.openFileDialog(
      [
        {
          name: "Dokumente",
          extensions: ["pdf", "png", "jpg", "jpeg", "docx", "xlsx", "txt"],
        },
      ],
      ["openFile"],
      "Dokument neu zuordnen",
    );
    const sourcePath = selection.filePaths[0];
    if (selection.canceled || !sourcePath) return;

    const existingDocument = store.documents.find((item) => item.id === id);
    if (!existingDocument) {
      notify?.("Der Dokumenteintrag wurde nicht gefunden.");
      return;
    }
    let nextDocumentPath = existingDocument?.documentPath;
    let nextFileSize = existingDocument?.fileSize;
    let nextMimeType = existingDocument?.mimeType;

    if (existingDocument?.documentSource === "imported") {
      if (
        !capabilities.canImportDocuments ||
        !window.desktop.readFile ||
        !window.desktop.writeFile
      ) {
        notify?.(
          "Importierte Dateien können nur in der Desktop-App neu zugeordnet werden.",
        );
        return;
      }
      const readResult = await window.desktop.readFile(sourcePath);
      if (!readResult.ok || !readResult.dataBase64) {
        notify?.(
          readResult.message || "Die Datei konnte nicht gelesen werden.",
        );
        return;
      }
      const safeName = `${Date.now()}-${
        readResult.name || getFileNameFromPath(sourcePath)
      }`;
      const writeResult = await window.desktop.writeFile(
        safeName,
        readResult.dataBase64,
      );
      if (!writeResult.ok || !writeResult.path) {
        notify?.(
          writeResult.message || "Die Datei konnte nicht importiert werden.",
        );
        return;
      }
      nextDocumentPath = writeResult.path;
      nextFileSize = readResult.size;
      nextMimeType = readResult.mimeType || writeResult.mimeType;
    }

    const saved = runEntityMutation("documents", (repository) => {
      repository.update(id, {
        title:
          existingDocument.documentSource === "linked"
            ? getFileNameFromPath(sourcePath)
            : existingDocument.title,
        subtitle:
          existingDocument.documentSource === "imported"
            ? "Importierte Datei neu zugeordnet"
            : "Verlinkte lokale Datei",
        documentPath:
          existingDocument.documentSource === "imported"
            ? nextDocumentPath
            : undefined,
        originalPath: sourcePath,
        fileSize: nextFileSize,
        mimeType: nextMimeType,
        missing: false,
      });
    });
    if (!saved) {
      if (
        existingDocument.documentSource === "imported" &&
        nextDocumentPath &&
        nextDocumentPath !== existingDocument.documentPath
      ) {
        const cleanup = await deleteImportedFileCopy(nextDocumentPath);
        if (!cleanup.ok) {
          notify?.(
            "Die neue Dateikopie konnte nach dem Speicherfehler nicht entfernt werden. Bitte Supportbericht herunterladen.",
          );
        }
      }
      return;
    }

    if (
      existingDocument.documentSource === "imported" &&
      existingDocument.documentPath &&
      nextDocumentPath !== existingDocument.documentPath
    ) {
      const cleanup = await deleteImportedFileCopy(
        existingDocument.documentPath,
      );
      if (!cleanup.ok) {
        notify?.(
          "Dokument wurde neu zugeordnet. Die vorherige lokale Dateikopie konnte nicht entfernt werden.",
        );
        return;
      }
    }
    if (
      existingDocument.documentSource === "linked" &&
      existingDocument.originalPath &&
      existingDocument.originalPath !== sourcePath &&
      window.desktop?.revokeFileAccess
    ) {
      const revoked = await window.desktop.revokeFileAccess(
        existingDocument.originalPath,
      );
      if (!revoked.ok) {
        notify?.(
          "Dokument wurde neu zugeordnet. Die vorherige Dateifreigabe konnte nicht entfernt werden.",
        );
        return;
      }
    }
    notify?.("Dokument wurde neu zugeordnet.");
  };

  const validateInvoiceEInvoice = async (id: string) => {
    const currentItem = store.invoices.find((item) => item.id === id);
    if (!currentItem) return;
    if (!isFinalizedInvoice(currentItem)) {
      notify?.(
        "E-Rechnungen können erst nach der Finalisierung geprüft werden.",
      );
      return;
    }
    const reverseIssue = localReverseChargeIssue(currentItem);
    if (reverseIssue) {
      notify?.(reverseIssue);
      return;
    }
    const desktopValidator = window.desktop?.validateGeneratedEInvoiceXml;
    if (!desktopValidator || !desktopEInvoiceValidatorState.available) {
      notify?.("Die lokale E-Rechnungsprüfung ist nicht verfügbar.");
      return;
    }

    const input = getEInvoiceReadinessInput(
      currentItem,
      desktopEInvoiceValidatorState,
    );
    let invoiceXml: string;
    try {
      const { generateUblInvoiceXml } = await import("@/domain/eInvoiceUbl");
      invoiceXml = generateUblInvoiceXml(input);
    } catch (error) {
      const generationIssues =
        error instanceof Error &&
        error.name === "EInvoiceGenerationError" &&
        "issues" in error &&
        Array.isArray(error.issues)
          ? (error.issues as Array<{ message?: unknown }>)
          : [];
      notify?.(
        generationIssues.length
          ? generationIssues
              .map((issue) =>
                typeof issue.message === "string" ? issue.message : "",
              )
              .filter(Boolean)
              .join(" ")
          : "Die E-Rechnung konnte nicht erzeugt werden.",
      );
      return;
    }

    const result = await desktopValidator(currentItem.id, invoiceXml);
    if (!result.ok) {
      notify?.(
        result.reason === "validator_busy"
          ? "Eine andere E-Rechnung wird gerade geprüft. Bitte erneut versuchen."
          : "Die technische E-Rechnungsprüfung ist fehlgeschlagen.",
      );
      return;
    }
    const resultArtifactPaths = [
      result.invoiceXmlPath,
      result.reportXmlPath,
      result.reportHtmlPath,
    ].filter((value): value is string => typeof value === "string" && Boolean(value));
    if (!result.accepted) {
      const cleanupWarnings = await cleanupDesktopEInvoiceArtifacts(resultArtifactPaths);
      notify?.(
        cleanupWarnings.length
          ? "Die Rechnung wurde vom KoSIT-Validator abgelehnt. Temporäre Prüfdateien konnten nicht vollständig entfernt werden; bitte Supportbericht herunterladen."
          : "Die Rechnung wurde vom KoSIT-Validator abgelehnt. Es wurde kein gültiger Prüfnachweis gespeichert.",
      );
      return;
    }

    const requiredEvidenceValues = [
      result.invoiceXmlPath,
      result.reportXmlPath,
      result.reportHtmlPath,
      result.documentSha256,
      result.reportXmlSha256,
      result.reportHtmlSha256,
    ];
    if (
      !input.profile ||
      !result.policy ||
      requiredEvidenceValues.some(
        (value) => typeof value !== "string" || !value,
      )
    ) {
      await cleanupDesktopEInvoiceArtifacts(resultArtifactPaths);
      notify?.("Der Validator lieferte keinen vollständigen Prüfnachweis.");
      return;
    }

    const nextItem: BetaEntity = {
      ...currentItem,
      eInvoiceEvidence: {
        invoiceId: currentItem.id,
        invoiceNumber: currentItem.invoiceNumber || currentItem.id,
        profile: input.profile,
        accepted: true,
        validatedAt: new Date().toISOString(),
        invoiceXmlPath: result.invoiceXmlPath!,
        reportXmlPath: result.reportXmlPath!,
        reportHtmlPath: result.reportHtmlPath!,
        documentSha256: result.documentSha256!,
        reportXmlSha256: result.reportXmlSha256!,
        reportHtmlSha256: result.reportHtmlSha256!,
        policy: result.policy,
      },
    };
    const saved = await saveStoreWithAudit(
      {
        ...store,
        invoices: store.invoices.map((item) =>
          item.id === id ? nextItem : item,
        ),
      },
      [
        {
          action: "invoice.einvoice_validated",
          item: nextItem,
          details: {
            profile: input.profile,
            documentSha256: result.documentSha256,
            reportXmlSha256: result.reportXmlSha256,
            validatorPolicy: result.policy,
          },
        },
      ],
    );
    if (!saved) {
      const cleanupWarnings = await cleanupDesktopEInvoiceArtifacts(resultArtifactPaths);
      if (cleanupWarnings.length) {
        notify?.(
          "Der neue Prüfnachweis konnte nicht gespeichert und seine temporären Dateien konnten nicht vollständig entfernt werden. Bitte Supportbericht herunterladen.",
        );
      }
      return;
    }

    const previousArtifactPaths = currentItem.eInvoiceEvidence
      ? [
          currentItem.eInvoiceEvidence.invoiceXmlPath,
          currentItem.eInvoiceEvidence.reportXmlPath,
          currentItem.eInvoiceEvidence.reportHtmlPath,
        ].filter((targetPath) => !resultArtifactPaths.includes(targetPath))
      : [];
    const cleanupWarnings = await cleanupDesktopEInvoiceArtifacts(previousArtifactPaths);
    notify?.(
      cleanupWarnings.length
        ? "E-Rechnung wurde erfolgreich geprüft. Frühere Prüfdateien konnten nicht vollständig entfernt werden; bitte Supportbericht herunterladen."
        : "E-Rechnung wurde erfolgreich geprüft und protokolliert.",
    );
  };

  const openInvoiceEInvoiceArtifact = async (
    id: string,
    artifact: "xml" | "report" | "download-xml",
  ) => {
    const evidence = store.invoices.find(
      (item) => item.id === id,
    )?.eInvoiceEvidence;
    if (artifact === "download-xml") {
      try {
        if (!evidence?.accepted || !window.desktop?.readFile) throw new Error("XML unavailable");
        const userAtStart = localStorage.getItem(USER_KEY);
        const [file, { sha256Base64 }] = await Promise.all([
          window.desktop.readFile(evidence.invoiceXmlPath),
          import("@/domain/eInvoiceBackup"),
        ]);
        if (!file.ok || !file.dataBase64 || (await sha256Base64(file.dataBase64)) !== evidence.documentSha256) {
          throw new Error("XML evidence mismatch");
        }
        const currentEvidence = readBetaStore().invoices.find(item => item.id === id)?.eInvoiceEvidence;
        if (localStorage.getItem(USER_KEY) !== userAtStart || currentEvidence?.documentSha256 !== evidence.documentSha256) return;
        const bytes = Uint8Array.from(atob(file.dataBase64), character => character.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bytes], { type: "application/xml" }));
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `Rechnung-${evidence.invoiceNumber.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 100)}.xml`;
        anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        notify?.("XML herunterladen: Wähle die gespeicherte Datei im Service-BW-Validator aus.");
      } catch {
        notify?.("Die geprüfte XML-Datei konnte nicht sicher heruntergeladen werden.");
      }
      return;
    }
    const targetPath =
      artifact === "xml" ? evidence?.invoiceXmlPath : evidence?.reportHtmlPath;
    if (!targetPath || !window.desktop?.openPath) {
      notify?.("Der E-Rechnungsnachweis ist auf diesem Gerät nicht verfügbar.");
      return;
    }
    const result = await window.desktop.openPath(targetPath);
    notify?.(
      result.ok
        ? artifact === "xml"
          ? "E-Rechnungs-XML wurde geöffnet."
          : "Prüfbericht wurde geöffnet."
        : "Die Nachweisdatei konnte nicht geöffnet werden.",
    );
  };

  const getOperationsActor = () =>
    readJson<BetaUser | null>(USER_KEY, null) ?? {
      email: "",
      name: "Lokale Administration",
      role: "Admin" as const,
    };

  const requireOperationsPermission = (permission: OperationsPermission) => {
    const actor = getOperationsActor();
    if (hasOperationsPermission(store.roleProfiles, actor.role, permission)) {
      return actor;
    }
    notify?.("Für diese Aktion fehlt die erforderliche Berechtigung.");
    return null;
  };

  const createPurchaseOrder = (input: CreatePurchaseOrderInput) => {
    const actor = requireOperationsPermission("purchase.create");
    if (!actor) return false;
    if (
      !store.costCenters.some(
        (center) =>
          center.id === input.costCenterId &&
          center.scope === input.scope &&
          center.active,
      ) ||
      (input.scope === "project" &&
        !store.projects.some((project) => project.id === input.projectId))
    ) {
      notify?.("Projekt oder Kostenstelle der Bestellung ist ungültig.");
      return false;
    }
    const now = new Date();
    const year = now.getFullYear();
    const highest = store.purchaseOrders.reduce((maximum, order) => {
      const match = order.number.match(new RegExp(`^BE-${year}-(\\d+)$`));
      return match ? Math.max(maximum, Number(match[1])) : maximum;
    }, 0);
    const timestamp = now.toISOString();
    const order = {
      id: `PO-${year}-${String(highest + 1).padStart(4, "0")}`,
      number: `BE-${year}-${String(highest + 1).padStart(4, "0")}`,
      scope: input.scope,
      projectId: input.scope === "project" ? input.projectId : undefined,
      costCenterId: input.costCenterId,
      supplierName: input.supplierName.trim().slice(0, 160),
      status: "draft" as const,
      priority: input.priority,
      orderDate: timestamp.slice(0, 10),
      requiredDate: input.requiredDate,
      deliveryAddress: input.deliveryAddress.trim().slice(0, 500),
      requestedBy: input.requestedBy.trim().slice(0, 120) || actor.name,
      notes: input.notes.trim().slice(0, 2000),
      lines: [
        {
          id: `POL-${year}-${String(highest + 1).padStart(4, "0")}-1`,
          ...input.line,
          description: input.line.description.trim().slice(0, 500),
          quantity: Math.max(0.001, input.line.quantity),
          unitPrice: Math.max(0, input.line.unitPrice),
          receivedQuantity: 0,
        },
      ],
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const saved = saveStore({
      ...store,
      purchaseOrders: [order, ...store.purchaseOrders],
    });
    if (saved) notify?.(`Bestellung ${order.number} wurde als Entwurf angelegt.`);
    return saved;
  };

  const transitionPurchaseOrder = (
    id: string,
    status: PurchaseOrderStatus,
  ) => {
    const current = store.purchaseOrders.find((order) => order.id === id);
    if (!current || !canTransitionPurchaseOrder(current.status, status)) {
      notify?.("Dieser Bestellstatus kann nicht in den gewünschten Zustand wechseln.");
      return false;
    }
    const permission =
      status === "approved"
        ? "purchase.approve"
        : status === "received" || status === "partially_received"
          ? "purchase.receive"
          : "purchase.create";
    const actor = requireOperationsPermission(permission);
    if (!actor) return false;
    const now = new Date();
    const timestamp = now.toISOString();
    const updated = {
      ...current,
      status,
      approvedBy: status === "approved" ? actor.name : current.approvedBy,
      lines:
        status === "received"
          ? current.lines.map((line) => ({
              ...line,
              receivedQuantity: line.quantity,
            }))
          : current.lines,
      updatedAt: timestamp,
    };
    const project = current.projectId
      ? store.projects.find((item) => item.id === current.projectId)
      : undefined;
    const phases = project?.projectPhases ?? [];
    const alreadyPosted = store.projectDirectCostEntries.some(
      (entry) =>
        entry.projectId === current.projectId &&
        entry.reference?.trim().toLocaleLowerCase("de-DE") ===
          current.number.trim().toLocaleLowerCase("de-DE"),
    );
    const receiptEntries: ProjectDirectCostEntry[] =
      status === "received" && project && phases.length > 0 && !alreadyPosted
        ? updated.lines.flatMap((line, index) => {
            const phase = phases.find((item) => item.id === line.projectPhaseId) ?? phases[0];
            const netAmount = Math.round(line.receivedQuantity * line.unitPrice * 100) / 100;
            if (!phase || netAmount <= 0) return [];
            return [{
              id: `KOST-${current.id}-${index + 1}`.slice(0, 120),
              projectId: project.id,
              phaseId: phase.id,
              category: "material" as const,
              documentDate: now.toISOString().slice(0, 10),
              netAmount,
              description: line.description,
              supplier: current.supplierName,
              reference: current.number,
              createdAt: timestamp,
              updatedAt: timestamp,
            }];
          })
        : [];
    const saved = saveStore({
      ...store,
      purchaseOrders: store.purchaseOrders.map((order) =>
        order.id === id ? updated : order,
      ),
      projectDirectCostEntries: [
        ...receiptEntries,
        ...store.projectDirectCostEntries,
      ],
    });
    if (saved) {
      notify?.(
        receiptEntries.length
          ? `${current.number}: Wareneingang und ${receiptEntries.length} Materialkostenposition(en) wurden gebucht.`
          : `${current.number}: Status wurde aktualisiert.`,
      );
    }
    return saved;
  };

  const recordGoodsReceipt = (input: CreateGoodsReceiptInput) => {
    const actor = requireOperationsPermission("purchase.receive");
    if (!actor) return false;
    const result = recordGoodsReceiptInWorkspace(store, input, actor.name);
    if ("error" in result) {
      notify?.(result.error);
      return false;
    }
    const saved = saveStore(result.store);
    if (saved) {
      notify?.(
        `${result.receipt.number}: Wareneingang gebucht${result.postedCostCount ? " und in die Projekt-Istkosten übernommen" : ""}.`,
      );
    }
    return saved;
  };

  const createSupplierInvoice = (input: CreateSupplierInvoiceInput) => {
    const actor = requireOperationsPermission("supplier_invoice.create");
    if (!actor) return false;
    const order = store.purchaseOrders.find(
      (item) => item.id === input.purchaseOrderId,
    );
    const orderLine = order?.lines.find(
      (line) => line.id === input.line.purchaseOrderLineId,
    );
    const number = input.number.trim().slice(0, 120);
    if (!order || !orderLine || !number) {
      notify?.("Bestellung, Position oder Rechnungsnummer ist ungültig.");
      return false;
    }
    if (
      store.supplierInvoices.some(
        (invoice) =>
          invoice.number.toLocaleLowerCase("de-DE") === number.toLocaleLowerCase("de-DE") &&
          invoice.supplierName.toLocaleLowerCase("de-DE") === order.supplierName.toLocaleLowerCase("de-DE"),
      )
    ) {
      notify?.("Diese Lieferantenrechnung wurde bereits erfasst.");
      return false;
    }
    const timestamp = new Date().toISOString();
    const invoice = {
      id: `SI-${Date.now().toString(36).toUpperCase()}`,
      number,
      supplierName: order.supplierName,
      purchaseOrderId: order.id,
      projectId: order.projectId,
      invoiceDate: input.invoiceDate,
      dueDate: input.dueDate,
      taxRate: Math.max(0, Math.min(100, input.taxRate)),
      status: "pending_review" as const,
      lines: [{
        id: `SIL-${Date.now().toString(36).toUpperCase()}-1`,
        purchaseOrderLineId: orderLine.id,
        description: orderLine.description,
        quantity: Math.max(0.001, input.line.quantity),
        unit: orderLine.unit,
        unitPrice: Math.max(0, input.line.unitPrice),
      }],
      createdBy: actor.name,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const match = buildSupplierInvoiceMatch(
      invoice,
      order,
      store.supplierInvoices,
    );
    const saved = saveStore({
      ...store,
      supplierInvoices: [invoice, ...store.supplierInvoices],
    });
    if (saved) {
      notify?.(
        match.status === "matched"
          ? `Rechnung ${number}: Drei-Wege-Abgleich stimmt überein.`
          : `Rechnung ${number}: ${match.status === "blocked" ? "Zahlung gesperrt" : "Prüfung erforderlich"}.`,
      );
    }
    return saved;
  };

  const transitionSupplierInvoice = (
    id: string,
    status: SupplierInvoiceStatus,
  ) => {
    const invoice = store.supplierInvoices.find((item) => item.id === id);
    if (!invoice || !canTransitionSupplierInvoice(invoice.status, status)) {
      notify?.("Dieser Rechnungsstatus kann nicht gesetzt werden.");
      return false;
    }
    const permission = status === "paid"
      ? "supplier_invoice.pay"
      : "supplier_invoice.approve";
    const actor = requireOperationsPermission(permission);
    if (!actor) return false;
    const order = store.purchaseOrders.find(
      (item) => item.id === invoice.purchaseOrderId,
    );
    const match = buildSupplierInvoiceMatch(
      invoice,
      order,
      store.supplierInvoices,
    );
    if (status === "approved" && match.status === "blocked") {
      notify?.("Freigabe gesperrt: Die Rechnung übersteigt den belegten Wareneingang.");
      return false;
    }
    if (
      status === "approved" &&
      match.status === "review_required" &&
      actor.role !== "Admin"
    ) {
      notify?.("Preisabweichungen außerhalb der Toleranz dürfen nur durch die Geschäftsführung freigegeben werden.");
      return false;
    }
    const timestamp = new Date().toISOString();
    const saved = saveStore({
      ...store,
      supplierInvoices: store.supplierInvoices.map((item) =>
        item.id === id
          ? {
              ...item,
              status,
              approvedBy: status === "approved" ? actor.name : item.approvedBy,
              paidAt: status === "paid" ? timestamp : item.paidAt,
              updatedAt: timestamp,
            }
          : item,
      ),
    });
    if (saved) notify?.(`Rechnung ${invoice.number}: Status wurde aktualisiert.`);
    return saved;
  };

  const createDeliveryNote = (input: CreateDeliveryNoteInput) => {
    const actor = requireOperationsPermission("delivery.create");
    if (!actor) return false;
    if (
      !store.projects.some((project) => project.id === input.projectId) ||
      !store.customers.some((customer) => customer.id === input.customerId)
    ) {
      notify?.("Projekt oder Kunde des Lieferscheins ist ungültig.");
      return false;
    }
    const now = new Date();
    const year = now.getFullYear();
    const highest = store.deliveryNotes.reduce((maximum, note) => {
      const match = note.number.match(new RegExp(`^LS-${year}-(\\d+)$`));
      return match ? Math.max(maximum, Number(match[1])) : maximum;
    }, 0);
    const sequence = String(highest + 1).padStart(4, "0");
    const timestamp = now.toISOString();
    const note = {
      id: `DN-${year}-${sequence}`,
      number: `LS-${year}-${sequence}`,
      projectId: input.projectId,
      customerId: input.customerId,
      status: "draft" as const,
      issueDate: timestamp.slice(0, 10),
      deliveryDate: input.deliveryDate,
      recipientName: input.recipientName.trim().slice(0, 160),
      deliveryAddress: input.deliveryAddress.trim().slice(0, 500),
      orderReference: input.orderReference.trim().slice(0, 120),
      notes: input.notes.trim().slice(0, 2000),
      lines: [
        {
          id: `DNL-${year}-${sequence}-1`,
          ...input.line,
          description: input.line.description.trim().slice(0, 500),
          quantity: Math.max(0.001, input.line.quantity),
        },
      ],
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const saved = saveStore({
      ...store,
      deliveryNotes: [note, ...store.deliveryNotes],
    });
    if (saved) notify?.(`Lieferschein ${note.number} wurde als Entwurf angelegt.`);
    return saved;
  };

  const transitionDeliveryNote = (
    id: string,
    status: DeliveryNoteStatus,
    acceptance?: { recipientName: string; signatureDataUrl: string },
  ) => {
    const current = store.deliveryNotes.find((note) => note.id === id);
    if (!current || !canTransitionDeliveryNote(current.status, status)) {
      notify?.("Dieser Lieferscheinstatus kann nicht in den gewünschten Zustand wechseln.");
      return false;
    }
    const permission =
      status === "released"
        ? "delivery.release"
        : status === "accepted"
          ? "delivery.accept"
          : "delivery.create";
    const actor = requireOperationsPermission(permission);
    if (!actor) return false;
    const acceptanceEvidence = status === "accepted"
      ? parseDeliverySignatureDataUrl(acceptance?.signatureDataUrl)
      : null;
    if (status === "accepted" && (!acceptance?.recipientName.trim() || !acceptanceEvidence)) {
      notify?.("Name und gültige Unterschrift des Empfängers sind erforderlich.");
      return false;
    }
    const timestamp = new Date().toISOString();
    const updated = {
      ...current,
      status,
      acceptedAt: status === "accepted" ? timestamp : current.acceptedAt,
      acceptedBy: status === "accepted" ? actor.name : current.acceptedBy,
      acceptanceRecipient: status === "accepted" ? acceptance!.recipientName.trim().slice(0, 200) : current.acceptanceRecipient,
      acceptanceSignatureDataUrl: status === "accepted" ? acceptanceEvidence!.dataUrl : current.acceptanceSignatureDataUrl,
      acceptanceSignatureSha256: status === "accepted" ? acceptanceEvidence!.sha256 : current.acceptanceSignatureSha256,
      updatedAt: timestamp,
    };
    const saved = saveStore({
      ...store,
      deliveryNotes: store.deliveryNotes.map((note) =>
        note.id === id ? updated : note,
      ),
    });
    if (saved) notify?.(`${current.number}: Status wurde aktualisiert.`);
    return saved;
  };

  const downloadDeliveryNotePdf = async (id: string, includePrices = false) => {
    if (!requireOperationsPermission("operations.view")) return;
    const note = store.deliveryNotes.find((item) => item.id === id);
    if (!note) {
      notify?.("Der Lieferschein wurde nicht gefunden.");
      return;
    }
    const project = store.projects.find((item) => item.id === note.projectId);
    const customer = store.customers.find((item) => item.id === note.customerId);
    try {
      const [{ downloadLocalPdf }, { buildDeliveryNotePdfDocument }] =
        await Promise.all([
          import("@/domain/localPdfExport"),
          import("@/domain/deliveryNotePdf"),
        ]);
      await downloadLocalPdf(
        buildDeliveryNotePdfDocument(
          note,
          project,
          customer,
          readPrintSettings(),
          includePrices,
          readBillingProfile(),
        ),
      );
      notify?.(`Lieferschein ${note.number} wurde als PDF erstellt.`);
    } catch {
      notify?.("Der Lieferschein konnte nicht als PDF erstellt werden.");
    }
  };

  const toggleRolePermission = (
    profileId: WorkspaceRoleProfile["id"],
    permission: OperationsPermission,
    enabled: boolean,
  ) => {
    const actor = getOperationsActor();
    if (
      actor.role !== "Admin" ||
      (profileId === "management" && permission === "access.manage" && !enabled)
    ) {
      notify?.("Diese Berechtigung darf nicht verändert werden.");
      return false;
    }
    const roleProfiles = store.roleProfiles.map((profile) =>
      profile.id === profileId
        ? {
            ...profile,
            permissions: enabled
              ? [...new Set([...profile.permissions, permission])]
              : profile.permissions.filter((item) => item !== permission),
          }
        : profile,
    );
    const saved = saveStore({ ...store, roleProfiles });
    if (saved) notify?.("Rollenprofil wurde aktualisiert.");
    return saved;
  };

  return {
    store,
    addEntity,
    updateEntityStatus,
    updateEntityTitle,
    updateEntityRelation,
    updateQuotePipeline,
    updateQuotePipelineSettings,
    updateQuotePipelineMigrationMappings,
    saveWorkforceMember,
    deleteWorkforceMember,
    saveWorkforceCapacityEvent,
    deleteWorkforceCapacityEvent,
    saveProjectBuffers,
    saveProjectRisk,
    deleteProjectRisk,
    saveProjectRiskCatalogItem,
    deleteProjectRiskCatalogItem,
    saveWeeklyPlanningApproval,
    deleteEntity,
    deleteDocumentEntity,
    createInvoiceCorrection,
    createInvoiceFromQuote,
    convertQuoteToProject,
    initializeProjectPlan,
    updateProjectPhase,
    saveProjectTimeEntry,
    deleteProjectTimeEntry,
    saveProjectDirectCostEntry,
    deleteProjectDirectCostEntry,
    createQuoteFromTenderText,
    createQuoteFromExcelCalculation,
    previewQuoteFromTenderText,
    saveTenderRecipeTemplate,
    saveCompanyArchiveExperiences,
    reconcileCompanyArchiveExperiences,
    updateTenderRecipeTemplate,
    deleteTenderRecipeTemplate,
    saveTenderTabularProfile,
    deleteTenderTabularProfile,
    saveTenderPlanReview,
    recordInvoiceReminder,
    addImportedDocument,
    addLinkedDocument,
    openDocument,
    relinkDocument,
    validateInvoiceEInvoice,
    openInvoiceEInvoiceArtifact,
    createPurchaseOrder,
    transitionPurchaseOrder,
    recordGoodsReceipt,
    createSupplierInvoice,
    transitionSupplierInvoice,
    createDeliveryNote,
    transitionDeliveryNote,
    downloadDeliveryNotePdf,
    toggleRolePermission,
  };
}

const SidebarRouteLink = forwardRef<
  HTMLAnchorElement,
  ComponentPropsWithoutRef<typeof Link>
>(({ onClick, ...props }, ref) => {
  const { isMobile, setOpenMobile } = useSidebar();

  return (
    <Link
      {...props}
      ref={ref}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented && isMobile) setOpenMobile(false);
      }}
    />
  );
});
SidebarRouteLink.displayName = "SidebarRouteLink";

function Shell({ children }: { children: ReactNode }) {
  const { user: authenticatedUser } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const capabilities = getAppCapabilities("desktop-beta");
  const currentUser = readJson<BetaUser | null>(USER_KEY, null) ?? {
    email: "",
    name: "Lokale Administration",
    role: "Admin" as const,
  };
  const [storedBrand, setTenantBrand] = useState(() => ({ name: localStorage.getItem('bauplan_company_name') || 'Bauplan Buddy', logo: localStorage.getItem('bauplan_company_logo') || '', owner: localStorage.getItem('bauplan_organization_profile_owner') }));
  const expectedOwner = authenticatedUser?.organizationId ? `org:${authenticatedUser.organizationId}` : null;
  const tenantBrand = getEnvVar('VITE_USE_API', 'false') === 'true' && (!expectedOwner || storedBrand.owner !== expectedOwner) ? { name: 'Bauplan Buddy', logo: '' } : storedBrand;
  useEffect(() => {
    const refresh = () => setTenantBrand({ name: localStorage.getItem('bauplan_company_name') || 'Bauplan Buddy', logo: localStorage.getItem('bauplan_company_logo') || '', owner: localStorage.getItem('bauplan_organization_profile_owner') });
    window.addEventListener('bauplan:organization-profile-updated', refresh);
    return () => window.removeEventListener('bauplan:organization-profile-updated', refresh);
  }, []);

  // Central screens share navigation and real account logout with the API
  // workspaces; the separate local recovery/offline shell remains unchanged.
  if (getEnvVar('VITE_USE_API', 'false') === 'true') {
    return <LayoutWithSidebar brand={tenantBrand} breadcrumbItems={[{ label: navItems.find(item => item.href === location.pathname)?.label || 'Arbeitsbereich' }]}>
      {children}
    </LayoutWithSidebar>;
  }

  return (
    <SidebarProvider>
      <Sidebar variant="inset">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" asChild>
                <SidebarRouteLink to="/dashboard">
                  <div className="flex aspect-square size-8 items-center justify-center overflow-hidden rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                    {tenantBrand.logo ? <img src={tenantBrand.logo} alt="Firmenlogo" className="size-full object-contain bg-white" /> : <BarChart3 className="size-4" />}
                  </div>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-semibold">
                      {tenantBrand.name}
                    </span>
                    <span className="truncate text-xs text-sidebar-foreground/70">
                      Lokale Desktop-Version
                    </span>
                  </div>
                </SidebarRouteLink>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
          <div className="px-4 py-2 text-xs text-sidebar-foreground/70">
            {capabilities.isLocalFirst
              ? "Lokal und offline nutzbar"
              : "Online-Modus aktiv"}
          </div>
        </SidebarHeader>

        <SidebarContent role="navigation" aria-label="Hauptnavigation">
          <SidebarGroup>
            <SidebarGroupLabel>Arbeitsbereich</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {navItems
                  .filter(
                    (item) =>
                      !("roles" in item) || item.roles.includes(currentUser.role),
                  )
                  .map((item) => {
                  const Icon = item.icon;
                  const active = location.pathname === item.href;
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        tooltip={item.label}
                      >
                        <SidebarRouteLink to={item.href} aria-current={active ? 'page' : undefined}>
                          <Icon />
                          <span>{item.label}</span>
                        </SidebarRouteLink>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                  })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                onClick={() => {
                  localStorage.removeItem("bauplan_offline_user");
                  localStorage.removeItem(USER_KEY);
                  navigate("/login", { replace: true });
                }}
              >
                <LogOut />
                <span>Abmelden</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <header className="flex min-h-14 shrink-0 flex-row items-center gap-3 border-b bg-background px-4 py-2 md:py-0">
          <SidebarTrigger
            aria-label="Seitenleiste umschalten"
            title="Seitenleiste umschalten"
          />
          <div>
            <p className="text-sm font-semibold">{tenantBrand.name}</p>
            <p className="text-xs text-muted-foreground">
              Einsatzfähige Desktop-Version
            </p>
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className="px-4 py-4 sm:px-6 sm:py-6">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}

function DashboardPage({
  store,
  onSaveApproval,
}: {
  store: BetaStore;
  onSaveApproval: (approval: WeeklyPlanningApproval) => boolean;
}) {
  const currentUser = readJson<BetaUser | null>(USER_KEY, null) ?? {
    email: "",
    name: "Lokale Administration",
    role: "Admin" as const,
  };
  const openInvoices = store.invoices.filter(
    (item) => item.status !== "Bezahlt",
  );
  const overdueInvoices = openInvoices.filter((item) => isInvoiceOverdue(item));
  const activeProjects = store.projects.filter(
    (item) => item.status === "Aktiv",
  );
  const draftQuotes = store.quotes.filter((item) => item.status === "Entwurf");
  const openPipelineQuotes = store.quotes.filter(
    (item) => !isWonQuote(item) && !isClosedQuote(item),
  );
  const weightedPipelineAmount = openPipelineQuotes.reduce(
    (sum, item) => sum + getWeightedQuoteAmount(item),
    0,
  );
  const localNow = new Date();
  const localOffset = localNow.getTimezoneOffset() * 60_000;
  const localToday = new Date(localNow.getTime() - localOffset)
    .toISOString()
    .slice(0, 10);
  const urgentPipelineQuotes = openPipelineQuotes.filter((item) =>
    getQuotePipelineWarnings(item, localToday).some(
      (warning) => warning.severity === "critical",
    ),
  );
  const plannedAppointments = store.appointments.filter(
    (item) => item.status === "Geplant",
  );
  const openPurchaseOrders = store.purchaseOrders.filter(
    (order) => !["received", "cancelled"].includes(order.status),
  );
  const openInvoiceTotal = openInvoices.reduce(
    (sum, item) => sum + (getInvoiceDisplayAmount(item) ?? 0),
    0,
  );
  const paidInvoices = store.invoices.filter((item) => item.status === "Bezahlt");
  const paidInvoiceTotal = paidInvoices.reduce(
    (sum, item) => sum + (getInvoiceDisplayAmount(item) ?? 0),
    0,
  );
  const canViewFinancials = hasOperationsPermission(
    store.roleProfiles,
    currentUser.role,
    "financials.view",
  );
  const metrics = [
    {
      label: "Aktive Projekte",
      value: String(activeProjects.length),
      detail: `${store.projects.length} Projekte lokal gespeichert`,
      href: "/projects",
      icon: "projects" as const,
      accent: "border-l-teal-600 bg-teal-50/40",
    },
    ...(canViewFinancials
      ? [
          {
            label: "Angebotspipeline",
            value: formatAmount(weightedPipelineAmount) ?? "–",
            detail: `${openPipelineQuotes.length} offen, ${urgentPipelineQuotes.length} dringend`,
            href: "/quote-pipeline",
            icon: "quotes" as const,
            accent: "border-l-amber-500 bg-amber-50/50",
          },
          {
            label: "Offene Rechnungen",
            value: formatAmount(openInvoiceTotal) ?? "–",
            detail: `${openInvoices.length} offen, ${overdueInvoices.length} überfällig`,
            href: "/invoices",
            icon: "invoices" as const,
            accent: "border-l-rose-500 bg-rose-50/40",
          },
          {
            label: "Bezahlte Rechnungen",
            value: formatAmount(paidInvoiceTotal) ?? "–",
            detail: `${paidInvoices.length} bezahlte Rechnungen`,
            href: "/invoices",
            icon: "invoices" as const,
            accent: "border-l-emerald-600 bg-emerald-50/40",
          },
        ]
      : []),
    {
      label: "Geplante Termine",
      value: String(plannedAppointments.length),
      detail: `${store.appointments.length} Termine im lokalen Kalender`,
      href: "/calendar",
      icon: "calendar" as const,
      accent: "border-l-sky-500 bg-sky-50/40",
    },
    ...(canViewFinancials
      ? [
          {
            label: "Bestellobligo",
            value: formatAmount(getOpenPurchaseCommitment(store.purchaseOrders)) ?? "–",
            detail: `${openPurchaseOrders.length} offene Bestellungen`,
            href: "/operations",
            icon: "operations" as const,
            accent: "border-l-violet-500 bg-violet-50/40",
          },
        ]
      : []),
  ];
  const quickActions = [
    { label: "Projekt anlegen", href: "/projects", icon: "projects" as const },
    { label: "Kunde erfassen", href: "/customers", icon: "customers" as const },
    { label: "Angebot schreiben", href: "/quotes", icon: "quotes" as const },
    {
      label: "Pipeline prüfen",
      href: "/quote-pipeline",
      icon: "quotes" as const,
    },
    ...(canViewFinancials
      ? [
          {
            label: "Rechnung vorbereiten",
            href: "/invoices",
            icon: "invoices" as const,
          },
        ]
      : []),
    {
      label: "Bestellung oder Lieferschein",
      href: "/operations",
      icon: "operations" as const,
    },
  ];
  const recent = [
    ...store.projects.slice(0, 1),
    ...store.quotes.slice(0, 1),
    ...(canViewFinancials ? store.invoices.slice(0, 1) : []),
    ...store.appointments.slice(0, 1),
  ];
  const focusItems = [
    ...(canViewFinancials ? openInvoices.slice(0, 2) : []),
    ...draftQuotes.slice(0, 2),
    ...plannedAppointments.slice(0, 2),
  ]
    .slice(0, 4)
    .map((item) => ({
      id: item.id,
      title: item.title,
      subtitle: item.subtitle,
      status: item.status,
      statusClassName: getEntityStatusBadgeClass(item.status),
      amountLabel: canViewFinancials
        ? (formatAmount(getDashboardDisplayAmount(store, item)) ?? undefined)
        : undefined,
    }));

  return (
    <Page
      title="Dashboard"
      description="Lokaler Überblick über Projekte, Zahlungen und nächste Schritte."
    >
      <Suspense
        fallback={
          <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
            Dashboard wird geladen...
          </p>
        }
      >
        <DesktopDashboardContent
          metrics={metrics}
          quickActions={quickActions}
          focusItems={focusItems}
          renderActivityList={() => (
            <EntityList title="Aktuelle Aktivitäten" items={recent} />
          )}
        />
        <SteeringDashboardBoard
          store={store}
          currentUserName={currentUser.name}
          currentUserRole={currentUser.role}
          onSaveApproval={onSaveApproval}
        />
        {canViewFinancials ? (
          <ExecutiveDashboardBoard store={store} />
        ) : null}
      </Suspense>
    </Page>
  );
}

function Page({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto min-w-0 max-w-7xl space-y-5">
      <header className="flex min-w-0 max-w-full flex-col gap-3 [overflow-wrap:anywhere] sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 max-w-full">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </header>
      {children}
    </div>
  );
}

function EntityPage({
  title,
  description,
  entityKey,
  items,
  onAdd,
  onStatusChange,
  onTitleChange,
  onRelationChange,
  onDelete,
  onCreateInvoiceCorrection,
  onCreateInvoiceFromQuote,
  onCreateQuoteFromTenderText,
  onCreateQuoteFromExcelCalculation,
  onPreviewQuoteFromTenderText,
  onSaveTenderRecipeTemplate,
  onApproveCompanyArchiveExperiences,
  onReconcileCompanyArchiveExperiences,
  tenderRecipeTemplates = [],
  onUpdateTenderRecipeTemplate,
  onDeleteTenderRecipeTemplate,
  customTenderTabularProfiles = [],
  onSaveTenderTabularProfile,
  onDeleteTenderTabularProfile,
  tenderPlanReviews = [],
  tenderPlanDocuments = [],
  tenderPlanCalibrations = [],
  onSaveTenderPlanReview,
  onRecordInvoiceReminder,
  onValidateInvoiceEInvoice,
  onOpenInvoiceEInvoiceArtifact,
  onImportDocument,
  onLinkDocument,
  onOpenDocument,
  onRelinkDocument,
  onNotify,
  placeholder,
  statusOptions,
  emptyText,
  exportable = false,
  printable = false,
  moduleSummary,
  projects = [],
  customers = [],
  invoices = [],
  calculationProfile = defaultCalculationProfile,
}: {
  title: string;
  description: string;
  entityKey: WorkspaceCollection;
  items: BetaEntity[];
  onAdd: (title: string, customerId?: string) => void;
  onStatusChange: (id: string, status: string) => void;
  onTitleChange: (
    id: string,
    title: string,
    subtitle?: string,
    amount?: number | null,
    updates?: Partial<BetaEntity>,
  ) => void;
  onRelationChange?: (
    id: string,
    relation: "customerId" | "projectId",
    value: string,
  ) => void;
  onDelete: (id: string) => void;
  onCreateInvoiceCorrection?: (id: string) => void;
  onCreateInvoiceFromQuote?: (id: string) => void;
  onCreateQuoteFromTenderText?: (
    sourceText: string,
    recipes?: Partial<TenderCalculationRecipe>[],
    lineItemCorrections?: Record<string, TenderLineItemCorrection>,
    suggestionAdoptions?: TenderSuggestionAdoption[],
  ) => void;
  onCreateQuoteFromExcelCalculation?: (
    draft: ExcelCalculationQuoteDraft,
  ) => void;
  onPreviewQuoteFromTenderText?: (
    sourceText: string,
    recipes?: Partial<TenderCalculationRecipe>[],
    lineItemCorrections?: Record<string, TenderLineItemCorrection>,
  ) => TenderImportSession | null;
  onSaveTenderRecipeTemplate?: (
    lineItem: TenderLineItem,
    recipe: Partial<TenderCalculationRecipe>,
  ) => void;
  onApproveCompanyArchiveExperiences?: (
    review: CompanyArchiveLearningReview,
    experiences: CompanyArchiveApprovedExperience[],
  ) => void;
  onReconcileCompanyArchiveExperiences?: (
    activeExperienceIds: string[],
  ) => void;
  tenderRecipeTemplates?: TenderExperienceRecord[];
  onUpdateTenderRecipeTemplate?: (
    id: string,
    updates: {
      templateName: string;
      trade?: string;
      recipe: Partial<TenderCalculationRecipe>;
    },
  ) => void;
  onDeleteTenderRecipeTemplate?: (id: string) => void;
  customTenderTabularProfiles?: TenderTabularProfile[];
  onSaveTenderTabularProfile?: (
    existingId: string | null,
    input: {
      name: string;
      customer?: string;
      headerAliases: Partial<Record<TenderTabularColumnKey, string[]>>;
    },
  ) => void;
  onDeleteTenderTabularProfile?: (id: string) => void;
  tenderPlanReviews?: TenderPlanReviewRecord[];
  tenderPlanDocuments?: WorkspaceItem[];
  tenderPlanCalibrations?: TenderPlanPageCalibrationRecord[];
  onSaveTenderPlanReview?: (
    review: TenderPlanReviewRecord,
    document?: WorkspaceItem,
    calibration?: TenderPlanPageCalibrationRecord,
  ) => void;
  onRecordInvoiceReminder?: (id: string) => void;
  onValidateInvoiceEInvoice?: (id: string) => void;
  onOpenInvoiceEInvoiceArtifact?: (
    id: string,
    artifact: "xml" | "report" | "download-xml",
  ) => void;
  onImportDocument?: () => void;
  onLinkDocument?: () => void;
  onOpenDocument?: (id: string) => void;
  onRelinkDocument?: (id: string) => void;
  onNotify?: (message: string) => void;
  placeholder: string;
  statusOptions: readonly string[];
  emptyText: string;
  exportable?: boolean;
  printable?: boolean;
  moduleSummary?: ReactNode;
  projects?: BetaEntity[];
  customers?: BetaEntity[];
  invoices?: BetaEntity[];
  calculationProfile?: CalculationProfile;
}) {
  const [draft, setDraft] = useState("");
  const [creationCustomerId, setCreationCustomerId] = useState("");
  const [filter, setFilter] = useState("");
  const [tenderText, setTenderText] = useState("");
  const [tenderRecipeDrafts, setTenderRecipeDrafts] = useState<
    Record<string, TenderRecipeDraft>
  >({});
  const [tenderSuggestionAdoptions, setTenderSuggestionAdoptions] = useState<
    Record<string, TenderSuggestionAdoption>
  >({});
  const [tenderItemDrafts, setTenderItemDrafts] = useState<
    Record<string, TenderItemDraft>
  >({});
  const [tenderReviewDirty, setTenderReviewDirty] = useState(false);
  const [tenderSourceFilename, setTenderSourceFilename] = useState("");
  const [tenderTabularProfileId, setTenderTabularProfileId] =
    useState<TenderTabularProfileSelection>("auto");
  useEffect(() => {
    if (
      tenderTabularProfileId !== "auto" &&
      !listTenderTabularProfiles(customTenderTabularProfiles).some(
        (profile) => profile.id === tenderTabularProfileId,
      )
    ) {
      setTenderTabularProfileId("auto");
    }
  }, [customTenderTabularProfiles, tenderTabularProfileId]);
  const [tenderPreview, setTenderPreview] =
    useState<TenderImportSession | null>(null);
  const [tenderPositionQuery, setTenderPositionQuery] = useState("");
  const [tenderPositionFilter, setTenderPositionFilter] =
    useState<TenderPositionFilter>("all");
  const [selectedTenderOrdinals, setSelectedTenderOrdinals] = useState<
    string[]
  >([]);
  const [bulkTenderTemplateId, setBulkTenderTemplateId] = useState("");
  const tenderKey = tenderPreview
    ? getTenderWorkspaceKey(tenderPreview, tenderSourceFilename)
    : "";
  useEffect(() => {
    if (
      bulkTenderTemplateId &&
      !tenderRecipeTemplates.some(
        (template) => template.id === bulkTenderTemplateId,
      )
    ) {
      setBulkTenderTemplateId("");
    }
  }, [bulkTenderTemplateId, tenderRecipeTemplates]);
  const tenderFileInputRef = useRef<HTMLInputElement>(null);
  const [statusFilter, setStatusFilter] = useState("");
  const [sortMode, setSortMode] = useState<EntitySortMode>("newest");
  const entityCopy = {
    projects: {
      plural: "Projekte",
      dativePlural: "Projekten",
      addLabel: "Projekt anlegen",
    },
    quotes: {
      plural: "Angebote",
      dativePlural: "Angeboten",
      addLabel: "Angebot anlegen",
    },
    invoices: {
      plural: "Rechnungen",
      dativePlural: "Rechnungen",
      addLabel: "Rechnung anlegen",
    },
    appointments: {
      plural: "Termine",
      dativePlural: "Terminen",
      addLabel: "Termin anlegen",
    },
    customers: {
      plural: "Kunden",
      dativePlural: "Kunden",
      addLabel: "Kunde anlegen",
    },
    documents: {
      plural: "Dokumente",
      dativePlural: "Dokumenten",
      addLabel: "Dokument anlegen",
    },
    printSettings: {
      plural: "Drucklayouts",
      dativePlural: "Drucklayouts",
      addLabel: "Drucklayout anlegen",
    },
  }[entityKey];
  const normalizedFilter = filter.trim().toLocaleLowerCase("de-DE");
  const filtered = useMemo(() => {
    const nextItems = items.filter(
      (item) =>
        (!statusFilter || item.status === statusFilter) &&
        (!normalizedFilter ||
          [
            item.id,
            item.title,
            item.subtitle,
            item.status,
            getEntityContextLabel(item, projects, customers) ?? "",
          ].some((value) =>
            value.toLocaleLowerCase("de-DE").includes(normalizedFilter),
          )),
    );

    return [...nextItems].sort((left, right) => {
      if (sortMode === "title") {
        return left.title.localeCompare(right.title, "de-DE");
      }
      if (sortMode === "status") {
        return (
          left.status.localeCompare(right.status, "de-DE") ||
          left.title.localeCompare(right.title, "de-DE")
        );
      }
      return (
        right.date.localeCompare(left.date) ||
        right.id.localeCompare(left.id, "de-DE")
      );
    });
  }, [customers, items, normalizedFilter, projects, sortMode, statusFilter]);
  const hasActiveFilter = Boolean(normalizedFilter || statusFilter);
  const resultLabel = hasActiveFilter
    ? `${filtered.length} von ${items.length} ${entityCopy.dativePlural} sichtbar`
    : `${items.length} ${entityCopy.plural}`;
  const requiresCustomer = entityKey === "projects" || entityKey === "quotes" || entityKey === "invoices";
  const selectableCustomers = customers.filter((customer) =>
    ["aktiv", "active"].includes(customer.status.trim().toLocaleLowerCase("de-DE")),
  );
  const submitDraft = () => {
    const titleDraft = draft.trim();
    if (!titleDraft) return;
    if (requiresCustomer && !creationCustomerId) {
      onNotify?.("Bitte zuerst einen aktiven Kunden aus den Firmendaten auswählen.");
      return;
    }
    onAdd(titleDraft, creationCustomerId || undefined);
    setDraft("");
    if (requiresCustomer) setCreationCustomerId("");
  };
  const tenderRecipes = useMemo(
    () =>
      Object.entries(tenderRecipeDrafts).map(([lineItemOrdinal, values]) => ({
        lineItemOrdinal,
        materialCost: Number(values.materialCost?.replace(",", ".") || 0),
        laborHours: Number(values.laborHours?.replace(",", ".") || 0),
        laborRate: Number(values.laborRate?.replace(",", ".") || 0),
        equipmentCost: Number(values.equipmentCost?.replace(",", ".") || 0),
        subcontractorCost: Number(
          values.subcontractorCost?.replace(",", ".") || 0,
        ),
        overheadPercent: Number(values.overheadPercent?.replace(",", ".") || 0),
        riskPercent: Number(values.riskPercent?.replace(",", ".") || 0),
        marginPercent: Number(values.marginPercent?.replace(",", ".") || 0),
        explicitUnitPrice: Number(
          values.explicitUnitPrice?.replace(",", ".") || 0,
        ),
      })),
    [tenderRecipeDrafts],
  );
  const tenderLineItemCorrections = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(tenderItemDrafts).map(([ordinal, item]) => [
          ordinal,
          {
            title: item.title,
            quantity: parseTenderDraftNumber(item.quantity),
            unit: item.unit || null,
            type: item.type,
          } satisfies TenderLineItemCorrection,
        ]),
      ),
    [tenderItemDrafts],
  );
  const filteredTenderItems = useMemo(
    () =>
      filterTenderLineItems(
        tenderPreview?.parseResult.document.items ?? [],
        tenderPreview?.appliedRecipes ?? [],
        tenderPositionQuery,
        tenderPositionFilter,
      ),
    [tenderPositionFilter, tenderPositionQuery, tenderPreview],
  );
  const setTenderDraftsFromSession = (session: TenderImportSession) => {
    setTenderItemDrafts(
      Object.fromEntries(
        session.parseResult.document.items.map((item) => [
          item.ordinal,
          {
            title: item.title,
            quantity:
              typeof item.quantity === "number" ? String(item.quantity) : "",
            unit: item.unit ?? "",
            type: item.type,
          } satisfies TenderItemDraft,
        ]),
      ),
    );
    setTenderReviewDirty(false);
  };
  const updateTenderItemDraft = (
    ordinal: string,
    field: keyof TenderItemDraft,
    value: string,
  ) => {
    setTenderItemDrafts((current) => ({
      ...current,
      [ordinal]: {
        ...current[ordinal],
        [field]: value,
      } as TenderItemDraft,
    }));
    setTenderSuggestionAdoptions((current) => {
      if (!current[ordinal]) return current;
      const next = { ...current };
      delete next[ordinal];
      return next;
    });
    setTenderReviewDirty(true);
  };
  const updateTenderRecipeDraft = (
    ordinal: string,
    field: keyof TenderCalculationRecipe,
    value: string,
  ) => {
    if (field === "lineItemOrdinal") return;
    setTenderRecipeDrafts((current) => ({
      ...current,
      [ordinal]: {
        ...current[ordinal],
        [field]: value,
      },
    }));
    setTenderSuggestionAdoptions((current) => {
      if (!current[ordinal]) return current;
      const next = { ...current };
      delete next[ordinal];
      return next;
    });
    setTenderReviewDirty(true);
  };
  const applyTenderRecipeSuggestion = (
    ordinal: string,
    suggestion: TenderPriceSuggestion,
  ) => {
    setTenderRecipeDrafts((current) => ({
      ...current,
      [ordinal]: tenderRecipeToDraft(suggestion.recipe),
    }));
    setTenderSuggestionAdoptions((current) => ({
      ...current,
      [ordinal]: createTenderSuggestionAdoption(ordinal, suggestion),
    }));
    setTenderReviewDirty(true);
  };
  const automaticTenderPlan = useMemo(() => buildTenderAutomaticCalculationPlan(
    tenderPreview?.parseResult.document.items ?? [],
    tenderPreview?.suggestionsByOrdinal ?? {},
    tenderRecipes,
    new Date(),
    calculationProfile,
  ), [tenderPreview, tenderRecipes, calculationProfile]);
  const applyAutomaticTenderPlan = () => {
    if (!tenderPreview || tenderReviewDirty) return;
    const plan = buildTenderAutomaticCalculationPlan(tenderPreview.parseResult.document.items, tenderPreview.suggestionsByOrdinal, tenderRecipes, new Date(), calculationProfile);
    if (!plan.readyCount) return;
    setTenderRecipeDrafts(current => ({ ...current, ...Object.fromEntries(plan.recipes.map(recipe => [recipe.lineItemOrdinal, tenderRecipeToDraft(recipe)])) }));
    setTenderSuggestionAdoptions(current => ({ ...current, ...Object.fromEntries(plan.adoptions.map(({ ordinal, suggestion }) => [ordinal, createTenderSuggestionAdoption(ordinal, suggestion)])) }));
    setTenderReviewDirty(true);
    onNotify?.(`${plan.readyCount} Kostenansätze als Entwurf vorbereitet. Bestehende Eingaben bleiben erhalten. Bitte Änderungen prüfen; es wurde nichts versendet.`);
  };
  const toggleTenderSelection = (ordinal: string) => {
    setSelectedTenderOrdinals((current) =>
      current.includes(ordinal)
        ? current.filter((item) => item !== ordinal)
        : [...current, ordinal],
    );
  };
  const selectVisibleTenderPositions = () => {
    const visibleOrdinals = filteredTenderItems
      .filter((item) => item.type !== "note")
      .map((item) => item.ordinal);
    setSelectedTenderOrdinals((current) =>
      Array.from(new Set([...current, ...visibleOrdinals])),
    );
  };
  const applyBulkTenderTemplate = () => {
    if (
      !tenderPreview ||
      !bulkTenderTemplateId ||
      !selectedTenderOrdinals.length
    ) {
      return;
    }
    const template = tenderRecipeTemplates.find(
      (item) => item.id === bulkTenderTemplateId,
    );
    if (!template) {
      onNotify?.("Die ausgewählte Kalkulationsvorlage wurde nicht gefunden.");
      return;
    }
    if (
      !window.confirm(
        `Kalkulationsvorlage „${template.templateName ?? template.lineItem.title}“ auf ${selectedTenderOrdinals.length} ausgewählte Position${selectedTenderOrdinals.length === 1 ? "" : "en"} anwenden? Bestehende Kalkulationswerte werden überschrieben.`,
      )
    ) {
      return;
    }

    const result = buildBulkTenderTemplateApplication(
      tenderPreview.parseResult.document.items,
      selectedTenderOrdinals,
      template,
    );
    if (!result || !result.recipes.length) {
      onNotify?.(
        "Keine ausgewählte Position passt zu Einheit und Positionsart der Vorlage.",
      );
      return;
    }

    setTenderRecipeDrafts((current) => {
      const next = { ...current };
      for (const recipe of result.recipes) {
        next[recipe.lineItemOrdinal] = tenderRecipeToDraft(recipe);
      }
      return next;
    });
    setTenderSuggestionAdoptions((current) => {
      const next = { ...current };
      for (const recipe of result.recipes) delete next[recipe.lineItemOrdinal];
      return next;
    });
    setTenderReviewDirty(true);
    setSelectedTenderOrdinals([]);
    onNotify?.(
      `Kalkulationsvorlage auf ${result.recipes.length} Position${result.recipes.length === 1 ? "" : "en"} angewendet.${result.skipped.length ? ` ${result.skipped.length} inkompatible Position${result.skipped.length === 1 ? " wurde" : "en wurden"} übersprungen.` : ""} Bitte Änderungen prüfen.`,
    );
  };
  const handleTenderFileChange = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setTenderSourceFilename(file.name);
    setTenderText("");
    setTenderPreview(null);
    setTenderRecipeDrafts({});
    setTenderSuggestionAdoptions({});
    setTenderItemDrafts({});
    setTenderReviewDirty(false);
    setSelectedTenderOrdinals([]);
    setBulkTenderTemplateId("");

    const lowerName = file.name.toLocaleLowerCase("de-DE");
    if (file.type === "application/pdf" || lowerName.endsWith(".pdf")) {
      try {
        const { extractTenderTextFromPdfFile } =
          await import("@/domain/tenderPdfImport");
        const result = await extractTenderTextFromPdfFile(file);
        if (!result.text) {
          onNotify?.(
            result.warnings[0] ?? "Aus dem PDF wurde kein Text erkannt.",
          );
          return;
        }
        setTenderText(result.text);
        onNotify?.(
          `PDF-LV wurde gelesen: ${result.pageCount} Seite${result.pageCount === 1 ? "" : "n"}. Bitte Positionen prüfen.`,
        );
      } catch {
        onNotify?.("PDF-Datei konnte nicht gelesen werden.");
      }
      return;
    }

    if (
      lowerName.endsWith(".x83") ||
      lowerName.endsWith(".x84") ||
      lowerName.endsWith(".xml")
    ) {
      try {
        const { extractTenderTextFromGaebFile } =
          await import("@/domain/tenderGaebImport");
        const result = await extractTenderTextFromGaebFile(file);
        if (!result.text) {
          onNotify?.(
            result.warnings[0] ??
              "Aus der GAEB-Datei wurden keine Positionen erkannt.",
          );
          return;
        }
        setTenderText(result.text);
        onNotify?.(
          `GAEB-LV wurde gelesen: ${result.itemCount} Position${result.itemCount === 1 ? "" : "en"}. Bitte Positionen prüfen.`,
        );
      } catch {
        onNotify?.("GAEB-Datei konnte nicht gelesen werden.");
      }
      return;
    }

    if (
      lowerName.endsWith(".csv") ||
      lowerName.endsWith(".xlsx") ||
      lowerName.endsWith(".xls")
    ) {
      try {
        const { extractTenderTextFromTabularFile } =
          await import("@/domain/tenderTabularImport");
        const result = await extractTenderTextFromTabularFile(file, {
          profileId: tenderTabularProfileId,
          customProfiles: customTenderTabularProfiles,
        });
        if (!result.text) {
          onNotify?.(
            result.warnings[0] ??
              "Aus der Tabellen-Datei wurden keine Positionen erkannt.",
          );
          return;
        }
        setTenderText(result.text);
        const warningSuffix = result.warnings.length
          ? ` ${result.warnings.length} Hinweis${result.warnings.length === 1 ? "" : "e"} prüfen.`
          : " Bitte Positionen prüfen.";
        const profileSuffix =
          result.profileId &&
          result.profileId !== "standard" &&
          result.profileName
            ? ` mit Profil ${result.profileName}`
            : "";
        onNotify?.(
          `Tabellen-LV wurde gelesen: ${result.itemCount} Position${result.itemCount === 1 ? "" : "en"}${result.sheetName ? ` aus ${result.sheetName}` : ""}${profileSuffix}.${warningSuffix}`,
        );
      } catch {
        onNotify?.("Tabellen-Datei konnte nicht gelesen werden.");
      }
      return;
    }

    if (file.type.startsWith("text/") || lowerName.endsWith(".txt")) {
      try {
        const text = await file.text();
        setTenderText(text);
        onNotify?.("LV-Datei wurde geladen.");
      } catch {
        onNotify?.("LV-Datei konnte nicht gelesen werden.");
      }
      return;
    }

    onNotify?.("Diese LV-Dateiart wird noch nicht unterstützt.");
  };

  const entityListContent = (
    <EntityList
      title={title}
      entityKey={entityKey}
      items={filtered}
      statusOptions={statusOptions}
      onStatusChange={onStatusChange}
      onTitleChange={onTitleChange}
      onRelationChange={onRelationChange}
      onDelete={onDelete}
      onCreateInvoiceCorrection={onCreateInvoiceCorrection}
      onCreateInvoiceFromQuote={onCreateInvoiceFromQuote}
      onRecordInvoiceReminder={onRecordInvoiceReminder}
      onValidateInvoiceEInvoice={onValidateInvoiceEInvoice}
      onOpenInvoiceEInvoiceArtifact={onOpenInvoiceEInvoiceArtifact}
      onExport={exportable ? downloadBetaEntityExport : undefined}
      onDownloadPdf={
        entityKey === "quotes" || entityKey === "invoices"
          ? (nextEntityKey, item) =>
              downloadBetaEntityPdf(nextEntityKey, item, onNotify)
          : undefined
      }
      onPrint={
        printable
          ? (nextEntityKey, item) =>
              openBetaPrintPreview(nextEntityKey, item, onNotify)
          : undefined
      }
      onOpenDocument={onOpenDocument}
      onRelinkDocument={onRelinkDocument}
      projects={projects}
      customers={customers}
      invoices={invoices}
      emptyText={
        normalizedFilter
          ? `Keine passenden ${entityCopy.plural} gefunden.`
          : statusFilter
            ? `Keine ${entityCopy.plural} mit Status ${statusFilter} vorhanden.`
            : emptyText
      }
    />
  );

  return (
    <Page title={title} description={description}>
      <EntityWorkspaceToolbar
        title={title}
        placeholder={placeholder}
        addLabel={entityCopy.addLabel}
        draft={draft}
        filter={filter}
        statusFilter={statusFilter}
        sortMode={sortMode}
        statusOptions={statusOptions}
        resultLabel={resultLabel}
        hasActiveFilter={hasActiveFilter}
        onDraftChange={setDraft}
        onSubmitDraft={submitDraft}
        onFilterChange={setFilter}
        onStatusFilterChange={setStatusFilter}
        onSortModeChange={setSortMode}
        onClearFilters={() => {
          setFilter("");
          setStatusFilter("");
        }}
        onImportDocument={
          entityKey === "documents" ? onImportDocument : undefined
        }
        onLinkDocument={entityKey === "documents" ? onLinkDocument : undefined}
        canSubmit={!requiresCustomer || Boolean(creationCustomerId)}
        creationContext={requiresCustomer ? (
          <label className="grid gap-1 text-xs text-muted-foreground">
            Kunde aus den Firmendaten
            <select
              aria-label={`Kunde für ${entityKey === "invoices" ? "neue Rechnung" : entityKey === "projects" ? "neues Projekt" : "neues Angebot"} auswählen`}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
              value={creationCustomerId}
              onChange={(event) => setCreationCustomerId(event.target.value)}
            >
              <option value="">Aktiven Kunden auswählen…</option>
              {selectableCustomers.map((customer) => (
                <option key={customer.id} value={customer.id}>{customer.id} · {customer.title}</option>
              ))}
            </select>
            {!selectableCustomers.length ? <span>Kein aktiver Kunde vorhanden. Bitte zuerst unter „Kunden“ anlegen und prüfen.</span> : null}
          </label>
        ) : undefined}
      />
      {entityListContent}
      {moduleSummary}
      {entityKey === "quotes" ? (
        <Suspense
          fallback={
            <div className="h-24 animate-pulse rounded-md border bg-muted/30" />
          }
        >
          <CompanyArchiveImportPanel
            onNotify={onNotify}
            onApproveExperiences={onApproveCompanyArchiveExperiences}
            onReconcileExperiences={onReconcileCompanyArchiveExperiences}
          />
        </Suspense>
      ) : null}
      {entityKey === "quotes" && onCreateQuoteFromTenderText ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              Angebot aus LV vorbereiten
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              LV-Text einfügen, Positionen lokal erkennen und als prüfbaren
              Angebotsentwurf anlegen. Preise aus Erfahrungswerten werden nicht
              automatisch übernommen.
            </p>
          </CardHeader>
          <CardContent className="grid min-w-0 gap-3 p-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
            <input
              ref={tenderFileInputRef}
              aria-label="LV-Datei auswählen"
              className="hidden"
              type="file"
              accept=".txt,.csv,.xlsx,.xls,.pdf,.x83,.x84,.xml,text/plain,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/pdf,application/xml,text/xml"
              onChange={handleTenderFileChange}
            />
            <Textarea
              aria-label="LV-Text für Angebot einfügen"
              className="min-h-32"
              value={tenderText}
              placeholder="LV-Text mit Ordnungszahlen, Kurztexten, Mengen und Einheiten einfügen"
              onChange={(event) => {
                setTenderText(event.target.value);
                setTenderSourceFilename("");
                setTenderPreview(null);
                setTenderRecipeDrafts({});
                setTenderSuggestionAdoptions({});
                setTenderItemDrafts({});
                setTenderReviewDirty(false);
                setSelectedTenderOrdinals([]);
              }}
            />
            <div className="flex flex-col gap-2">
              <label className="grid gap-1 text-xs text-muted-foreground">
                Tabellenprofil für CSV, XLS und XLSX
                <select
                  aria-label="Tabellenprofil für LV-Import"
                  className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  value={tenderTabularProfileId}
                  onChange={(event) =>
                    setTenderTabularProfileId(event.target.value)
                  }
                >
                  <option value="auto">Automatisch erkennen</option>
                  {listTenderTabularProfiles(customTenderTabularProfiles).map(
                    (profile) => (
                      <option key={profile.id} value={profile.id}>
                        {profile.name}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <Button
                type="button"
                variant="outline"
                onClick={() => tenderFileInputRef.current?.click()}
              >
                LV-Datei auswählen
              </Button>
              <Button
                type="button"
                onClick={() => {
                  const preview = onPreviewQuoteFromTenderText?.(
                    tenderText,
                    tenderRecipes,
                    tenderLineItemCorrections,
                  );
                  setTenderPreview(preview ?? null);
                  if (preview) setTenderDraftsFromSession(preview);
                }}
                disabled={!tenderText.trim() || !onPreviewQuoteFromTenderText}
              >
                {tenderReviewDirty ? "Änderungen prüfen" : "LV prüfen"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (!tenderPreview) return;
                  onCreateQuoteFromTenderText(
                    tenderText,
                    tenderRecipes,
                    tenderLineItemCorrections,
                    Object.values(tenderSuggestionAdoptions),
                  );
                  setTenderText("");
                  setTenderSourceFilename("");
                  setTenderRecipeDrafts({});
                  setTenderSuggestionAdoptions({});
                  setTenderItemDrafts({});
                  setTenderReviewDirty(false);
                  setSelectedTenderOrdinals([]);
                  setTenderPreview(null);
                }}
                disabled={!tenderPreview || tenderReviewDirty}
              >
                Angebotsentwurf anlegen
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={!tenderPreview || tenderReviewDirty}
                onClick={() => {
                  if (!tenderPreview) return;
                  const payload = buildTenderReviewExport(tenderPreview, {
                    sourceFilename: tenderSourceFilename || undefined,
                  });
                  downloadJsonFile(
                    getTenderReviewFilenameStem(tenderPreview),
                    payload,
                  );
                  onNotify?.("LV-Prüfdatei wurde als JSON exportiert.");
                }}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                LV-Prüfung als JSON
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={!tenderPreview || tenderReviewDirty}
                onClick={() => {
                  if (!tenderPreview) return;
                  const payload = buildTenderReviewExport(tenderPreview, {
                    sourceFilename: tenderSourceFilename || undefined,
                  });
                  downloadCsvFile(
                    getTenderReviewFilenameStem(tenderPreview),
                    tenderReviewExportToCsv(payload),
                  );
                  onNotify?.("LV-Prüfdatei wurde als CSV exportiert.");
                }}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                LV-Prüfung als CSV
              </Button>
              <p className="max-w-64 text-xs text-muted-foreground">
                Bedarfspositionen und fehlende Kalkulationsansätze bleiben
                prüfpflichtig.
              </p>
              {tenderReviewDirty ? (
                <p className="max-w-64 text-xs font-medium text-amber-700">
                  Positions- und Kalkulationsänderungen müssen vor Export oder
                  Angebotsanlage erneut geprüft werden.
                </p>
              ) : null}
            </div>
            {tenderPreview ? (
              <div className="min-w-0 space-y-3 rounded-md border bg-background p-3 lg:col-span-full">
                <div className="grid gap-2 text-sm sm:grid-cols-4">
                  <div>
                    <p className="text-xs text-muted-foreground">LV</p>
                    <p className="font-medium">
                      {tenderPreview.parseResult.document.lvName ||
                        "Ohne LV-Name"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Projekt</p>
                    <p className="font-medium">
                      {tenderPreview.parseResult.document.projectName ||
                        "Nicht erkannt"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Positionen</p>
                    <p className="font-medium">
                      {tenderPreview.parseResult.document.items.length}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">
                      Entwurfssumme
                    </p>
                    <p className="font-medium">
                      {formatAmount(tenderPreview.quoteDraft.amount) ?? "–"}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Alle erkannten LV-Positionen sind prüfbar; die Tabelle bleibt
                  bei großen LVs scrollbar.
                </p>
                <Suspense
                  fallback={
                    <div
                      className="min-h-80 rounded-md border bg-muted/20"
                      aria-label="LV-Prüftabelle wird geladen"
                    />
                  }
                >
                  <TenderPositionWorkbench
                    tenderKey={tenderKey}
                    allItemCount={
                      tenderPreview.parseResult.document.items.length
                    }
                    items={filteredTenderItems}
                    suggestionsByOrdinal={tenderPreview.suggestionsByOrdinal}
                    warnings={tenderPreview.warnings}
                    itemDrafts={tenderItemDrafts}
                    recipeDrafts={tenderRecipeDrafts}
                    recipes={tenderRecipes}
                    templates={tenderRecipeTemplates}
                    planReviews={tenderPlanReviews}
                    planDocuments={tenderPlanDocuments}
                    planCalibrations={tenderPlanCalibrations}
                    reviewDirty={tenderReviewDirty}
                    automaticPlan={automaticTenderPlan}
                    onApplyAutomaticPlan={applyAutomaticTenderPlan}
                    query={tenderPositionQuery}
                    filter={tenderPositionFilter}
                    selectedOrdinals={selectedTenderOrdinals}
                    bulkTemplateId={bulkTenderTemplateId}
                    onQueryChange={setTenderPositionQuery}
                    onFilterChange={setTenderPositionFilter}
                    onResetFilters={() => {
                      setTenderPositionQuery("");
                      setTenderPositionFilter("all");
                    }}
                    onSelectVisible={selectVisibleTenderPositions}
                    onClearSelection={() => setSelectedTenderOrdinals([])}
                    onToggleSelection={toggleTenderSelection}
                    onBulkTemplateChange={setBulkTenderTemplateId}
                    onApplyBulkTemplate={applyBulkTenderTemplate}
                    onItemChange={updateTenderItemDraft}
                    onRecipeChange={updateTenderRecipeDraft}
                    onApplySuggestion={applyTenderRecipeSuggestion}
                    onSaveTemplate={onSaveTenderRecipeTemplate}
                    onSavePlanReview={onSaveTenderPlanReview}
                  />
                </Suspense>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
      {entityKey === "quotes" &&
      onUpdateTenderRecipeTemplate &&
      onDeleteTenderRecipeTemplate ? (
        <Suspense
          fallback={
            <div
              className="min-h-28 rounded-md border bg-card"
              aria-label="Kalkulationsvorlagen werden geladen"
            />
          }
        >
          <TenderTemplateManager
            templates={tenderRecipeTemplates}
            onUpdate={onUpdateTenderRecipeTemplate}
            onDelete={onDeleteTenderRecipeTemplate}
          />
        </Suspense>
      ) : null}
      {entityKey === "quotes" &&
      onSaveTenderTabularProfile &&
      onDeleteTenderTabularProfile ? (
        <Suspense
          fallback={
            <div
              className="min-h-28 rounded-md border bg-card"
              aria-label="Eigene Tabellenprofile werden geladen"
            />
          }
        >
          <TenderTabularProfileManager
            profiles={customTenderTabularProfiles}
            onSave={onSaveTenderTabularProfile}
            onDelete={onDeleteTenderTabularProfile}
          />
        </Suspense>
      ) : null}
      {entityKey === "quotes" ? (
        <Suspense
          fallback={
            <div
              className="min-h-56 rounded-md border bg-card"
              aria-label="Schnellkalkulation wird geladen"
            />
          }
        >
          <ExcelCalculationWorkbench
            onCreateQuoteDraft={onCreateQuoteFromExcelCalculation}
            calculationProfile={calculationProfile}
          />
        </Suspense>
      ) : null}
    </Page>
  );
}

function EntityList({
  title,
  entityKey,
  items,
  statusOptions,
  onStatusChange,
  onTitleChange,
  onRelationChange,
  onDelete,
  onCreateInvoiceCorrection,
  onCreateInvoiceFromQuote,
  onRecordInvoiceReminder,
  onValidateInvoiceEInvoice,
  onOpenInvoiceEInvoiceArtifact,
  onExport,
  onDownloadPdf,
  onPrint,
  onOpenDocument,
  onRelinkDocument,
  projects = [],
  customers = [],
  invoices = [],
  emptyText = "Noch keine Einträge vorhanden.",
}: {
  title: string;
  entityKey?: WorkspaceCollection;
  items: BetaEntity[];
  statusOptions?: readonly string[];
  onStatusChange?: (id: string, status: string) => void;
  onTitleChange?: (
    id: string,
    title: string,
    subtitle?: string,
    amount?: number | null,
    updates?: Partial<BetaEntity>,
  ) => void;
  onRelationChange?: (
    id: string,
    relation: "customerId" | "projectId",
    value: string,
  ) => void;
  onDelete?: (id: string) => void;
  onCreateInvoiceCorrection?: (id: string) => void;
  onCreateInvoiceFromQuote?: (id: string) => void;
  onRecordInvoiceReminder?: (id: string) => void;
  onValidateInvoiceEInvoice?: (id: string) => void;
  onOpenInvoiceEInvoiceArtifact?: (
    id: string,
    artifact: "xml" | "report" | "download-xml",
  ) => void;
  onExport?: (entityKey: WorkspaceCollection, item: BetaEntity) => void;
  onDownloadPdf?: (entityKey: "quotes" | "invoices", item: BetaEntity) => void;
  onPrint?: (entityKey: WorkspaceCollection, item: BetaEntity) => void;
  onOpenDocument?: (id: string) => void;
  onRelinkDocument?: (id: string) => void;
  projects?: BetaEntity[];
  customers?: BetaEntity[];
  invoices?: BetaEntity[];
  emptyText?: string;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [editingSubtitle, setEditingSubtitle] = useState("");
  const [editingAmount, setEditingAmount] = useState("");
  const [editingLineItemsText, setEditingLineItemsText] = useState("");
  const [editingAmountError, setEditingAmountError] = useState("");
  const [editingCustomerFields, setEditingCustomerFields] = useState({
    customerEmail: "",
    customerPhone: "",
    customerStreet: "",
    customerPostalCode: "",
    customerCity: "",
    customerCountryCode: "",
  });
  const [editingInvoiceFields, setEditingInvoiceFields] = useState({
    supplierName: "",
    supplierStreet: "",
    supplierPostalCode: "",
    supplierCity: "",
    supplierCountryCode: "",
    supplierTaxId: "",
    supplierPhone: "",
    supplierElectronicAddress: "",
    supplierElectronicAddressScheme: "",
    recipientName: "",
    recipientStreet: "",
    recipientPostalCode: "",
    recipientCity: "",
    recipientCountryCode: "",
    recipientElectronicAddress: "",
    recipientElectronicAddressScheme: "",
    recipientTaxId: "",
    buyerReference: "",
    invoiceNumber: "",
    quoteValidUntil: "",
    issueDate: "",
    serviceDate: "",
    dueDate: "",
    paymentTermsDays: "14",
    discountPercent: "0",
    discountDays: "0",
    serviceDescription: "",
    taxRate: "19",
    reductionNote: "",
    taxExemptionNote: "",
    reverseChargeNote: "",
    reverseCharge13b: "",
    reverseChargeEvidence: "",
  });
  const [editingInvoiceError, setEditingInvoiceError] = useState("");
  const amountErrorId = editingId ? `${editingId}-amount-error` : undefined;
  const invoiceErrorId = editingId ? `${editingId}-invoice-error` : undefined;
  const canEditAmount =
    entityKey === "projects" ||
    entityKey === "quotes" ||
    entityKey === "invoices";
  const canEditCustomerDetails = entityKey === "customers";
  const canEditQuoteDetails = entityKey === "quotes";
  const canEditInvoiceDetails = entityKey === "invoices";

  const startEditing = (item: BetaEntity) => {
    setEditingId(item.id);
    setEditingTitle(item.title);
    setEditingSubtitle(item.subtitle);
    setEditingAmount(
      typeof item.amount === "number" ? String(item.amount) : "",
    );
    setEditingLineItemsText(
      serializeCommercialLineItems(getCommercialLineItems(item)),
    );
    setEditingAmountError("");
    setEditingInvoiceError("");
    setEditingCustomerFields({
      customerEmail: item.customerEmail ?? item.subtitle ?? "",
      customerPhone: item.customerPhone ?? "",
      customerStreet: item.customerPostalAddress?.street ?? "",
      customerPostalCode: item.customerPostalAddress?.postalCode ?? "",
      customerCity: item.customerPostalAddress?.city ?? "",
      customerCountryCode: item.customerPostalAddress?.countryCode ?? "",
    });
    setEditingInvoiceFields({
      supplierName: item.supplierName ?? "",
      supplierStreet: item.supplierPostalAddress?.street ?? "",
      supplierPostalCode: item.supplierPostalAddress?.postalCode ?? "",
      supplierCity: item.supplierPostalAddress?.city ?? "",
      supplierCountryCode: item.supplierPostalAddress?.countryCode ?? "",
      supplierTaxId: item.supplierTaxId ?? "",
      supplierPhone: item.supplierPhone ?? "",
      supplierElectronicAddress: item.supplierElectronicAddress ?? "",
      supplierElectronicAddressScheme:
        item.supplierElectronicAddressScheme ?? "",
      recipientName: item.recipientName ?? "",
      recipientStreet: item.recipientPostalAddress?.street ?? "",
      recipientPostalCode: item.recipientPostalAddress?.postalCode ?? "",
      recipientCity: item.recipientPostalAddress?.city ?? "",
      recipientCountryCode: item.recipientPostalAddress?.countryCode ?? "",
      recipientElectronicAddress: item.recipientElectronicAddress ?? "",
      recipientElectronicAddressScheme:
        item.recipientElectronicAddressScheme ?? "",
      recipientTaxId: item.recipientTaxId ?? "",
      buyerReference: item.buyerReference ?? "",
      invoiceNumber: item.invoiceNumber || item.id,
      quoteValidUntil: item.quoteValidUntil || addDaysToIsoDate(item.date, 30),
      issueDate: item.date,
      serviceDate: item.serviceDate || item.date,
      dueDate: item.dueDate || addDaysToIsoDate(item.date, 14),
      paymentTermsDays:
        typeof item.paymentTermsDays === "number"
          ? String(item.paymentTermsDays)
          : "14",
      discountPercent:
        typeof item.discountPercent === "number"
          ? String(item.discountPercent)
          : "0",
      discountDays:
        typeof item.discountDays === "number" ? String(item.discountDays) : "0",
      serviceDescription: item.serviceDescription || item.subtitle,
      taxRate: typeof item.taxRate === "number" ? String(item.taxRate) : "19",
      reductionNote: item.reductionNote ?? "",
      taxExemptionNote: item.taxExemptionNote ?? "",
      reverseChargeNote: item.reverseChargeNote ?? "",
      reverseCharge13b: item.reverseChargeConfirmation ? "yes" : "",
      reverseChargeEvidence: item.reverseChargeConfirmation?.evidence ?? "",
    });
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditingTitle("");
    setEditingSubtitle("");
    setEditingAmount("");
    setEditingLineItemsText("");
    setEditingAmountError("");
    setEditingInvoiceError("");
    setEditingCustomerFields({
      customerEmail: "",
      customerPhone: "",
      customerStreet: "",
      customerPostalCode: "",
      customerCity: "",
      customerCountryCode: "",
    });
    setEditingInvoiceFields({
      supplierName: "",
      supplierStreet: "",
      supplierPostalCode: "",
      supplierCity: "",
      supplierCountryCode: "",
      supplierTaxId: "",
      supplierPhone: "",
      supplierElectronicAddress: "",
      supplierElectronicAddressScheme: "",
      recipientName: "",
      recipientStreet: "",
      recipientPostalCode: "",
      recipientCity: "",
      recipientCountryCode: "",
      recipientElectronicAddress: "",
      recipientElectronicAddressScheme: "",
      recipientTaxId: "",
      buyerReference: "",
      invoiceNumber: "",
      quoteValidUntil: "",
      issueDate: "",
      serviceDate: "",
      dueDate: "",
      paymentTermsDays: "14",
      discountPercent: "0",
      discountDays: "0",
      serviceDescription: "",
      taxRate: "19",
      reductionNote: "",
      taxExemptionNote: "",
      reverseChargeNote: "",
      reverseCharge13b: "",
      reverseChargeEvidence: "",
    });
  };

  const saveEditing = (item: BetaEntity) => {
    const parsedAmount = parseLocalAmountInput(editingAmount);
    const parsedLineItems =
      entityKey === "quotes" || entityKey === "invoices"
        ? parseCommercialLineItemsText(editingLineItemsText)
        : { items: [], errors: [] };
    const hasEditedLineItems = editingLineItemsText.trim().length > 0;
    if (hasEditedLineItems && parsedLineItems.errors.length > 0) {
      setEditingAmountError(parsedLineItems.errors[0]);
      return;
    }
    const computedLineItemsAmount = hasEditedLineItems
      ? getCommercialLineItemsNetAmount({
          lineItems: parsedLineItems.items,
        } as BetaEntity)
      : null;
    const lineItemsChanged =
      hasEditedLineItems &&
      JSON.stringify(parsedLineItems.items) !==
        JSON.stringify(getCommercialLineItems(item));
    if (
      canEditAmount &&
      entityKey === "invoices" &&
      editingAmount.trim().startsWith("-")
    ) {
      setEditingAmountError(
        "Negative Rechnungsbeträge bitte über Gutschrift anlegen erfassen.",
      );
      return;
    }
    if (canEditAmount && !parsedAmount.ok) {
      setEditingAmountError(
        "Bitte einen gültigen Betrag eingeben, zum Beispiel 123.456,78.",
      );
      return;
    }
    const applyReverseCharge = canEditInvoiceDetails && editingInvoiceFields.reverseCharge13b === "yes";
    const parsedTaxRate = parseLocalAmountInput(applyReverseCharge ? "0" : editingInvoiceFields.taxRate);
    if (
      canEditInvoiceDetails &&
      (!parsedTaxRate.ok ||
        parsedTaxRate.value === null ||
        parsedTaxRate.value > 100)
    ) {
      setEditingInvoiceError(
        "Bitte einen gültigen Steuersatz zwischen 0 und 100 eingeben.",
      );
      return;
    }
    const parsedPaymentTermsDays = parseLocalAmountInput(
      editingInvoiceFields.paymentTermsDays,
    );
    const parsedDiscountPercent = parseLocalAmountInput(
      editingInvoiceFields.discountPercent,
    );
    const parsedDiscountDays = parseLocalAmountInput(
      editingInvoiceFields.discountDays,
    );
    if (
      canEditInvoiceDetails &&
      (!parsedPaymentTermsDays.ok ||
        parsedPaymentTermsDays.value === null ||
        parsedPaymentTermsDays.value > MAX_PAYMENT_TERMS_DAYS ||
        !parsedDiscountPercent.ok ||
        parsedDiscountPercent.value === null ||
        parsedDiscountPercent.value > MAX_DISCOUNT_PERCENT ||
        !parsedDiscountDays.ok ||
        parsedDiscountDays.value === null ||
        parsedDiscountDays.value > MAX_DISCOUNT_DAYS)
    ) {
      setEditingInvoiceError(
        "Bitte Zahlungsziel, Rabatt und Skontofrist korrekt eingeben. Zahlungsziel und Skontofrist dürfen maximal 365 Tage betragen.",
      );
      return;
    }
    if (
      canEditQuoteDetails &&
      (!editingInvoiceFields.quoteValidUntil.trim() ||
        !parsedPaymentTermsDays.ok ||
        parsedPaymentTermsDays.value === null ||
        parsedPaymentTermsDays.value > MAX_PAYMENT_TERMS_DAYS ||
        !parsedDiscountPercent.ok ||
        parsedDiscountPercent.value === null ||
        parsedDiscountPercent.value > MAX_DISCOUNT_PERCENT)
    ) {
      setEditingInvoiceError(
        "Bitte Angebotsgültigkeit, Zahlungsziel und Rabatt korrekt eingeben. Zahlungsziel darf maximal 365 Tage betragen.",
      );
      return;
    }
    if (
      canEditQuoteDetails &&
      isIsoDateBefore(editingInvoiceFields.quoteValidUntil.trim(), item.date)
    ) {
      setEditingInvoiceError(
        "Angebotsgültigkeit darf nicht vor dem Angebotsdatum liegen.",
      );
      return;
    }
    const paymentTermsDays = parsedPaymentTermsDays.ok
      ? Math.min(
          MAX_PAYMENT_TERMS_DAYS,
          Math.max(0, Math.round(parsedPaymentTermsDays.value ?? 0)),
        )
      : 0;
    const discountPercent = parsedDiscountPercent.ok
      ? Math.min(
          MAX_DISCOUNT_PERCENT,
          Math.max(0, parsedDiscountPercent.value ?? 0),
        )
      : 0;
    const discountDays = parsedDiscountDays.ok
      ? Math.min(
          MAX_DISCOUNT_DAYS,
          Math.max(0, Math.round(parsedDiscountDays.value ?? 0)),
        )
      : 0;
    if (
      canEditInvoiceDetails &&
      isIsoDateBefore(
        editingInvoiceFields.dueDate.trim(),
        editingInvoiceFields.issueDate.trim(),
      )
    ) {
      setEditingInvoiceError(
        "Fälligkeitsdatum darf nicht vor dem Ausstellungsdatum liegen.",
      );
      return;
    }
    if (
      canEditInvoiceDetails &&
      discountDays > 0 &&
      discountDays > paymentTermsDays
    ) {
      setEditingInvoiceError(
        "Skontofrist darf nicht länger als das Zahlungsziel sein.",
      );
      return;
    }
    const supplierPostalAddress = normalizeOptionalPostalAddress({
      street: editingInvoiceFields.supplierStreet,
      postalCode: editingInvoiceFields.supplierPostalCode,
      city: editingInvoiceFields.supplierCity,
      countryCode: editingInvoiceFields.supplierCountryCode,
    });
    const recipientPostalAddress = normalizeOptionalPostalAddress({
      street: editingInvoiceFields.recipientStreet,
      postalCode: editingInvoiceFields.recipientPostalCode,
      city: editingInvoiceFields.recipientCity,
      countryCode: editingInvoiceFields.recipientCountryCode,
    });
    const customerPostalAddress = normalizeOptionalPostalAddress({
      street: editingCustomerFields.customerStreet,
      postalCode: editingCustomerFields.customerPostalCode,
      city: editingCustomerFields.customerCity,
      countryCode: editingCustomerFields.customerCountryCode,
    });
    const supplierVat = germanVatIdentifier(editingInvoiceFields.supplierTaxId);
    const recipientVat = germanVatIdentifier(editingInvoiceFields.recipientTaxId);
    const reverseChargeEvidence = editingInvoiceFields.reverseChargeEvidence.trim();
    const reverseChargeConfirmation = applyReverseCharge ? normalizeReverseChargeConfirmation({
      evidence: reverseChargeEvidence,
      confirmedAt: item.reverseChargeConfirmation?.evidence === reverseChargeEvidence &&
        item.supplierTaxId === supplierVat && item.recipientTaxId === recipientVat
        ? item.reverseChargeConfirmation.confirmedAt : new Date().toISOString(),
    }) : undefined;
    const invoiceUpdates = canEditInvoiceDetails
      ? {
          supplierName: editingInvoiceFields.supplierName.trim(),
          supplierAddress:
            formatPostalAddress(supplierPostalAddress) ||
            item.supplierAddress?.trim() ||
            "",
          supplierPostalAddress,
          supplierTaxId: (applyReverseCharge ? supplierVat : undefined) ?? editingInvoiceFields.supplierTaxId.trim(),
          supplierPhone: editingInvoiceFields.supplierPhone.trim(),
          supplierElectronicAddress:
            editingInvoiceFields.supplierElectronicAddress.trim(),
          supplierElectronicAddressScheme:
            editingInvoiceFields.supplierElectronicAddressScheme.trim(),
          recipientName: editingInvoiceFields.recipientName.trim(),
          recipientAddress:
            formatPostalAddress(recipientPostalAddress) ||
            item.recipientAddress?.trim() ||
            "",
          recipientPostalAddress,
          recipientElectronicAddress:
            editingInvoiceFields.recipientElectronicAddress.trim(),
          recipientElectronicAddressScheme:
            editingInvoiceFields.recipientElectronicAddressScheme.trim(),
          recipientTaxId: recipientVat ?? editingInvoiceFields.recipientTaxId.trim(),
          buyerReference: editingInvoiceFields.buyerReference.trim(),
          invoiceNumber: editingInvoiceFields.invoiceNumber.trim() || item.id,
          date: editingInvoiceFields.issueDate.trim(),
          serviceDate: editingInvoiceFields.serviceDate.trim(),
          dueDate: editingInvoiceFields.dueDate.trim(),
          paymentTermsDays,
          discountPercent,
          discountDays,
          serviceDescription: editingInvoiceFields.serviceDescription.trim(),
          taxRate: parsedTaxRate.ok ? (parsedTaxRate.value ?? 19) : 19,
          reductionNote: editingInvoiceFields.reductionNote.trim(),
          taxExemptionNote: editingInvoiceFields.taxExemptionNote.trim(),
          reverseChargeNote: applyReverseCharge ? reverseChargeNotice : editingInvoiceFields.reverseChargeNote.trim(),
          reverseChargeConfirmation,
        }
      : undefined;
    const quoteUpdates = canEditQuoteDetails
      ? {
          quoteValidUntil: editingInvoiceFields.quoteValidUntil.trim(),
          paymentTermsDays,
          discountPercent,
        }
      : undefined;
    const customerUpdates = canEditCustomerDetails
      ? {
          customerEmail: editingCustomerFields.customerEmail.trim(),
          customerPhone: editingCustomerFields.customerPhone.trim(),
          customerAddress:
            formatPostalAddress(customerPostalAddress) ||
            item.customerAddress?.trim() ||
            "",
          customerPostalAddress,
        }
      : undefined;
    const entityUpdates = invoiceUpdates ?? quoteUpdates ?? customerUpdates;
    const commercialUpdates =
      entityKey === "quotes" || entityKey === "invoices"
        ? {
            ...entityUpdates,
            lineItems: hasEditedLineItems ? parsedLineItems.items : undefined,
            ...(entityKey === "quotes" && lineItemsChanged
              ? {
                  tenderCalculationSnapshot: undefined,
                  tenderSuggestionAdoptions: undefined,
                }
              : {}),
          }
        : entityUpdates;
    if (invoiceUpdates) {
      const reverseIssue = applyReverseCharge ? localReverseChargeIssue(invoiceUpdates) : undefined;
      if (reverseIssue) {
        setEditingInvoiceError(reverseIssue);
        return;
      }
      const duplicateInvoice = findDuplicateInvoiceNumber(
        items,
        invoiceUpdates.invoiceNumber,
        item.id,
      );
      if (duplicateInvoice) {
        setEditingInvoiceError(
          `Diese Rechnungsnummer ist bereits bei ${duplicateInvoice.title} vergeben.`,
        );
        return;
      }
      const requiredStatus = getInvoiceRequiredFieldStatus({
        ...item,
        ...invoiceUpdates,
        title: editingTitle.trim(),
        subtitle: editingSubtitle.trim(),
        amount:
          computedLineItemsAmount ??
          (canEditAmount && parsedAmount.ok
            ? (parsedAmount.value ?? undefined)
            : item.amount),
        lineItems: hasEditedLineItems ? parsedLineItems.items : item.lineItems,
      });
      if (!requiredStatus.complete) {
        setEditingInvoiceError(
          `Fehlende Pflichtangaben: ${requiredStatus.missing.join(", ")}.`,
        );
        return;
      }
    }

    onTitleChange?.(
      item.id,
      editingTitle,
      editingSubtitle,
      computedLineItemsAmount ??
        (canEditAmount && parsedAmount.ok ? parsedAmount.value : undefined),
      commercialUpdates,
    );
    cancelEditing();
  };
  const updateEditingInvoiceField = (
    field: keyof typeof editingInvoiceFields,
    value: string,
  ) => {
    setEditingInvoiceFields((current) => {
      const next = {
        ...current,
        [field]: value,
      };
      if (field === "reverseCharge13b" && value === "" && current.reverseChargeNote === reverseChargeNotice) {
        next.reverseChargeNote = "";
        if (current.taxRate === "0") next.taxRate = String(readBillingProfile().defaultTaxRate);
      }
      if (field === "paymentTermsDays") {
        const parsedDays = parseLocalAmountInput(value);
        if (parsedDays.ok && parsedDays.value !== null) {
          next.dueDate = addDaysToIsoDate(
            current.issueDate || new Date().toISOString().slice(0, 10),
            Math.min(
              MAX_PAYMENT_TERMS_DAYS,
              Math.max(0, Math.round(parsedDays.value)),
            ),
          );
        }
      }
      if (field === "issueDate") {
        const parsedDays = parseLocalAmountInput(current.paymentTermsDays);
        if (value && parsedDays.ok && parsedDays.value !== null) {
          next.dueDate = addDaysToIsoDate(
            value,
            Math.min(
              MAX_PAYMENT_TERMS_DAYS,
              Math.max(0, Math.round(parsedDays.value)),
            ),
          );
        }
      }
      return next;
    });
    setEditingInvoiceError("");
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {items.length === 0 ? (
          <div className="rounded-md border border-dashed p-6 text-sm text-muted-foreground">
            {emptyText}
          </div>
        ) : (
          items.map((item) => {
            const canUseDocumentFileActions =
              entityKey === "documents" &&
              (item.documentSource === "imported" ||
                item.documentSource === "linked");
            const invoiceFinalized =
              entityKey === "invoices" && isFinalizedInvoice(item);
            const invoiceCorrection =
              entityKey === "invoices" && isCorrectionInvoice(item);
            const invoiceOverdue =
              entityKey === "invoices" && isInvoiceOverdue(item);
            const hasInvoiceCorrection =
              entityKey === "invoices" &&
              items.some(
                (candidate) => candidate.correctionOfInvoiceId === item.id,
              );
            const hasInvoiceFromQuote =
              entityKey === "quotes" &&
              invoices.some((invoice) => invoice.quoteId === item.id);
            const contextLabel = getEntityContextLabel(
              item,
              projects,
              customers,
            );

            return (
              <div
                key={item.id}
                aria-label={`Eintrag ${item.title}`}
                className="grid gap-4 rounded-md border bg-background p-4 lg:grid-cols-[minmax(260px,1fr)_auto] lg:items-start"
              >
                <div className="min-w-0">
                  {editingId === item.id ? (
                    <div className="grid min-w-0 gap-4">
                      <EntityBasicEditFields
                        itemTitle={item.title}
                        title={editingTitle}
                        subtitle={editingSubtitle}
                        amount={editingAmount}
                        amountError={editingAmountError}
                        amountErrorId={amountErrorId}
                        lineItemsText={editingLineItemsText}
                        canEditAmount={canEditAmount}
                        canEditLineItems={
                          canEditQuoteDetails || canEditInvoiceDetails
                        }
                        onTitleChange={setEditingTitle}
                        onSubtitleChange={setEditingSubtitle}
                        onAmountChange={(value) => {
                          setEditingAmount(value);
                          setEditingAmountError("");
                        }}
                        onLineItemsChange={(value) => {
                          setEditingLineItemsText(value);
                          setEditingAmountError("");
                        }}
                        onSave={() => saveEditing(item)}
                        onCancel={cancelEditing}
                      />
                      {canEditCustomerDetails ? (
                        <CustomerEditFields
                          values={editingCustomerFields}
                          onChange={(field, value) =>
                            setEditingCustomerFields((current) => ({
                              ...current,
                              [field]: value,
                            }))
                          }
                        />
                      ) : null}
                      {canEditQuoteDetails ? (
                        <QuoteConditionsEditFields
                          values={editingInvoiceFields}
                          error={editingInvoiceError}
                          errorId={invoiceErrorId}
                          onChange={updateEditingInvoiceField}
                        />
                      ) : null}
                      {canEditInvoiceDetails ? (
                        <Suspense
                          fallback={
                            <div className="h-48 rounded-md border bg-muted/20 lg:col-span-full" />
                          }
                        >
                          <InvoiceRequiredEditFields
                            values={editingInvoiceFields}
                            error={editingInvoiceError}
                            errorId={invoiceErrorId}
                            onChange={updateEditingInvoiceField}
                          />
                        </Suspense>
                      ) : null}
                    </div>
                  ) : null}
                  <EntityItemHeader
                    item={item}
                    contextLabel={contextLabel}
                    showTitle={editingId !== item.id}
                  />
                  {entityKey === "customers" ? (
                    <CustomerContactPreview customer={item} />
                  ) : null}
                  {entityKey === "quotes" ? (
                    <>
                      <Suspense
                        fallback={
                          <div className="mt-2 h-12 rounded-md border bg-muted/20" />
                        }
                      >
                        <QuoteConditionsPreview
                          item={item}
                          conditionWarnings={getQuoteConditionWarnings(item)}
                          formatAmount={formatAmount}
                        />
                      </Suspense>
                      {item.tenderCalculationSnapshot ? (
                        <Suspense
                          fallback={
                            <div className="mt-3 h-9 rounded-md border bg-muted/20" />
                          }
                        >
                          <QuoteCalculationSnapshotPreview
                            snapshot={item.tenderCalculationSnapshot}
                          />
                        </Suspense>
                      ) : null}
                      {item.tenderSuggestionAdoptions?.length ? (
                        <details className="mt-3 rounded-md border bg-muted/20 px-3 py-2 text-xs">
                          <summary className="cursor-pointer font-medium">
                            Kalkulationsherkunft für{" "}
                            {item.tenderSuggestionAdoptions.length} übernommenen
                            Erfahrungswert
                            {item.tenderSuggestionAdoptions.length === 1
                              ? ""
                              : "e"}
                          </summary>
                          <ul className="mt-2 space-y-1 text-muted-foreground">
                            {item.tenderSuggestionAdoptions.map((adoption) => (
                              <li
                                key={`${adoption.lineItemOrdinal}-${adoption.sourceRecordId}`}
                              >
                                OZ {adoption.lineItemOrdinal}:{" "}
                                {formatAmount(adoption.suggestedUnitPrice)} ·{" "}
                                {adoption.origin === "company-archive"
                                  ? "Firmenarchiv"
                                  : "Kalkulation"}
                                {adoption.sourceProjectName
                                  ? ` · ${adoption.sourceProjectName}`
                                  : ""}
                                {` · freigegeben ${new Intl.DateTimeFormat("de-DE").format(new Date(adoption.sourceAcceptedAt))}`}
                              </li>
                            ))}
                          </ul>
                        </details>
                      ) : null}
                    </>
                  ) : null}
                  {entityKey === "invoices" ? (
                    <Suspense
                      fallback={
                        <div className="mt-2 h-16 rounded-md border bg-muted/20" />
                      }
                    >
                      <InvoiceConditionsPreview
                        item={item}
                        finalized={invoiceFinalized}
                        correction={invoiceCorrection}
                        conditionWarnings={getInvoiceConditionWarnings(item)}
                        requiredFieldStatus={getInvoiceRequiredFieldStatus(
                          item,
                        )}
                        eInvoiceReadiness={
                          getInvoiceExportDetails(item).eInvoiceReadiness
                        }
                        discountDueDate={getInvoiceDiscountDueDate(item)}
                        overdue={invoiceOverdue}
                        formatAmount={formatAmount}
                      />
                    </Suspense>
                  ) : null}
                  {entityKey === "documents" ? (
                    <DocumentFileBadges
                      document={item}
                      fileSizeLabel={formatFileSize(item.fileSize)}
                    />
                  ) : null}
                </div>
                <Suspense
                  fallback={
                    <div
                      className="h-20 min-w-56 rounded-md border bg-muted/20"
                      aria-label="Aktionen werden geladen"
                    />
                  }
                >
                  <EntityItemControls
                    item={item}
                    amountLabel={formatAmount(
                      getEntityDisplayAmount(entityKey, item),
                    )}
                    statusOptions={
                      entityKey && onStatusChange ? statusOptions : undefined
                    }
                    customers={
                      entityKey &&
                      onRelationChange &&
                      entityKey !== "customers" &&
                      !invoiceFinalized
                        ? customers
                        : []
                    }
                    projects={
                      entityKey &&
                      onRelationChange &&
                      entityKey !== "projects" &&
                      entityKey !== "customers" &&
                      !invoiceFinalized
                        ? projects
                        : []
                    }
                    onStatusChange={
                      entityKey && onStatusChange
                        ? (status) => onStatusChange(item.id, status)
                        : undefined
                    }
                    onCustomerChange={
                      entityKey &&
                      onRelationChange &&
                      entityKey !== "customers" &&
                      !invoiceFinalized
                        ? (customerId) =>
                            onRelationChange(item.id, "customerId", customerId)
                        : undefined
                    }
                    onProjectChange={
                      entityKey &&
                      onRelationChange &&
                      entityKey !== "projects" &&
                      entityKey !== "customers" &&
                      !invoiceFinalized
                        ? (projectId) =>
                            onRelationChange(item.id, "projectId", projectId)
                        : undefined
                    }
                    onEdit={
                      entityKey && onTitleChange && !invoiceFinalized
                        ? () => startEditing(item)
                        : undefined
                    }
                    onExport={
                      entityKey && onExport
                        ? () => onExport(entityKey, item)
                        : undefined
                    }
                    onDownloadPdf={
                      (entityKey === "quotes" || entityKey === "invoices") &&
                      onDownloadPdf &&
                      (entityKey !== "invoices" ||
                        getFinalInvoiceOutputBlockReason(item) === null)
                        ? () => onDownloadPdf(entityKey, item)
                        : undefined
                    }
                    onValidateEInvoice={
                      entityKey === "invoices" &&
                      invoiceFinalized &&
                      !item.eInvoiceEvidence?.accepted &&
                      onValidateInvoiceEInvoice
                        ? () => onValidateInvoiceEInvoice(item.id)
                        : undefined
                    }
                    onOpenEInvoiceXml={
                      item.eInvoiceEvidence?.accepted &&
                      onOpenInvoiceEInvoiceArtifact
                        ? () => onOpenInvoiceEInvoiceArtifact(item.id, "xml")
                        : undefined
                    }
                    onDownloadEInvoiceXml={
                      entityKey === "invoices" && item.eInvoiceEvidence?.accepted &&
                      window.desktop?.readFile && onOpenInvoiceEInvoiceArtifact
                        ? () => onOpenInvoiceEInvoiceArtifact(item.id, "download-xml")
                        : undefined
                    }
                    onOpenEInvoiceReport={
                      item.eInvoiceEvidence?.accepted &&
                      onOpenInvoiceEInvoiceArtifact
                        ? () => onOpenInvoiceEInvoiceArtifact(item.id, "report")
                        : undefined
                    }
                    onPrint={
                      entityKey && onPrint
                        ? () => onPrint(entityKey, item)
                        : undefined
                    }
                    onCreateInvoice={
                      entityKey === "quotes" &&
                      item.status === "Angenommen" &&
                      !hasInvoiceFromQuote &&
                      onCreateInvoiceFromQuote
                        ? () => onCreateInvoiceFromQuote(item.id)
                        : undefined
                    }
                    onCreateCorrection={
                      invoiceFinalized &&
                      !invoiceCorrection &&
                      !hasInvoiceCorrection &&
                      onCreateInvoiceCorrection
                        ? () => onCreateInvoiceCorrection(item.id)
                        : undefined
                    }
                    onRecordReminder={
                      entityKey === "invoices" &&
                      invoiceOverdue &&
                      !invoiceCorrection &&
                      onRecordInvoiceReminder
                        ? () => onRecordInvoiceReminder(item.id)
                        : undefined
                    }
                    onOpenDocument={
                      canUseDocumentFileActions && onOpenDocument
                        ? () => onOpenDocument(item.id)
                        : undefined
                    }
                    onRelinkDocument={
                      canUseDocumentFileActions && onRelinkDocument
                        ? () => onRelinkDocument(item.id)
                        : undefined
                    }
                    onDelete={
                      entityKey && onDelete && !invoiceFinalized
                        ? () => onDelete(item.id)
                        : undefined
                    }
                  />
                </Suspense>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}

function SettingsPage({
  eInvoiceValidatorState,
}: {
  eInvoiceValidatorState: EInvoiceValidatorState;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const capabilities = getAppCapabilities("desktop-beta");
  const canCheckDesktopUpdates = capabilities.canCheckDesktopUpdates;
  const [message, setMessage] = useState("");
  const [backupWarnings, setBackupWarnings] = useState<string[]>(() =>
    readPendingBackupWarnings(),
  );
  const replaceBackupWarnings = (warnings: string[]) => {
    setBackupWarnings(warnings);
    savePendingBackupWarnings(warnings);
  };
  const [updateStatus, setUpdateStatus] = useState(() =>
    canCheckDesktopUpdates
      ? "Noch nicht geprüft."
      : "Update-Checks sind nur in der Desktop-App verfügbar.",
  );
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [printSettings, setPrintSettings] = useState<PrintSettings>(() =>
    readPrintSettings(),
  );
  const [billingProfile, setBillingProfile] = useState<BillingProfile>(() =>
    readBillingProfile(),
  );
  useEffect(() => {
    const refreshProfile = () => { setPrintSettings(readPrintSettings()); setBillingProfile(readBillingProfile()); };
    window.addEventListener('bauplan:organization-profile-updated', refreshProfile);
    return () => window.removeEventListener('bauplan:organization-profile-updated', refreshProfile);
  }, []);
  const [calculationProfile, setCalculationProfile] =
    useState<CalculationProfile>(() => readCalculationProfile());
  const [bankTransactions, setBankTransactions] = useState<BankTransaction[]>(
    () => readBankTransactionsIntegrity().transactions,
  );
  const bankAuditMutationActiveRef = useRef(false);
  const organizationPatchRef = useRef<Partial<OrganizationProfile>>({});
  const organizationPatchTimerRef = useRef<number | null>(null);
  const scheduleOrganizationProfilePatch = (patch: Partial<OrganizationProfile>) => {
    if (getEnvVar("VITE_USE_API", "false") !== "true") return;
    organizationPatchRef.current = { ...organizationPatchRef.current, ...patch };
    if (organizationPatchTimerRef.current !== null) window.clearTimeout(organizationPatchTimerRef.current);
    organizationPatchTimerRef.current = window.setTimeout(() => {
      const pending = organizationPatchRef.current;
      organizationPatchRef.current = {};
      organizationPatchTimerRef.current = null;
      void organizationProfileApi.update(pending).then(applyOrganizationProfile).then(() => setMessage("Firmendaten wurden zentral für alle Geräte gespeichert.")).catch(() => setMessage("Lokal gespeichert; die zentrale Synchronisierung ist momentan nicht erreichbar."));
    }, 800);
  };
  useEffect(() => () => {
    if (organizationPatchTimerRef.current !== null) window.clearTimeout(organizationPatchTimerRef.current);
  }, []);

  const saveBankTransactionsWithAudit = async (
    nextTransactions: BankTransaction[],
    mutations: BetaAuditMutation[],
  ) => {
    const bankIntegrity = readBankTransactionsIntegrity();
    if (!bankIntegrity.valid) {
      setMessage(
        "Der lokale Bankumsatzspeicher ist beschädigt oder unvollständig. Die Änderung wurde blockiert. Bitte Supportbericht herunterladen und den Support kontaktieren.",
      );
      return false;
    }
    if (!mutations.length) {
      try {
        saveBankTransactions(nextTransactions);
        setBankTransactions(nextTransactions);
        return true;
      } catch {
        setMessage(
          "Die lokalen Bankumsätze konnten nicht gespeichert werden. Bitte Speicherplatz prüfen und eine Datensicherung erstellen.",
        );
        return false;
      }
    }

    const auditIntegrity = readAuditJournalIntegrity();
    if (!auditIntegrity.valid) {
      setMessage(
        "Das lokale Audit-Journal ist beschädigt oder unvollständig. Die Bankumsatz-Änderung wurde blockiert. Bitte Supportbericht herunterladen und den Support kontaktieren.",
      );
      return false;
    }
    const previousJournal = auditIntegrity.entries;
    const previousAnchor = createAuditAnchorSnapshot(previousJournal);
    const desktop = window.desktop;
    if (bankAuditMutationActiveRef.current) {
      setMessage(
        "Eine Bankumsatz-Zuordnung wird bereits sicher gespeichert. Bitte warten Sie einen Moment.",
      );
      return false;
    }
    bankAuditMutationActiveRef.current = true;
    if (desktop?.inspectAuditAnchor && desktop.initializeAuditAnchor) {
      try {
        let currentAnchor = await desktop.inspectAuditAnchor(previousAnchor);
        if (currentAnchor.ok && currentAnchor.status === "uninitialized") {
          currentAnchor = await desktop.initializeAuditAnchor(previousAnchor);
        }
        if (
          !currentAnchor.ok ||
          !["match", "initialized"].includes(currentAnchor.status ?? "")
        ) {
          setMessage(
            "Der geschützte Rechnungs-Prüfpunkt passt nicht zum Audit-Journal. Die Bankumsatz-Änderung wurde blockiert.",
          );
          bankAuditMutationActiveRef.current = false;
          return false;
        }
      } catch {
        setMessage(
          "Der geschützte Rechnungs-Prüfpunkt ist nicht verfügbar. Die Bankumsatz-Änderung wurde blockiert.",
        );
        bankAuditMutationActiveRef.current = false;
        return false;
      }
    }
    let nextJournal = previousJournal;
    try {
      for (const mutation of mutations) {
        const signedEntry = createSignedAuditEntry(
          mutation.action,
          mutation.item,
          mutation.details ?? {},
          nextJournal[0]?.entryHash,
        );
        nextJournal = [signedEntry, ...nextJournal];
      }
      saveAuditJournal(nextJournal);
    } catch {
      setMessage(
        "Das lokale Audit-Journal konnte nicht gespeichert werden. Die Bankumsatz-Änderung wurde nicht übernommen.",
      );
      bankAuditMutationActiveRef.current = false;
      return false;
    }

    try {
      saveBankTransactions(nextTransactions);
      if (desktop?.advanceAuditAnchor) {
        const nextAnchor = createAuditAnchorSnapshot(nextJournal);
        let advanced = false;
        try {
          const result = await desktop.advanceAuditAnchor(
            previousAnchor,
            nextAnchor,
          );
          advanced = result.ok && result.status === "advanced";
          if (!advanced && desktop.inspectAuditAnchor) {
            const verification = await desktop.inspectAuditAnchor(nextAnchor);
            advanced = verification.ok && verification.status === "match";
          }
        } catch {
          advanced = false;
        }
        if (!advanced) {
          saveBankTransactions(bankIntegrity.transactions);
          saveAuditJournal(previousJournal);
          setMessage(
            "Der geschützte Rechnungs-Prüfpunkt konnte nicht fortgeschrieben werden. Die Bankumsatz-Änderung wurde zurückgesetzt.",
          );
          bankAuditMutationActiveRef.current = false;
          return false;
        }
      }
      setBankTransactions(nextTransactions);
      bankAuditMutationActiveRef.current = false;
      return true;
    } catch {
      try {
        saveAuditJournal(previousJournal);
      } catch {
        setMessage(
          "Audit-Journal und Bankumsätze konnten nach dem Speicherfehler nicht sicher zurückgesetzt werden. Bitte keine weiteren Zuordnungen vornehmen und den Supportbericht herunterladen.",
        );
        bankAuditMutationActiveRef.current = false;
        return false;
      }
      setMessage(
        "Die lokalen Bankumsätze konnten nicht gespeichert werden. Die Audit-Änderung wurde zurückgesetzt.",
      );
      bankAuditMutationActiveRef.current = false;
      return false;
    }
  };

  const getBankTransactionInvoiceOptions = (transaction: BankTransaction) => {
    const store = readBetaStore();
    return store.invoices.filter((invoice) => {
      if (
        transaction.amount <= 0 ||
        invoice.status === "Gutschrift" ||
        invoice.correctionOfInvoiceId
      ) {
        return false;
      }
      const grossAmount =
        getInvoiceAmounts(invoice).grossAmount ?? invoice.amount;
      const amountMatches =
        typeof grossAmount === "number" &&
        grossAmount > 0 &&
        Math.abs(transaction.amount - grossAmount) < 0.01;
      return amountMatches || invoice.id === transaction.matchedInvoiceId;
    });
  };

  const updateBankTransactionMatch = async (
    transactionId: string,
    invoiceId: string,
  ) => {
    const normalizedInvoiceId = invoiceId.trim() || undefined;
    const transaction = bankTransactions.find(
      (item) => item.id === transactionId,
    );
    if (!transaction) return;

    const store = readBetaStore();
    if (normalizedInvoiceId) {
      const targetInvoice = store.invoices.find(
        (invoice) => invoice.id === normalizedInvoiceId,
      );
      const grossAmount =
        targetInvoice &&
        (getInvoiceAmounts(targetInvoice).grossAmount ?? targetInvoice.amount);
      const amountMatches =
        transaction.amount > 0 &&
        typeof grossAmount === "number" &&
        grossAmount > 0 &&
        Math.abs(transaction.amount - grossAmount) < 0.01;
      if (
        !targetInvoice ||
        targetInvoice.status === "Gutschrift" ||
        targetInvoice.correctionOfInvoiceId ||
        !amountMatches
      ) {
        setMessage(
          "Bankumsatz konnte keiner passenden Rechnung zugeordnet werden.",
        );
        return;
      }
    }

    const nextTransactions = bankTransactions.map((item) =>
      item.id === transactionId
        ? {
            ...item,
            matchedInvoiceId: normalizedInvoiceId,
            matchedBy: normalizedInvoiceId ? ("manual" as const) : undefined,
            matchRule: undefined,
          }
        : item,
    );
    const auditMutations: BetaAuditMutation[] = [];
    if (
      transaction.matchedInvoiceId &&
      transaction.matchedInvoiceId !== normalizedInvoiceId
    ) {
      const previousInvoice = store.invoices.find(
        (invoice) => invoice.id === transaction.matchedInvoiceId,
      );
      if (previousInvoice) {
        auditMutations.push({
          action: "invoice.bank_match_removed",
          item: previousInvoice,
          details: {
            bankTransactionFingerprint: transaction.fingerprint,
            previousAssignment: transaction.matchedBy,
          },
        });
      }
    }
    if (
      normalizedInvoiceId &&
      (transaction.matchedInvoiceId !== normalizedInvoiceId ||
        transaction.matchedBy !== "manual")
    ) {
      const targetInvoice = store.invoices.find(
        (invoice) => invoice.id === normalizedInvoiceId,
      );
      if (targetInvoice) {
        auditMutations.push({
          action: "invoice.bank_match_assigned",
          item: targetInvoice,
          details: {
            bankTransactionFingerprint: transaction.fingerprint,
            assignment: "manual",
          },
        });
      }
    }
    if (!(await saveBankTransactionsWithAudit(nextTransactions, auditMutations))) {
      return;
    }
    setMessage(
      normalizedInvoiceId
        ? "Bankumsatz wurde lokal einer Rechnung zugeordnet."
        : "Bankumsatz-Zuordnung wurde entfernt.",
    );
  };

  const importBankFile = async (file: File) => {
    if (!/\.(csv|xml)$/i.test(file.name)) {
      setMessage(
        "Bitte eine CSV- oder CAMT.053-XML-Datei für den lokalen Bankimport auswählen.",
      );
      return;
    }

    try {
      const result = parseBankImport(await file.text(), file.name);
      if (!result.transactions.length) {
        setMessage(
          result.warnings.length
            ? `Keine EUR-Bankumsätze importiert. ${result.warnings.join(" ")}`
            : "Die Bankumsatzdatei enthält keine lesbaren Bankumsätze.",
        );
        return;
      }
      const store = readBetaStore();
      const matched = result.transactions.map((transaction) => {
        const match = findAutomaticBankMatch(
          transaction,
          store.invoices,
          store.customers,
        );
        return {
          ...transaction,
          matchedInvoiceId: match?.invoice.id,
          matchedBy: match ? ("auto" as const) : undefined,
          matchRule: match?.rule,
        };
      });
      const merged = mergeBankTransactions(matched, bankTransactions);
      const importedTransactions = merged.transactions.slice(
        0,
        merged.importedCount,
      );
      const auditMutations = importedTransactions.flatMap((transaction) => {
        if (!transaction.matchedInvoiceId) return [];
        const invoice = store.invoices.find(
          (item) => item.id === transaction.matchedInvoiceId,
        );
        if (!invoice) return [];
        return [
          {
            action: "invoice.bank_match_assigned" as const,
            item: invoice,
            details: {
              bankTransactionFingerprint: transaction.fingerprint,
              assignment: "automatic",
              matchRule: transaction.matchRule,
            },
          },
        ];
      });
      if (!(await saveBankTransactionsWithAudit(merged.transactions, auditMutations))) {
        return;
      }
      setMessage(
        `Bankumsätze lokal importiert: ${merged.importedCount}, davon ${
          importedTransactions.filter((item) => item.matchedInvoiceId).length
        } zugeordnet.${
          merged.duplicateCount
            ? ` ${merged.duplicateCount} bereits vorhandene Umsätze wurden übersprungen.`
            : ""
        }${
          merged.truncatedCount
            ? ` ${merged.truncatedCount} weitere Umsätze wurden wegen des lokalen Limits nicht gespeichert.`
            : ""
        }${result.warnings.length ? ` ${result.warnings.join(" ")}` : ""}`,
      );
    } catch {
      setMessage(
        "Die Bankumsatzdatei konnte nicht sicher gelesen werden. Bitte CSV oder CAMT.053 XML prüfen.",
      );
    }
  };

  const deleteImportedDocumentPaths = async (paths: string[]) => {
    const uniquePaths = [...new Set(paths.filter(Boolean))];
    if (!uniquePaths.length) return [] as string[];

    const deleteImportedFile = window.desktop?.deleteImportedFile;
    if (!deleteImportedFile) {
      return [
        `${uniquePaths.length} lokale Dokumentkopie${uniquePaths.length === 1 ? "" : "n"} konnte${uniquePaths.length === 1 ? "" : "n"} in dieser Umgebung nicht entfernt werden.`,
      ];
    }

    const warnings: string[] = [];
    for (const targetPath of uniquePaths) {
      try {
        const result = await deleteImportedFile(targetPath);
        if (result.ok) continue;
      } catch {
        // The warning below keeps IPC failures inside the restore/reset flow.
      }
      warnings.push(
        `${getFileNameFromPath(targetPath)}: lokale Dokumentkopie konnte nicht entfernt werden.`,
      );
    }
    return warnings;
  };

  const getEInvoiceArtifactPaths = (invoices: BetaEntity[]) =>
    invoices.flatMap((invoice) => {
      const evidence = invoice.eInvoiceEvidence;
      return evidence
        ? [
            evidence.invoiceXmlPath,
            evidence.reportXmlPath,
            evidence.reportHtmlPath,
          ]
        : [];
    });

  const deleteEInvoiceArtifactPaths = cleanupDesktopEInvoiceArtifacts;

  const saveBackup = async () => {
    try {
      const backup = await buildBetaBackup();
      downloadJsonFile("bauplan-buddy-beta-backup", backup);
      const backupWarnings = [
        ...backup.documentFileWarnings,
        ...backup.eInvoiceFileWarnings,
      ];
      replaceBackupWarnings(backupWarnings);
      setMessage(
        backupWarnings.length
          ? `Datensicherung wurde mit ${backupWarnings.length} Dateihinweisen erstellt.`
          : "Datensicherung wurde inklusive verfügbarer Dokument- und E-Rechnungsdateien erstellt.",
      );
    } catch (error) {
      replaceBackupWarnings([]);
      setMessage(
        error instanceof Error &&
          error.message === "invalid_local_audit_journal"
          ? "Datensicherung wurde blockiert, weil das lokale Audit-Journal beschädigt oder unvollständig ist. Bitte Supportbericht herunterladen und den Support kontaktieren."
          : error instanceof Error &&
              error.message === "invalid_local_invoice_audit_consistency"
            ? "Datensicherung wurde blockiert, weil finalisierte Rechnungen und Audit-Nachweise nicht vollständig zusammenpassen. Bitte Supportbericht herunterladen und den Support kontaktieren."
          : error instanceof Error &&
              error.message === "invalid_local_bank_transactions"
            ? "Datensicherung wurde blockiert, weil der lokale Bankumsatzspeicher beschädigt oder unvollständig ist. Bitte Supportbericht herunterladen und den Support kontaktieren."
            : error instanceof Error &&
                error.message === "invalid_protected_audit_anchor"
              ? "Datensicherung wurde blockiert, weil der geschützte Rechnungs-Prüfpunkt nicht zum lokalen Audit-Journal passt oder nicht verfügbar ist. Bitte Supportbericht herunterladen und den Support kontaktieren."
            : "Datensicherung konnte nicht erstellt werden.",
      );
    }
  };

  const importBackup = async (file: File) => {
    const previousStore = readBetaStore();
    const previousAuditIntegrity = readAuditJournalIntegrity();
    const previousImportedPaths = previousStore.documents
      .filter(
        (item) =>
          item.documentSource === "imported" && Boolean(item.documentPath),
      )
      .map((item) => item.documentPath as string);
    const previousEInvoicePaths = getEInvoiceArtifactPaths(
      previousStore.invoices,
    );
    let restoredDocumentPaths: string[] = [];
    let restoredEInvoicePaths: string[] = [];
    let anchorReplacement:
      | {
          previous: DesktopAuditAnchorSnapshot;
          next: DesktopAuditAnchorSnapshot;
        }
      | undefined;
    let anchorRecoveryApplied = false;
    let anchorRollbackFailed = false;
    try {
      if (!previousAuditIntegrity.valid) {
        throw new Error("invalid_local_audit_journal");
      }
      const {
        companyArchiveReviewStorageKey,
        legacyCompanyArchiveReviewStorageKey,
        normalizeCompanyArchiveLearningReviewList,
        replaceCompanyArchiveLearningReviews,
      } = await import("@/domain/companyArchiveReviewRepository");
      const raw = await file.text();
      const parsed = JSON.parse(raw);
      assertSupportedBetaBackupPayload(parsed);
      const backupAuditIntegrity = inspectAuditJournal(
        parsed.auditJournal === undefined ? [] : parsed.auditJournal,
      );
      if (!backupAuditIntegrity.valid) {
        throw new Error("invalid_backup_audit_journal");
      }
      const backupBankIntegrity = inspectBankTransactions(
        parsed.bankTransactions === undefined ? [] : parsed.bankTransactions,
      );
      if (!backupBankIntegrity.valid) {
        throw new Error("invalid_backup_bank_transactions");
      }
      const backupCompanyArchiveReviews =
        parsed.companyArchiveReviews === undefined
          ? []
          : normalizeCompanyArchiveLearningReviewList(
              parsed.companyArchiveReviews,
            );
      if (!backupCompanyArchiveReviews) {
        throw new Error("invalid_backup_company_archive_reviews");
      }
      const activeArchiveExperienceIds = backupCompanyArchiveReviews.flatMap(
        (review) =>
          review.analysis?.approvedExperiences.map(
            (experience) => experience.id,
          ) ?? [],
      );
      const normalizedStore = normalizeBetaStore(parsed.store);
      const reconciledStore = {
        ...normalizedStore,
        tenderExperiences: reconcileCompanyArchiveExperienceRecords(
          normalizedStore.tenderExperiences,
          activeArchiveExperienceIds,
        ),
      };
      const backupInvoiceAuditConsistency = inspectInvoiceAuditConsistency(
        reconciledStore.invoices,
        backupAuditIntegrity.entries,
      );
      if (!backupInvoiceAuditConsistency.valid) {
        throw new Error("invalid_backup_invoice_audit_consistency");
      }
      const confirmed = window.confirm(
        "Datensicherung einspielen? Aktuelle lokale Daten werden durch die Sicherung ersetzt.",
      );
      if (!confirmed) {
        replaceBackupWarnings([]);
        setMessage("Datensicherung wurde nicht eingespielt.");
        return;
      }
      const { restoreDocumentBackupFiles } =
        await import("@/domain/documentBackup");
      const capabilities = getAppCapabilities("desktop-beta");
      const documentRestoreResult = await restoreDocumentBackupFiles(
        reconciledStore.documents,
        Array.isArray(parsed.documentFiles) ? parsed.documentFiles : [],
        capabilities.canWriteLocalFiles && window.desktop?.writeFile
          ? (filename, dataBase64) =>
              window.desktop!.writeFile(filename, dataBase64)
          : undefined,
        MAX_BACKUP_DOCUMENT_BYTES,
      );
      restoredDocumentPaths = documentRestoreResult.documents
        .filter((item) => {
          if (item.documentSource !== "imported" || !item.documentPath) {
            return false;
          }
          const beforeRestore = reconciledStore.documents.find(
            (candidate) => candidate.id === item.id,
          );
          return beforeRestore?.documentPath !== item.documentPath;
        })
        .map((item) => item.documentPath as string);
      const restoredStore = {
        ...reconciledStore,
        documents: documentRestoreResult.documents,
      };
      const { restoreEInvoiceBackupArtifacts } =
        await import("@/domain/eInvoiceBackup");
      const eInvoiceRestoreResult = await restoreEInvoiceBackupArtifacts(
        restoredStore.invoices,
        Array.isArray(parsed.eInvoiceFiles) ? parsed.eInvoiceFiles : [],
        capabilities.canWriteLocalFiles && window.desktop?.writeFile
          ? (filename, dataBase64) =>
              window.desktop!.writeFile(filename, dataBase64)
          : undefined,
        MAX_BACKUP_DOCUMENT_BYTES,
      );
      const nextStore = {
        ...restoredStore,
        invoices: eInvoiceRestoreResult.invoices,
      };
      restoredEInvoicePaths = eInvoiceRestoreResult.writtenPaths;
      const persistedImportedPaths = new Set(
        nextStore.documents
          .filter(
            (item) =>
              item.documentSource === "imported" && Boolean(item.documentPath),
          )
          .map((item) => item.documentPath as string),
      );
      const persistedEInvoicePaths = new Set(
        getEInvoiceArtifactPaths(nextStore.invoices),
      );
      const nextPrintSettings = parsed.printSettings
        ? normalizePrintSettings(parsed.printSettings)
        : undefined;
      const nextBillingProfile = parsed.billingProfile
        ? normalizeBillingProfile(parsed.billingProfile)
        : undefined;
      const nextCalculationProfile = normalizeCalculationProfile(
        parsed.calculationProfile ?? defaultCalculationProfile,
      );

      const desktop = window.desktop;
      if (
        desktop?.inspectAuditAnchor &&
        desktop.initializeAuditAnchor &&
        desktop.replaceAuditAnchorForRestore
      ) {
        const previousAnchor = createAuditAnchorSnapshot(
          previousAuditIntegrity.entries,
        );
        const nextAnchor = createAuditAnchorSnapshot(
          backupAuditIntegrity.entries,
        );
        let currentAnchor = await desktop.inspectAuditAnchor(previousAnchor);
        if (currentAnchor.ok && currentAnchor.status === "uninitialized") {
          currentAnchor = await desktop.initializeAuditAnchor(previousAnchor);
        }
        if (!currentAnchor.ok) {
          throw new Error("protected_audit_anchor_mismatch");
        }
        if (["match", "initialized"].includes(currentAnchor.status ?? "")) {
          const replaced = await desktop.replaceAuditAnchorForRestore(
            previousAnchor,
            nextAnchor,
          );
          if (!replaced.ok || replaced.status !== "replaced") {
            throw new Error("protected_audit_anchor_replace_failed");
          }
          anchorReplacement = { previous: previousAnchor, next: nextAnchor };
        } else if (
          currentAnchor.status === "mismatch" &&
          desktop.recoverAuditAnchorForRestore
        ) {
          const recoverConfirmed = window.confirm(
            "Der geschützte Rechnungs-Prüfpunkt stimmt nicht mit den aktuellen lokalen Daten überein. Nur fortfahren, wenn diese Sicherung aus einer vertrauenswürdigen Bauplan-Buddy-Installation stammt. Sicherung zur Wiederherstellung verwenden?",
          );
          if (!recoverConfirmed) {
            throw new Error("protected_audit_anchor_recovery_cancelled");
          }
          const recovered = await desktop.recoverAuditAnchorForRestore(
            previousAnchor,
            nextAnchor,
          );
          if (!recovered.ok || recovered.status !== "recovered") {
            throw new Error("protected_audit_anchor_recovery_failed");
          }
          anchorRecoveryApplied = true;
        } else {
          throw new Error("protected_audit_anchor_mismatch");
        }
      }

      commitLocalStorageTransaction(
        localStorage,
        [
          STORE_KEY,
          companyArchiveReviewStorageKey,
          legacyCompanyArchiveReviewStorageKey,
          NUMBERING_KEY,
          PRINT_SETTINGS_KEY,
          BILLING_PROFILE_KEY,
          CALCULATION_PROFILE_KEY,
          AUDIT_JOURNAL_KEY,
          BANK_TRANSACTIONS_KEY,
        ],
        () => {
          getBetaWorkspaceRepository().write(nextStore);
          replaceCompanyArchiveLearningReviews(
            localStorage,
            backupCompanyArchiveReviews,
          );
          saveNumberingState(
            normalizeNumberingState(parsed.numbering, nextStore),
          );
          if (nextPrintSettings) savePrintSettings(nextPrintSettings);
          if (nextBillingProfile) saveBillingProfile(nextBillingProfile);
          saveCalculationProfile(nextCalculationProfile);
          saveAuditJournal(backupAuditIntegrity.entries);
          saveBankTransactions(backupBankIntegrity.transactions);
        },
      );

      if (nextPrintSettings) setPrintSettings(nextPrintSettings);
      if (nextBillingProfile) setBillingProfile(nextBillingProfile);
      setCalculationProfile(nextCalculationProfile);
      const replacedDocumentWarnings = await deleteImportedDocumentPaths(
        previousImportedPaths.filter(
          (targetPath) => !persistedImportedPaths.has(targetPath),
        ),
      );
      const replacedEInvoiceWarnings = await deleteEInvoiceArtifactPaths([
        ...previousEInvoicePaths.filter(
          (targetPath) => !persistedEInvoicePaths.has(targetPath),
        ),
        ...restoredEInvoicePaths.filter(
          (targetPath) => !persistedEInvoicePaths.has(targetPath),
        ),
      ]);
      const restoreWarnings = [
        ...documentRestoreResult.documentFileWarnings,
        ...eInvoiceRestoreResult.warnings,
        ...replacedDocumentWarnings,
        ...replacedEInvoiceWarnings,
      ];
      replaceBackupWarnings(restoreWarnings);
      setMessage(
        restoreWarnings.length
          ? `Datensicherung wurde mit ${restoreWarnings.length} Dateihinweisen eingespielt. Die Ansicht wird neu geladen.`
          : "Datensicherung wurde eingespielt. Die Ansicht wird neu geladen.",
      );
      window.location.reload();
    } catch (error) {
      if (anchorReplacement && window.desktop?.replaceAuditAnchorForRestore) {
        try {
          const rollback = await window.desktop.replaceAuditAnchorForRestore(
            anchorReplacement.next,
            anchorReplacement.previous,
          );
          anchorRollbackFailed = !rollback.ok || rollback.status !== "replaced";
        } catch {
          anchorRollbackFailed = true;
        }
      }
      const rollbackFailed =
        anchorRollbackFailed ||
        (error instanceof LocalStorageTransactionError &&
          error.phase === "rollback");
      const cleanupWarnings = rollbackFailed
        ? []
        : [
            ...(await deleteImportedDocumentPaths(restoredDocumentPaths)),
            ...(await deleteEInvoiceArtifactPaths(restoredEInvoicePaths)),
          ];
      replaceBackupWarnings([]);
      const failureMessage = anchorRecoveryApplied
        ? "Die lokalen Daten konnten nach der Prüfpunkt-Wiederherstellung nicht vollständig geschrieben werden. Der geschützte Prüfpunkt bleibt gesperrt. Bitte dieselbe vertrauenswürdige Sicherung erneut einspielen oder den Support kontaktieren."
        : rollbackFailed
        ? "Die Datensicherung konnte nicht sicher zurückgerollt werden. Bitte keine weiteren Änderungen vornehmen, Supportbericht herunterladen und den Support kontaktieren."
        : error instanceof Error &&
            error.message === "protected_audit_anchor_recovery_cancelled"
          ? "Die Prüfpunkt-Wiederherstellung wurde abgebrochen. Lokale Daten wurden nicht ersetzt."
        : error instanceof Error &&
            (error.message === "protected_audit_anchor_mismatch" ||
              error.message === "protected_audit_anchor_replace_failed" ||
              error.message === "protected_audit_anchor_recovery_failed" ||
              error.message === "invalid_local_audit_journal")
          ? "Die Datensicherung wurde blockiert, weil der geschützte Rechnungs-Prüfpunkt oder das lokale Audit-Journal nicht sicher bestätigt werden konnte."
        : error instanceof Error &&
            error.message === UNSUPPORTED_BACKUP_SCHEMA_ERROR
          ? "Diese Datensicherung stammt aus einer neueren Version und kann mit dieser App nicht sicher eingespielt werden."
          : error instanceof Error &&
              error.message === "invalid_backup_audit_journal"
            ? "Diese Datensicherung enthält ein beschädigtes oder unvollständiges Audit-Journal und wurde nicht eingespielt."
            : error instanceof Error &&
                error.message === "invalid_backup_invoice_audit_consistency"
              ? "Diese Datensicherung enthält finalisierte Rechnungen ohne vollständig passende Audit-Nachweise und wurde nicht eingespielt."
            : error instanceof Error &&
                error.message === "invalid_backup_bank_transactions"
              ? "Diese Datensicherung enthält beschädigte, doppelte oder nicht unterstützte Bankumsätze und wurde nicht eingespielt."
              : error instanceof Error &&
                  error.message === "invalid_backup_company_archive_reviews"
                ? "Diese Datensicherung enthält ungültige oder unvollständige Lernprüfungen und wurde nicht eingespielt."
                : "Die Datei konnte nicht als Datensicherung gelesen werden.";
      setMessage(
        cleanupWarnings.length
          ? `${failureMessage} ${cleanupWarnings.length} Dateihinweis${cleanupWarnings.length === 1 ? "" : "e"} wurde${cleanupWarnings.length === 1 ? "" : "n"} protokolliert.`
          : failureMessage,
      );
    }
  };

  const resetData = async () => {
    const confirmed = window.confirm(
      "Lokale Daten wirklich zurücksetzen? Vorhandene Projekte, Kunden, Angebote, Rechnungen, Termine und Dokumenteinträge werden durch Beispieldaten ersetzt.",
    );
    if (!confirmed) return;

    const currentStore = readBetaStore();
    const importedPaths = currentStore.documents
      .filter(
        (item) =>
          item.documentSource === "imported" && Boolean(item.documentPath),
      )
      .map((item) => item.documentPath as string);
    const eInvoicePaths = getEInvoiceArtifactPaths(currentStore.invoices);
    const currentAuditIntegrity = readAuditJournalIntegrity();
    let anchorReplaced = false;
    let previousAnchor: DesktopAuditAnchorSnapshot | undefined;
    const emptyAnchor = createAuditAnchorSnapshot([]);

    try {
      if (!currentAuditIntegrity.valid) {
        throw new Error("invalid_local_audit_journal");
      }
      const desktop = window.desktop;
      if (
        desktop?.inspectAuditAnchor &&
        desktop.initializeAuditAnchor &&
        desktop.replaceAuditAnchorForRestore
      ) {
        previousAnchor = createAuditAnchorSnapshot(currentAuditIntegrity.entries);
        let currentAnchor = await desktop.inspectAuditAnchor(previousAnchor);
        if (currentAnchor.ok && currentAnchor.status === "uninitialized") {
          currentAnchor = await desktop.initializeAuditAnchor(previousAnchor);
        }
        if (
          !currentAnchor.ok ||
          !["match", "initialized"].includes(currentAnchor.status ?? "")
        ) {
          throw new Error("protected_audit_anchor_mismatch");
        }
        const replaced = await desktop.replaceAuditAnchorForRestore(
          previousAnchor,
          emptyAnchor,
        );
        if (!replaced.ok || replaced.status !== "replaced") {
          throw new Error("protected_audit_anchor_replace_failed");
        }
        anchorReplaced = true;
      }
      const {
        companyArchiveReviewStorageKey,
        legacyCompanyArchiveReviewStorageKey,
        replaceCompanyArchiveLearningReviews,
      } = await import("@/domain/companyArchiveReviewRepository");
      commitLocalStorageTransaction(
        localStorage,
        [
          STORE_KEY,
          companyArchiveReviewStorageKey,
          legacyCompanyArchiveReviewStorageKey,
          NUMBERING_KEY,
          AUDIT_JOURNAL_KEY,
          BANK_TRANSACTIONS_KEY,
        ],
        () => {
          getBetaWorkspaceRepository().write(defaultStore);
          replaceCompanyArchiveLearningReviews(localStorage, []);
          saveNumberingState(normalizeNumberingState({}, defaultStore));
          saveAuditJournal([]);
          saveBankTransactions([]);
        },
      );
      const cleanupWarnings = [
        ...(await deleteImportedDocumentPaths(importedPaths)),
        ...(await deleteEInvoiceArtifactPaths(eInvoicePaths)),
      ];
      replaceBackupWarnings(cleanupWarnings);
      window.location.reload();
    } catch (error) {
      let anchorRollbackFailed = false;
      if (
        anchorReplaced &&
        previousAnchor &&
        window.desktop?.replaceAuditAnchorForRestore
      ) {
        try {
          const rollback = await window.desktop.replaceAuditAnchorForRestore(
            emptyAnchor,
            previousAnchor,
          );
          anchorRollbackFailed = !rollback.ok || rollback.status !== "replaced";
        } catch {
          anchorRollbackFailed = true;
        }
      }
      setMessage(
        anchorRollbackFailed ||
          (error instanceof LocalStorageTransactionError &&
            error.phase === "rollback")
          ? "Die lokalen Daten konnten nicht sicher zurückgerollt werden. Bitte keine weiteren Änderungen vornehmen, Supportbericht herunterladen und den Support kontaktieren."
          : error instanceof Error &&
              (error.message === "protected_audit_anchor_mismatch" ||
                error.message === "protected_audit_anchor_replace_failed" ||
                error.message === "invalid_local_audit_journal")
            ? "Die lokalen Daten wurden nicht zurückgesetzt, weil der geschützte Rechnungs-Prüfpunkt nicht sicher bestätigt werden konnte."
          : "Die lokalen Daten konnten nicht vollständig zurückgesetzt werden. Der vorherige Stand wurde wiederhergestellt. Bitte Speicherplatz prüfen und eine Datensicherung erstellen.",
      );
    }
  };

  const updateBillingProfile = (next: BillingProfile) => {
    const normalized = normalizeBillingProfile(next);
    setBillingProfile(normalized);
    saveBillingProfile(normalized);
    replaceBackupWarnings([]);
    setMessage("Rechnungsdaten wurden lokal gespeichert.");
    scheduleOrganizationProfilePatch({
      name: normalized.supplierName,
      legalName: normalized.supplierName,
      street: normalized.supplierPostalAddress.street,
      postalCode: normalized.supplierPostalAddress.postalCode,
      city: normalized.supplierPostalAddress.city,
      countryCode: normalized.supplierPostalAddress.countryCode,
      taxNumber: normalized.supplierTaxId || null,
      phone: normalized.supplierPhone || null,
      email: normalized.supplierElectronicAddress || null,
      eInvoiceAddress: normalized.supplierElectronicAddress || null,
      eInvoiceAddressScheme: normalized.supplierElectronicAddressScheme || null,
      bankName: normalized.bankName || null,
      iban: normalized.iban || null,
      bic: normalized.bic || null,
      defaultTaxRate: normalized.defaultTaxRate,
      defaultPaymentTermsDays: normalized.defaultPaymentTermsDays,
    });
  };

  const updateBillingProfileNumber = (
    key: "defaultTaxRate" | "defaultPaymentTermsDays",
    value: string,
  ) => {
    if (!value.trim()) return;
    const parsed = Number(value.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed < 0) return;
    updateBillingProfile({
      ...billingProfile,
      [key]:
        key === "defaultPaymentTermsDays"
          ? Math.round(Math.min(parsed, MAX_PAYMENT_TERMS_DAYS))
          : Math.round(Math.min(parsed, MAX_DISCOUNT_PERCENT) * 100) / 100,
    });
  };

  const resetBillingProfile = () => {
    const confirmed = window.confirm(
      "Rechnungsdaten wirklich zurücksetzen? Neue Rechnungen nutzen danach wieder die Standardwerte.",
    );
    if (!confirmed) return;

    updateBillingProfile(defaultBillingProfile);
    setMessage("Rechnungsdaten wurden auf Standardwerte zurückgesetzt.");
  };

  const updateCalculationProfileNumber = (
    key: keyof CalculationProfile,
    value: string,
  ) => {
    if (!value.trim()) return;
    const nextProfile = normalizeCalculationProfile({
      ...calculationProfile,
      [key]: value,
    });
    setCalculationProfile(nextProfile);
    saveCalculationProfile(nextProfile);
    replaceBackupWarnings([]);
    setMessage("Kalkulationsstammdaten wurden lokal gespeichert.");
  };

  const resetCalculationProfile = () => {
    const confirmed = window.confirm(
      "Kalkulationsstammdaten wirklich zurücksetzen? Neue Excel-Kalkulationen werden danach wieder ohne Firmenwerte vorbereitet.",
    );
    if (!confirmed) return;

    setCalculationProfile(defaultCalculationProfile);
    saveCalculationProfile(defaultCalculationProfile);
    setMessage("Kalkulationsstammdaten wurden zurückgesetzt.");
  };

  const updatePrintSettings = (next: PrintSettings) => {
    setPrintSettings(next);
    savePrintSettings(next);
    replaceBackupWarnings([]);
    setMessage("Drucklayout wurde lokal gespeichert.");
    scheduleOrganizationProfilePatch({ logoUrl: next.logoDataUrl || null, documentFooter: next.footer || null, defaultDocumentOrientation: next.orientation });
  };

  const resetPrintSettings = () => {
    const confirmed = window.confirm(
      "Drucklayout wirklich zurücksetzen? Logo, Briefkopf, Brieffuß, Papierformat, Ausrichtung und Ränder werden auf Standardwerte gesetzt.",
    );
    if (!confirmed) return;

    updatePrintSettings(defaultPrintSettings);
    setMessage("Drucklayout wurde auf Standardwerte zurückgesetzt.");
  };

  const importPrintLogo = async (file: File) => {
    if (!PRINT_LOGO_MIME_TYPES.includes(file.type)) {
      setMessage("Bitte ein Logo als PNG, JPG oder WebP auswählen.");
      return;
    }
    if (file.size > MAX_PRINT_LOGO_BYTES) {
      setMessage("Das Logo darf maximal 1 MB groß sein.");
      return;
    }

    try {
      const logoDataUrl = await readLogoFileAsDataUrl(file);
      updatePrintSettings({
        ...printSettings,
        logoDataUrl,
        logoName: file.name,
        logoSize: "medium",
        logoPlacement: "beside",
      });
      setMessage("Logo wurde lokal im Drucklayout gespeichert.");
    } catch {
      setMessage("Das Logo konnte nicht gelesen werden.");
    }
  };

  const removePrintLogo = () => {
    updatePrintSettings({
      ...printSettings,
      logoDataUrl: "",
      logoName: "",
      logoSize: "medium",
      logoPlacement: "beside",
    });
    setMessage("Logo wurde aus dem Drucklayout entfernt.");
  };

  const checkDesktopUpdates = async () => {
    if (
      !capabilities.canCheckDesktopUpdates ||
      !window.desktop?.checkForUpdates
    ) {
      setUpdateStatus("Update-Checks sind nur in der Desktop-App verfügbar.");
      return;
    }

    setIsCheckingUpdate(true);
    setUpdateStatus("Suche nach Updates...");

    try {
      const result = await window.desktop.checkForUpdates();
      if (result.ok) {
        setUpdateStatus("Update-Check wurde gestartet.");
      } else if (result.reason === "dev_mode") {
        setUpdateStatus("Update-Checks sind im Entwicklungsmodus deaktiviert.");
      } else if (result.reason === "check_failed") {
        setUpdateStatus(DESKTOP_BETA_UPDATE_LIMITATION);
      } else {
        setUpdateStatus(
          result.message || "Update-Check konnte nicht ausgeführt werden.",
        );
      }
    } catch {
      setUpdateStatus(DESKTOP_BETA_UPDATE_LIMITATION);
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  return (
    <Page
      title="Einstellungen"
      description="Lokale Datenverwaltung und Desktop-Einstellungen."
    >
      <Suspense
        fallback={
          <div
            aria-label="Einstellungen werden geladen"
            className="rounded-md border bg-card p-6 text-sm text-muted-foreground"
          >
            Einstellungen werden geladen...
          </div>
        }
      >
        <DesktopSettingsContent
          fileInputRef={fileInputRef}
          logoInputRef={logoInputRef}
          canCheckDesktopUpdates={canCheckDesktopUpdates}
          message={message}
          backupWarnings={backupWarnings}
          updateStatus={updateStatus}
          isCheckingUpdate={isCheckingUpdate}
          printSettings={printSettings}
          billingProfile={billingProfile}
          eInvoiceValidatorState={eInvoiceValidatorState}
          calculationProfile={calculationProfile}
          bankTransactions={bankTransactions}
          saveBackup={saveBackup}
          importBackup={importBackup}
          resetData={resetData}
          downloadSupportReport={downloadBetaSupportReport}
          updateBillingProfile={updateBillingProfile}
          updateBillingProfileNumber={updateBillingProfileNumber}
          resetBillingProfile={resetBillingProfile}
          updateCalculationProfileNumber={updateCalculationProfileNumber}
          resetCalculationProfile={resetCalculationProfile}
          downloadComplianceExport={async () => {
            const downloaded = await downloadBetaComplianceExport();
            if (!downloaded) {
              setMessage(
                "Der Rechnungs- und Audit-Export wurde blockiert, weil Audit-Journal oder geschützter Prüfpunkt nicht sicher bestätigt werden konnten.",
              );
            }
          }}
          importBankFile={importBankFile}
          updateBankTransactionMatch={updateBankTransactionMatch}
          getBankTransactionInvoiceOptions={getBankTransactionInvoiceOptions}
          formatAmount={formatAmount}
          updatePrintSettings={updatePrintSettings}
          resetPrintSettings={resetPrintSettings}
          importPrintLogo={importPrintLogo}
          removePrintLogo={removePrintLogo}
          openPrintPreview={openPrintSettingsTestPreview}
          checkDesktopUpdates={checkDesktopUpdates}
        />
      </Suspense>
    </Page>
  );
}

function BetaRoutes() {
  const centralDataMode = getEnvVar("VITE_USE_API", "false") === "true";
  const [appMessage, setAppMessage] = useState("");
  const [auditAnchorWarning, setAuditAnchorWarning] = useState("");
  const [eInvoiceValidatorState, setEInvoiceValidatorState] =
    useState<EInvoiceValidatorState>(() => desktopEInvoiceValidatorState);
  const location = useLocation();

  useEffect(() => {
    let active = true;
    const loadValidatorStatus = async () => {
      if (!window.desktop?.getEInvoiceValidatorStatus) return;
      try {
        const result = await window.desktop.getEInvoiceValidatorStatus();
        if (!active) return;
        const policy = result.policy;
        const nextState: EInvoiceValidatorState =
          result.ok && result.available && policy
            ? {
                available: true,
                javaRuntimeVersion: policy.javaRuntimeVersion,
                engineVersion: policy.validatorEngineVersion,
                configurationRelease: policy.validatorConfigurationRelease,
                xrechnungVersion: policy.xrechnungVersion,
                cenRulesVersion: policy.cenRulesVersion,
              }
            : { available: false };
        desktopEInvoiceValidatorState = nextState;
        setEInvoiceValidatorState(nextState);
      } catch {
        desktopEInvoiceValidatorState = { available: false };
        setEInvoiceValidatorState({ available: false });
      }
    };
    void loadValidatorStatus();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const verifyProtectedAuditAnchor = async () => {
      const desktop = window.desktop;
      if (!desktop?.inspectAuditAnchor || !desktop.initializeAuditAnchor) return;
      const integrity = readAuditJournalIntegrity();
      if (!integrity.valid) {
        if (active) {
          setAuditAnchorWarning(
            "Das lokale Rechnungs-Audit-Journal ist beschädigt. Rechnungsänderungen bleiben gesperrt.",
          );
        }
        return;
      }
      const snapshot = createAuditAnchorSnapshot(integrity.entries);
      try {
        let result = await desktop.inspectAuditAnchor(snapshot);
        if (result.ok && result.status === "uninitialized") {
          result = await desktop.initializeAuditAnchor(snapshot);
        }
        if (!active) return;
        if (
          result.ok &&
          ["match", "initialized"].includes(result.status ?? "")
        ) {
          setAuditAnchorWarning("");
          return;
        }
        setAuditAnchorWarning(
          "Der geschützte Rechnungs-Prüfpunkt stimmt nicht mit dem lokalen Audit-Journal überein. Rechnungsänderungen sind gesperrt. Bitte Supportbericht herunterladen und den Support kontaktieren.",
        );
      } catch {
        if (active) {
          setAuditAnchorWarning(
            "Der geschützte Rechnungs-Prüfpunkt ist nicht verfügbar. Rechnungsänderungen bleiben vorsorglich gesperrt.",
          );
        }
      }
    };
    void verifyProtectedAuditAnchor();
    return () => {
      active = false;
    };
  }, []);
  const {
    store,
    addEntity,
    updateEntityStatus,
    updateEntityTitle,
    updateEntityRelation,
    updateQuotePipeline,
    updateQuotePipelineSettings,
    updateQuotePipelineMigrationMappings,
    saveWorkforceMember,
    deleteWorkforceMember,
    saveWorkforceCapacityEvent,
    deleteWorkforceCapacityEvent,
    saveProjectBuffers,
    saveProjectRisk,
    deleteProjectRisk,
    saveProjectRiskCatalogItem,
    deleteProjectRiskCatalogItem,
    saveWeeklyPlanningApproval,
    deleteEntity,
    deleteDocumentEntity,
    createInvoiceCorrection,
    createInvoiceFromQuote,
    convertQuoteToProject,
    initializeProjectPlan,
    updateProjectPhase,
    saveProjectTimeEntry,
    deleteProjectTimeEntry,
    saveProjectDirectCostEntry,
    deleteProjectDirectCostEntry,
    createQuoteFromTenderText,
    createQuoteFromExcelCalculation,
    previewQuoteFromTenderText,
    saveTenderRecipeTemplate,
    saveCompanyArchiveExperiences,
    reconcileCompanyArchiveExperiences,
    updateTenderRecipeTemplate,
    deleteTenderRecipeTemplate,
    saveTenderTabularProfile,
    deleteTenderTabularProfile,
    saveTenderPlanReview,
    recordInvoiceReminder,
    addImportedDocument,
    addLinkedDocument,
    openDocument,
    relinkDocument,
    validateInvoiceEInvoice,
    openInvoiceEInvoiceArtifact,
    createPurchaseOrder,
    transitionPurchaseOrder,
    recordGoodsReceipt,
    createSupplierInvoice,
    transitionSupplierInvoice,
    createDeliveryNote,
    transitionDeliveryNote,
    downloadDeliveryNotePdf,
    toggleRolePermission,
  } = useBetaStore(setAppMessage);
  const currentUser = readJson<BetaUser | null>(USER_KEY, null) ?? {
    email: "",
    name: "Lokale Administration",
    role: "Admin" as const,
  };

  const getQuoteConversionBlockReason = (quote: WorkspaceItem) => {
    const planningWeek = getIsoWeekForDate(quote.executionStart);
    if (!planningWeek) {
      return "Ein gültiger Ausführungsbeginn ist für die Kapazitätsprüfung erforderlich.";
    }
    const release = getPlanningReleaseGate(store, planningWeek);
    return release.released
      ? null
      : `Für ${planningWeek} fehlen aktuelle Freigaben: ${release.missingRoles.join(", ")}. Im Dashboard unter Unternehmenssteuerung prüfen.`;
  };

  useEffect(() => {
    setAppMessage("");
  }, [location.pathname]);

  return (
    <Routes>
      <Route path="/login" element={<ProductLoginPage />} />
      <Route path="/register" element={<ProductRegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/accept-invite" element={<ResetPasswordPage />} />
      <Route path="/project-plan/:projectId" element={centralDataMode
        ? <ProtectedRoute><Suspense fallback={<p role="status" className="p-4">Projektplan wird geladen.</p>}><CentralProjectPlanPage /></Suspense></ProtectedRoute>
        : <Navigate to="/dashboard" replace />} />
      {centralDataMode ? (
        <>
          <Route path="/week-plan" element={<ProtectedRoute requiredRole="MANAGER"><Suspense fallback={<p role="status" className="p-4">Wochenplan wird geladen.</p>}><CentralWeekPlanPage /></Suspense></ProtectedRoute>} />
          <Route path="/week-plan/window/:start" element={<ProtectedRoute requiredRole="MANAGER"><Suspense fallback={<p role="status" className="p-4">Wochenplan wird geladen.</p>}><CentralWeekPlanPage separateWindow /></Suspense></ProtectedRoute>} />
          <Route path="/dashboard" element={<ProtectedRoute><Suspense fallback={<div className="min-h-screen bg-background p-8 text-sm text-muted-foreground">Geschäftsführungsübersicht wird geladen…</div>}><CentralManagementPage /></Suspense></ProtectedRoute>} />
          <Route path="/calendar" element={<ProtectedRoute><Suspense fallback={<div className="min-h-screen bg-background p-8 text-sm text-muted-foreground">Zentrale Termine werden geladen…</div>}><CentralCalendarPage /></Suspense></ProtectedRoute>} />
          <Route path="/quotes" element={<ProtectedRoute><Suspense fallback={<div className="min-h-screen bg-background p-8 text-sm text-muted-foreground">Zentrale Angebote werden geladen…</div>}><CentralWorkspacePage page="quotes" /></Suspense></ProtectedRoute>} />
          <Route path="/projects" element={<ProtectedRoute><Suspense fallback={<div className="min-h-screen bg-background p-8 text-sm text-muted-foreground">Zentrale Projekte werden geladen…</div>}><CentralWorkspacePage page="projects" /></Suspense></ProtectedRoute>} />
          <Route path="/invoices" element={<ProtectedRoute><Suspense fallback={<div className="min-h-screen bg-background p-8 text-sm text-muted-foreground">Zentrale Rechnungen werden geladen…</div>}><CentralInvoicesPage /></Suspense></ProtectedRoute>} />
        </>
      ) : null}
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <>
            <Shell>
              {auditAnchorWarning || appMessage ? (
                <div className="mb-4 flex items-start justify-between gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  <span role="status" aria-live="polite">
                    {auditAnchorWarning || appMessage}
                  </span>
                  {!auditAnchorWarning ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-amber-950 hover:bg-amber-100"
                      onClick={() => setAppMessage("")}
                    >
                      Schließen
                    </Button>
                  ) : null}
                </div>
              ) : null}
              <Routes>
                <Route
                  path="/"
                  element={<Navigate to="/dashboard" replace />}
                />
                <Route
                  path="/dashboard"
                  element={
                    <DashboardPage
                      store={store}
                      onSaveApproval={saveWeeklyPlanningApproval}
                    />
                  }
                />
                <Route
                  path="/projects"
                  element={
                    <EntityPage
                      title="Projekte"
                      description="Projektübersicht für lokale Daten."
                      entityKey="projects"
                      items={store.projects}
                      onAdd={(title, customerId) => addEntity("projects", title, customerId)}
                      onStatusChange={(id, status) =>
                        updateEntityStatus("projects", id, status)
                      }
                      onTitleChange={(id, title, subtitle, amount) =>
                        updateEntityTitle(
                          "projects",
                          id,
                          title,
                          subtitle,
                          amount,
                        )
                      }
                      onRelationChange={(id, relation, value) =>
                        updateEntityRelation("projects", id, relation, value)
                      }
                      onDelete={(id) => deleteEntity("projects", id)}
                      onNotify={setAppMessage}
                      customers={store.customers}
                      placeholder="Projektname eingeben"
                      statusOptions={["Aktiv", "Pausiert", "Abgeschlossen"]}
                      emptyText="Noch keine Projekte vorhanden."
                      moduleSummary={
                        <div className="space-y-4">
                          <Suspense
                            fallback={
                              <div className="min-h-28 rounded-md border bg-card" />
                            }
                          >
                            <DesktopModuleSummary
                              kind="projects"
                              projects={store.projects}
                              customers={store.customers}
                              formatAmount={formatAmount}
                            />
                          </Suspense>
                          <Suspense
                            fallback={
                              <div className="min-h-56 rounded-md border bg-card" />
                            }
                          >
                            <ProjectPlanningBoard
                              projects={store.projects}
                              invoices={store.invoices}
                              workforceMembers={store.workforceMembers}
                              workforceCapacityEvents={
                                store.workforceCapacityEvents
                              }
                              projectTimeEntries={store.projectTimeEntries}
                              projectDirectCostEntries={
                                store.projectDirectCostEntries
                              }
                              purchaseOrders={store.purchaseOrders}
                              onInitialize={initializeProjectPlan}
                              onUpdatePhase={updateProjectPhase}
                              onSaveTimeEntry={saveProjectTimeEntry}
                              onDeleteTimeEntry={deleteProjectTimeEntry}
                              onSaveDirectCost={saveProjectDirectCostEntry}
                              onDeleteDirectCost={deleteProjectDirectCostEntry}
                            />
                          </Suspense>
                          <Suspense
                            fallback={
                              <div className="min-h-56 rounded-md border bg-card" />
                            }
                          >
                            <WorkforceCapacityBoard
                              projects={store.projects}
                              members={store.workforceMembers}
                              events={store.workforceCapacityEvents}
                              onSaveMember={saveWorkforceMember}
                              onDeleteMember={deleteWorkforceMember}
                              onSaveEvent={saveWorkforceCapacityEvent}
                              onDeleteEvent={deleteWorkforceCapacityEvent}
                            />
                          </Suspense>
                          <Suspense
                            fallback={
                              <div className="min-h-56 rounded-md border bg-card" />
                            }
                          >
                            <ProjectRiskBoard
                              projects={store.projects}
                              catalog={store.projectRiskCatalog}
                              onSaveBuffers={saveProjectBuffers}
                              onSaveRisk={saveProjectRisk}
                              onDeleteRisk={deleteProjectRisk}
                              onSaveCatalogItem={saveProjectRiskCatalogItem}
                              onDeleteCatalogItem={deleteProjectRiskCatalogItem}
                            />
                          </Suspense>
                        </div>
                      }
                    />
                  }
                />
                <Route
                  path="/quotes"
                  element={
                    <EntityPage
                      title="Angebote"
                      description="Angebote lokal erfassen und verfolgen."
                      entityKey="quotes"
                      items={store.quotes}
                      onAdd={(title, customerId) => addEntity("quotes", title, customerId)}
                      onStatusChange={(id, status) =>
                        updateEntityStatus("quotes", id, status)
                      }
                      onTitleChange={(id, title, subtitle, amount, updates) =>
                        updateEntityTitle(
                          "quotes",
                          id,
                          title,
                          subtitle,
                          amount,
                          updates,
                        )
                      }
                      onRelationChange={(id, relation, value) =>
                        updateEntityRelation("quotes", id, relation, value)
                      }
                      onDelete={(id) => deleteEntity("quotes", id)}
                      onCreateInvoiceFromQuote={(id) =>
                        createInvoiceFromQuote(id)
                      }
                      onCreateQuoteFromTenderText={createQuoteFromTenderText}
                      onCreateQuoteFromExcelCalculation={
                        createQuoteFromExcelCalculation
                      }
                      onPreviewQuoteFromTenderText={previewQuoteFromTenderText}
                      onSaveTenderRecipeTemplate={saveTenderRecipeTemplate}
                      onApproveCompanyArchiveExperiences={
                        saveCompanyArchiveExperiences
                      }
                      onReconcileCompanyArchiveExperiences={
                        reconcileCompanyArchiveExperiences
                      }
                      tenderRecipeTemplates={listTenderRecipeTemplates(
                        store.tenderExperiences,
                      )}
                      onUpdateTenderRecipeTemplate={updateTenderRecipeTemplate}
                      onDeleteTenderRecipeTemplate={deleteTenderRecipeTemplate}
                      customTenderTabularProfiles={store.tenderTabularProfiles}
                      onSaveTenderTabularProfile={saveTenderTabularProfile}
                      onDeleteTenderTabularProfile={deleteTenderTabularProfile}
                      tenderPlanReviews={store.tenderPlanReviews}
                      tenderPlanDocuments={store.documents.filter(
                        (document) => document.documentKind === "tender-plan",
                      )}
                      tenderPlanCalibrations={store.tenderPlanCalibrations}
                      onSaveTenderPlanReview={saveTenderPlanReview}
                      onNotify={setAppMessage}
                      projects={store.projects}
                      customers={store.customers}
                      invoices={store.invoices}
                      calculationProfile={readCalculationProfile()}
                      placeholder="Angebotstitel eingeben"
                      statusOptions={["Entwurf", "Gesendet", "Angenommen"]}
                      emptyText="Noch keine Angebote vorhanden."
                      exportable
                      printable
                      moduleSummary={
                        <Suspense
                          fallback={
                            <div className="min-h-28 rounded-md border bg-card" />
                          }
                        >
                          <DesktopModuleSummary
                            kind="quotes"
                            quotes={store.quotes}
                            projects={store.projects}
                            customers={store.customers}
                            formatAmount={formatAmount}
                            getQuoteDisplayAmount={getQuoteDisplayAmount}
                          />
                        </Suspense>
                      }
                    />
                  }
                />
                <Route
                  path="/quote-pipeline"
                  element={
                    <Suspense
                      fallback={
                        <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                          Angebotspipeline wird geladen...
                        </p>
                      }
                    >
                      <QuotePipelinePage
                        quotes={store.quotes}
                        projects={store.projects}
                        customers={store.customers}
                        nextProjectId={nextEntityId(store.projects, "PRJ")}
                        settings={store.quotePipelineSettings}
                        history={store.quotePipelineHistory}
                        migrationMappings={store.quotePipelineMigrationMappings}
                        onUpdateQuote={updateQuotePipeline}
                        onConvertQuoteToProject={convertQuoteToProject}
                        getConversionBlockReason={getQuoteConversionBlockReason}
                        onUpdateSettings={updateQuotePipelineSettings}
                        onUpdateMigrationMappings={
                          updateQuotePipelineMigrationMappings
                        }
                        formatAmount={formatAmount}
                      />
                    </Suspense>
                  }
                />
                <Route
                  path="/invoices"
                  element={
                    <EntityPage
                      title="Rechnungen"
                      description="Rechnungen lokal erfassen und verfolgen."
                      entityKey="invoices"
                      items={store.invoices}
                      onAdd={(title, customerId) => addEntity("invoices", title, customerId)}
                      onStatusChange={(id, status) =>
                        updateEntityStatus("invoices", id, status)
                      }
                      onTitleChange={(id, title, subtitle, amount, updates) =>
                        updateEntityTitle(
                          "invoices",
                          id,
                          title,
                          subtitle,
                          amount,
                          updates,
                        )
                      }
                      onRelationChange={(id, relation, value) =>
                        updateEntityRelation("invoices", id, relation, value)
                      }
                      onDelete={(id) => deleteEntity("invoices", id)}
                      onCreateInvoiceCorrection={(id) =>
                        createInvoiceCorrection(id)
                      }
                      onRecordInvoiceReminder={(id) =>
                        recordInvoiceReminder(id)
                      }
                      onValidateInvoiceEInvoice={
                        eInvoiceValidatorState.available
                          ? (id) => void validateInvoiceEInvoice(id)
                          : undefined
                      }
                      onOpenInvoiceEInvoiceArtifact={(id, artifact) =>
                        void openInvoiceEInvoiceArtifact(id, artifact)
                      }
                      onNotify={setAppMessage}
                      projects={store.projects}
                      customers={store.customers}
                      placeholder="Rechnungstitel eingeben"
                      statusOptions={[
                        "Entwurf",
                        "Offen",
                        "Bezahlt",
                        "Exportiert",
                        "Finalisiert",
                      ]}
                      emptyText="Noch keine Rechnungen vorhanden."
                      exportable
                      printable
                      moduleSummary={
                        <Suspense
                          fallback={
                            <div className="min-h-28 rounded-md border bg-card" />
                          }
                        >
                          <DesktopModuleSummary
                            kind="invoices"
                            invoices={store.invoices}
                            quotes={store.quotes}
                            projects={store.projects}
                            customers={store.customers}
                            formatAmount={formatAmount}
                            getInvoiceDisplayAmount={getInvoiceDisplayAmount}
                            isInvoiceOverdue={isInvoiceOverdue}
                            isFinalizedInvoice={isFinalizedInvoice}
                          />
                        </Suspense>
                      }
                    />
                  }
                />
                <Route
                  path="/calendar"
                  element={
                    <EntityPage
                      title="Kalender"
                      description="Termine lokal anlegen und prüfen."
                      entityKey="appointments"
                      items={store.appointments}
                      onAdd={(title) => addEntity("appointments", title)}
                      onStatusChange={(id, status) =>
                        updateEntityStatus("appointments", id, status)
                      }
                      onTitleChange={(id, title, subtitle, amount) =>
                        updateEntityTitle(
                          "appointments",
                          id,
                          title,
                          subtitle,
                          amount,
                        )
                      }
                      onRelationChange={(id, relation, value) =>
                        updateEntityRelation(
                          "appointments",
                          id,
                          relation,
                          value,
                        )
                      }
                      onDelete={(id) => deleteEntity("appointments", id)}
                      onNotify={setAppMessage}
                      projects={store.projects}
                      customers={store.customers}
                      placeholder="Termin eingeben"
                      statusOptions={APPOINTMENT_STATUSES}
                      emptyText="Noch keine Termine vorhanden."
                      moduleSummary={
                        <Suspense
                          fallback={
                            <div className="min-h-28 rounded-md border bg-card" />
                          }
                        >
                          <DesktopModuleSummary
                            kind="appointments"
                            appointments={store.appointments}
                            projects={store.projects}
                            customers={store.customers}
                            formatAmount={formatAmount}
                          />
                        </Suspense>
                      }
                    />
                  }
                />
                <Route
                  path="/operations"
                  element={
                    <Suspense
                      fallback={
                        <div className="min-h-56 rounded-md border bg-card" />
                      }
                    >
                      <OperationsBoard
                        projects={store.projects}
                        customers={store.customers}
                        costCenters={store.costCenters}
                        purchaseOrders={store.purchaseOrders}
                        goodsReceipts={store.goodsReceipts}
                        supplierInvoices={store.supplierInvoices}
                        deliveryNotes={store.deliveryNotes}
                        roleProfiles={store.roleProfiles}
                        currentUserName={currentUser.name}
                        currentUserRole={currentUser.role}
                        printSettings={readPrintSettings()}
                        onCreatePurchaseOrder={createPurchaseOrder}
                        onTransitionPurchaseOrder={transitionPurchaseOrder}
                        onRecordGoodsReceipt={recordGoodsReceipt}
                        onCreateSupplierInvoice={createSupplierInvoice}
                        onTransitionSupplierInvoice={transitionSupplierInvoice}
                        onCreateDeliveryNote={createDeliveryNote}
                        onTransitionDeliveryNote={transitionDeliveryNote}
                        onDownloadDeliveryNote={downloadDeliveryNotePdf}
                      />
                    </Suspense>
                  }
                />
                <Route
                  path="/customers"
                  element={
                    centralDataMode ? <Suspense fallback={<p role="status">Zentrale Kunden werden geladen…</p>}><CentralCompanyData view="customers" printSettings={readPrintSettings()} /></Suspense> : <EntityPage
                      title="Kunden"
                      description="Kundendaten für Projekte und Angebote."
                      entityKey="customers"
                      items={store.customers}
                      onAdd={(title) => addEntity("customers", title)}
                      onStatusChange={(id, status) =>
                        updateEntityStatus("customers", id, status)
                      }
                      onTitleChange={(id, title, subtitle, amount, updates) =>
                        updateEntityTitle(
                          "customers",
                          id,
                          title,
                          subtitle,
                          amount,
                          updates,
                        )
                      }
                      onDelete={(id) => deleteEntity("customers", id)}
                      onNotify={setAppMessage}
                      placeholder="Kundenname eingeben"
                      statusOptions={["Aktiv", "Interessent", "Archiviert"]}
                      emptyText="Noch keine Kunden vorhanden."
                      moduleSummary={
                        <Suspense
                          fallback={
                            <div className="min-h-28 rounded-md border bg-card" />
                          }
                        >
                          <DesktopModuleSummary
                            kind="customers"
                            customers={store.customers}
                            projects={store.projects}
                            quotes={store.quotes}
                            formatAmount={formatAmount}
                          />
                        </Suspense>
                      }
                    />
                  }
                />
                <Route
                  path="/documents"
                  element={
                    centralDataMode ? <Suspense fallback={<p role="status">Zentrale Dokumente werden geladen…</p>}><CentralCompanyData view="documents" printSettings={readPrintSettings()} /></Suspense> : <EntityPage
                      title="Dokumente"
                      description="Lokale Dokumenteinträge. Dateien können importiert, verlinkt und lokal zugeordnet werden."
                      entityKey="documents"
                      items={store.documents}
                      onAdd={(title) => addEntity("documents", title)}
                      onStatusChange={(id, status) =>
                        updateEntityStatus("documents", id, status)
                      }
                      onTitleChange={(id, title, subtitle, amount) =>
                        updateEntityTitle(
                          "documents",
                          id,
                          title,
                          subtitle,
                          amount,
                        )
                      }
                      onRelationChange={(id, relation, value) =>
                        updateEntityRelation("documents", id, relation, value)
                      }
                      onDelete={deleteDocumentEntity}
                      projects={store.projects}
                      customers={store.customers}
                      onImportDocument={() => void addImportedDocument()}
                      onLinkDocument={() => void addLinkedDocument()}
                      onOpenDocument={(id) => void openDocument(id)}
                      onRelinkDocument={(id) => void relinkDocument(id)}
                      onNotify={setAppMessage}
                      placeholder="Dokumentname eingeben"
                      statusOptions={["Verfügbar", "Geprüft", "Archiviert"]}
                      emptyText="Noch keine Dokumenteinträge vorhanden."
                      moduleSummary={
                        <Suspense
                          fallback={
                            <div className="min-h-28 rounded-md border bg-card" />
                          }
                        >
                          <DesktopModuleSummary
                            kind="documents"
                            documents={store.documents}
                            projects={store.projects}
                            customers={store.customers}
                            formatAmount={formatAmount}
                          />
                        </Suspense>
                      }
                    />
                  }
                />
                <Route
                  path="/settings"
                  element={
                    <SettingsPage
                      eInvoiceValidatorState={eInvoiceValidatorState}
                    />
                  }
                />
                <Route
                  path="/team"
                  element={centralDataMode ? <Suspense fallback={<div className="min-h-56 rounded-md border bg-card" />}><TeamMembersBoard /></Suspense> : <Navigate to="/access-control" replace />}
                />
                <Route
                  path="/access-control"
                  element={
                    centralDataMode ? <Navigate to="/team" replace /> : currentUser.role === "Admin" ? (
                      <Suspense
                        fallback={
                          <div className="min-h-56 rounded-md border bg-card" />
                        }
                      >
                        <AccessControlBoard
                          profiles={store.roleProfiles}
                          currentUserRole={currentUser.role}
                          onTogglePermission={toggleRolePermission}
                        />
                      </Suspense>
                    ) : (
                      <Navigate to="/dashboard" replace />
                    )
                  }
                />
                <Route
                  path="*"
                  element={<Navigate to="/dashboard" replace />}
                />
              </Routes>
            </Shell>
            </>
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}

export default function WebApp({
  onDesktopReady,
  onDesktopError,
}: WebAppProps) {
  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => onDesktopReady?.());
    return () => window.cancelAnimationFrame(frameId);
  }, [onDesktopReady]);

  return (
    <ThemeProvider>
      <LanguageProvider defaultLanguage="de">
        <HashRouter>
          <AuthProvider>
            <BetaErrorBoundary onError={onDesktopError}>
              <BetaRoutes />
              <FirstLoginSetup />
            </BetaErrorBoundary>
          </AuthProvider>
        </HashRouter>
      </LanguageProvider>
    </ThemeProvider>
  );
}
