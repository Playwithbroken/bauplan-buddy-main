import { useEffect, useRef, useState } from 'react';
import {QuotePresence,QuotePresenceField,QuotePositionPresence} from './QuotePresence';
import { Button } from '@/components/ui/button';
import { MoreHorizontal, Plus } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { FormDraftNotice } from '@/components/ui/form-draft-notice';
import { DialogAccountProvider } from '@/contexts/DialogAccountContext';
import { useAuth } from '@/contexts/AuthContext';
import { useFormChanges } from '@/hooks/useFormChanges';
import { useScopedFormDraft } from '@/hooks/useScopedFormDraft';
import { quotesApi, type Quote } from '@/services/api/quotes.api';
import { quoteDecimalText, quoteDraftCommercialTotals, quoteDraftRowAmounts, quoteEditErrorText, type QuoteDraftRow, type DocumentAdjustmentDraft } from '@/domain/quoteDraft';
import { QuoteTenderOriginDetails } from './QuoteTenderOriginDetails';
import { readQuoteTenderOriginal, readQuoteTenderOrigin } from '../../../backend/common/src/quoteTenderOrigin';

const money = (value: number) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(value);
const newRow = (): QuoteDraftRow => ({ key: crypto.randomUUID(), title: '', description: '', quantity: '1', unit: 'Stk.', baseUnitPrice: '0', adjustmentType: 'none', percent: '0', category: 'other' });
type Props = { quoteId: string; open: boolean; onOpenChange: (open: boolean) => void; onSaved: (quote: Quote) => void };

export function QuoteDraftEditDialog(props: Props) {
  const { user, hasRole } = useAuth();
  if (!props.open) return null;
  if (!hasRole(['ADMIN', 'MANAGER', 'USER'])) return <DocumentDialog open onOpenChange={props.onOpenChange} title="Angebot bearbeiten" description="Nur berechtigte Mitarbeiter können Entwürfe bearbeiten." footer={null}><p role="alert">Keine Berechtigung zum Bearbeiten.</p></DocumentDialog>;
  return <DialogAccountProvider key={`${user?.organizationId}:${user?.id}:${props.quoteId}`} organizationId={user?.organizationId} userId={user?.id}>
    <LoadDraft {...props} />
  </DialogAccountProvider>;
}

function LoadDraft(props: Props) {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setError(''); setQuote(null);
    quotesApi.getById(props.quoteId).then(value => { if (!value || value.id !== props.quoteId || !Number.isFinite(Date.parse(value.updatedAt))) throw new Error('quote_response_invalid'); if (active) setQuote(value); }).catch(() => { if (active) setError('Der aktuelle Angebotsstand konnte nicht geladen werden. Keine Änderung wurde gespeichert.'); });
    return () => { active = false; };
  }, [props.quoteId, attempt]);
  if (!quote) return <DocumentDialog open onOpenChange={props.onOpenChange} title="Angebot bearbeiten" description="Der zentrale Stand wird vor der Bearbeitung geladen." footer={null}>
    {error ? <><p role="alert">{error}</p><Button type="button" variant="outline" onClick={() => setAttempt(value => value + 1)}>Erneut laden</Button></> : <p role="status">Angebot wird geladen…</p>}
  </DocumentDialog>;
  if (quote.status !== 'draft' || quote.editable !== true || quote.linkedProjectId) return <DocumentDialog open onOpenChange={props.onOpenChange} title={`${quote.number} – geschützt`} description="Versendete, angenommene oder weiterverwendete Angebote werden nicht überschrieben." footer={null}><p>Dieser Beleg ist nicht mehr frei bearbeitbar. Für versendete Angebote gibt es in der Angebotsübersicht „Neue Revision“. Angenommene oder weiterverwendete Belege benötigen einen separaten Nachtrag.</p></DocumentDialog>;
  return <EditDraft {...props} key={`${quote.id}:${quote.updatedAt}`} quote={quote} />;
}

