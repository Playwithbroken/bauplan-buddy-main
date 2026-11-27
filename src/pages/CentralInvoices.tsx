import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, Loader2, Plus, RefreshCw, Search } from 'lucide-react';
import { LayoutWithSidebar } from '@/components/LayoutWithSidebar';
import { InvoiceGenerationDialog } from '@/components/dialogs/InvoiceGenerationDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge, DocumentEditors } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { getInvoices, queueInvoiceEmail, getInvoiceEInvoicePreflight, type InvoiceEInvoicePreflight, type InvoiceRecord, type QueueInvoiceEmailRequest } from '@/services/api/invoiceWorkflowApi';
import { projectsApi, type Project } from '@/services/api/projects.api';
import { WorkSheetBoard } from '@/components/invoice/WorkSheetBoard';
import { InvoiceEmailDialog } from '@/components/invoice/InvoiceEmailDialog';
import InvoicePdfControls from '@/components/invoice/InvoicePdfControls';
import { InvoicePaymentsDialog } from '@/components/invoice/InvoicePaymentsDialog';
import { InvoiceOverviewPresence, InvoicePresence } from '@/components/invoice/InvoicePresence';
import { BankStatementImportDialog } from '@/components/invoice/BankStatementImportDialog';
import { PositionCatalogPanel } from '@/components/position-catalog/PositionCatalogPanel';
import { WageAndRecipeCatalogPanel } from '@/components/position-catalog/WageAndRecipeCatalogPanel';
import { CustomerOrderConfirmationBoard } from '@/components/order-confirmation/CustomerOrderConfirmationBoard';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/contexts/AuthContext';
import { bookkeepingViewKey, readBookkeepingView, saveBookkeepingView, type BookkeepingTab, type BookkeepingView } from '@/domain/bookkeepingView';
import { formatReportMoney } from '@/domain/reportMoney';
import { documentAdjustmentLabel } from '@/domain/documentAdjustment';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { InvoiceEInvoiceDetailsDialog } from '@/components/invoice/InvoiceEInvoiceDetailsDialog';
import { InvoiceXmlPreviewPanel } from '@/components/invoice/InvoiceXmlPreviewPanel';
import { PartialCancellationPreview } from '@/components/invoice/PartialCancellationPreview';
import { PublicInvoiceValidatorLink } from '@/components/invoice/PublicInvoiceValidatorLink';
import {invoiceXmlPreviewApi,type CancellationDraftView,type CancellationDraftCheck} from '@/services/api/invoiceXmlPreview.api';
import {getInvoicePayments,type InvoicePayments} from '@/services/api/invoicePaymentsApi';
import {DialogCancelButton} from '@/components/ui/dialog-safety';
import { ApiError } from '@/services/apiClient';

const invoiceAmount = (invoice: InvoiceRecord) => invoice.totalAmount == null ? 'Betrag nicht verfügbar' : formatReportMoney(invoice.totalAmount).replace(/€$/, invoice.currency === 'EUR' ? '€' : /^[A-Z]{3}$/.test(invoice.currency) ? invoice.currency : 'Währung fehlt');
const statusLabel: Record<string, string> = {
  draft: 'Entwurf', released: 'Freigegeben', sent: 'Versendet', paid: 'Bezahlt', overdue: 'Überfällig', cancelled: 'Storniert',
};
function invoiceDate(value: string) {
  const date = value?.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(`${date}T00:00:00Z`)) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) return 'Nicht angegeben';
  return date.split('-').reverse().join('.');
}

export default function CentralInvoices() {
  const { user } = useAuth();
  const viewKey = bookkeepingViewKey(user?.organizationId, user?.id);
  return <CentralInvoicesWorkspace key={viewKey || 'anonymous'} viewKey={viewKey} organizationId={user?.organizationId ?? ''} canManageTemplates={user?.role === 'ADMIN' || user?.role === 'MANAGER'} />;
}

