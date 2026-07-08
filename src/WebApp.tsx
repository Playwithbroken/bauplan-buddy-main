import {
  Component,
  ErrorInfo,
  ReactNode,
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
  Calendar,
  Download,
  FileText,
  FolderOpen,
  LogOut,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  Settings,
  Upload,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ProtectedRoute } from "@/components/ProtectedRoute";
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
} from "@/components/ui/sidebar";
import { AuthProvider } from "@/contexts/AuthContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";
import ProductLoginPage from "@/pages/LoginPage";
import { getAppCapabilities } from "@/utils/appCapabilities";
import { isDesktopRuntime } from "@/utils/runtime";

type BetaEntity = {
  id: string;
  title: string;
  subtitle: string;
  status: string;
  amount?: number;
  date: string;
  customerId?: string;
  projectId?: string;
  quoteId?: string;
  customerEmail?: string;
  customerPhone?: string;
  customerAddress?: string;
  quoteValidUntil?: string;
  supplierName?: string;
  supplierAddress?: string;
  supplierTaxId?: string;
  recipientName?: string;
  recipientAddress?: string;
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
  finalizedAt?: string;
  correctionOfInvoiceId?: string;
  correctionCreatedAt?: string;
  paidAt?: string;
  paymentSource?: "bank_match" | "manual";
  paymentReversedAt?: string;
  reminderLevel?: number;
  reminderDate?: string;
  documentSource?: "manual" | "imported" | "linked";
  documentPath?: string;
  originalPath?: string;
  fileSize?: number;
  mimeType?: string;
  missing?: boolean;
};

type BetaUser = {
  email: string;
  name: string;
  role: "Admin" | "Projektleitung" | "Team";
};

type BetaStore = {
  projects: BetaEntity[];
  quotes: BetaEntity[];
  invoices: BetaEntity[];
  customers: BetaEntity[];
  appointments: BetaEntity[];
  documents: BetaEntity[];
};

interface WebAppProps {
  onDesktopReady?: () => void;
  onDesktopError?: (error: Error, errorInfo: ErrorInfo) => void;
}

type PrintSettings = {
  logoDataUrl: string;
  logoName: string;
  logoSize: "small" | "medium" | "large";
  logoPlacement: "beside" | "above";
  letterhead: string;
  footer: string;
  paperSize: "A4" | "Letter";
  orientation: "portrait" | "landscape";
  marginPreset: "compact" | "normal" | "wide";
};

type BetaBackupFile = {
  documentId: string;
  filename: string;
  source: "imported" | "linked";
  mimeType?: string;
  size?: number;
  dataBase64: string;
};

type BetaAuditAction =
  | "invoice.created"
  | "invoice.updated"
  | "invoice.finalized"
  | "invoice.payment_confirmed"
  | "invoice.payment_reversed"
  | "invoice.reminder_recorded"
  | "invoice.correction_created";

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

type NumberingState = {
  invoiceNext: number;
  creditNext: number;
};

type BankTransaction = {
  id: string;
  date: string;
  name: string;
  purpose: string;
  amount: number;
  currency: "EUR";
  fingerprint?: string;
  matchedInvoiceId?: string;
  importedAt: string;
};

type BillingProfile = {
  supplierName: string;
  supplierAddress: string;
  supplierTaxId: string;
  bankName: string;
  iban: string;
  bic: string;
  paymentNote: string;
  defaultTaxRate: number;
  defaultPaymentTermsDays: number;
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
  conditionCounts: LocalConditionCounts;
  numbering: NumberingState;
  auditJournal: BetaAuditEntry[];
  bankTransactions: BankTransaction[];
  documentStorage: string;
  documentFiles: BetaBackupFile[];
  documentFileWarnings: string[];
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
const AUDIT_JOURNAL_KEY = "bauplan_beta_audit_journal";
const NUMBERING_KEY = "bauplan_beta_numbering";
const BANK_TRANSACTIONS_KEY = "bauplan_beta_bank_transactions";
const PENDING_BACKUP_WARNINGS_KEY = "bauplan_beta_pending_backup_warnings";
const BETA_BACKUP_SCHEMA_VERSION = 2;
const UNSUPPORTED_BACKUP_SCHEMA_ERROR = "unsupported backup schema";
const DESKTOP_BETA_UPDATE_LIMITATION =
  "Update-Checks sind in dieser lokalen Desktop-Version derzeit deaktiviert.";
const MAX_PRINT_LOGO_BYTES = 1024 * 1024;
const MAX_BACKUP_DOCUMENT_BYTES = 25 * 1024 * 1024;
const MAX_PAYMENT_TERMS_DAYS = 365;
const MAX_DISCOUNT_DAYS = 365;
const MAX_DISCOUNT_PERCENT = 100;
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
  supplierTaxId: "",
  bankName: "",
  iban: "",
  bic: "",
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
      date: "2026-05-16",
      customerId: "KND-001",
      projectId: "PRJ-001",
      quoteValidUntil: "2026-06-15",
      paymentTermsDays: 14,
      discountPercent: 0,
    },
  ],
  invoices: [
    {
      id: "RE-001",
      title: "Abschlagsrechnung Rohbau",
      subtitle: "Wohnhaus Südtor",
      status: "Offen",
      amount: 32000,
      date: "2026-05-16",
      customerId: "KND-001",
      projectId: "PRJ-001",
      supplierName: "Bauplan Buddy GmbH",
      supplierAddress: "Musterstraße 12\n12345 Musterstadt",
      supplierTaxId: "St.-Nr. bitte ersetzen",
      recipientName: "Familie Müller",
      recipientAddress: "Adresse bitte ergänzen",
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
};

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: BarChart3 },
  { href: "/projects", label: "Projekte", icon: FolderOpen },
  { href: "/customers", label: "Kunden", icon: Users },
  { href: "/quotes", label: "Angebote", icon: FileText },
  { href: "/invoices", label: "Rechnungen", icon: Receipt },
  { href: "/calendar", label: "Kalender", icon: Calendar },
  { href: "/documents", label: "Dokumente", icon: Upload },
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
    sessionStorage.removeItem(PENDING_BACKUP_WARNINGS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function savePendingBackupWarnings(warnings: string[]) {
  if (!warnings.length) return;
  sessionStorage.setItem(PENDING_BACKUP_WARNINGS_KEY, JSON.stringify(warnings));
}

function normalizeBetaEntity(value: unknown, fallback: BetaEntity): BetaEntity {
  if (!value || typeof value !== "object") return fallback;
  const source = value as Partial<BetaEntity>;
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
    date:
      typeof source.date === "string" && source.date ? source.date : fallback.date,
    customerId:
      typeof source.customerId === "string" ? source.customerId : fallback.customerId,
    projectId:
      typeof source.projectId === "string" ? source.projectId : fallback.projectId,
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
    quoteValidUntil:
      typeof source.quoteValidUntil === "string"
        ? source.quoteValidUntil
        : fallback.quoteValidUntil,
    supplierName:
      typeof source.supplierName === "string"
        ? source.supplierName
        : fallback.supplierName,
    supplierAddress:
      typeof source.supplierAddress === "string"
        ? source.supplierAddress
        : fallback.supplierAddress,
    supplierTaxId:
      typeof source.supplierTaxId === "string"
        ? source.supplierTaxId
        : fallback.supplierTaxId,
    recipientName:
      typeof source.recipientName === "string"
        ? source.recipientName
        : fallback.recipientName,
    recipientAddress:
      typeof source.recipientAddress === "string"
        ? source.recipientAddress
        : fallback.recipientAddress,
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
    paidAt:
      typeof source.paidAt === "string" ? source.paidAt : fallback.paidAt,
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
  };
}

function normalizeBetaEntityList(
  value: unknown,
  fallback: BetaEntity[],
): BetaEntity[] {
  if (!Array.isArray(value)) return fallback;
  return value.map((item, index) =>
    normalizeBetaEntity(item, fallback[index] ?? fallback[0]),
  );
}

function normalizeBetaStore(value: unknown): BetaStore {
  const source =
    value && typeof value === "object" ? (value as Partial<BetaStore>) : {};

  return {
    projects: normalizeBetaEntityList(source.projects, defaultStore.projects),
    quotes: normalizeBetaEntityList(source.quotes, defaultStore.quotes),
    invoices: normalizeBetaEntityList(source.invoices, defaultStore.invoices),
    customers: normalizeBetaEntityList(source.customers, defaultStore.customers),
    appointments: normalizeBetaEntityList(
      source.appointments,
      defaultStore.appointments,
    ),
    documents: normalizeBetaEntityList(source.documents, defaultStore.documents),
  };
}

function assertSupportedBetaBackupPayload(value: unknown): asserts value is {
  app?: unknown;
  type?: unknown;
  schemaVersion?: unknown;
  store: BetaStore;
  printSettings?: unknown;
  billingProfile?: unknown;
  numbering?: unknown;
  auditJournal?: unknown;
  bankTransactions?: unknown;
  documentFiles?: BetaBackupFile[];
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
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return normalizeBetaStore(raw ? JSON.parse(raw) : defaultStore);
  } catch {
    return defaultStore;
  }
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

