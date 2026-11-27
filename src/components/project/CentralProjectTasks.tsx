import { Fragment, lazy, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { DocumentOverviewPresence, DocumentPresence, DocumentPresenceField, type DocumentPresenceConfig } from '@/components/realtime/DocumentPresence';
import { createProjectTaskPresenceApi, projectTaskPresenceAreas, taskPresenceNeedsNewSession, type ProjectTaskPresenceData } from '@/services/api/projectTaskPresence.api';
import { useAuth } from '@/contexts/AuthContext';
import { DialogAccountProvider } from '@/contexts/DialogAccountContext';
import { useDialogSafety } from '@/components/ui/dialog-safety';
import { useScopedFormDraft } from '@/hooks/useScopedFormDraft';
import { FormDraftNotice } from '@/components/ui/form-draft-notice';
import { useProjectTasks, useWriteProjectTask } from '@/hooks/api/useProjects';
import { Button } from '@/components/ui/button';
import { DocumentEditors } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import CentralProjectCalendar from './CentralProjectCalendar';
import CentralProjectCapacity from './CentralProjectCapacity';
import CentralProjectHours from './CentralProjectHours';
import PersonalProjectLabor from './PersonalProjectLabor';
import { SiteMonitorDialog } from './SiteMonitorDialog';
import PlanWindowButton from './PlanWindowButton';
import { PlanLayoutSettings } from './PlanLayoutSettings';
import { usePlanLayout, type PlanLayoutControl } from '@/hooks/usePlanLayout';
import { TaskCapacityPreview } from './TaskCapacityPreview';
import type { TaskCapacityDate } from '@/services/api/taskCapacityPreview.api';
import { formatPlanMinutes, minuteInput, parsePlanMinutes } from '@/services/api/projectCapacity.api';
import { calendarAdvance, calendarWorkingDay, taskDate, taskDependencyPreview, taskPlanValid, taskPredecessorsValid, taskPredecessorWouldCycle, taskRequestKey, taskStatuses, type CalendarMode, type CentralTask, type TaskDependencyState, type TaskStatus, type TaskWrite } from '@/services/api/projectTasks.api';
import { sectionPlanValid, writeProjectSection, type ProjectSection } from '@/services/api/projectTasks.api';
import { surfaceScheduleImpact } from '@/services/api/projectTasks.api';
import type { getSectionMaterials } from '@/services/api/projectSectionLogistics.api';

const ProjectSurfaceWork = lazy(() => import('./ProjectSurfaceWork'));
const ProjectSectionLogistics = lazy(() => import('./ProjectSectionLogistics'));

const labels: Record<TaskStatus, string> = { TODO: 'Offen', IN_PROGRESS: 'In Arbeit', DONE: 'Erledigt', CANCELLED: 'Storniert' };
const uuid = () => {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16)); bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};
type TaskForm = { projectId: string; mode: 'create' | 'edit' | 'status'; taskId: string | null; version: number | null; requestKey: string;
  title: string; description: string; startDate: string; endDate: string; bufferText: string; plannedText: string; assigneeId: string; sectionId?: string; predecessorIds: string[]; calendarMode: CalendarMode; calendarVersion: number | null; status: TaskStatus; reason: string };
const emptyForm = (projectId: string, today = ''): TaskForm => ({ projectId, mode: 'create', taskId: null, version: null, requestKey: uuid(), title: '', description: '', startDate: today, endDate: today, bufferText: '0', plannedText: '', assigneeId: '', sectionId: '', predecessorIds: [], calendarMode: 'CALENDAR_DAYS', calendarVersion: null, status: 'TODO', reason: '' });
const dayLabel = (mode: CalendarMode) => mode === 'WORKING_DAYS' ? 'Arbeitstage' : 'Kalendertage';

function DependencyNotice({ state }: { state: TaskDependencyState }) {
  if (!state.count) return null;
  return <div className="space-y-1 rounded-md border bg-muted/20 p-2 text-sm">
    <p>{state.count} Voraussetzung(en) · {state.openCount} noch offen · {state.cancelledCount} storniert.</p>
    {state.blocked && <p className="text-amber-700 dark:text-amber-400">Beginn und Erledigung gesperrt, bis alle Vorgänger erledigt sind. Stornierte Vorgänger gelten nicht als erfüllt; die Planung muss geprüft werden.</p>}
    {state.earliestStartDate && <p>Frühester Start nach aktuellem Vorgängerplan einschließlich Puffer: {state.earliestStartDate}.</p>}
    {state.scheduleConflict && <p className="text-amber-700 dark:text-amber-400">Terminkonflikt: Start liegt vor dem Ende der Voraussetzungen einschließlich Puffer. Keine automatische Terminverschiebung.</p>}
    {state.outsideCalendar && <p className="text-amber-700 dark:text-amber-400">Vorgänger einschließlich Puffer lassen keinen Folgetag bis zum Jahr 9999 zu.</p>}
  </div>;
}

const dayMs = 86_400_000;
const taskColumnWidths = { compact: 'min(34%, 11rem)', standard: 'min(40%, 16rem)', wide: 'min(46%, 23rem)' } as const;
const timelineColumns = 'dialog-sm:grid-cols-[var(--plan-task-column)_minmax(0,1fr)]';

function timelineSegment(from: number, through: number, first: number, last: number) {
  const start = Math.max(from, first), end = Math.min(through, last);
  if (end < start) return undefined;
  const duration = last - first + dayMs;
  return { left: `${(start - first) / duration * 100}%`, width: `${(end - start + dayMs) / duration * 100}%` };
}

