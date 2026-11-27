import { Download, Edit, FileText, History, Mail, MoreHorizontal, ReceiptText, Upload } from 'lucide-react';
import { Badge, DocumentEditors } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import type { Quote } from '@/services/api/quotes.api';

type QuoteOverviewItem = Pick<Quote, 'previousRevision' | 'nextRevision' | 'linkedProjectId'> & {
  serverId: string; id: string; customer: string; project: string; amount: number;
  status: string; date: string; validUntil: string; contact: string; phone: string;
  address: string; editable?: boolean; revisable?: boolean; superseded?: boolean;
  positions: readonly unknown[];
};

function quoteStatusPresentation(status: string) {
  switch (status) {
    case 'draft': return { label: 'Entwurf', variant: 'outline' as const };
    case 'sent': return { label: 'Versendet', variant: 'secondary' as const };
    case 'accepted': return { label: 'Angenommen', variant: 'default' as const };
    case 'pending': return { label: 'Wartend', variant: 'outline' as const };
    case 'rejected': return { label: 'Abgelehnt', variant: 'destructive' as const };
    case 'expired': return { label: 'Abgelaufen', variant: 'outline' as const };
    default: return { label: 'Unbekannt', variant: 'outline' as const };
  }
}

export function QuoteStatusBadge({ status }: { status: string }) {
  const presentation = quoteStatusPresentation(status);
  return <Badge variant={presentation.variant}>{presentation.label}</Badge>;
}

type Actions = {
  edit: () => void; pdf: () => void; send: () => void; upload: () => void;
  dispatchHistory: () => void; revise: () => void; openRevision: () => void;
  compare: () => void; convert: () => void; confirm?: () => void;
  purchaseCosts?: () => void;
  tenderOriginals?: () => void;
};
type Props = {
  quote: QuoteOverviewItem;
  selected: boolean;
  onSelect: (selected: boolean) => void;
  permissions: { edit: boolean; send: boolean; readDispatches: boolean };
  uploading: boolean;
  editors?: readonly string[];
  lastUploaded?: string;
  actions: Actions;
};
const amount = (value: number) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(value);
const field = (value: string | undefined) => value?.trim() && value.trim() !== '-' ? value : 'Nicht angegeben';