function EditDraft({ quote, onOpenChange, onSaved }: Props & { quote: Quote }) {
  const [projectName, setProjectName] = useState(quote.projectName);
  const [validUntil, setValidUntil] = useState(quote.validUntil?.slice(0, 10) || '');
  const [adjustment, setAdjustment] = useState<DocumentAdjustmentDraft>(() => ({ type: quote.documentAdjustment?.type ?? 'none', mode: quote.documentAdjustment?.mode ?? 'percent', value: quoteDecimalText(quote.documentAdjustment?.value ?? 0, 2), reason: quote.documentAdjustment?.reason ?? 'Gesamtbeleg-Nachlass' }));
  const [rows, setRows] = useState<QuoteDraftRow[]>(() => quote.positions.map(row => ({ id: row.id, key: row.id, title: row.title || '', description: row.description, quantity: quoteDecimalText(row.quantity, 8), unit: row.unit,
    baseUnitPrice: quoteDecimalText(row.priceAdjustment?.baseUnitPrice ?? row.unitPrice, 4), adjustmentType: row.priceAdjustment?.type ?? 'none', percent: quoteDecimalText(row.priceAdjustment?.percent ?? 0, 2), category: row.category || 'other' })));
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const alive = useRef(true);
  const [error, setError] = useState('');
  const [central, setCentral] = useState<Quote | null>(null);
  const [checking, setChecking] = useState(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const recovery = { schemaVersion: 1, quoteId: quote.id, expectedUpdatedAt: quote.updatedAt, projectName, validUntil, rows, adjustment };
  const changes = useFormChanges(recovery);
  const draft = useScopedFormDraft(`quote-edit:${quote.id}`, true, recovery, value => {
    if (!value || typeof value !== 'object' || busy.current) return false;
    const saved = value as typeof recovery;
    if (saved.schemaVersion !== 1 || saved.quoteId !== quote.id || saved.expectedUpdatedAt !== quote.updatedAt || typeof saved.projectName !== 'string' || saved.projectName.length > 250 || typeof saved.validUntil !== 'string' || saved.validUntil.length > 10 || !Array.isArray(saved.rows) || !saved.rows.length || saved.rows.length > 500) return false;
    const ids = new Set<string>(); const keys = new Set<string>();
    if (saved.rows.some(row => {
      if (!row || typeof row.key !== 'string' || !row.key || row.key.length > 100 || keys.has(row.key)) return true;
      keys.add(row.key);
      if (row.id && (typeof row.id !== 'string' || ids.has(row.id) || !quote.positions.some(item => item.id === row.id))) return true;
      if (row.id) ids.add(row.id);
      return !['none', 'discount', 'surcharge'].includes(row.adjustmentType) || Object.entries({ title: 150, description: 4000, quantity: 30, unit: 24, baseUnitPrice: 30, percent: 12, category: 64 }).some(([key, max]) => typeof row[key as keyof QuoteDraftRow] !== 'string' || String(row[key as keyof QuoteDraftRow]).length > max);
    })) return false;
    if (saved.adjustment && (!['none', 'discount', 'surcharge'].includes(saved.adjustment.type) || !['percent', 'fixed'].includes(saved.adjustment.mode) || typeof saved.adjustment.value !== 'string' || saved.adjustment.value.length > 16 || typeof saved.adjustment.reason !== 'string' || saved.adjustment.reason.length > 100)) return false;
    if (saved.adjustment) setAdjustment({ type: saved.adjustment.type, mode: saved.adjustment.mode, value: saved.adjustment.value, reason: saved.adjustment.reason });
    // Whitelist input fields; never restore server metadata, customer or permissions.
    setProjectName(saved.projectName); setValidUntil(saved.validUntil); setRows(saved.rows.map(row => ({ key: row.key, ...(row.id ? { id: row.id } : {}), title: row.title, description: row.description, quantity: row.quantity, unit: row.unit, baseUnitPrice: row.baseUnitPrice, adjustmentType: row.adjustmentType, percent: row.percent, category: row.category }))); return true;
  });
  const prepared = quoteDraftCommercialTotals(rows, adjustment);
  const positionsById = new Map(quote.positions.map(position => [position.id, position]));
  const centralUnavailable = Boolean(central && (central.updatedAt !== quote.updatedAt || central.status !== 'draft' || central.editable !== true || central.linkedProjectId));
  const update = (key: string, patch: Partial<QuoteDraftRow>) => setRows(current => current.map(row => row.key === key ? { ...row, ...patch } : row));
  const save = async () => {
    if (busy.current || draft.available || centralUnavailable || !prepared || !projectName.trim() || !changes.dirty) return;
    busy.current = true; setSaving(true); setError('');
    let result: Quote | undefined;
    try {
      const response = await quotesApi.update(quote.id, { expectedUpdatedAt: quote.updatedAt, projectName: projectName.trim(), validUntil: validUntil || null, positions: prepared.positions, documentAdjustment: prepared.documentAdjustment });
      if (!response || response.id !== quote.id || !Number.isFinite(Date.parse(response.updatedAt)) || Date.parse(response.updatedAt) <= Date.parse(quote.updatedAt)) throw new Error('quote_save_ack_invalid');
      if (prepared.documentAdjustment || quote.documentAdjustment) {
        const saved = response.documentAdjustment;
        const expected = prepared.documentAdjustment;
        if (response.amount !== Number(prepared.totals.subtotalAmount) || (expected ? !saved || saved.type !== expected.type || saved.mode !== expected.mode || saved.value !== expected.value || saved.reason !== expected.reason : saved != null)) throw new Error('quote_save_ack_invalid');
      }
      result = response;
    } catch (reason) { if (alive.current) setError(quoteEditErrorText(reason)); }
    finally { busy.current = false; if (alive.current) setSaving(false); }
    if (!result || !alive.current) return;
    changes.markSaved(); draft.clear();
    // A callback/refetch error must not be misreported as an unconfirmed API save.
    onOpenChange(false); onSaved(result);
  };
  const checkCentral = async () => {
    if (busy.current) return;
    busy.current = true; setChecking(true);
    try { const value = await quotesApi.getById(quote.id); if (!value || value.id !== quote.id || !Number.isFinite(Date.parse(value.updatedAt))) throw new Error('quote_response_invalid'); if (alive.current) setCentral(value); }
    catch { if (alive.current) setError('Der zentrale Stand konnte nicht geprüft werden. Ihre Eingaben bleiben erhalten.'); }
    finally { busy.current = false; if (alive.current) setChecking(false); }
  };
  return <DocumentDialog open onOpenChange={onOpenChange} title={`${quote.number} – Entwurf bearbeiten`} description="Entwurf bearbeiten – kein Versand." className="max-w-5xl" busy={saving || checking} dirty={changes.dirty || draft.dirty} cancelLabel={draft.available ? 'Schließen' : 'Abbrechen'}
    footer={draft.available ? null : <><div aria-label="Angebotssumme Vorschau" className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]"><p className="text-xs text-muted-foreground">Angebotssumme netto · Vorschau</p><output className="mt-1 block font-semibold tabular-nums">{prepared ? money(Number(prepared.totals.subtotalAmount)) : 'Eingaben prüfen'}</output></div><Button type="button" disabled={saving || checking || centralUnavailable || !changes.dirty || !prepared || !projectName.trim()} onClick={() => void save()}>{saving ? 'Wird gespeichert…' : 'Änderungen speichern'}</Button></>}>
    <QuotePresence quoteId={quote.id} number={quote.number} mode={draft.available||centralUnavailable||checking?'viewing':'editing'}>
    <FormDraftNotice draft={draft} />
    {draft.available ? <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">Bitte zuerst den Zwischenentwurf wiederherstellen oder verwerfen. Bis dahin bleiben die geladenen Angebotsdaten schreibgeschützt, damit Ihre zwischengesicherten Eingaben nicht überschrieben werden.</p> : null}
    <fieldset disabled={saving || checking || Boolean(draft.available)} className="min-w-0 space-y-6 [overflow-wrap:anywhere]">
      <QuotePresenceField field="reference">      <section aria-label="Angebotsbezug" className="min-w-0 space-y-4">
        <h3 className="text-base font-semibold">1. Auftrag und Kunde</h3>
        <dl className="grid min-w-0 gap-3 rounded-lg border bg-muted/20 p-4 text-sm dialog-sm:grid-cols-2"><div><dt className="text-xs text-muted-foreground">Kunde · unverändert</dt><dd className="mt-1 font-medium">{quote.customerName}</dd></div><div><dt className="text-xs text-muted-foreground">Angebotsnummer · unverändert</dt><dd className="mt-1">{quote.number}</dd></div></dl>
        <div className="grid min-w-0 gap-4 dialog-sm:grid-cols-2"><label className="min-w-0 space-y-2 text-sm font-medium">Bauvorhaben<Input value={projectName} maxLength={250} onChange={event => setProjectName(event.target.value)} /></label><label className="min-w-0 space-y-2 text-sm font-medium">Gültig bis (optional)<Input type="date" value={validUntil} onChange={event => setValidUntil(event.target.value)} /></label></div>
      </section></QuotePresenceField>
      <QuotePresenceField field="positions">      <section aria-label="Angebotspositionen bearbeiten" className="min-w-0 space-y-4">
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-3"><div><h3 className="text-base font-semibold">2. Positionen und Einzelpreise</h3><p role="status" className="mt-1 text-xs text-muted-foreground">{rows.length} von maximal 500 Positionen · Texte und Mengen bleiben vollständig bearbeitbar</p></div><Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal" disabled={rows.length >= 500} onClick={() => setRows(current => [...current, newRow()])}><Plus aria-hidden="true" />Position hinzufügen</Button></div>
        <div className="min-w-0 space-y-4">{rows.map((row, index) => {
          const amount = quoteDraftRowAmounts(row);
          const stored = row.id ? positionsById.get(row.id) : undefined;
          const tenderOrigin = readQuoteTenderOrigin(stored?.tenderOrigin);
          const tenderOriginal = readQuoteTenderOriginal(stored?.tenderOriginal);
          const move = (direction: number) => setRows(current => { const next = [...current]; [next[index], next[index + direction]] = [next[index + direction], next[index]]; return next; });
          return <QuotePositionPresence key={row.key} id={row.id} number={index + 1}>
          <section className="min-w-0 space-y-4 rounded-lg border p-4" aria-label={`Position ${index + 1}`}>
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2"><h4 className="text-sm font-semibold">Position {index + 1}</h4>
              <DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="ghost" className="h-auto min-h-11 whitespace-normal" disabled={saving || checking} aria-label={`Aktionen für Position ${index + 1}`}><MoreHorizontal aria-hidden="true" />Mehr</Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="max-w-[calc(100vw-2rem)] [overflow-wrap:anywhere] [&_[role=menuitem]]:min-h-11 [&_[role=menuitem]]:whitespace-normal"><DropdownMenuLabel>Position {index + 1}</DropdownMenuLabel><DropdownMenuItem disabled={index === 0} onSelect={() => move(-1)} aria-label={`Position ${index + 1} nach oben`}>Nach oben verschieben</DropdownMenuItem><DropdownMenuItem disabled={index === rows.length - 1} onSelect={() => move(1)} aria-label={`Position ${index + 1} nach unten`}>Nach unten verschieben</DropdownMenuItem><DropdownMenuItem disabled={rows.length === 1} onSelect={() => setRows(current => current.filter(item => item.key !== row.key))} aria-label={`Position ${index + 1} entfernen`}>Position entfernen</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
            </div>
            <QuotePositionPresence id={row.id} number={index + 1} field="title">
                <label className="block min-w-0 space-y-2 text-sm">Überschrift<Input aria-label={`Überschrift ${index + 1}`} value={row.title} maxLength={150} onChange={event => update(row.key, { title: event.target.value })} /></label>
              </QuotePositionPresence>
            <QuotePositionPresence id={row.id} number={index + 1} field="description">
                <label className="block min-w-0 space-y-2 text-sm">Leistungsbeschreibung<Textarea aria-label={`Leistungsbeschreibung ${index + 1}`} value={row.description} maxLength={4000} rows={3} onChange={event => update(row.key, { description: event.target.value })} /></label>
              </QuotePositionPresence>
            <div aria-label={`Menge und Basispreis Position ${index + 1}`} className="grid min-w-0 gap-4 dialog-sm:grid-cols-3">
              <QuotePositionPresence id={row.id} number={index + 1} field="quantity">
                <label className="min-w-0 space-y-2 text-sm">Menge<Input aria-label={`Menge ${index + 1}`} inputMode="decimal" value={row.quantity} maxLength={30} onChange={event => update(row.key, { quantity: event.target.value })} /></label>
              </QuotePositionPresence>
              <QuotePositionPresence id={row.id} number={index + 1} field="unit">
                <label className="min-w-0 space-y-2 text-sm">Einheit<Input aria-label={`Einheit ${index + 1}`} value={row.unit} maxLength={24} onChange={event => update(row.key, { unit: event.target.value })} /></label>
              </QuotePositionPresence>
              <QuotePositionPresence id={row.id} number={index + 1} field="price">
                <label className="min-w-0 space-y-2 text-sm">Basis-EP netto (€)<Input aria-label={`Basispreis ${index + 1}`} inputMode="decimal" value={row.baseUnitPrice} maxLength={30} onChange={event => update(row.key, { baseUnitPrice: event.target.value })} /></label>
              </QuotePositionPresence>
            </div>
            <details className="min-w-0 rounded-md border px-3" open={row.adjustmentType !== 'none'}><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Preisanpassung Position {index + 1} · {row.adjustmentType === 'none' ? 'Keine' : row.adjustmentType === 'discount' ? 'Nachlass' : 'Zuschlag'}</summary>
              <div className="grid min-w-0 gap-4 pb-3 dialog-sm:grid-cols-2"><QuotePositionPresence id={row.id} number={index + 1} field="adjustment">
                <label className="min-w-0 space-y-2 text-sm">Preisanpassung<select aria-label={`Preisanpassung ${index + 1}`} className="block h-11 w-full min-w-0 rounded-md border bg-background px-3" value={row.adjustmentType} onChange={event => update(row.key, { adjustmentType: event.target.value as QuoteDraftRow['adjustmentType'] })}><option value="none">Keine</option><option value="discount">Nachlass</option><option value="surcharge">Zuschlag</option></select></label>
              </QuotePositionPresence><QuotePositionPresence id={row.id} number={index + 1} field="percent">
                <label className="min-w-0 space-y-2 text-sm">Prozent<Input aria-label={`Prozent ${index + 1}`} inputMode="decimal" value={row.percent} maxLength={12} disabled={row.adjustmentType === 'none'} onChange={event => update(row.key, { percent: event.target.value })} /></label>
              </QuotePositionPresence></div>
            </details>
            {tenderOrigin && <QuoteTenderOriginDetails value={tenderOrigin} current={{ ...row, quantity: Number(row.quantity.trim().replace(',', '.')) }}
              download={{ quoteId: quote.id, original: tenderOriginal?.fileName === tenderOrigin.sourceLabel ? tenderOriginal : undefined }} />}
            {amount ? <dl aria-label={`Berechnete Position ${index + 1}`} className="grid min-w-0 gap-3 rounded-md bg-muted/30 p-3 text-sm dialog-sm:grid-cols-2"><div><dt className="text-xs text-muted-foreground">Abrechnungs-EP netto</dt><dd className="mt-1 tabular-nums">{amount.unitPrice.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} €</dd></div><div><dt className="text-xs text-muted-foreground">Position netto</dt><dd className="mt-1 font-semibold tabular-nums">{money(amount.total)}</dd></div></dl> : <p role="alert" className="text-sm text-destructive">Menge und Basispreis prüfen. Nachlass: 0–100 %, Zuschlag: 0–1.000 %, jeweils höchstens zwei Nachkommastellen.</p>}
          </section>
          </QuotePositionPresence>;
        })}</div>
      </section></QuotePresenceField>
      <QuotePresenceField field="conditions">      <section aria-label="Gesamtbeleg-Anpassung" className="min-w-0 space-y-4">
        <h3 className="text-base font-semibold">3. Konditionen des Gesamtbelegs</h3>
        <details className="min-w-0 rounded-lg border px-4" open={adjustment.type !== 'none'}><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Nachlass oder Zuschlag auf den Gesamtbeleg · {adjustment.type === 'none' ? 'Keine Anpassung' : adjustment.reason}</summary>
          <div className="min-w-0 space-y-4 pb-4"><p className="text-sm text-muted-foreground">Gilt einmal auf die Positionssumme nach den einzelnen Preisanpassungen. Kein Skonto.</p>
            <div className="grid min-w-0 gap-4 dialog-sm:grid-cols-3">
              <label className="min-w-0 space-y-2 text-sm">Art<select aria-label="Gesamtbeleg Art" className="block h-11 w-full min-w-0 rounded-md border bg-background px-3" value={adjustment.type} onChange={event => setAdjustment(current => ({ ...current, type: event.target.value as DocumentAdjustmentDraft['type'], reason: ['Gesamtbeleg-Nachlass', 'Gesamtbeleg-Zuschlag'].includes(current.reason) ? event.target.value === 'surcharge' ? 'Gesamtbeleg-Zuschlag' : 'Gesamtbeleg-Nachlass' : current.reason }))}><option value="none">Keine</option><option value="discount">Nachlass</option><option value="surcharge">Zuschlag</option></select></label>
              <label className="min-w-0 space-y-2 text-sm">Berechnung<select aria-label="Gesamtbeleg Berechnung" className="block h-11 w-full min-w-0 rounded-md border bg-background px-3" disabled={adjustment.type === 'none'} value={adjustment.mode} onChange={event => setAdjustment(current => ({ ...current, mode: event.target.value as DocumentAdjustmentDraft['mode'] }))}><option value="percent">Prozent der Positionssumme</option><option value="fixed">Fester Nettobetrag (€)</option></select></label>
              <label className="min-w-0 space-y-2 text-sm">{adjustment.mode === 'percent' ? 'Prozent' : 'Betrag netto (€)'}<Input aria-label="Gesamtbeleg Wert" inputMode="decimal" maxLength={16} disabled={adjustment.type === 'none'} value={adjustment.value} onChange={event => setAdjustment(current => ({ ...current, value: event.target.value }))} /></label>
            </div>
            <label className="block min-w-0 space-y-2 text-sm">Bezeichnung im Beleg<Input aria-label="Gesamtbeleg Bezeichnung" maxLength={100} disabled={adjustment.type === 'none'} value={adjustment.reason} onChange={event => setAdjustment(current => ({ ...current, reason: event.target.value }))} /></label>
          </div>
        </details>
        {prepared?.totals.documentAdjustment ? <dl className="min-w-0 space-y-3 rounded-lg border p-4 text-sm"><div className="grid min-w-0 gap-1 dialog-sm:grid-cols-2"><dt>Positionssumme netto</dt><dd className="tabular-nums dialog-sm:text-right">{money(prepared.total)}</dd></div><div className="grid min-w-0 gap-1 dialog-sm:grid-cols-2"><dt>{adjustment.reason}</dt><dd className="tabular-nums dialog-sm:text-right">{adjustment.type === 'discount' ? '-' : '+'}{money(Number(prepared.totals.documentAdjustment.amount))}</dd></div></dl> : null}
      </section></QuotePresenceField>
    </fieldset>
    <section aria-label="Angebotsentwurf prüfen und speichern" className="min-w-0 space-y-3 [overflow-wrap:anywhere]">
      <h3 className="text-base font-semibold">4. Prüfen und speichern</h3>
      <p className="text-sm text-muted-foreground">Die Nettosumme unten ist eine Vorschau Ihrer Eingaben. Änderungen werden erst mit „Änderungen speichern“ zentral übernommen. Keine Freigabe und kein Versand.</p>
      {!prepared ? <p role="alert" className="text-sm text-destructive">Positionen und Gesamtbeleg-Anpassung prüfen. Nachlass höchstens 100 % bzw. die Positionssumme; Zuschlag höchstens 1.000 %. Beträge und Prozente mit höchstens zwei Nachkommastellen.</p> : null}
      <details className="min-w-0 rounded-lg border px-4"><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Berechnung und Rundung verstehen</summary><p className="pb-4 text-sm leading-relaxed text-muted-foreground">Einzelpreise werden auf vier, Positions- und Belegbeträge auf zwei Nachkommastellen kaufmännisch gerundet. Die Gesamtbeleg-Anpassung wird separat in Angebot, Auftragsbestätigung und Rechnung übernommen.</p></details>
      {error ? <div className="space-y-3 rounded-lg border p-4"><p role="alert" className="text-sm text-destructive">{error}</p><Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal" disabled={checking || saving} onClick={() => void checkCentral()}>{checking ? 'Wird geprüft…' : 'Aktuellen Stand prüfen'}</Button></div> : null}
      {central ? <div role="status" className="min-w-0 space-y-2 rounded-lg border p-4 text-sm"><p>Zentraler Stand: {central.number} · {money(central.amount)} netto · {central.projectName}</p><p>Zuletzt geändert: {new Date(central.updatedAt).toLocaleString('de-DE')}. Ihre Formulareingaben wurden nicht ersetzt.</p>{centralUnavailable ? <p>Der zentrale Stand unterscheidet sich oder ist nicht mehr frei bearbeitbar. Zum Weiterbearbeiten diesen Dialog geschützt schließen und den aktuellen Stand erneut öffnen. Der alte Zwischenentwurf wird nicht automatisch übertragen.</p> : null}</div> : null}
    </section>
    </QuotePresence>
  </DocumentDialog>;
}