function clampNumber(value: unknown, fallback: number, min: number, max: number) {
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
    value && typeof value === "object" ? (value as Partial<BillingProfile>) : {};

  return {
    supplierName:
      typeof source.supplierName === "string"
        ? source.supplierName
        : defaultBillingProfile.supplierName,
    supplierAddress:
      typeof source.supplierAddress === "string"
        ? source.supplierAddress
        : defaultBillingProfile.supplierAddress,
    supplierTaxId:
      typeof source.supplierTaxId === "string"
        ? source.supplierTaxId
        : defaultBillingProfile.supplierTaxId,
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
    return normalizeBillingProfile(raw ? JSON.parse(raw) : defaultBillingProfile);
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

function stableJsonStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableJsonStringify).join(",")}]`;
  }

  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableJsonStringify(record[key])}`)
    .join(",")}}`;
}

function calculateLocalAuditHash(value: unknown) {
  const input = stableJsonStringify(value);
  let hash = 0x811c9dc5;

  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }

  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

function buildAuditHashPayload(entry: BetaAuditEntry) {
  return {
    id: entry.id,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    entityNumber: entry.entityNumber,
    timestamp: entry.timestamp,
    userEmail: entry.userEmail,
    userRole: entry.userRole,
    details: entry.details,
    previousHash: entry.previousHash,
  };
}

function signAuditEntry(entry: BetaAuditEntry, previousHash?: string): BetaAuditEntry {
  const nextEntry = {
    ...entry,
    previousHash,
  };

  return {
    ...nextEntry,
    entryHash: calculateLocalAuditHash(buildAuditHashPayload(nextEntry)),
  };
}

function validateAuditJournalChain(entries: BetaAuditEntry[]) {
  const invalidEntries: string[] = [];

  entries.forEach((entry, index) => {
    const expectedPreviousHash = entries[index + 1]?.entryHash;
    const expectedEntryHash = calculateLocalAuditHash(buildAuditHashPayload(entry));

    if (entry.previousHash !== expectedPreviousHash) {
      invalidEntries.push(`${entry.id}: previousHash`);
    }
    if (entry.entryHash !== expectedEntryHash) {
      invalidEntries.push(`${entry.id}: entryHash`);
    }
  });

  return {
    checked: entries.length,
    valid: invalidEntries.length === 0,
    invalidEntries,
  };
}

function normalizeAuditEntry(value: unknown): BetaAuditEntry | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Partial<BetaAuditEntry>;
  const allowedActions: BetaAuditAction[] = [
    "invoice.created",
    "invoice.updated",
    "invoice.finalized",
    "invoice.payment_confirmed",
    "invoice.payment_reversed",
    "invoice.reminder_recorded",
    "invoice.correction_created",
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
      source.details && typeof source.details === "object" ? source.details : {},
    previousHash:
      typeof source.previousHash === "string" ? source.previousHash : undefined,
    entryHash: typeof source.entryHash === "string" ? source.entryHash : undefined,
  };
}

function readAuditJournal(): BetaAuditEntry[] {
  try {
    const raw = localStorage.getItem(AUDIT_JOURNAL_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeAuditEntry)
      .filter((entry): entry is BetaAuditEntry => Boolean(entry));
  } catch {
    return [];
  }
}

function saveAuditJournal(entries: BetaAuditEntry[]) {
  localStorage.setItem(AUDIT_JOURNAL_KEY, JSON.stringify(entries));
}

function highestNumericSuffix(values: Array<string | undefined>, prefix: string) {
  return values.reduce((max, value) => {
    if (!value) return max;
    const match = value.match(new RegExp(`^${prefix}-(\\d+)$`));
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
}

function normalizeNumberingState(value: unknown, store = readBetaStore()): NumberingState {
  const source =
    value && typeof value === "object" ? (value as Partial<NumberingState>) : {};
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

function reserveInvoiceNumber(kind: "invoice" | "credit", store = readBetaStore()) {
  const numbering = readNumberingState(store);
  const prefix = kind === "credit" ? "GS" : "RE";
  const current = kind === "credit" ? numbering.creditNext : numbering.invoiceNext;
  const nextNumber = `${prefix}-${String(current).padStart(3, "0")}`;
  saveNumberingState({
    invoiceNext: kind === "invoice" ? current + 1 : numbering.invoiceNext,
    creditNext: kind === "credit" ? current + 1 : numbering.creditNext,
  });
  return nextNumber;
}

function buildBankTransactionFingerprint(transaction: {
  date: string;
  name: string;
  purpose: string;
  amount: number;
}) {
  const normalized = {
    date: transaction.date.trim(),
    name: transaction.name.trim().replace(/\s+/g, " ").toLocaleLowerCase("de-DE"),
    purpose: transaction.purpose
      .trim()
      .replace(/\s+/g, " ")
      .toLocaleLowerCase("de-DE"),
    amount: Math.round(transaction.amount * 100) / 100,
  };

  return calculateLocalAuditHash(normalized);
}

function normalizeBankTransaction(value: unknown): BankTransaction | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Partial<BankTransaction>;

  if (
    typeof source.id !== "string" ||
    !source.id ||
    typeof source.date !== "string" ||
    typeof source.name !== "string" ||
    typeof source.purpose !== "string" ||
    typeof source.amount !== "number" ||
    !Number.isFinite(source.amount)
  ) {
    return null;
  }

  return {
    id: source.id,
    date: source.date,
    name: source.name,
    purpose: source.purpose,
    amount: Math.round(source.amount * 100) / 100,
    currency: "EUR",
    fingerprint:
      typeof source.fingerprint === "string" && source.fingerprint
        ? source.fingerprint
        : buildBankTransactionFingerprint({
            date: source.date,
            name: source.name,
            purpose: source.purpose,
            amount: source.amount,
          }),
    matchedInvoiceId:
      typeof source.matchedInvoiceId === "string"
        ? source.matchedInvoiceId
        : undefined,
    importedAt:
      typeof source.importedAt === "string"
        ? source.importedAt
        : new Date().toISOString(),
  };
}

function readBankTransactions(): BankTransaction[] {
  try {
    const raw = localStorage.getItem(BANK_TRANSACTIONS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeBankTransaction)
      .filter((item): item is BankTransaction => Boolean(item));
  } catch {
    return [];
  }
}

function saveBankTransactions(transactions: BankTransaction[]) {
  localStorage.setItem(BANK_TRANSACTIONS_KEY, JSON.stringify(transactions));
}

function parseBankAmount(value: string) {
  const trimmed = value
    .trim()
    .replace(/\s/g, "")
    .replace(/â‚¬|EUR/gi, "")
    .replace(/\+/g, "");
  if (!trimmed) return null;

  const negative =
    trimmed.startsWith("-") ||
    trimmed.endsWith("-") ||
    /^\(.*\)$/.test(trimmed) ||
    /(^|[^\p{L}])S(oll)?$/iu.test(trimmed);
  const compact = trimmed
    .replace(/^-/, "")
    .replace(/-$/, "")
    .replace(/^\(|\)$/g, "")
    .replace(/S(oll)?$/iu, "");
  if (!/^\d[\d.,]*$/.test(compact)) return null;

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
  if (!Number.isFinite(parsed)) return null;
  return Math.round((negative ? -parsed : parsed) * 100) / 100;
}

function splitBankCsvLine(line: string, separator: string) {
  const cells: string[] = [];
  let current = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    const next = line[index + 1];
    if (character === '"' && next === '"') {
      current += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === separator && !quoted) {
      cells.push(current.trim());
      current = "";
    } else {
      current += character;
    }
  }

  cells.push(current.trim());
  return cells.map((cell) => cell.replace(/^"|"$/g, ""));
}

function detectBankCsvSeparator(line: string) {
  const candidates = [";", ",", "\t"];
  return candidates
    .map((separator) => ({
      separator,
      count: splitBankCsvLine(line, separator).length,
    }))
    .sort((left, right) => right.count - left.count)[0].separator;
}

function resolveBankCsvIndexes(headerCells: string[]) {
  const normalized = headerCells.map((cell) => cell.toLocaleLowerCase("de-DE"));
  const findIndex = (keywords: string[], fallback: number) => {
    const found = normalized.findIndex((cell) =>
      keywords.some((keyword) => cell.includes(keyword)),
    );
    return found >= 0 ? found : fallback;
  };

  return {
    date: findIndex(["datum", "date", "buchung"], 0),
    name: findIndex(["name", "auftraggeber", "empfaenger", "empfänger"], 1),
    purpose: findIndex(["verwendungszweck", "purpose", "text", "referenz"], 2),
    amount: findIndex(["betrag", "amount", "umsatz", "wert"], 3),
  };
}

function parseBankCsv(source: string): BankTransaction[] {
  const lines = source
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) return [];

  const separator = detectBankCsvSeparator(lines[0]);
  const firstLineCells = splitBankCsvLine(lines[0], separator);
  const hasHeader = firstLineCells.some((cell) =>
    /betrag|amount|umsatz|verwendungszweck|purpose|datum|date/i.test(cell),
  );
  const indexes = hasHeader
    ? resolveBankCsvIndexes(firstLineCells)
    : { date: 0, name: 1, purpose: 2, amount: 3 };
  const dataLines = hasHeader ? lines.slice(1) : lines;
  const importedAt = new Date().toISOString();

  return dataLines.flatMap((line, index) => {
    const cells = splitBankCsvLine(line, separator);
    const date = cells[indexes.date] || "";
    const name = cells[indexes.name] || "";
    const purpose = cells[indexes.purpose] || "";
    const amountRaw = cells[indexes.amount] || "";
    const amount = parseBankAmount(amountRaw);
    if (!date || amount === null) return [];
    const fingerprint = buildBankTransactionFingerprint({
      date,
      name,
      purpose,
      amount,
    });

    return [
      {
        id: `BNK-${fingerprint}`,
        date,
        name,
        purpose,
        amount,
        currency: "EUR" as const,
        fingerprint,
        importedAt,
      },
    ];
  });
}

function findBankMatch(transaction: BankTransaction, invoices: BetaEntity[]) {
  const haystack = `${transaction.name} ${transaction.purpose}`.toLocaleLowerCase(
    "de-DE",
  );
  return (
    invoices.find((invoice) => {
      const invoiceNumber = (invoice.invoiceNumber || invoice.id).toLocaleLowerCase(
        "de-DE",
      );
      const amount = getInvoiceAmounts(invoice).grossAmount ?? invoice.amount;
      return (
        invoiceNumber &&
        haystack.includes(invoiceNumber) &&
        typeof amount === "number" &&
        Math.abs(Math.abs(transaction.amount) - Math.abs(amount)) < 0.01
      );
    }) ?? null
  );
}

function appendAuditEntry(
  action: BetaAuditAction,
  item: BetaEntity,
  details: Record<string, unknown> = {},
) {
  const user = readJson<BetaUser | null>(USER_KEY, null);
  const entry: BetaAuditEntry = {
    id: crypto.randomUUID(),
    action,
    entityType: "invoice",
    entityId: item.id,
    entityNumber: item.invoiceNumber || item.id,
    timestamp: new Date().toISOString(),
    userEmail: user?.email,
    userRole: user?.role,
    details,
  };

  const journal = readAuditJournal();
  const signedEntry = signAuditEntry(entry, journal[0]?.entryHash);
  saveAuditJournal([signedEntry, ...journal].slice(0, 1000));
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

function formatAmount(value?: number) {
  if (typeof value !== "number") return null;
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(value);
}

function parseLocalAmountInput(value: string):
  | { ok: true; value: number | null }
  | { ok: false } {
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

function getStatusBadgeClass(status: string) {
  const normalizedStatus = status.toLocaleLowerCase("de-DE");

  if (
    ["bezahlt", "erledigt", "angenommen", "abgeschlossen", "geprüft"].includes(
      normalizedStatus,
    )
  ) {
    return "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200";
  }

  if (
    ["offen", "entwurf", "geplant", "aktiv", "verfügbar"].includes(
      normalizedStatus,
    )
  ) {
    return "bg-blue-50 text-blue-700 ring-1 ring-blue-200";
  }

  if (
    ["pausiert", "gesendet", "exportiert", "interessent"].includes(
      normalizedStatus,
    )
  ) {
    return "bg-amber-50 text-amber-700 ring-1 ring-amber-200";
  }

  if (["abgesagt", "archiviert"].includes(normalizedStatus)) {
    return "bg-slate-100 text-slate-600 ring-1 ring-slate-200";
  }

  return "bg-muted text-muted-foreground";
}

function getFileNameFromPath(filePath: string) {
  return filePath.split(/[\\/]/).filter(Boolean).pop() || "Dokument";
}

function getDocumentPath(item: BetaEntity) {
  return item.documentSource === "imported"
    ? item.documentPath
    : item.originalPath || item.documentPath;
}

function sanitizeBackupFilename(value: unknown) {
  const fallback = "Dokument";
  if (typeof value !== "string") return fallback;

  const filename = getFileNameFromPath(value)
    .split("")
    .map((char) => (char.charCodeAt(0) < 32 || /[<>:"|?*]/.test(char) ? "_" : char))
    .join("")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 128);

  return filename || fallback;
}

function isLikelyBase64(value: unknown) {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= Math.ceil(MAX_BACKUP_DOCUMENT_BYTES / 3) * 4 + 4 &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(value)
  );
}

function normalizeBackupDocumentFile(
  value: unknown,
  knownDocumentIds: Set<string>,
): BetaBackupFile | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Partial<BetaBackupFile>;

  if (
    typeof source.documentId !== "string" ||
    !knownDocumentIds.has(source.documentId) ||
    !isLikelyBase64(source.dataBase64)
  ) {
    return null;
  }

  const size =
    typeof source.size === "number" &&
    Number.isFinite(source.size) &&
    source.size >= 0 &&
    source.size <= MAX_BACKUP_DOCUMENT_BYTES
      ? Math.round(source.size)
      : undefined;

  if (typeof source.size === "number" && size === undefined) {
    return null;
  }

  const sourceType =
    source.source === "linked" || source.source === "imported"
      ? source.source
      : "imported";

  return {
    documentId: source.documentId,
    filename: sanitizeBackupFilename(source.filename),
    source: sourceType,
    mimeType: typeof source.mimeType === "string" ? source.mimeType : undefined,
    size,
    dataBase64: source.dataBase64,
  };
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

function isInvoiceOverdue(item: BetaEntity, now = new Date()) {
  if (item.status === "Bezahlt" || item.status === "Gutschrift" || item.paidAt) {
    return false;
  }
  if (!item.dueDate) return false;
  const dueDate = new Date(`${item.dueDate}T23:59:59`);
  return Number.isFinite(dueDate.getTime()) && dueDate < now;
}

function isIncompleteInvoiceField(value: unknown) {
  const normalized = String(value ?? "").trim().toLocaleLowerCase("de-DE");
  if (!normalized) return true;
  return (
    normalized.includes("bitte ergänzen") ||
    normalized.includes("bitte ersetzen") ||
    normalized.includes("adresse bitte")
  );
}

function isValidIsoDate(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

function isIsoDateBefore(left: unknown, right: unknown) {
  if (!isValidIsoDate(left) || !isValidIsoDate(right)) return false;
  return String(left) < String(right);
}

function isNumberInRange(value: unknown, min: number, max: number) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
  );
}

function getNumberInRange(value: unknown, min: number, max: number, fallback: number) {
  return isNumberInRange(value, min, max) ? (value as number) : fallback;
}

function isValidInvoiceNumber(value: unknown) {
  if (isIncompleteInvoiceField(value)) return false;
  const normalized = String(value ?? "").trim();
  return /^[A-Za-z0-9][A-Za-z0-9._/-]{1,39}$/.test(normalized);
}

function getInvoiceRequiredFieldStatus(item: BetaEntity) {
  const requiredFields = [
    ["Leistendes Unternehmen", item.supplierName],
    ["Anschrift leistendes Unternehmen", item.supplierAddress],
    ["Steuernummer oder USt-IdNr.", item.supplierTaxId],
    ["Rechnungsempfänger", item.recipientName],
    ["Anschrift Rechnungsempfänger", item.recipientAddress],
    ["Rechnungsnummer", item.invoiceNumber || item.id],
    ["Ausstellungsdatum", item.date],
    ["Leistungsdatum", item.serviceDate],
    ["Fälligkeitsdatum", item.dueDate],
    ["Leistungsbeschreibung", item.serviceDescription || item.subtitle],
    ["Nettoentgelt", typeof item.amount === "number" ? String(item.amount) : ""],
    ["Steuersatz", typeof item.taxRate === "number" ? String(item.taxRate) : ""],
  ] as const;
  const missing = requiredFields
    .filter(([, value]) => isIncompleteInvoiceField(value))
    .map(([label]) => label as string);
  const addMissing = (label: string) => {
    if (!missing.includes(label)) missing.push(label);
  };

  if (!isValidIsoDate(item.date)) addMissing("Ausstellungsdatum");
  if (!isValidIsoDate(item.serviceDate)) addMissing("Leistungsdatum");
  if (!isValidIsoDate(item.dueDate)) addMissing("Fälligkeitsdatum");
  if (!isValidInvoiceNumber(item.invoiceNumber || item.id)) {
    addMissing("Rechnungsnummer");
  }

  if (
    typeof item.amount !== "number" ||
    !Number.isFinite(item.amount) ||
    (isCorrectionInvoice(item) ? item.amount >= 0 : item.amount <= 0)
  ) {
    addMissing("Nettoentgelt");
  }
  if (!isNumberInRange(item.taxRate, 0, MAX_DISCOUNT_PERCENT)) {
    addMissing("Steuersatz");
  }
  if (!isNumberInRange(item.paymentTermsDays, 0, MAX_PAYMENT_TERMS_DAYS)) {
    addMissing("Zahlungsziel");
  }
  if (!isNumberInRange(item.discountPercent ?? 0, 0, MAX_DISCOUNT_PERCENT)) {
    addMissing("Rabatt/Skonto");
  }
  if (!isNumberInRange(item.discountDays ?? 0, 0, MAX_DISCOUNT_DAYS)) {
    addMissing("Skontofrist");
  }
  if (
    isNumberInRange(item.paymentTermsDays, 0, MAX_PAYMENT_TERMS_DAYS) &&
    isNumberInRange(item.discountDays ?? 0, 0, MAX_DISCOUNT_DAYS) &&
    typeof item.discountDays === "number" &&
    item.discountDays > 0 &&
    typeof item.paymentTermsDays === "number" &&
    item.discountDays > item.paymentTermsDays
  ) {
    addMissing("Skontofrist");
  }
  if (isIsoDateBefore(item.dueDate, item.date)) {
    addMissing("Fälligkeitsdatum");
  }

  const hasZeroTaxRate = typeof item.taxRate === "number" && item.taxRate === 0;
  const hasTaxExplanation =
    !isIncompleteInvoiceField(item.taxExemptionNote) ||
    !isIncompleteInvoiceField(item.reverseChargeNote);

  if (hasZeroTaxRate && !hasTaxExplanation) {
    addMissing("Steuerhinweis bei 0 % Steuersatz");
  }

  return {
    complete: missing.length === 0,
    missing,
  };
}

function getInvoiceTaxRate(item: BetaEntity) {
  return getNumberInRange(item.taxRate, 0, MAX_DISCOUNT_PERCENT, 19);
}

function getInvoicePaymentTermsDays(item: BetaEntity) {
  return isNumberInRange(item.paymentTermsDays, 0, MAX_PAYMENT_TERMS_DAYS)
    ? Math.round(item.paymentTermsDays as number)
    : null;
}

function getInvoiceDiscountPercent(item: BetaEntity) {
  return getNumberInRange(
    item.discountPercent,
    0,
    MAX_DISCOUNT_PERCENT,
    0,
  );
}

function getInvoiceDiscountDays(item: BetaEntity) {
  if (!isNumberInRange(item.discountDays ?? 0, 0, MAX_DISCOUNT_DAYS)) {
    return null;
  }
  const discountDays = Math.round((item.discountDays ?? 0) as number);
  const paymentTermsDays = getInvoicePaymentTermsDays(item);
  if (discountDays > 0 && paymentTermsDays !== null && discountDays > paymentTermsDays) {
    return null;
  }
  return discountDays;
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

function getInvoiceAmounts(item: BetaEntity) {
  const netAmount = typeof item.amount === "number" ? item.amount : null;
  const taxRate = getInvoiceTaxRate(item);
  const discountPercent = getInvoiceDiscountPercent(item);
  const taxAmount =
    netAmount === null ? null : Math.round(netAmount * taxRate) / 100;
  const grossAmount =
    netAmount === null || taxAmount === null
      ? null
      : Math.round((netAmount + taxAmount) * 100) / 100;
  const discountAmount =
    grossAmount === null || discountPercent <= 0
      ? null
      : Math.round(grossAmount * discountPercent) / 100;
  const payableWithDiscount =
    grossAmount === null || discountAmount === null
      ? null
      : Math.round((grossAmount - discountAmount) * 100) / 100;

  return {
    netAmount,
    taxRate,
    taxAmount,
    grossAmount,
    discountAmount,
    payableWithDiscount,
  };
}

function getInvoiceDiscountDueDate(item: BetaEntity) {
  const discountDays = getInvoiceDiscountDays(item);
  if (discountDays === null || discountDays <= 0) return undefined;
  return addDaysToIsoDate(item.date, Math.round(discountDays));
}

function getQuotePaymentTermsDays(item: BetaEntity) {
  return isNumberInRange(item.paymentTermsDays, 0, MAX_PAYMENT_TERMS_DAYS)
    ? Math.round(item.paymentTermsDays as number)
    : null;
}

function getQuoteDiscountPercent(item: BetaEntity) {
  return getNumberInRange(item.discountPercent, 0, MAX_DISCOUNT_PERCENT, 0);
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

function getQuoteAmounts(item: BetaEntity) {
  const baseAmount = typeof item.amount === "number" ? item.amount : null;
  const discountPercent = getQuoteDiscountPercent(item);
  const discountAmount =
    baseAmount === null || discountPercent <= 0
      ? null
      : Math.round(baseAmount * discountPercent) / 100;
  const amountAfterDiscount =
    baseAmount === null || discountAmount === null
      ? baseAmount
      : Math.round((baseAmount - discountAmount) * 100) / 100;

  return { baseAmount, discountPercent, discountAmount, amountAfterDiscount };
}

function getQuoteExportDetails(item: BetaEntity) {
  const amounts = getQuoteAmounts(item);
  const conditionWarnings = getQuoteConditionWarnings(item);

  return {
    quote: {
      validUntil: item.quoteValidUntil,
      paymentTermsDays: getQuotePaymentTermsDays(item),
      discountPercent: amounts.discountPercent,
      baseAmount: amounts.baseAmount,
      discountAmount: amounts.discountAmount,
      amountAfterDiscount: amounts.amountAfterDiscount,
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

function getInvoiceExportDetails(item: BetaEntity) {
  const requiredFieldStatus = getInvoiceRequiredFieldStatus(item);
  const amounts = getInvoiceAmounts(item);
  const billingProfile = readBillingProfile();
  const conditionWarnings = getInvoiceConditionWarnings(item);

  return {
    requiredFieldStatus,
    supplier: {
      name: item.supplierName,
      address: item.supplierAddress,
      taxId: item.supplierTaxId,
    },
    recipient: {
      name: item.recipientName,
      address: item.recipientAddress,
    },
    payment: {
      bankName: billingProfile.bankName,
      iban: billingProfile.iban,
      bic: billingProfile.bic,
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

async function collectDocumentFilesForBackup(store: BetaStore) {
  const capabilities = getAppCapabilities("desktop-beta");
  const documentFiles: BetaBackupFile[] = [];
  const documentFileWarnings: string[] = [];

  if (!capabilities.canReadLocalFiles || !window.desktop?.readFile) {
    const hasFileDocuments = store.documents.some(
      (item) => item.documentSource === "imported" || item.documentSource === "linked",
    );
    if (hasFileDocuments) {
      documentFileWarnings.push(
        "Dateiinhalte konnten in dieser Umgebung nicht gelesen werden.",
      );
    }
    return { documentFiles, documentFileWarnings };
  }

  for (const item of store.documents) {
    if (item.documentSource !== "imported" && item.documentSource !== "linked") {
      continue;
    }

    const targetPath = getDocumentPath(item);
    if (!targetPath) {
      documentFileWarnings.push(`${item.id}: kein Dateipfad vorhanden.`);
      continue;
    }

    const result = await window.desktop.readFile(targetPath);
    if (!result.ok || !result.dataBase64) {
      documentFileWarnings.push(
        `${item.id}: Datei konnte nicht in die Sicherung aufgenommen werden.`,
      );
      continue;
    }

    documentFiles.push({
      documentId: item.id,
      filename: result.name || item.title || getFileNameFromPath(targetPath),
      source: item.documentSource,
      mimeType: result.mimeType || item.mimeType,
      size: result.size ?? item.fileSize,
      dataBase64: result.dataBase64,
    });
  }

  return { documentFiles, documentFileWarnings };
}

async function buildBetaBackup(): Promise<BetaBackupPayload> {
  const store = readBetaStore();
  const { documentFiles, documentFileWarnings } =
    await collectDocumentFilesForBackup(store);

  return {
    app: "Bauplan Buddy",
    type: "desktop-beta-backup",
    schemaVersion: BETA_BACKUP_SCHEMA_VERSION,
    version: "0.0.2-beta.17",
    exportedAt: new Date().toISOString(),
    store,
    printSettings: readPrintSettings(),
    billingProfile: readBillingProfile(),
    conditionCounts: getLocalConditionCounts(store),
    numbering: readNumberingState(store),
    auditJournal: readAuditJournal(),
    bankTransactions: readBankTransactions(),
    documentStorage:
      "Metadaten, Dateipfade und verfügbare lokale Dokumentdateien werden gesichert.",
    documentFiles,
    documentFileWarnings,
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

function downloadBetaSupportReport() {
  const store = readBetaStore();
  const user = readJson<BetaUser | null>(USER_KEY, null);
  const printSettings = readPrintSettings();
  const billingProfile = readBillingProfile();
  const numbering = readNumberingState(store);
  const auditJournal = readAuditJournal();
  const auditChain = validateAuditJournalChain(auditJournal);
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
    },
    conditionCounts,
    documentCounts: {
      imported: store.documents.filter((item) => item.documentSource === "imported")
        .length,
      linked: store.documents.filter((item) => item.documentSource === "linked")
        .length,
      missing: store.documents.filter((item) => item.missing).length,
      assigned: store.documents.filter((item) => item.projectId || item.customerId)
        .length,
    },
    auditCounts: {
      entries: auditJournal.length,
      invoiceEvents: auditJournal.filter((entry) => entry.entityType === "invoice")
        .length,
      lastEntryAt: auditJournal[0]?.timestamp,
      chainValid: auditChain.valid,
      chainChecked: auditChain.checked,
      chainInvalidEntries: auditChain.invalidEntries.length,
    },
    numbering: {
      invoiceNext: numbering.invoiceNext,
      creditNext: numbering.creditNext,
    },
    bankImport: {
      transactions: readBankTransactions().length,
      matched: readBankTransactions().filter((item) => item.matchedInvoiceId)
        .length,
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
      supplierTaxIdSet: Boolean(billingProfile.supplierTaxId.trim()),
      bankNameSet: Boolean(billingProfile.bankName.trim()),
      ibanSet: Boolean(billingProfile.iban.trim()),
      bicSet: Boolean(billingProfile.bic.trim()),
      paymentNoteSet: Boolean(billingProfile.paymentNote.trim()),
      defaultTaxRate: billingProfile.defaultTaxRate,
      defaultPaymentTermsDays: billingProfile.defaultPaymentTermsDays,
    },
  });
}

function downloadBetaComplianceExport() {
  const store = readBetaStore();
  const auditJournal = readAuditJournal();
  const bankTransactions = readBankTransactions();
  const numbering = readNumberingState(store);
  const auditChain = validateAuditJournalChain(auditJournal);
  const conditionCounts = getLocalConditionCounts(store);

  downloadJsonFile("bauplan-buddy-beta-rechnungs-audit-export", {
    app: "Bauplan Buddy",
    type: "desktop-beta-invoice-audit-export",
    version: "0.0.2-beta.17",
    exportedAt: new Date().toISOString(),
    notice:
      "Lokaler Beta-Pruefexport. Keine GoBD-, E-Rechnungs- oder steuerliche Produktivfreigabe.",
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
    bankTransactions,
    summary: {
      invoices: store.invoices.length,
      finalizedInvoices: store.invoices.filter(isFinalizedInvoice).length,
      corrections: store.invoices.filter(isCorrectionInvoice).length,
      auditEntries: auditJournal.length,
      bankTransactions: bankTransactions.length,
      matchedBankTransactions: bankTransactions.filter(
        (transaction) => transaction.matchedInvoiceId,
      ).length,
      remindedInvoices: store.invoices.filter((invoice) => invoice.reminderLevel)
        .length,
      incompleteInvoices: conditionCounts.incompleteInvoices,
      invoicesWithConditionWarnings: conditionCounts.invoicesWithWarnings,
    },
  });
}

function downloadBetaEntityExport(entityKey: keyof BetaStore, item: BetaEntity) {
  const store = readBetaStore();
  const exportLabels: Record<keyof BetaStore, string> = {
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
      eInvoiceReady: false,
      automaticBankSync: false,
      requiredFieldsComplete:
        entityKey === "invoices"
          ? getInvoiceRequiredFieldStatus(item).complete
          : undefined,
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
    invoiceDetails:
      entityKey === "invoices" ? getInvoiceExportDetails(item) : undefined,
    record: item,
  });
}

async function restoreDocumentFilesFromBackup(
  store: BetaStore,
  documentFiles: BetaBackupFile[],
) {
  const capabilities = getAppCapabilities("desktop-beta");
  const documentFileWarnings: string[] = [];

  if (
    !documentFiles.length ||
    !capabilities.canWriteLocalFiles ||
    !window.desktop?.writeFile
  ) {
    return {
      store,
      documentFileWarnings:
        documentFiles.length && (!capabilities.canWriteLocalFiles || !window.desktop?.writeFile)
          ? ["Dokumentdateien konnten in dieser Umgebung nicht wiederhergestellt werden."]
          : [],
    };
  }

  const knownDocumentIds = new Set(store.documents.map((item) => item.id));
  const safeDocumentFiles: BetaBackupFile[] = [];
  let invalidDocumentFileCount = 0;

  for (const file of documentFiles) {
    const normalized = normalizeBackupDocumentFile(file, knownDocumentIds);
    if (normalized) {
      safeDocumentFiles.push(normalized);
    } else {
      invalidDocumentFileCount += 1;
    }
  }

  if (invalidDocumentFileCount > 0) {
    documentFileWarnings.push(
      `${invalidDocumentFileCount} Dokumentdatei-Eintr${
        invalidDocumentFileCount === 1 ? "ag" : "äge"
      } aus der Datensicherung ${
        invalidDocumentFileCount === 1 ? "wurde" : "wurden"
      } wegen ungültiger Metadaten übersprungen.`,
    );
  }

  if (!safeDocumentFiles.length) return { store, documentFileWarnings };

  const restoredById = new Map<string, BetaBackupFile & { path: string }>();

  for (const file of safeDocumentFiles) {
    const safeName = `${Date.now()}-${file.documentId}-${file.filename}`;
    const result = await window.desktop.writeFile(safeName, file.dataBase64);
    if (result.ok && result.path) {
      restoredById.set(file.documentId, {
        ...file,
        path: result.path,
        mimeType: file.mimeType || result.mimeType,
      });
    } else {
      documentFileWarnings.push(
        `${file.documentId}: Dokumentdatei konnte nicht wiederhergestellt werden.`,
      );
    }
  }

  if (!restoredById.size) return { store, documentFileWarnings };

  return {
    store: {
      ...store,
      documents: store.documents.map((item) => {
        const restored = restoredById.get(item.id);
        if (!restored) return item;

        return {
          ...item,
          title: item.title || restored.filename,
          subtitle: "Aus Datensicherung wiederhergestellt",
          documentSource: "imported" as const,
          documentPath: restored.path,
          originalPath: item.originalPath,
          fileSize: restored.size,
          mimeType: restored.mimeType,
          missing: false,
        };
      }),
    },
    documentFileWarnings,
  };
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

function getPrintLogoPreviewClass(settings: PrintSettings) {
  const sizeClass =
    settings.logoSize === "small"
      ? "max-h-9 max-w-16"
      : settings.logoSize === "large"
        ? "max-h-16 max-w-32"
        : "max-h-12 max-w-24";

  return `${sizeClass} object-contain`;
}

function getPrintBrandPreviewClass(settings: PrintSettings) {
  return settings.logoPlacement === "above"
    ? "flex min-w-0 flex-col items-start gap-2"
    : "flex min-w-0 items-start gap-3";
}

function renderPrintLogoHtml(settings: PrintSettings) {
  if (!settings.logoDataUrl) return "";

  const alt = settings.logoName
    ? `Logo ${settings.logoName}`
    : "Logo";

  return `<img class="${getPrintLogoClass(settings)}" src="${escapeHtml(settings.logoDataUrl)}" alt="${escapeHtml(alt)}" />`;
}

function getPrintLayout(settings: PrintSettings) {
  const paper =
    settings.paperSize === "Letter"
      ? { portraitWidth: "216mm", portraitHeight: "279mm" }
      : { portraitWidth: "210mm", portraitHeight: "297mm" };
  const marginMm =
    settings.marginPreset === "compact"
      ? 12
      : settings.marginPreset === "wide"
        ? 24
        : 18;
  const isLandscape = settings.orientation === "landscape";

  return {
    pageWidth: isLandscape ? paper.portraitHeight : paper.portraitWidth,
    pageHeight: isLandscape ? paper.portraitWidth : paper.portraitHeight,
    marginMm,
    label: `${settings.paperSize}, ${
      isLandscape ? "Querformat" : "Hochformat"
    }, ${settings.marginPreset === "compact" ? "schmale" : settings.marginPreset === "wide" ? "breite" : "normale"} Ränder`,
  };
}

function openBetaPrintPreview(
  entityKey: keyof BetaStore,
  item: BetaEntity,
  notify?: (message: string) => void,
) {
  const store = readBetaStore();
  const printSettings = readPrintSettings();
  const printLayout = getPrintLayout(printSettings);
  const documentLabels: Record<keyof BetaStore, string> = {
    projects: "Projekt",
    quotes: "Angebot",
    invoices: "Rechnung",
    customers: "Kunde",
    appointments: "Termin",
    documents: "Dokument",
  };
  const amount = formatAmount(item.amount);
  const context = getEntityExportContext(item, store);
  const quoteDetails =
    entityKey === "quotes" ? getQuoteExportDetails(item) : null;
  const quoteAmounts = quoteDetails ? getQuoteAmounts(item) : null;
  const invoiceDetails =
    entityKey === "invoices" ? getInvoiceExportDetails(item) : null;
  const invoiceAmounts = invoiceDetails ? getInvoiceAmounts(item) : null;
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
    <button type="button" onclick="window.print()">Drucker-Einstellungen &ouml;ffnen</button>
    <button type="button" onclick="window.close()">Schließen</button>
  </div>
  <main class="page">
    <header>
      <div class="${getPrintBrandClass(printSettings)}">
        ${renderPrintLogoHtml(printSettings)}
        <div>${formatPrintBlock(printSettings.letterhead)}</div>
      </div>
      <div class="doc-type">Lokale Druckansicht<br />${documentLabels[entityKey]}<br />${printLayout.label}</div>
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
        quoteDetails.quote.discountPercent && quoteDetails.quote.discountPercent > 0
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
        invoiceDetails.invoice.discountPercent && invoiceDetails.invoice.discountPercent > 0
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
        invoiceDetails.payment.note
          ? `<dt>Zahlungsdaten</dt><dd>${formatPrintBlock(
              [
                invoiceDetails.payment.bankName
                  ? `Bank: ${invoiceDetails.payment.bankName}`
                  : "",
                invoiceDetails.payment.iban
                  ? `IBAN: ${invoiceDetails.payment.iban}`
                  : "",
                invoiceDetails.payment.bic ? `BIC: ${invoiceDetails.payment.bic}` : "",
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
    <div class="notice">
      Druckansicht zur Prüfung von Briefkopf, Brieffuß und Drucklayout.
      Vor produktiver Nutzung Pflichtangaben und finale PDF-Ausgabe prüfen.
      ${
        invoiceDetails && !invoiceDetails.requiredFieldStatus.complete
          ? `<br />Fehlende Pflichtangaben: ${escapeHtml(invoiceDetails.requiredFieldStatus.missing.join(", "))}.`
          : ""
      }
      ${
        invoiceDetails?.invoice.finalizedAt
          ? "<br />Diese Rechnung wurde lokal finalisiert und ist in der App fuer Bearbeitung gesperrt."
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
  preview.focus();
}

function openPrintSettingsTestPreview() {
  openBetaPrintPreview("invoices", {
    id: "DRUCK-VORSCHAU",
    title: "Drucklayout-Vorschau",
    subtitle:
      "Ansicht für Briefkopf, Brieffuß, Papierformat und Druckränder.",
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

  const saveStore = (next: BetaStore) => {
    setStore(next);
    localStorage.setItem(STORE_KEY, JSON.stringify(next));
  };

  const addEntity = (key: keyof BetaStore, title: string) => {
    const prefix: Record<keyof BetaStore, string> = {
      projects: "PRJ",
      quotes: "ANG",
      invoices: "RE",
      customers: "KND",
      appointments: "TER",
      documents: "DOK",
    };
    const initialStatus: Record<keyof BetaStore, string> = {
      projects: "Aktiv",
      quotes: "Entwurf",
      invoices: "Entwurf",
      customers: "Aktiv",
      appointments: "Geplant",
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
            supplierTaxId: billingProfile.supplierTaxId,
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
    const nextList = [nextEntity, ...store[key]];
    saveStore({ ...store, [key]: nextList });
    if (key === "invoices") {
      appendAuditEntry("invoice.created", nextEntity, {
        status: nextEntity.status,
        invoiceNumber: nextEntity.invoiceNumber,
      });
    }
  };

  const updateEntityStatus = (
    key: keyof BetaStore,
    id: string,
    status: string,
  ) => {
    const currentItem = store[key].find((item) => item.id === id);
    if (!currentItem) return;

    const now = new Date().toISOString();
    const bankMatch =
      key === "invoices" && status === "Bezahlt"
        ? readBankTransactions().find(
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
    saveStore({
      ...store,
      [key]: store[key].map((item) =>
        item.id === id
          ? (() => {
              const nextItem = {
              ...item,
              status:
                isFinalizedInvoice(item) && key === "invoices" && status !== "Bezahlt"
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
                  ? item.paymentSource || (bankMatch ? "bank_match" : "manual")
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
    });
    if (
      key === "invoices" &&
      currentItem &&
      status === "Finalisiert" &&
      !isFinalizedInvoice(currentItem)
    ) {
      appendAuditEntry("invoice.finalized", currentItem, {
        previousStatus: currentItem.status,
        nextStatus: "Finalisiert",
      });
    }
    if (
      key === "invoices" &&
      currentItem &&
      status === "Bezahlt" &&
      !currentItem.paidAt &&
      updatedInvoiceForAudit
    ) {
      appendAuditEntry("invoice.payment_confirmed", updatedInvoiceForAudit, {
        previousStatus: currentItem.status,
        nextStatus: "Bezahlt",
        paymentSource: updatedInvoiceForAudit.paymentSource,
        bankTransactionId: bankMatch?.id,
      });
    }
    if (
      key === "invoices" &&
      currentItem &&
      status !== "Bezahlt" &&
      currentItem.paidAt &&
      updatedInvoiceForAudit
    ) {
      appendAuditEntry("invoice.payment_reversed", updatedInvoiceForAudit, {
        previousStatus: currentItem.status,
        nextStatus: updatedInvoiceForAudit.status,
        previousPaidAt: currentItem.paidAt,
        previousPaymentSource: currentItem.paymentSource,
      });
    }
  };

  const updateEntityTitle = (
    key: keyof BetaStore,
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
    if (
      key === "invoices" &&
      typeof updates.invoiceNumber === "string" &&
      findDuplicateInvoiceNumber(store.invoices, updates.invoiceNumber, id)
    ) {
      notify?.("Diese Rechnungsnummer ist bereits vergeben.");
      return;
    }

    saveStore({
      ...store,
      [key]: store[key].map((item) =>
        item.id === id
          ? {
              ...item,
              ...updates,
              title: nextTitle,
              subtitle:
                subtitle === undefined
                  ? item.subtitle
                  : nextSubtitle || "Keine Beschreibung",
              amount:
                amount === undefined
                  ? item.amount
                  : amount === null
                    ? undefined
                    : amount,
            }
          : item,
      ),
    });
    if (key === "invoices" && currentItem && !isFinalizedInvoice(currentItem)) {
      appendAuditEntry("invoice.updated", {
        ...currentItem,
        ...updates,
        title: nextTitle,
        subtitle:
          subtitle === undefined
            ? currentItem.subtitle
            : nextSubtitle || "Keine Beschreibung",
        amount:
          amount === undefined
            ? currentItem.amount
            : amount === null
              ? undefined
              : amount,
      }, {
        changedFields: Object.keys(updates).concat([
          "title",
          ...(subtitle === undefined ? [] : ["subtitle"]),
          ...(amount === undefined ? [] : ["amount"]),
        ]),
      });
    }
  };

  const recordInvoiceReminder = (id: string) => {
    const currentItem = store.invoices.find((item) => item.id === id);
    if (!currentItem) return;
    if (!isInvoiceOverdue(currentItem)) {
      notify?.("Mahnung ist nur für überfällige, unbezahlte Rechnungen möglich.");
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
    saveStore({
      ...store,
      invoices: store.invoices.map((item) => (item.id === id ? nextItem : item)),
    });
    appendAuditEntry("invoice.reminder_recorded", nextItem, {
      previousReminderLevel: currentItem.reminderLevel ?? 0,
      nextReminderLevel,
      reminderDate,
    });
    notify?.(`Mahnstufe ${nextReminderLevel} wurde lokal erfasst.`);
  };

  const updateEntityRelation = (
    key: keyof BetaStore,
    id: string,
    relation: "customerId" | "projectId",
    value: string,
  ) => {
    const nextValue = value || undefined;
    saveStore({
      ...store,
      [key]: store[key].map((item) =>
        item.id === id ? { ...item, [relation]: nextValue } : item,
      ),
    });
  };

  const deleteEntity = (key: keyof BetaStore, id: string) => {
    const nextStore: BetaStore = {
      ...store,
      [key]: store[key].filter((item) => item.id !== id),
    };
    const relation =
      key === "customers" ? "customerId" : key === "projects" ? "projectId" : null;

    if (relation) {
      (Object.keys(nextStore) as Array<keyof BetaStore>).forEach((storeKey) => {
        nextStore[storeKey] = nextStore[storeKey].map((item) =>
          item[relation] === id ? { ...item, [relation]: undefined } : item,
        );
      });
    }

    saveStore(nextStore);
  };

  const createInvoiceCorrection = (id: string) => {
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
      date: now.slice(0, 10),
      invoiceNumber: nextInvoiceNumber,
      serviceDescription: `Gutschrift zu Rechnung ${source.invoiceNumber || source.id}`,
      finalizedAt: now,
      correctionOfInvoiceId: source.id,
      correctionCreatedAt: now,
    };

    saveStore({
      ...store,
      invoices: [correction, ...store.invoices],
    });
    appendAuditEntry("invoice.correction_created", correction, {
      originalInvoiceId: source.id,
      originalInvoiceNumber: source.invoiceNumber || source.id,
      correctionAmount: correction.amount,
    });
    notify?.("Gutschrift wurde lokal angelegt.");
  };

  const createInvoiceFromQuote = (id: string) => {
    const source = store.quotes.find((item) => item.id === id);
    if (!source) return;
    if (source.status !== "Angenommen") {
      notify?.("Rechnung kann nur aus einem angenommenen Angebot erzeugt werden.");
      return;
    }
    if (store.invoices.some((invoice) => invoice.quoteId === source.id)) {
      notify?.("Für dieses Angebot gibt es bereits eine Rechnung.");
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const billingProfile = readBillingProfile();
    const quoteAmounts = getQuoteAmounts(source);
    const customer = store.customers.find((item) => item.id === source.customerId);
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
      date: today,
      customerId: source.customerId,
      projectId: source.projectId,
      quoteId: source.id,
      invoiceNumber,
      supplierName: billingProfile.supplierName,
      supplierAddress: billingProfile.supplierAddress,
      supplierTaxId: billingProfile.supplierTaxId,
      recipientName: customer?.title || source.subtitle || "",
      recipientAddress: customer?.customerAddress || "",
      serviceDate: today,
      dueDate: addDaysToIsoDate(
        today,
        paymentTermsDays,
      ),
      paymentTermsDays,
      discountPercent: 0,
      discountDays: 0,
      taxRate: billingProfile.defaultTaxRate,
      serviceDescription: `Abrechnung zu Angebot ${source.id}: ${source.title}`,
    };

    saveStore({
      ...store,
      invoices: [nextInvoice, ...store.invoices],
    });
    appendAuditEntry("invoice.created", nextInvoice, {
      status: nextInvoice.status,
      invoiceNumber,
      sourceQuoteId: source.id,
      sourceQuoteTitle: source.title,
    });
    notify?.("Rechnung wurde aus dem Angebot lokal angelegt.");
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
      notify?.(writeResult.message || "Die Datei konnte nicht importiert werden.");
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
    saveStore({ ...store, documents: [nextDocument, ...store.documents] });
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
    saveStore({ ...store, documents: [nextDocument, ...store.documents] });
    notify?.("Dokument wurde verlinkt.");
  };

  const updateDocumentMissing = (id: string, missing: boolean) => {
    saveStore({
      ...store,
      documents: store.documents.map((item) =>
        item.id === id ? { ...item, missing } : item,
      ),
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
      notify?.("Die verknüpfte Datei wurde nicht gefunden. Bitte neu zuordnen.");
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
        notify?.(writeResult.message || "Die Datei konnte nicht importiert werden.");
        return;
      }
      nextDocumentPath = writeResult.path;
      nextFileSize = readResult.size;
      nextMimeType = readResult.mimeType || writeResult.mimeType;
    }

    saveStore({
      ...store,
      documents: store.documents.map((item) =>
        item.id === id
          ? {
              ...item,
              title:
                item.documentSource === "linked"
                  ? getFileNameFromPath(sourcePath)
                  : item.title,
              subtitle:
                item.documentSource === "imported"
                  ? "Importierte Datei neu zugeordnet"
                  : "Verlinkte lokale Datei",
              documentPath:
                item.documentSource === "imported" ? nextDocumentPath : undefined,
              originalPath: sourcePath,
              fileSize: nextFileSize,
              mimeType: nextMimeType,
              missing: false,
            }
          : item,
        ),
    });
    notify?.("Dokument wurde neu zugeordnet.");
  };

  return {
    store,
    addEntity,
    updateEntityStatus,
    updateEntityTitle,
    updateEntityRelation,
    deleteEntity,
    createInvoiceCorrection,
    createInvoiceFromQuote,
    recordInvoiceReminder,
    addImportedDocument,
    addLinkedDocument,
    openDocument,
    relinkDocument,
  };
}

function Shell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const capabilities = getAppCapabilities("desktop-beta");

  return (
    <SidebarProvider>
      <Sidebar variant="inset">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" asChild>
                <Link to="/dashboard">
                  <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                    <BarChart3 className="size-4" />
                  </div>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-semibold">Bauplan Buddy</span>
                    <span className="truncate text-xs text-sidebar-foreground/70">
                      Lokale Desktop-Version
                    </span>
                  </div>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
          <div className="px-4 py-2 text-xs text-sidebar-foreground/70">
            {capabilities.isLocalFirst
              ? "Lokal und offline nutzbar"
              : "Online-Modus aktiv"}
          </div>
        </SidebarHeader>

        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Arbeitsbereich</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = location.pathname === item.href;
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        tooltip={item.label}
                      >
                        <Link to={item.href}>
                          <Icon />
                          <span>{item.label}</span>
                        </Link>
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
        <header className="flex min-h-14 shrink-0 flex-col gap-2 border-b bg-background px-4 py-3 md:flex-row md:items-center md:gap-3 md:py-0">
          <SidebarTrigger
            aria-label="Seitenleiste umschalten"
            title="Seitenleiste umschalten"
          />
          <div>
            <p className="text-sm font-semibold">Bauplan Buddy Desktop</p>
            <p className="text-xs text-muted-foreground">
              Einsatzfähige Desktop-Version
            </p>
          </div>
          <nav
            aria-label="Mobile Navigation"
            className="flex gap-2 overflow-x-auto pb-1 md:hidden"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  className="inline-flex shrink-0 items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm"
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </header>
        <main className="px-4 py-4 sm:px-6 sm:py-6">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}

function DashboardPage({ store }: { store: BetaStore }) {
  const openInvoices = store.invoices.filter((item) => item.status !== "Bezahlt");
  const overdueInvoices = openInvoices.filter((item) => isInvoiceOverdue(item));
  const activeProjects = store.projects.filter((item) => item.status === "Aktiv");
  const draftQuotes = store.quotes.filter((item) => item.status === "Entwurf");
  const plannedAppointments = store.appointments.filter(
    (item) => item.status === "Geplant",
  );
  const openInvoiceTotal = openInvoices.reduce(
    (sum, item) => sum + (item.amount ?? 0),
    0,
  );
  const metrics: {
    label: string;
    value: string;
    detail: string;
    href: string;
    icon: typeof FolderOpen;
    accent: string;
  }[] = [
    {
      label: "Aktive Projekte",
      value: String(activeProjects.length),
      detail: `${store.projects.length} Projekte lokal gespeichert`,
      href: "/projects",
      icon: FolderOpen,
      accent: "border-l-teal-600 bg-teal-50/40",
    },
    {
      label: "Offene Angebote",
      value: String(draftQuotes.length),
      detail: `${store.quotes.length} Angebote insgesamt`,
      href: "/quotes",
      icon: FileText,
      accent: "border-l-amber-500 bg-amber-50/50",
    },
    {
      label: "Offene Rechnungen",
      value: formatAmount(openInvoiceTotal) ?? "0 €",
      detail: `${openInvoices.length} offen, ${overdueInvoices.length} überfällig`,
      href: "/invoices",
      icon: Receipt,
      accent: "border-l-rose-500 bg-rose-50/40",
    },
    {
      label: "Geplante Termine",
      value: String(plannedAppointments.length),
      detail: `${store.appointments.length} Termine im lokalen Kalender`,
      href: "/calendar",
      icon: Calendar,
      accent: "border-l-sky-500 bg-sky-50/40",
    },
  ];
  const quickActions = [
    { label: "Projekt anlegen", href: "/projects", icon: FolderOpen },
    { label: "Kunde erfassen", href: "/customers", icon: Users },
    { label: "Angebot schreiben", href: "/quotes", icon: FileText },
    { label: "Rechnung vorbereiten", href: "/invoices", icon: Receipt },
  ];
  const recent = [
    ...store.projects.slice(0, 1),
    ...store.quotes.slice(0, 1),
    ...store.invoices.slice(0, 1),
    ...store.appointments.slice(0, 1),
  ];
  const focusItems = [
    ...openInvoices.slice(0, 2),
    ...draftQuotes.slice(0, 2),
    ...plannedAppointments.slice(0, 2),
  ].slice(0, 4);

  return (
    <Page
      title="Dashboard"
      description="Lokaler Überblick über Projekte, Zahlungen und nächste Schritte."
    >
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <Card key={metric.label} className={cn("border-l-4", metric.accent)}>
              <CardContent className="space-y-4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">
                      {metric.label}
                    </p>
                    <p className="mt-2 text-3xl font-semibold tracking-tight">
                      {metric.value}
                    </p>
                  </div>
                  <span className="rounded-md border bg-background p-2 text-muted-foreground">
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-muted-foreground">{metric.detail}</p>
                  <Button variant="outline" size="sm" asChild>
                    <Link to={metric.href}>Öffnen</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Heute wichtig</CardTitle>
            <p className="text-sm text-muted-foreground">
              Offene Rechnungen, Angebotsentwürfe und geplante Termine.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            {focusItems.length ? (
              focusItems.map((item) => (
                <div
                  key={item.id}
                  className="grid gap-3 rounded-md border bg-background p-4 shadow-sm sm:grid-cols-[1fr_auto] sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{item.title}</p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs ${getStatusBadgeClass(item.status)}`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {item.id} - {item.subtitle}
                    </p>
                  </div>
                  {formatAmount(item.amount) ? (
                    <p className="font-semibold">{formatAmount(item.amount)}</p>
                  ) : null}
                </div>
              ))
            ) : (
              <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                Keine offenen Aufgaben vorhanden.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Schnellstart</CardTitle>
            <p className="text-sm text-muted-foreground">
              Direkt in die wichtigsten lokalen Arbeitsbereiche springen.
            </p>
          </CardHeader>
          <CardContent className="grid gap-2">
            {quickActions.map((action) => {
              const Icon = action.icon;
              return (
                <Button
                  key={action.href}
                  variant="outline"
                  className="justify-start gap-2"
                  asChild
                >
                  <Link to={action.href}>
                    <Icon className="h-4 w-4" />
                    {action.label}
                  </Link>
                </Button>
              );
            })}
          </CardContent>
        </Card>
      </section>

      <EntityList title="Aktuelle Aktivitäten" items={recent} />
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
    <div className="mx-auto max-w-7xl space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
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
  onRecordInvoiceReminder,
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
}: {
  title: string;
  description: string;
  entityKey: keyof BetaStore;
  items: BetaEntity[];
  onAdd: (title: string) => void;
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
  onRecordInvoiceReminder?: (id: string) => void;
  onImportDocument?: () => void;
  onLinkDocument?: () => void;
  onOpenDocument?: (id: string) => void;
  onRelinkDocument?: (id: string) => void;
  onNotify?: (message: string) => void;
  placeholder: string;
  statusOptions: string[];
  emptyText: string;
  exportable?: boolean;
  printable?: boolean;
  moduleSummary?: ReactNode;
  projects?: BetaEntity[];
  customers?: BetaEntity[];
  invoices?: BetaEntity[];
}) {
  const [draft, setDraft] = useState("");
  const [filter, setFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortMode, setSortMode] = useState<"newest" | "title" | "status">(
    "newest",
  );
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
    const nextItems = items.filter((item) =>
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

  return (
    <Page title={title} description={description}>
      <Card>
        <CardContent className="grid gap-3 p-4 xl:grid-cols-[minmax(260px,1fr)_minmax(0,500px)] xl:items-start">
          <div className="grid gap-2 sm:grid-cols-[minmax(220px,1fr)_auto]">
            <Input
              aria-label={placeholder}
              value={draft}
              placeholder={placeholder}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && draft.trim()) {
                  onAdd(draft.trim());
                  setDraft("");
                }
              }}
            />
            <Button
              onClick={() => {
                if (!draft.trim()) return;
                onAdd(draft.trim());
                setDraft("");
              }}
            >
              {entityCopy.addLabel}
            </Button>
            {entityKey === "documents" && onImportDocument ? (
              <Button
                variant="outline"
                onClick={onImportDocument}
              >
                Datei importieren
              </Button>
            ) : null}
            {entityKey === "documents" && onLinkDocument ? (
              <Button
                variant="outline"
                onClick={onLinkDocument}
              >
                Datei verlinken
              </Button>
            ) : null}
          </div>
          <div className="grid min-w-0 gap-2 md:grid-cols-[minmax(150px,1fr)_140px_160px]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                aria-label={`${title} filtern`}
                className="pl-9"
                value={filter}
                placeholder={`${title} filtern`}
                onChange={(event) => setFilter(event.target.value)}
              />
            </div>
            <div>
              <select
                aria-label={`${title} nach Status filtern`}
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
              >
                <option value="">Alle Status</option>
                {statusOptions.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <select
                aria-label={`${title} sortieren`}
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={sortMode}
                onChange={(event) =>
                  setSortMode(
                    event.target.value === "title" ||
                      event.target.value === "status"
                      ? event.target.value
                      : "newest",
                  )
                }
              >
                <option value="newest">Neueste zuerst</option>
                <option value="title">Name A-Z</option>
                <option value="status">Status A-Z</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 md:col-span-full">
              <p className="text-xs text-muted-foreground" role="status">
                {resultLabel}
              </p>
              {hasActiveFilter ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setFilter("");
                    setStatusFilter("");
                  }}
                >
                  Filter löschen
                </Button>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>
      {moduleSummary}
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
        onExport={exportable ? downloadBetaEntityExport : undefined}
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
    </Page>
  );
}

function ProjectModuleSummary({
  projects,
  customers,
}: {
  projects: BetaEntity[];
  customers: BetaEntity[];
}) {
  const active = projects.filter((item) => item.status === "Aktiv").length;
  const paused = projects.filter((item) => item.status === "Pausiert").length;
  const completed = projects.filter(
    (item) => item.status === "Abgeschlossen",
  ).length;
  const projectVolume = projects.reduce((sum, item) => sum + (item.amount ?? 0), 0);
  const newestProject = projects[0];
  const linkedProjects = projects.filter((item) => item.customerId).length;

  return (
    <section className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Projektstatus</CardTitle>
          <p className="text-sm text-muted-foreground">
            Lokaler Überblick über aktive, pausierte und abgeschlossene Projekte.
          </p>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          {[
            ["Aktiv", active],
            ["Pausiert", paused],
            ["Abgeschlossen", completed],
          ].map(([label, value]) => (
            <div key={label} className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">{label}</p>
              <p className="mt-1 text-2xl font-semibold">{value}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Projektkontext</CardTitle>
          <p className="text-sm text-muted-foreground">
            Projektvolumen, Kundenzuordnung und letzter Bearbeitungsstand.
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="rounded-md border bg-background p-3">
            <p className="text-sm text-muted-foreground">Lokales Projektvolumen</p>
            <p className="mt-1 text-2xl font-semibold">
              {formatAmount(projectVolume) ?? "0 €"}
            </p>
          </div>
          <div className="rounded-md border bg-background p-3">
            <p className="text-sm text-muted-foreground">Mit Kunde verknüpft</p>
            <p className="mt-1 text-2xl font-semibold">{linkedProjects}</p>
            <p className="text-xs text-muted-foreground">
              {customers.length} Kunden lokal verfügbar
            </p>
          </div>
          {newestProject ? (
            <div className="rounded-md bg-muted p-3 text-sm">
              <p className="font-medium">Zuletzt oben in der Liste</p>
              <p className="text-muted-foreground">
                {newestProject.id} - Status {newestProject.status}
              </p>
            </div>
          ) : (
            <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
              Noch kein Projekt vorhanden.
            </p>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function CustomerModuleSummary({
  customers,
  projects,
  quotes,
}: {
  customers: BetaEntity[];
  projects: BetaEntity[];
  quotes: BetaEntity[];
}) {
  const active = customers.filter((item) => item.status === "Aktiv").length;
  const prospects = customers.filter((item) => item.status === "Interessent").length;
  const archived = customers.filter((item) => item.status === "Archiviert").length;
  const linkedProjects = projects.filter((item) => item.customerId).length;
  const linkedQuotes = quotes.filter((item) => item.customerId).length;

  return (
    <section className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Kundenstatus</CardTitle>
          <p className="text-sm text-muted-foreground">
            Lokale Kundenbasis für Projekte und Angebote.
          </p>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          {[
            ["Aktiv", active],
            ["Interessent", prospects],
            ["Archiviert", archived],
          ].map(([label, value]) => (
            <div key={label} className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">{label}</p>
              <p className="mt-1 text-2xl font-semibold">{value}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Beziehungen</CardTitle>
          <p className="text-sm text-muted-foreground">
            Verknüpfte Projekte und Angebote bleiben lokal nachvollziehbar.
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">Lokale Projekte</p>
              <p className="mt-1 text-2xl font-semibold">{linkedProjects}</p>
            </div>
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">Lokale Angebote</p>
              <p className="mt-1 text-2xl font-semibold">{linkedQuotes}</p>
            </div>
          </div>
          <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
            Kundendaten bleiben lokal gespeichert und sind nach
            Reload oder Desktop-Neustart weiter verfügbar.
          </p>
        </CardContent>
      </Card>
    </section>
  );
}

function QuoteModuleSummary({
  quotes,
  projects,
  customers,
}: {
  quotes: BetaEntity[];
  projects: BetaEntity[];
  customers: BetaEntity[];
}) {
  const draft = quotes.filter((item) => item.status === "Entwurf").length;
  const sent = quotes.filter((item) => item.status === "Gesendet").length;
  const accepted = quotes.filter((item) => item.status === "Angenommen").length;
  const quoteVolume = quotes.reduce((sum, item) => sum + (item.amount ?? 0), 0);
  const linkedQuotes = quotes.filter((item) => item.customerId || item.projectId).length;

  return (
    <section className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Angebotspipeline</CardTitle>
          <p className="text-sm text-muted-foreground">
            Lokale Angebotsstände von Entwurf bis Annahme.
          </p>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          {[
            ["Entwurf", draft],
            ["Gesendet", sent],
            ["Angenommen", accepted],
          ].map(([label, value]) => (
            <div key={label} className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">{label}</p>
              <p className="mt-1 text-2xl font-semibold">{value}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Ausgabe & Kontext</CardTitle>
          <p className="text-sm text-muted-foreground">
            Angebote können lokal als Exportdatei gesichert werden.
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="rounded-md border bg-background p-3">
            <p className="text-sm text-muted-foreground">Lokales Angebotsvolumen</p>
            <p className="mt-1 text-2xl font-semibold">
              {formatAmount(quoteVolume) ?? "0 €"}
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            <div className="rounded-md bg-muted p-3 text-sm">
              <p className="font-medium">Verknüpfte Angebote</p>
              <p className="text-muted-foreground">
                {linkedQuotes} mit Kunde oder Projekt. Basis: {customers.length}{" "}
                Kunden, {projects.length} Projekte.
              </p>
            </div>
            <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
              Die lokale Druckansicht und Exportdatei sind für die
              Vorabprüfung verfügbar.
            </p>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}

function InvoiceModuleSummary({
  invoices,
  quotes,
  projects,
  customers,
}: {
  invoices: BetaEntity[];
  quotes: BetaEntity[];
  projects: BetaEntity[];
  customers: BetaEntity[];
}) {
  const open = invoices.filter((item) => item.status === "Offen");
  const paid = invoices.filter((item) => item.status === "Bezahlt").length;
  const exported = invoices.filter((item) => item.status === "Exportiert").length;
  const finalized = invoices.filter((item) => isFinalizedInvoice(item)).length;
  const overdue = invoices.filter((item) => isInvoiceOverdue(item)).length;
  const openVolume = open.reduce((sum, item) => sum + (item.amount ?? 0), 0);
  const totalVolume = invoices.reduce((sum, item) => sum + (item.amount ?? 0), 0);
  const linkedInvoices = invoices.filter(
    (item) => item.customerId || item.projectId,
  ).length;

  return (
    <section className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Rechnungsstatus</CardTitle>
          <p className="text-sm text-muted-foreground">
            Lokale Ausgangsrechnungen mit Status, Summen und Kontext.
          </p>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          {[
            ["Offen", open.length],
            ["Bezahlt", paid],
            ["Exportiert", exported],
            ["Finalisiert", finalized],
            ["Überfällig", overdue],
          ].map(([label, value]) => (
            <div key={label} className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">{label}</p>
              <p className="mt-1 text-2xl font-semibold">{value}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Druck & Summen</CardTitle>
          <p className="text-sm text-muted-foreground">
            Rechnungen nutzen das lokale Drucklayout mit Briefkopf und Brieffuß.
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">Offene Summe</p>
              <p className="mt-1 text-2xl font-semibold">
                {formatAmount(openVolume) ?? "0 €"}
              </p>
            </div>
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">Rechnungsvolumen</p>
              <p className="mt-1 text-2xl font-semibold">
                {formatAmount(totalVolume) ?? "0 €"}
              </p>
            </div>
          </div>
          <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
            Verknüpft: {linkedInvoices} Rechnungen. Grundlage lokal verfügbar:{" "}
            {customers.length} Kunden, {quotes.length} Angebote und{" "}
            {projects.length} Projekte. Die lokale Druckansicht nutzt das
            gespeicherte Drucklayout.
          </p>
        </CardContent>
      </Card>
    </section>
  );
}

function CalendarModuleSummary({
  appointments,
  projects,
  customers,
}: {
  appointments: BetaEntity[];
  projects: BetaEntity[];
  customers: BetaEntity[];
}) {
  const planned = appointments.filter((item) => item.status === "Geplant");
  const completed = appointments.filter((item) => item.status === "Erledigt").length;
  const canceled = appointments.filter((item) => item.status === "Abgesagt").length;
  const linkedAppointments = appointments.filter(
    (item) => item.customerId || item.projectId,
  ).length;
  const nextAppointment = planned
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))[0];

  return (
    <section className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Terminstatus</CardTitle>
          <p className="text-sm text-muted-foreground">
            Lokale Terminplanung mit Projekt- und Kundenbezug.
          </p>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          {[
            ["Geplant", planned.length],
            ["Erledigt", completed],
            ["Abgesagt", canceled],
          ].map(([label, value]) => (
            <div key={label} className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">{label}</p>
              <p className="mt-1 text-2xl font-semibold">{value}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Nächster Termin</CardTitle>
          <p className="text-sm text-muted-foreground">
            Der nächste geplante Termin bleibt direkt sichtbar.
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          {nextAppointment ? (
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">Als nächstes geplant</p>
              <p className="mt-1 font-semibold">{nextAppointment.title}</p>
              <p className="text-sm text-muted-foreground">
                {nextAppointment.date} - {nextAppointment.subtitle}
              </p>
            </div>
          ) : (
            <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
              Kein geplanter Termin vorhanden.
            </p>
          )}
          <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
            Verknüpft: {linkedAppointments} Termine. Basis: {projects.length}{" "}
            Projekte und {customers.length} Kunden.
          </p>
        </CardContent>
      </Card>
    </section>
  );
}

function DocumentModuleSummary({
  documents,
  projects,
  customers,
}: {
  documents: BetaEntity[];
  projects: BetaEntity[];
  customers: BetaEntity[];
}) {
  const available = documents.filter((item) => item.status === "Verfügbar").length;
  const checked = documents.filter((item) => item.status === "Geprüft").length;
  const archived = documents.filter((item) => item.status === "Archiviert").length;
  const imported = documents.filter((item) => item.documentSource === "imported").length;
  const linked = documents.filter((item) => item.documentSource === "linked").length;
  const missing = documents.filter((item) => item.missing).length;
  const assigned = documents.filter((item) => item.projectId || item.customerId).length;

  return (
    <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Dokumentenstatus</CardTitle>
          <p className="text-sm text-muted-foreground">
            Lokale Dokumenteinträge. Dateien können importiert oder
            mit ihrem bestehenden Speicherort verlinkt werden.
          </p>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          {[
            ["Verfügbar", available],
            ["Geprüft", checked],
            ["Archiviert", archived],
          ].map(([label, value]) => (
            <div key={label} className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">{label}</p>
              <p className="mt-1 text-2xl font-semibold">{value}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Lokale Dateien</CardTitle>
          <p className="text-sm text-muted-foreground">
            Importierte Dateien werden in den Bauplan-Buddy-Ordner kopiert;
            verlinkte Dateien bleiben am Originalspeicherort.
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">Importiert</p>
              <p className="mt-1 text-2xl font-semibold">{imported}</p>
            </div>
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">Verlinkt</p>
              <p className="mt-1 text-2xl font-semibold">{linked}</p>
            </div>
          </div>
          <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
            Datei fehlt: {missing}. Zugeordnet: {assigned}. Backups sichern
            verfügbare lokale Datei-Inhalte mit.
          </p>
        </CardContent>
      </Card>
    </section>
  );
}

function PrintSettingsPreview({ settings }: { settings: PrintSettings }) {
  const printLayout = getPrintLayout(settings);
  const isLandscape = settings.orientation === "landscape";

  return (
    <div
      aria-label="Drucklayout Vorschau"
      className="rounded-md border bg-background p-4 text-sm"
      role="region"
    >
      <div className="mb-3 flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span>Druckvorschau</span>
        <span>{printLayout.label}</span>
      </div>
      <div
        className={`mx-auto rounded-sm border bg-white p-4 shadow-sm ${
          isLandscape ? "aspect-[1.414/1] max-w-[360px]" : "aspect-[1/1.414] max-w-[260px]"
        }`}
      >
        <div className="flex items-start justify-between gap-4 border-b pb-3">
          <div className={getPrintBrandPreviewClass(settings)}>
            {settings.logoDataUrl ? (
              <img
                alt={settings.logoName ? `Logo ${settings.logoName}` : "Logo"}
                className={getPrintLogoPreviewClass(settings)}
                src={settings.logoDataUrl}
              />
            ) : null}
            <p className="whitespace-pre-line text-xs font-medium leading-relaxed">
              {settings.letterhead}
            </p>
          </div>
          <div className="text-right text-[10px] font-semibold uppercase text-muted-foreground">
            Lokale Vorschau
            <br />
            {settings.paperSize}
          </div>
        </div>
        <div className="py-5">
          <p className="text-sm font-semibold">Angebot / Rechnung</p>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Diese Vorschau zeigt Briefkopf, Brieffuß, Ausrichtung und
            Druckabstand. Der Drucker wird anschließend im Betriebssystem
            gewählt.
          </p>
        </div>
        <div className="border-t pt-3 text-[10px] leading-relaxed text-muted-foreground">
          <p className="whitespace-pre-line">{settings.footer}</p>
        </div>
      </div>
    </div>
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
  onExport,
  onPrint,
  onOpenDocument,
  onRelinkDocument,
  projects = [],
  customers = [],
  invoices = [],
  emptyText = "Noch keine Einträge vorhanden.",
}: {
  title: string;
  entityKey?: keyof BetaStore;
  items: BetaEntity[];
  statusOptions?: string[];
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
  onExport?: (entityKey: keyof BetaStore, item: BetaEntity) => void;
  onPrint?: (entityKey: keyof BetaStore, item: BetaEntity) => void;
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
  const [editingAmountError, setEditingAmountError] = useState("");
  const [editingCustomerFields, setEditingCustomerFields] = useState({
    customerEmail: "",
    customerPhone: "",
    customerAddress: "",
  });
  const [editingInvoiceFields, setEditingInvoiceFields] = useState({
    supplierName: "",
    supplierAddress: "",
    supplierTaxId: "",
    recipientName: "",
    recipientAddress: "",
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
  });
  const [editingInvoiceError, setEditingInvoiceError] = useState("");
  const amountErrorId = editingId ? `${editingId}-amount-error` : undefined;
  const invoiceErrorId = editingId ? `${editingId}-invoice-error` : undefined;
  const canEditAmount =
    entityKey === "projects" || entityKey === "quotes" || entityKey === "invoices";
  const canEditCustomerDetails = entityKey === "customers";
  const canEditQuoteDetails = entityKey === "quotes";
  const canEditInvoiceDetails = entityKey === "invoices";

  const startEditing = (item: BetaEntity) => {
    setEditingId(item.id);
    setEditingTitle(item.title);
    setEditingSubtitle(item.subtitle);
    setEditingAmount(
      typeof item.amount === "number" ? String(Math.round(item.amount)) : "",
    );
    setEditingAmountError("");
    setEditingInvoiceError("");
    setEditingCustomerFields({
      customerEmail: item.customerEmail ?? item.subtitle ?? "",
      customerPhone: item.customerPhone ?? "",
      customerAddress: item.customerAddress ?? "",
    });
    setEditingInvoiceFields({
      supplierName: item.supplierName ?? "",
      supplierAddress: item.supplierAddress ?? "",
      supplierTaxId: item.supplierTaxId ?? "",
      recipientName: item.recipientName ?? "",
      recipientAddress: item.recipientAddress ?? "",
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
      taxRate:
        typeof item.taxRate === "number" ? String(item.taxRate) : "19",
      reductionNote: item.reductionNote ?? "",
      taxExemptionNote: item.taxExemptionNote ?? "",
      reverseChargeNote: item.reverseChargeNote ?? "",
    });
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditingTitle("");
    setEditingSubtitle("");
    setEditingAmount("");
    setEditingAmountError("");
    setEditingInvoiceError("");
    setEditingCustomerFields({
      customerEmail: "",
      customerPhone: "",
      customerAddress: "",
    });
    setEditingInvoiceFields({
      supplierName: "",
      supplierAddress: "",
      supplierTaxId: "",
      recipientName: "",
      recipientAddress: "",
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
    });
  };

  const saveEditing = (item: BetaEntity) => {
    const parsedAmount = parseLocalAmountInput(editingAmount);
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
    const parsedTaxRate = parseLocalAmountInput(editingInvoiceFields.taxRate);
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
      ? Math.min(MAX_DISCOUNT_PERCENT, Math.max(0, parsedDiscountPercent.value ?? 0))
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
    const invoiceUpdates = canEditInvoiceDetails
      ? {
          supplierName: editingInvoiceFields.supplierName.trim(),
          supplierAddress: editingInvoiceFields.supplierAddress.trim(),
          supplierTaxId: editingInvoiceFields.supplierTaxId.trim(),
          recipientName: editingInvoiceFields.recipientName.trim(),
          recipientAddress: editingInvoiceFields.recipientAddress.trim(),
          invoiceNumber: editingInvoiceFields.invoiceNumber.trim() || item.id,
          date: editingInvoiceFields.issueDate.trim(),
          serviceDate: editingInvoiceFields.serviceDate.trim(),
          dueDate: editingInvoiceFields.dueDate.trim(),
          paymentTermsDays,
          discountPercent,
          discountDays,
          serviceDescription: editingInvoiceFields.serviceDescription.trim(),
          taxRate: parsedTaxRate.ok ? parsedTaxRate.value ?? 19 : 19,
          reductionNote: editingInvoiceFields.reductionNote.trim(),
          taxExemptionNote: editingInvoiceFields.taxExemptionNote.trim(),
          reverseChargeNote: editingInvoiceFields.reverseChargeNote.trim(),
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
          customerAddress: editingCustomerFields.customerAddress.trim(),
        }
      : undefined;
    const entityUpdates = invoiceUpdates ?? quoteUpdates ?? customerUpdates;
    if (invoiceUpdates) {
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
          canEditAmount && parsedAmount.ok
            ? parsedAmount.value ?? undefined
            : item.amount,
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
      canEditAmount && parsedAmount.ok ? parsedAmount.value : undefined,
      entityUpdates,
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
            const hasInvoiceCorrection =
              entityKey === "invoices" &&
              items.some((candidate) => candidate.correctionOfInvoiceId === item.id);
            const hasInvoiceFromQuote =
              entityKey === "quotes" &&
              invoices.some((invoice) => invoice.quoteId === item.id);

            return (
            <div
              key={item.id}
              className="grid gap-4 rounded-md border bg-background p-4 lg:grid-cols-[minmax(260px,1fr)_auto] lg:items-start"
            >
              <div>
                {editingId === item.id ? (
                  <div
                    className={`grid gap-2 lg:items-center ${
                      canEditAmount
                        ? "lg:grid-cols-[minmax(180px,1fr)_minmax(220px,1.3fr)_minmax(140px,0.6fr)_auto]"
                        : "lg:grid-cols-[minmax(180px,1fr)_minmax(220px,1.3fr)_auto]"
                    }`}
                  >
                    <Input
                      aria-label={`Titel für ${item.title} bearbeiten`}
                      value={editingTitle}
                      onChange={(event) => setEditingTitle(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") saveEditing(item);
                        if (event.key === "Escape") cancelEditing();
                      }}
                    />
                    <Input
                      aria-label={`Beschreibung für ${item.title} bearbeiten`}
                      value={editingSubtitle}
                      onChange={(event) => setEditingSubtitle(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") saveEditing(item);
                        if (event.key === "Escape") cancelEditing();
                      }}
                    />
                    {canEditAmount ? (
                      <Input
                        aria-label={`Betrag für ${item.title} bearbeiten`}
                        inputMode="decimal"
                        value={editingAmount}
                        placeholder="Betrag"
                        aria-invalid={editingAmountError ? "true" : undefined}
                        aria-describedby={
                          editingAmountError ? amountErrorId : undefined
                        }
                        onChange={(event) => {
                          setEditingAmount(event.target.value);
                          setEditingAmountError("");
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") saveEditing(item);
                          if (event.key === "Escape") cancelEditing();
                        }}
                      />
                    ) : null}
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => saveEditing(item)}>
                        Speichern
                      </Button>
                      <Button variant="outline" size="sm" onClick={cancelEditing}>
                        Abbrechen
                      </Button>
                    </div>
                    {editingAmountError ? (
                      <p
                        id={amountErrorId}
                        className="text-sm text-destructive lg:col-span-full"
                        role="alert"
                      >
                        {editingAmountError}
                      </p>
                    ) : null}
                    {canEditCustomerDetails ? (
                      <div className="grid gap-3 rounded-md border bg-muted/40 p-3 lg:col-span-full">
                        <div>
                          <p className="text-sm font-semibold">Kundendaten</p>
                          <p className="text-xs text-muted-foreground">
                            Anschrift und Kontakt werden lokal gespeichert und
                            für Angebote sowie Rechnungen wiederverwendet.
                          </p>
                        </div>
                        <div className="grid gap-2 md:grid-cols-2">
                          <Input
                            aria-label="E-Mail für Kunde"
                            value={editingCustomerFields.customerEmail}
                            placeholder="E-Mail"
                            onChange={(event) =>
                              setEditingCustomerFields((current) => ({
                                ...current,
                                customerEmail: event.target.value,
                              }))
                            }
                          />
                          <Input
                            aria-label="Telefon für Kunde"
                            value={editingCustomerFields.customerPhone}
                            placeholder="Telefon"
                            onChange={(event) =>
                              setEditingCustomerFields((current) => ({
                                ...current,
                                customerPhone: event.target.value,
                              }))
                            }
                          />
                          <Textarea
                            aria-label="Anschrift für Kunde"
                            className="md:col-span-2"
                            value={editingCustomerFields.customerAddress}
                            placeholder="Anschrift"
                            rows={3}
                            onChange={(event) =>
                              setEditingCustomerFields((current) => ({
                                ...current,
                                customerAddress: event.target.value,
                              }))
                            }
                          />
                        </div>
                      </div>
                    ) : null}
                    {canEditQuoteDetails ? (
                      <div className="grid gap-3 rounded-md border bg-muted/40 p-3 lg:col-span-full">
                        <div>
                          <p className="text-sm font-semibold">
                            Angebotskonditionen
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Diese Werte werden in Export und Druckansicht
                            gespeichert.
                          </p>
                        </div>
                        <div className="grid gap-2 md:grid-cols-3">
                          <Input
                            aria-label="Angebot gültig bis"
                            type="date"
                            value={editingInvoiceFields.quoteValidUntil}
                            onChange={(event) =>
                              updateEditingInvoiceField(
                                "quoteValidUntil",
                                event.target.value,
                              )
                            }
                          />
                          <Input
                            aria-label="Zahlungsziel nach Rechnung in Tagen"
                            inputMode="numeric"
                            value={editingInvoiceFields.paymentTermsDays}
                            placeholder="Zahlungsziel nach Rechnung"
                            onChange={(event) =>
                              updateEditingInvoiceField(
                                "paymentTermsDays",
                                event.target.value,
                              )
                            }
                          />
                          <Input
                            aria-label="Angebotsrabatt in Prozent"
                            inputMode="decimal"
                            value={editingInvoiceFields.discountPercent}
                            placeholder="Rabatt in Prozent"
                            onChange={(event) =>
                              updateEditingInvoiceField(
                                "discountPercent",
                                event.target.value,
                              )
                            }
                          />
                        </div>
                        {editingInvoiceError ? (
                          <p
                            id={invoiceErrorId}
                            className="text-sm text-destructive"
                            role="alert"
                          >
                            {editingInvoiceError}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                    {canEditInvoiceDetails ? (
                      <div className="grid gap-3 rounded-md border bg-muted/40 p-3 lg:col-span-full">
                        <div>
                          <p className="text-sm font-semibold">
                            Rechnungspflichtangaben
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Diese Angaben werden für Export und Druckansicht
                            gespeichert. Finale GoBD-/E-Rechnungsfreigabe folgt
                            separat.
                          </p>
                        </div>
                        <div className="grid gap-2 md:grid-cols-2">
                          <Input
                            aria-label="Leistendes Unternehmen"
                            value={editingInvoiceFields.supplierName}
                            placeholder="Leistendes Unternehmen"
                            onChange={(event) =>
                              updateEditingInvoiceField(
                                "supplierName",
                                event.target.value,
                              )
                            }
                          />
                          <Input
                            aria-label="Steuernummer oder USt-IdNr."
                            value={editingInvoiceFields.supplierTaxId}
                            placeholder="Steuernummer oder USt-IdNr."
                            onChange={(event) =>
                              updateEditingInvoiceField(
                                "supplierTaxId",
                                event.target.value,
                              )
                            }
                          />
                          <Textarea
                            aria-label="Anschrift leistendes Unternehmen"
                            value={editingInvoiceFields.supplierAddress}
                            placeholder="Anschrift leistendes Unternehmen"
                            rows={3}
                            onChange={(event) =>
                              updateEditingInvoiceField(
                                "supplierAddress",
                                event.target.value,
                              )
                            }
                          />
                          <Textarea
                            aria-label="Anschrift Rechnungsempfänger"
                            value={editingInvoiceFields.recipientAddress}
                            placeholder="Anschrift Rechnungsempfänger"
                            rows={3}
                            onChange={(event) =>
                              updateEditingInvoiceField(
                                "recipientAddress",
                                event.target.value,
                              )
                            }
                          />
                          <Input
                            aria-label="Rechnungsempfänger"
                            value={editingInvoiceFields.recipientName}
                            placeholder="Rechnungsempfänger"
                            onChange={(event) =>
                              updateEditingInvoiceField(
                                "recipientName",
                                event.target.value,
                              )
                            }
                          />
                          <Input
                            aria-label="Rechnungsnummer"
                            value={editingInvoiceFields.invoiceNumber}
                            placeholder="Rechnungsnummer"
                            onChange={(event) =>
                              updateEditingInvoiceField(
                                "invoiceNumber",
                                event.target.value,
                              )
                            }
                          />
                          <Input
                            aria-label="Ausstellungsdatum"
                            type="date"
                            value={editingInvoiceFields.issueDate}
                            onChange={(event) =>
                              updateEditingInvoiceField(
                                "issueDate",
                                event.target.value,
                              )
                            }
                          />
                          <Input
                            aria-label="Leistungsdatum"
                            type="date"
                            value={editingInvoiceFields.serviceDate}
                            onChange={(event) =>
                              updateEditingInvoiceField(
                                "serviceDate",
                                event.target.value,
                              )
                            }
                          />
                          <Input
                            aria-label="Fälligkeitsdatum"
                            type="date"
                            value={editingInvoiceFields.dueDate}
                            onChange={(event) =>
                              updateEditingInvoiceField(
                                "dueDate",
                                event.target.value,
                              )
                            }
                          />
                          <Input
                            aria-label="Zahlungsziel in Tagen"
                            inputMode="numeric"
                            value={editingInvoiceFields.paymentTermsDays}
                            placeholder="Zahlungsziel in Tagen"
                            onChange={(event) =>
                              updateEditingInvoiceField(
                                "paymentTermsDays",
                                event.target.value,
                              )
                            }
                          />
                          <Input
                            aria-label="Steuersatz"
                            inputMode="decimal"
                            value={editingInvoiceFields.taxRate}
                            placeholder="Steuersatz"
                            onChange={(event) =>
                              updateEditingInvoiceField(
                                "taxRate",
                                event.target.value,
                              )
                            }
                          />
                          <Input
                            aria-label="Rabatt oder Skonto in Prozent"
                            inputMode="decimal"
                            value={editingInvoiceFields.discountPercent}
                            placeholder="Rabatt oder Skonto in Prozent"
                            onChange={(event) =>
                              updateEditingInvoiceField(
                                "discountPercent",
                                event.target.value,
                              )
                            }
                          />
                          <Input
                            aria-label="Skontofrist in Tagen"
                            inputMode="numeric"
                            value={editingInvoiceFields.discountDays}
                            placeholder="Skontofrist in Tagen"
                            onChange={(event) =>
                              updateEditingInvoiceField(
                                "discountDays",
                                event.target.value,
                              )
                            }
                          />
                          <Textarea
                            aria-label="Leistungsbeschreibung"
                            className="md:col-span-2"
                            value={editingInvoiceFields.serviceDescription}
                            placeholder="Leistungsbeschreibung"
                            rows={3}
                            onChange={(event) =>
                              updateEditingInvoiceField(
                                "serviceDescription",
                                event.target.value,
                              )
                            }
                          />
                          <Input
                            aria-label="Minderung oder Skonto"
                            value={editingInvoiceFields.reductionNote}
                            placeholder="Minderung oder Skonto, falls relevant"
                            onChange={(event) =>
                              updateEditingInvoiceField(
                                "reductionNote",
                                event.target.value,
                              )
                            }
                          />
                          <Input
                            aria-label="Steuerbefreiungshinweis"
                            value={editingInvoiceFields.taxExemptionNote}
                            placeholder="Steuerbefreiungshinweis, falls relevant"
                            onChange={(event) =>
                              updateEditingInvoiceField(
                                "taxExemptionNote",
                                event.target.value,
                              )
                            }
                          />
                          <Input
                            aria-label="Reverse-Charge-Hinweis"
                            className="md:col-span-2"
                            value={editingInvoiceFields.reverseChargeNote}
                            placeholder="Reverse-Charge-Hinweis, falls relevant"
                            onChange={(event) =>
                              updateEditingInvoiceField(
                                "reverseChargeNote",
                                event.target.value,
                              )
                            }
                          />
                        </div>
                        {editingInvoiceError ? (
                          <p
                            id={invoiceErrorId}
                            className="text-sm text-destructive"
                            role="alert"
                          >
                            {editingInvoiceError}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{item.title}</p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs ${getStatusBadgeClass(item.status)}`}
                    >
                      {item.status}
                    </span>
                  </div>
                )}
                <p className="text-sm text-muted-foreground">
                  {item.id} - {item.subtitle} - {item.date}
                </p>
                {getEntityContextLabel(item, projects, customers) ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Kontext: {getEntityContextLabel(item, projects, customers)}
                  </p>
                ) : null}
                {entityKey === "customers" ? (
                  <div className="mt-2 rounded-md border bg-muted/40 p-2 text-xs text-muted-foreground">
                    {item.customerEmail ? (
                      <div className="mb-1">E-Mail: {item.customerEmail}</div>
                    ) : null}
                    {item.customerPhone ? (
                      <div className="mb-1">Telefon: {item.customerPhone}</div>
                    ) : null}
                    {item.customerAddress ? (
                      <div className="whitespace-pre-line">
                        Anschrift: {item.customerAddress}
                      </div>
                    ) : (
                      <div>Anschrift noch nicht hinterlegt.</div>
                    )}
                  </div>
                ) : null}
                {entityKey === "quotes" ? (
                  <div className="mt-2 rounded-md border bg-muted/40 p-2 text-xs text-muted-foreground">
                    {getQuoteConditionWarnings(item).length > 0 ? (
                      <div className="mb-1 font-medium text-amber-700">
                        Konditionen prüfen:{" "}
                        {getQuoteConditionWarnings(item).join(", ")}.
                      </div>
                    ) : null}
                    {item.quoteValidUntil ? (
                      <div className="mb-1">
                        Angebot gültig bis {item.quoteValidUntil}.
                      </div>
                    ) : null}
                    {getQuotePaymentTermsDays(item) !== null ? (
                      <div className="mb-1">
                        Zahlungsziel nach Rechnung:{" "}
                        {getQuotePaymentTermsDays(item)} Tage.
                      </div>
                    ) : null}
                    {getQuoteAmounts(item).discountPercent > 0 ? (
                      <div className="mb-1">
                        Angebotsrabatt: {getQuoteAmounts(item).discountPercent} %.
                      </div>
                    ) : null}
                    {getQuoteAmounts(item).discountAmount &&
                    getQuoteAmounts(item).amountAfterDiscount ? (
                      <div className="mb-1">
                        Rabattbetrag:{" "}
                        {formatAmount(
                          getQuoteAmounts(item).discountAmount ?? undefined,
                        )}
                        , Angebot nach Rabatt:{" "}
                        {formatAmount(
                          getQuoteAmounts(item).amountAfterDiscount ??
                            undefined,
                        )}
                        .
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {entityKey === "invoices" ? (
                  <div className="mt-2 rounded-md border bg-muted/40 p-2 text-xs text-muted-foreground">
                    {invoiceFinalized ? (
                      <div className="mb-1 font-medium text-slate-700">
                        Finalisierte Rechnung: Bearbeiten und Löschen gesperrt.
                      </div>
                    ) : null}
                    {invoiceCorrection ? (
                      <div className="mb-1 font-medium text-slate-700">
                        Gutschrift zu Rechnung {item.correctionOfInvoiceId}.
                      </div>
                    ) : null}
                    {item.quoteId ? (
                      <div className="mb-1 font-medium text-slate-700">
                        Erstellt aus Angebot {item.quoteId}.
                      </div>
                    ) : null}
                    {item.paidAt ? (
                      <div className="mb-1 font-medium text-emerald-700">
                        Zahlung bestätigt:{" "}
                        {item.paymentSource === "bank_match"
                          ? "Bankzuordnung"
                          : "Manuell"}
                        .
                      </div>
                    ) : null}
                    {!item.paidAt && item.paymentReversedAt ? (
                      <div className="mb-1 font-medium text-amber-700">
                        Zahlungsbestätigung storniert.
                      </div>
                    ) : null}
                    {item.dueDate ? (
                      <div
                        className={`mb-1 font-medium ${
                          isInvoiceOverdue(item)
                            ? "text-destructive"
                            : "text-slate-700"
                        }`}
                      >
                        {isInvoiceOverdue(item)
                          ? `Überfällig seit ${item.dueDate}.`
                          : `Fällig am ${item.dueDate}.`}
                      </div>
                    ) : null}
                    {getInvoiceConditionWarnings(item).length > 0 ? (
                      <div className="mb-1 font-medium text-amber-700">
                        Rechnungswerte prüfen:{" "}
                        {getInvoiceConditionWarnings(item).join(", ")}.
                      </div>
                    ) : null}
                    {getInvoicePaymentTermsDays(item) !== null ? (
                      <div className="mb-1">
                        Zahlungsziel: {getInvoicePaymentTermsDays(item)} Tage.
                      </div>
                    ) : null}
                    {getInvoiceDiscountPercent(item) > 0 ? (
                      <div className="mb-1">
                        Rabatt/Skonto: {getInvoiceDiscountPercent(item)} %
                        {getInvoiceDiscountDays(item)
                          ? ` innerhalb ${getInvoiceDiscountDays(item)} Tagen`
                          : ""}
                        {getInvoiceDiscountDueDate(item)
                          ? ` bis ${getInvoiceDiscountDueDate(item)}`
                          : ""}
                        .
                      </div>
                    ) : null}
                    {getInvoiceAmounts(item).discountAmount &&
                    getInvoiceAmounts(item).payableWithDiscount ? (
                      <div className="mb-1">
                        Skontobetrag:{" "}
                        {formatAmount(
                          getInvoiceAmounts(item).discountAmount ?? undefined,
                        )}
                        , Zahlbetrag bei Skonto:{" "}
                        {formatAmount(
                          getInvoiceAmounts(item).payableWithDiscount ??
                            undefined,
                        )}
                        .
                      </div>
                    ) : null}
                    {item.reminderLevel ? (
                      <div className="mb-1 font-medium text-amber-700">
                        Mahnstufe {item.reminderLevel}
                        {item.reminderDate ? ` seit ${item.reminderDate}` : ""}.
                      </div>
                    ) : null}
                    {getInvoiceRequiredFieldStatus(item).complete ? (
                      <span className="font-medium text-emerald-700">
                        Pflichtangaben vollständig erfasst
                      </span>
                    ) : (
                      <>
                        <span className="font-medium text-amber-700">
                          Pflichtangaben unvollständig:
                        </span>{" "}
                        {getInvoiceRequiredFieldStatus(item).missing.join(", ")}
                      </>
                    )}
                  </div>
                ) : null}
                {entityKey === "documents" ? (
                  <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
                    <span className="rounded-full bg-muted px-2 py-0.5">
                      {item.documentSource === "imported"
                        ? "Importiert"
                        : item.documentSource === "linked"
                          ? "Verlinkt"
                          : "Ohne Datei"}
                    </span>
                    {item.missing ? (
                      <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-destructive">
                        Datei fehlt
                      </span>
                    ) : null}
                    {formatFileSize(item.fileSize) ? (
                      <span>{formatFileSize(item.fileSize)}</span>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <div className="flex flex-col gap-3 lg:items-end">
                <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                  {formatAmount(item.amount) ? (
                    <p className="mr-2 font-semibold">{formatAmount(item.amount)}</p>
                  ) : null}
                  {entityKey && statusOptions && onStatusChange ? (
                    <select
                      aria-label={`Status für ${item.title}`}
                      className="h-9 rounded-md border bg-background px-2 text-sm"
                      value={item.status}
                      onChange={(event) =>
                        onStatusChange(item.id, event.target.value)
                      }
                    >
                      {statusOptions.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  ) : null}
                  {entityKey &&
                  onRelationChange &&
                  customers.length > 0 &&
                  entityKey !== "customers" &&
                  !invoiceFinalized ? (
                    <select
                      aria-label={`Kunde für ${item.title}`}
                      className="h-9 rounded-md border bg-background px-2 text-sm"
                      value={item.customerId ?? ""}
                      onChange={(event) =>
                        onRelationChange(item.id, "customerId", event.target.value)
                      }
                    >
                      <option value="">Kein Kunde</option>
                      {customers.map((customer) => (
                        <option key={customer.id} value={customer.id}>
                          {customer.title}
                        </option>
                      ))}
                    </select>
                  ) : null}
                  {entityKey &&
                  onRelationChange &&
                  projects.length > 0 &&
                  entityKey !== "projects" &&
                  entityKey !== "customers" &&
                  !invoiceFinalized ? (
                    <select
                      aria-label={`Projekt für ${item.title}`}
                      className="h-9 rounded-md border bg-background px-2 text-sm"
                      value={item.projectId ?? ""}
                      onChange={(event) =>
                        onRelationChange(item.id, "projectId", event.target.value)
                      }
                    >
                      <option value="">Kein Projekt</option>
                      {projects.map((project) => (
                        <option key={project.id} value={project.id}>
                          {project.title}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                  {entityKey && onTitleChange && !invoiceFinalized ? (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`Eintrag ${item.title} bearbeiten`}
                      onClick={() => startEditing(item)}
                    >
                      Bearbeiten
                    </Button>
                  ) : null}
                  {entityKey && onExport ? (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`Eintrag ${item.title} exportieren`}
                      onClick={() => onExport(entityKey, item)}
                    >
                      <Download className="h-4 w-4" />
                      Exportieren
                    </Button>
                  ) : null}
                  {entityKey && onPrint ? (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`Eintrag ${item.title} Druckansicht öffnen`}
                      onClick={() => onPrint(entityKey, item)}
                    >
                      <Printer className="h-4 w-4" />
                      Druckansicht
                    </Button>
                  ) : null}
                  {entityKey === "quotes" &&
                  item.status === "Angenommen" &&
                  !hasInvoiceFromQuote &&
                  onCreateInvoiceFromQuote ? (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`Rechnung aus ${item.title} anlegen`}
                      onClick={() => onCreateInvoiceFromQuote(item.id)}
                    >
                      Rechnung anlegen
                    </Button>
                  ) : null}
                  {invoiceFinalized &&
                  !invoiceCorrection &&
                  !hasInvoiceCorrection &&
                  onCreateInvoiceCorrection ? (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`Gutschrift für ${item.title} anlegen`}
                      onClick={() => onCreateInvoiceCorrection(item.id)}
                    >
                      Gutschrift anlegen
                    </Button>
                  ) : null}
                  {entityKey === "invoices" &&
                  isInvoiceOverdue(item) &&
                  !invoiceCorrection &&
                  onRecordInvoiceReminder ? (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`Mahnung für ${item.title} erfassen`}
                      onClick={() => onRecordInvoiceReminder(item.id)}
                    >
                      Mahnung erfassen
                    </Button>
                  ) : null}
                  {canUseDocumentFileActions && onOpenDocument ? (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`Datei ${item.title} öffnen`}
                      onClick={() => onOpenDocument(item.id)}
                    >
                      Öffnen
                    </Button>
                  ) : null}
                  {canUseDocumentFileActions && onRelinkDocument ? (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`Datei ${item.title} neu zuordnen`}
                      onClick={() => onRelinkDocument(item.id)}
                    >
                      Neu zuordnen
                    </Button>
                  ) : null}
                  {entityKey && onDelete && !invoiceFinalized ? (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`Eintrag ${item.title} löschen`}
                      onClick={() => {
                        const confirmed = window.confirm(
                          `"${item.title}" wirklich löschen?`,
                        );
                        if (confirmed) onDelete(item.id);
                      }}
                    >
                      Löschen
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}

function SettingsPage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const capabilities = getAppCapabilities("desktop-beta");
  const canCheckDesktopUpdates = capabilities.canCheckDesktopUpdates;
  const [message, setMessage] = useState("");
  const [backupWarnings, setBackupWarnings] = useState<string[]>(() =>
    readPendingBackupWarnings(),
  );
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
  const [bankTransactions, setBankTransactions] = useState<BankTransaction[]>(() =>
    readBankTransactions(),
  );

  const importBankCsv = async (file: File) => {
    if (!file.name.toLocaleLowerCase("de-DE").endsWith(".csv")) {
      setMessage("Bitte eine CSV-Datei für den lokalen Bankimport auswählen.");
      return;
    }

    try {
      const parsed = parseBankCsv(await file.text());
      if (!parsed.length) {
        setMessage("Die CSV-Datei enthält keine lesbaren Bankumsätze.");
        return;
      }
      const store = readBetaStore();
      const matched = parsed.map((transaction) => {
        const match = findBankMatch(transaction, store.invoices);
        return {
          ...transaction,
          matchedInvoiceId: match?.id,
        };
      });
      const existingFingerprints = new Set(
        bankTransactions.map(
          (transaction) =>
            transaction.fingerprint ?? buildBankTransactionFingerprint(transaction),
        ),
      );
      const newTransactions = matched.filter((transaction) => {
        const fingerprint =
          transaction.fingerprint ?? buildBankTransactionFingerprint(transaction);
        if (existingFingerprints.has(fingerprint)) return false;
        existingFingerprints.add(fingerprint);
        return true;
      });
      const skippedDuplicates = matched.length - newTransactions.length;
      const nextTransactions = [...newTransactions, ...bankTransactions].slice(0, 500);
      saveBankTransactions(nextTransactions);
      setBankTransactions(nextTransactions);
      setMessage(
        `Bankumsätze lokal importiert: ${newTransactions.length}, davon ${
          newTransactions.filter((item) => item.matchedInvoiceId).length
        } zugeordnet.${
          skippedDuplicates
            ? ` ${skippedDuplicates} bereits vorhandene Umsätze wurden übersprungen.`
            : ""
        }`,
      );
    } catch {
      setMessage("Die CSV-Datei konnte nicht gelesen werden.");
    }
  };

  const saveBackup = async () => {
    try {
      const backup = await buildBetaBackup();
      downloadJsonFile("bauplan-buddy-beta-backup", backup);
      setBackupWarnings(backup.documentFileWarnings);
      setMessage(
        backup.documentFileWarnings.length
          ? `Datensicherung wurde mit ${backup.documentFileWarnings.length} Dateihinweisen erstellt.`
          : "Datensicherung wurde inklusive verfügbarer Dokumentdateien erstellt.",
      );
    } catch {
      setBackupWarnings([]);
      setMessage("Datensicherung konnte nicht erstellt werden.");
    }
  };

  const importBackup = async (file: File) => {
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw);
      assertSupportedBetaBackupPayload(parsed);
      const confirmed = window.confirm(
        "Datensicherung einspielen? Aktuelle lokale Daten werden durch die Sicherung ersetzt.",
      );
      if (!confirmed) {
        setBackupWarnings([]);
        setMessage("Datensicherung wurde nicht eingespielt.");
        return;
      }
      const restoreResult = await restoreDocumentFilesFromBackup(
        normalizeBetaStore(parsed.store),
        Array.isArray(parsed.documentFiles) ? parsed.documentFiles : [],
      );
      const nextStore = restoreResult.store;
      localStorage.setItem(STORE_KEY, JSON.stringify(nextStore));
      saveNumberingState(normalizeNumberingState(parsed.numbering, nextStore));
      if (parsed.printSettings) {
        const nextPrintSettings = normalizePrintSettings(parsed.printSettings);
        savePrintSettings(nextPrintSettings);
        setPrintSettings(nextPrintSettings);
      }
      if (parsed.billingProfile) {
        const nextBillingProfile = normalizeBillingProfile(parsed.billingProfile);
        saveBillingProfile(nextBillingProfile);
        setBillingProfile(nextBillingProfile);
      }
      if (Array.isArray(parsed.auditJournal)) {
        saveAuditJournal(
          parsed.auditJournal
            .map(normalizeAuditEntry)
            .filter((entry): entry is BetaAuditEntry => Boolean(entry)),
        );
      } else {
        saveAuditJournal([]);
      }
      if (Array.isArray(parsed.bankTransactions)) {
        saveBankTransactions(
          parsed.bankTransactions
            .map(normalizeBankTransaction)
            .filter((item): item is BankTransaction => Boolean(item)),
        );
      } else {
        saveBankTransactions([]);
      }
      setBackupWarnings(restoreResult.documentFileWarnings);
      savePendingBackupWarnings(restoreResult.documentFileWarnings);
      setMessage(
        restoreResult.documentFileWarnings.length
          ? `Datensicherung wurde mit ${restoreResult.documentFileWarnings.length} Dateihinweisen eingespielt. Die Ansicht wird neu geladen.`
          : "Datensicherung wurde eingespielt. Die Ansicht wird neu geladen.",
      );
      window.setTimeout(() => window.location.reload(), 200);
    } catch (error) {
      setBackupWarnings([]);
      setMessage(
        error instanceof Error &&
          error.message === UNSUPPORTED_BACKUP_SCHEMA_ERROR
          ? "Diese Datensicherung stammt aus einer neueren Version und kann mit dieser App nicht sicher eingespielt werden."
          : "Die Datei konnte nicht als Datensicherung gelesen werden.",
      );
    }
  };

  const resetData = () => {
    const confirmed = window.confirm(
      "Lokale Daten wirklich zurücksetzen? Vorhandene Projekte, Kunden, Angebote, Rechnungen, Termine und Dokumenteinträge werden durch Beispieldaten ersetzt.",
    );
    if (!confirmed) return;

    localStorage.setItem(STORE_KEY, JSON.stringify(defaultStore));
    saveNumberingState(normalizeNumberingState({}, defaultStore));
    saveAuditJournal([]);
    saveBankTransactions([]);
    window.location.reload();
  };

  const updateBillingProfile = (next: BillingProfile) => {
    const normalized = normalizeBillingProfile(next);
    setBillingProfile(normalized);
    saveBillingProfile(normalized);
    setBackupWarnings([]);
    setMessage("Rechnungsdaten wurden lokal gespeichert.");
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

  const updatePrintSettings = (next: PrintSettings) => {
    setPrintSettings(next);
    savePrintSettings(next);
    setBackupWarnings([]);
    setMessage("Drucklayout wurde lokal gespeichert.");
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
    if (!capabilities.canCheckDesktopUpdates || !window.desktop?.checkForUpdates) {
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
        setUpdateStatus(result.message || "Update-Check konnte nicht ausgeführt werden.");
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
      <Card>
        <CardContent className="space-y-4 p-5">
          <div>
            <p className="font-medium">Datenmodus</p>
            <p className="text-sm text-muted-foreground">
              Offline und lokal zuerst. Keine Internetverbindung erforderlich.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm font-medium">Lokale Kerndaten</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Projekte, Kunden, Angebote, Rechnungen, Termine und
                Dokumenteinträge bleiben im lokalen Speicher.
              </p>
            </div>
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm font-medium">Drucklayout</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Logo, Briefkopf und Brieffuß werden mit Backups gesichert und
                beim Restore wiederhergestellt.
              </p>
            </div>
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm font-medium">Dateien</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Importierte und verlinkte Dokumente sind lokal nutzbar. Backups
                nehmen verfügbare Datei-Inhalte als lokale Archivdaten mit.
              </p>
            </div>
          </div>
          <div className="grid gap-3 xl:grid-cols-[1fr_auto] xl:items-center">
            <div className="grid gap-3 sm:grid-cols-3">
              <Button variant="outline" onClick={() => void saveBackup()}>
                Daten sichern
              </Button>
              <Button
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
              >
                Sicherung einspielen
              </Button>
              <Button variant="outline" onClick={downloadBetaSupportReport}>
                Supportbericht herunterladen
              </Button>
            </div>
            <Button
              variant="outline"
              className="border-destructive/30 text-destructive hover:bg-destructive/10"
              onClick={resetData}
            >
              Beispieldaten zurücksetzen
            </Button>
          </div>
          <input
            ref={fileInputRef}
            className="hidden"
            type="file"
            accept="application/json,.json"
            aria-label="Datensicherung auswählen"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void importBackup(file);
            }}
          />
          {message ? (
            <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
              {message}
            </p>
          ) : null}
          {backupWarnings.length ? (
            <div
              className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
              role="alert"
            >
              <p className="font-medium">Dateihinweise zur Datensicherung</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {backupWarnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Rechnungsdaten</CardTitle>
          <p className="text-sm text-muted-foreground">
            Diese lokalen Angaben werden für neue Rechnungen und Rechnungen aus
            Angeboten vorbefüllt. Fehlende Pflichtdaten bleiben in der Rechnung
            sichtbar.
          </p>
        </CardHeader>
        <CardContent className="space-y-4 p-5">
          <div className="grid gap-3 lg:grid-cols-2">
            <label className="block space-y-2">
              <span className="text-sm font-medium">
                Leistendes Unternehmen für Rechnungen
              </span>
              <Input
                aria-label="Leistendes Unternehmen für Rechnungen"
                value={billingProfile.supplierName}
                onChange={(event) =>
                  updateBillingProfile({
                    ...billingProfile,
                    supplierName: event.target.value,
                  })
                }
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">
                Steuernummer oder USt-IdNr. für Rechnungen
              </span>
              <Input
                aria-label="Steuernummer oder USt-IdNr. für Rechnungen"
                value={billingProfile.supplierTaxId}
                onChange={(event) =>
                  updateBillingProfile({
                    ...billingProfile,
                    supplierTaxId: event.target.value,
                  })
                }
              />
            </label>
          </div>
          <label className="block space-y-2">
            <span className="text-sm font-medium">
              Anschrift leistendes Unternehmen für Rechnungen
            </span>
            <Textarea
              aria-label="Anschrift leistendes Unternehmen für Rechnungen"
              className="min-h-24"
              value={billingProfile.supplierAddress}
              onChange={(event) =>
                updateBillingProfile({
                  ...billingProfile,
                  supplierAddress: event.target.value,
                })
              }
            />
          </label>
          <div className="grid gap-3 lg:grid-cols-3">
            <label className="block space-y-2">
              <span className="text-sm font-medium">Bankname für Rechnungen</span>
              <Input
                aria-label="Bankname für Rechnungen"
                value={billingProfile.bankName}
                onChange={(event) =>
                  updateBillingProfile({
                    ...billingProfile,
                    bankName: event.target.value,
                  })
                }
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">IBAN für Rechnungen</span>
              <Input
                aria-label="IBAN für Rechnungen"
                value={billingProfile.iban}
                onChange={(event) =>
                  updateBillingProfile({
                    ...billingProfile,
                    iban: event.target.value,
                  })
                }
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">BIC für Rechnungen</span>
              <Input
                aria-label="BIC für Rechnungen"
                value={billingProfile.bic}
                onChange={(event) =>
                  updateBillingProfile({
                    ...billingProfile,
                    bic: event.target.value,
                  })
                }
              />
            </label>
          </div>
          <label className="block space-y-2">
            <span className="text-sm font-medium">
              Zahlungshinweis für Rechnungen
            </span>
            <Textarea
              aria-label="Zahlungshinweis für Rechnungen"
              className="min-h-20"
              value={billingProfile.paymentNote}
              onChange={(event) =>
                updateBillingProfile({
                  ...billingProfile,
                  paymentNote: event.target.value,
                })
              }
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-2">
              <span className="text-sm font-medium">
                Standard-Steuersatz für Rechnungen
              </span>
              <Input
                aria-label="Standard-Steuersatz für Rechnungen"
                inputMode="decimal"
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={billingProfile.defaultTaxRate}
                onChange={(event) =>
                  updateBillingProfileNumber("defaultTaxRate", event.target.value)
                }
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">
                Standard-Zahlungsziel in Tagen
              </span>
              <Input
                aria-label="Standard-Zahlungsziel in Tagen"
                inputMode="numeric"
                type="number"
                min="0"
                max="365"
                step="1"
                value={billingProfile.defaultPaymentTermsDays}
                onChange={(event) =>
                  updateBillingProfileNumber(
                    "defaultPaymentTermsDays",
                    event.target.value,
                  )
                }
              />
            </label>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Button type="button" variant="subtle" onClick={resetBillingProfile}>
              <RotateCcw className="mr-2 h-4 w-4" />
              Rechnungsdaten zurücksetzen
            </Button>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Rechnungs- und Audit-Export</CardTitle>
          <p className="text-sm text-muted-foreground">
            Lokaler Pruefexport fuer Rechnungen, Nummernkreis, Audit-Journal
            und Bankimporte. Das ist keine GoBD- oder E-Rechnungsfreigabe.
          </p>
        </CardHeader>
        <CardContent className="space-y-4 p-5">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm font-medium">Rechnungen</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Pflichtfeldstatus, Finalisierung, Gutschriften und
                Rechnungswerte werden exportiert.
              </p>
            </div>
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm font-medium">Audit-Journal</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Steuerrelevante lokale Ereignisse werden als Journal-Auszug
                mitgesichert.
              </p>
            </div>
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm font-medium">Bankimport</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Importierte Bankumsaetze und lokale Zuordnungen werden fuer die
                Nachpruefung ausgegeben.
              </p>
            </div>
          </div>
          <Button variant="outline" onClick={downloadBetaComplianceExport}>
            <Download className="h-4 w-4" />
            Rechnungs- und Audit-Export herunterladen
          </Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Bankabgleich</CardTitle>
          <p className="text-sm text-muted-foreground">
            Lokaler CSV-Import für Kontoauszüge. Es werden keine Bankzugangsdaten
            gespeichert und kein automatischer Bankabruf ausgeführt.
          </p>
        </CardHeader>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button variant="outline" asChild>
              <label className="cursor-pointer">
                CSV importieren
                <input
                  accept=".csv,text/csv"
                  aria-label="Bankumsatz-CSV auswählen"
                  className="sr-only"
                  type="file"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void importBankCsv(file);
                    event.currentTarget.value = "";
                  }}
                />
              </label>
            </Button>
            <p className="text-sm text-muted-foreground">
              Erwartete Spalten: Datum, Name, Verwendungszweck, Betrag.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">Importiert</p>
              <p className="mt-1 text-2xl font-semibold">
                {bankTransactions.length}
              </p>
            </div>
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">Zugeordnet</p>
              <p className="mt-1 text-2xl font-semibold">
                {bankTransactions.filter((item) => item.matchedInvoiceId).length}
              </p>
            </div>
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">Offen</p>
              <p className="mt-1 text-2xl font-semibold">
                {bankTransactions.filter((item) => !item.matchedInvoiceId).length}
              </p>
            </div>
          </div>
          {bankTransactions.length ? (
            <div className="space-y-2">
              {bankTransactions.slice(0, 5).map((transaction) => (
                <div
                  key={transaction.id}
                  className="grid gap-2 rounded-md border bg-background p-3 text-sm md:grid-cols-[120px_1fr_auto]"
                >
                  <span>{transaction.date}</span>
                  <span className="min-w-0">
                    <span className="font-medium">{transaction.name || "Umsatz"}</span>
                    <br />
                    <span className="text-muted-foreground">
                      {transaction.purpose || "Ohne Verwendungszweck"}
                    </span>
                  </span>
                  <span className="text-right font-semibold">
                    {formatAmount(transaction.amount)}
                    <br />
                    <span className="text-xs font-normal text-muted-foreground">
                      {transaction.matchedInvoiceId
                        ? `Zugeordnet: ${transaction.matchedInvoiceId}`
                        : "Nicht zugeordnet"}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
              Noch keine Bankumsätze importiert.
            </p>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Drucklayout</CardTitle>
          <p className="text-sm text-muted-foreground">
            Logo, Briefkopf und Brieffuß werden lokal gespeichert und in der
            Druckansicht von Angeboten und Rechnungen verwendet.
          </p>
        </CardHeader>
        <CardContent className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-sm font-medium">Logo optional</p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => logoInputRef.current?.click()}
                >
                  Logo auswählen
                </Button>
                {printSettings.logoDataUrl ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={removePrintLogo}
                  >
                    Logo entfernen
                  </Button>
                ) : null}
              </div>
              <input
                ref={logoInputRef}
                className="hidden"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                aria-label="Logo für Drucklayout auswählen"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void importPrintLogo(file);
                }}
              />
              <p className="text-xs text-muted-foreground">
                {printSettings.logoName
                  ? `Aktuelles Logo: ${printSettings.logoName}`
                  : "Optional: PNG, JPG oder WebP bis 1 MB. Ohne Logo wird nur der Briefkopf gedruckt."}
              </p>
              {printSettings.logoDataUrl ? (
                <div className="grid max-w-xl gap-3 sm:grid-cols-2">
                  <label className="block space-y-2">
                    <span className="text-sm font-medium">Logogröße</span>
                    <select
                      aria-label="Logogröße für Drucklayout"
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                      value={printSettings.logoSize}
                      onChange={(event) => {
                        const value = event.target.value;
                        updatePrintSettings({
                          ...printSettings,
                          logoSize:
                            value === "small" || value === "large"
                              ? value
                              : "medium",
                        });
                      }}
                    >
                      <option value="small">Klein</option>
                      <option value="medium">Normal</option>
                      <option value="large">Groß</option>
                    </select>
                  </label>
                  <label className="block space-y-2">
                    <span className="text-sm font-medium">Logo-Position</span>
                    <select
                      aria-label="Logo-Position für Drucklayout"
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                      value={printSettings.logoPlacement}
                      onChange={(event) =>
                        updatePrintSettings({
                          ...printSettings,
                          logoPlacement:
                            event.target.value === "above" ? "above" : "beside",
                        })
                      }
                    >
                      <option value="beside">Neben Briefkopf</option>
                      <option value="above">Über Briefkopf</option>
                    </select>
                  </label>
                </div>
              ) : null}
            </div>
            <label className="block space-y-2">
              <span className="text-sm font-medium">Briefkopf</span>
              <Textarea
                aria-label="Briefkopf für Drucklayout"
                className="min-h-28"
                value={printSettings.letterhead}
                onChange={(event) =>
                  updatePrintSettings({
                    ...printSettings,
                    letterhead: event.target.value,
                  })
                }
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">Brieffuß</span>
              <Textarea
                aria-label="Brieffuß für Drucklayout"
                className="min-h-28"
                value={printSettings.footer}
                onChange={(event) =>
                  updatePrintSettings({
                    ...printSettings,
                    footer: event.target.value,
                  })
                }
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block space-y-2">
                <span className="text-sm font-medium">Papierformat</span>
                <select
                  aria-label="Papierformat für Drucklayout"
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                  value={printSettings.paperSize}
                  onChange={(event) =>
                    updatePrintSettings({
                      ...printSettings,
                      paperSize: event.target.value === "Letter" ? "Letter" : "A4",
                    })
                  }
                >
                  <option value="A4">A4</option>
                  <option value="Letter">Letter</option>
                </select>
              </label>
              <label className="block space-y-2">
                <span className="text-sm font-medium">Ausrichtung</span>
                <select
                  aria-label="Ausrichtung für Drucklayout"
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                  value={printSettings.orientation}
                  onChange={(event) =>
                    updatePrintSettings({
                      ...printSettings,
                      orientation:
                        event.target.value === "landscape"
                          ? "landscape"
                          : "portrait",
                    })
                  }
                >
                  <option value="portrait">Hochformat</option>
                  <option value="landscape">Querformat</option>
                </select>
              </label>
              <label className="block space-y-2">
                <span className="text-sm font-medium">Ränder</span>
                <select
                  aria-label="Ränder für Drucklayout"
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                  value={printSettings.marginPreset}
                  onChange={(event) => {
                    const value = event.target.value;
                    updatePrintSettings({
                      ...printSettings,
                      marginPreset:
                        value === "compact" || value === "wide"
                          ? value
                          : "normal",
                    });
                  }}
                >
                  <option value="compact">Schmal</option>
                  <option value="normal">Normal</option>
                  <option value="wide">Breit</option>
                </select>
              </label>
            </div>
            <div className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
              Drucker, Papierfach, Skalierung und Zielgerät werden im nativen
              Druckdialog des Betriebssystems gewählt. Diese Ansicht liefert die
              lokale Dokumentansicht dafür.
            </div>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Button
                type="button"
                variant="outline"
                onClick={openPrintSettingsTestPreview}
              >
                <Printer className="mr-2 h-4 w-4" />
                Drucklayout-Vorschau öffnen
              </Button>
              <Button type="button" variant="subtle" onClick={resetPrintSettings}>
                <RotateCcw className="mr-2 h-4 w-4" />
                Drucklayout zurücksetzen
              </Button>
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">Vorschau</p>
            <PrintSettingsPreview settings={printSettings} />
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-4 p-5">
          <div>
            <p className="font-medium">Desktop-Updates</p>
            <p className="text-sm text-muted-foreground">
              Die Desktop-App prüft den nativen Update-Kanal ohne externe Dienste.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button
              variant="outline"
              onClick={() => void checkDesktopUpdates()}
              disabled={!canCheckDesktopUpdates || isCheckingUpdate}
            >
              {isCheckingUpdate
                ? "Updater läuft..."
                : canCheckDesktopUpdates
                  ? "Updater prüfen"
                  : "Nur Desktop-App"}
            </Button>
            <p
              className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground"
              aria-live="polite"
            >
              {updateStatus}
            </p>
          </div>
        </CardContent>
      </Card>
    </Page>
  );
}

function BetaRoutes() {
  const [appMessage, setAppMessage] = useState("");
  const location = useLocation();
  const {
    store,
    addEntity,
    updateEntityStatus,
    updateEntityTitle,
    updateEntityRelation,
    deleteEntity,
    createInvoiceCorrection,
    createInvoiceFromQuote,
    recordInvoiceReminder,
    addImportedDocument,
    addLinkedDocument,
    openDocument,
    relinkDocument,
  } = useBetaStore(setAppMessage);

  useEffect(() => {
    setAppMessage("");
  }, [location.pathname]);

  return (
    <Routes>
      <Route path="/login" element={<ProductLoginPage />} />
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <Shell>
              {appMessage ? (
                <div
                  className="mb-4 flex items-start justify-between gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
                >
                  <span role="status" aria-live="polite">
                    {appMessage}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-amber-950 hover:bg-amber-100"
                    onClick={() => setAppMessage("")}
                  >
                    Schließen
                  </Button>
                </div>
              ) : null}
              <Routes>
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard" element={<DashboardPage store={store} />} />
                <Route
                  path="/projects"
                  element={
                    <EntityPage
                      title="Projekte"
                      description="Projektübersicht für lokale Daten."
                      entityKey="projects"
                      items={store.projects}
                      onAdd={(title) => addEntity("projects", title)}
                      onStatusChange={(id, status) =>
                        updateEntityStatus("projects", id, status)
                      }
                      onTitleChange={(id, title, subtitle, amount) =>
                        updateEntityTitle("projects", id, title, subtitle, amount)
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
                        <ProjectModuleSummary
                          projects={store.projects}
                          customers={store.customers}
                        />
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
                      onAdd={(title) => addEntity("quotes", title)}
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
                      onNotify={setAppMessage}
                      projects={store.projects}
                      customers={store.customers}
                      invoices={store.invoices}
                      placeholder="Angebotstitel eingeben"
                      statusOptions={["Entwurf", "Gesendet", "Angenommen"]}
                      emptyText="Noch keine Angebote vorhanden."
                      exportable
                      printable
                      moduleSummary={
                        <QuoteModuleSummary
                          quotes={store.quotes}
                          projects={store.projects}
                          customers={store.customers}
                        />
                      }
                    />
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
                      onAdd={(title) => addEntity("invoices", title)}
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
                      onNotify={setAppMessage}
                      projects={store.projects}
                      customers={store.customers}
                      placeholder="Rechnungstitel eingeben"
                      statusOptions={["Entwurf", "Offen", "Bezahlt", "Exportiert", "Finalisiert"]}
                      emptyText="Noch keine Rechnungen vorhanden."
                      exportable
                      printable
                      moduleSummary={
                        <InvoiceModuleSummary
                          invoices={store.invoices}
                          quotes={store.quotes}
                          projects={store.projects}
                          customers={store.customers}
                        />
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
                        updateEntityTitle("appointments", id, title, subtitle, amount)
                      }
                      onRelationChange={(id, relation, value) =>
                        updateEntityRelation("appointments", id, relation, value)
                      }
                      onDelete={(id) => deleteEntity("appointments", id)}
                      onNotify={setAppMessage}
                      projects={store.projects}
                      customers={store.customers}
                      placeholder="Termin eingeben"
                      statusOptions={["Geplant", "Erledigt", "Abgesagt"]}
                      emptyText="Noch keine Termine vorhanden."
                      moduleSummary={
                        <CalendarModuleSummary
                          appointments={store.appointments}
                          projects={store.projects}
                          customers={store.customers}
                        />
                      }
                    />
                  }
                />
                <Route
                  path="/customers"
                  element={
                    <EntityPage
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
                        <CustomerModuleSummary
                          customers={store.customers}
                          projects={store.projects}
                          quotes={store.quotes}
                        />
                      }
                    />
                  }
                />
                <Route
                  path="/documents"
                  element={
                    <EntityPage
                      title="Dokumente"
                      description="Lokale Dokumenteinträge. Dateien können importiert, verlinkt und lokal zugeordnet werden."
                      entityKey="documents"
                      items={store.documents}
                      onAdd={(title) => addEntity("documents", title)}
                      onStatusChange={(id, status) =>
                        updateEntityStatus("documents", id, status)
                      }
                      onTitleChange={(id, title, subtitle, amount) =>
                        updateEntityTitle("documents", id, title, subtitle, amount)
                      }
                      onRelationChange={(id, relation, value) =>
                        updateEntityRelation("documents", id, relation, value)
                      }
                      onDelete={(id) => deleteEntity("documents", id)}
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
                        <DocumentModuleSummary
                          documents={store.documents}
                          projects={store.projects}
                          customers={store.customers}
                        />
                      }
                    />
                  }
                />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Routes>
            </Shell>
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}

export default function WebApp({ onDesktopReady, onDesktopError }: WebAppProps) {
  const Router = isDesktopRuntime() ? HashRouter : HashRouter;

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => onDesktopReady?.());
    return () => window.cancelAnimationFrame(frameId);
  }, [onDesktopReady]);

  return (
    <LanguageProvider defaultLanguage="de">
      <AuthProvider>
        <Router>
          <BetaErrorBoundary onError={onDesktopError}>
            <BetaRoutes />
          </BetaErrorBoundary>
        </Router>
      </AuthProvider>
    </LanguageProvider>
  );
}
