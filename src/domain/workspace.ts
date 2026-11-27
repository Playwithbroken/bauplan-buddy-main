/**
 * Shared local-first data contract for the visible product modules.
 * Desktop persistence and a future web adapter use this contract instead of
 * defining independent page-level data shapes.
 */
import type {
  TenderExperienceRecord,
  TenderSuggestionAdoption,
} from "@/domain/tenderLearning";
import type { TenderCalculationSnapshot } from "@/domain/tenderCalculation";
import type { TenderTabularProfile } from "@/domain/tenderTabularProfiles";
import type {
  TenderPlanPageCalibrationRecord,
  TenderPlanReviewRecord,
} from "@/domain/tenderPlanReview";
import type {
  CostCenter,
  GoodsReceipt,
  OutgoingDeliveryNote,
  PurchaseOrder,
  SupplierInvoice,
  WorkspaceRoleProfile,
} from "@/domain/operations";

export type DocumentSource = "manual" | "imported" | "linked";
export type DocumentKind = "general" | "tender-plan";

export type PaymentSource = "bank_match" | "manual";

export interface PostalAddress {
  street: string;
  postalCode: string;
  city: string;
  countryCode: string;
}

export interface CommercialLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  unit?: string;
}

export type ProjectPlanningArea =
  | "construction"
  | "workshop"
  | "assembly";

export type ProjectPhaseStatus =
  | "Geplant"
  | "In Arbeit"
  | "Abgeschlossen"
  | "Blockiert";

export type ProjectMilestoneType =
  | "Freigabe"
  | "Material"
  | "Fertigung"
  | "Montage"
  | "Abnahme";

export interface ProjectPhaseAssignment {
  memberId: string;
  plannedHours: number;
  hourlyCostRateSnapshot?: number;
}

export type ProjectDirectCostCategory =
  | "material"
  | "equipment"
  | "subcontractor";

export type ProjectDirectCostBudget = Partial<
  Record<ProjectDirectCostCategory, number>
>;

