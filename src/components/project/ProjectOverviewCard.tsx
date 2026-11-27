import { Archive, Calendar, Calculator, FolderOpen, MessageSquare, MoreHorizontal, Receipt, RotateCcw, Star } from 'lucide-react';
import { useId } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

// Neutral display contract: do not import the quarantined compatibility-page state.
type ProjectOverviewItem = {
  id: string; name: string; customer: string; status: string; archivedAt?: string | null;
  location: string; startDate: string; endDate: string; budget: number;
  description: string; progress: number; team: number; documents: readonly unknown[];
};

function statusPresentation(status: string) {
  switch (status) {
    case 'active': return { label: 'Aktiv', variant: 'default' as const };
    case 'completed': return { label: 'Fertig', variant: 'secondary' as const };
    case 'planning': return { label: 'Planung', variant: 'outline' as const };
    case 'quote': return { label: 'Angebot', variant: 'outline' as const };
    case 'paused': return { label: 'Pausiert', variant: 'outline' as const };
    case 'archived': return { label: 'Archiviert', variant: 'secondary' as const };
    case 'cancelled': return { label: 'Storniert', variant: 'destructive' as const };
    default: return { label: 'Unbekannt', variant: 'outline' as const };
  }
}

export function ProjectStatusBadge({ status }: { status: string }) {
  const presentation = statusPresentation(status);
  return <Badge variant={presentation.variant} className="max-w-full whitespace-normal">{presentation.label}</Badge>;
}

type Props = {
  project: ProjectOverviewItem;
  central: boolean;
  favorite: boolean;
  appointmentCount: number;
  permissions: { costs: boolean; archive: boolean };
  archiving: boolean;
  actions: { open: () => void; appointment: () => void; invoice: () => void; costs: () => void; chat: () => void; archive: () => void; restore: () => void; favorite: () => void };
};
const field = (value: string) => value.trim() && value.trim() !== '-' ? value : 'Nicht angegeben';
const currency = (value: number) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(value);
function date(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(`${value}T00:00:00Z`))) return 'Nicht angegeben';
  if (new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) return 'Nicht angegeben';
  return value.split('-').reverse().join('.');
}

