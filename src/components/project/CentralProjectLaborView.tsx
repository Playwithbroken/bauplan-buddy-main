import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/services/apiClient';
import { useAuth } from '@/contexts/AuthContext';
import { DialogAccountProvider } from '@/contexts/DialogAccountContext';
import { useScopedFormDraft } from '@/hooks/useScopedFormDraft';
import { FormDraftNotice } from '@/components/ui/form-draft-notice';
import { useDialogSafety } from '@/components/ui/dialog-safety';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { ProjectOfferLaborComparison } from './ProjectOfferLaborComparison';
import { PositionExperienceReviewDialog } from './PositionExperienceReviewDialog';
import { getProjectTasks, type CentralTask } from '@/services/api/projectTasks.api';
import { getProjectLaborReport, getLaborPeople, createLaborEntry, approveLaborEntry, cancelLaborEntry, assignLaborOfferPosition,
  type LaborPerson, type ProjectLaborEntry, type ProjectLaborReport } from '@/services/api/projectLabor.api';

const eur = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const duration = (minutes: number) => `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
type Props = { projectId: string; organizationId: string; onSaved?: (projectId: string) => void };
export default function CentralProjectLaborView(props: Props) {
  const { user, isAuthenticated, isLoading } = useAuth();
  if (!isAuthenticated || isLoading || !user?.id || user.organizationId !== props.organizationId || user.status !== 'ACTIVE' || !['ADMIN', 'MANAGER'].includes(user.role)) return <p role="alert">Aktives Führungskonto der Firma für interne Arbeitskosten erforderlich.</p>;
  return <DialogAccountProvider organizationId={user.organizationId} userId={user.id}><LaborContent key={`${props.organizationId}/${user.id}/${user.role}/${props.projectId}`} {...props} /></DialogAccountProvider>;
}
function LaborContent({ projectId, organizationId, onSaved }: Props) {
  const { user } = useAuth(), { setDirty } = useDialogSafety();
  const [report, setReport] = useState<ProjectLaborReport | null>(null);
  const [people, setPeople] = useState<LaborPerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [workDate, setWorkDate] = useState(today);
  const [minuteText, setMinuteText] = useState('');
  const [taskId, setTaskId] = useState(''), [tasks, setTasks] = useState<CentralTask[]>([]), [tasksReady, setTasksReady] = useState(false);
  const [activity, setActivity] = useState('');
  const [action, setAction] = useState<{ entry: ProjectLaborEntry; kind: 'approve' | 'cancel' } | null>(null);
  const [assignment, setAssignment] = useState<ProjectLaborEntry | null>(null);
  const [positionChoice, setPositionChoice] = useState('');
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const [experience, setExperience] = useState<{positionId: string; title: string} | null>(null);
  const [rateText, setRateText] = useState('');
  const [reason, setReason] = useState('');
  const [filter, setFilter] = useState('ACTIVE');
  const [showForm, setShowForm] = useState(false);
  const request = useRef<{ payload: string; key: string } | null>(null);
  const mounted = useRef(true);
  const lock = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const draftValue = { projectId, employeeId, workDate, minuteText, activity, taskId, request: request.current };
  const draft = useScopedFormDraft(`project-labor:${projectId}:${user.role}`, showForm, draftValue, value => {
    if (!value || typeof value !== 'object') return false;
    const saved = value as typeof draftValue;
    if (saved.projectId !== projectId || typeof saved.employeeId !== 'string' || saved.employeeId.length > 128 || typeof saved.taskId !== 'string' || saved.taskId.length > 128
      || typeof saved.workDate !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(saved.workDate) || typeof saved.minuteText !== 'string' || saved.minuteText.length > 4 || typeof saved.activity !== 'string' || saved.activity.length > 500
      || (saved.request !== null && (!saved.request || typeof saved.request.key !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(saved.request.key) || typeof saved.request.payload !== 'string' || saved.request.payload.length > 2000))) return false;
    request.current = saved.request;
    setEmployeeId(saved.employeeId); setTaskId(saved.taskId); setWorkDate(saved.workDate); setMinuteText(saved.minuteText); setActivity(saved.activity); return true;
  });
  useEffect(() => { setDirty((showForm && draft.dirty) || !!(action && (rateText || reason))); return () => setDirty(false); }, [showForm, draft.dirty, action, rateText, reason, setDirty]);
  const load = useCallback(async () => {
    controller.current?.abort(); const next = new AbortController(); controller.current = next;
    setLoading(true); setReport(null); setPeople([]); setTasks([]); setTasksReady(false); setError('');
    try {
      const [data, members, planning] = await Promise.all([getProjectLaborReport(projectId, organizationId, { signal: next.signal }), getLaborPeople(projectId, { signal: next.signal }), getProjectTasks(projectId, { signal: next.signal }).catch(() => null)]);
      if (!next.signal.aborted && mounted.current) {
        setReport(data); setPeople(members);
        if (planning?.organizationId === organizationId && planning.projectId === projectId && planning.viewerId === user.id && planning.scope === 'PROJECT') { setTasks(planning.tasks); setTasksReady(true); }
      }
    } catch {
      if (!next.signal.aborted && mounted.current) setError('Zentrale Arbeitszeiten konnten nicht geladen werden. Es werden keine lokalen Ersatzwerte angezeigt.');
    } finally { if (!next.signal.aborted && mounted.current) setLoading(false); }
  }, [organizationId, projectId, user.id]);
  useEffect(() => { mounted.current = true; void load(); return () => { mounted.current = false; controller.current?.abort(); }; }, [load]);
  const run = async (operation: () => Promise<unknown>, success: string, reset: () => void, conflict?: string) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true); setError(''); setNotice('');
    try {
      await operation();
      if (!mounted.current) return;
      onSaved?.(projectId);
      reset(); setNotice(success); await load();
    } catch (err) {
      if (mounted.current) setError(err instanceof ApiError && err.statusCode === 409
        ? conflict ?? 'Buchungskonflikt: Tageslimit, doppelte Übermittlung oder veralteter Stand. Bitte aktualisieren und prüfen.'
        : 'Aktion nicht bestätigt. Bitte Eingaben und Verbindung prüfen; nicht als gespeichert behandeln.');
    } finally { if (mounted.current) { lock.current = false; setBusy(false); } }
  };
  const validTask = !taskId || (tasksReady && tasks.some(task => task.id === taskId && task.status !== 'CANCELLED'));
  const submit = () => {
    if (lock.current || !validTask || !people.some(person => person.id === employeeId) || !/^\d{1,4}$/.test(minuteText) || Number(minuteText) < 1 || Number(minuteText) > 1440 || !activity.trim()) return;
    const body = { employeeId, taskId: taskId || null, workDate, minutes: Number(minuteText), activity: activity.trim() };
    const payload = JSON.stringify(body);
    if (request.current?.payload !== payload) request.current = { payload, key: crypto.randomUUID() };
    void run(() => createLaborEntry(projectId, { ...body, requestKey: request.current!.key }), 'Arbeitszeit zentral erfasst. Die Kostenbewertung erfolgt erst nach Freigabe.',
      () => { draft.clear({ ...draftValue, activity: '', minuteText: '', taskId: '', request: null }); setActivity(''); setMinuteText(''); setTaskId(''); setShowForm(false); request.current = null; });
  };
  const normalizedRate = rateText.trim().replace(',', '.');
  const validRate = /^(0|[1-9]\d{0,3})(\.\d{1,2})?$/.test(normalizedRate) && Number(normalizedRate) > 0 && Number(normalizedRate) <= 1000;
  const validMinutes = /^\d{1,4}$/.test(minuteText) && Number(minuteText) > 0 && Number(minuteText) <= 1440;
  const entries = report?.entries.filter(entry => filter === 'ALL' || (filter === 'ACTIVE' ? entry.status !== 'CANCELLED' : entry.status === filter)) ?? [];
  const offer = report?.offer;
  const positions = new Map(offer?.positions.map(position => [position.positionId, position]));
  const assignmentChanged = assignment && (assignment.quoteItemId ?? '') !== positionChoice && (!positionChoice || positions.has(positionChoice));
  return <section className="dialog-container min-w-0 space-y-4" aria-label="Zentrale Projekt-Arbeitszeiten">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-base font-semibold">Arbeitszeiten · interne Kosten</h3><div className="flex flex-wrap gap-2">
      {report && <Button size="sm" disabled={busy || !!action} aria-expanded={showForm} onClick={() => { if (showForm && draft.dirty && !confirm('Erfassung schließen? Der Zwischenentwurf bleibt in dieser Sitzung erhalten.')) return; setShowForm(!showForm); }}>{showForm ? 'Erfassung schließen' : 'Arbeitszeit erfassen'}</Button>}
      <Button variant="outline" size="sm" disabled={loading || busy} onClick={() => { setAction(null); void load(); }}>Arbeitszeiten aktualisieren</Button></div></div>
    <p className="text-sm text-muted-foreground">Freigegebene Projektstunden mit bestätigten internen Kostensätzen – getrennt von offenen Zeiten und Verkaufspreisen.</p>
    {notice && <p role="status" className="rounded-md border bg-muted/20 p-3 text-sm">{notice}</p>}
    {error && !assignment && <div role="alert" className="rounded-md border border-destructive/40 p-3 text-sm"><p>{error}</p>{!report && !loading && <Button className="mt-2" variant="outline" onClick={() => void load()}>Arbeitszeiten erneut laden</Button>}</div>}
    {loading && <p role="status" className="text-sm text-muted-foreground">Zentrale Arbeitszeiten werden geladen …</p>}
    {report && <>
      <div className="grid gap-3 dialog-sm:grid-cols-3">
        <Metric label="Freigegebene Ist-Zeit" value={duration(report.approvedMinutes)} />
        <Metric label="Freigegebene interne Kosten" value={eur.format(Number(report.approvedLaborCost))} />
        <Metric label="Offen · noch nicht bewertet" value={duration(report.pendingMinutes)} />
      </div>
      {offer && <ProjectOfferLaborComparison offer={offer} entries={report.entries} duration={duration} open={comparisonOpen}
        onOpenChange={setComparisonOpen} onReview={setExperience} />}
      {experience && <PositionExperienceReviewDialog projectId={projectId} organizationId={organizationId}
        positionId={experience.positionId} title={experience.title} onClose={() => setExperience(null)} />}
      {assignment && offer && <DocumentDialog open dirty={Boolean(assignmentChanged)} busy={busy} width="max-w-xl"
        title="Arbeitszeit einer Angebotsposition zuordnen" description={`${assignment.employeeName} · ${assignment.workDate} · ${duration(assignment.minutes)}`}
        onOpenChange={open => { if (!open && !busy) { setAssignment(null); setError(''); } }} cancelLabel="Schließen"
        footer={<Button type="button" disabled={busy || !assignmentChanged || !offer.canAssign} onClick={() => void run(
          () => assignLaborOfferPosition(projectId, assignment, positionChoice || null),
          positionChoice ? 'Arbeitszeit der Angebotsposition zugeordnet.' : 'Zuordnung der Arbeitszeit entfernt.',
          () => { setAssignment(null); setComparisonOpen(true); },
          'Die Buchung oder Angebotsposition hat sich geändert. Bitte schließen und die Arbeitszeiten aktualisieren.',
        )}>Zuordnung speichern</Button>}>
        <div className="space-y-3 text-sm [overflow-wrap:anywhere]">
          {error && <p role="alert" className="text-destructive">{error}</p>}
          <p>{assignment.activity}</p>
          <label className="grid min-w-0 gap-1">
            Angebotsposition
            <select className="h-10 w-full min-w-0 rounded-md border bg-background px-2" disabled={busy}
              value={positionChoice} onChange={event => setPositionChoice(event.target.value)}>
              <option value="">Ohne Angebotsposition</option>
              {positionChoice && !positions.has(positionChoice) && <option value={positionChoice}>Bisherige Position nicht verfügbar</option>}
              {offer.positions.map(row => <option key={row.positionId} value={row.positionId}>{row.position} · {row.title}</option>)}
            </select>
          </label>
          <p className="text-muted-foreground">Die ganze Buchung wird genau einer Position zugeordnet. Dauer und bestätigte Kosten bleiben erhalten.</p>
        </div>
      </DocumentDialog>}
      {showForm && <form className="space-y-3 rounded-md border p-3" onSubmit={event => { event.preventDefault(); submit(); }}>
        <h4 className="text-base font-medium">Arbeitszeit erfassen</h4>
        <FormDraftNotice draft={draft} />
        <fieldset disabled={busy} className="grid min-w-0 gap-3 dialog-sm:grid-cols-2">
          <label className="min-w-0 space-y-1 text-sm">Mitarbeiter<select aria-label="Mitarbeiter für zentrale Arbeitszeit" className="h-10 w-full min-w-0 rounded-md border bg-background px-2" value={employeeId} onChange={event => setEmployeeId(event.target.value)} required><option value="">Mitarbeiter wählen</option>{people.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
          <label className="space-y-1 text-sm">Leistungsdatum<Input aria-label="Leistungsdatum der zentralen Arbeitszeit" type="date" value={workDate} max={today()} onChange={event => setWorkDate(event.target.value)} required /></label>
          <label className="space-y-1 text-sm dialog-sm:col-span-2">Aufgabenbezug · optional<select aria-label="Aufgabe der zentralen Arbeitszeit" className="h-10 w-full min-w-0 rounded-md border bg-background px-2" value={taskId} disabled={!tasksReady} onChange={event => setTaskId(event.target.value)}><option value="">Nur Projekt · keiner Aufgabe zugeordnet</option>{tasks.filter(task => task.status !== 'CANCELLED').map(task => <option key={task.id} value={task.id}>{task.title}{task.status === 'DONE' ? ' · erledigt, Nachtrag möglich' : ''}</option>)}{taskId && !tasks.some(task => task.id === taskId && task.status !== 'CANCELLED') && <option value={taskId}>Bisherige Auswahl · nicht mehr verfügbar</option>}</select><span className="text-xs text-muted-foreground">{tasksReady ? 'Bewusst auswählen. Bezug bleibt auch bei Freigabe/Storno erhalten; Korrektur durch Storno und Neuerfassung.' : 'Aufgabenliste nicht verfügbar. Nur ohne Aufgabenbezug erfassen oder aktualisieren; keine automatische Zuordnung.'}</span></label>
          <label className="space-y-1 text-sm">Dauer in Minuten<Input aria-label="Dauer in Minuten" type="number" min="1" max="1440" step="1" value={minuteText} onChange={event => setMinuteText(event.target.value)} required /><span className="text-xs text-muted-foreground">{validMinutes ? duration(Number(minuteText)) : 'Ganze Minuten von 1 bis 1440'}</span></label>
          <label className="space-y-1 text-sm">Tätigkeit<Input aria-label="Tätigkeit der zentralen Arbeitszeit" value={activity} maxLength={500} onChange={event => setActivity(event.target.value)} placeholder="z. B. Geländer montiert" /></label>
        </fieldset>
        <p className="text-xs text-muted-foreground">Maximal 24 Stunden je Mitarbeiter und Tag, über alle Projekte zusammen. Das ist eine Plausibilitätsgrenze, keine arbeitsrechtliche Freigabe.</p>
        {taskId && validTask && <p className="text-xs text-muted-foreground">Beim Speichern übernimmt die Buchung den Bauabschnitt der Aufgabe.</p>}
        {!validTask && <p role="alert">Ausgewählte Aufgabe ist nicht verfügbar. Auswahl prüfen oder bewusst nur dem Projekt zuordnen.</p>}
        {!tasksReady && taskId && <Button type="button" variant="outline" disabled={busy} onClick={() => setTaskId('')}>Aufgabenbezug bewusst entfernen</Button>}
        <Button type="submit" disabled={busy || !employeeId || !workDate || !validMinutes || !activity.trim() || !validTask}>Arbeitszeit speichern</Button>
      </form>}
      {action && <div className="space-y-3 rounded-md border bg-muted/20 p-3" aria-label="Arbeitszeit prüfen">
        <h4 className="text-base font-medium">{action.kind === 'approve' ? 'Interne Kosten freigeben' : 'Buchung stornieren'}</h4>
        <p className="break-words text-sm">{action.entry.employeeName} · {action.entry.workDate} · {duration(action.entry.minutes)} · {action.entry.activity}</p>
        {action.kind === 'approve' ? <><label className="block space-y-1 text-sm">Interner Kostensatz in EUR pro Stunde<Input autoFocus aria-label="Interner Kostensatz in EUR pro Stunde" inputMode="decimal" value={rateText} disabled={busy} onChange={event => setRateText(event.target.value)} placeholder="z. B. 35,50" /></label><p className="text-xs text-muted-foreground">Nicht der Verkaufspreis. Ohne bestätigten Satz keine Freigabe. Der gespeicherte Satz bleibt für diesen Eintrag unverändert.</p></>
          : <label className="block space-y-1 text-sm">Stornogrund<Input autoFocus aria-label="Stornogrund der Arbeitszeit" maxLength={500} value={reason} disabled={busy} onChange={event => setReason(event.target.value)} /></label>}
        <div className="flex flex-wrap gap-2"><Button disabled={busy || (action.kind === 'approve' ? !validRate : !reason.trim())} onClick={() => void run(
          () => action.kind === 'approve' ? approveLaborEntry(projectId, action.entry, Number(normalizedRate).toFixed(2)) : cancelLaborEntry(projectId, action.entry, reason.trim()),
          action.kind === 'approve' ? 'Arbeitszeit mit internem Kostensatz freigegeben.' : 'Buchung storniert. Der ursprüngliche Nachweis bleibt erhalten.', () => setAction(null))}>
          {action.kind === 'approve' ? 'Kosten verbindlich freigeben' : 'Buchung verbindlich stornieren'}</Button><Button variant="outline" disabled={busy} onClick={() => setAction(null)}>Prüfung abbrechen</Button></div>
      </div>}
      <label className="flex flex-wrap items-center gap-2 text-sm">Buchungen<select data-autosave-ignore aria-label="Arbeitszeiten filtern" className="h-9 rounded-md border bg-background px-2" value={filter} onChange={event => setFilter(event.target.value)}><option value="ACTIVE">Aktive Buchungen</option><option value="PENDING">Offene Freigaben</option><option value="APPROVED">Freigegeben</option><option value="ALL">Alle · einschließlich Storno</option></select></label>
      <div className="max-w-full overflow-x-auto rounded-md border"><table className="w-full min-w-[820px] text-sm" aria-label="Zentrale Arbeitszeitbuchungen"><thead className="bg-muted/30 text-left"><tr>{['Datum / Mitarbeiter', 'Tätigkeit', 'Dauer', 'Status', 'Interner Satz', 'Kosten', 'Prüfung'].map(label => <th className="p-3" key={label}>{label}</th>)}</tr></thead>
        <tbody>{entries.map(entry => {
          const assigned = positions.get(entry.quoteItemId ?? '');
          return <tr className="border-t" key={entry.id}>
            <td className="p-3"><span className="block">{entry.workDate}</span><span className="block max-w-48 break-words text-muted-foreground">{entry.employeeName}</span></td>
            <td className="max-w-64 break-words p-3">
              {entry.activity}
              <span className="block text-xs text-muted-foreground">{entry.taskId ? `Aufgabe: ${tasks.find(task => task.id === entry.taskId)?.title ?? 'Bezug gespeichert · Aufgabenliste aktualisieren'}` : 'Nur Projekt · ohne Aufgabenbezug'}</span>
              {entry.cancellationReason && <span className="block text-muted-foreground">Storno: {entry.cancellationReason}</span>}
              {assigned && <span className="block text-xs text-muted-foreground">Position {assigned.position} · {assigned.title}</span>}
              {entry.status === 'APPROVED' && offer?.canAssign && <Button type="button" size="sm" variant="link"
                className="h-auto min-h-9 whitespace-normal px-0 text-left" disabled={busy || showForm || !!action} onClick={() => {
                  setError(''); setPositionChoice(entry.quoteItemId ?? ''); setAssignment(entry);
                }}>{assigned ? 'Position ändern' : 'Position zuordnen'}</Button>}
            </td>
            <td className="whitespace-nowrap p-3">{duration(entry.minutes)}</td>
            <td className="p-3">{entry.status === 'PENDING' ? 'Offen' : entry.status === 'APPROVED' ? 'Freigegeben' : 'Storniert'}</td>
            <td className="whitespace-nowrap p-3">{entry.hourlyCostRate === null ? 'Nicht bewertet' : `${eur.format(Number(entry.hourlyCostRate))}/h`}</td>
            <td className="whitespace-nowrap p-3">{entry.laborCost === null ? 'Nicht bewertet' : eur.format(Number(entry.laborCost))}</td>
            <td className="p-3"><div className="flex gap-2">
              {entry.status === 'PENDING' && <Button size="sm" variant="outline" disabled={busy || showForm} aria-label={`Arbeitszeit ${entry.id} freigeben`}
                onClick={() => { setAction({ entry, kind: 'approve' }); setRateText(''); setReason(''); }}>Freigeben</Button>}
              {entry.status !== 'CANCELLED' && <Button size="sm" variant="ghost" disabled={busy || showForm} aria-label={`Arbeitszeit ${entry.id} stornieren`}
                onClick={() => { setAction({ entry, kind: 'cancel' }); setReason(''); setRateText(''); }}>Storno</Button>}
            </div></td>
          </tr>;
        })}</tbody></table>
        {!entries.length && <p className="p-3 text-sm text-muted-foreground">Keine Buchungen für diese Auswahl.</p>}</div>
      <p className="text-xs text-muted-foreground">Nur freigegebene, nicht stornierte Einträge sind Ist-Kosten. Offene Zeiten haben keine Kostenbewertung, nicht 0 Euro. Stand: {new Date(report.generatedAt).toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })}.</p>
      <details className="rounded-md border p-3 text-sm"><summary className="cursor-pointer font-medium">Grundlage und Grenzen</summary><p className="mt-2 text-muted-foreground">Projektbezogene Kostenerfassung, keine Lohnabrechnung oder gesetzliche Arbeitszeiterfassung. Interne Sätze werden ausdrücklich bei der Freigabe bestätigt und unveränderlich gespeichert. Arbeitszettel und lokale Planungsstunden werden nicht automatisch übernommen.</p></details>
      <p className="text-sm text-muted-foreground">Einkaufsbelege und zusätzliche direkte Kosten finden Sie in den Reitern „Einkauf“ und „Manuelle Kosten“. Lagerverbrauch und Gutschriften sind weitere Quellen für eine vollständige Projektbewertung.</p>
    </>}
  </section>;
}
function Metric({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 rounded-md border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 break-words text-xl font-semibold">{value}</p></div>;
}