export interface ProjectDirectCostEntry {
  id: string;
  projectId: string;
  phaseId: string;
  category: ProjectDirectCostCategory;
  documentDate: string;
  netAmount: number;
  description: string;
  supplier?: string;
  reference?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectTimeEntry {
  id: string;
  projectId: string;
  phaseId: string;
  memberId: string;
  workDate: string;
  hours: number;
  hourlyCostRateSnapshot?: number;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectPhase {
  id: string;
  name: string;
  order: number;
  plannedStart: string;
  plannedEnd: string;
  actualStart?: string;
  actualEnd?: string;
  workdays: number;
  plannedHours: number;
  area: ProjectPlanningArea;
  requiredQualifications?: string[];
  assignments?: ProjectPhaseAssignment[];
  directCostBudget?: ProjectDirectCostBudget;
  responsible?: string;
  predecessorIds: string[];
  milestone?: ProjectMilestoneType;
  status: ProjectPhaseStatus;
  delayReason?: string;
  countermeasure?: string;
  delayOwner?: string;
}

export type ProjectRiskLevel = "Niedrig" | "Mittel" | "Hoch" | "Kritisch";
export type ProjectRiskCategory =
  | "technical"
  | "delivery"
  | "capacity"
  | "weather"
  | "external";
export type ProjectRiskStatus = "Offen" | "In Bearbeitung" | "Erledigt";

export interface ProjectRiskCatalogItem {
  id: string;
  title: string;
  category: ProjectRiskCategory;
  defaultLevel: ProjectRiskLevel;
  defaultImpactDays: number;
  defaultImpactHours: number;
}

export interface ProjectRisk {
  id: string;
  catalogItemId?: string;
  title: string;
  category: ProjectRiskCategory;
  level: ProjectRiskLevel;
  status: ProjectRiskStatus;
  phaseIds: string[];
  impactDays: number;
  impactHours: number;
  reason: string;
  countermeasure: string;
  owner: string;
  identifiedAt: string;
}

export interface ProjectBufferPlan {
  phaseDays: number;
  deliveryDays: number;
  projectDays: number;
  capacityHours: number;
  managementReserveDays: number;
}

export interface WorkforceMember {
  id: string;
  name: string;
  area: ProjectPlanningArea;
  qualifications: string[];
  weeklyHours: number;
  plannablePercent: number;
  internalHourlyCostRate?: number;
  activeFrom?: string;
  activeUntil?: string;
  active: boolean;
}

export type WorkforceCapacityEventType =
  | "vacation"
  | "sickness"
  | "holiday"
  | "shutdown"
  | "overtime";

export interface WorkforceCapacityEvent {
  id: string;
  type: WorkforceCapacityEventType;
  start: string;
  end: string;
  memberId?: string;
  area?: ProjectPlanningArea;
  hoursPerDay?: number;
  note?: string;
}

export type PlanningApprovalRole =
  | "sales"
  | "calculation"
  | "project-management";

export type PlanningApprovalStatus = "pending" | "approved" | "rejected";

export interface WeeklyPlanningApproval {
  id: string;
  week: string;
  role: PlanningApprovalRole;
  status: PlanningApprovalStatus;
  responsible: string;
  note: string;
  updatedAt: string;
  dataFingerprint: string;
}

export type QuotePipelineStatus =
  | "Kalkulation in Bearbeitung"
  | "Angebot abgegeben"
  | "Angebot wird geprüft"
  | "Rückfrage vom Kunden"
  | "Nachverhandlung"
  | "Entscheidung offen"
  | "Mündlich zugesagt"
  | "Auftrag erhalten"
  | "Zurückgestellt"
  | "Abgesagt"
  | "Verloren";

export interface QuotePipelineSettings {
  planningYear: number;
  targetUtilizationPercent: number;
  constructionWeeklyHours: number;
  workshopWeeklyHours: number;
  assemblyWeeklyHours: number;
}

export type QuoteCompetitionSituation =
  | "Unbekannt"
  | "Gering"
  | "Normal"
  | "Stark";

export interface QuotePipelineHistoryEntry {
  id: string;
  quoteId: string;
  quoteTitle: string;
  field: "pipelineStatus" | "winProbability";
  previousValue: string | number | null;
  nextValue: string | number | null;
  timestamp: string;
}

export interface QuotePipelineMigrationMapping {
  localQuoteId: string;
  remoteQuoteId: string;
  remoteQuoteNumber: string;
  confirmedAt: string;
}

export interface WorkspaceItem {
  documentTemplate?: import('@/domain/documentTemplates').DocumentTemplate;
  id: string;
  title: string;
  subtitle: string;
  status: string;
  amount?: number;
  lineItems?: CommercialLineItem[];
  tenderSuggestionAdoptions?: TenderSuggestionAdoption[];
  tenderCalculationSnapshot?: TenderCalculationSnapshot;
  date: string;
  customerId?: string;
  projectId?: string;
  quoteId?: string;
  customerEmail?: string;
  customerPhone?: string;
  customerAddress?: string;
  customerPostalAddress?: PostalAddress;
  quoteValidUntil?: string;
  pipelineStatus?: QuotePipelineStatus;
  winProbability?: number;
  expectedDecisionDate?: string;
  lastCustomerContact?: string;
  nextFollowUpDate?: string;
  responsibleEstimator?: string;
  competitionSituation?: QuoteCompetitionSituation;
  rejectionReason?: string;
  executionStart?: string;
  executionEnd?: string;
  constructionHours?: number;
  workshopHours?: number;
  assemblyHours?: number;
  pipelineNotes?: string;
  supplierName?: string;
  supplierAddress?: string;
  supplierPostalAddress?: PostalAddress;
  supplierTaxId?: string;
  supplierPhone?: string;
  supplierElectronicAddress?: string;
  supplierElectronicAddressScheme?: string;
  recipientName?: string;
  recipientAddress?: string;
  recipientPostalAddress?: PostalAddress;
  recipientTaxId?: string;
  recipientElectronicAddress?: string;
  recipientElectronicAddressScheme?: string;
  buyerReference?: string;
  invoiceNumber?: string;
  serviceDate?: string;
  dueDate?: string;
  paymentTermsDays?: number;
  discountPercent?: number;
  discountDays?: number;
  serviceDescription?: string;
  taxRate?: number;
  reductionNote?: string;
  taxExemptionNote?: string;
  reverseChargeNote?: string;
  reverseChargeConfirmation?: import('@/domain/eInvoiceReadiness').ReverseChargeConfirmation;
  finalizedAt?: string;
  correctionOfInvoiceId?: string;
  correctionCreatedAt?: string;
  paidAt?: string;
  paymentSource?: PaymentSource;
  paymentReversedAt?: string;
  reminderLevel?: number;
  reminderDate?: string;
  eInvoiceEvidence?: {
    invoiceId: string;
    invoiceNumber: string;
    profile: "EN16931_CORE" | "XRECHNUNG";
    accepted: true;
    validatedAt: string;
    invoiceXmlPath: string;
    reportXmlPath: string;
    reportHtmlPath: string;
    documentSha256: string;
    reportXmlSha256: string;
    reportHtmlSha256: string;
    policy: Record<string, string>;
  };
  documentSource?: DocumentSource;
  documentPath?: string;
  originalPath?: string;
  fileSize?: number;
  mimeType?: string;
  missing?: boolean;
  documentKind?: DocumentKind;
  planNumber?: string;
  planRevision?: string;
  pageCount?: number;
  projectPhases?: ProjectPhase[];
  projectRisks?: ProjectRisk[];
  projectBuffers?: ProjectBufferPlan;
}

export interface LocalWorkspace {
  projects: WorkspaceItem[];
  quotes: WorkspaceItem[];
  invoices: WorkspaceItem[];
  customers: WorkspaceItem[];
  appointments: WorkspaceItem[];
  documents: WorkspaceItem[];
  tenderExperiences: TenderExperienceRecord[];
  tenderTabularProfiles: TenderTabularProfile[];
  tenderPlanReviews: TenderPlanReviewRecord[];
  tenderPlanCalibrations: TenderPlanPageCalibrationRecord[];
  quotePipelineSettings: QuotePipelineSettings;
  quotePipelineHistory: QuotePipelineHistoryEntry[];
  quotePipelineMigrationMappings: QuotePipelineMigrationMapping[];
  workforceMembers: WorkforceMember[];
  workforceCapacityEvents: WorkforceCapacityEvent[];
  projectRiskCatalog: ProjectRiskCatalogItem[];
  weeklyPlanningApprovals: WeeklyPlanningApproval[];
  projectTimeEntries: ProjectTimeEntry[];
  projectDirectCostEntries: ProjectDirectCostEntry[];
  costCenters: CostCenter[];
  purchaseOrders: PurchaseOrder[];
  goodsReceipts: GoodsReceipt[];
  supplierInvoices: SupplierInvoice[];
  deliveryNotes: OutgoingDeliveryNote[];
  roleProfiles: WorkspaceRoleProfile[];
}

export const workspaceItemCollections = [
  "projects",
  "quotes",
  "invoices",
  "customers",
  "appointments",
  "documents",
] as const;

export type WorkspaceCollection = (typeof workspaceItemCollections)[number];
