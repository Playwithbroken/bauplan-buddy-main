import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Calculator, ClipboardCheck, Download, FilePlus2, Library, Loader2, MoreHorizontal, Plus, ReceiptText, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import PdfLetterheadToggle from '@/components/settings/PdfLetterheadToggle';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { DocumentDialog } from './DocumentDialog';
import { useScopedFormDraft } from '@/hooks/useScopedFormDraft';
import { FormDraftNotice } from '@/components/ui/form-draft-notice';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { fieldServiceApi, type PositionTemplateRecord, type PositionType, type WorkSheetLineInput, type WorkSheetRecord } from '@/services/api/fieldServiceApi';
import type { Project } from '@/services/api/projects.api';
import { SignaturePad } from '@/components/ui/signature-pad';
import { readDefaultDocumentOrientation } from '@/domain/documentOrientation';
import { workSheetTextFromCompanyTemplate } from '@/components/position-catalog/positionCatalogForm';

const money = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (date: string, days: number) => { const value = new Date(`${date}T00:00:00`); value.setDate(value.getDate() + days); return value.toISOString().slice(0, 10); };
const typeLabels: Record<PositionType, string> = { labor: 'Arbeitszeit', material: 'Material', travel: 'Fahrt', flat_rate: 'Pauschale', repair: 'Reparatur', other: 'Sonstiges' };
const statusLabels = { draft: 'Entwurf', confirmed: 'Bestätigt', invoiced: 'Abgerechnet', cancelled: 'Storniert' };
const blankLine = (): WorkSheetLineInput => ({ type: 'labor', title: '', description: '', quantity: 1, unit: 'Std.' });
function workDateLabel(value: string) {
  const date = value?.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(`${date}T00:00:00Z`)) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) return 'Nicht angegeben';
  return date.split('-').reverse().join('.');
}

