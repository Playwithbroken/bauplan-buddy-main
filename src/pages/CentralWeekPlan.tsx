import { useEffect, useId, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useParams } from 'react-router-dom';
import { LayoutWithSidebar } from '@/components/LayoutWithSidebar';
import PlanWindowButton from '@/components/project/PlanWindowButton';
import CompanyCapacityPreview from '@/components/project/CompanyCapacityPreview';
import CompanyPlanningCalendar from '@/components/project/CompanyPlanningCalendar';
import { CompanyPlanningTeams } from '@/components/project/CompanyPlanningTeams';
import { WeekPlanConflicts } from '@/components/project/WeekPlanConflicts';
import { PlanLayoutSettings } from '@/components/project/PlanLayoutSettings';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { getCompanyWeekPlan, isoWeek, removePlanningAbsence, shiftWeek, weekMonday, writePlanningAbsence, writePlanningTeam, type AbsenceKind, type PlanningTeam, type WeekRow } from '@/services/api/companyWeekPlan.api';
import { formatPlanMinutes } from '@/services/api/projectCapacity.api';
import { calendarAdvance, taskDate } from '@/services/api/projectTasks.api';
import { useInvalidateProjectCapacity } from '@/hooks/api/useProjects';
import { usePlanLayout } from '@/hooks/usePlanLayout';
import type { CapacityGroup, CapacityHorizon } from '@/services/api/companyPlanning.api';
import { defaultPlanningTeams } from '@/services/api/companyPlanningTeams.api';
import { discardWeekPlanSnapshot, readWeekPlanReturn, readWeekPlanSnapshot, type WeekPlanReturn, type WeekPlanView } from '@/domain/weekPlanNavigation';

const germanDay = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' });
const absenceLabel: Record<AbsenceKind, string> = { VACATION: 'Urlaub', SICKNESS: 'Krank' };
const berlinToday = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const views = { week: 'Wochenplan', preview: 'Auslastungsvorschau', calendar: 'Firmenkalender', teams: 'Firmenteams' } as const;
type View = WeekPlanView;
const columnWidths = { compact: { person: 144, day: 112 }, standard: { person: 176, day: 130 }, wide: { person: 224, day: 176 } } as const;

export default function CentralWeekPlan({ separateWindow = false }: { separateWindow?: boolean }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const { start } = useParams();
  const { state, search } = useLocation();
  if (isLoading) return <p role="status" className="p-4">Wochenplan wird geladen.</p>;
  if (!isAuthenticated || !user?.organizationId || user.status !== 'ACTIVE' || !['ADMIN', 'MANAGER'].includes(user.role)) {
    return <p role="alert" className="p-4">Der Wochenplan ist für dieses Konto nicht verfügbar.</p>;
  }
  const previous = readWeekPlanReturn(state, user.organizationId, user.id);
  const restored = previous?.separateWindow === separateWindow ? previous : null;
  const tokens = separateWindow ? new URLSearchParams(search).getAll('view') : [];
  const token = tokens.length === 1 ? tokens[0] : null;
  const content = <WeekPlan key={JSON.stringify([user.organizationId, user.id, user.role, start, token])} organizationId={user.organizationId} viewerId={user.id}
    initialStart={restored?.start ?? (start && weekMonday(start) === start ? start : undefined)} restored={restored} separateWindow={separateWindow} token={token} />;
  return separateWindow ? content : <LayoutWithSidebar breadcrumbItems={[{ label: 'Wochenplan' }]}>{content}</LayoutWithSidebar>;
}