function CentralInvoicesWorkspace({ viewKey, organizationId, canManageTemplates }: { viewKey: string | null; organizationId: string; canManageTemplates: boolean }) {
  const [view, setView] = useState<BookkeepingView>(() => readBookkeepingView(viewKey));
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab !== 'invoices' && tab !== 'worksheets' && tab !== 'confirmations' && tab !== 'catalog') return;
    setView(current => ({ ...current, tab }));
    // Consume the navigation hint so later tab choices and reloads retain the personal view.
    const next = new URLSearchParams(searchParams);
    next.delete('tab');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);
  const updateView = (patch: Partial<BookkeepingView>) => setView(current => ({ ...current, ...patch }));
  useEffect(() => { saveBookkeepingView(viewKey, view); }, [view, viewKey]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [emailInvoice, setEmailInvoice] = useState<InvoiceRecord | null>(null);
  const [emailCancellation,setEmailCancellation]=useState<{number:string;orientation:'portrait'|'landscape'}>();
  const [paymentInvoice, setPaymentInvoice] = useState<InvoiceRecord | null>(null);
  const [eInvoice, setEInvoice] = useState<InvoiceRecord | null>(null);
  const [cancellationInvoice,setCancellationInvoice]=useState<InvoiceRecord|null>(null);
  const [bankImportOpen, setBankImportOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [search, setSearch] = useState('');
  useEffect(() => {
    const incoming = searchParams.get('search');
    if (incoming === null) return;
    setSearch(incoming.slice(0, 100));
    setView(current => ({ ...current, tab: 'invoices' }));
    const next = new URLSearchParams(searchParams);
    next.delete('search');
    next.delete('tab');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);
  const [status, setStatus] = useState('all');
  const loadVersion = useRef(0);

  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    setLoading(true);
    setError('');
    try {
      const [nextInvoices, nextProjects] = await Promise.all([getInvoices(), projectsApi.getAll()]);
      if (version !== loadVersion.current) return;
      setInvoices(nextInvoices);
      setProjects(nextProjects);
    } catch (loadError) {
      if (version !== loadVersion.current) return;
      setInvoices([]);
      // Keep an already open invoice form mounted; failed refreshes must not discard its project context.
      setError(loadError instanceof Error ? loadError.message : 'Zentrale Rechnungsdaten konnten nicht geladen werden.');
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  }, []);

  const cancelPendingLoad = useCallback(() => { loadVersion.current++; }, []);
  useEffect(() => { void load(); return cancelPendingLoad; }, [load, cancelPendingLoad]);
  const filteredInvoices = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('de-DE');
    return invoices.filter(invoice => (status === 'all' || invoice.status === status) && (!query || [invoice.number, invoice.customerName, invoice.customerId, invoice.projectName, invoice.projectId, invoice.customerOrderNumber, invoice.customerReference].some(value => value?.toLocaleLowerCase('de-DE').includes(query))));
  }, [invoices, search, status]);
  const presenceInvoiceIds = useMemo(() => filteredInvoices
    .filter(invoice => invoice.status === 'draft' && invoice.currency === 'EUR')
    .map(invoice => invoice.id), [filteredInvoices]);
  const selectedProject = useMemo(() => projects.find((project) => project.id === projectId), [projectId, projects]);
  const sendInvoice = async (input: QueueInvoiceEmailRequest) => {
    if (!emailInvoice) return;
    const dispatch = await queueInvoiceEmail(emailInvoice.id, input);
    if (input.confirmation!=='SEND_INVOICE_EMAIL') return dispatch;
    setNotice(`Versandauftrag für ${emailInvoice.number} ist ${dispatch.status === 'SENT' ? 'bestätigt' : 'sicher eingeplant'}.`);
    setEmailInvoice(null);
    await load();
  };
  const invoiceCreated = () => { updateView({ tab: 'invoices' }); void load(); };

  return (
    <LayoutWithSidebar breadcrumbItems={[{ label: 'Home', href: '/dashboard' }, { label: 'Buchhaltung' }]}>
      <main className="mx-auto min-h-screen w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0"><p className="text-sm font-medium text-primary">Gemeinsame Firmendatenbank</p><h1 className="text-3xl font-bold tracking-tight">Buchhaltung & Leistungen</h1><p className="mt-2 max-w-prose text-sm leading-relaxed text-muted-foreground">Rechnungen, Leistungsnachweise und wiederverwendbare Positionen an einem Ort.</p></div>
          <Button type="button" variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className="mr-2 h-4 w-4" />Aktualisieren</Button>
        </header>

        <details className="rounded-lg border bg-card px-4 py-3">
          <summary className="cursor-pointer text-sm font-medium">Ansicht anpassen</summary>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <label className="space-y-1 text-sm">Rechnungskarten<select aria-label="Dichte der Rechnungskarten" className="block h-10 rounded-md border bg-background px-3" value={view.density} onChange={event => updateView({ density: event.target.value as BookkeepingView['density'] })}><option value="comfortable">Komfortabel · mehr Weißraum</option><option value="compact">Kompakt · mehr Karten</option></select></label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={view.showHelp} onChange={event => updateView({ showHelp: event.target.checked })} />Einführung anzeigen</label>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Ansicht und letzter Reiter werden für Ihr Benutzerkonto und Ihre Firma auf diesem Gerät gespeichert. Belege, Firmendesign und Berechtigungen bleiben unverändert.</p>
          {view.showHelp ? <p className="mt-3 max-w-prose text-sm leading-relaxed text-muted-foreground">Wählen Sie zuerst einen Bereich. Arbeitszettel dokumentieren Leistungen ohne Preise. Im Firmenkatalog hinterlegen Sie wiederverwendbare Materialien und Leistungen; kopierte Texte können Sie im neuen Beleg anpassen.</p> : null}
        </details>
        {error ? <div role="alert" className="flex items-start gap-2 rounded-md border border-destructive/40 p-4 text-destructive"><AlertCircle className="h-5 w-5 shrink-0" />{error}</div> : null}
        {notice ? <div role="status" className="rounded-md border border-primary/30 bg-primary/5 p-4 text-sm">{notice}</div> : null}

        <Tabs value={view.tab} onValueChange={tab => updateView({ tab: tab as BookkeepingTab })} className="space-y-6">
          <TabsList aria-label="Bereiche der Buchhaltung" className="grid h-auto w-full grid-cols-2 gap-1 p-1 sm:grid-cols-4">
            <TabsTrigger value="invoices" className="min-h-11 min-w-0 whitespace-normal px-2 text-sm leading-snug">Rechnungen</TabsTrigger>
            <TabsTrigger value="worksheets" className="min-h-11 min-w-0 whitespace-normal px-2 text-sm leading-snug">Arbeitszettel</TabsTrigger>
            <TabsTrigger value="confirmations" aria-label="Auftragsbestätigungen" className="min-h-11 min-w-0 whitespace-normal px-2 text-sm leading-snug"><span className="min-w-0">Auftrags<wbr />bestätigungen</span></TabsTrigger>
            <TabsTrigger value="catalog" className="min-h-11 min-w-0 whitespace-normal px-2 text-sm leading-snug">Firmenkatalog</TabsTrigger>
          </TabsList>
          <TabsContent value="invoices" forceMount hidden={view.tab !== 'invoices'} className="space-y-5 data-[state=inactive]:hidden">
        {canManageTemplates ? <Card>
          <CardHeader className="pb-3"><CardTitle className="text-base">Neue Rechnung aus Projekt</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3 md:flex-row">
            <select aria-label="Projekt für neue Rechnung auswählen" disabled={dialogOpen} className="h-11 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm" value={projectId} onChange={(event) => setProjectId(event.target.value)}>
              <option value="">Projekt und zugehörigen Kunden auswählen…</option>
              {projects.map((project) => <option key={project.id} value={project.id}>{project.name} · {project.customerName}</option>)}
            </select>
            <Button type="button" className="min-h-11 whitespace-normal" disabled={!selectedProject || loading || Boolean(error)} onClick={() => setDialogOpen(true)}><Plus className="mr-2 h-4 w-4" />Rechnung erstellen</Button>
          </CardContent>
        </Card> : null}

        <section aria-label="Rechnungsliste" className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0"><h2 className="text-lg font-semibold">Rechnungsübersicht</h2><p className="mt-1 text-sm text-muted-foreground">Gespeicherte Belege und ihr gemeldeter Status. Zahlungsstand und Restbetrag separat prüfen.</p></div>
            {canManageTemplates && organizationId ? <div className="max-w-full space-y-1"><Button type="button" variant="outline" className="min-h-11 max-w-full whitespace-normal" onClick={() => setBankImportOpen(true)}>Bankimport · Prüfliste</Button><p className="text-xs text-muted-foreground">Kontoauszüge und Zahlungszuordnungen</p></div> : null}
          </div>
          <fieldset aria-label="Rechnungen filtern" className="grid min-w-0 gap-3 rounded-lg border bg-card p-3 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,14rem)_auto] sm:items-end">
            <label className="min-w-0 space-y-2 text-sm font-medium">Rechnungen durchsuchen<div className="relative"><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Rechnungen durchsuchen" className="h-11 pl-9" placeholder="Nummer, Kunde, Projekt oder Kundenreferenz" value={search} onChange={event => setSearch(event.target.value)} /></div></label>
            <label className="min-w-0 space-y-2 text-sm font-medium">Belegstatus<select aria-label="Rechnungsstatus filtern" className="block h-11 w-full min-w-0 rounded-md border bg-background px-3 text-sm font-normal" value={status} onChange={event => setStatus(event.target.value)}><option value="all">Alle Status</option>{Object.entries(statusLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            {search || status !== 'all' ? <Button type="button" variant="ghost" className="min-h-11 whitespace-normal" onClick={() => { setSearch(''); setStatus('all'); }}>Filter zurücksetzen</Button> : null}
          </fieldset>
          {!loading && !error ? <p role="status" className="text-sm text-muted-foreground">{filteredInvoices.length} von {invoices.length} geladenen Rechnungen · Suche in Nummern, Kunden, Projekten und Kundenreferenzen</p> : null}
        {loading ? <div role="status" className="flex items-center gap-2 rounded-md border p-6 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />Zentrale Rechnungen werden geladen…</div> : null}
        {!loading && !error && !invoices.length ? <div className="rounded-md border border-dashed p-10 text-center text-muted-foreground">Noch keine zentrale Rechnung vorhanden.</div> : null}
        {!loading && !error && invoices.length > 0 && !filteredInvoices.length ? <p className="rounded-md border border-dashed p-6 text-sm text-muted-foreground">Keine Rechnungen passen zu diesen Filtern.</p> : null}
        <InvoiceOverviewPresence documentIds={presenceInvoiceIds}
          active={view.tab === 'invoices' && canManageTemplates && !loading && !error && !eInvoice}>
          {editors => <div data-density={view.density} className={`grid gap-4 md:grid-cols-2 ${view.density === 'compact' ? 'lg:grid-cols-3 xl:grid-cols-4' : 'xl:grid-cols-3'}`}>
          {!loading && !error && filteredInvoices.map((invoice) => (
            <Card key={invoice.id} role="article" aria-label={`Rechnung ${invoice.number}`} className="dialog-container flex min-w-0 flex-col [overflow-wrap:anywhere]">
              <CardHeader className="gap-2 p-4 pb-3"><div className="flex min-w-0 flex-wrap items-start justify-between gap-2"><CardTitle className="min-w-0 text-base leading-snug">{invoice.number}</CardTitle><Badge variant="outline" className={`max-w-full whitespace-normal ${invoice.status === 'overdue' ? 'border-destructive/40 text-destructive' : ''}`}>{statusLabel[invoice.status] || 'Status nicht angegeben'}</Badge></div><p className="text-sm text-muted-foreground">{invoice.customerName || invoice.customerId || 'Kunde nicht angegeben'}</p>
                <DocumentEditors editors={editors.get(invoice.id)} target="die Grunddaten" />
              </CardHeader>
              <CardContent className="flex flex-1 flex-col gap-4 p-4 pt-0 text-sm">
                <dl className="grid min-w-0 gap-3 dialog-sm:grid-cols-2">
                  <div><dt className="text-xs text-muted-foreground">Projekt</dt><dd className="mt-1">{invoice.projectName || invoice.projectId || 'Nicht angegeben'}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Fällig am</dt><dd className="mt-1 tabular-nums">{invoiceDate(invoice.dueDate)}</dd></div>
                </dl>
                {invoice.customerOrderNumber || invoice.customerReference ? <details className="border-t pt-1"><summary className="min-h-11 cursor-pointer py-3 font-medium">Kundenreferenzen</summary><dl className="space-y-3 pt-2">{invoice.customerOrderNumber ? <div><dt className="text-xs text-muted-foreground">Ihre Bestellnummer</dt><dd className="mt-1 whitespace-pre-line">{invoice.customerOrderNumber}</dd></div> : null}{invoice.customerReference ? <div><dt className="text-xs text-muted-foreground">Ihr Zeichen / Ansprechpartner</dt><dd className="mt-1 whitespace-pre-line">{invoice.customerReference}</dd></div> : null}</dl></details> : null}
                {invoice.documentAdjustment ? <p className="break-words text-muted-foreground">{documentAdjustmentLabel(invoice.documentAdjustment)}: {invoice.documentAdjustment.type === 'discount' ? '-' : '+'}{formatReportMoney(Number(invoice.documentAdjustment.amount))} netto · im Gesamtbetrag enthalten</p> : null}
                {invoice.taxTreatment === 'reverse_charge_13b' ? <Badge variant="outline" className="self-start">§ 13b · Netto</Badge> : null}
                <div className="mt-auto space-y-1"><p className="text-xs text-muted-foreground">{invoice.taxTreatment === 'reverse_charge_13b' ? 'Rechnungsbetrag · § 13b' : 'Rechnungsbetrag gesamt'}</p><p className="text-xl font-semibold tabular-nums">{invoiceAmount(invoice)}</p></div>
                {invoice.refundDueAmount&&invoice.refundDueAmount!=='0.00'?<p className="break-words text-sm font-medium">{invoice.outstandingRefundAmount==='0.00'?'Rückzahlung vollständig erfasst':`Zur Erstattung offen ${formatReportMoney(invoice.outstandingRefundAmount??invoice.refundDueAmount)}`}</p>:null}
                {invoice.released||invoice.status==='released' ? canManageTemplates&&organizationId ? <div className="flex flex-wrap gap-2 border-t pt-3">
                  <Button type="button" onClick={()=>setEInvoice(invoice)}>Freigegebene Dateien</Button>
                  <Button type="button" variant="outline" onClick={()=>{setNotice('');setEmailInvoice(invoice);}}>E-Mail-Versand</Button>
                  {invoice.status==='cancelled'&&invoice.refundDueAmount&&invoice.refundDueAmount!=='0.00'?<Button type="button" variant="outline" onClick={()=>setPaymentInvoice(invoice)}>Rückzahlungen</Button>:null}
                  {invoice.status!=='released'&&invoice.status!=='cancelled'?<Button type="button" variant="outline" onClick={()=>setPaymentInvoice(invoice)}>Zahlungseingänge</Button>:null}
                  {invoice.status!=='released'?<Button type="button" variant="outline" onClick={()=>setCancellationInvoice(invoice)}>{invoice.status==='cancelled'?'Stornobeleg':'Stornoentwurf'}</Button>:null}
                </div> : null : <InvoicePdfControls id={invoice.id} number={invoice.number} primary actions={[
                  ...(canManageTemplates && organizationId ? [{ label: 'Zahlungseingänge & Restbetrag', onSelect: () => setPaymentInvoice(invoice) }] : []),
                  ...(canManageTemplates && organizationId ? [{ label: 'E-Rechnung: Daten prüfen', onSelect: () => setEInvoice(invoice) }] : []),
                  { label: 'Per E-Mail senden', disabled: invoice.status === 'cancelled', onSelect: () => { setNotice(''); setEmailInvoice(invoice); } },
                ]} />}
              </CardContent>
            </Card>
          ))}
          </div>}
        </InvoiceOverviewPresence>
        </section>
          </TabsContent>
          <TabsContent value="worksheets" forceMount hidden={view.tab !== 'worksheets'} className="data-[state=inactive]:hidden"><WorkSheetBoard projects={projects} templateRevision={catalogRevision} onTemplatesChanged={() => setCatalogRevision(value => value + 1)} onInvoiceCreated={invoiceCreated} canManageTemplates={canManageTemplates} /></TabsContent>
          <TabsContent value="confirmations" forceMount hidden={view.tab !== 'confirmations'} className="data-[state=inactive]:hidden"><CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={invoiceCreated} active={view.tab === 'confirmations'} /></TabsContent>
          <TabsContent value="catalog" forceMount hidden={view.tab !== 'catalog'} className="data-[state=inactive]:hidden space-y-6"><PositionCatalogPanel refreshToken={catalogRevision} onChanged={() => setCatalogRevision(value => value + 1)} /><WageAndRecipeCatalogPanel active={view.tab === 'catalog'} /></TabsContent>
        </Tabs>
      </main>
      {selectedProject ? <InvoiceGenerationDialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) void load(); }} projectData={{ id: selectedProject.id, name: selectedProject.name, customer: selectedProject.customerName, customerId: selectedProject.customerId, customerEmail: selectedProject.customerEmail, customerAddress: selectedProject.customerAddress }} /> : null}
      {emailInvoice ? <InvoiceEmailDialog key={emailInvoice.id} invoice={emailInvoice} cancellation={emailCancellation} onClose={() => {
        setEmailInvoice(null);
        setEmailCancellation(undefined);
        if(emailInvoice.released||emailInvoice.status==='released')void load();
      }} onSave={sendInvoice} /> : null}
      {paymentInvoice && canManageTemplates && organizationId ? <InvoicePaymentsDialog key={paymentInvoice.id} organizationId={organizationId} invoiceId={paymentInvoice.id} number={paymentInvoice.number} onClose={() => setPaymentInvoice(null)} onChanged={() => void load()} /> : null}
      {eInvoice && canManageTemplates && organizationId ? <InvoiceEInvoiceCheckDialog key={eInvoice.id} invoice={eInvoice} onClose={() => setEInvoice(null)} onReleased={()=>{
        setEInvoice(current=>current&&{...current,status:'released',released:true});
        void load();
      }} onDraftRevised={()=>void load()} /> : null}
      {bankImportOpen && canManageTemplates && organizationId ? <BankStatementImportDialog organizationId={organizationId} onClose={() => { setBankImportOpen(false); void load(); }} /> : null}
      {cancellationInvoice&&canManageTemplates&&organizationId?<CancellationDraftDialog key={cancellationInvoice.id} invoice={cancellationInvoice} onClose={()=>setCancellationInvoice(null)} onBooked={()=>void load()}
        organizationId={organizationId} onPayments={()=>{
          setPaymentInvoice(cancellationInvoice);
          setCancellationInvoice(null);
        }}
        onEmail={(number,orientation)=>{
          setEmailCancellation({number,orientation});
          setEmailInvoice(cancellationInvoice);
          setCancellationInvoice(null);
        }}/>:null}
    </LayoutWithSidebar>
  );
}

