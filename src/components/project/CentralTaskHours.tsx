import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { projectKeys } from '@/hooks/api/useProjects';
import { getTaskHours, isTaskHoursReport } from '@/services/api/taskHours.api';
import { formatPlanMinutes } from '@/services/api/projectCapacity.api';
import { Button } from '@/components/ui/button';
const statuses = { TODO: 'Offen', IN_PROGRESS: 'In Arbeit', DONE: 'Erledigt', CANCELLED: 'Storniert · Plan ausgeschlossen' };
export default function CentralTaskHours({ projectId }: { projectId: string }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  if (!isAuthenticated || isLoading || !user?.id || !user.organizationId || user.status !== 'ACTIVE' || !['ADMIN', 'MANAGER', 'USER'].includes(user.role)) return <p role="alert">Aktive Firmenanmeldung für aufgabenbezogene Zeitnachweise erforderlich.</p>;
  const account = JSON.stringify([user.organizationId, user.id, user.role]);
  return <TaskHours key={`${account}/${projectId}`} projectId={projectId} organizationId={user.organizationId} viewerId={user.id} scope={user.role === 'USER' ? 'SELF' : 'PROJECT'} account={account} />;
}
function TaskHours({ projectId, organizationId, viewerId, scope, account }: { projectId: string; organizationId: string; viewerId: string; scope: 'PROJECT' | 'SELF'; account: string }) {
  const [limit, setLimit] = useState(20);
  const query = useQuery({ queryKey: projectKeys.taskHours(projectId, account), queryFn: ({ signal }) => getTaskHours(projectId, organizationId, viewerId, scope, { signal }), retry: false });
  const report = isTaskHoursReport(query.data, projectId, organizationId, viewerId, scope) ? query.data : null;
  return <section aria-label="Aufgabenbezogene Zeitnachweise" className="dialog-container space-y-3 rounded-md border p-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-medium">Plan und Zeit je Aufgabe</h4><Button variant="outline" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>Aufgabenzeiten aktualisieren</Button></div>
    <p className="text-sm text-muted-foreground">Nur bewusst bei der Erfassung zugeordnete Zeiten. Keine automatische Zuordnung alter Buchungen. Freigegebene Zeit ist kein Baufortschritt; unverbrauchtes Budget ist keine Restaufwandsprognose.</p>
    {query.isLoading && <p role="status">Aufgabenzeiten werden geladen …</p>}
    {!query.isLoading && !report && <p role="alert">Aufgabenzeiten nicht verfügbar. Kein Nullstunden-Ersatz.</p>}
    {report && <>
      {query.error && <p role="alert">Zuletzt geladene Aufgabenzeiten, nicht aktualisiert. Vor Entscheidungen erneut laden.</p>}
      <p className="text-sm">{scope === 'SELF' ? 'Aktuell eigene Aufgaben mit ausschließlich eigenen Zeiten. Plan ist der gesamte Aufgabenplan; eigene Zeiten sind nur ein Teilnachweis, kein vollständiger Aufgaben-Ist-Vergleich. Nach Zuständigkeitswechsel bleiben frühere eigene Zeiten getrennt, ohne fremde Aufgabenkennungen oder Titel.' : 'Projektaufgaben mit allen bewusst zugeordneten Mitarbeiterzeiten.'} Stichtag {report.asOfDate}.</p>
      <dl className="grid gap-3 text-sm dialog-sm:grid-cols-2"><div><dt>Projektzeiten ohne Aufgabenbezug</dt><dd>Freigegeben {formatPlanMinutes(report.unassigned.approved.minutes)} · offen {formatPlanMinutes(report.unassigned.pending.minutes)} · storniert {formatPlanMinutes(report.unassigned.cancelled.minutes)}</dd></div>
        {scope === 'SELF' && <div><dt>Eigene Zeiten außerhalb aktueller Aufgabensicht</dt><dd>Freigegeben {formatPlanMinutes(report.outsideView.approved.minutes)} · offen {formatPlanMinutes(report.outsideView.pending.minutes)} · storniert {formatPlanMinutes(report.outsideView.cancelled.minutes)}</dd></div>}</dl>
      <details className="rounded-md border p-3"><summary className="cursor-pointer text-sm font-medium">Aufgabennachweise · {report.tasks.length}</summary>
        <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">Aktuelle Aufgabenpläne und ausdrücklich zugeordnete Zeitnachweise</caption><thead><tr>{['Aufgabe', 'Plan', 'Freigegeben', 'Offen', 'Budgetüberschreitung'].map(label => <th className="py-2 pr-3" key={label}>{label}</th>)}</tr></thead>
          <tbody>{report.tasks.slice(0, limit).map(task => <tr className="border-t" key={task.taskId}><td className="max-w-64 break-words py-3 pr-3"><span className="font-medium">{task.title}</span><span className="block text-xs text-muted-foreground">{statuses[task.status]} · {task.actual.cancelled.entries} stornierte Zeitbuchung(en)</span></td><td className="whitespace-nowrap pr-3">{task.status === 'CANCELLED' ? 'Ausgeschlossen' : formatPlanMinutes(task.plannedMinutes)}</td><td className="whitespace-nowrap pr-3">{formatPlanMinutes(task.actual.approved.minutes)}</td><td className="whitespace-nowrap pr-3">{formatPlanMinutes(task.actual.pending.minutes)}</td><td className="whitespace-nowrap">{task.comparison.deltaMinutes === null ? 'Nicht berechenbar' : formatPlanMinutes(Math.max(0, task.comparison.deltaMinutes))}</td></tr>)}</tbody></table></div>
        {!report.tasks.length && <p className="mt-2 text-sm">Keine Aufgaben in dieser Sicht.</p>}
        {report.tasks.length > limit && <Button className="mt-3" variant="outline" size="sm" onClick={() => setLimit(limit + 20)}>Weitere 20 Aufgaben anzeigen</Button>}
      </details>
      <p className="text-xs text-muted-foreground">Jede Buchung zählt genau einmal: sichtbare Aufgabe, ohne Aufgabenbezug oder außerhalb der aktuellen persönlichen Sicht. Stornierte Aufgaben haben kein aktives Planbudget, ihre nicht stornierten Zeitnachweise bleiben erhalten. Aktuelle Aufgabenpläne und Titel, kein eingefrorener Angebotsstand. Geladen {new Date(report.generatedAt).toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })}.</p>
    </>}
  </section>;
}
