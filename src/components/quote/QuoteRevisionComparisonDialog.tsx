import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { DialogAccountProvider } from '@/contexts/DialogAccountContext';
import { useAuth } from '@/contexts/AuthContext';
import { quotesApi, type Quote, type QuotePosition } from '@/services/api/quotes.api';
import { compareQuoteRevision, quoteComparisonErrorText, type RevisionRowComparison } from '@/domain/quoteRevisionComparison';

type Props = { quoteId: string; open: boolean; onOpenChange: (open: boolean) => void };
type Comparison = ReturnType<typeof compareQuoteRevision>;
const money = (value: string | number) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(Number(value));
const date = (value: string) => new Date(value).toLocaleString('de-DE');
const statusText = { added: 'Neu', removed: 'Entfallen', changed: 'Geändert', unchanged: 'Unverändert' };

export function QuoteRevisionComparisonDialog(props: Props) {
  const { user, hasRole } = useAuth();
  if (!props.open) return null;
  if (!hasRole(['ADMIN', 'MANAGER', 'USER'])) return <DocumentDialog open dirty={false} onOpenChange={props.onOpenChange} title="Angebotsvergleich" description="Dieser Vergleich benötigt Zugriff auf die Angebote dieser Firma." footer={null}><p role="alert">Keine Berechtigung zum Vergleichen.</p></DocumentDialog>;
  return <DialogAccountProvider key={`${user?.organizationId}:${user?.id}:${props.quoteId}`} organizationId={user?.organizationId} userId={user?.id}><LoadComparison {...props} /></DialogAccountProvider>;
}

function LoadComparison(props: Props) {
  const [loaded, setLoaded] = useState<{ original: Quote; revision: Quote; comparison: Comparison } | null>(null);
  const [error, setError] = useState(''); const [attempt, setAttempt] = useState(0); const [onlyChanges, setOnlyChanges] = useState(true);
  useEffect(() => {
    let active = true; setLoaded(null); setError('');
    const load = async () => {
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(props.quoteId)) throw new Error('revision_link_invalid');
      const revision = await quotesApi.getById(props.quoteId);
      if (!active) return;
      if (!revision || revision.id !== props.quoteId || !revision.previousRevision || !/^[A-Za-z0-9_-]{1,128}$/.test(revision.previousRevision.sourceQuoteId) || revision.previousRevision.sourceQuoteId === props.quoteId || !Number.isFinite(Date.parse(revision.updatedAt))) throw new Error('revision_link_invalid');
      const original = await quotesApi.getById(revision.previousRevision.sourceQuoteId);
      if (!active) return;
      const comparison = compareQuoteRevision(original, revision);
      setLoaded({ original, revision, comparison });
    };
    load().catch(failure => { if (active) setError(quoteComparisonErrorText(failure)); });
    return () => { active = false; };
  }, [props.quoteId, attempt]);
  return <DocumentDialog open dirty={false} onOpenChange={props.onOpenChange} title="Original und Revision vergleichen" description="Nur zentral gespeicherte Angebotsstände. Dieser Vergleich speichert, versendet und genehmigt nichts." className="max-w-5xl" cancelLabel="Schließen" footer={<Button type="button" variant="outline" onClick={() => setAttempt(value => value + 1)}>{error ? 'Erneut laden' : 'Stand aktualisieren'}</Button>}>
    {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : !loaded ? <p role="status">Original und Revision werden geladen…</p> : <>
      <p className="text-sm break-words">Änderungsgrund: <span className="font-medium">{loaded.revision.previousRevision!.reason}</span></p>
      <div className="grid gap-3 dialog-sm:grid-cols-3">
        <AmountCard label={`Original ${loaded.original.number}`} value={loaded.comparison.beforeTotals.subtotalAmount} />
        <AmountCard label={`Revision ${loaded.revision.number}`} value={loaded.comparison.afterTotals.subtotalAmount} />
        <AmountCard label="Differenz netto" value={loaded.comparison.deltaNet} signed />
      </div>
      <p className="text-xs text-muted-foreground break-words">Originalstand: {date(loaded.original.updatedAt)} · Revisionsstand: {date(loaded.revision.updatedAt)}. Ungespeicherte Änderungen in anderen Fenstern sind nicht enthalten.</p>
      <div className="flex flex-wrap gap-2 text-sm" aria-label="Änderungsübersicht">{(['added', 'removed', 'changed', 'unchanged'] as const).map(status => <span key={status} className="rounded-md border px-3 py-1">{statusText[status]}: {loaded.comparison.counts[status]}</span>)}</div>
      {loaded.comparison.headerChanges.length ? <section aria-label="Belegänderungen" className="space-y-3"><h3 className="font-semibold">Angaben und Konditionen</h3>{loaded.comparison.headerChanges.map(change => <div key={change.field} className="rounded-lg border p-3"><h4 className="text-sm font-medium mb-2">{change.field}</h4><div className="grid gap-3 dialog-sm:grid-cols-2 text-sm"><div className="min-w-0"><p className="text-xs text-muted-foreground">Original</p><p className="break-words whitespace-pre-wrap">{change.before}</p></div><div className="min-w-0"><p className="text-xs text-muted-foreground">Revision</p><p className="break-words whitespace-pre-wrap">{change.after}</p></div></div></div>)}</section> : null}
      <p className="text-sm text-muted-foreground">{loaded.comparison.templateChanged ? 'Die gespeicherte Briefvorlage weicht ab. Texte und Abstände bitte zusätzlich in der Belegvorschau prüfen.' : 'Die gespeicherte Briefvorlage ist unverändert.'}</p>
      {!loaded.comparison.changed ? <p role="status" className="rounded-lg border bg-muted/30 p-4 text-sm">Der gespeicherte Angebotsinhalt ist unverändert. Neue Belegnummer, Erstellungszeitpunkt und Bearbeitungsstatus sind keine Leistungsänderung.</p> : null}
      <section aria-label="Positionsvergleich" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-semibold">Positionen im Vergleich</h3><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyChanges} onChange={event => setOnlyChanges(event.target.checked)} />Nur geänderte Positionen</label></div>
        {loaded.comparison.rows.filter(row => !onlyChanges || row.status !== 'unchanged').map(row => <PositionComparison key={row.key} row={row} />)}
        {onlyChanges && loaded.comparison.counts.added + loaded.comparison.counts.removed + loaded.comparison.counts.changed === 0 ? <p className="text-sm text-muted-foreground">Keine Positionsänderungen. Für den vollständigen Vergleich den Filter ausschalten.</p> : null}
      </section>
      <p className="text-xs text-muted-foreground">Positionsbeträge sind netto vor Gesamtbeleg-Nachlass oder -Zuschlag. Die Angebotssummen oben enthalten diese Kondition. Keine Umsatzsteuer-, Istkosten- oder Gewinnberechnung.</p>
    </>}
  </DocumentDialog>;
}

