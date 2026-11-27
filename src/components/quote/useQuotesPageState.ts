import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { useWorkflowDocumentUpload } from "@/hooks/useWorkflowDocumentUpload";
import { slugifyCounterparty } from "@/utils/documentUpload";
import { isDevelopment } from "@/utils/env";
import * as quoteApiHooks from "@/hooks/api/useQuotes";
import type { Quote as ApiQuote } from "@/services/api/quotes.api";
import type { QuoteFormData } from "@/components/forms/EnhancedQuoteCreation";
import { quoteDraftCommercialTotals } from '@/domain/quoteDraft';
import type {
  FilterCondition,
  FilterDefinition,
  FilterGroup,
} from "@/types/filtering";

export type QuoteItem = {
  hasTenderOriginals?: boolean;
  revisable?: boolean;
  superseded?: boolean;
  previousRevision?: ApiQuote['previousRevision'];
  nextRevision?: ApiQuote['nextRevision'];
  documentAdjustment?: import('@/domain/documentAdjustment').DocumentAdjustment | null;
  editable?: boolean;
  documentTemplate?: import('@/domain/documentTemplates').DocumentTemplate;
  serverId: string;
  id: string;
  customer: string;
  customerNumber?: string;
  customerEmail?: string;
  project: string;
  amount: number;
  status: "draft" | "sent" | "accepted" | "rejected" | "expired" | "pending";
  date: string;
  validUntil: string;
  contact: string;
  phone: string;
  address: string;
  source?: "manual" | "excel_metallbau";
  templateId?: string | null;
  calculationRunId?: string | null;
  approvalStatus?: string;
  sentAt?: string | null;
  updatedAt: string;
  linkedProjectId?: string | null;
  positions: Array<{
    id: string;
    title?: string;
    description: string;
    quantity: number;
    unit: string;
    unitPrice: number;
    total: number;
    category: string;
  }>;
};

const DEMO_QUOTES: QuoteItem[] = [
  {
    serverId: "ANG-2024-001",
    id: "ANG-2024-001",
    customer: "Familie Mller",
    customerEmail: "kunde@example.com",
    project: "Wohnhaus Mnchen",
    amount: 450000,
    status: "sent",
    date: "2024-02-10",
    validUntil: "2024-03-10",
    contact: "Hans Mller",
    phone: "+49 89 123456",
    address: "Musterstrae 12, 80331 Mnchen",
    positions: [
      {
        id: "1",
        description: "Rohbau",
        quantity: 1,
        unit: "Pauschal",
        unitPrice: 180000,
        total: 180000,
        category: "construction",
      },
    ],
    updatedAt: "2024-02-10T00:00:00.000Z",
  },
  {
    serverId: "ANG-2024-002",
    id: "ANG-2024-002",
    customer: "TechCorp GmbH",
    customerEmail: "einkauf@example.com",
    project: "Brogebude Berlin",
    amount: 1200000,
    status: "accepted",
    date: "2024-01-25",
    validUntil: "2024-02-25",
    contact: "Dr. Schmidt",
    phone: "+49 30 987654",
    address: "Alexanderplatz 5, 10178 Berlin",
    positions: [
      {
        id: "1",
        description: "Fundament",
        quantity: 1,
        unit: "Pauschal",
        unitPrice: 250000,
        total: 250000,
        category: "foundation",
      },
    ],
    updatedAt: "2024-01-25T00:00:00.000Z",
  },
];

const allowDemoFallback =
  (typeof process !== "undefined" && process.env.NODE_ENV === "test") ||
  isDevelopment();

const fallbackCreateQuoteMutation = {
  mutateAsync: async () => undefined,
  isPending: false,
};

const evaluateCondition = (quote: QuoteItem, condition: FilterCondition) => {
  const valStr = (v: unknown) => (v ?? "").toString().toLowerCase();
  const candidate = (() => {
    switch (condition.field) {
      case "title":
        return `${quote.project} ${quote.id} ${quote.customer}`;
      case "location":
        return quote.address;
      case "type":
        return quote.status;
      case "date":
        return quote.date;
      default:
        return `${quote.project} ${quote.id} ${quote.customer}`;
    }
  })();
  const c = valStr(candidate);
  const v = valStr(condition.value);
  switch (condition.operator) {
    case "equals":
      return c === v;
    case "not_equals":
      return c !== v;
    case "contains":
      return c.includes(v);
    case "not_contains":
      return !c.includes(v);
    case "starts_with":
      return c.startsWith(v);
    case "ends_with":
      return c.endsWith(v);
    default:
      return true;
  }
};

