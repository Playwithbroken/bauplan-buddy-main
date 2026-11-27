import { useMemo, useState } from 'react';
import { Download, Eye, Mail, RefreshCw, Search } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { DocumentInboxEmailRecord, DocumentInboxRecord } from '@/services/api/procurement.api';

export type DocumentInboxFilters = { query: string; status: string; kind: string };
type Props = {
  remote?: { total: number; hasMore: boolean; loadingMore: boolean; moreFailed: boolean; onLoadMore: () => void };
  filters?: DocumentInboxFilters;
  onFiltersChange?: (filters: DocumentInboxFilters) => void;
  documents: DocumentInboxRecord[];
  emails: DocumentInboxEmailRecord[];
  loading: boolean;
  failed: boolean;
  busy: boolean;
  canWrite: boolean;
  canReprocess: boolean;
  showRefresh: boolean;
  onRefresh: () => void;
  onUpload: (file: File) => void;
  onInvoiceReview: (item: DocumentInboxRecord) => void;
  onDeliveryReview: (item: DocumentInboxRecord) => void;
  onOrderReview: (item: DocumentInboxRecord) => void;
  onReprocess: (item: DocumentInboxRecord) => void;
  onDownload: (item: DocumentInboxRecord) => void;
  onPreview?: (item: DocumentInboxRecord) => void;
  onEmailDownload: (email: DocumentInboxEmailRecord) => void;
  onLinks?: (item: DocumentInboxRecord) => void;
};
const types: Record<string, string> = {
  SUPPLIER_INVOICE: 'Eingangsrechnung', PURCHASE_ORDER: 'Bestellung', SUPPLIER_ORDER_CONFIRMATION: 'Lieferanten-AB',
  DELIVERY_NOTE: 'Lieferschein', CAD_STEP: 'CAD / STEP', OTHER_BUSINESS_DOCUMENT: 'Dokumentart offen', EXTRACTION_FAILED: 'Nicht lesbar',
};
const statuses: Record<DocumentInboxRecord['status'], string> = {
  RECEIVED: 'Eingegangen', PROCESSING: 'Wird ausgelesen', REVIEW_REQUIRED: 'Prüfung erforderlich', LINKED: 'Übernommen / verknüpft', REJECTED: 'Abgelehnt',
};
const sources = { UPLOAD: 'Upload', EMAIL: 'E-Mail', API: 'Schnittstelle' };
const reviewMimeTypes = ['application/pdf', 'image/png', 'image/jpeg', 'image/tiff'];
const normalizedKind = (value: string | null) => value === 'SUPPLIER_DELIVERY_NOTE' ? 'DELIVERY_NOTE' : value;
const typeLabel = (value: string | null) => value ? types[normalizedKind(value)!] ?? 'Sonstiges Dokument' : 'Noch nicht erkannt';
const date = (value: string) => new Date(value).toLocaleString('de-DE');
const selectClass = 'h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm';