/** Presentation only: the page retains all document, revision and conversion handlers. */
export function QuoteOverviewCard({ quote, selected, onSelect, permissions, uploading, editors, lastUploaded, actions }: Props) {
  const mayEdit = permissions.edit && Boolean(quote.editable);
  const mayContinue = permissions.edit && quote.status === 'accepted' && !quote.superseded;
  const hasRevisions = Boolean(permissions.send && quote.revisable || permissions.edit && (quote.previousRevision || quote.nextRevision));
  return <article aria-label={`Angebot ${quote.id}`} className="dialog-container min-w-0 space-y-4 rounded-lg border bg-card p-3 sm:p-4 [overflow-wrap:anywhere]">
    <div className="grid min-w-0 gap-4 dialog-md:grid-cols-[minmax(0,1fr)_auto]">
      <div className="flex min-w-0 items-start gap-3">
        <label className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-muted">
          <Checkbox className="!min-h-5 !min-w-5 !p-0" aria-label={`Angebot ${quote.id} auswählen`} checked={selected} onCheckedChange={value => onSelect(value === true)} />
        </label>
        <div className="min-w-0 space-y-1">
          <h3 className="text-base font-semibold leading-snug">{quote.id}</h3>
          <p className="text-sm font-medium">{field(quote.customer)}</p>
          <p className="text-sm text-muted-foreground">{field(quote.project)}</p>
          {mayEdit && quote.status === 'draft' ? <DocumentEditors editors={editors} target="den Entwurf" /> : null}
        </div>
      </div>
      <div className="min-w-0 space-y-2 dialog-md:text-right">
        <p className="text-xs text-muted-foreground">Angebotswert</p>
        <p className="text-xl font-semibold leading-snug tabular-nums">{amount(quote.amount)}</p>
        <QuoteStatusBadge status={quote.status} />
      </div>
    </div>
    {quote.previousRevision ? <p className="text-sm text-muted-foreground">Revision von {quote.previousRevision.sourceNumber} · {quote.previousRevision.reason}</p> : null}
    {quote.nextRevision ? <p className="text-sm font-medium">Ersetzt durch {quote.nextRevision.targetNumber} · Original bleibt erhalten</p> : null}
    <dl className="grid min-w-0 gap-3 text-sm dialog-sm:grid-cols-3">
      <div><dt className="text-xs text-muted-foreground">Erstellt</dt><dd className="mt-1">{field(quote.date)}</dd></div>
      <div><dt className="text-xs text-muted-foreground">Gültig bis</dt><dd className="mt-1">{field(quote.validUntil)}</dd></div>
      <div><dt className="text-xs text-muted-foreground">Positionen</dt><dd className="mt-1">{quote.positions.length}</dd></div>
    </dl>
    {lastUploaded ? <p className="text-xs text-muted-foreground">Zuletzt hochgeladen: {lastUploaded}</p> : null}
    <details className="border-t pt-2 text-sm">
      <summary className="min-h-11 cursor-pointer py-3 font-medium">Kontakt und Belegdetails</summary>
      <dl className="grid min-w-0 gap-3 pt-2 dialog-sm:grid-cols-2">
        <div><dt className="text-xs text-muted-foreground">Ansprechpartner</dt><dd className="mt-1 whitespace-pre-line">{field(quote.contact)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Telefon</dt><dd className="mt-1">{field(quote.phone)}</dd></div>
        <div className="dialog-sm:col-span-2"><dt className="text-xs text-muted-foreground">Adresse</dt><dd className="mt-1 whitespace-pre-line">{field(quote.address)}</dd></div>
      </dl>
    </details>
    <div role="group" aria-label={`Aktionen für ${quote.id}`} className="flex min-w-0 flex-wrap gap-2 border-t pt-3 [&>button]:min-h-11 [&>button]:whitespace-normal">
      <Button type="button" variant={mayEdit ? 'default' : 'outline'} disabled={!mayEdit} title={!permissions.edit ? 'Keine Berechtigung zum Bearbeiten' : quote.editable ? 'Entwurf bearbeiten' : 'Versendete oder weiterverwendete Belege werden nicht überschrieben'} onClick={actions.edit}><Edit />Bearbeiten</Button>
      <Button type="button" variant="outline" onClick={actions.pdf}><Download />PDF</Button>
      {permissions.edit || permissions.send || permissions.readDispatches ? <DropdownMenu>
        <DropdownMenuTrigger asChild><Button type="button" variant="ghost" aria-label={`Weitere Aktionen für ${quote.id}`}><MoreHorizontal />Mehr</Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-[var(--radix-dropdown-menu-content-available-height)] max-w-[calc(100vw-2rem)] overflow-y-auto [&_[role=menuitem]]:min-h-11 [&_[role=menuitem]]:whitespace-normal [overflow-wrap:anywhere]">
          <DropdownMenuLabel>Dokumente und Versand</DropdownMenuLabel>
          <DropdownMenuItem disabled={!permissions.edit || uploading} onSelect={actions.upload}><Upload />Dokument hinzufügen</DropdownMenuItem>
          {permissions.edit && actions.tenderOriginals ? <DropdownMenuItem onSelect={actions.tenderOriginals}><FileText />LV-Originaldateien</DropdownMenuItem> : null}
          {permissions.send ? <DropdownMenuItem disabled={quote.superseded} onSelect={actions.send}><Mail />Versenden</DropdownMenuItem> : null}
          {permissions.readDispatches ? <DropdownMenuItem onSelect={actions.dispatchHistory}><History />Versandstatus</DropdownMenuItem> : null}
          {actions.purchaseCosts ? <DropdownMenuItem onSelect={actions.purchaseCosts}><ReceiptText />Kalkulation &amp; Einkaufsbelege</DropdownMenuItem> : null}
          {mayContinue ? <><DropdownMenuSeparator /><DropdownMenuLabel>Weiterverarbeiten</DropdownMenuLabel>
            {actions.confirm && <DropdownMenuItem onSelect={actions.confirm}>Auftragsbestätigung</DropdownMenuItem>}
            <DropdownMenuItem onSelect={actions.convert}>{quote.linkedProjectId ? 'Verknüpftes Bauvorhaben' : 'In Projekt umwandeln'}</DropdownMenuItem></> : null}
          {hasRevisions ? <><DropdownMenuSeparator /><DropdownMenuLabel>Revisionen</DropdownMenuLabel>
            {permissions.send && quote.revisable ? <DropdownMenuItem onSelect={actions.revise}>Neue Revision</DropdownMenuItem> : null}
            {permissions.edit && quote.nextRevision ? <DropdownMenuItem onSelect={actions.openRevision}>Revision öffnen</DropdownMenuItem> : null}
            {permissions.edit && (quote.previousRevision || quote.nextRevision) ? <DropdownMenuItem onSelect={actions.compare}>Änderungen vergleichen</DropdownMenuItem> : null}
          </> : null}
        </DropdownMenuContent>
      </DropdownMenu> : null}
    </div>
  </article>;
}
