import React from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeaderCard } from '@/components/ui/page-patterns';
import { QuoteOverviewCard } from '@/components/quote/QuoteOverviewCard';
import { QuotePurchaseCostSourcesDialog } from '@/components/quote/QuotePurchaseCostSourcesDialog';
import { QuoteTenderOriginalsDialog } from '@/components/quote/QuoteTenderOriginalsDialog';
import { QuoteOverviewPresence } from '@/components/quote/QuotePresence';
import { Link } from "react-router-dom";
import {
  FileText,
  Plus,
  Mail,
  Download,
  Edit,
  Building,
  Calculator,
  Euro,
  Calendar,
  User,
  Search,
  ArrowRight,
  CheckCircle,
  Settings,
  Users,
  Target,
  Clock,
  AlertCircle,
  Filter,
  Calendar as CalendarIcon,
  Eye,
  RefreshCw,
  Upload,
  Maximize2,
  Minimize2,
  History,
} from "lucide-react";
import { CentralQuoteProjectDialog } from '@/components/quote/CentralQuoteProjectDialog';
import { OrderConfirmationDialog } from "@/components/dialogs/OrderConfirmationDialog";
import { QuoteBatchOperations } from "@/components/batch/QuoteBatchOperations";
import { LayoutWithSidebar } from "@/components/LayoutWithSidebar";
import { Checkbox } from "@/components/ui/checkbox";
import { EnhancedQuoteCreation } from "@/components/forms/EnhancedQuoteCreation";
import { QuoteTemplatesManager } from "@/components/templates/QuoteTemplatesManager";
import AdvancedFilterDialog from "@/components/AdvancedFilterDialog";
import { mapApiQuoteToUi, useQuotesPageState } from "@/components/quote/useQuotesPageState";
import { ExcelCalculationWorkbench } from "@/components/quote/ExcelCalculationWorkbench";
import { CentralCalculationAssistant } from "@/components/quote/CentralCalculationAssistant";
import { QuoteDraftEditDialog } from "@/components/quote/QuoteDraftEditDialog";
import { QuoteRevisionDialog } from "@/components/quote/QuoteRevisionDialog";
import { QuoteRevisionComparisonDialog } from "@/components/quote/QuoteRevisionComparisonDialog";
import { buildQuotePdfDocument } from "@/domain/quotePdf";
import type { BillingProfile, PrintSettings } from "@/components/settings/printSettingsTypes";
import { useToast } from "@/hooks/use-toast";
import { quotesApi } from "@/services/api/quotes.api";
import type { QuoteItem } from "@/components/quote/useQuotesPageState";
import type { QuoteEmailDispatch } from "@/services/api/quotes.api";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { readDefaultDocumentOrientation } from "@/domain/documentOrientation";

const defaultQuotePrintSettings: PrintSettings = {
  logoDataUrl: "", logoName: "", logoSize: "medium", logoPlacement: "beside",
  letterhead: "", footer: "", paperSize: "A4", orientation: "portrait", marginPreset: "normal",
};
const formatQuoteMoney = (value: number) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(value);

function readQuotePrintConfiguration() {
  try {
    const layout = { ...defaultQuotePrintSettings, ...JSON.parse(localStorage.getItem("bauplan_beta_print_settings") || "{}") } as PrintSettings;
    const billing = JSON.parse(localStorage.getItem("bauplan_beta_billing_profile") || "{}") as Partial<BillingProfile>;
    if (!billing.supplierName?.trim() || !billing.supplierAddress?.trim()) return null;
    return { layout, billing: billing as BillingProfile };
  } catch {
    return null;
  }
}