/** Presentation only: the existing controller owns requests, permissions and booking. */
export default function DocumentInboxPanel(props: Props) {
  const [localFilters, setLocalFilters] = useState<DocumentInboxFilters>({ query: '', status: 'all', kind: 'all' });
  const { query, status, kind } = props.filters ?? localFilters;
  const changeFilters = (next: DocumentInboxFilters) => { setLocalFilters(next); props.onFiltersChange?.(next); };
  const hasFilters = Boolean(query || status !== 'all' || kind !== 'all');
  const reset = () => changeFilters({ query: '', status: 'all', kind: 'all' });
  const locallyFiltered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('de-DE');
    return props.documents.filter(item => (status === 'all' || item.status === status)
      && (kind === 'all' || (kind === 'other' ? !['SUPPLIER_INVOICE', 'PURCHASE_ORDER', 'SUPPLIER_ORDER_CONFIRMATION', 'DELIVERY_NOTE', 'CAD_STEP'].includes(normalizedKind(item.documentType) ?? '') : normalizedKind(item.documentType) === kind))
      && [item.fileName, item.senderEmail, item.emailSubject, typeLabel(item.documentType), sources[item.source], statuses[item.status]].filter(Boolean).join(' ').toLocaleLowerCase('de-DE').includes(needle));
  }, [props.documents, query, status, kind]);
  const filtered = props.remote ? props.documents : locallyFiltered;
  return <Card className="min-w-0" aria-label="Zentraler Dokumenteneingang">
    <CardHeader className="pb-4"><CardTitle className="text-base">Zentraler Dokumenteneingang</CardTitle><p className="text-sm leading-relaxed text-muted-foreground">Beleg finden, erkannte Daten prüfen und erst danach übernehmen.</p></CardHeader>
    <CardContent className="min-w-0 space-y-4">
      <div className="flex min-w-0 flex-wrap items-end gap-3">
        {props.canWrite && <label className="min-w-0 max-w-full flex-1 basis-72 text-sm font-medium">Dokument hochladen
          <Input aria-label="Datei in den zentralen Dokumenteneingang hochladen" className="mt-2 w-full max-w-md" type="file"
            accept="application/xml,text/xml,application/pdf,image/png,image/jpeg,image/tiff,model/step,.xml,.pdf,.png,.jpg,.jpeg,.tif,.tiff,.step,.stp" disabled={props.busy}
            onChange={event => { const file = event.target.files?.[0]; event.currentTarget.value = ''; if (file && !props.busy) props.onUpload(file); }} />
          <span className="mt-1 block text-xs font-normal text-muted-foreground">PDF, XML, Bilder oder STEP · maximal 20 MB</span>
        </label>}
        {props.showRefresh && <Button type="button" variant="outline" disabled={props.loading || props.busy} onClick={props.onRefresh}><RefreshCw className={props.loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />Eingang aktualisieren</Button>}
      </div>
      <details className="text-xs leading-relaxed text-muted-foreground"><summary className="min-h-6 cursor-pointer font-medium">Automatische Erkennung und Prüfung verstehen</summary><p className="mt-2">UBL/CII, PDF-Text und deutsche Scan-OCR werden automatisch ausgelesen. Erkannte Werte müssen kontrolliert werden; ein Auslesewert ist keine fachliche Freigabe. Dateityp und Inhalt werden geprüft, identische Dateien anhand ihrer Prüfsumme abgewiesen. STEP wird als CAD-Datei gekennzeichnet, nicht als Rechnung ausgewertet.</p></details>
      <fieldset disabled={!props.remote && (props.loading || props.failed)} className="grid min-w-0 grid-cols-1 gap-3 rounded-lg border bg-muted/20 p-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <legend className="sr-only">Dokumente suchen und filtern</legend>
        <label className="min-w-0 space-y-1 text-xs font-medium">Suche<div className="relative"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Dokumente suchen" className="h-11 pl-9" maxLength={200} placeholder="Dateiname, Absender oder Betreff" value={query} onChange={event => changeFilters({ query: event.target.value, status, kind })} /></div></label>
        <label className="min-w-0 space-y-1 text-xs font-medium">Bearbeitungsstand<select aria-label="Dokumentenstatus" className={selectClass} value={status} onChange={event => changeFilters({ query, status: event.target.value, kind })}><option value="all">Alle Bearbeitungsstände</option>{Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label className="min-w-0 space-y-1 text-xs font-medium">Dokumentart<select aria-label="Dokumentart filtern" className={selectClass} value={kind} onChange={event => changeFilters({ query, status, kind: event.target.value })}><option value="all">Alle Dokumentarten</option>{['SUPPLIER_INVOICE', 'PURCHASE_ORDER', 'SUPPLIER_ORDER_CONFIRMATION', 'DELIVERY_NOTE', 'CAD_STEP'].map(value => <option key={value} value={value}>{types[value]}</option>)}<option value="other">Sonstige / noch offen</option></select></label>
      </fieldset>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        {!props.loading && !props.failed && <p role="status">{props.remote ? `Geladen: ${filtered.length} · Treffer beim letzten Abruf: ${props.remote.total}` : `${filtered.length} von ${props.documents.length} geladenen Dokumenten`}</p>}
        {hasFilters && <Button type="button" variant="ghost" size="sm" onClick={reset}>Filter zurücksetzen</Button>}
        <p className="w-full">{props.remote ? 'Suche und Filter prüfen alle eingegangenen Dokumente Ihrer Firma nach Dateiname, Absender und Betreff. Je 50 Treffer nachladen; keine Suche im Dateiinhalt. Änderungen werden beim Aktualisieren sichtbar.' : 'Suche und Filter gelten für die bis zu 200 zuletzt geladenen Dokumente, nicht für das gesamte Archiv.'}</p>
      </div>
      {props.failed ? <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">Dokumenteneingang konnte nicht vollständig geladen werden. Bitte aktualisieren; ein leerer Bestand ist nicht bestätigt.</p>
        : props.loading ? <p role="status" className="text-sm text-muted-foreground">Dokumenteneingang wird geladen…</p>
          : props.documents.length === 0 && !(props.remote && hasFilters) ? <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Noch keine Dokumente eingegangen.</p>
            : filtered.length === 0 ? <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Keine Dokumente passen zu diesen Filtern. Filter zurücksetzen oder Suche ändern.</p>
              : <div className="space-y-3">{filtered.map(item => <DocumentCard key={item.id} item={item} {...props} />)}</div>}
      {props.remote && !props.loading && !props.failed && <div className="space-y-2">
        {props.remote.moreFailed && <p role="alert" className="text-sm text-destructive">Weitere Dokumente konnten nicht geladen werden. Bereits geladene Treffer bleiben erhalten.</p>}
        {props.remote.hasMore && <Button type="button" variant="outline" disabled={props.busy || props.remote.loadingMore} onClick={props.remote.onLoadMore}><RefreshCw className={props.remote.loadingMore ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />{props.remote.loadingMore ? 'Weitere Dokumente werden geladen…' : props.remote.moreFailed ? 'Erneut nachladen' : 'Weitere Dokumente laden'}</Button>}
      </div>}
      {!props.loading && !props.failed && <details className="rounded-lg border p-3">
        <summary className="min-h-6 cursor-pointer text-sm font-medium"><Mail className="mr-2 inline h-4 w-4" />Original-E-Mails ({props.emails.length}){props.emails.some(email => email.status === 'REJECTED') && <span className="ml-2 text-destructive">· Quarantäne vorhanden</span>}</summary>
        <div className="mt-3 space-y-3"><p className="text-xs leading-relaxed text-muted-foreground">Nachweis des automatischen IMAP-Eingangs, maximal 200 zuletzt geladene E-Mails. Dokumentenfilter verändern diese Liste nicht. Quarantänisierte Originalmails bleiben gesperrt.</p>
          {props.emails.length === 0 ? <p className="text-sm text-muted-foreground">Noch keine E-Mails automatisch eingelesen.</p> : props.emails.map(email => <div key={email.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-sm [overflow-wrap:anywhere]">
            <div className="min-w-0 flex-1 basis-64"><p className="font-medium">{email.subject || 'Ohne Betreff'}</p><p className="mt-1 text-xs text-muted-foreground">Von {email.senderEmail || 'unbekannt'} · {date(email.receivedAt)}</p><p className="text-xs text-muted-foreground">{email.attachmentCount} Anhang/Anhänge · {(email.rawByteSize / 1024).toFixed(1)} KB</p>{email.rejectionReason && <p className="mt-1 text-xs text-destructive">Sicherheitsprüfung: {email.rejectionReason}</p>}</div>
            <Badge variant={email.status === 'REJECTED' ? 'destructive' : 'outline'}>{email.status === 'REJECTED' ? 'Quarantäne' : email.status === 'PROCESSED' ? 'Verarbeitet' : 'Ignoriert'}</Badge>
            {email.status !== 'REJECTED' && <Button type="button" variant="outline" size="sm" className="whitespace-normal text-left" disabled={props.busy} onClick={() => props.onEmailDownload(email)}><Download className="h-4 w-4" />Originalmail (.eml)</Button>}
            <p className="w-full text-xs text-muted-foreground">Prüfsumme {email.rawSha256}</p>
          </div>)}
        </div>
      </details>}
    </CardContent>
  </Card>;
}

function DocumentCard({ item, ...props }: Props & { item: DocumentInboxRecord }) {
  const kind = normalizedKind(item.documentType);
  const unlinked = item.linkedEntityId === null && item.linkedEntityType === null;
  const pendingReview = unlinked && ['RECEIVED', 'REVIEW_REQUIRED'].includes(item.status);
  const reviewable = pendingReview && kind !== 'CAD_STEP' && reviewMimeTypes.includes(item.mimeType);
  const delivery = reviewable && !['PURCHASE_ORDER', 'SUPPLIER_ORDER_CONFIRMATION', 'SUPPLIER_INVOICE'].includes(kind ?? '');
  const order = reviewable && !['SUPPLIER_INVOICE', 'DELIVERY_NOTE'].includes(kind ?? '');
  const invoice = pendingReview && item.extractionScore !== null && kind === 'SUPPLIER_INVOICE' && [...reviewMimeTypes, 'application/xml', 'text/xml'].includes(item.mimeType);
  const knownOrder = order && ['PURCHASE_ORDER', 'SUPPLIER_ORDER_CONFIRMATION'].includes(item.documentType ?? '');
  const knownDelivery = delivery && kind === 'DELIVERY_NOTE';
  const reprocess = props.canWrite && props.canReprocess && item.status === 'REVIEW_REQUIRED' && unlinked
    && [...reviewMimeTypes, 'application/xml', 'text/xml'].includes(item.mimeType)
    && ['EXTRACTION_FAILED', 'OTHER_BUSINESS_DOCUMENT', 'SUPPLIER_INVOICE', 'SUPPLIER_ORDER_CONFIRMATION', 'PURCHASE_ORDER'].includes(item.documentType ?? '');
  return <article aria-label={`Dokument ${item.fileName}`} className="min-w-0 space-y-3 rounded-lg border p-4 text-sm [overflow-wrap:anywhere]">
    <div className="flex min-w-0 flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1 basis-64"><h3 title={item.fileName} className="line-clamp-2 text-base font-semibold leading-6">{item.fileName}</h3><p className="mt-1 text-xs text-muted-foreground">{sources[item.source]} · {date(item.receivedAt)} · {(item.byteSize / 1024).toFixed(1)} KB</p>{item.senderEmail && <p className="mt-1 text-xs text-muted-foreground">Von {item.senderEmail}</p>}{item.emailSubject && <p className="mt-1 text-xs text-muted-foreground">Betreff: {item.emailSubject}</p>}</div>
      <div className="flex max-w-full flex-wrap gap-2"><Badge variant="outline" className="whitespace-normal">{typeLabel(item.documentType)}</Badge><Badge variant={item.status === 'REVIEW_REQUIRED' || item.status === 'REJECTED' ? 'destructive' : 'outline'} className="whitespace-normal">{statuses[item.status]}</Badge></div></div>
    <div className="flex min-w-0 flex-wrap items-start gap-2 [&_button]:max-w-full [&_button]:whitespace-normal [&_button]:text-left">
      {invoice && <Button type="button" size="sm" disabled={props.busy} onClick={() => props.onInvoiceReview(item)}>Erkannte Daten prüfen</Button>}
      {knownOrder && <Button type="button" size="sm" disabled={props.busy} onClick={() => props.onOrderReview(item)}>{item.documentType === 'SUPPLIER_ORDER_CONFIRMATION' ? 'Lieferanten-AB prüfen' : 'Bestellung prüfen'}</Button>}
      {knownDelivery && <Button type="button" size="sm" disabled={props.busy} onClick={() => props.onDeliveryReview(item)}>Als Lieferschein prüfen</Button>}
      {item.linkedEntityId && props.onLinks && <Button type="button" size="sm" variant="outline" disabled={props.busy} onClick={() => props.onLinks?.(item)}>Beleg & Projektbezug</Button>}
      <details className="min-w-0 max-w-full flex-1 basis-64 rounded-md border px-3 py-2">
        <summary className="min-h-7 cursor-pointer font-medium">{!invoice && !knownOrder && !knownDelivery && (delivery || order) ? 'Belegart festlegen & Details' : 'Details & weitere Aktionen'}</summary>
        <div className="mt-3 space-y-3 text-xs text-muted-foreground"><p>Dateiname: {item.fileName}</p><p>Dateityp: {item.mimeType}</p>{item.extractionScore !== null && <p>Auslesewert: {Math.round(item.extractionScore * 100)} % · keine fachliche Freigabe</p>}<p>Prüfsumme: {item.sha256}</p>{item.linkedEntityId && <p>Bereits mit einem Beleg verknüpft.</p>}
          <div className="flex flex-wrap gap-2">
            {delivery && !knownDelivery && <Button type="button" size="sm" variant="outline" disabled={props.busy} onClick={() => props.onDeliveryReview(item)}>Als Lieferschein prüfen</Button>}
            {order && !knownOrder && <Button type="button" size="sm" variant="outline" disabled={props.busy} onClick={() => props.onOrderReview(item)}>Bestellung / Lieferanten-AB prüfen</Button>}
            {props.onPreview && <Button type="button" size="sm" variant="outline" disabled={props.busy} onClick={() => props.onPreview?.(item)}><Eye className="h-4 w-4" />Original-Vorschau</Button>}
            <Button type="button" size="sm" variant="outline" disabled={props.busy} onClick={() => props.onDownload(item)}><Download className="h-4 w-4" />Original herunterladen</Button>
            {reprocess && <Button type="button" size="sm" variant="outline" disabled={props.busy} onClick={() => props.onReprocess(item)}><RefreshCw className="h-4 w-4" />Erneut auslesen</Button>}
          </div>
        </div>
      </details>
    </div>
  </article>;
}