function AmountCard({ label, value, signed = false }: { label: string; value: string; signed?: boolean }) {
  return <div className="min-w-0 rounded-lg border bg-muted/20 p-4"><p className="text-xs text-muted-foreground break-words">{label}</p><p className="text-xl font-semibold tabular-nums break-words">{signed && Number(value) > 0 ? '+' : ''}{money(value)}</p>{!signed ? <p className="text-xs text-muted-foreground">Angebotssumme netto</p> : null}</div>;
}

function PositionComparison({ row }: { row: RevisionRowComparison }) {
  const name = row.after?.title || row.before?.title || row.after?.description || row.before?.description || 'Position';
  return <section className="rounded-lg border p-4 space-y-3 min-w-0" aria-label={`${statusText[row.status]}: ${name.slice(0, 80)}`}>
    <div className="flex flex-wrap items-start justify-between gap-2"><h4 className="min-w-0 font-semibold break-words">{name.slice(0, 100)}{name.length > 100 ? '…' : ''}</h4><span className="rounded-md bg-muted px-2 py-1 text-xs font-medium">{statusText[row.status]}</span></div>
    {row.changes.length || row.reordered ? <p className="text-xs text-muted-foreground break-words">Geändert: {[...row.changes.map(change => change.field), ...(row.reordered ? ['Reihenfolge'] : [])].join(', ')}</p> : null}
    <div className="grid gap-3 dialog-sm:grid-cols-2"><PositionSide label="Original" position={row.beforePosition} value={row.before} /><PositionSide label="Revision" position={row.afterPosition} value={row.after} /></div>
  </section>;
}

function PositionSide({ label, position, value }: { label: string; position?: number; value?: QuotePosition }) {
  return <div className="min-w-0 rounded-md bg-muted/20 p-3 space-y-2 text-sm">
    <p className="text-xs font-medium text-muted-foreground">{label}{position ? ` · Pos. ${position}` : ''}</p>
    {!value ? <p>{label === 'Original' ? 'Nicht im Original vorhanden.' : 'In der Revision entfallen.'}</p> : <>
      {value.title ? <p className="font-semibold break-words">{value.title}</p> : null}
      <p className="whitespace-pre-wrap break-words">{value.description}</p>
      <dl className="grid grid-cols-2 gap-2 tabular-nums"><div><dt className="text-xs text-muted-foreground">Menge / Einheit</dt><dd className="break-words">{value.quantity.toLocaleString('de-DE', { maximumFractionDigits: 8 })} {value.unit}</dd></div><div><dt className="text-xs text-muted-foreground">Abrechnungs-EP netto</dt><dd className="break-words">{value.unitPrice.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} €</dd></div><div><dt className="text-xs text-muted-foreground">Position netto</dt><dd className="font-medium break-words">{money(value.total)}</dd></div><div><dt className="text-xs text-muted-foreground">Kategorie</dt><dd className="break-words">{!value.category || value.category === 'other' ? 'Sonstiges' : value.category}</dd></div></dl>
      <p className="text-xs text-muted-foreground break-words">{value.priceAdjustment ? `${value.priceAdjustment.type === 'discount' ? 'Nachlass' : 'Zuschlag'}: ${value.priceAdjustment.percent.toLocaleString('de-DE')} % · Basis-EP ${value.priceAdjustment.baseUnitPrice.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} €` : 'Keine Positionsanpassung'}</p>
    </>}
  </div>;
}
