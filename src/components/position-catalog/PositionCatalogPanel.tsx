import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { MoreHorizontal, Plus, RefreshCw, Search } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { fieldServiceApi, type PositionTemplateRecord, type PositionType } from '@/services/api/fieldServiceApi';
import { ApiError } from '@/services/apiClient';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { catalogFormPayload, emptyCatalogForm, formFromTemplate, positionTypeLabels, type CatalogForm } from './positionCatalogForm';

const money = (value: number | null | undefined) => value == null ? 'Nicht hinterlegt' : new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 4 }).format(value);
export function PositionCatalogPanel({ refreshToken = 0, onChanged }: { refreshToken?: number; onChanged?: () => void }) {
  const { user, hasRole } = useAuth();
  const canManage = hasRole(['ADMIN', 'MANAGER']);
  const identity = `${user?.organizationId}:${user?.id}:${user?.role}:${canManage}`;
  const identityRef = useRef(identity); identityRef.current = identity;
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const formId = useId();
  const initialForm = useRef('');
  const sequence = useRef(0); const writing = useRef(false);
  const [records, setRecords] = useState<PositionTemplateRecord[]>([]);
  const [loadedFor, setLoadedFor] = useState('');
  const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false);
  const [writeBlocked, setWriteBlocked] = useState(false);
  const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState(''); const [type, setType] = useState<PositionType | 'all'>('all');
  const [inactive, setInactive] = useState(false);
  const [form, setForm] = useState<CatalogForm | null>(null); const [editing, setEditing] = useState<PositionTemplateRecord | null>(null);
  const [formFor, setFormFor] = useState('');
  const load = useCallback(async () => {
    const request = ++sequence.current; setLoading(true); setLoadError('');
    try {
      const data = await fieldServiceApi.getTemplates(true);
      if (request === sequence.current && identityRef.current === identity) { setRecords(data); setLoadedFor(identity); setWriteBlocked(false); setError(''); }
    } catch { if (request === sequence.current && identityRef.current === identity) { setRecords([]); setLoadedFor(''); setLoadError('Firmenkatalog nicht geladen. Bitte Verbindung prüfen und erneut laden.'); } }
    finally { if (request === sequence.current) setLoading(false); }
  }, [identity]);
  useEffect(() => { setForm(null); setFormFor(''); setEditing(null); setNotice(''); setError(''); setSearch(''); setType('all'); setInactive(false); setWriteBlocked(false); }, [identity]);
  useEffect(() => { const requestSequence = sequence; void load(); return () => { requestSequence.current++; }; }, [load, refreshToken]);
  const visible = useMemo(() => loadedFor !== identity ? [] : records.filter(entry => (inactive || entry.active)
    && (type === 'all' || entry.type === type) && `${entry.code} ${entry.name} ${entry.title ?? ''} ${entry.description} ${entry.category ?? ''}`.toLowerCase().includes(search.trim().toLowerCase())), [loadedFor, identity, records, inactive, type, search]);
  const editingStale = !!editing && (loadedFor !== identity || !records.some(entry => entry.id === editing.id && entry.version === editing.version));
  const ready = loadedFor === identity && !loadError;
  const formOpen = !!form && formFor === identity && canManage;
  const dirty = formOpen && JSON.stringify(form) !== initialForm.current;
  const closeForm = () => { setForm(null); setFormFor(''); setEditing(null); setError(''); };
  const openForm = (entry?: PositionTemplateRecord) => {
    if (!canManage || form || saving || loading || writeBlocked || !ready || entry && entry.canManagePricing !== true) return;
    const next = entry ? formFromTemplate(entry) : emptyCatalogForm(); initialForm.current = JSON.stringify(next);
    setEditing(entry ?? null); setFormFor(identity); setForm(next); setError('');
  };
  const changed = (patch: Partial<CatalogForm>) => setForm(current => current ? { ...current, ...patch } : current);
  const failed = (cause: unknown) => { setWriteBlocked(true); setError(cause instanceof ApiError && cause.statusCode === 409
    ? 'Vorlage bereits vorhanden oder inzwischen geändert. Bitte neu laden; Änderungen werden nicht überschrieben.'
    : 'Speicherung nicht bestätigt. Bitte Bestand neu laden, bevor Sie den Vorgang erneut ausführen.'); };
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (!formOpen || !form || !canManage || writing.current || writeBlocked || loading || !ready || editingStale) return;
    let payload;
    try { payload = catalogFormPayload(form); } catch (cause) { setError((cause as Error).message); return; }
    const startedFor = identity; writing.current = true; setSaving(true); setError(''); setNotice('');
    try {
      if (editing) { const { code: _code, ...patch } = payload; await fieldServiceApi.updateTemplate(editing.id, { ...patch, expectedVersion: editing.version }); }
      else await fieldServiceApi.createTemplate(payload);
      if (!alive.current || identityRef.current !== startedFor) return;
      setForm(null); setEditing(null); setNotice('Firmenposition gespeichert. Bereits angelegte Belegpositionen behalten ihre Werte.');
      await load(); if (alive.current && identityRef.current === startedFor) onChanged?.();
    } catch (cause) { if (alive.current && identityRef.current === startedFor) failed(cause); }
    finally { writing.current = false; if (alive.current) setSaving(false); }
  };
  const changeActive = async (entry: PositionTemplateRecord) => {
    if (!canManage || form || !ready || entry.canManagePricing !== true || writing.current || writeBlocked || loading) return;
    const startedFor = identity; writing.current = true; setSaving(true); setError(''); setNotice('');
    try {
      await fieldServiceApi.updateTemplate(entry.id, { active: !entry.active, expectedVersion: entry.version });
      if (!alive.current || identityRef.current !== startedFor) return;
      setNotice(entry.active ? 'Position deaktiviert; bestehende Belege bleiben erhalten.' : 'Position wieder aktiviert.'); await load(); if (alive.current && identityRef.current === startedFor) onChanged?.();
    } catch (cause) { if (alive.current && identityRef.current === startedFor) failed(cause); }
    finally { writing.current = false; if (alive.current) setSaving(false); }
  };
  return <section aria-label="Material- und Leistungskatalog" className="min-w-0 space-y-5">
    <header className="flex min-w-0 flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 flex-1 basis-80"><h2 className="text-lg font-semibold">Material- und Leistungskatalog</h2><p className="mt-1 max-w-prose text-sm leading-relaxed text-muted-foreground">Firmenpositionen einmal pflegen und in Angebote und Arbeitszettel übernehmen. Verkaufspreise und interne Selbstkosten bleiben getrennt.</p></div>
      <div className="flex max-w-full flex-wrap gap-2">
        <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal" disabled={loading || saving || formOpen} onClick={() => void load()}><RefreshCw aria-hidden="true" />Katalog neu laden</Button>
        {canManage ? <Button type="button" className="h-auto min-h-11 whitespace-normal" disabled={saving || loading || writeBlocked || !ready || formOpen} onClick={() => openForm()}><Plus aria-hidden="true" />Neue Firmenposition</Button> : null}
      </div>
    </header>
    <details className="min-w-0 rounded-lg border bg-card px-4"><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Katalog und Belegtexte verstehen</summary><p className="pb-4 text-sm leading-relaxed text-muted-foreground">Die Katalogbezeichnung ist intern. Positionsüberschrift und Langtext werden getrennt in den Beleg kopiert. Spätere Änderungen oder eine Deaktivierung verändern keine bereits angelegten Belegpositionen. Interne Kostengrundlagen sind kein Kunden-Belegtext.</p></details>
    <fieldset aria-label="Firmenkatalog filtern" className="grid min-w-0 gap-3 rounded-lg border bg-card p-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(10rem,14rem)_auto_auto] xl:items-end">
      <label className="min-w-0 space-y-2 text-sm font-medium">Firmenpositionen suchen<div className="relative"><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Firmenpositionen suchen" placeholder="Nummer, Name, Kategorie oder Belegtext" className="h-11 pl-9" value={search} onChange={event => setSearch(event.target.value)} /></div></label>
      <label className="min-w-0 space-y-2 text-sm font-medium">Positionsart<select aria-label="Positionsart filtern" className="block h-11 w-full min-w-0 rounded-md border bg-background px-3 text-sm font-normal" value={type} onChange={event => setType(event.target.value as PositionType | 'all')}><option value="all">Alle Arten</option>{Object.entries(positionTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={inactive} onChange={event => setInactive(event.target.checked)} />Inaktive anzeigen</label>
      {search || type !== 'all' || inactive ? <Button type="button" variant="ghost" className="h-auto min-h-11 whitespace-normal" onClick={() => { setSearch(''); setType('all'); setInactive(false); }}>Katalogfilter zurücksetzen</Button> : null}
    </fieldset>
    {!formOpen && error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
    {!formOpen && loadError ? <p role="alert" className="text-sm text-destructive">{loadError}</p> : null}
    {notice ? <p role="status" className="text-sm">{notice}</p> : null}
    {loading ? <p role="status">Firmenpositionen werden geladen…</p> : null}
    {!loading && ready ? <p role="status" className="text-sm text-muted-foreground">{visible.length} von {records.length} geladenen Firmenpositionen</p> : null}
    {!loading && ready && !records.length ? <p className="rounded-md border border-dashed p-6 text-sm text-muted-foreground">Noch keine Firmenpositionen angelegt. Es werden keine Beispielpreise verwendet.</p> : null}
    {!loading && ready && records.length > 0 && !visible.length ? <p className="rounded-md border border-dashed p-6 text-sm text-muted-foreground">Keine Firmenpositionen passen zu diesen Filtern.</p> : null}
    <div className="grid min-w-0 gap-4 md:grid-cols-2 xl:grid-cols-3">{!loading && ready && visible.map(entry => <Card key={entry.id} role="article" aria-label={`Firmenposition ${entry.code}`} className="dialog-container flex min-w-0 flex-col [overflow-wrap:anywhere]">
      <CardHeader className="gap-2 p-4 pb-3"><div className="flex min-w-0 flex-wrap items-start justify-between gap-2"><CardTitle className="min-w-0 text-base leading-snug">{entry.code} · {entry.name}</CardTitle><Badge variant="outline" className="max-w-full whitespace-normal">{entry.active ? 'Aktiv' : 'Inaktiv'}</Badge></div></CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4 p-4 pt-0 text-sm">
        <dl className="grid min-w-0 gap-3 dialog-sm:grid-cols-2"><div><dt className="text-xs text-muted-foreground">Art / Einheit</dt><dd className="mt-1">{positionTypeLabels[entry.type]} / {entry.unit}</dd></div><div><dt className="text-xs text-muted-foreground">Kategorie</dt><dd className="mt-1">{entry.category || 'Nicht angegeben'}</dd></div></dl>
        <details className="min-w-0 border-y"><summary className="min-h-11 cursor-pointer py-3 font-medium">Belegtext ansehen</summary><div className="space-y-2 pb-3">{entry.title ? <p className="font-semibold">{entry.title}</p> : null}<p className="whitespace-pre-wrap leading-relaxed">{entry.description}</p></div></details>
        {canManage && entry.canManagePricing === true ? <dl className="mt-auto grid min-w-0 gap-3 dialog-sm:grid-cols-2"><div><dt className="text-xs text-muted-foreground">Selbstkosten netto / {entry.unit}</dt><dd className="mt-1 tabular-nums">{money(entry.costPrice)}</dd></div><div><dt className="text-xs text-muted-foreground">Verkauf netto / {entry.unit}</dt><dd className="mt-1 font-semibold tabular-nums">{money(entry.unitPrice)}</dd></div></dl> : null}
        {canManage ? <div role="group" aria-label={`Aktionen für Firmenposition ${entry.code}`} className="flex min-w-0 flex-wrap gap-2 border-t pt-3 [&>button]:h-auto [&>button]:min-h-11 [&>button]:whitespace-normal">
          <Button type="button" variant="outline" disabled={saving || loading || writeBlocked || formOpen || entry.canManagePricing !== true} onClick={() => openForm(entry)}>Bearbeiten</Button>
          <DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="ghost" disabled={saving || loading || writeBlocked || formOpen || entry.canManagePricing !== true} aria-label={`Weitere Aktionen für Firmenposition ${entry.code}`}><MoreHorizontal aria-hidden="true" />Mehr</Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="max-w-[calc(100vw-2rem)] [overflow-wrap:anywhere] [&_[role=menuitem]]:min-h-11 [&_[role=menuitem]]:whitespace-normal"><DropdownMenuItem onSelect={() => void changeActive(entry)}>{entry.active ? 'Deaktivieren' : 'Aktivieren'}</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
        </div> : null}
      </CardContent>
    </Card>)}</div>
    <DocumentDialog open={formOpen} onOpenChange={open => { if (!open && !writing.current) closeForm(); }} title={editing ? 'Firmenposition bearbeiten' : 'Neue Firmenposition anlegen'} description="Belegtexte und Preise getrennt pflegen. Bestehende Belege werden nicht nachträglich geändert." busy={saving} dirty={dirty} className="max-w-5xl" footer={<>
      {writeBlocked || editingStale || loadError ? <Button type="button" variant="outline" disabled={loading || saving} onClick={() => void load()}>Katalog neu laden</Button> : null}
      <Button type="submit" form={formId} disabled={saving || writeBlocked || loading || !ready || editingStale}>{saving ? 'Wird gespeichert…' : 'Firmenposition speichern'}</Button>
    </>}>
      {form && formOpen ? <form id={formId} aria-label="Firmenposition bearbeiten" onSubmit={event => void submit(event)} className="min-w-0 space-y-6">
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}{loadError ? <p role="alert" className="text-sm text-destructive">{loadError}</p> : null}
        {editingStale ? <p role="alert" className="text-sm text-destructive">Der Katalogstand dieser Position hat sich geändert oder ist nicht verfügbar. Ihr Entwurf bleibt sichtbar. Schließen Sie diesen Entwurf und öffnen Sie den aktuellen Stand über „Bearbeiten“, bevor Sie Änderungen erneut prüfen.</p> : null}
        <fieldset disabled={saving} className="min-w-0 space-y-6">
          <section className="space-y-3"><h3 className="text-base font-semibold">1. Interne Zuordnung</h3><div className="grid min-w-0 gap-4 dialog-sm:grid-cols-2">
            <label className="min-w-0 space-y-2 text-sm">Artikel-/Leistungsnummer<Input required maxLength={40} value={form.code} disabled={!!editing} onChange={event => changed({ code: event.target.value })} /></label>
            <label className="min-w-0 space-y-2 text-sm">Bezeichnung<Input required maxLength={120} value={form.name} onChange={event => changed({ name: event.target.value })} /></label>
            <label className="min-w-0 space-y-2 text-sm">Art<select aria-label="Art der Firmenposition" className="block h-11 w-full min-w-0 rounded-md border bg-background px-3" value={form.type} onChange={event => changed({ type: event.target.value as PositionType })}>{Object.entries(positionTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label className="min-w-0 space-y-2 text-sm">Kategorie<Input maxLength={80} value={form.category} onChange={event => changed({ category: event.target.value })} /></label>
          </div></section>
          <section className="space-y-3"><h3 className="text-base font-semibold">2. Texte für den Kundenbeleg</h3><div className="grid min-w-0 gap-4">
            <label className="min-w-0 space-y-2 text-sm">Positionsüberschrift (optional)<Input maxLength={150} value={form.title} onChange={event => changed({ title: event.target.value })} placeholder="Zum Beispiel: Stahlgeländer, feuerverzinkt" /></label>
            <label className="min-w-0 space-y-2 text-sm">Positionstext für Belege<Textarea required maxLength={4000} rows={5} value={form.description} onChange={event => changed({ description: event.target.value })} placeholder="Ausführlicher Langtext unter der Überschrift" /></label>
          </div></section>
          <section className="space-y-3"><h3 className="text-base font-semibold">3. Einheit, Preise und Kostengrundlage</h3><div className="grid min-w-0 gap-4 dialog-sm:grid-cols-2">
            <label className="min-w-0 space-y-2 text-sm">Einheit (z. B. kg, Std., km, Pauschal)<Input required maxLength={30} value={form.unit} onChange={event => changed({ unit: event.target.value })} /></label>
            <label className="min-w-0 space-y-2 text-sm">Verkaufspreis netto je Einheit<Input required inputMode="decimal" value={form.unitPrice} onChange={event => changed({ unitPrice: event.target.value })} /></label>
            <label className="min-w-0 space-y-2 text-sm">Interne Selbstkosten netto je Einheit<Input inputMode="decimal" value={form.costPrice} onChange={event => changed({ costPrice: event.target.value })} /><span className="block text-xs text-muted-foreground">Leer = nicht bekannt, 0 = ausdrücklich kostenfrei. Kein automatischer Verkaufspreis.</span></label>
            <label className="min-w-0 space-y-2 text-sm">Umsatzsteuer (%)<Input required inputMode="decimal" value={form.taxRate} onChange={event => changed({ taxRate: event.target.value })} /></label>
            <label className="min-w-0 space-y-2 text-sm dialog-sm:col-span-2">Interne Kostengrundlage / Hinweis<Textarea maxLength={500} value={form.costNote} onChange={event => changed({ costNote: event.target.value })} /><span className="block text-xs text-muted-foreground">Zum Beispiel Material-Einkaufspreis, Lohnkostensatz oder Transportkosten; kein Belegtext.</span></label>
          </div></section>
        </fieldset>
      </form> : null}
    </DocumentDialog>
  </section>;
}