function WeekPlan({ organizationId, viewerId, initialStart, restored, separateWindow, token }: {
  organizationId: string; viewerId: string; initialStart?: string; restored: WeekPlanReturn | null; separateWindow: boolean; token: string | null;
}) {
  const layout = usePlanLayout('week', organizationId, viewerId);
  const columns = columnWidths[layout.layout.width];
  const personWidth = `min(42vw, ${columns.person}px)`;
  const [snapshot] = useState(() => restored ? null : readWeekPlanSnapshot(token, organizationId, viewerId, initialStart));
  const initial = restored ?? snapshot;
  useEffect(() => { if (snapshot && token) discardWeekPlanSnapshot(token); }, [snapshot, token]);
  const [start, setStart] = useState(() => initialStart ?? weekMonday(berlinToday())!);
  const [view, setView] = useState<View>(snapshot?.view ?? 'week');
  const [openedTeams, setOpenedTeams] = useState(snapshot?.view === 'teams');
  const [horizon, setHorizon] = useState<CapacityHorizon>(initial?.horizon ?? 4);
  const [previewGroup, setPreviewGroup] = useState<CapacityGroup>(initial?.previewGroup ?? 'ALL');
  const [previewOrigin, setPreviewOrigin] = useState(initial?.previewOrigin ?? null);
  const [filter, setFilter] = useState(initial?.search ?? '');
  const [projectId, setProjectId] = useState(initial?.projectId ?? '');
  const [teamFilter, setTeamFilter] = useState<WeekPlanReturn['team']>(initial?.team ?? '');
  const [teamEdit, setTeamEdit] = useState<{ userId: string; previousTeam: PlanningTeam | null; team: PlanningTeam | null } | null>(null);
  const [absence, setAbsence] = useState<{ userId: string; kind: AbsenceKind; start: string; end: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const pending = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusWeek = useRef(false);
  const cellPrefix = useId();
  const focusOnReturn = useRef(restored);
  const [targetCell, setTargetCell] = useState('');
  const queryClient = useQueryClient();
  const invalidateCapacity = useInvalidateProjectCapacity();
  const result = useQuery({ queryKey: ['company-week-plan', organizationId, viewerId, start],
    queryFn: ({ signal }) => getCompanyWeekPlan(organizationId, viewerId, start, signal), retry: false, enabled: view === 'week',
    refetchOnWindowFocus: 'always', refetchInterval: 20_000, refetchIntervalInBackground: true });
  const week = isoWeek(start);
  useEffect(() => {
    if (view === 'week' && focusWeek.current) {
      focusWeek.current = false;
      heading.current?.focus();
    }
  }, [view]);
  useEffect(() => {
    const returning = focusOnReturn.current;
    if (view !== 'week' || (!targetCell && (!returning || (!result.data && !result.isError)))) return;
    focusOnReturn.current = null;
    const id = targetCell || (returning && returning.start === start ? `${cellPrefix}-${returning.personId}-${returning.date}` : '');
    const cell = document.getElementById(id);
    (cell ?? heading.current)?.focus({ preventScroll: Boolean(cell) });
    cell?.scrollIntoView?.({ block: 'nearest', inline: 'end' });
    setTargetCell('');
  }, [cellPrefix, result.data, result.isError, start, targetCell, view]);
  useEffect(() => {
    if (!separateWindow) return;
    const previous = document.title;
    document.title = view === 'calendar' || view === 'teams' ? `${views[view]} | Bauplan Buddy` : `${views[view]} · KW ${week.number} | Bauplan Buddy`;
    return () => { document.title = previous; };
  }, [separateWindow, view, week.number]);

  const plan = result.data;
  const teams = plan?.teams ?? defaultPlanningTeams;
  const teamNames = new Map(teams.map(team => [team.id, team.name]));
  const teamOptions = teams.map(team => <option key={team.id} value={team.id}>{team.name}</option>);
  const displayTeam = teamFilter === 'NONE' || teamNames.has(teamFilter) ? teamFilter : '';
  const closedByDate = new Map(plan?.closedDays?.map(day => [day.date, day.labels]));
  const list = plan ? [...plan.rows, ...(plan.unassigned ? [plan.unassigned] : [])] : [];
  const projects = new Map(list.flatMap(row => row.daily.flatMap(day => day.tasks.map(task => [task.projectId, task.project] as const))));
  const activeProjectId = projects.has(projectId) ? projectId : '';
  const visible = list.filter(row => (!row.id || !displayTeam || row.team === (displayTeam === 'NONE' ? null : displayTeam))
    && row.name.toLocaleLowerCase('de-DE').includes(filter.trim().toLocaleLowerCase('de-DE')));
  const previous = shiftWeek(start, -1), next = shiftWeek(start, 1);
  const returnPlan: Omit<WeekPlanReturn, 'personId' | 'date'> = {
    organizationId, viewerId, separateWindow, start, team: displayTeam, projectId: activeProjectId, search: filter,
    horizon, previewGroup, previewOrigin,
  };
  function changeView(nextView: View) {
    if (nextView === 'teams') setOpenedTeams(true);
    if (nextView === 'preview' && previewOrigin) {
      setStart(previewOrigin);
      setPreviewOrigin(null);
    }
    setView(nextView);
  }
  function openPreviewWeek(value: string, group: CapacityGroup) {
    setPreviewOrigin(start);
    setStart(value);
    setTeamFilter(group === 'ALL' ? '' : group === 'NO_TEAM' ? 'NONE' : group);
    setFilter('');
    setProjectId('');
    focusWeek.current = true;
    setView('week');
  }
  function showConflictDay(personId: string, date: string) {
    setProjectId('');
    setTargetCell(`${cellPrefix}-${personId}-${date}`);
  }
  async function savePlanChange(action: () => Promise<void>, success: string, error: string, onSaved: () => void) {
    if (pending.current || result.isError) return;
    pending.current = true;
    setSaving(true);
    setNotice('');
    try {
      await action();
      onSaved();
      setNotice(success);
      await queryClient.invalidateQueries({ queryKey: ['company-week-plan', organizationId, viewerId] });
    } catch {
      setNotice(error);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }
  function changeAbsence(action: () => Promise<void>, success: string) {
    return savePlanChange(action, success, 'Änderung konnte nicht bestätigt werden. Bitte den Wochenplan neu laden und überschneidende Einträge prüfen.', () => {
      setAbsence(null);
      invalidateCapacity();
    });
  }

  return <main className="min-w-0 space-y-4 bg-background px-3 py-4 text-foreground sm:px-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold">{views[view]}</h1>
      {!separateWindow && <PlanWindowButton route={`/week-plan/window/${start}`} title="Wochenplan"
        weekPlan={{ organizationId, viewerId, view, start, team: teamFilter, projectId, search: filter, horizon, previewGroup, previewOrigin }} />}
    </div>
    <nav aria-label="Planungsansicht" className="flex flex-wrap gap-2">
      {(Object.entries(views) as [View, string][]).map(([key, label]) => <Button key={key} type="button" variant={view === key ? 'default' : 'outline'}
        aria-pressed={view === key} disabled={saving} onClick={() => changeView(key)}>{label}</Button>)}
    </nav>
    {(view === 'week' || view === 'preview') && <div className="flex flex-wrap items-end gap-2">
      <Button type="button" variant="outline" disabled={!previous} onClick={() => previous && setStart(previous)}>Vorherige Woche</Button>
      <label className="text-sm">Woche auswählen<Input type="date" min="1900-01-01" max="9999-12-26" value={start} onChange={event => { const monday = weekMonday(event.target.value); if (monday) setStart(monday); }} /></label>
      <Button type="button" variant="outline" disabled={!next} onClick={() => next && setStart(next)}>Nächste Woche</Button>
      {view === 'week' && <Button type="button" variant="outline" disabled={result.isFetching} onClick={() => void result.refetch()}>Aktualisieren</Button>}
    </div>}
    {view === 'preview' && <CompanyCapacityPreview organizationId={organizationId} viewerId={viewerId} start={start}
      horizon={horizon} group={previewGroup} onHorizonChange={setHorizon} onGroupChange={setPreviewGroup} onOpenWeek={openPreviewWeek} />}
    {view === 'calendar' && <CompanyPlanningCalendar organizationId={organizationId} viewerId={viewerId} start={start} />}
    {openedTeams && <div hidden={view !== 'teams'}><CompanyPlanningTeams organizationId={organizationId} viewerId={viewerId} /></div>}
    {view === 'week' && <>
    <div className="flex flex-wrap items-end gap-3">
      <label className="text-sm">Mitarbeitende suchen<Input type="search" maxLength={200} value={filter} onChange={event => setFilter(event.target.value)} /></label>
      <label className="min-w-0 text-sm">Nach Team filtern<select className="block h-11 max-w-full rounded-md border bg-background px-2" value={displayTeam}
        onChange={event => setTeamFilter(event.target.value as typeof teamFilter)}>
        <option value="">Alle Teams</option>{teamOptions}<option value="NONE">Ohne Team</option>
      </select></label>
      <label className="text-sm">Aufgaben nach Projekt filtern<select className="block h-11 max-w-full rounded-md border bg-background px-2" value={activeProjectId} onChange={event => setProjectId(event.target.value)}>
        <option value="">Alle Projekte</option>{[...projects].sort((a, b) => a[1].localeCompare(b[1], 'de')).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select></label>
    </div>
    {result.isPending && <p role="status">Wochenplan wird geladen.</p>}
    {result.isError && <p role="alert">Der Wochenplan konnte nicht aktualisiert werden.{plan ? ' Der zuletzt geladene Stand wird angezeigt.' : ''}</p>}
    {notice && <p role="status" className="text-sm">{notice}</p>}
    {plan && <>
      <div className="space-y-2">
        {!absence && !teamEdit && <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={!plan.rows.length || saving || result.isError} onClick={() => {
            const today = berlinToday(), date = weekMonday(today) === start ? today : start;
            setAbsence({ userId: '', kind: 'VACATION', start: date, end: date });
          }}>Urlaub oder Krankheit eintragen</Button>
          <Button type="button" variant="outline" disabled={!plan.rows.length || saving || result.isError}
            onClick={() => setTeamEdit({ userId: '', team: null, previousTeam: null })}>Team zuordnen</Button>
        </div>}
        {teamEdit && <form className="flex flex-wrap items-end gap-3 rounded-md border p-3" onSubmit={event => {
          event.preventDefault();
          const { userId, team, previousTeam } = teamEdit;
          if (team === previousTeam || !plan.rows.some(row => row.id === userId)) return;
          void savePlanChange(() => writePlanningTeam(userId, team, previousTeam), 'Teamzuordnung gespeichert.',
            'Teamzuordnung konnte nicht bestätigt werden. Bitte den Wochenplan aktualisieren und die Person erneut auswählen.', () => setTeamEdit(null));
        }}>
          <label className="min-w-0 text-sm">Person<select aria-label="Person" className="block h-11 max-w-full rounded-md border bg-background px-2" required value={teamEdit.userId}
            disabled={saving || result.isError} onChange={event => {
              const userId = event.target.value;
              const team = plan.rows.find(row => row.id === userId)?.team ?? null;
              setTeamEdit({ userId, previousTeam: team, team });
            }}>
            <option value="">Bitte auswählen</option>{plan.rows.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
          </select></label>
          <label className="min-w-0 text-sm">Hauptteam<select aria-label="Hauptteam" className="block h-11 max-w-full rounded-md border bg-background px-2" value={teamEdit.team ?? ''}
            disabled={!teamEdit.userId || saving || result.isError} onChange={event => setTeamEdit({ ...teamEdit, team: (event.target.value || null) as PlanningTeam | null })}>
            <option value="">Ohne Team</option>{teamOptions}
          </select></label>
          <Button type="submit" disabled={!teamEdit.userId || teamEdit.team === teamEdit.previousTeam || saving || result.isError}>Team speichern</Button>
          <Button type="button" variant="outline" disabled={saving} onClick={() => setTeamEdit(null)}>Abbrechen</Button>
        </form>}
        {absence && <form className="space-y-3 rounded-md border p-3" onSubmit={event => {
          event.preventDefault();
          const { userId, ...period } = absence;
          if (!plan.rows.some(row => row.id === userId) || !taskDate(period.start) || !taskDate(period.end) || period.end < period.start) return;
          void changeAbsence(() => writePlanningAbsence(userId, period), 'Abwesenheit eingetragen.');
        }}>
          <fieldset className="flex flex-wrap items-end gap-3" disabled={saving || result.isError}>
            <label className="text-sm">Person<select className="block h-11 rounded-md border bg-background px-2" required value={absence.userId} onChange={event => setAbsence({ ...absence, userId: event.target.value })}>
              <option value="">Bitte auswählen</option>{plan.rows.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
            </select></label>
            <label className="text-sm">Abwesenheit<select className="block h-11 rounded-md border bg-background px-2" value={absence.kind} onChange={event => setAbsence({ ...absence, kind: event.target.value === 'SICKNESS' ? 'SICKNESS' : 'VACATION' })}>
              <option value="VACATION">Urlaub</option><option value="SICKNESS">Krank</option>
            </select></label>
            <label className="text-sm">Von<Input type="date" min="1900-01-01" required value={absence.start} onChange={event => {
              const date = event.target.value;
              setAbsence({ ...absence, start: date, end: absence.end < date ? date : absence.end });
            }} /></label>
            <label className="text-sm">Bis<Input type="date" min={absence.start} max={taskDate(absence.start) ? calendarAdvance(absence.start, 365) ?? '9999-12-31' : undefined} required value={absence.end}
              onChange={event => setAbsence({ ...absence, end: event.target.value })} /></label>
            <Button type="submit">Eintragen</Button>
          </fieldset>
          <Button type="button" variant="outline" disabled={saving} onClick={() => setAbsence(null)}>Abbrechen</Button>
        </form>}
      </div>
      <PlanLayoutSettings settings={layout} widthLabel="Spaltenbreite" />
      <p className="text-sm text-muted-foreground">Planstunden und Engpässe gelten für alle offenen Projekte. Abwesenheiten, Feiertage und Betriebsferien setzen die verfügbare Arbeitszeit am jeweiligen Tag auf null.</p>
      <WeekPlanConflicts key={start} rows={visible} projectId={activeProjectId} closedByDate={closedByDate} onShowDay={showConflictDay} />
      <div className="max-h-[75vh] w-fit max-w-full overflow-auto rounded-md border" role="region" aria-label="Wochenplan nach Mitarbeitenden" tabIndex={0}>
        <table className="table-fixed border-separate border-spacing-0 text-sm" style={{ width: `calc(${personWidth} + ${plan.dates.length * columns.day}px)` }}>
          <caption className="bg-muted px-3 py-2 text-left font-semibold">KW {week.number} · {week.year}</caption>
          <colgroup><col style={{ width: personWidth }} />{plan.dates.map(date => <col key={date} />)}</colgroup>
          <thead className="sticky top-0 z-20 bg-muted"><tr>
            <th scope="col" className="sticky left-0 border-b border-r bg-muted p-2 text-left [overflow-wrap:anywhere] sm:p-3">Mitarbeitende</th>
            {plan.dates.map(date => <th scope="col" className="border-b border-r p-3 text-left" key={date}>{germanDay.format(new Date(date))}
              {closedByDate.get(date)?.map(label => <span key={label} className="block text-xs font-normal text-muted-foreground [overflow-wrap:anywhere]">{label}</span>)}
            </th>)}
          </tr></thead>
          <tbody>{visible.map(row => <PersonWeek key={row.id} row={row} teamName={layout.layout.visible.includes('team') ? teamNames.get(row.team ?? '') ?? 'Ohne Team' : undefined}
            showProject={layout.layout.visible.includes('project')} returnPlan={returnPlan} cellPrefix={cellPrefix} projectId={activeProjectId} saving={saving || result.isError} closedByDate={closedByDate} remove={(date, kind) => {
            void changeAbsence(() => removePlanningAbsence(row.id, date, kind), 'Abwesenheit für den ausgewählten Tag entfernt.');
          }} />)}</tbody>
        </table>
      </div>
      {!visible.some(row => row.id) && <p className="text-sm">Keine Mitarbeitenden für diese Auswahl.</p>}
    </>}
    </>}
  </main>;
}

function PersonWeek({ row, teamName, showProject, returnPlan, cellPrefix, projectId, saving, closedByDate, remove }: {
  row: WeekRow; teamName?: string; showProject: boolean; returnPlan: Omit<WeekPlanReturn, 'personId' | 'date'>; cellPrefix: string; projectId: string;
  saving: boolean; closedByDate: ReadonlyMap<string, string[]>; remove: (date: string, kind: AbsenceKind) => void;
}) {
  return <tr>
    <th scope="row" className="sticky left-0 z-10 border-b border-r bg-background p-2 text-left align-top [overflow-wrap:anywhere] sm:p-3">
      {row.name}
      {!!row.id && teamName && <p className="mt-1 text-xs font-normal text-muted-foreground">{teamName}</p>}
      {row.missingPlans > 0 && <p className="mt-1 text-xs font-normal text-muted-foreground">{row.missingPlans} ohne Planstunden</p>}
      {row.unallocatedTasks > 0 && <p className="mt-1 text-xs font-normal text-amber-800 dark:text-amber-300">{row.unallocatedTasks} ohne planbaren Arbeitstag</p>}
    </th>
    {row.daily.map(day => <td key={day.date} id={`${cellPrefix}-${row.id}-${day.date}`} tabIndex={-1}
      className="scroll-mt-16 border-b border-r p-2 align-top [overflow-wrap:anywhere] focus:outline focus:-outline-offset-2 focus:outline-primary">
      <p className="font-medium">{formatPlanMinutes(day.plannedMinutes)} geplant</p>
      {row.id && <p className="text-xs text-muted-foreground">{day.availableMinutes === null ? 'Arbeitszeitprofil fehlt' : `${formatPlanMinutes(day.availableMinutes)} verfügbar`}</p>}
      {day.absence ? <div className="mt-1 flex flex-wrap items-center gap-1 text-xs">
        <span className="rounded bg-muted px-1.5 py-0.5 font-medium">{absenceLabel[day.absence]}</span>
        <Button type="button" size="sm" variant="ghost" disabled={saving} aria-label={`${absenceLabel[day.absence]} für ${row.name} am ${day.date} entfernen`}
          onClick={() => { if (day.absence) remove(day.date, day.absence); }}>Entfernen</Button>
      </div> : day.reducedCapacity && !closedByDate.has(day.date) && <p className="text-xs">Arbeitszeit reduziert</p>}
      {!!day.overloadMinutes && <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">{formatPlanMinutes(day.overloadMinutes)} überplant</p>}
      <ul className="mt-1 space-y-1">{day.tasks.filter(task => !projectId || task.projectId === projectId).map(task => <li key={task.id} className="break-words rounded border p-1.5">
        <Link to={`/project-plan/${encodeURIComponent(task.projectId)}?task=${encodeURIComponent(task.id)}`}
          state={{ weekPlan: { ...returnPlan, personId: row.id, date: day.date } }} className="font-medium underline">{task.title}</Link>
        {showProject && <p className="text-xs text-muted-foreground">{[task.project, task.section].filter(Boolean).join(' · ')}</p>}
        <p className="text-xs">{task.minutes === null ? 'Planzeit offen' : formatPlanMinutes(task.minutes)}</p>
      </li>)}</ul>
    </td>)}
  </tr>;
}