/** Presentation only. Lifecycle confirmation, navigation and writes remain in the page. */
export function ProjectOverviewCard({ project, central, favorite, appointmentCount, permissions, archiving, actions }: Props) {
  const archived = Boolean(project.archivedAt) || project.status === 'archived';
  const mayArchive = permissions.archive && !archived;
  const mayRestore = permissions.archive && central && archived;
  return <article aria-label={`Projekt ${project.name}`} className="dialog-container min-w-0 space-y-4 rounded-lg border bg-card p-3 sm:p-4 [overflow-wrap:anywhere]">
    <div className="flex min-w-0 items-start gap-3">
      <div className="min-w-0 flex-1 space-y-2">
        <h3 className="text-base font-semibold leading-snug">{field(project.name)}</h3>
        <p className="text-sm text-muted-foreground">{field(project.customer)}</p>
        <ProjectStatusBadge status={archived ? 'archived' : project.status} />
      </div>
      <Button type="button" variant="ghost" size="icon" className={`h-11 w-11 shrink-0 ${favorite ? 'text-amber-600' : 'text-muted-foreground'}`} aria-pressed={favorite} aria-label={favorite ? 'Favorit entfernen' : 'Als Favorit markieren'} onClick={actions.favorite}><Star className="h-5 w-5" fill={favorite ? 'currentColor' : 'none'} aria-hidden="true" /></Button>
    </div>
    <dl className="grid min-w-0 gap-3 text-sm dialog-sm:grid-cols-2 dialog-lg:grid-cols-4">
      <div><dt className="text-xs text-muted-foreground">Standort</dt><dd className="mt-1 whitespace-pre-line">{field(project.location)}</dd></div>
      <div><dt className="text-xs text-muted-foreground">Geplanter Beginn</dt><dd className="mt-1">{date(project.startDate)}</dd></div>
      <div><dt className="text-xs text-muted-foreground">Geplantes Ende</dt><dd className="mt-1">{date(project.endDate)}</dd></div>
      {permissions.costs ? <div><dt className="text-xs text-muted-foreground">Projektbudget</dt><dd className="mt-1 font-medium tabular-nums">{currency(project.budget)}</dd></div> : null}
    </dl>
    {central ? <p className="text-xs text-muted-foreground">Fortschritt nicht erfasst</p> : <div className="max-w-xs space-y-2 text-sm"><p>Fortschritt: {project.progress}%</p><Progress value={project.progress} aria-label="Projektfortschritt" /></div>}
    <details className="border-t pt-2 text-sm">
      <summary className="min-h-11 cursor-pointer py-3 font-medium">Beschreibung und Projekthinweise</summary>
      <div className="space-y-3 pt-2">
        <p className="whitespace-pre-line leading-relaxed">{field(project.description)}</p>
        <p className="text-xs text-muted-foreground">Projekt-ID: {project.id}</p>
        <ul className="space-y-1 text-xs text-muted-foreground">
          <li>{central ? 'Team im Projektdetail' : `${project.team} Mitarbeiter`}</li>
          <li>{central ? 'Zentrale Termine siehe Agenda' : `${appointmentCount} geplante Termine`}</li>
          <li>{central ? 'Dokumente im Projektdetail' : `${project.documents.length} Dokumente`}</li>
        </ul>
      </div>
    </details>
    <div role="group" aria-label={`Aktionen für Projekt ${project.id}`} className="flex min-w-0 flex-wrap gap-2 border-t pt-3 [&>button]:min-h-11 [&>button]:max-w-full [&>button]:whitespace-normal">
      <Button type="button" onClick={actions.open}><FolderOpen />Details & Dokumente</Button>
      <Button type="button" variant="outline" onClick={actions.appointment}><Calendar />Termin planen</Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button type="button" variant="ghost" aria-label={`Weitere Aktionen für Projekt ${project.id}`}><MoreHorizontal />Mehr</Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-[var(--radix-dropdown-menu-content-available-height)] max-w-[calc(100vw-2rem)] overflow-y-auto [&_[role=menuitem]]:min-h-11 [&_[role=menuitem]]:whitespace-normal [overflow-wrap:anywhere]">
          {permissions.costs ? <><DropdownMenuLabel>Finanzen</DropdownMenuLabel><DropdownMenuItem onSelect={actions.costs}><Calculator />Nachkalkulation</DropdownMenuItem><DropdownMenuItem onSelect={actions.invoice}><Receipt />Rechnung</DropdownMenuItem><DropdownMenuSeparator /></> : null}
          <DropdownMenuItem onSelect={actions.chat}><MessageSquare />Chat starten</DropdownMenuItem>
          {mayArchive || mayRestore ? <><DropdownMenuSeparator /><DropdownMenuLabel>Projektverwaltung</DropdownMenuLabel>
            {mayArchive ? <DropdownMenuItem disabled={archiving} onSelect={actions.archive}><Archive />Archivieren</DropdownMenuItem> : null}
            {mayRestore ? <DropdownMenuItem disabled={archiving} onSelect={actions.restore}><RotateCcw />Wiederherstellen</DropdownMenuItem> : null}
          </> : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  </article>;
}

/** Read-only project context; evidence and financial reports remain separate scoped views. */
export function ProjectDetailOverview({ project, central, canReadCosts, onEvidence, onCosts }: {
  project: ProjectOverviewItem; central: boolean; canReadCosts: boolean; onEvidence: () => void; onCosts: () => void;
}) {
  const titleId = useId();
  return <section aria-label="Projektüberblick" className="dialog-container min-w-0 space-y-4 [overflow-wrap:anywhere]">
    <section aria-labelledby={titleId} className="min-w-0 rounded-lg border p-3 dialog-sm:p-4">
      <div className="mb-4 flex min-w-0 flex-wrap items-center justify-between gap-2"><h3 id={titleId} className="text-base font-semibold">Projektinformationen</h3><ProjectStatusBadge status={project.archivedAt ? 'archived' : project.status} /></div>
      <dl aria-label="Projektangaben" className="grid min-w-0 gap-4 text-sm dialog-sm:grid-cols-2">
        <div><dt className="text-xs text-muted-foreground">Kunde</dt><dd className="mt-1 font-medium">{field(project.customer)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Standort</dt><dd className="mt-1 whitespace-pre-line">{field(project.location)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Geplanter Beginn</dt><dd className="mt-1">{date(project.startDate)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Geplantes Ende</dt><dd className="mt-1">{date(project.endDate)}</dd></div>
      </dl>
      <details className="mt-4 border-t pt-2 text-sm"><summary className="min-h-11 cursor-pointer py-3 font-medium">Beschreibung und Referenzen</summary>
        <p className="mt-2 whitespace-pre-line leading-relaxed">{field(project.description)}</p><p className="mt-3 text-xs text-muted-foreground">Projekt-ID: {project.id}</p>
      </details>
    </section>
    <div className="grid min-w-0 gap-4 dialog-md:grid-cols-2">
      <section aria-label="Projektstand" className="min-w-0 space-y-3 rounded-lg border p-3 dialog-sm:p-4">
        <h3 className="text-base font-semibold">Projektstand</h3>
        {central ? <><p className="text-sm font-medium">Fortschritt nicht erfasst</p><p className="text-sm leading-relaxed text-muted-foreground">Aufgabenstatus und Arbeitszeiteinträge finden Sie in den Projektnachweisen. Sie sind keine Messung der erbrachten Bauleistung.</p><Button type="button" variant="outline" className="min-h-11 whitespace-normal" onClick={onEvidence}>Projektnachweise öffnen</Button></>
          : <><p className="text-sm">Fortschritt: {project.progress}%</p><Progress value={project.progress} aria-label="Projektfortschritt" /></>}
      </section>
      {canReadCosts ? <section aria-label="Plan und Ist" className="min-w-0 space-y-3 rounded-lg border p-3 dialog-sm:p-4">
        <h3 className="text-base font-semibold">Plan und Ist</h3><dl><dt className="text-xs text-muted-foreground">Projektbudget · Planwert</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{currency(project.budget)}</dd></dl>
        <p className="text-sm leading-relaxed text-muted-foreground">Freigegebene Einkaufsbelege und Arbeitszeiten sind getrennte Ist-Nachweise. Das Budget ist kein Kosten- oder Gewinnnachweis.</p>
        <Button type="button" className="min-h-11 whitespace-normal" onClick={onCosts}>Nachkalkulation öffnen</Button>
      </section> : null}
    </div>
  </section>;
}
