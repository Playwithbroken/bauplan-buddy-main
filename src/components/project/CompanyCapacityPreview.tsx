import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { capacityGroups, capacityHorizons, getCapacityPreview, type CapacityGroup, type CapacityHorizon } from '@/services/api/companyPlanning.api';
import { isoWeek } from '@/services/api/companyWeekPlan.api';
import { formatPlanMinutes } from '@/services/api/projectCapacity.api';
import { calendarAdvance } from '@/services/api/projectTasks.api';
import { defaultOfferTeams, defaultPlanningTeams, offerAreas, type OfferArea } from '@/services/api/companyPlanningTeams.api';

const dateLabel = new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeZone: 'UTC' });

export default function CompanyCapacityPreview({ organizationId, viewerId, start, horizon, group, onHorizonChange, onGroupChange, onOpenWeek }: {
  organizationId: string; viewerId: string; start: string; horizon: CapacityHorizon; group: CapacityGroup;
  onHorizonChange: (horizon: CapacityHorizon) => void; onGroupChange: (group: CapacityGroup) => void;
  onOpenWeek: (start: string, group: CapacityGroup) => void;
}) {
  const validStart = !!calendarAdvance(start, horizon * 7 - 1);
  const report = useQuery({ queryKey: ['company-week-plan', organizationId, viewerId, 'preview', start, horizon],
    queryFn: ({ signal }) => getCapacityPreview(organizationId, viewerId, start, horizon, signal), enabled: validStart, retry: false,
    refetchOnWindowFocus: 'always', refetchInterval: 20_000, refetchIntervalInBackground: true });
  const data = report.data;
  const groups = capacityGroups(data?.teams ?? defaultPlanningTeams);
  const activeGroup = groups.find(row => row.id === group) ?? groups[0];
  const offerTeams = data?.offerTeams ?? defaultOfferTeams;
  const assignedAreas = (Object.keys(offerAreas) as OfferArea[]).filter(area => offerTeams[area] === activeGroup.id);

  return <section className="space-y-4" aria-label="Auslastungsvorschau">
    <div className="flex flex-wrap items-end gap-3">
      <label className="text-sm">Vorschauzeitraum<select className="block h-11 rounded-md border bg-background px-2" value={horizon}
        onChange={event => onHorizonChange(Number(event.target.value) as CapacityHorizon)}>
        {capacityHorizons.map(value => <option key={value} value={value}>{value} Wochen</option>)}
      </select></label>
      <label className="min-w-0 text-sm">Team in der Vorschau<select className="block h-11 max-w-full rounded-md border bg-background px-2" value={activeGroup.id}
        onChange={event => onGroupChange(event.target.value as CapacityGroup)}>
        {groups.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}
      </select></label>
      <Button type="button" variant="outline" disabled={report.isFetching || !validStart} onClick={() => void report.refetch()}>Vorschau aktualisieren</Button>
    </div>
    {!validStart ? <p role="alert">Bitte wählen Sie für diesen Vorschauzeitraum eine frühere Startwoche.</p>
      : report.isPending && <p role="status">Auslastungsvorschau wird geladen.</p>}
    {report.isError && <p role="alert">Auslastungsvorschau konnte nicht geladen werden.{data ? ' Der letzte geladene Stand wird angezeigt.' : ''}</p>}
    {data && <>
      {(data.offersWithoutPlanning > 0 || data.projectsWithoutTasks > 0 || data.confirmedWithoutProject > 0 || data.unallocatedTasks > 0) &&
        <div className="rounded-md border p-3 text-sm">
          <h2 className="font-medium">Fehlende Planungsdaten in der Firma</h2>
          <ul className="mt-1 list-inside list-disc">
            {data.projectsWithoutTasks > 0 && <li>Offene Projekte ohne Aufgaben: {data.projectsWithoutTasks}</li>}
            {data.confirmedWithoutProject > 0 && <li>Bestätigte Angebote ohne Projekt: {data.confirmedWithoutProject}</li>}
            {data.offersWithoutPlanning > 0 && <li>Offene Angebote ohne vollständige Ausführungsdaten oder Stunden: {data.offersWithoutPlanning}</li>}
            {data.unallocatedTasks > 0 && <li>Aufgaben ohne planbaren Arbeitstag: {data.unallocatedTasks}</li>}
          </ul>
        </div>}
      <p className="text-sm text-muted-foreground">Angebotsstunden stammen aus der zentralen Pipeline und werden mit der gespeicherten Auftragswahrscheinlichkeit gewichtet. Der Saldo verwendet die erfassten Stunden.</p>
      {activeGroup.id !== 'ALL' && <p className="text-sm text-muted-foreground">{assignedAreas.length
        ? `Angebotsstunden für ${activeGroup.name} aus ${assignedAreas.map(area => offerAreas[area]).join(', ')}.`
        : `${activeGroup.name} hat keinen zugeordneten Angebotsbereich.`}</p>}
      <div className="max-h-[65vh] overflow-auto rounded-md border" role="region" aria-label="Auslastung nach Kalenderwoche" tabIndex={0}>
        <table className="w-full min-w-[58rem] border-separate border-spacing-0 text-sm">
          <caption className="bg-muted px-3 py-2 text-left font-semibold">{activeGroup.name} · {horizon} Wochen</caption>
          <thead className="sticky top-0 bg-muted"><tr>
            {['Kalenderwoche', 'Verfügbar', 'Aufträge geplant', 'Angebote gewichtet', 'Rechnerischer Saldo', 'Bei Personen überplant', 'Planungshinweise'].map(label =>
              <th key={label} scope="col" className="border-b px-3 py-2 text-left">{label}</th>)}
          </tr></thead>
          <tbody>{data.weeks.map(week => {
            const { year, number } = isoWeek(week.start), row = week.rows[activeGroup.id];
            const balance = row.availableMinutes - row.fixedMinutes - row.weightedMinutes;
            return <tr key={week.start}>
              <th scope="row" className="whitespace-nowrap border-b px-3 py-2 text-left">
                <button type="button" onClick={() => onOpenWeek(week.start, activeGroup.id)}
                  aria-label={`Wochenplan für KW ${number} · ${year} öffnen`}
                  className="min-h-11 rounded text-left hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
                  <span className="underline underline-offset-2">KW {number} · {year}</span>
                  <span className="block text-xs font-normal text-muted-foreground">{dateLabel.format(new Date(week.start))} bis {dateLabel.format(new Date(week.end))}</span>
                </button>
              </th>
              <td className="border-b px-3 py-2">{formatPlanMinutes(row.availableMinutes)}{row.missingProfiles > 0 && <span className="block text-xs text-muted-foreground">Erfasste Kapazität</span>}</td>
              <td className="border-b px-3 py-2">{formatPlanMinutes(row.fixedMinutes)}</td>
              <td className="border-b px-3 py-2">{activeGroup.id === 'ALL' || assignedAreas.length ? formatPlanMinutes(row.weightedMinutes) : '—'}</td>
              <td className={`border-b px-3 py-2 font-medium ${balance < 0 ? 'text-amber-800 dark:text-amber-300' : ''}`}>{balance < 0 ? '−' : ''}{formatPlanMinutes(Math.abs(balance))}
                {balance < 0 && <span className="block text-xs font-normal">Rechnerischer Engpass</span>}
              </td>
              <td className="border-b px-3 py-2">{formatPlanMinutes(row.overloadMinutes)}</td>
              <td className="border-b px-3 py-2 text-xs">
                {row.missingProfiles > 0 && <p>Fehlende Arbeitszeitprofile: {row.missingProfiles}</p>}
                {row.missingTaskHours > 0 && <p>Aufgaben ohne Planstunden: {row.missingTaskHours}</p>}
                {week.unassignedTasks > 0 && <p>Firmenweit ohne Zuordnung: {week.unassignedTasks} · {formatPlanMinutes(week.unassignedMinutes)}</p>}
                {week.closedDays > 0 && <p>Schließtage im Kalender: {week.closedDays}</p>}
              </td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </>}
  </section>;
}
