import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { projectKeys } from '@/hooks/api/useProjects';
import { getProjectHours, isProjectHoursReport } from '@/services/api/projectHours.api';
import { formatPlanMinutes } from '@/services/api/projectCapacity.api';
import { Button } from '@/components/ui/button';
import CentralTaskHours from './CentralTaskHours';

export default function CentralProjectHours({ projectId }: { projectId: string }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const ready = !!(isAuthenticated && !isLoading && user?.id && user.organizationId && user.status === 'ACTIVE' && ['ADMIN', 'MANAGER', 'USER'].includes(user.role));
  if (!ready) return <p role="alert">Aktive Firmenanmeldung für den Stundenvergleich erforderlich.</p>;
  const account = JSON.stringify([user.organizationId, user.id, user.role]);
  return <HoursContent key={`${account}/${projectId}`} projectId={projectId} organizationId={user.organizationId} viewerId={user.id} scope={user.role === 'USER' ? 'SELF' : 'PROJECT'} account={account} />;
}
function HoursContent({ projectId, organizationId, viewerId, scope, account }: { projectId: string; organizationId: string; viewerId: string; scope: 'PROJECT' | 'SELF'; account: string }) {
  const query = useQuery({ queryKey: projectKeys.hours(projectId, account), queryFn: ({ signal }) => getProjectHours(projectId, organizationId, viewerId, scope, { signal }), retry: false });
  const report = isProjectHoursReport(query.data, projectId, organizationId, viewerId, scope) ? query.data : null;
  const comparison = report?.comparison, budget = report?.plan.budgetMinutes;
  return <section aria-label="Zentraler Plan-Ist-Stundenvergleich" className="dialog-container space-y-3 rounded-md border p-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-medium">Stundenbudget und Ist-Zeit</h4><Button size="sm" variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>Stundenvergleich aktualisieren</Button></div>
    <p className="text-sm text-muted-foreground">Gesamtes aktuelles Aufgabenbudget, auch für zukünftige und erledigte Aufgaben, gegen freigegebene Projektzeiten bis zum Stichtag. Kein Soll bis heute, keine Restaufwandsschätzung und kein gemessener Baufortschritt. Zeiten werden keiner einzelnen Aufgabe automatisch zugeordnet.</p>
    {query.isLoading && <p role="status">Zentraler Stundenvergleich wird geladen …</p>}
    {!query.isLoading && !report && <p role="alert">Stundenvergleich nicht verfügbar. Keine lokalen Ersatzwerte oder angenommenen Nullstunden.</p>}
    {report && <>
      {query.error && <p role="alert">Zuletzt geladener Stundenvergleich, nicht aktualisiert. Vor Entscheidungen aktuellen Stand erneut laden.</p>}
      <p className="text-sm">{scope === 'SELF' ? 'Nur Ihre aktuell zugewiesenen Aufgaben und Ihre eigenen Projektzeiten. Wechsel der Zuständigkeit verändert diesen Plananteil.' : 'Projektgesamtwerte · keine Zuordnung nach Mitarbeiter oder Einzelaufgabe.'} Stichtag: {report.asOfDate}.</p>
      <dl className="grid gap-3 dialog-sm:grid-cols-2 dialog-xl:grid-cols-4">
        <Metric label="Vollständiges Aufgabenbudget" value={formatPlanMinutes(report.plan.budgetMinutes)} />
        <Metric label="Freigegebene Ist-Zeit" value={formatPlanMinutes(report.actual.approved.minutes)} />
        <Metric label="Offene Zeit · separat" value={formatPlanMinutes(report.actual.pending.minutes)} />
        <Metric label="Bestätigte Budgetüberschreitung" value={budget === null || budget === undefined ? 'Nicht berechenbar' : formatPlanMinutes(Math.max(0, comparison!.deltaMinutes!))} />
      </dl>
      {budget === null ? <p className="text-sm text-amber-700 dark:text-amber-400">Stundenbudget unvollständig: {report.plan.missingTasks} von {report.plan.taskCount} Aufgabe(n) ohne Planstunden. Bekannte Teilplanung: {formatPlanMinutes(report.plan.knownMinutes)}. Ohne vollständigen Plan kein Budgetverbrauch oder Restbudget.{report.plan.taskCount === 0 ? ' Noch keine nicht stornierten Aufgaben in dieser Sicht.' : ''}</p>
        : <p className="text-sm">Rechnerisch unverbrauchtes Gesamtbudget: {formatPlanMinutes(comparison!.remainingMinutes)}. {comparison!.consumedBasisPoints === null ? 'Bei ausdrücklich 0:00 h Budget ist kein Prozentwert definiert.' : `Freigegebener Budgetverbrauch: ${new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 }).format(comparison!.consumedBasisPoints / 100)} %.`} Das ist kein verbleibender Arbeitsaufwand.</p>}
      <p className="text-xs text-muted-foreground">{report.actual.approved.entries} freigegebene · {report.actual.pending.entries} offene · {report.actual.cancelled.entries} stornierte Zeitbuchung(en). Stornierte Zeiten und {report.plan.cancelledTasks} stornierte Aufgabe(n) sind ausgeschlossen. Offene Zeiten werden nicht still zur freigegebenen Ist-Zeit addiert. Nicht erfasste Arbeit bleibt unbekannt.</p>
      <details className="rounded-md border p-3 text-sm"><summary className="cursor-pointer font-medium">Monatliche Zeitnachweise</summary>
        <p className="my-2 text-muted-foreground">Nach Leistungsmonat, nicht Buchungsdatum. Keine Monats-Sollwerte, Kosten oder BWA. Die aktuelle Freigabe bestimmt den Status; dies ist kein historischer Monatsabschluss.</p>
        {report.months.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">Freigegebene und offene Projektzeiten nach Leistungsmonat</caption><thead><tr><th className="py-2 pr-3">Monat</th><th className="py-2 pr-3">Freigegeben</th><th className="py-2">Offen</th></tr></thead><tbody>{report.months.map(row => <tr className="border-t" key={row.month}><td className="whitespace-nowrap py-2 pr-3">{row.month}</td><td className="whitespace-nowrap pr-3">{formatPlanMinutes(row.approvedMinutes)}</td><td className="whitespace-nowrap">{formatPlanMinutes(row.pendingMinutes)}</td></tr>)}</tbody></table></div>
          : <p>Keine freigegebenen oder offenen Zeitbuchungen in dieser Sicht.</p>}
      </details>
      <p className="text-xs text-muted-foreground">Geladener Stand: {new Date(report.generatedAt).toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })}. Das Budget ist die aktuelle Aufgabenplanung, kein eingefrorener Angebotsstand. Eine Budgetänderung kann die Abweichung verändern, ohne dass Ist-Zeit geändert wurde.</p>
    </>}
    <CentralTaskHours projectId={projectId} />
  </section>;
}
function Metric({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 rounded-md border p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words text-lg font-semibold">{value}</dd></div>;
}