const Quotes = () => {
  const { toast } = useToast();
  const { user, hasRole } = useAuth();
  const pdfAccountKey = `${user?.organizationId}:${user?.id}`;
  const pdfScope = React.useRef({ key: pdfAccountKey, active: true });
  if (pdfScope.current.key !== pdfAccountKey) pdfScope.current = { key: pdfAccountKey, active: true };
  React.useEffect(() => { const scope = pdfScope.current; scope.active = true; return () => { scope.active = false; }; }, [pdfAccountKey]);
  const canReadQuoteDispatches = hasRole(["ADMIN", "MANAGER", "USER"]);
  const canSendQuotes = hasRole(["ADMIN", "MANAGER"]);
  const canEditQuotes = hasRole(["ADMIN", "MANAGER", "USER"]);
  const [quoteToEdit, setQuoteToEdit] = React.useState<string | null>(null);
  const [quoteToRevise, setQuoteToRevise] = React.useState<string | null>(null);
  const [quoteToCompare, setQuoteToCompare] = React.useState<string | null>(null);
  const [quoteToSend, setQuoteToSend] = React.useState<QuoteItem | null>(null);
  const [quoteRecipient, setQuoteRecipient] = React.useState("");
  const [quoteEmailNote, setQuoteEmailNote] = React.useState("");
  const [quoteTaxTreatment, setQuoteTaxTreatment] = React.useState<"STANDARD" | "REVERSE_CHARGE_13B">("STANDARD");
  const [quoteOrientation, setQuoteOrientation] = React.useState<"portrait" | "landscape">(readDefaultDocumentOrientation);
  const [isQueueingQuote, setIsQueueingQuote] = React.useState(false);
  const [quoteForDispatchHistory, setQuoteForDispatchHistory] = React.useState<QuoteItem | null>(null);
  const [purchaseCostQuote, setPurchaseCostQuote] = React.useState<{ id: string; number: string; account: string } | null>(null);
  const [tenderOriginalsQuote, setTenderOriginalsQuote] = React.useState<{ id: string; number: string; account: string } | null>(null);
  const [quoteToConvert, setQuoteToConvert] = React.useState<{ quote: QuoteItem; account: string } | null>(null);
  const [quoteDispatches, setQuoteDispatches] = React.useState<QuoteEmailDispatch[]>([]);
  const [isLoadingDispatches, setIsLoadingDispatches] = React.useState(false);
  const [retryingDispatchId, setRetryingDispatchId] = React.useState<string | null>(null);
  const {
    activeTab,
    setActiveTab,
    isFullscreen,
    setIsFullscreen,
    searchTerm,
    setSearchTerm,
    openQuoteCreation,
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
    isLoading,
    isRefreshing,
    error,
    selectedQuoteForOrderConfirmation,
    setSelectedQuoteForOrderConfirmation,
    quotes,
    filteredQuotes,
    analytics,
    sortedQuotes,
    handleRefresh,
    handleSelectAll,
    handleSelectQuote,
    handleBatchOperationComplete,
    handleQuoteCreated,
  } = useQuotesPageState();
  const openProjectConversion = (quote: QuoteItem) => setQuoteToConvert({ quote, account: pdfAccountKey });
  const openOrderConfirmation = (quote: QuoteItem) => {
    setSelectedQuoteForOrderConfirmation({ id: quote.serverId, number: quote.id, customer: quote.customer,
      customerId: quote.customerNumber || '', customerEmail: quote.customerEmail, customerAddress: quote.address,
      projectName: quote.project, positions: quote.positions, amount: quote.amount });
    setShowOrderConfirmationDialog(true);
  };
  const presenceQuoteIds = React.useMemo(() => sortedQuotes.filter(quote => quote.editable && quote.status === 'draft')
    .map(quote => quote.serverId), [sortedQuotes]);
  const [creationOpened, setCreationOpened] = React.useState(false);
  const [creationRevision, setCreationRevision] = React.useState(0);
  React.useEffect(() => { if (activeTab === 'create') setCreationOpened(true); }, [activeTab]);

  const downloadQuotePdf = async (quote: (typeof quotes)[number]) => {
    const scope = pdfScope.current;
    const assertCurrentScope = () => { if (pdfScope.current !== scope || !scope.active) throw new Error('pdf_account_changed'); };
    const configuration = readQuotePrintConfiguration();
    if (!configuration) {
      toast({ title: "Firmendaten fehlen", description: "Bitte zuerst Firmenname und vollständige Absenderadresse in den Einstellungen hinterlegen.", variant: "destructive" });
      return;
    }
    try {
      const saved = await quotesApi.getById(quote.serverId);
      assertCurrentScope();
      if (saved.id !== quote.serverId) throw new Error('quote_reference_invalid');
      const current = mapApiQuoteToUi(saved);
      const { downloadLocalPdf } = await import("@/domain/localPdfExport");
      await downloadLocalPdf(buildQuotePdfDocument({
        previousRevision: current.previousRevision,
        nextRevision: current.nextRevision,
        documentTemplate: current.documentTemplate,
        documentAdjustment: current.documentAdjustment,
        number: current.id,
        customerNumber: current.customerNumber,
        customerName: current.customer,
        customerAddress: current.address === "-" ? undefined : current.address,
        customerContact: current.contact && current.contact !== current.customer ? `z. Hd. ${current.contact}` : undefined,
        projectName: current.project,
        issueDate: current.date,
        validUntil: current.validUntil,
        status: current.status,
        lines: current.positions,
        baseAmount: current.amount,
        totalAmount: current.amount,
        paymentTermsDays: configuration.billing.defaultPaymentTermsDays,
        taxTreatment: "standard",
        taxRate: configuration.billing.defaultTaxRate,
      }, configuration.layout, configuration.billing), assertCurrentScope);
      toast({ title: "PDF erstellt", description: `Angebot ${quote.id} wurde heruntergeladen.` });
    } catch {
      if (pdfScope.current !== scope || !scope.active) return;
      toast({ title: "PDF konnte nicht erstellt werden", description: "Bitte Angebots- und Firmendaten prüfen.", variant: "destructive" });
    }
  };

  const openQuoteDispatch = (quote: QuoteItem) => {
    setQuoteToSend(quote);
    setQuoteRecipient(quote.customerEmail || "");
    setQuoteEmailNote("");
    setQuoteTaxTreatment("STANDARD");
    setQuoteOrientation(readDefaultDocumentOrientation());
  };

  const queueQuoteDispatch = async () => {
    if (!quoteToSend || !/^\S+@\S+\.\S+$/.test(quoteRecipient.trim())) {
      toast({ title: "Empfänger prüfen", description: "Bitte eine gültige E-Mail-Adresse eintragen.", variant: "destructive" });
      return;
    }
    const configuration = readQuotePrintConfiguration();
    if (!configuration) {
      toast({ title: "Firmendaten fehlen", description: "Für den Versand müssen Firmen- und Steuerdaten vollständig gepflegt sein.", variant: "destructive" });
      return;
    }
    setIsQueueingQuote(true);
    try {
      const dispatch = await quotesApi.queueEmailDispatch(quoteToSend.serverId, {
        recipient: quoteRecipient.trim(),
        expectedUpdatedAt: quoteToSend.updatedAt,
        idempotencyKey: crypto.randomUUID(),
        taxTreatment: quoteTaxTreatment,
        taxRate: quoteTaxTreatment === "REVERSE_CHARGE_13B" ? 0 : configuration.billing.defaultTaxRate,
        orientation: quoteOrientation,
        note: quoteEmailNote.trim() || undefined,
      });
      toast({ title: "Versand eingeplant", description: `Das Angebot wird an ${dispatch.recipient} gesendet. Der Status wechselt erst nach bestätigter SMTP-Annahme.` });
      setQuoteToSend(null);
    } catch {
      toast({ title: "Versand nicht gestartet", description: "Angebot, Empfänger, Serverrevision oder SMTP-Konfiguration prüfen.", variant: "destructive" });
    } finally {
      setIsQueueingQuote(false);
    }
  };

  const loadQuoteDispatches = async (quote: QuoteItem) => {
    setQuoteForDispatchHistory(quote);
    setQuoteDispatches([]);
    setIsLoadingDispatches(true);
    try {
      setQuoteDispatches(await quotesApi.listEmailDispatches(quote.serverId));
    } catch {
      toast({ title: "Versandhistorie nicht verfügbar", description: "Die protokollierten Versandvorgänge konnten nicht geladen werden.", variant: "destructive" });
    } finally {
      setIsLoadingDispatches(false);
    }
  };

  const retryQuoteDispatch = async (dispatch: QuoteEmailDispatch) => {
    if (!quoteForDispatchHistory) return;
    setRetryingDispatchId(dispatch.id);
    try {
      await quotesApi.retryEmailDispatch(quoteForDispatchHistory.serverId, dispatch.id, crypto.randomUUID());
      setQuoteDispatches(await quotesApi.listEmailDispatches(quoteForDispatchHistory.serverId));
      toast({ title: "Erneuter Versand eingeplant", description: "Ein neuer, separat protokollierter Versandvorgang wurde angelegt." });
    } catch {
      toast({ title: "Wiederholung nicht möglich", description: "Der Vorgang wurde inzwischen geändert oder der Mailserver ist nicht konfiguriert.", variant: "destructive" });
    } finally {
      setRetryingDispatchId(null);
    }
  };

  const dispatchStatus = (status: QuoteEmailDispatch["status"]) => {
    switch (status) {
      case "QUEUED": return { label: "Warteschlange", variant: "outline" as const };
      case "SENDING": return { label: "Wird gesendet", variant: "secondary" as const };
      case "SENT": return { label: "Versendet", variant: "default" as const };
      case "FAILED": return { label: "Fehlgeschlagen", variant: "destructive" as const };
    }
  };

  const formatDispatchDate = (value?: string | null) => value
    ? new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
    : "–";

  const pageWrapperClass = isFullscreen
    ? "fixed inset-0 z-50 bg-background overflow-auto p-6"
    : "flex-1 w-full max-w-[1600px] mx-auto p-4 md:p-6 lg:p-8 pt-6 min-h-screen";

  const contentWrapperClass = isFullscreen
    ? "space-y-6 max-h-[calc(100vh-220px)] overflow-auto pr-1"
    : "space-y-6";

  const filterRowClass = isFullscreen
    ? "flex flex-wrap gap-3 md:items-center sticky top-16 z-20 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 border border-border/60 rounded-md p-3"
    : "flex flex-wrap gap-3 md:items-center";

  return (
    <LayoutWithSidebar
      breadcrumbItems={[
        { label: "Home", href: "/dashboard" },
        { label: "Angebote" },
      ]}
    >
      <div className={pageWrapperClass}>
        <input {...uploadInputProps} />
        {/* Page Header */}
        <PageHeaderCard className="mb-8" title="Angebote" eyebrow="Vertrieb" description="Angebote kalkulieren, prüfen und nachvollziehbar weiterverarbeiten." actions={<>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setIsFullscreen((prev) => !prev)}
              aria-label={
                isFullscreen ? "Ansicht verkleinern" : "Ansicht vergroessern"
              }
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </Button>
            <Button variant={activeTab === 'create' ? 'outline' : 'default'} onClick={() => activeTab === 'create' ? setActiveTab('overview') : openQuoteCreation()}>
              {activeTab !== 'create' && <Plus className="h-4 w-4" />}
              {activeTab === 'create' ? 'Zur Übersicht' : 'Neues Angebot'}
            </Button>
          </>} />

        <div className={contentWrapperClass}>
          {error ? (
            <Card className="mb-6 border-destructive/40 bg-destructive/5">
              <CardContent className="flex items-start gap-3 p-4">
                <AlertCircle className="mt-0.5 h-5 w-5 text-destructive" />
                <div className="space-y-1">
                  <p className="font-medium text-destructive">
                    Angebotsdaten konnten nicht geladen werden
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {error.message}
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : null}

          {isLoading ? (
            <Card className="mb-6">
              <CardContent className="flex items-center gap-3 p-6 text-muted-foreground">
                <RefreshCw className="h-4 w-4 animate-spin" />
                <span>Angebote werden geladen...</span>
              </CardContent>
            </Card>
          ) : null}

          {activeTab === 'overview' && !error && !isLoading && <section aria-label="Aktuelle Angebotsstände" className="mb-6 grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-4">
            <Card><CardContent className="space-y-1 p-4"><p className="text-sm text-muted-foreground">Aktuelle Angebote</p><p className="text-2xl font-semibold">{analytics.totalQuotes}</p><p className="text-xs text-muted-foreground">Ohne ersetzte Revisionen</p></CardContent></Card>
            <Card><CardContent className="space-y-1 p-4"><p className="text-sm text-muted-foreground">Angebotswerte gesamt</p><p className="break-words text-2xl font-semibold">{formatQuoteMoney(analytics.totalValue)}</p><p className="text-xs text-muted-foreground">Angebotsstände, kein Umsatz</p></CardContent></Card>
            <Card><CardContent className="space-y-1 p-4"><p className="text-sm text-muted-foreground">Angenommen</p><p className="text-2xl font-semibold">{analytics.acceptedQuotes}</p><p className="text-xs text-muted-foreground">{formatQuoteMoney(analytics.acceptedValue)} Angebotswert</p></CardContent></Card>
            <Card><CardContent className="space-y-1 p-4"><p className="text-sm text-muted-foreground">Versendet</p><p className="text-2xl font-semibold">{analytics.sentQuotes}</p><p className="text-xs text-muted-foreground">Noch nicht angenommen</p></CardContent></Card>
          </section>}

          {/* Main Content */}
          <Tabs
            hidden={activeTab === 'create'}
            value={activeTab === 'create' ? 'overview' : activeTab}
            onValueChange={setActiveTab}
            className="space-y-6"
          >
            <TabsList aria-label="Angebotsansichten" className="grid h-auto w-full grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-1 rounded-lg bg-muted/50 p-1 [&>button]:whitespace-normal [&>button]:px-2">
              <TabsTrigger
                value="overview"
                className="px-6 py-3 text-sm font-medium rounded-md data-[state=active]:bg-background data-[state=active]:shadow-sm transition-all"
              >
                Übersicht
              </TabsTrigger>
              <TabsTrigger
                value="conversion"
                className="px-6 py-3 text-sm font-medium rounded-md data-[state=active]:bg-background data-[state=active]:shadow-sm transition-all"
              >
                Projekt-Konvertierung
              </TabsTrigger>
              <TabsTrigger
                value="templates"
                className="px-6 py-3 text-sm font-medium rounded-md data-[state=active]:bg-background data-[state=active]:shadow-sm transition-all"
              >
                Vorlagen
              </TabsTrigger>
              <TabsTrigger
                value="excel"
                className="px-6 py-3 text-sm font-medium rounded-md data-[state=active]:bg-background data-[state=active]:shadow-sm transition-all"
              >
                Kalkulation
              </TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="space-y-6">
              {/* Search and Filter */}
              <Card
                className={
                  isFullscreen
                    ? "sticky top-0 z-20 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 shadow-sm border border-border/60"
                    : undefined
                }
              >
                <CardHeader className="p-3 sm:p-6">
                  <CardDescription>Angebote finden und bearbeiten</CardDescription>
                </CardHeader>
                <CardContent className="min-w-0 p-3 pt-0 sm:p-6 sm:pt-0">
                  <div className={filterRowClass}>
                    <div className="relative min-w-0 flex-1 basis-64">
                      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                      <Input
                        aria-label="Angebote durchsuchen"
                        placeholder="Angebote durchsuchen..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-10"
                      />
                    </div>
                    <Button
                      variant="outline"
                      onClick={() => setShowFilterDialog(true)}
                    >
                      Filter
                    </Button>
                    {selectedQuoteIds.length > 0 && (
                      <Button
                        onClick={() => setShowBatchOperations(true)}
                      >
                        <Settings className="h-4 w-4 mr-2" />
                        Auswahl bearbeiten ({selectedQuoteIds.length})
                      </Button>
                    )}
                  </div>

                  <div className="my-4 flex flex-wrap items-end gap-3">
                    <div className="w-44 max-w-full space-y-1"><Label htmlFor="quote-status-filter">Status</Label><Select value={statusFilter} onValueChange={setStatusFilter}><SelectTrigger id="quote-status-filter"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Alle Status</SelectItem><SelectItem value="draft">Entwurf</SelectItem><SelectItem value="sent">Versendet</SelectItem><SelectItem value="pending">Wartend</SelectItem><SelectItem value="accepted">Angenommen</SelectItem><SelectItem value="rejected">Abgelehnt</SelectItem><SelectItem value="expired">Abgelaufen</SelectItem></SelectContent></Select></div>
                    <div className="w-44 max-w-full space-y-1"><Label htmlFor="quote-sort">Sortieren nach</Label><Select value={sortBy} onValueChange={(value: 'date' | 'amount' | 'customer' | 'status') => setSortBy(value)}><SelectTrigger id="quote-sort"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="date">Datum</SelectItem><SelectItem value="amount">Betrag</SelectItem><SelectItem value="customer">Kunde</SelectItem><SelectItem value="status">Status</SelectItem></SelectContent></Select></div>
                    <Button variant="outline" aria-label="Sortierreihenfolge ändern" onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}>{sortOrder === 'asc' ? 'Aufsteigend' : 'Absteigend'}</Button>
                    <Button variant="ghost" onClick={handleRefresh} disabled={isRefreshing}><RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />Aktualisieren</Button>
                    <p className="pb-2 text-sm text-muted-foreground">{sortedQuotes.length} Treffer</p>
                  </div>

                  {/* Batch Selection Controls */}
                  {sortedQuotes.length > 0 && (
                    <div className="mb-4 flex min-w-0 flex-wrap items-center gap-3 rounded-lg bg-muted/40 p-3">
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="select-all"
                          className="!min-h-5 !min-w-5 !p-0"
                          checked={selectAll}
                          onCheckedChange={handleSelectAll}
                        />

                        <Label
                          htmlFor="select-all"
                          className="flex min-h-11 cursor-pointer items-center text-sm font-medium"
                        >
                          Alle auswählen ({sortedQuotes.length})
                        </Label>
                      </div>

                      {selectedQuoteIds.length > 0 && (
                        <div className="flex items-center space-x-2 text-sm text-muted-foreground">
                          <Users className="h-4 w-4" />
                          <span>
                            {selectedQuoteIds.length} von {sortedQuotes.length}{" "}
                            ausgewählt
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  <section aria-label="Angebotsliste" className="min-w-0 space-y-4">
                    {!error && !isLoading && sortedQuotes.length === 0 ? <div role="status" className="space-y-2 rounded-lg border border-dashed p-5">
                      <h3 className="text-base font-semibold">{quotes.length ? 'Keine passenden Angebote' : 'Noch keine Angebote vorhanden'}</h3>
                      <p className="text-sm text-muted-foreground">{quotes.length ? 'Bitte Suche, Status oder weitere Filter anpassen.' : 'Neue Angebote werden nach dem Speichern hier angezeigt.'}</p>
                    </div> : null}
                    <QuoteOverviewPresence quoteIds={presenceQuoteIds} active={activeTab === 'overview' && canEditQuotes && !quoteToEdit && !error && !isLoading}>
                      {quoteEditors => sortedQuotes.map(quote => <QuoteOverviewCard
                      key={quote.serverId}
                      quote={quote}
                      selected={selectedQuoteIds.includes(quote.id)}
                      onSelect={selected => handleSelectQuote(quote.id, selected)}
                      permissions={{ edit: canEditQuotes, send: canSendQuotes, readDispatches: canReadQuoteDispatches }}
                      editors={quoteEditors.get(quote.serverId)}
                      uploading={isUploadingForKey(quote.id)}
                      lastUploaded={uploadedDocuments[quote.id]}
                      actions={{
                        edit: () => setQuoteToEdit(quote.serverId),
                        pdf: () => { void downloadQuotePdf(quote); },
                        send: () => openQuoteDispatch(quote),
                        upload: () => handleQuoteUpload(quote),
                        dispatchHistory: () => { void loadQuoteDispatches(quote); },
                        purchaseCosts: canSendQuotes && user?.organizationId ? () => setPurchaseCostQuote({
                          id: quote.serverId, number: quote.id, account: pdfAccountKey,
                        }) : undefined,
                        tenderOriginals: canEditQuotes && quote.hasTenderOriginals ? () => setTenderOriginalsQuote({ id: quote.serverId, number: quote.id, account: pdfAccountKey }) : undefined,
                        revise: () => setQuoteToRevise(quote.serverId),
                        openRevision: () => { if (quote.nextRevision) setQuoteToEdit(quote.nextRevision.targetQuoteId); },
                        compare: () => setQuoteToCompare(quote.previousRevision ? quote.serverId : quote.nextRevision!.targetQuoteId),
                        convert: () => openProjectConversion(quote),
                        confirm: canSendQuotes ? () => openOrderConfirmation(quote) : undefined,
                      }}
                      />)}
                    </QuoteOverviewPresence>
                  </section>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="conversion" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Angenommene Angebote und Bauvorhaben</CardTitle>
                  <CardDescription>Aus der Annahme wird ein zentrales Bauvorhaben. Eine Auftragsbestätigung kann anschließend aus demselben Angebot erstellt werden.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {quotes.filter(quote => quote.status === 'accepted' && !quote.superseded).map(quote => (
                    <article key={quote.serverId} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 [overflow-wrap:anywhere]">
                      <div className="min-w-0">
                        <h3 className="font-medium">{quote.project}</h3>
                        <p className="text-sm text-muted-foreground">{quote.id} · {quote.customer}</p>
                      </div>
                      <Button type="button" className="h-auto min-h-11 whitespace-normal" disabled={!canEditQuotes} onClick={() => openProjectConversion(quote)}>
                        {quote.linkedProjectId ? 'Verknüpftes Bauvorhaben' : 'Bauvorhaben anlegen'}
                      </Button>
                    </article>
                  ))}
                  {!quotes.some(quote => quote.status === 'accepted' && !quote.superseded) && <p className="text-sm text-muted-foreground">Keine angenommenen Angebote vorhanden.</p>}
                </CardContent>
              </Card>
            </TabsContent>


            <TabsContent value="templates" className="space-y-6">
              <QuoteTemplatesManager mode="browse" />
            </TabsContent>

            <TabsContent value="excel" className="space-y-6">
              <CentralCalculationAssistant onCreated={() => void handleRefresh()} />
              <details className="rounded-lg border p-4">
                <summary className="cursor-pointer text-sm font-medium">Mit Excel-Vorlage kalkulieren</summary>
                <div className="mt-4"><ExcelCalculationWorkbench /></div>
              </details>
            </TabsContent>
          </Tabs>
          {(creationOpened || activeTab === 'create') && <section aria-label="Angebot anlegen" hidden={activeTab !== 'create'}>
            <EnhancedQuoteCreation key={creationRevision} onQuoteCreated={async quote => { await handleQuoteCreated(quote); setCreationRevision(value => value + 1); }} />
          </section>}
        </div>

        {canEditQuotes && quoteToConvert?.account === pdfAccountKey && <CentralQuoteProjectDialog key={quoteToConvert.quote.serverId}
          quoteId={quoteToConvert.quote.serverId} onClose={() => setQuoteToConvert(null)} onChanged={() => void handleRefresh()}
          onOrder={canSendQuotes ? () => { openOrderConfirmation(quoteToConvert.quote); setQuoteToConvert(null); } : undefined} />}

        {/* Order Confirmation Dialog */}
        <OrderConfirmationDialog
          open={showOrderConfirmationDialog}
          onOpenChange={setShowOrderConfirmationDialog}
          quoteData={selectedQuoteForOrderConfirmation}
          onOrderConfirmationCreated={(orderConfirmation) => {
            console.log("Order confirmation created:", orderConfirmation);
            // Here you could navigate to the order confirmation or show a success message
          }}
        />

        {/* Quote Batch Operations Dialog */}
        <QuoteBatchOperations
          open={showBatchOperations}
          onOpenChange={setShowBatchOperations}
          selectedQuoteIds={selectedQuoteIds}
          quotes={filteredQuotes.map((quote) => ({
            id: quote.id,
            customer: quote.customer,
            project: quote.project,
            amount: quote.amount,
            status: quote.status,
          }))}
          onOperationComplete={handleBatchOperationComplete}
        />

        <AdvancedFilterDialog
          isOpen={showFilterDialog}
          onClose={() => setShowFilterDialog(false)}
          onSave={(filter) => {
            setAdvancedFilter(filter);
            setShowFilterDialog(false);
          }}
          title="Erweiterten Filter konfigurieren"
        />

        <Dialog open={Boolean(quoteToSend)} onOpenChange={(open) => { if (!open && !isQueueingQuote) setQuoteToSend(null); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Angebot per E-Mail versenden</DialogTitle>
              <DialogDescription>
                Das Angebots-PDF wird serverseitig erzeugt und als unveränderbarer Snapshot protokolliert. Als versendet gilt es erst nach bestätigter Annahme durch den Mailserver.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label htmlFor="quote-email-recipient">Empfänger</Label>
                <Input id="quote-email-recipient" type="email" value={quoteRecipient} onChange={(event) => setQuoteRecipient(event.target.value)} placeholder="kunde@firma.de" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="quote-email-note">Begleittext (optional)</Label>
                <Input id="quote-email-note" value={quoteEmailNote} onChange={(event) => setQuoteEmailNote(event.target.value)} placeholder="Persönlicher Hinweis zum Angebot" />
              </div>
              <div className="space-y-2">
                <Label>Steuerbehandlung des Angebots</Label>
                <Select value={quoteTaxTreatment} onValueChange={(value) => setQuoteTaxTreatment(value as "STANDARD" | "REVERSE_CHARGE_13B")}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="STANDARD">Standard-Umsatzsteuer</SelectItem>
                    <SelectItem value="REVERSE_CHARGE_13B">§13b - Steuerschuldnerschaft des Leistungsempfängers</SelectItem>
                  </SelectContent>
                </Select>
                {quoteTaxTreatment === "REVERSE_CHARGE_13B" ? <p className="text-xs text-amber-700">Nur wählen, wenn die Voraussetzungen geprüft und dokumentiert wurden. Es wird keine Umsatzsteuer ausgewiesen.</p> : null}
              </div>
              <div className="space-y-2">
                <Label>Seitenformat</Label>
                <Select value={quoteOrientation} onValueChange={(value) => setQuoteOrientation(value as "portrait" | "landscape")}>
                  <SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="portrait">Hochformat</SelectItem><SelectItem value="landscape">Querformat</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="rounded-md border bg-muted/40 p-3 text-sm">
                <p><strong>Angebot:</strong> {quoteToSend?.id}</p>
                <p><strong>Kunde:</strong> {quoteToSend?.customer}</p>
                <p><strong>Gültig bis:</strong> {quoteToSend?.validUntil}</p>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" disabled={isQueueingQuote} onClick={() => setQuoteToSend(null)}>Abbrechen</Button>
              <Button disabled={isQueueingQuote || !quoteRecipient.trim()} onClick={() => void queueQuoteDispatch()}>{isQueueingQuote ? "Wird eingeplant..." : "Verbindlich versenden"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={Boolean(quoteForDispatchHistory)} onOpenChange={(open) => { if (!open && !retryingDispatchId) setQuoteForDispatchHistory(null); }}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Versandstatus · {quoteForDispatchHistory?.id}</DialogTitle>
              <DialogDescription>
                Nachvollziehbare Versandhistorie mit Zustellstatus und Anzahl der Versuche. Ein Angebot gilt nur nach bestätigter Annahme durch den Mailserver als versendet.
              </DialogDescription>
            </DialogHeader>
            <div className="max-h-[60vh] space-y-3 overflow-y-auto py-2">
              {isLoadingDispatches ? (
                <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"><RefreshCw className="h-4 w-4 animate-spin" /> Versandhistorie wird geladen …</div>
              ) : quoteDispatches.length === 0 ? (
                <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">Für dieses Angebot wurde noch kein E-Mail-Versand protokolliert.</div>
              ) : quoteDispatches.map((dispatch) => {
                const status = dispatchStatus(dispatch.status);
                return (
                  <div key={dispatch.id} className="rounded-lg border p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={status.variant}>{status.label}</Badge>
                          <span className="text-xs text-muted-foreground">{dispatch.attempts} von {dispatch.maxAttempts} Versuchen</span>
                        </div>
                        <p className="truncate text-sm font-medium">{dispatch.recipient}</p>
                        <p className="text-xs text-muted-foreground">Eingeplant: {formatDispatchDate(dispatch.createdAt)}</p>
                        {dispatch.sentAt ? <p className="text-xs text-muted-foreground">Mailserver bestätigt: {formatDispatchDate(dispatch.sentAt)}</p> : null}
                        {dispatch.lastError ? <p className="mt-2 rounded bg-destructive/10 px-2 py-1 text-xs text-destructive">{dispatch.lastError}</p> : null}
                      </div>
                      {dispatch.status === "FAILED" && dispatch.attempts >= dispatch.maxAttempts ? (
                        <Button size="sm" variant="outline" disabled={Boolean(retryingDispatchId)} onClick={() => void retryQuoteDispatch(dispatch)}>
                          <RefreshCw className={`mr-2 h-4 w-4 ${retryingDispatchId === dispatch.id ? "animate-spin" : ""}`} />
                          Neuen Versuch anlegen
                        </Button>
                      ) : dispatch.status === "FAILED" ? <p className="text-xs text-muted-foreground">Nächster Versuch wird automatisch eingeplant.</p> : null}
                    </div>
                  </div>
                );
              })}
            </div>
            <DialogFooter>
              <Button variant="outline" disabled={Boolean(retryingDispatchId)} onClick={() => setQuoteForDispatchHistory(null)}>Schließen</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      {canSendQuotes && user?.organizationId && purchaseCostQuote?.account === pdfAccountKey ? <QuotePurchaseCostSourcesDialog
        key={purchaseCostQuote.id} organizationId={user.organizationId} quoteId={purchaseCostQuote.id}
        quoteNumber={purchaseCostQuote.number} onClose={() => setPurchaseCostQuote(null)}
      /> : null}
      {canEditQuotes && tenderOriginalsQuote?.account === pdfAccountKey ? <QuoteTenderOriginalsDialog
        key={tenderOriginalsQuote.id} quoteId={tenderOriginalsQuote.id} quoteNumber={tenderOriginalsQuote.number} onClose={() => setTenderOriginalsQuote(null)}
      /> : null}
      {quoteToEdit ? <QuoteDraftEditDialog quoteId={quoteToEdit} open onOpenChange={open => { if (!open) setQuoteToEdit(null); }} onSaved={result => { toast({ title: "Angebot gespeichert", description: `${result.number} wurde aktualisiert. Es wurde nichts versendet.` }); void handleRefresh(); }} /> : null}
      {quoteToRevise ? <QuoteRevisionDialog quoteId={quoteToRevise} open onOpenChange={open => { if (!open) setQuoteToRevise(null); }} onCreated={id => { setQuoteToEdit(id); void handleRefresh(); }} /> : null}
      {quoteToCompare ? <QuoteRevisionComparisonDialog quoteId={quoteToCompare} open onOpenChange={open => { if (!open) setQuoteToCompare(null); }} /> : null}
    </LayoutWithSidebar>
  );
};

export default Quotes;