export function TaskTimeline({ tasks, today, editors, onSelectTask, sections = [], impacts, materialWarnings, layoutSettings }: {
  tasks: CentralTask[];
  sections?: ProjectSection[];
  impacts?: ReadonlyMap<string, ReturnType<typeof surfaceScheduleImpact>>;
  materialWarnings?: ReadonlyMap<string, number>;
  today?: string;
  editors?: ReadonlyMap<string, readonly string[]>;
  onSelectTask?: (taskId: string) => void;
  layoutSettings?: PlanLayoutControl<'project'>;
}) {
  const timelineId = useId();
  const [range, setRange] = useState<'all' | '30' | '90'>('all');
  const [startDate, setStartDate] = useState<string>();
  const Bar = onSelectTask ? 'button' : 'div';
  const active = tasks.filter(task => task.status !== 'CANCELLED');
  if (!active.length && !sections.length) return <p className="text-sm text-muted-foreground">Noch kein aktiver Terminplan vorhanden.</p>;
  const showRange = range !== 'all' && Boolean(today);
  const selectedDate = startDate ?? today;
  const from = showRange && taskDate(selectedDate) ? selectedDate : undefined;
  const handoffs = (task: CentralTask) => {
    const logistics = task.surfaceLogistics;
    return logistics ? [logistics.actualDispatch ?? logistics.plannedDispatch, logistics.actualReturn ?? logistics.expectedReturn].filter(taskDate) : [];
  };
  const starts = [...active.flatMap(task => [task.startDate, ...handoffs(task)]), ...sections.map(section => section.startDate)].sort();
  const ends = [...active.flatMap(task => [task.bufferUntil, ...handoffs(task)]), ...sections.map(section => section.endDate)].sort();
  const first = from ?? starts[0];
  const last = from ? calendarAdvance(from, Number(range) - 1) ?? '9999-12-31'
    : ends[ends.length - 1];
  const visible = active.filter(task => (task.startDate <= last && task.bufferUntil >= first) || handoffs(task).some(date => date >= first && date <= last));
  const groups = [
    ...sections.map(section => ({ id: section.id, label: `${section.name} · ${section.startDate} bis ${section.endDate}`,
      segment: timelineSegment(Date.parse(section.startDate), Date.parse(section.endDate), Date.parse(first), Date.parse(last)),
      tasks: visible.filter(task => task.sectionId === section.id) })),
    { id: null, label: 'Ohne Bauabschnitt', segment: undefined, tasks: visible.filter(task => !task.sectionId || !sections.some(section => section.id === task.sectionId)) },
  ];
  const origin = Date.parse(first), limit = Date.parse(last);
  const details = layoutSettings?.layout.visible ?? [];
  return <section className="dialog-container space-y-3 rounded-md border p-3" aria-label="Aufgaben-Zeitstrahl"
    style={{ '--plan-task-column': taskColumnWidths[layoutSettings?.layout.width ?? 'standard'] } as CSSProperties}>
    {layoutSettings && <PlanLayoutSettings settings={layoutSettings} widthLabel="Breite der Aufgabenspalte" />}
    {today && <div className="grid min-w-0 items-end gap-3 dialog-sm:grid-cols-[minmax(0,14rem)_minmax(0,14rem)]">
      <label className="min-w-0 space-y-1 text-sm">
        <span>Zeitraum im Zeitstrahl</span>
        <select className="block h-11 w-full min-w-0 rounded-md border bg-background px-2" value={range} onChange={event => {
          const value = event.target.value;
          setRange(value === '30' || value === '90' ? value : 'all');
        }}>
          <option value="all">Gesamter Plan</option>
          <option value="30">30 Kalendertage</option>
          <option value="90">90 Kalendertage</option>
        </select>
      </label>
      {showRange && <label className="min-w-0 space-y-1 text-sm">
        <span>Startdatum im Zeitstrahl</span>
        <Input type="date" className="h-11 w-full min-w-0" min="1900-01-01" max="9999-12-31" value={selectedDate ?? ''}
          aria-invalid={!from} onChange={event => setStartDate(event.target.value)} />
      </label>}
    </div>}
    {showRange && !from ? <p role="status" className="text-sm text-muted-foreground">Gültiges Startdatum ab 1900 eingeben.</p> : <>
    <div className="flex justify-between text-xs text-muted-foreground"><span>{first}</span><span>{last}</span></div>
    {from && <p role="status" className="text-xs text-muted-foreground">{visible.length} von {active.length} Aufgaben im Zeitraum</p>}
    {!visible.length && !groups.some(group => group.segment) && <p className="text-sm text-muted-foreground">In diesem Zeitraum liegen keine Aufgaben oder Pufferzeiten.</p>}
    {groups.filter(group => group.segment || group.tasks.length).map(group => <Fragment key={group.id ?? ''}>
      {sections.length > 0 && <div className={`grid min-w-0 items-center gap-2 border-b pb-1 ${timelineColumns}`}>
        <div><h4 className="break-words text-sm font-semibold">{group.label}</h4>
          {group.id && !!materialWarnings?.get(group.id) && <p className="text-xs text-amber-700 dark:text-amber-400">Material prüfen · {materialWarnings.get(group.id)} offene Position(en)</p>}
        </div>
        {group.segment && <div aria-hidden="true" className="relative h-3 rounded bg-muted/40"><span className="absolute h-full rounded bg-primary/40" style={group.segment} /></div>}
      </div>}
      {group.tasks.map(task => {
      const names = editors?.get(task.id);
      const editorHintId = names?.length ? `${timelineId}-editors-${task.id}` : undefined;
      const dates = `${task.startDate} bis ${task.endDate}, ${task.bufferDays} ${dayLabel(task.calendarMode)} Puffer bis ${task.bufferUntil}`;
      const datesId = onSelectTask ? `${timelineId}-dates-${task.id}` : undefined;
      const descriptionIds = [datesId, editorHintId].filter(Boolean).join(' ') || undefined;
      const end = Date.parse(task.endDate);
      const plan = timelineSegment(Date.parse(task.startDate), end, origin, limit);
      const buffer = task.bufferDays > 0 ? timelineSegment(end + dayMs, Date.parse(task.bufferUntil), origin, limit) : undefined;
      const markers = handoffs(task).flatMap(date => {
        const segment = timelineSegment(Date.parse(date), Date.parse(date), origin, limit);
        return segment ? [segment] : [];
      });
      return <div key={task.id} className={`grid min-w-0 items-start gap-2 ${timelineColumns}`}>
        <div className="min-w-0">
          <p className="break-words text-sm">{task.title}</p>
          {details.length > 0 && <dl className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground [overflow-wrap:anywhere]">
            {details.includes('assignee') && <div className="min-w-0"><dt className="inline">Zuständig</dt>{' '}
              <dd className="inline font-medium">{task.assigneeName ?? 'Offen'}{task.assigneeId && !task.assigneeAvailable && ' (inaktiv)'}</dd></div>}
            {details.includes('status') && <div><dt className="inline">Status</dt>{' '}<dd className="inline font-medium">{labels[task.status]}</dd></div>}
            {details.includes('hours') && <div><dt className="inline">Planstunden</dt>{' '}<dd className="inline font-medium">{formatPlanMinutes(task.plannedMinutes)}</dd></div>}
          </dl>}
          {task.surfaceLogistics && (task.surfaceLogistics.actualReturn || task.surfaceLogistics.expectedReturn) && <p className="text-xs text-muted-foreground">{task.surfaceLogistics.actualReturn ? `Rücklauf ${task.surfaceLogistics.actualReturn}` : `Rücklauf erwartet ${task.surfaceLogistics.expectedReturn}`}</p>}
          {impacts?.get(task.id)?.length ? <p className="text-xs text-amber-700 dark:text-amber-400">Rücklieferung prüfen</p> : null}
          {(task.startDate < first || task.bufferUntil > last) &&
            <p className="text-xs text-muted-foreground">Reicht über den gewählten Zeitraum hinaus.</p>}
          <DocumentEditors id={editorHintId} editors={names} target="die Planung" />
        </div>
        <Bar
          type={onSelectTask ? 'button' : undefined}
          role={onSelectTask ? undefined : 'img'}
          className={`relative block w-full rounded bg-muted/40 ${onSelectTask ? 'h-11 hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary' : 'h-7'} ${editorHintId ? 'ring-2 ring-primary/70 ring-offset-2 ring-offset-background' : ''}`}
          aria-describedby={descriptionIds}
          aria-label={onSelectTask ? `Zur Aufgabe ${task.title}` : `${task.title}: ${dates}`}
          onClick={onSelectTask ? () => onSelectTask(task.id) : undefined}
        >
          {plan && <span aria-hidden="true" className="absolute top-1/2 h-5 -translate-y-1/2 rounded bg-primary" style={plan} />}
          {buffer && <span aria-hidden="true" className="absolute top-1/2 h-5 -translate-y-1/2 rounded border-2 border-dashed border-amber-600 bg-amber-100/60 dark:bg-amber-950/60" style={buffer} />}
          {markers.map((marker, index) => <span key={index} aria-hidden="true" className="absolute top-1/2 h-6 w-1 -translate-y-1/2 rounded bg-amber-600" style={{ left: marker.left }} />)}
          {datesId && <span id={datesId} className="sr-only">{dates}</span>}
        </Bar>
      </div>;
      })}
    </Fragment>)}
    <p className="text-xs text-muted-foreground">{onSelectTask && 'Balken auswählen, um zur Aufgabe zu springen. '}Vollfläche: geplanter Zeitraum. Gestrichelt: reservierter Puffer nach dem Endtermin. Die Achse zeigt Kalendertage; Arbeitstagspuffer überspringen freie Tage nach gespeichertem Projektkalender. Ohne automatische Terminverschiebung oder Kapazitätsprüfung.</p>
    </>}
  </section>;
}