export function WorkSheetBoard({ projects, onInvoiceCreated, templateRevision = 0, onTemplatesChanged, canManageTemplates = true }: { projects: Project[]; onInvoiceCreated: () => void; templateRevision?: number; onTemplatesChanged?: () => void; canManageTemplates?: boolean }) {
  const idPrefix = useId();
  const fieldId = (name: string) => `${idPrefix}-${name}`;
  const [templates, setTemplates] = useState<PositionTemplateRecord[]>([]);
  const [sheets, setSheets] = useState<WorkSheetRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const loadVersion = useRef(0);
  const active = useRef(true), pdfInFlight = useRef(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [confirmSheet, setConfirmSheet] = useState<WorkSheetRecord | null>(null);
  const [pricingSheet, setPricingSheet] = useState<WorkSheetRecord | null>(null);
  const [pricingLines, setPricingLines] = useState<Array<{ id: string; title?: string; description: string; quantity: number; unit: string; unitPrice: number; taxRate: number }>>([]);
  const [invoiceSheet, setInvoiceSheet] = useState<WorkSheetRecord | null>(null);
  const [projectId, setProjectId] = useState('');
  const [workDate, setWorkDate] = useState(today());
  const [technicianName, setTechnicianName] = useState('');
  const [serviceLocation, setServiceLocation] = useState('');
  const [customerContact, setCustomerContact] = useState('');
  const [workDescription, setWorkDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<WorkSheetLineInput[]>([blankLine()]);
  const [confirmedName, setConfirmedName] = useState('');
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [confirmationNote, setConfirmationNote] = useState('');
  const [issueDate, setIssueDate] = useState(today());
  const [dueDate, setDueDate] = useState(plusDays(today(), 14));
  const [reverseCharge, setReverseCharge] = useState(false);
  const [pdfOrientation, setPdfOrientation] = useState<'portrait' | 'landscape'>(readDefaultDocumentOrientation);
  const [pdfPaper, setPdfPaper] = useState<'digital' | 'letterhead'>('digital');
  const [taxEvidence, setTaxEvidence] = useState('');
  const [saving, setSaving] = useState(false);
  const [templateForm, setTemplateForm] = useState({ code: '', name: '', title: '', description: '', type: 'labor' as PositionType, category: '', unit: 'Std.', unitPrice: 0, taxRate: 19 });
  const workflowOpen = sheetOpen || templateOpen || Boolean(confirmSheet || pricingSheet || invoiceSheet);

  const sheetDraft = useScopedFormDraft('worksheet:new', sheetOpen, { projectId, workDate, technicianName, serviceLocation, customerContact, workDescription, notes, lines }, raw => {
    if (!raw || typeof raw !== 'object') return false;
    const value = raw as Record<string, unknown>;
    const strings = ['projectId', 'workDate', 'technicianName', 'serviceLocation', 'customerContact', 'workDescription', 'notes'];
    if (strings.some(key => typeof value[key] !== 'string' || (value[key] as string).length > 4000) || !Array.isArray(value.lines) || !value.lines.length || value.lines.length > 200) return false;
    const restored: WorkSheetLineInput[] = [];
    for (const entry of value.lines) {
      if (!entry || typeof entry !== 'object' || !['labor', 'material', 'travel', 'flat_rate', 'repair', 'other'].includes(entry.type)
        || typeof entry.description !== 'string' || entry.description.length > 4000 || typeof entry.unit !== 'string' || entry.unit.length > 20
        || !Number.isFinite(entry.quantity) || Math.abs(entry.quantity) > 1_000_000 || entry.title !== undefined && (typeof entry.title !== 'string' || entry.title.length > 150)
        || entry.positionTemplateId !== undefined && typeof entry.positionTemplateId !== 'string') return false;
      restored.push({ type: entry.type, title: entry.title, description: entry.description, quantity: entry.quantity, unit: entry.unit, positionTemplateId: entry.positionTemplateId });
    }
    setProjectId(value.projectId as string); setWorkDate(value.workDate as string); setTechnicianName(value.technicianName as string);
    setServiceLocation(value.serviceLocation as string); setCustomerContact(value.customerContact as string); setWorkDescription(value.workDescription as string); setNotes(value.notes as string); setLines(restored);
    return true;
  });

  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    setLoading(true);
    setLoadError('');
    try { const [nextTemplates, nextSheets] = await Promise.all([fieldServiceApi.getTemplates(), fieldServiceApi.getWorkSheets()]); if (version !== loadVersion.current) return; setTemplates(nextTemplates); setSheets(nextSheets); }
    catch (error) { if (version !== loadVersion.current) return; setSheets([]); setLoadError(error instanceof Error ? error.message : 'Arbeitszettel konnten nicht geladen werden.'); }
    finally { if (version === loadVersion.current) setLoading(false); }
  }, []);
  const cancelPendingLoad = useCallback(() => { loadVersion.current++; }, []);
  useEffect(() => { void load(); return cancelPendingLoad; }, [load, templateRevision, cancelPendingLoad]);
  const filteredSheets = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('de-DE');
    return sheets.filter(sheet => (status === 'all' || sheet.status === status) && (!query || [sheet.number, sheet.projectName, sheet.projectId, sheet.customerName, sheet.customerId, sheet.technicianName, sheet.serviceLocation, sheet.customerContact, sheet.invoice?.number].some(value => value?.toLocaleLowerCase('de-DE').includes(query))));
  }, [sheets, search, status]);
  const pricingTotal = useMemo(() => pricingLines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0), [pricingLines]);

  const setLine = (index: number, patch: Partial<WorkSheetLineInput>) => setLines((current) => current.map((line, lineIndex) => lineIndex === index ? { ...line, ...patch } : line));
  const applyTemplate = (index: number, templateId: string) => {
    if (!templateId) { setLine(index, { positionTemplateId: undefined }); return; }
    const template = templates.find((entry) => entry.id === templateId);
    if (!template) return;
    const text = workSheetTextFromCompanyTemplate(template);
    if (!text) { toast.error('Bitte eine aktive Vorlage mit einem Leistungstext von 1 bis 4.000 Zeichen wählen.'); return; }
    setLine(index, text);
  };

  const openPricing = (sheet: WorkSheetRecord) => {
    setPricingSheet(sheet);
    setPricingLines(sheet.lines.map((line) => ({ id: line.id, title: line.title, description: line.description, quantity: line.quantity, unit: line.unit,
      unitPrice: Number(line.unitPrice ?? 0), taxRate: Number(line.taxRate ?? 19) })));
  };

  const savePricing = async () => {
    if (!pricingSheet || pricingLines.some((line) => !Number.isFinite(line.unitPrice) || !Number.isFinite(line.taxRate) || line.unitPrice < 0 || line.taxRate < 0 || line.taxRate > 100)) return toast.error('Preise und Steuersätze sind ungültig.');
    setSaving(true);
    try {
      await fieldServiceApi.priceWorkSheet(pricingSheet.id, { expectedVersion: pricingSheet.version,
        lines: pricingLines.map(({ id, unitPrice, taxRate }) => ({ id, unitPrice, taxRate })) });
      toast.success('Interne Preisprüfung wurde gespeichert.'); setPricingSheet(null); await load();
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Preisprüfung konnte nicht gespeichert werden.'); }
    finally { setSaving(false); }
  };

  const createSheet = async () => {
    if (!projectId || !workDate || !technicianName.trim() || lines.some((line) => !line.unit.trim() || !line.description.trim() || line.description.trim().length > 4000 || (line.title?.trim().length ?? 0) > 150 || !Number.isFinite(Number(line.quantity)) || Number(line.quantity) <= 0)) return toast.error('Bitte Projekt, Leistungsdatum, Mitarbeiter sowie Menge, Einheit und Leistungstext jeder Position prüfen.');
    setSaving(true);
    try {
      await fieldServiceApi.createWorkSheet({ projectId, workDate, technicianName, serviceLocation, customerContact, workDescription, notes, lines });
      sheetDraft.clear();
      toast.success('Arbeitszettel wurde zentral gespeichert.'); setSheetOpen(false); setLines([blankLine()]); setTechnicianName(''); setCustomerContact(''); setWorkDescription(''); setNotes(''); await load();
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Arbeitszettel konnte nicht gespeichert werden.'); }
    finally { setSaving(false); }
  };

  const createTemplate = async () => {
    setSaving(true);
    try { await fieldServiceApi.createTemplate(templateForm); toast.success('Positionsvorlage gespeichert.'); setTemplateOpen(false); await load(); onTemplatesChanged?.(); }
    catch (error) { toast.error(error instanceof Error ? error.message : 'Vorlage konnte nicht gespeichert werden.'); }
    finally { setSaving(false); }
  };

  const confirm = async () => {
    if (!confirmSheet || !confirmedName.trim() || !signatureDataUrl) return toast.error('Name und Unterschrift des Kunden sind erforderlich.');
    setSaving(true);
    try { await fieldServiceApi.confirmWorkSheet(confirmSheet.id, { expectedVersion: confirmSheet.version, customerConfirmedName: confirmedName, confirmationNote, signatureDataUrl }); toast.success('Leistung wurde bestätigt und für die Abrechnung gesperrt.'); setConfirmSheet(null); setConfirmedName(''); setConfirmationNote(''); setSignatureDataUrl(null); await load(); }
    catch (error) { toast.error(error instanceof Error ? error.message : 'Bestätigung fehlgeschlagen.'); }
    finally { setSaving(false); }
  };

  const downloadPdf = async (sheet: WorkSheetRecord) => {
    if (pdfInFlight.current) return;
    pdfInFlight.current = true; setPdfBusy(true);
    try {
      const blob = await fieldServiceApi.downloadPdf(sheet.id, pdfOrientation, pdfPaper);
      if (!active.current) return;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `Arbeitszettel-${sheet.number}-R${sheet.version}.pdf`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) { if (active.current) toast.error(error instanceof Error ? error.message : 'PDF konnte nicht geladen werden.'); }
    finally { pdfInFlight.current = false; if (active.current) setPdfBusy(false); }
  };

  const invoice = async () => {
    if (!invoiceSheet || (reverseCharge && !taxEvidence.trim())) return toast.error('Für § 13b muss ein Nachweis oder Prüfvermerk erfasst werden.');
    setSaving(true);
    try {
      const created = await fieldServiceApi.createInvoice(invoiceSheet.id, { expectedVersion: invoiceSheet.version, issueDate, dueDate,
        taxTreatment: reverseCharge ? 'REVERSE_CHARGE_13B' : 'STANDARD', taxEvidence: reverseCharge ? taxEvidence : undefined,
        reverseChargeConfirmation: reverseCharge ? 'CONFIRM_REVERSE_CHARGE_13B' : undefined });
      toast.success(`Rechnung ${created.number} wurde als Entwurf erstellt.`); setInvoiceSheet(null); await load(); onInvoiceCreated();
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Abrechnung fehlgeschlagen.'); }
    finally { setSaving(false); }
  };

  return <section className="min-w-0 space-y-5" aria-label="Arbeitszettel">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 flex-1 basis-80"><h2 className="text-lg font-semibold">Arbeitszettel</h2><p className="mt-1 max-w-prose text-sm leading-relaxed text-muted-foreground">Leistungen erfassen → vom Kunden bestätigen lassen → intern prüfen → abrechnen. Der Kundenbeleg bleibt ohne Preise.</p></div>
      <div className="flex max-w-full flex-wrap items-end gap-2">
        <Button type="button" disabled={workflowOpen} className="h-auto min-h-11 max-w-full whitespace-normal" onClick={() => setSheetOpen(true)}><FilePlus2 className="mr-2 h-4 w-4" />Neuer Arbeitszettel</Button>
      </div>
    </div>
    <details className="min-w-0 rounded-lg border bg-card px-4"><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Druckoptionen{canManageTemplates ? ' und Vorlagen' : ''} · {pdfOrientation === 'portrait' ? 'Hochformat' : 'Querformat'} · {pdfPaper === 'digital' ? 'Mit Briefpapier' : 'Ohne Briefpapier'}</summary><div className="flex min-w-0 flex-wrap items-end gap-3 pb-4">
      <label className="min-w-0 space-y-1 text-sm">PDF-Format<select aria-label="PDF-Format für Arbeitszettel" className="block h-11 max-w-full rounded-md border bg-background px-3 text-sm" value={pdfOrientation} onChange={event => setPdfOrientation(event.target.value as 'portrait' | 'landscape')}><option value="portrait">Hochformat</option><option value="landscape">Querformat</option></select></label>
      <PdfLetterheadToggle paper={pdfPaper} onChange={setPdfPaper} label="Mit Briefpapier für Arbeitszettel" />
      {canManageTemplates ? <Button type="button" disabled={workflowOpen} variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" onClick={() => setTemplateOpen(true)}><Library className="mr-2 h-4 w-4" />Vorlage anlegen</Button> : null}
    </div></details>
    <fieldset aria-label="Arbeitszettel filtern" className="grid min-w-0 gap-3 rounded-lg border bg-card p-3 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,14rem)_auto] sm:items-end">
      <label className="min-w-0 space-y-2 text-sm font-medium">Arbeitszettel durchsuchen<div className="relative"><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Arbeitszettel durchsuchen" className="h-11 pl-9" placeholder="Nummer, Kunde, Projekt oder Mitarbeiter" value={search} onChange={event => setSearch(event.target.value)} /></div></label>
      <label className="min-w-0 space-y-2 text-sm font-medium">Belegstatus<select aria-label="Arbeitszettelstatus filtern" className="block h-11 w-full min-w-0 rounded-md border bg-background px-3 text-sm font-normal" value={status} onChange={event => setStatus(event.target.value)}><option value="all">Alle Status</option>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      {search || status !== 'all' ? <Button type="button" variant="ghost" className="h-auto min-h-11 whitespace-normal" onClick={() => { setSearch(''); setStatus('all'); }}>Arbeitszettelfilter zurücksetzen</Button> : null}
    </fieldset>
    {loadError ? <div role="alert" className="space-y-3 rounded-lg border border-destructive/40 p-4 text-sm"><p>{loadError}</p><Button type="button" variant="outline" onClick={() => void load()}>Arbeitszettel erneut laden</Button></div> : null}
    {loading ? <div role="status" className="flex items-center gap-2 rounded-md border p-4 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Arbeitszettel werden geladen…</div> : null}
    {!loading && !loadError ? <p role="status" className="text-sm text-muted-foreground">{filteredSheets.length} von {sheets.length} geladenen Arbeitszetteln · Suche in Beleg- und Einsatzangaben, nicht in internen Notizen</p> : null}
    {!loading && !loadError && !sheets.length ? <div className="rounded-md border border-dashed p-8 text-center text-muted-foreground">Noch kein Arbeitszettel vorhanden.</div> : null}
    {!loading && !loadError && sheets.length > 0 && !filteredSheets.length ? <p className="rounded-md border border-dashed p-6 text-sm text-muted-foreground">Keine Arbeitszettel passen zu diesen Filtern.</p> : null}
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{!loading && !loadError && filteredSheets.map((sheet) => <Card key={sheet.id} role="article" aria-label={`Arbeitszettel ${sheet.number}`} className="dialog-container flex min-w-0 flex-col [overflow-wrap:anywhere]">
      <CardHeader className="gap-2 p-4 pb-3"><div className="flex min-w-0 flex-wrap items-start justify-between gap-2"><CardTitle className="min-w-0 text-base leading-snug">{sheet.number}</CardTitle><Badge variant="outline" className="max-w-full whitespace-normal">{statusLabels[sheet.status] || 'Status nicht angegeben'}</Badge></div>
        <div className="min-w-0 space-y-1"><p className="break-words font-medium">{sheet.projectName}</p><p className="break-words text-sm text-muted-foreground">{sheet.customerName}</p></div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4 p-4 pt-0 text-sm">
        <dl className="grid min-w-0 gap-3 dialog-sm:grid-cols-2"><div><dt className="text-xs text-muted-foreground">Leistungsdatum</dt><dd className="mt-1 tabular-nums">{workDateLabel(sheet.workDate)}</dd></div><div><dt className="text-xs text-muted-foreground">Mitarbeiter</dt><dd className="mt-1">{sheet.technicianName || 'Nicht angegeben'}</dd></div></dl>
        <p>{sheet.lines.length} Position(en) · {sheet.lines.filter(line => ['labor', 'repair'].includes(line.type) && /^(std\.?|stunde[n]?|h)$/i.test(line.unit.trim())).reduce((sum, line) => sum + line.quantity, 0).toLocaleString('de-DE')} Std. Arbeits-/Reparaturzeit</p>
        <details className="min-w-0 border-t"><summary className="min-h-11 cursor-pointer py-3 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Leistungen ansehen · ohne Preise</summary><ol className="space-y-3 pb-2">{sheet.lines.map(line => <li key={line.id} className="space-y-1 border-t pt-3"><p className="font-medium">{line.position}. {line.title || typeLabels[line.type]} · {line.quantity.toLocaleString('de-DE')} {line.unit}</p><p className="whitespace-pre-wrap leading-relaxed text-muted-foreground">{line.description}</p></li>)}</ol></details>
        {sheet.canManagePricing && sheet.pricedAt ? <Badge variant="outline">Preisprüfung abgeschlossen</Badge> : null}
        {sheet.invoice ? <p className="break-words">Rechnung: <span className="font-medium">{sheet.invoice.number}</span></p> : null}
        <div role="group" aria-label={`Aktionen für Arbeitszettel ${sheet.number}`} className="mt-auto flex min-w-0 flex-wrap gap-2 border-t pt-3 [&>button]:h-auto [&>button]:min-h-11 [&>button]:max-w-full [&>button]:whitespace-normal">
          {sheet.status === 'draft' ? <Button disabled={saving || workflowOpen} onClick={() => { setConfirmedName(''); setSignatureDataUrl(null); setConfirmationNote(''); setConfirmSheet(sheet); }}><ClipboardCheck />Bestätigen</Button> : null}
          {sheet.canManagePricing && sheet.status === 'confirmed' && !sheet.pricedAt ? <Button disabled={saving || workflowOpen} onClick={() => openPricing(sheet)}><Calculator />Preise prüfen</Button> : null}
          {sheet.canManagePricing && sheet.status === 'confirmed' && sheet.pricedAt ? <Button disabled={saving || workflowOpen} onClick={() => setInvoiceSheet(sheet)}><ReceiptText />Abrechnen</Button> : null}
          <Button disabled={pdfBusy} variant={sheet.status === 'draft' || sheet.canManagePricing && sheet.status === 'confirmed' ? 'outline' : 'default'} onClick={() => void downloadPdf(sheet)}><Download />PDF ohne Preise</Button>
          {sheet.canManagePricing && (sheet.status === 'draft' || sheet.status === 'confirmed' && sheet.pricedAt) ? <DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="ghost" disabled={saving || workflowOpen} aria-label={`Weitere Aktionen für Arbeitszettel ${sheet.number}`}><MoreHorizontal />Mehr</Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="max-w-[calc(100vw-2rem)] [overflow-wrap:anywhere] [&_[role=menuitem]]:min-h-11 [&_[role=menuitem]]:whitespace-normal"><DropdownMenuLabel>Interne Prüfung</DropdownMenuLabel><DropdownMenuItem onSelect={() => openPricing(sheet)}><Calculator />Preise prüfen</DropdownMenuItem></DropdownMenuContent></DropdownMenu> : null}
        </div>
      </CardContent>
    </Card>)}</div>

    <DocumentDialog open={sheetOpen} onOpenChange={setSheetOpen} dirty={sheetDraft.dirty} title="Neuer Arbeitszettel" description="Texte, Mengen und Einsatzadresse sind vor dem Speichern anpassbar. Preise werden erst intern geprüft." busy={saving} className="max-w-5xl" footer={<Button disabled={saving} onClick={() => void createSheet()}>{saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Arbeitszettel speichern</Button>}>
      <FormDraftNotice draft={sheetDraft} />
      <section className="space-y-4"><h3 className="text-base font-semibold">1. Auftrag und Einsatz</h3><div className="grid gap-4 dialog-sm:grid-cols-2">
        <div className="space-y-2"><Label htmlFor={fieldId('project')}>Projekt / Kunde *</Label><select id={fieldId('project')} className="h-11 w-full min-w-0 rounded-md border bg-card px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dialog-sm:text-sm" value={projectId} onChange={(event) => { const nextProject = projects.find((project) => project.id === event.target.value); setProjectId(event.target.value); setServiceLocation(nextProject?.deliveryAddress ?? nextProject?.address ?? ''); }}><option value="">Bitte auswählen…</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name} · {project.customerName}</option>)}</select></div>
        <div className="space-y-2"><Label htmlFor={fieldId('date')}>Leistungsdatum *</Label><Input id={fieldId('date')} type="date" value={workDate} onChange={event => setWorkDate(event.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor={fieldId('technician')}>Mitarbeiter / Monteur *</Label><Input id={fieldId('technician')} value={technicianName} onChange={event => setTechnicianName(event.target.value)} placeholder="Wer hat die Arbeit ausgeführt?" /></div>
        <div className="space-y-2"><Label htmlFor={fieldId('contact')}>Ansprechpartner beim Kunden</Label><Input id={fieldId('contact')} value={customerContact} onChange={event => setCustomerContact(event.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor={fieldId('location')}>Liefer-/Einsatzadresse</Label><Textarea id={fieldId('location')} rows={3} value={serviceLocation} onChange={event => setServiceLocation(event.target.value)} aria-describedby={fieldId('location-help')} /><p id={fieldId('location-help')} className="text-xs leading-relaxed text-muted-foreground">Adresse der Baustelle oder Reparatur. Die Rechnungsadresse des Kunden wird dadurch nicht geändert.</p></div>
        <div className="space-y-2"><Label htmlFor={fieldId('work')}>Ausgeführte Arbeit / Fehlerbild</Label><Textarea id={fieldId('work')} rows={3} maxLength={1000} value={workDescription} onChange={event => setWorkDescription(event.target.value)} /></div>
        <div className="space-y-2 dialog-sm:col-span-2"><Label htmlFor={fieldId('notes')}>Interner Hinweis</Label><Input id={fieldId('notes')} value={notes} onChange={event => setNotes(event.target.value)} /><p className="text-xs text-muted-foreground">Nur für die Firma, nicht als Kunden-Positionstext verwenden.</p></div>
      </div></section>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-base font-semibold">2. Leistungen und Mengen</h3><p className="mt-1 text-sm text-muted-foreground">Vorlage auswählen oder eigene Position schreiben. Keine Preise auf dem Arbeitszettel.</p></div><Button size="sm" variant="outline" onClick={() => setLines((current) => [...current, blankLine()])}><Plus className="mr-2 h-4 w-4" />Position hinzufügen</Button></div>
        {lines.map((line, index) => <fieldset key={index} className="min-w-0 space-y-4 rounded-xl border bg-muted/10 p-4"><legend className="px-2 text-sm font-semibold">Position {index + 1}</legend>
          <div className="grid gap-4 dialog-sm:grid-cols-2 dialog-lg:grid-cols-4">
            <div className="space-y-2 dialog-sm:col-span-2"><Label htmlFor={fieldId(`template-${index}`)}>Positionsvorlage</Label><select id={fieldId(`template-${index}`)} aria-label={index ? `Positionsvorlage ${index + 1}` : 'Positionsvorlage'} className="h-11 w-full min-w-0 rounded-md border bg-card px-3 text-sm" value={line.positionTemplateId || ''} onChange={event => applyTemplate(index, event.target.value)}><option value="">Freie Position…</option>{templates.map(template => <option key={template.id} value={template.id}>{template.code} · {template.name}</option>)}</select></div>
            <div className="space-y-2"><Label htmlFor={fieldId(`type-${index}`)}>Positionsart</Label><select id={fieldId(`type-${index}`)} aria-label={index ? `Positionsart ${index + 1}` : 'Positionsart'} className="h-11 w-full rounded-md border bg-card px-3 text-sm" value={line.type} onChange={event => setLine(index, { type: event.target.value as PositionType })}>{Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
            <div className="grid grid-cols-2 gap-3"><div className="space-y-2"><Label htmlFor={fieldId(`qty-${index}`)}>Menge *</Label><Input id={fieldId(`qty-${index}`)} type="number" min="0.001" step="0.001" aria-label={index ? `Menge ${index + 1}` : 'Menge'} value={line.quantity} onChange={event => setLine(index, { quantity: Number(event.target.value) })} /></div><div className="space-y-2"><Label htmlFor={fieldId(`unit-${index}`)}>Einheit *</Label><Input id={fieldId(`unit-${index}`)} aria-label={index ? `Einheit ${index + 1}` : 'Einheit'} value={line.unit} onChange={event => setLine(index, { unit: event.target.value })} /></div></div>
          </div>
          <div className="space-y-2"><Label htmlFor={fieldId(`title-${index}`)}>Positionsüberschrift (optional)</Label><Input id={fieldId(`title-${index}`)} aria-label={`Positionsüberschrift ${index + 1}`} className="font-semibold" maxLength={150} placeholder="z. B. Reparatur Türschließer" value={line.title ?? ''} onChange={event => setLine(index, { title: event.target.value })} /></div>
          <div className="space-y-2"><Label htmlFor={fieldId(`description-${index}`)}>Leistungstext *</Label><Textarea id={fieldId(`description-${index}`)} aria-label={index ? `Beschreibung ${index + 1}` : 'Beschreibung'} className="min-h-28 leading-relaxed" maxLength={4000} rows={4} value={line.description} onChange={event => setLine(index, { description: event.target.value })} /><div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground"><span>Dieser Text erscheint auf dem Kundenbeleg.</span><span>{line.description.length.toLocaleString('de-DE')} / 4.000 Zeichen</span></div></div>
          <div className="flex justify-end"><Button aria-label={`Position ${index + 1} entfernen`} size="sm" variant="ghost" disabled={lines.length === 1} onClick={() => setLines(current => current.filter((_, lineIndex) => lineIndex !== index))}><Trash2 className="mr-2 h-4 w-4" />Position entfernen</Button></div>
        </fieldset>)}
      </div><p className="text-xs text-muted-foreground">* Pflichtfeld. Eine spätere Bestätigung schützt die erfassten Leistungen vor Veränderungen.</p>
    </DocumentDialog>

    <DocumentDialog open={templateOpen} onOpenChange={setTemplateOpen} title="Positionsvorlage anlegen" description="Eine wiederverwendbare Firmenposition. Katalogname und Verkaufspreis sind von den Kunden-Positionstexten getrennt." busy={saving} footer={<Button disabled={saving} onClick={() => void createTemplate()}>Vorlage speichern</Button>}>
      <div className="grid gap-4 dialog-sm:grid-cols-2">
        <div className="space-y-2"><Label htmlFor={fieldId('tpl-code')}>Kürzel / Artikelnummer</Label><Input id={fieldId('tpl-code')} maxLength={40} value={templateForm.code} onChange={e => setTemplateForm({ ...templateForm, code: e.target.value })} /></div>
        <div className="space-y-2"><Label htmlFor={fieldId('tpl-name')}>Interner Katalogname</Label><Input id={fieldId('tpl-name')} maxLength={120} value={templateForm.name} onChange={e => setTemplateForm({ ...templateForm, name: e.target.value })} /></div>
        <div className="space-y-2 dialog-sm:col-span-2"><Label htmlFor={fieldId('tpl-title')}>Positionsüberschrift (optional)</Label><Input id={fieldId('tpl-title')} maxLength={150} value={templateForm.title} onChange={e => setTemplateForm({ ...templateForm, title: e.target.value })} /></div>
        <div className="space-y-2 dialog-sm:col-span-2"><Label htmlFor={fieldId('tpl-text')}>Standard-Leistungstext</Label><Textarea id={fieldId('tpl-text')} maxLength={4000} rows={4} value={templateForm.description} onChange={e => setTemplateForm({ ...templateForm, description: e.target.value })} /><p className="text-xs text-muted-foreground">Beim Einfügen in einen neuen Beleg weiterhin anpassbar.</p></div>
        <div className="space-y-2"><Label htmlFor={fieldId('tpl-type')}>Art</Label><select id={fieldId('tpl-type')} className="h-11 w-full rounded-md border bg-card px-3 text-sm" value={templateForm.type} onChange={e => setTemplateForm({ ...templateForm, type: e.target.value as PositionType })}>{Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
        <div className="space-y-2"><Label htmlFor={fieldId('tpl-unit')}>Einheit</Label><Input id={fieldId('tpl-unit')} value={templateForm.unit} onChange={e => setTemplateForm({ ...templateForm, unit: e.target.value })} /></div>
        <div className="space-y-2"><Label htmlFor={fieldId('tpl-price')}>Verkaufspreis netto je Einheit</Label><Input id={fieldId('tpl-price')} type="number" min="0" step="0.0001" value={templateForm.unitPrice} onChange={e => setTemplateForm({ ...templateForm, unitPrice: Number(e.target.value) })} /></div>
        <div className="space-y-2"><Label htmlFor={fieldId('tpl-tax')}>Steuersatz (%)</Label><Input id={fieldId('tpl-tax')} type="number" min="0" max="100" step="0.01" value={templateForm.taxRate} onChange={e => setTemplateForm({ ...templateForm, taxRate: Number(e.target.value) })} /></div>
      </div>
    </DocumentDialog>

    <DocumentDialog open={Boolean(confirmSheet)} onOpenChange={open => { if (!open) { setConfirmSheet(null); setConfirmedName(''); setSignatureDataUrl(null); setConfirmationNote(''); } }} title="Arbeitsleistung bestätigen" description="Bestätigt werden nur Leistungen und Mengen, keine Preise. Nach der Bestätigung ist der Leistungsnachweis nicht mehr änderbar." busy={saving} footer={<Button disabled={saving || !confirmedName.trim() || !signatureDataUrl} onClick={() => void confirm()}>Leistung verbindlich bestätigen</Button>}>
      <div className="rounded-lg border bg-muted/20 p-4"><p className="font-medium">{confirmSheet?.number} · {confirmSheet?.projectName}</p><ul className="mt-3 space-y-3">{confirmSheet?.lines.map(line => <li key={line.id}><p className="font-medium">{line.title || typeLabels[line.type]} · {line.quantity.toLocaleString('de-DE')} {line.unit}</p><p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">{line.description}</p></li>)}</ul></div>
      <div className="space-y-2"><Label htmlFor={fieldId('signer')}>Name des bestätigenden Kunden / Bauleiters</Label><Input id={fieldId('signer')} value={confirmedName} onChange={e => setConfirmedName(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor={fieldId('reservation')}>Bestätigungsvermerk / Vorbehalt</Label><Textarea id={fieldId('reservation')} value={confirmationNote} onChange={e => setConfirmationNote(e.target.value)} placeholder="z. B. ohne Vorbehalt oder konkrete Restarbeiten" /></div>
      <div className="space-y-2"><p className="text-sm font-medium">Unterschrift</p><SignaturePad onSave={setSignatureDataUrl} /><p className="text-xs text-muted-foreground">Bitte im weißen Feld unterschreiben. Ändert sich dessen Größe, muss neu unterschrieben werden.</p></div>
    </DocumentDialog>

    <DocumentDialog open={Boolean(pricingSheet)} onOpenChange={open => !open && setPricingSheet(null)} title="Interne Preise prüfen" description="Nur für Leitung und Verwaltung. Leistungstexte und Mengen bleiben unverändert; diese Preise erscheinen nicht auf dem Arbeitszettel." busy={saving} footer={<div className="flex flex-col gap-3 dialog-sm:flex-row dialog-sm:items-center dialog-sm:gap-5"><strong className="text-sm tabular-nums">Netto gesamt: {money.format(pricingTotal)}</strong><Button disabled={saving} onClick={() => void savePricing()}>Preisprüfung abschließen</Button></div>}>
      <p className="text-sm font-medium">{pricingSheet?.number} · {pricingSheet?.customerName}</p>
      <div className="space-y-4">{pricingLines.map((line, index) => <section key={line.id} className="min-w-0 space-y-4 rounded-xl border p-4">
        <div className="space-y-2"><p className="font-semibold">{index + 1}. {line.title || 'Leistungsposition'}</p><p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">{line.description}</p><p className="text-sm font-medium">{line.quantity.toLocaleString('de-DE')} {line.unit}</p></div>
        <div className="grid gap-4 dialog-sm:grid-cols-3"><div className="space-y-2"><Label htmlFor={fieldId(`price-${index}`)}>Preis netto je Einheit (€)</Label><Input id={fieldId(`price-${index}`)} type="number" min="0" step="0.0001" value={line.unitPrice} onChange={event => setPricingLines(current => current.map((entry, entryIndex) => entryIndex === index ? { ...entry, unitPrice: Number(event.target.value) } : entry))} /></div><div className="space-y-2"><Label htmlFor={fieldId(`tax-${index}`)}>Steuersatz (%)</Label><Input id={fieldId(`tax-${index}`)} type="number" min="0" max="100" step="0.01" value={line.taxRate} onChange={event => setPricingLines(current => current.map((entry, entryIndex) => entryIndex === index ? { ...entry, taxRate: Number(event.target.value) } : entry))} /></div><div className="space-y-2"><p className="text-sm font-medium">Position netto</p><p className="rounded-md bg-muted/40 px-3 py-3 font-semibold tabular-nums">{money.format(line.quantity * line.unitPrice)}</p></div></div>
      </section>)}</div>
    </DocumentDialog>

    <DocumentDialog open={Boolean(invoiceSheet)} onOpenChange={open => !open && setInvoiceSheet(null)} title="Arbeitszettel abrechnen" description="Die bestätigten Leistungen werden in einen Rechnungsentwurf übernommen. Es wird noch nichts freigegeben oder versendet; Doppelabrechnung bleibt gesperrt." busy={saving} footer={<Button disabled={saving} onClick={() => void invoice()}>Rechnungsentwurf erstellen</Button>}>
      <p className="rounded-lg border bg-muted/20 p-4 text-sm font-medium">{invoiceSheet?.number} · {invoiceSheet?.customerName}</p>
      <div className="grid gap-4 dialog-sm:grid-cols-2"><div className="space-y-2"><Label htmlFor={fieldId('issue')}>Rechnungsdatum</Label><Input id={fieldId('issue')} type="date" value={issueDate} onChange={e => { setIssueDate(e.target.value); setDueDate(plusDays(e.target.value, 14)); }} /></div><div className="space-y-2"><Label htmlFor={fieldId('due')}>Fällig am</Label><Input id={fieldId('due')} type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} /></div></div>
      <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-4 text-sm"><input className="mt-1 h-4 w-4 shrink-0" type="checkbox" checked={reverseCharge} onChange={e => setReverseCharge(e.target.checked)} /><span><strong>§ 13b Reverse Charge anwenden</strong><span className="mt-1 block leading-relaxed text-muted-foreground">Nur nach fachlicher Prüfung: Rechnung ohne ausgewiesene Umsatzsteuer mit entsprechendem Hinweis.</span></span></label>
      {reverseCharge ? <div className="space-y-2"><Label htmlFor={fieldId('evidence')}>Nachweis / Prüfvermerk</Label><Textarea id={fieldId('evidence')} maxLength={500} value={taxEvidence} onChange={e => setTaxEvidence(e.target.value)} placeholder="Warum § 13b für diese Leistung gilt" /></div> : null}
    </DocumentDialog>
  </section>;
}