const cancellationBlockText={
  UNAVAILABLE:'Stornoentwürfe sind hier noch nicht aktiviert.',
  PAYMENT_EXISTS:'Der Zahlungsstand muss vor einer Rechnungskorrektur gesondert geprüft werden.',
  NOT_SENT:'Ein Stornoentwurf ist erst nach bestätigtem Versand der freigegebenen Rechnung möglich.',
  SOURCE_UNVERIFIED:'Die freigegebene Originalrechnung konnte für diesen Stornoentwurf nicht vollständig bestätigt werden.',
  ADVANCE_TRANSFER:'Dieser Beleg ist mit einer Verrechnung in der Schlussabrechnung verbunden. Ein Storno erfordert die gemeinsame Rückabwicklung der verknüpften Belege.',
};
function CancellationDraftDialog({invoice,organizationId,onClose,onBooked,onEmail,onPayments}:{invoice:InvoiceRecord;organizationId:string;onClose:()=>void;onBooked:()=>void;onPayments:()=>void;
  onEmail:(number:string,orientation:'portrait'|'landscape')=>void}) {
  const {hasRole}=useAuth();
  const canCreate=hasRole(['ADMIN']);
  const [view,setView]=useState<CancellationDraftView|null>(null);
  const [check,setCheck]=useState<CancellationDraftCheck|null>(null);
  const [reason,setReason]=useState('');
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState('');
  const [confirmed,setConfirmed]=useState(false);
  const [partialMode,setPartialMode]=useState(false);
  const [partialSaved,setPartialSaved]=useState(false);
  const [partialDirty,setPartialDirty]=useState(false);
  const [partialSaving,setPartialSaving]=useState(false);
  const [printOrientation,setPrintOrientation]=useState<'portrait'|'landscape'>('portrait');
  const onBookedRef=useRef(onBooked);
  onBookedRef.current=onBooked;
  const controller=useRef<AbortController|null>(null);
  const run=useCallback(async(action:'read'|'create'|'check'|'approve'|'book',value='',fingerprint='')=>{
    if(controller.current)return;
    const request=new AbortController();
    controller.current=request;
    setBusy(true);
    setError('');
    setCheck(null);
    setConfirmed(false);
    try{
      if(action==='check'){
        const result=await invoiceXmlPreviewApi.checkCancellationDraft(invoice.id,value,request.signal);
        if(!request.signal.aborted)setCheck(result);
      }else{
        const data=action==='book'
          ?await invoiceXmlPreviewApi.bookCancellation(invoice.id,value,request.signal,fingerprint||'0.00')
          :action==='approve'
          ?await invoiceXmlPreviewApi.approveCancellationDraft(invoice.id,value,fingerprint,request.signal)
          :action==='read'
            ?await invoiceXmlPreviewApi.cancellationDraft(invoice.id,request.signal)
            :await invoiceXmlPreviewApi.createCancellationDraft(invoice.id,value,request.signal);
        if(data.invoiceNumber!==invoice.number)throw new Error('invoice mismatch');
        if(!request.signal.aborted){
          setView(data);
          if(data.booking&&invoice.status!=='cancelled')onBookedRef.current();
        }
      }
    }catch(failure){
      if(!request.signal.aborted){
        setView(null);
        if(action==='book'&&failure instanceof ApiError&&(failure.details as { error?: string }|undefined)?.error==='invoice_payment_reverse_allocation_together'){
          setError('Diese Rechnung gehört zu einer aktiven Sammelzahlung. Prüfe die gesamte Verteilung im Bankabgleich vor dem Vollstorno.');
          return;
        }
        setError(action==='book'?'Buchung nicht bestätigt. Lade zuerst den gespeicherten Stand.':
          action==='approve'?'Freigabe nicht bestätigt. Lade zuerst den gespeicherten Stand.':
          action==='create'?'Speichern nicht bestätigt. Prüfe zuerst den gespeicherten Stornoentwurf.':
          action==='check'?'Die XML-Prüfung konnte nicht bestätigt werden. Lade den Entwurf und den aktuellen Rechnungsstand erneut.':
          'Der gespeicherte Stornoentwurf konnte nicht geladen werden.');
      }
    }finally{
      if(controller.current===request){controller.current=null;setBusy(false);}
    }
  },[invoice.id,invoice.number,invoice.status]);
  useEffect(()=>{
    void run('read');
    return()=>{const active=controller.current;controller.current=null;active?.abort();};
  },[run]);
  async function download(format:'xml'|'pdf'){
    if(controller.current||!view?.approval)return;
    const request=new AbortController();
    controller.current=request;
    setBusy(true);
    setError('');
    try{
      const blob=await invoiceXmlPreviewApi.downloadCancellation(view,request.signal,format==='pdf'?printOrientation:undefined);
      if(request.signal.aborted)return;
      const url=URL.createObjectURL(blob);
      const link=document.createElement('a');
      link.href=url;
      link.download=`Stornobeleg-${view.approval.number}.${format}`;
      try{link.click();}finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
    }catch{
      if(!request.signal.aborted)setError(`Das Storno-${format.toUpperCase()} konnte nicht sicher heruntergeladen werden.`);
    }finally{
      if(controller.current===request){controller.current=null;setBusy(false);}
    }
  }
  const showPartial=partialMode||view?.partialDraftExists;
  return <DocumentDialog open onOpenChange={open=>{if(!open)onClose();}} title={`Stornoentwurf · ${invoice.number}`}
    description={showPartial?'Teilstorno zur Originalrechnung prüfen oder wieder öffnen.':'Vollstorno vorbereiten, prüfen und intern buchen. Der Versand folgt als eigener Schritt.'}
    busy={busy||partialSaving} dirty={partialDirty||Boolean(reason.trim()&&!view?.draft&&!partialSaved)} cancelLabel="Schließen" footer={null}>
    {view&&!view.blocked&&!view.draft&&!view.partialDraftExists&&!partialSaved&&(!view.refundDueAmount||view.refundDueAmount==='0.00')?<Button type="button" variant="outline" className="mb-4"
      disabled={busy||partialSaving||partialDirty} onClick={()=>setPartialMode(!partialMode)}>
      {showPartial?'Zurück zum Vollstorno':'Teilstorno-Vorschau öffnen'}
    </Button>:null}
    {showPartial?<PartialCancellationPreview invoiceId={invoice.id} invoiceNumber={invoice.number} hasDraft={view?.partialDraftExists}
      canSave={canCreate} onSaved={()=>setPartialSaved(true)} onBooked={onBooked} onPayments={onPayments}
      onDirty={setPartialDirty} onSaving={setPartialSaving} onEmail={onEmail}/>:null}
    {!showPartial&&
    <div className="min-w-0 space-y-4" data-autosave-ignore>
      {busy?<p role="status" className="text-sm">Stornoentwurf wird verarbeitet …</p>:null}
      {error?<div role="alert" className="space-y-3"><p>{error}</p><Button type="button" variant="outline" onClick={()=>void run('read')}>Stornoentwurf laden</Button></div>:null}
      {view?<p className="text-sm">Originalrechnung {view.invoiceNumber} vom {invoiceDate(view.originalIssueDate)}</p>:null}
      {view?.blocked?<p className="rounded-md border p-3 text-sm">{cancellationBlockText[view.blocked]}</p>:null}
      {view?.blocked==='PAYMENT_EXISTS'?<CancellationPaymentReview organizationId={organizationId} invoiceId={invoice.id} number={invoice.number}
        onPayments={onPayments} onReload={()=>void run('read')}/>:null}
      {view&&!view.blocked&&Boolean(view.paymentHistoryEntries)?<div className="space-y-2 rounded-md border p-3 text-sm">
        <p>{view.refundDueAmount&&view.refundDueAmount!=='0.00'
          ?'Die belegten Zahlungseingänge bleiben erhalten.'
          :'Die früheren Zahlungserfassungen sind vollständig aufgehoben.'} {view.paymentHistoryEntries} Einträge bleiben in der Zahlungshistorie erhalten.</p>
        <DialogCancelButton variant="outline" onCancel={onPayments}>Zahlungshistorie öffnen</DialogCancelButton>
      </div>:null}
      {view?.totals?<dl aria-label="Geplante Gegenbuchung" className="grid gap-3 rounded-md border p-3 text-sm sm:grid-cols-3">
        {([['Netto',view.totals.net],['Steuer',view.totals.tax],['Brutto',view.totals.gross]] as const).map(([label,value])=>
          <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-semibold tabular-nums">{formatReportMoney(value)}</dd></div>)}
      </dl>:null}
      {view&&!view.blocked&&view.refundDueAmount&&view.refundDueAmount!=='0.00'?<div className="space-y-2 rounded-md border p-3 text-sm">
        <p className="font-semibold">Zur Erstattung vorgemerkt <span className="tabular-nums">{formatReportMoney(view.refundDueAmount)}</span></p>
        <p>Aus dem Vollstorno entsteht ein Kundenguthaben in Höhe der belegten Zahlungseingänge. Die tatsächliche Rückzahlung muss gesondert abgewickelt und nachgewiesen werden.</p>
      </div>:null}
      {view?.draft?<div className="space-y-3">
        <p className="font-medium">{view.booking?'Storno intern gebucht':view.approval?'Storno intern freigegeben':'Stornoentwurf gespeichert'}</p>
        <p className="whitespace-pre-wrap break-words text-sm">{view.draft.reason}</p>
        {view.approval?<p className="break-words text-sm">Interner Beleg {view.approval.number} · {new Date(view.approval.approvedAt).toLocaleString('de-DE')}</p>:null}
        {view.booking?<div className="space-y-1 text-sm">
          <p>Buchungsdatum {invoiceDate(view.booking.bookingDate)}</p>
          <p>Offene Forderung <span className="whitespace-nowrap font-medium">{formatReportMoney('0.00')}</span></p>
          {view.exportAvailable?<div className="mt-3 space-y-3 border-t pt-3">
            <div className="flex flex-wrap items-end gap-2">
              <label className="grid gap-1">PDF-Format
                <select className="min-h-10 rounded-md border bg-background px-3" value={printOrientation} disabled={busy}
                  onChange={event=>setPrintOrientation(event.target.value==='landscape'?'landscape':'portrait')}>
                  <option value="portrait">Hochformat</option>
                  <option value="landscape">Querformat</option>
                </select>
              </label>
              <Button type="button" disabled={busy} onClick={()=>void download('pdf')}>Storno-PDF herunterladen</Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" disabled={busy} onClick={()=>void download('xml')}>Storno-XML herunterladen</Button>
              <PublicInvoiceValidatorLink />
            </div>
          </div>:null}
          {view.approval?<Button type="button" variant="outline" className="mt-2" disabled={busy}
            onClick={()=>onEmail(view.approval!.number,printOrientation)}>Stornorechnung per E-Mail</Button>:null}
        </div>:null}
        {view.bookingAvailable&&view.approval&&canCreate?<div className="space-y-2 border-t pt-3">
          <label className="flex min-h-11 items-start gap-2 py-2 text-sm">
            <input type="checkbox" className="mt-1 h-4 w-4 !min-h-0 !min-w-0 shrink-0" disabled={busy} checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/>
            <span>{view.refundDueAmount&&view.refundDueAmount!=='0.00'
              ?`Ich bestätige das Vollstorno und den Erstattungsanspruch von ${formatReportMoney(view.refundDueAmount)}.`
              :'Ich bestätige das Vollstorno und das Ausbuchen der offenen Forderung.'}</span>
          </label>
          <Button type="button" disabled={busy||!confirmed} onClick={()=>void run('book',view.approval!.number,view.refundDueAmount??'0.00')}>Storno intern buchen</Button>
        </div>:null}
        {!view.blocked&&!view.approval?<Button type="button" variant="outline" disabled={busy} onClick={()=>void run('check',view.draft!.id)}>Storno-XML prüfen</Button>:null}
      </div>:null}
      {view&&!view.draft&&!view.blocked?(canCreate?<div className="space-y-3">
        <label className="block text-sm font-medium">Grund für das Vollstorno
          <textarea className="mt-1 block w-full rounded-md border bg-background p-3" maxLength={500} rows={4} value={reason} disabled={busy} onChange={event=>setReason(event.target.value)}/>
        </label>
        <Button type="button" disabled={busy||reason.trim().length<8} onClick={()=>void run('create',reason.trim())}>Stornoentwurf anlegen</Button>
      </div>:<p className="text-sm">Ein Firmenadmin kann den Stornoentwurf anlegen.</p>):null}
      {check?<div role="status" className="space-y-2 rounded-md border p-3 text-sm">
        <p className="font-medium">{check.accepted?'Storno-XML von KoSIT akzeptiert':'Storno-XML von KoSIT abgewiesen'}</p>
        <p>{check.errors} Fehler · {check.warnings} Hinweise</p>
        {check.diagnostics.length?<ul className="list-disc space-y-1 ps-5 [overflow-wrap:anywhere]">{check.diagnostics.map((item,index)=><li key={`${item.code}:${index}`}>{item.message}</li>)}</ul>:null}
        {canCreate&&check.accepted&&view?.approvalAvailable?<Button type="button" disabled={busy} onClick={()=>void run('approve',check.draftId,check.fingerprint)}>Storno intern freigeben</Button>:null}
      </div>:null}
    </div>}
  </DocumentDialog>;
}

function CancellationPaymentReview({organizationId,invoiceId,number,onPayments,onReload}:{
  organizationId:string;invoiceId:string;number:string;onPayments:()=>void;onReload:()=>void;
}){
  const [data,setData]=useState<InvoicePayments|null>(null);
  const [failed,setFailed]=useState(false);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    const request=new AbortController();
    setData(null);
    setFailed(false);
    void getInvoicePayments(organizationId,invoiceId,{signal:request.signal}).then(value=>{
      if(request.signal.aborted)return;
      if(value.number!==number)throw new Error('invoice mismatch');
      setData(value);
    }).catch(()=>{if(!request.signal.aborted)setFailed(true);});
    return()=>request.abort();
  },[organizationId,invoiceId,number,revision]);
  if(failed)return <section aria-label="Zahlungsprüfung vor Rechnungskorrektur" className="space-y-3 rounded-md border p-3 text-sm">
    <p role="alert">Die Zahlungsnachweise konnten nicht sicher geladen werden.</p>
    <Button type="button" variant="outline" onClick={()=>setRevision(value=>value+1)}>Zahlungsprüfung erneut laden</Button>
  </section>;
  if(!data)return <p role="status" className="text-sm">Zahlungsnachweise werden geprüft …</p>;
  const activeReceipts=data.entries.filter(entry=>entry.kind==='RECEIPT'&&!entry.reversed).length;
  const corrections=data.entries.filter(entry=>entry.kind==='REVERSAL').length;
  const hasPayment=data.receivedAmount!=='0.00';
  const heading=data.legacyPaid?'Als bezahlt übernommener Altbeleg'
    :data.transferToFinal?'Restforderung der Schlussrechnung zugeordnet'
    :hasPayment?(data.balanceAmount==='0.00'?'Vollständige Zahlung erfasst':'Teilzahlung erfasst')
    :data.entries.length?'Zahlungserfassung vollständig korrigiert':'Zahlungsstand hat sich geändert';
  const explanation=data.legacyPaid
    ?'Zu diesem Bezahlt-Status fehlt ein zentraler Zahlungsnachweis. Die ursprünglichen Zahlungsbelege müssen vor einer Korrektur geprüft werden.'
    :data.transferToFinal?`Die offene Restforderung gehört zur Schlussrechnung ${data.transferToFinal.number}. Weitere Zahlungen bitte dort erfassen. Der ursprüngliche Abschlag ist dadurch nicht vollständig bezahlt.`
    :hasPayment?'Für diese Rechnung müssen die Rechnungskorrektur und die Behandlung des bereits gezahlten Betrags zusammen geprüft werden. Öffne dazu die Zahlungshistorie.'
    :data.entries.length?'Die Zahlungshistorie enthält aufgehobene Erfassungen. Die Originaleinträge und ihre Korrekturbelege müssen bei einer Rechnungskorrektur nachvollziehbar bleiben.'
    :'Lade den Stornoentwurf erneut, um den aktuellen Zahlungsstand zu berücksichtigen.';
  const amount=(value:string)=>data.currency==='EUR'?formatReportMoney(value):`${value.replace('.',',')} ${data.currency}`;
  return <section aria-label="Zahlungsprüfung vor Rechnungskorrektur" className="space-y-3 rounded-md border p-3 text-sm">
    <h3 className="font-semibold">{heading}</h3>
    <p className="leading-relaxed">{explanation}</p>
    <dl className="grid min-w-0 gap-3 [overflow-wrap:anywhere] dialog-sm:grid-cols-3">
      <div><dt className="text-muted-foreground">Rechnungsbetrag brutto</dt><dd className="font-medium tabular-nums">{amount(data.grossAmount)}</dd></div>
      <div><dt className="text-muted-foreground">Zahlungseingänge belegt</dt><dd className="font-medium tabular-nums">{data.legacyPaid?'Nachweis fehlt':amount(data.receivedAmount)}</dd></div>
      <div><dt className="text-muted-foreground">Noch offen</dt><dd className="font-medium tabular-nums">{data.legacyPaid?'Aus Zahlungsbelegen zu prüfen':amount(data.balanceAmount)}</dd></div>
    </dl>
    {data.entries.length?<p className="text-muted-foreground">{activeReceipts} aktive Zahlungseingänge · {corrections} Erfassungskorrekturen</p>:null}
    <div className="flex flex-wrap gap-2">
      <DialogCancelButton variant="outline" onCancel={onPayments}>Zahlungshistorie öffnen</DialogCancelButton>
      <Button type="button" variant="outline" onClick={onReload}>Stornoentwurf neu prüfen</Button>
    </div>
  </section>;
}