export default function CentralProjectTasks({ projectId, separateWindow = false, targetTaskId, onBackToWeek }: {
  projectId: string; separateWindow?: boolean; targetTaskId?: string; onBackToWeek?: () => void;
}) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const ready = !!(isAuthenticated && !isLoading && user?.id && user.organizationId && user.status === 'ACTIVE' && ['ADMIN', 'MANAGER', 'USER'].includes(user.role));
  const scope = JSON.stringify([projectId, user?.organizationId, user?.id, user?.role, ready]);
  return <DialogAccountProvider organizationId={ready ? user.organizationId : undefined} userId={ready ? user.id : undefined}>
    <TaskEditor key={scope} projectId={projectId} ready={ready} separateWindow={separateWindow} targetTaskId={targetTaskId} onBackToWeek={onBackToWeek} />
  </DialogAccountProvider>;
}
function TaskEditor({ projectId, ready, separateWindow, targetTaskId, onBackToWeek }: {
  projectId: string; ready: boolean; separateWindow: boolean; targetTaskId?: string; onBackToWeek?: () => void;
}) {
  const { user, accessToken } = useAuth(), query = useProjectTasks(projectId, true), mutation = useWriteProjectTask();
  const layout = usePlanLayout('project', ready ? user?.organizationId : undefined, ready ? user?.id : undefined);
  const taskListId = useId();
  const taskHeadingId = useCallback((taskId: string) => `${taskListId}-task-${taskId}`, [taskListId]);
  const showTask = useCallback((taskId: string) => {
    const heading = document.getElementById(taskHeadingId(taskId));
    if (!heading) return;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView?.({ block: 'center', inline: 'nearest' });
  }, [taskHeadingId]);
  const targeted = useRef<string | undefined>(undefined);
  const formHeading = useRef<HTMLHeadingElement>(null);
  const assigneeField = useRef<HTMLSelectElement>(null);
  const startField = useRef<HTMLInputElement>(null);
  const taskBeforeForm = useRef<string | null>(null);
  const presence = useMemo(() => ({
    key: 'project-task',
    api: createProjectTaskPresenceApi(projectId),
    needsNewSession: taskPresenceNeedsNewSession,
    numberOf: data => data.taskId,
    labels: projectTaskPresenceAreas,
    roles: ['ADMIN', 'MANAGER'],
    regionLabel: 'Mitarbeiter an dieser Aufgabe',
    editingLabel: 'plant die Aufgabe um',
    copy: {
      title: 'Gemeinsam an der Aufgabe',
      viewingLabel: 'prüft den Aufgabenstand',
      empty: 'Derzeit ist kein weiterer Mitarbeiter an dieser Aufgabe bestätigt.',
    },
  } satisfies DocumentPresenceConfig<keyof typeof projectTaskPresenceAreas, ProjectTaskPresenceData>), [projectId]);
  const mounted = useRef(true), pending = useRef<object | null>(null);
  const [form, setForm] = useState(() => emptyForm(projectId));
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [review, setReview] = useState(false), [notice, setNotice] = useState('');
  const [calendarDirty, setCalendarDirty] = useState(false), [calendarEditing, setCalendarEditing] = useState(false);
  const [capacityDirty, setCapacityDirty] = useState(false), [capacityEditing, setCapacityEditing] = useState(false);
  const [personalDirty, setPersonalDirty] = useState(false), [personalEditing, setPersonalEditing] = useState(false);
  const [monitorOpen, setMonitorOpen] = useState(false);

  const [sectionForm, setSectionForm] = useState<ProjectSection | null>(null);
  const [sectionBusy, setSectionBusy] = useState(false);
  const [surfaceOpen, setSurfaceOpen] = useState(false);
  const [logisticsOpen, setLogisticsOpen] = useState(false);
  const [materialReport, setMaterialReport] = useState<Awaited<ReturnType<typeof getSectionMaterials>> | null>(null);
  const sectionWrite = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const report = query.data;
  const valid = ready && report && report.projectId === projectId && report.organizationId === user?.organizationId && report.viewerId === user?.id && report.scope === (user?.role === 'USER' ? 'SELF' : 'PROJECT');
  const planHeading = valid && report.projectName ? `Projektplan · ${report.projectName}` : 'Projektplan';
  useEffect(() => {
    if (!separateWindow) return;
    const previousTitle = document.title;
    document.title = `${planHeading} | Bauplan Buddy`;
    return () => { document.title = previousTitle; };
  }, [separateWindow, planHeading]);
  const canPlan = valid && report.canPlan && ['ADMIN', 'MANAGER'].includes(user.role) && !query.error;
  const tasks = valid ? report.tasks : [], selected = tasks.find(task => task.id === form.taskId);
  const hasTarget = !!targetTaskId && tasks.some(task => task.id === targetTaskId);
  useEffect(() => {
    if (!targetTaskId) targeted.current = undefined;
    if (!targetTaskId || !hasTarget || targeted.current === targetTaskId) return;
    targeted.current = targetTaskId;
    showTask(targetTaskId);
  }, [hasTarget, showTask, targetTaskId]);
  useEffect(() => {
    if (open) {
      taskBeforeForm.current = form.taskId;
      formHeading.current?.focus({ preventScroll: true });
      formHeading.current?.scrollIntoView?.({ block: 'start' });
    } else if (taskBeforeForm.current) {
      showTask(taskBeforeForm.current);
      taskBeforeForm.current = null;
    }
  }, [open, form.mode, form.taskId, showTask]);
  const sections = valid ? report.sections ?? [] : [];
  const sectionEditing = sectionForm !== null || surfaceOpen || logisticsOpen;
  const impacts = new Map(tasks.map(task => [task.id, surfaceScheduleImpact(task, tasks, report?.today ?? '', report?.calendar)]));
  const materialWarnings = new Map<string, number>();
  for (const row of materialReport?.allocations ?? []) {
    if (row.missing === null || Number(row.missing) > 0) materialWarnings.set(row.sectionId, (materialWarnings.get(row.sectionId) ?? 0) + 1);
  }
  const draft = useScopedFormDraft(`central-tasks:${projectId}:${user?.role}`, !!valid && open, form, value => {
    if (!value || typeof value !== 'object') return false;
    const saved = value as TaskForm, target = tasks.find(task => task.id === saved.taskId);
    if (saved.projectId !== projectId || !['create', 'edit', 'status'].includes(saved.mode) || !taskRequestKey(saved.requestKey)
      || !['title', 'description', 'startDate', 'endDate', 'bufferText', 'assigneeId', 'reason'].every(key => typeof saved[key as keyof TaskForm] === 'string')
      || saved.title.length > 200 || saved.description.length > 2000 || saved.reason.length > 500 || !taskStatuses.includes(saved.status)
      || (saved.sectionId !== undefined && saved.sectionId !== '' && !sections.some(section => section.id === saved.sectionId))
      || !taskPredecessorsValid(saved.predecessorIds ?? []) || (saved.predecessorIds === undefined && !!target?.predecessorIds?.length)
      || !['CALENDAR_DAYS', 'WORKING_DAYS'].includes(saved.calendarMode ?? 'CALENDAR_DAYS') || (saved.calendarMode === undefined && target?.calendarMode === 'WORKING_DAYS')
      || !(saved.calendarVersion === undefined || saved.calendarVersion === null || (Number.isInteger(saved.calendarVersion) && saved.calendarVersion > 0))
      || !(saved.plannedText === undefined || (typeof saved.plannedText === 'string' && saved.plannedText.length <= 12)) || (saved.plannedText === undefined && target?.plannedMinutes !== null && target?.plannedMinutes !== undefined)
      || ![saved.startDate, saved.endDate].every(date => date === '' || taskDate(date)) || !/^\d{0,3}$/.test(saved.bufferText)
      || (saved.mode === 'create' ? !canPlan || saved.taskId !== null || saved.version !== null : !target || !Number.isInteger(saved.version) || saved.version! < 1 || (saved.mode === 'edit' ? !canPlan : !target.canChangeStatus))) return false;
    setForm({ projectId, mode: saved.mode, taskId: saved.taskId, version: saved.version, requestKey: saved.requestKey, title: saved.title, description: saved.description,
      startDate: saved.startDate, endDate: saved.endDate, bufferText: saved.bufferText, plannedText: saved.plannedText ?? '', assigneeId: saved.assigneeId, sectionId: saved.sectionId ?? target?.sectionId ?? '', predecessorIds: saved.predecessorIds ?? [], calendarMode: saved.calendarMode ?? 'CALENDAR_DAYS', calendarVersion: saved.calendarVersion ?? null, status: saved.status, reason: saved.reason });
    return true;
  });
  const { setDirty, requestClose } = useDialogSafety();
  useEffect(() => { setDirty((open && draft.dirty) || calendarDirty || capacityDirty || personalDirty || sectionEditing); return () => setDirty(false); }, [open, draft.dirty, calendarDirty, capacityDirty, personalDirty, sectionEditing, setDirty]);
  const begin = (mode: TaskForm['mode'], task?: CentralTask) => {
    if (busy || review || calendarEditing || capacityEditing || personalEditing || sectionEditing || (draft.dirty && open && !confirm('Ungespeicherte Eingaben ersetzen?'))) return;
    const next: TaskForm = task ? { ...emptyForm(projectId), mode, taskId: task.id, version: task.version, title: task.title, description: task.description,
      startDate: task.startDate, endDate: task.endDate, bufferText: String(task.bufferDays), plannedText: minuteInput(task.plannedMinutes), assigneeId: task.assigneeId ?? '',
      predecessorIds: task.predecessorIds ?? [], sectionId: task.sectionId ?? '',
      calendarMode: task.calendarMode, calendarVersion: report?.calendar?.version ?? null,
      status: mode === 'status' && user.role === 'USER' ? 'IN_PROGRESS' : task.status, reason: '' } : { ...emptyForm(projectId, report?.today), calendarVersion: report?.calendar?.version ?? null };
    if (open) draft.clear(next);
    setForm(next); setOpen(true); setNotice('');
  };
  const plannedMinutes = parsePlanMinutes(form.plannedText);
  const plan = { title: form.title.trim(), description: form.description.trim(), startDate: form.startDate, endDate: form.endDate, bufferDays: Number(form.bufferText), plannedMinutes, assigneeId: form.assigneeId || null, predecessorIds: [...form.predecessorIds].sort(), calendarMode: form.calendarMode,
    ...(form.sectionId ? { sectionId: form.sectionId } : selected?.sectionId ? { sectionId: null } : {}),
    ...(form.calendarMode === 'WORKING_DAYS' && form.calendarVersion !== null ? { calendarVersion: form.calendarVersion } : {}) };
  const dependencyPreview = form.mode === 'status' ? selected?.dependencyState : taskDependencyPreview(tasks, form.predecessorIds, form.startDate, form.calendarMode, report?.calendar);
  const staleCalendar = form.mode !== 'status' && form.calendarMode === 'WORKING_DAYS' && (!report?.calendar || form.calendarVersion !== report.calendar.version);
  const previewBuffer = taskPlanValid(plan) ? calendarAdvance(plan.endDate, plan.bufferDays, form.calendarMode, report?.calendar) : null;
  const invalidDependencies = form.predecessorIds.some(id => !tasks.some(task => task.id === id) || taskPredecessorWouldCycle(tasks, form.taskId, id));
  const changedDependencies = JSON.stringify(plan.predecessorIds) !== JSON.stringify([...(selected?.predecessorIds ?? [])].sort());
  const blockedStatus = !!dependencyPreview?.blocked && (form.mode === 'status' ? ['IN_PROGRESS', 'DONE'].includes(form.status) : form.mode === 'edit' && changedDependencies && !!selected && ['IN_PROGRESS', 'DONE'].includes(selected.status));
  const stale = form.mode !== 'create' && (!selected || selected.version !== form.version);
  const canPreviewCapacity = canPlan && form.mode === 'edit' && !!selected && ['TODO', 'IN_PROGRESS'].includes(selected.status);
  const capacityPeriodValid = taskDate(form.startDate) && taskDate(form.endDate) && form.endDate >= form.startDate;
  const capacityPreviewUnavailable = stale || staleCalendar || review ? 'Lade die aktuelle Aufgabe und den Projektkalender, um die Kapazität zu prüfen.'
    : !capacityPeriodValid ? 'Wähle einen gültigen Start- und Endtermin.'
    : Date.parse(form.endDate) - Date.parse(form.startDate) >= 56 * 86_400_000 ? 'Die Vorschau prüft Zeiträume bis zu acht Wochen.'
    : !report?.people.some(person => person.id === form.assigneeId) || plannedMinutes == null ? 'Wähle eine Person und gib die Planstunden ein.' : undefined;
  const successors = canPreviewCapacity ? tasks.filter(task => task.predecessorIds?.includes(selected.id) && ['TODO', 'IN_PROGRESS'].includes(task.status)) : [];
  const surfaceBounds = canPreviewCapacity && report ? surfaceScheduleImpact({ ...selected, startDate: form.startDate,
    predecessorIds: form.predecessorIds, calendarMode: form.calendarMode }, tasks, report.today, report.calendar) : [];
  function allowsDate(period: TaskCapacityDate) {
    if (!report || period.start < report.today || invalidDependencies || dependencyPreview?.outsideCalendar
      || (dependencyPreview?.earliestStartDate && period.start < dependencyPreview.earliestStartDate)
      || surfaceBounds.some(bound => bound.earliestStart && period.start < bound.earliestStart)
      || !/^\d{1,3}$/.test(form.bufferText) || Number(form.bufferText) > 365) return false;
    const bufferEnd = calendarAdvance(period.end, Number(form.bufferText), form.calendarMode, report.calendar);
    if (!bufferEnd || (report.projectEndDate && bufferEnd > report.projectEndDate)) return false;
    return successors.every(task => {
      const next = calendarAdvance(bufferEnd, 1, task.calendarMode, report.calendar);
      return !!next && next <= task.startDate;
    });
  }
  const alreadyCreated = form.mode === 'create' && tasks.some(task => task.requestKey === form.requestKey);
  const permitted = valid && !query.error && (form.mode === 'status' ? !!selected?.canChangeStatus : !!canPlan);
  const canSave = permitted && !busy && !review && !calendarEditing && !capacityEditing && !personalEditing && !stale && !staleCalendar && !alreadyCreated && !blockedStatus && (form.mode === 'status' ? !!form.reason.trim() && (user.role !== 'USER' || ['IN_PROGRESS', 'DONE'].includes(form.status))
    : taskPlanValid(plan) && plannedMinutes !== undefined && !!previewBuffer && taskPredecessorsValid(form.predecessorIds) && !invalidDependencies && /^\d{1,3}$/.test(form.bufferText) && (form.mode === 'create' || !!form.reason.trim()));
  const save = async () => {
    if (!canSave || pending.current || !mounted.current) return;
    if (form.mode === 'status' && form.status === 'CANCELLED' && !confirm('Aufgabe stornieren? Der ursprüngliche Nachweis bleibt erhalten.')) return;
    const attempt = {}; pending.current = attempt; setBusy(true); setNotice('');
    const current = () => mounted.current && pending.current === attempt;
    const { assigneeId, ...otherPlan } = plan;
    const write: TaskWrite = form.mode === 'create' ? { projectId, kind: 'create', data: { ...plan, requestKey: form.requestKey } }
      : { projectId, kind: 'update', taskId: form.taskId!, data: form.mode === 'status' ? { version: form.version!, status: form.status, reason: form.reason.trim() }
        : { ...otherPlan, ...(assigneeId !== selected?.assigneeId ? { assigneeId } : {}), version: form.version!, reason: form.reason.trim() } };
    try {
      await mutation.mutateAsync(write);
      if (!current()) return;
      const next = emptyForm(projectId); draft.clear(next); setForm(next); setOpen(false); setReview(true); setNotice('Aufgabe gespeichert.');
      try {
        const result = await query.refetch();
        if (!current()) return;
        if (result.error || result.data?.projectId !== projectId || result.data.organizationId !== user.organizationId || result.data.viewerId !== user.id) throw new Error('refresh');
        setReview(false);
      } catch { if (current()) setNotice('Aufgabe gespeichert – Aufgabenstand noch nicht aktualisiert. Bitte neu laden, nicht erneut anlegen.'); }
    } catch { if (current()) { setReview(true); setNotice('Speicherung nicht bestätigt. Eingaben bleiben erhalten. Aufgabenstand laden und prüfen, bevor Sie erneut speichern.'); } }
    finally { if (current()) { pending.current = null; setBusy(false); } }
  };
  const reload = async () => {
    if (pending.current) return;
    try { const result = await query.refetch(); if (!mounted.current) return;
      if (!result.error && result.data?.projectId === projectId && result.data.organizationId === user?.organizationId && result.data.viewerId === user.id) { setReview(false); setNotice('Aufgabenstand aktualisiert.'); }
    } catch { if (mounted.current) setNotice('Aufgabenstand konnte nicht geladen werden. Bitte erneut versuchen.'); }
  };
  const canEditSection = canPlan && report.sections !== undefined && !busy && !review && !open && !calendarEditing && !capacityEditing && !personalEditing && !query.isFetching;
  const returnButton = onBackToWeek && <Button type="button" variant="outline" disabled={busy || sectionBusy}
    onClick={() => requestClose(onBackToWeek)}>Zurück zum Wochenplan</Button>;
  const sectionStale = !!sectionForm && sectionForm.version !== 0 && !sections.some(section => section.id === sectionForm.id && section.version === sectionForm.version);
  const saveSection = async () => {
    if (!canEditSection || !sectionForm || sectionStale || !sectionPlanValid(sectionForm) || sectionWrite.current) return;
    sectionWrite.current = true;
    setSectionBusy(true);
    setNotice('');
    try {
      await writeProjectSection(projectId, sectionForm);
      if (!mounted.current) return;
      setSectionForm(null);
      const fresh = await query.refetch();
      if (mounted.current) {
        setReview(Boolean(fresh.error));
        setNotice(fresh.error ? 'Bauabschnitt gespeichert. Der Aufgabenstand muss erneut geladen werden.' : 'Bauabschnitt gespeichert.');
      }
    } catch {
      if (mounted.current) setNotice('Speicherung des Bauabschnitts nicht bestätigt. Prüfen Sie den Aufgabenstand vor dem nächsten Versuch.');
    } finally {
      sectionWrite.current = false;
      if (mounted.current) setSectionBusy(false);
    }
  };
  if (!ready) return <p role="alert">Aktive Firmenanmeldung für die Aufgabenplanung erforderlich.</p>;
  if (query.isLoading) return <p role="status">Zentrale Aufgaben werden geladen …</p>;
  return <section className="dialog-container space-y-4" aria-label="Zentrale Aufgabenplanung">
    {separateWindow && <h1 className="break-words text-2xl font-semibold">{planHeading}</h1>}
    {!hasTarget && returnButton}
    {valid && targetTaskId && !hasTarget && !query.isFetching && !query.error
      && <p role="status" className="rounded-md border p-3 text-sm">Die verlinkte Aufgabe ist in diesem Projektplan nicht verfügbar.</p>}
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{report?.scope === 'SELF' ? 'Meine Projektaufgaben' : 'Aufgaben und Terminplan'}</h3><div className="flex flex-wrap gap-2">{canPlan && <Button disabled={busy || review || sectionEditing || sectionBusy || calendarEditing || capacityEditing || personalEditing || query.isFetching} onClick={() => begin('create')}>Neue Aufgabe</Button>}<Button variant="outline" disabled={busy || sectionBusy || calendarEditing || capacityEditing || personalEditing || query.isFetching} onClick={() => void reload()}>Aufgabenstand laden</Button>{valid && report ? <Button type="button" variant="outline" onClick={() => setMonitorOpen(true)}>Baustellenmonitor</Button> : null}</div></div>
    {valid && !separateWindow && <PlanWindowButton route={`/project-plan/${encodeURIComponent(projectId)}`} title="Projektplan" />}
    {valid && report && monitorOpen ? <SiteMonitorDialog open={monitorOpen} onOpenChange={setMonitorOpen} projectName={projectId} today={report.today} tasks={report.tasks} /> : null}
    {notice && <p role="status" className="rounded-md border bg-muted/20 p-3 text-sm">{notice}</p>}
    <PersonalProjectLabor projectId={projectId} disabled={busy || review || open || sectionEditing || sectionBusy || calendarEditing || capacityEditing} onDirtyChange={setPersonalDirty} onEditingChange={setPersonalEditing} />
    {!valid ? <p role="alert">Aufgabenstand nicht verfügbar. Keine lokalen Ersatzaufgaben oder erfundenen Fortschrittswerte.</p> : <fieldset disabled={personalEditing} className="min-w-0 space-y-4" aria-label="Projektaufgaben und Planung">
      {query.error && <p role="alert">Aufgabenstand nicht aktualisiert. Angezeigt wird der zuletzt geladene Stand; keine Schreibaktionen bis zum erfolgreichen Neuladen. Eingaben bleiben erhalten.</p>}
      <p className="text-sm text-muted-foreground">{report.scope === 'SELF' ? 'Nur Ihre zugewiesenen Aufgaben. Planänderungen und Wiederöffnen erledigter Aufgaben sind der Geschäftsführung vorbehalten.' : 'Aufgaben ausdrücklich planen und aktiven Projektteam-Mitgliedern zuordnen. Aufgabenerledigung ist keine gemessene Bauleistung.'} Prüftag: {report.today}.</p>
      {!report.canPlan && report.scope === 'PROJECT' && <p className="text-sm">Archiviertes oder storniertes Projekt: Planung und Status sind nur lesbar.</p>}
      {report.sections !== undefined && (report.scope === 'PROJECT' || sections.length > 0) && <section className="space-y-3 rounded-md border p-3" aria-label="Bauabschnitte">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-semibold">Bauabschnitte</h4>
          {canPlan && sections.length > 0 && <Button type="button" variant="outline" disabled={!canEditSection || sectionEditing || sectionBusy} onClick={() => setSurfaceOpen(true)}>Oberflächenarbeiten übernehmen</Button>}
          {report.scope === 'PROJECT' && sections.length > 0 && <Button type="button" variant="outline" disabled={sectionEditing || sectionBusy || busy || review || open || calendarEditing || capacityEditing || query.isFetching} onClick={() => setLogisticsOpen(true)}>Material und Oberflächentermine</Button>}
          {canPlan && <Button type="button" variant="outline" disabled={!canEditSection || sectionEditing || sectionBusy} onClick={() => setSectionForm({
            id: uuid(), name: '', position: Math.min(999, (sections.at(-1)?.position ?? 0) + 1), startDate: report.today, endDate: report.today, version: 0,
          })}>Neuer Bauabschnitt</Button>}
        </div>
        {sections.length > 0 && <ul className="space-y-2">{sections.map(section => <li key={section.id} className="flex flex-wrap items-center justify-between gap-2">
          <span className="break-words text-sm">{section.name} · {section.startDate} bis {section.endDate}</span>
          {canPlan && <Button type="button" variant="outline" size="sm" disabled={!canEditSection || sectionEditing || sectionBusy} aria-label={`${section.name} bearbeiten`} onClick={() => setSectionForm(section)}>Bearbeiten</Button>}
        </li>)}</ul>}
        {sectionForm && <form onSubmit={event => { event.preventDefault(); void saveSection(); }} className="space-y-3">
          <fieldset disabled={sectionBusy} className="grid min-w-0 gap-3 dialog-sm:grid-cols-2">
            <label className="text-sm">Name des Bauabschnitts<Input value={sectionForm.name} maxLength={120} required onChange={event => setSectionForm({ ...sectionForm, name: event.target.value })} /></label>
            <label className="text-sm">Reihenfolge<Input type="number" min="1" max="999" required value={sectionForm.position || ''} onChange={event => setSectionForm({ ...sectionForm, position: Number(event.target.value) })} /></label>
            <label className="text-sm">Sollstart des Bauabschnitts<Input type="date" value={sectionForm.startDate} required onChange={event => setSectionForm({ ...sectionForm, startDate: event.target.value })} /></label>
            <label className="text-sm">Sollende des Bauabschnitts<Input type="date" value={sectionForm.endDate} min={sectionForm.startDate} required onChange={event => setSectionForm({ ...sectionForm, endDate: event.target.value })} /></label>
          </fieldset>
          {sectionStale && <p role="alert">Der Bauabschnitt wurde geändert. Öffnen Sie den aktuellen Stand erneut zur Bearbeitung.</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!canEditSection || sectionBusy || sectionStale || !sectionPlanValid(sectionForm)}>Bauabschnitt speichern</Button>
            <Button type="button" variant="outline" disabled={sectionBusy} onClick={() => setSectionForm(null)}>Abschnittsformular schließen</Button>
          </div>
        </form>}
      </section>}
      {surfaceOpen && canPlan && <Suspense fallback={<p role="status">Übernahme wird geladen.</p>}>
        <ProjectSurfaceWork projectId={projectId} organizationId={report.organizationId} viewerId={report.viewerId} sections={sections}
          onClose={() => setSurfaceOpen(false)} onSaved={async count => {
            if (!mounted.current) return;
            setSurfaceOpen(false);
            const fresh = await query.refetch();
            if (!mounted.current) return;
            setReview(Boolean(fresh.error));
            setNotice(fresh.error ? 'Aufgaben übernommen. Aufgabenstand erneut laden.' : `${count} Oberflächenaufgabe(n) übernommen.`);
          }} />
      </Suspense>}
      {logisticsOpen && report.scope === 'PROJECT' && <Suspense fallback={<p role="status">Material und Termine werden geladen.</p>}>
        <ProjectSectionLogistics projectId={projectId} organizationId={report.organizationId} viewerId={report.viewerId} sections={sections} tasks={tasks} today={report.today}
          writable={!!canPlan && !query.isFetching} onMaterialsLoaded={setMaterialReport} onClose={() => setLogisticsOpen(false)} onSaved={async () => {
            const fresh = await query.refetch();
            if (fresh.error && mounted.current) { setReview(true); setNotice('Oberflächentermine gespeichert. Aufgabenstand erneut laden.'); }
          }} />
      </Suspense>}
      <CentralProjectCalendar report={report} disabled={busy || review || open || sectionEditing || capacityEditing || !!query.error || query.isFetching} onDirtyChange={setCalendarDirty} onEditingChange={setCalendarEditing} onRefresh={() => query.refetch()} />
      {open && <form className="space-y-3 rounded-md border p-3" onSubmit={event => { event.preventDefault(); void save(); }}>
        <h4 ref={formHeading} tabIndex={-1} className="scroll-mt-4 font-medium">{form.mode === 'create' ? 'Aufgabe anlegen' : form.mode === 'edit' ? 'Aufgabe umplanen' : `Status: ${form.title}`}</h4><FormDraftNotice draft={draft} />
        <DocumentPresence objectId={form.taskId ?? ''} number={form.taskId ?? ''} config={presence}
          active={Boolean(accessToken && canPlan && selected && form.mode === 'edit')}
          mode={busy || review || stale || staleCalendar ? 'viewing' : 'editing'}>
        <fieldset disabled={busy || review} className="grid min-w-0 gap-3 dialog-sm:grid-cols-2">
          {form.mode !== 'status' ? <>
            <DocumentPresenceField field="details" className="grid gap-3 dialog-sm:col-span-2">
            <label className="space-y-1 text-sm dialog-sm:col-span-2">Aufgabentitel<Input aria-label="Aufgabentitel" value={form.title} maxLength={200} onChange={event => setForm({ ...form, title: event.target.value })} required /></label>
            <label className="space-y-1 text-sm dialog-sm:col-span-2">Beschreibung<textarea aria-label="Aufgabenbeschreibung" className="min-h-20 w-full rounded-md border bg-background p-2" value={form.description} maxLength={2000} onChange={event => setForm({ ...form, description: event.target.value })} /></label>
            </DocumentPresenceField>
            <DocumentPresenceField field="schedule" className="grid gap-3 dialog-sm:col-span-2 dialog-sm:grid-cols-2">
            {sections.length > 0 && <label className="space-y-1 text-sm">Bauabschnitt der Aufgabe<select className="h-10 w-full rounded-md border bg-background px-2" value={form.sectionId ?? ''} onChange={event => setForm({ ...form, sectionId: event.target.value })}>
              <option value="">Ohne Bauabschnitt</option>
              {sections.map(section => <option key={section.id} value={section.id}>{section.name}</option>)}
            </select></label>}
            <label className="space-y-1 text-sm">Starttermin<Input ref={startField} aria-label="Starttermin der Aufgabe" type="date" value={form.startDate} onChange={event => setForm({ ...form, startDate: event.target.value })} required /></label>
            <label className="space-y-1 text-sm">Endtermin<Input aria-label="Endtermin der Aufgabe" type="date" value={form.endDate} onChange={event => setForm({ ...form, endDate: event.target.value })} required /></label>
            <label className="space-y-1 text-sm">Puffer nach Endtermin · {dayLabel(form.calendarMode)}<Input aria-label="Puffertage der Aufgabe" type="number" min="0" max="365" step="1" value={form.bufferText} onChange={event => setForm({ ...form, bufferText: event.target.value })} required /></label>
            <label className="space-y-1 text-sm">Geplante Arbeitsstunden · optional<Input aria-label="Planstunden der Aufgabe" value={form.plannedText} maxLength={12} placeholder="z. B. 2:30 oder 2,5" onChange={event => setForm({ ...form, plannedText: event.target.value })} /><span className="text-xs text-muted-foreground">Leer: nicht erfasst. 0:00: ausdrücklich kein Stundenbedarf. Keine Ist-Zeit oder automatische Abrechnung.</span></label>
            <label className="space-y-1 text-sm">Planungstage<select aria-label="Planungstage der Aufgabe" className="h-10 w-full rounded-md border bg-background px-2" value={form.calendarMode} onChange={event => setForm({ ...form, calendarMode: event.target.value as CalendarMode })}><option value="CALENDAR_DAYS">Kalendertage · bisheriges Verhalten</option><option value="WORKING_DAYS" disabled={!report.calendar}>Arbeitstage · gespeicherter Projektkalender</option></select></label>
            </DocumentPresenceField>
            <DocumentPresenceField field="assignment" className="grid gap-3 dialog-sm:col-span-2 dialog-sm:grid-cols-2">
            <label className="space-y-1 text-sm">Zuständig<select ref={assigneeField} aria-label="Zuständig für Aufgabe" className="h-10 w-full rounded-md border bg-background px-2" value={form.assigneeId} onChange={event => setForm({ ...form, assigneeId: event.target.value })}><option value="">Noch nicht zugeordnet</option>{report.people.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}{form.assigneeId && !report.people.some(person => person.id === form.assigneeId) && <option value={form.assigneeId}>Bisherige Zuordnung · nicht mehr verfügbar</option>}</select></label>
            <div className="space-y-2 text-sm dialog-sm:col-span-2">
              <label>Voraussetzungen · maximal 50<select aria-label="Vorgänger hinzufügen" className="h-10 w-full rounded-md border bg-background px-2" value="" disabled={form.predecessorIds.length >= 50} onChange={event => { if (event.target.value) setForm({ ...form, predecessorIds: [...form.predecessorIds, event.target.value].sort() }); }}><option value="">Vorgänger auswählen …</option>{tasks.filter(task => task.id !== form.taskId && !form.predecessorIds.includes(task.id)).map(task => <option key={task.id} value={task.id} disabled={task.status === 'CANCELLED' || taskPredecessorWouldCycle(tasks, form.taskId, task.id)}>{task.title} · {labels[task.status]}</option>)}</select></label>
              <ul className="space-y-1">{form.predecessorIds.map(id => <li key={id} className="flex items-center justify-between gap-2 rounded border p-2"><span className="min-w-0 break-words">{tasks.find(task => task.id === id)?.title ?? 'Vorgänger nicht mehr verfügbar'}</span><Button type="button" size="sm" variant="outline" aria-label={`Vorgänger ${tasks.find(task => task.id === id)?.title ?? id} entfernen`} onClick={() => setForm({ ...form, predecessorIds: form.predecessorIds.filter(key => key !== id) })}>Entfernen</Button></li>)}</ul>
              <p className="text-xs text-muted-foreground">Ende-zu-Anfang: Nach geplantem Ende plus Vorgängerpuffer folgt der nächste Kalender- oder Arbeitstag entsprechend der Folgeaufgabe. Statusfreigabe verlangt erledigte Vorgänger; die Datumsprüfung bleibt eine Planwarnung.</p>
            </div>
            </DocumentPresenceField>
          </> : <label className="space-y-1 text-sm">Neuer Status<select aria-label="Neuer Aufgabenstatus" className="h-10 w-full rounded-md border bg-background px-2" value={form.status} onChange={event => setForm({ ...form, status: event.target.value as TaskStatus })}>{taskStatuses.filter(status => user.role !== 'USER' || ['IN_PROGRESS', 'DONE'].includes(status)).map(status => <option key={status} value={status} disabled={!!selected?.dependencyState.blocked && ['IN_PROGRESS', 'DONE'].includes(status)}>{labels[status]}</option>)}</select></label>}
          {form.mode !== 'create' && <label className="space-y-1 text-sm dialog-sm:col-span-2">Änderungsgrund<Input aria-label="Änderungsgrund der Aufgabe" value={form.reason} maxLength={500} onChange={event => setForm({ ...form, reason: event.target.value })} required /></label>}
        </fieldset>
        </DocumentPresence>
        {dependencyPreview && <DependencyNotice state={dependencyPreview} />}
        {form.mode !== 'status' && plannedMinutes === undefined && <p role="alert">Planstunden minutengenau angeben, z. B. 2:30 oder 2,5. Keine negativen Werte oder Bruchteile einer Minute.</p>}
        {form.mode !== 'status' && previewBuffer && <p className="text-sm">Pufferende · {dayLabel(form.calendarMode)}: {previewBuffer}.</p>}
        {form.mode !== 'status' && form.calendarMode === 'WORKING_DAYS' && report.calendar && [form.startDate, form.endDate].some(date => taskDate(date) && !calendarWorkingDay(date, report.calendar!)) && <p className="text-sm text-amber-700 dark:text-amber-400">Start oder Ende liegt auf einem arbeitsfreien Tag. Termine prüfen; keine automatische Verschiebung.</p>}
        {staleCalendar && <p role="alert">Arbeitskalender fehlt oder wurde geändert. Aufgabe mit aktuellem Kalender erneut öffnen; Eingaben bleiben erhalten.</p>}
        {invalidDependencies && form.mode !== 'status' && <p role="alert">Vorgänger fehlen oder würden einen Kreisverweis erzeugen. Auswahl prüfen.</p>}
        {stale && <p role="alert">Der gespeicherte Stand hat sich geändert. Aktuelle Aufgabe erneut zum Bearbeiten öffnen; Eingaben nicht ungeprüft überschreiben.</p>}
        {alreadyCreated && <p role="status">Dieser Entwurf wurde bereits angelegt. Prüfen Sie die vorhandene Aufgabe; nicht erneut anlegen.</p>}
        {form.mode !== 'status' && !taskPlanValid(plan) && <p className="text-sm text-muted-foreground">Titel und gültigen Zeitraum eingeben. Endtermin nicht vor dem Start; Puffer 0 bis 365 ganze Kalendertage.</p>}
        {canPreviewCapacity && <TaskCapacityPreview organizationId={report.organizationId} viewerId={report.viewerId} projectId={projectId} taskId={selected.id}
          people={report.people} disabled={busy} onSelectAssignee={assigneeId => {
            setForm(previous => ({ ...previous, assigneeId }));
            assigneeField.current?.focus();
          }}
          allowsDate={allowsDate} onSelectDate={period => {
            setForm(previous => ({ ...previous, startDate: period.start, endDate: period.end }));
            startField.current?.focus();
          }}
          unavailable={capacityPreviewUnavailable} draft={capacityPreviewUnavailable || plannedMinutes == null ? null : {
            start: form.startDate, end: form.endDate, assigneeId: form.assigneeId, plannedMinutes, version: selected.version,
            calendarMode: form.calendarMode, calendarVersion: form.calendarMode === 'WORKING_DAYS' ? form.calendarVersion : null,
          }} />}
        <div className="flex flex-wrap gap-2"><Button type="submit" disabled={!canSave}>Aufgabe speichern</Button><Button type="button" variant="outline" disabled={busy} onClick={() => { if (!draft.dirty || confirm('Formular schließen? Ein gesicherter Zwischenentwurf bleibt in dieser Sitzung erhalten.')) setOpen(false); }}>Formular schließen</Button>{alreadyCreated && <Button type="button" variant="outline" disabled={busy || review} onClick={() => begin('create')}>Neuen Entwurf beginnen</Button>}</div>
      </form>}
      <DocumentOverviewPresence documentIds={tasks.map(task => task.id)} active={Boolean(canPlan && !open)}
        roles={presence.roles} fetchOverview={presence.api.overview}>
        {editors => <>
          <TaskTimeline tasks={tasks} sections={sections} today={report.today} editors={editors} impacts={impacts} materialWarnings={materialWarnings}
            onSelectTask={showTask} layoutSettings={layout} />
          <ul aria-label="Geplante Aufgaben" className="space-y-3">{tasks.map(task => (
          <li key={task.id} className={`space-y-2 rounded-md border p-3 ${targetTaskId === task.id ? 'border-primary' : ''}`}>
            <div className="grid min-w-0 items-start gap-2 dialog-sm:grid-cols-[minmax(0,1fr)_auto]">
              <div className="min-w-0">
                <h4 id={taskHeadingId(task.id)} tabIndex={-1} className="break-words rounded-sm font-semibold focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-primary">{task.title}</h4>
                <p className="text-sm text-muted-foreground">{labels[task.status]} · {task.assigneeName ?? 'Noch nicht zugeordnet'}{task.assigneeId && !task.assigneeAvailable ? ' · Zuordnung nicht mehr aktiv' : ''}</p>
              </div>
              {(canPlan || task.canChangeStatus) && <div className="flex min-w-0 flex-wrap gap-2">
                {canPlan && <Button variant="outline" disabled={busy || review || sectionEditing || sectionBusy || calendarEditing || capacityEditing || query.isFetching} aria-label={`Aufgabe ${task.title} umplanen`} onClick={() => begin('edit', task)}>Umplanen</Button>}
                {task.canChangeStatus && <Button variant="outline" disabled={busy || review || sectionEditing || sectionBusy || calendarEditing || capacityEditing || !!query.error || query.isFetching} aria-label={`Status von ${task.title} ändern`} onClick={() => begin('status', task)}>Status ändern</Button>}
              </div>}
            </div>
            {targetTaskId === task.id && returnButton}
            {sections.length > 0 && <p className="text-sm text-muted-foreground">{sections.find(section => section.id === task.sectionId)?.name ?? 'Ohne Bauabschnitt'}</p>}
            {task.surfaceSource && <p className="break-words text-sm text-muted-foreground">Quelle · {task.surfaceSource.label} · Pos. {task.surfaceSource.position}</p>}
            <DocumentEditors editors={editors.get(task.id)} target="die Planung" />
            {task.description && <p className="whitespace-pre-wrap break-words text-sm">{task.description}</p>}
            <p className="text-sm">{task.startDate} bis {task.endDate} · {task.bufferDays} {dayLabel(task.calendarMode)} Puffer bis {task.bufferUntil}</p>
            <p className="text-sm">Planstunden: {formatPlanMinutes(task.plannedMinutes)} · keine Ist-Zeit oder Bauleistungsmessung.</p>
            {(task.calendarWarnings.nonWorkingStart || task.calendarWarnings.nonWorkingEnd) && <p className="text-sm text-amber-700 dark:text-amber-400">Start oder Ende liegt laut aktuellem Arbeitskalender auf einem arbeitsfreien Tag. Termine prüfen.</p>}
            {!!task.predecessorIds?.length && <p className="text-sm">Vorgänger: {task.predecessorIds.map(id => tasks.find(candidate => candidate.id === id)?.title ?? 'Nicht verfügbar').join(', ')}</p>}
            <DependencyNotice state={task.dependencyState} />
            {impacts.get(task.id)?.map(impact => <p key={impact.sourceId} className="text-sm text-amber-700 dark:text-amber-400">
              {impact.source} · {impact.overdue ? 'Rücklauf überfällig. ' : ''}{impact.earliestStart && `Frühester Start laut Rücklauf ${impact.earliestStart}.`}{impact.overdue && impact.earliestStart && ' Datum ist eine Untergrenze bis zur neuen Bestätigung.'}
            </p>)}
            {!['DONE', 'CANCELLED'].includes(task.status) && task.endDate < report.today && <p className="text-sm text-amber-700 dark:text-amber-400">{task.bufferUntil >= report.today ? 'Endtermin überschritten – innerhalb des reservierten Puffers.' : 'Endtermin und Puffer überschritten.'}</p>}
            {report.projectEndDate && task.bufferUntil > report.projectEndDate && task.status !== 'CANCELLED' && <p className="text-sm text-amber-700 dark:text-amber-400">Plan einschließlich Puffer reicht über das Projektende {report.projectEndDate} hinaus. Projekttermine wurden nicht automatisch verschoben.</p>}
            <details className="text-sm"><summary className="cursor-pointer">Änderungen · letzte {Math.min(task.version, 10)} Einträge</summary><ul>{task.changes.map(change => <li key={change.version}>{new Date(change.createdAt).toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })} · {change.reason} · Stand {change.version}</li>)}</ul></details>
          </li>
          ))}</ul>
        </>}
      </DocumentOverviewPresence>
      {!tasks.length && <p className="text-sm">{report.scope === 'SELF' ? 'Keine Ihnen zugewiesenen Aufgaben vorhanden.' : 'Noch keine zentralen Aufgaben vorhanden.'}</p>}
      <CentralProjectCapacity projectId={projectId} disabled={busy || review || open || sectionEditing || sectionBusy || calendarEditing || !!query.error || query.isFetching} onDirtyChange={setCapacityDirty} onEditingChange={setCapacityEditing} />
      <CentralProjectHours projectId={projectId} />
    </fieldset>}
  </section>;
}