const evaluateGroup = (quote: QuoteItem, group: FilterGroup): boolean => {
  const condResults = (group.conditions || []).map((condition) =>
    evaluateCondition(quote, condition),
  );
  const own =
    group.operator === "AND"
      ? condResults.every(Boolean)
      : condResults.some(Boolean);
  const childResults = (group.groups || []).map((child) =>
    evaluateGroup(quote, child),
  );
  const child =
    group.operator === "AND"
      ? childResults.length
        ? childResults.every(Boolean)
        : true
      : childResults.length
        ? childResults.some(Boolean)
        : false;
  return group.operator === "AND" ? own && child : own || child;
};

export const mapApiQuoteToUi = (quote: ApiQuote): QuoteItem => ({
  ...(quote.hasTenderOriginals === true ? { hasTenderOriginals: true } : {}),
  revisable: quote.revisable === true,
  superseded: quote.superseded === true,
  previousRevision: quote.previousRevision,
  nextRevision: quote.nextRevision,
  documentAdjustment: quote.documentAdjustment,
    serverId: quote.id,
    editable: quote.editable === true,
  documentTemplate: quote.documentTemplate,
  id: quote.number || quote.id,
  customer: quote.customerName,
  customerNumber: quote.customerNumber || quote.customerId,
  customerEmail: quote.customerEmail || undefined,
  project: quote.projectName,
  amount: quote.amount,
  status:
    quote.status === "accepted" ||
    quote.status === "sent" ||
    quote.status === "rejected" ||
    quote.status === "expired"
      ? quote.status
      : "draft",
  date: quote.date,
  validUntil: quote.validUntil,
  contact: quote.customerContact || quote.customerName,
  phone: quote.customerPhone || "-",
  address: quote.customerAddress || "-",
  source: quote.source,
  templateId: quote.templateId,
  calculationRunId: quote.calculationRunId,
  approvalStatus: quote.approvalStatus,
  sentAt: quote.sentAt,
  linkedProjectId: quote.linkedProjectId,
  updatedAt: quote.updatedAt,
  positions: quote.positions.map((position) => ({
    ...position,
    category: position.category ?? "other",
  })),
});