function InvoiceEInvoiceCheckDialog({ invoice,onClose,onReleased,onDraftRevised }: { invoice:InvoiceRecord;onClose:()=>void;onReleased:()=>void;onDraftRevised:()=>void }) {
  const [data,setData]=useState<InvoiceEInvoicePreflight|null>(null),[failed,setFailed]=useState(false),[revision,setRevision]=useState(0);
  const [editing,setEditing]=useState(false);
  const released=Boolean(invoice.released||invoice.status==='released');
  useEffect(()=>{
    let current=true;const controller=new AbortController();setFailed(false);
    if(!released)void getInvoiceEInvoicePreflight(invoice.id,controller.signal).then(value=>{ if(current){ if(value.invoiceNumber!==invoice.number){ setFailed(true);return; } setData(value); } }).catch(()=>{ if(current)setFailed(true); });
    return()=>{ current=false;controller.abort(); };
  },[invoice.id,invoice.number,released,revision]);
  const areas={ invoice:'Beleg und Zahlung',parties:'Firma und Kunde',positions:'Positionen und Steuern',implementation:'Ausgabe und Validierung' } as const;
  if(editing)return <InvoiceEInvoiceDetailsDialog invoiceId={invoice.id} number={invoice.number} onClose={()=>{setEditing(false);setRevision(value=>value+1);}} onSaved={()=>setRevision(value=>value+1)}/>;
  if(released)return <DocumentDialog open onOpenChange={open=>{if(!open)onClose();}} title={`Freigegebene Rechnung · ${invoice.number}`} description="Gespeicherte Ausgabedateien dieses Rechnungsstands." cancelLabel="Schließen" footer={null}>
    <InvoiceXmlPreviewPanel invoiceId={invoice.id} number={invoice.number} released/>
  </DocumentDialog>;
  return <DocumentDialog open onOpenChange={open=>{ if(!open)onClose(); }} title={`E-Rechnung prüfen · ${invoice.number}`} description="Rechnungsdaten, XML-Prüfkopien und Freigabestand." cancelLabel="Schließen" footer={null}>
    <InvoicePresence invoiceId={invoice.id} number={invoice.number}/>
    {failed?<div role="alert" className="space-y-3"><p>Der Prüfstand konnte nicht sicher geladen werden. Es werden keine lokalen Ersatzdaten angezeigt.</p><Button variant="outline" onClick={()=>setRevision(value=>value+1)}>Erneut prüfen</Button></div>:!data?<p role="status">Gespeicherten Beleg prüfen …</p>:<>
      <p className="rounded-lg border p-4 text-sm">Die Vorprüfung zeigt, welche Rechnungsdaten für die XRechnung vorliegen. Die externe Prüfung erfolgt über den XML-Prüflauf.</p>
      <Button type="button" variant="outline" onClick={()=>setEditing(true)}>{invoice.status==='draft'?'Grunddaten ergänzen':'Grunddaten ansehen'}</Button>
      <InvoiceXmlPreviewPanel invoiceId={invoice.id} number={invoice.number} onReleased={onReleased} onDraftRevised={()=>{setRevision(value=>value+1);onDraftRevised();}}/>
      {data.totals?<dl aria-label="Gespeicherte Rechnungssummen" className="grid min-w-0 gap-3 rounded-lg border p-4 text-sm dialog-sm:grid-cols-3">{([['Netto',data.totals.net],['Steuer',data.totals.tax],['Brutto',data.totals.gross]] as const).map(([label,value])=><div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="mt-1 font-semibold tabular-nums">{formatReportMoney(Number(value))}</dd></div>)}</dl>:<p className="text-sm">Kein unterstützter, widerspruchsfreier Summennachweis. Keine Neuberechnung.</p>}
      {Object.entries(areas).map(([area,label])=><section key={area} aria-label={label} className="min-w-0 space-y-3"><h3 className="text-base font-semibold">{label}</h3><ul className="space-y-3">{data.checks.filter(check=>check.area===area).map(check=><li key={check.code} className="min-w-0 rounded-lg border p-3 text-sm [overflow-wrap:anywhere]"><Badge variant="outline" className="mb-2">{check.state==='present'?'Vorhanden':check.state==='missing'?'Angabe fehlt':'Noch gesperrt'}</Badge><p>{check.message}</p></li>)}</ul></section>)}
    </>}
  </DocumentDialog>;
}