export function useQuotesPageState() {
  const { toast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const quotesQuery = quoteApiHooks.useQuotes();
  const createQuoteMutation =
    quoteApiHooks.useCreateQuote?.() ?? fallbackCreateQuoteMutation;

  const [activeTab, setActiveTab] = useState("overview");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [isConvertingToProject, setIsConvertingToProject] = useState(false);
  const [convertingQuoteId, setConvertingQuoteId] = useState("");
  const [showQuoteToProjectDialog, setShowQuoteToProjectDialog] =
    useState(false);
  const [showOrderConfirmationDialog, setShowOrderConfirmationDialog] =
    useState(false);
  const [showBatchOperations, setShowBatchOperations] = useState(false);
  const [selectedQuoteIds, setSelectedQuoteIds] = useState<string[]>([]);
  const [showFilterDialog, setShowFilterDialog] = useState(false);
  const [advancedFilter, setAdvancedFilter] = useState<FilterDefinition | null>(
    null,
  );
  const [selectAll, setSelectAll] = useState(false);
  const {
    inputProps: uploadInputProps,
    startUpload: startWorkflowUpload,
    uploadedDocuments,
    isUploadingForKey,
  } = useWorkflowDocumentUpload();
  const [sortBy, setSortBy] = useState<"date" | "amount" | "customer" | "status">(
    "date",
  );
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [dateRange, setDateRange] = useState<
    "week" | "month" | "quarter" | "year"
  >("month");
  const [selectedQuoteForConversion, setSelectedQuoteForConversion] = useState<{
    id: string;
    number: string;
    customer: string;
    customerId: string;
    project: string;
    amount: number;
    status: "draft" | "sent" | "accepted" | "rejected" | "expired";
    date: string;
    validUntil: string;
    positions: QuoteItem["positions"];
    estimatedDuration?: number;
  } | null>(null);
  const [
    selectedQuoteForOrderConfirmation,
    setSelectedQuoteForOrderConfirmation,
  ] = useState<{
    id: string;
    number: string;
    customer: string;
    customerId: string;
    customerEmail?: string;
    customerAddress?: string;
    projectName?: string;
    positions: Array<{
      id: string;
      title?: string;
      description: string;
      quantity: number;
      unit: string;
      unitPrice: number;
      total: number;
    }>;
    amount: number;
  } | null>(null);

  const openQuoteCreation = useCallback(() => {
    setActiveTab("create");
  }, []);

  const locationWantsCreate =
    (location.state as { openCreate?: boolean } | undefined)?.openCreate ===
    true;

  useEffect(() => {
    if (locationWantsCreate) {
      openQuoteCreation();
      navigate(location.pathname, { replace: true });
    }
  }, [locationWantsCreate, location.pathname, navigate, openQuoteCreation]);

  useEffect(() => {
    const handleNewQuote = () => openQuoteCreation();
    window.addEventListener("app:new-quote", handleNewQuote as EventListener);
    return () => {
      window.removeEventListener(
        "app:new-quote",
        handleNewQuote as EventListener,
      );
    };
  }, [openQuoteCreation]);

  const quotes = useMemo(() => {
    if (quotesQuery.data?.length) {
      return quotesQuery.data.map(mapApiQuoteToUi);
    }
    if (allowDemoFallback && !quotesQuery.error) {
      return DEMO_QUOTES;
    }
    return [];
  }, [quotesQuery.data, quotesQuery.error]);

  const handleQuoteUpload = useCallback(
    (quote: QuoteItem) => {
      startWorkflowUpload({
        key: quote.id,
        context: {
          workflowType: "angebot",
          workflowId: quote.id,
          counterpartyType: "kunde",
          counterpartyId: slugifyCounterparty(quote.customer),
        },
        metadata: {
          name: `${quote.id}_${quote.customer.replace(/\s+/g, "_")}`,
          description: `Angebot ${quote.id} fuer ${quote.customer}`,
          tags: ["angebot", quote.id],
        },
        successMessage: `Dokument dem Angebot ${quote.id} zugeordnet.`,
      });
    },
    [startWorkflowUpload],
  );

  const handleQuoteCreated = useCallback(
    async (quote: QuoteFormData & { id: string; number: string; status?: 'draft' | 'sent' }) => {
      if (!quote.customer) {
        return;
      }
      const prepared = quoteDraftCommercialTotals(quote.positions.map(row => ({ key: row.id, title: row.title || '', description: row.description, quantity: String(row.quantity), unit: row.unit, baseUnitPrice: String(row.unitPrice), adjustmentType: row.discount ? 'discount' : 'none', percent: String(row.discount ?? 0), category: row.category })), { type: quote.discountType === 'none' || quote.discountValue === 0 ? 'none' : 'discount', mode: quote.discountType === 'fixed' ? 'fixed' : 'percent', value: String(quote.discountValue), reason: 'Gesamtbeleg-Nachlass' });
      if (!prepared) throw new Error('Die Positionspreise oder die Gesamtbeleg-Anpassung konnten nicht bestätigt werden. Bitte Mengen, Nachlässe und Einzelpreise prüfen.');

      await createQuoteMutation.mutateAsync({
        customerId: quote.customer.id,
        documentTemplate: quote.documentTemplate,
        customerName: quote.customer.company || quote.customer.name,
        projectName: quote.projectName,
        validUntil: quote.validUntil,
        source: "manual",
        approvalStatus: "draft",
        positions: prepared.positions,
        documentAdjustment: prepared.documentAdjustment,
      });

      toast({
        title: "Angebot erstellt",
        description: quote.status === 'sent'
          ? `Angebot für ${quote.projectName} wurde gespeichert. Bitte Empfänger und Steuerbehandlung anschließend im Versanddialog bestätigen.`
          : `Angebot für ${quote.projectName} wurde gespeichert.`,
      });
      setActiveTab("overview");
    },
    [createQuoteMutation, toast],
  );

  const matchesAdvancedFilter = useCallback(
    (quote: QuoteItem) => {
      if (!advancedFilter || !advancedFilter.isActive) return true;
      return evaluateGroup(quote, advancedFilter.group);
    },
    [advancedFilter],
  );

  const filteredQuotes = useMemo(
    () =>
      quotes.filter((quote) => {
        const matchesSearch =
          quote.customer.toLowerCase().includes(searchTerm.toLowerCase()) ||
          quote.project.toLowerCase().includes(searchTerm.toLowerCase()) ||
          quote.id.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus =
          statusFilter === "all" || quote.status === statusFilter;
        return matchesSearch && matchesAdvancedFilter(quote) && matchesStatus;
      }),
    [matchesAdvancedFilter, quotes, searchTerm, statusFilter],
  );

  const analytics = useMemo(() => {
    // Count only current alternatives; originals remain available as history.
    const currentQuotes = quotes.filter(quote => !quote.superseded);
    const totalValue = currentQuotes.reduce((sum, quote) => sum + quote.amount, 0);
    const acceptedQuotes = currentQuotes.filter((quote) => quote.status === "accepted");
    const acceptedValue = acceptedQuotes.reduce(
      (sum, quote) => sum + quote.amount,
      0,
    );
    const pendingQuotes = currentQuotes.filter((quote) => quote.status === "pending");
    const pendingValue = pendingQuotes.reduce(
      (sum, quote) => sum + quote.amount,
      0,
    );
    const sentQuotes = currentQuotes.filter((quote) => quote.status === "sent");
    const sentValue = sentQuotes.reduce((sum, quote) => sum + quote.amount, 0);
    const rejectedQuotes = currentQuotes.filter((quote) => quote.status === "rejected");
    const successRate =
      currentQuotes.length > 0 ? (acceptedQuotes.length / currentQuotes.length) * 100 : 0;
    const avgQuoteValue = currentQuotes.length > 0 ? totalValue / currentQuotes.length : 0;
    const conversionRate = acceptedQuotes.length;

    return {
      totalQuotes: currentQuotes.length,
      totalValue,
      acceptedQuotes: acceptedQuotes.length,
      acceptedValue,
      pendingQuotes: pendingQuotes.length,
      pendingValue,
      sentQuotes: sentQuotes.length,
      sentValue,
      rejectedQuotes: rejectedQuotes.length,
      successRate,
      avgQuoteValue,
      conversionRate,
    };
  }, [quotes]);

  const sortedQuotes = useMemo(() => {
    return [...filteredQuotes].sort((a, b) => {
      let compareValue = 0;
      switch (sortBy) {
        case "date":
          compareValue = new Date(a.date).getTime() - new Date(b.date).getTime();
          break;
        case "amount":
          compareValue = a.amount - b.amount;
          break;
        case "customer":
          compareValue = a.customer.localeCompare(b.customer);
          break;
        case "status":
          compareValue = a.status.localeCompare(b.status);
          break;
        default:
          compareValue = 0;
      }
      return sortOrder === "asc" ? compareValue : -compareValue;
    });
  }, [filteredQuotes, sortBy, sortOrder]);

  const handleRefresh = useCallback(async () => {
    await quotesQuery.refetch();
    toast({
      title: "Daten aktualisiert",
      description: "Angebotsdaten wurden erfolgreich aktualisiert",
    });
  }, [quotesQuery, toast]);

  const handleSelectAll = (checked: boolean) => {
    setSelectAll(checked);
    setSelectedQuoteIds(checked ? sortedQuotes.map((quote) => quote.id) : []);
  };

  const handleSelectQuote = (quoteId: string, checked: boolean) => {
    if (checked) {
      setSelectedQuoteIds((prev) => [...prev, quoteId]);
      return;
    }
    setSelectedQuoteIds((prev) => prev.filter((id) => id !== quoteId));
    setSelectAll(false);
  };

  const handleBatchOperationComplete = () => {
    setSelectedQuoteIds([]);
    setSelectAll(false);
    setShowBatchOperations(false);
  };

  return {
    activeTab,
    setActiveTab,
    isFullscreen,
    setIsFullscreen,
    searchTerm,
    setSearchTerm,
    openQuoteCreation,
    isConvertingToProject,
    convertingQuoteId,
    showQuoteToProjectDialog,
    setShowQuoteToProjectDialog,
    showOrderConfirmationDialog,
    setShowOrderConfirmationDialog,
    showBatchOperations,
    setShowBatchOperations,
    selectedQuoteIds,
    showFilterDialog,
    setShowFilterDialog,
    advancedFilter,
    setAdvancedFilter,
    selectAll,
    uploadInputProps,
    uploadedDocuments,
    isUploadingForKey,
    handleQuoteUpload,
    sortBy,
    setSortBy,
    sortOrder,
    setSortOrder,
    statusFilter,
    setStatusFilter,
    dateRange,
    setDateRange,
    isRefreshing: quotesQuery.isFetching,
    isLoading: quotesQuery.isLoading,
    error: quotesQuery.error,
    selectedQuoteForConversion,
    setSelectedQuoteForConversion,
    selectedQuoteForOrderConfirmation,
    setSelectedQuoteForOrderConfirmation,
    convertQuoteToProject: () => undefined,
    quotes,
    filteredQuotes,
    analytics,
    sortedQuotes,
    handleRefresh,
    handleSelectAll,
    handleSelectQuote,
    handleBatchOperationComplete,
    handleQuoteCreated,
  };
}
