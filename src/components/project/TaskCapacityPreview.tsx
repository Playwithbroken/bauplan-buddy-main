import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { formatPlanMinutes } from '@/services/api/projectCapacity.api';
import { getTaskCapacityPreview, type TaskCapacityDate, type TaskCapacityDraft, type TaskCapacityMode, type TaskCapacityResult } from '@/services/api/taskCapacityPreview.api';
import { TaskCapacityAlternatives } from './TaskCapacityAlternatives';
import { TaskCapacityDates } from './TaskCapacityDates';

const dateLabel = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' });
type PreviewState = { key: string; data?: TaskCapacityResult; activity?: TaskCapacityMode; error?: TaskCapacityMode };
const additionalChecks = {
  team: { pending: 'Kapazitäten im Projektteam werden verglichen …', failed: 'Die Alternativen im Projektteam konnten nicht geladen werden.' },
  dates: { pending: 'Spätere Termine werden geprüft …', failed: 'Spätere Termine konnten nicht geladen werden.' },
};

export function TaskCapacityPreview({ organizationId, viewerId, projectId, taskId, draft, unavailable, people, onSelectAssignee, allowsDate, onSelectDate, disabled }: {
  organizationId: string; viewerId: string; projectId: string; taskId: string;
  draft: TaskCapacityDraft | null; unavailable?: string; people: { id: string; name: string }[]; onSelectAssignee: (assigneeId: string) => void;
  allowsDate: (period: TaskCapacityDate) => boolean; onSelectDate: (period: TaskCapacityDate) => void;
  disabled: boolean;
}) {
  const key = JSON.stringify([organizationId, viewerId, projectId, taskId, draft]);
  const request = useRef<AbortController | null>(null);
  const [response, setResponse] = useState<PreviewState | null>(null);
  useEffect(() => {
    setResponse(null);
    return () => request.current?.abort();
  }, [key]);
  const current = draft && response?.key === key ? response : null;
  async function check(activity: TaskCapacityMode = 'single') {
    if (!draft || disabled) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const previous = activity !== 'single' && current?.data ? { ...current.data, alternatives: undefined, dateAlternatives: undefined } : undefined;
    setResponse({ key, activity, data: previous });
    try {
      const data = await getTaskCapacityPreview(organizationId, viewerId, projectId, taskId, draft, controller.signal, activity);
      if (!controller.signal.aborted) setResponse({ key, data });
    } catch {
      if (!controller.signal.aborted) setResponse({ key, error: activity, data: previous });
    }
  }
  const data = current?.data;
  const canCompare = data && data.plannedMinutes > 0 && !data.unallocatedProposal;
  const days = data?.days.filter(day => day.proposedTaskMinutes > 0 || day.beforeMinutes !== day.afterMinutes) ?? [];
  const overloadedDays = days.filter(day => day.availableMinutes !== null && day.afterMinutes > day.availableMinutes);
  const overloaded = overloadedDays.length;
  const worsened = overloadedDays.filter(day => day.afterMinutes > day.beforeMinutes).length;
  return <section aria-label="Kapazitätsvorschau der Aufgabe" className="space-y-3 rounded-lg border p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h5 className="font-medium">Kapazität nach der Änderung</h5>
      <Button type="button" variant="outline" disabled={disabled || !draft || !!current?.activity} onClick={() => void check()}>
        {data ? 'Kapazität erneut prüfen' : 'Kapazität prüfen'}
      </Button>
    </div>
    <p className="text-sm text-muted-foreground">{unavailable
      ?? 'Vergleich für die ausgewählte Person im neuen Zeitraum, einschließlich ihrer Aufgaben aus anderen Projekten.'}</p>
    {current?.activity === 'single' && <p role="status" className="text-sm">Kapazität wird geprüft …</p>}
    {current?.error === 'single' && <p role="alert" className="text-sm">Kapazität konnte nicht geprüft werden. Lade den Aufgabenstand neu, falls die Aufgabe oder der Kalender inzwischen geändert wurde.</p>}
    {data && <>
      <div role="status" className="space-y-1 text-sm">
        {overloaded > 0 && <p className="font-medium text-amber-800 dark:text-amber-300">{overloaded} {overloaded === 1 ? 'Tag mit Überplanung' : 'Tage mit Überplanung'} nach der Änderung.</p>}
        {worsened > 0 && <p>Davon {worsened} {worsened === 1 ? 'Tag' : 'Tage'} neu oder stärker überplant.</p>}
        {days.some(day => day.availableMinutes === null) && <p>Für mindestens einen Tag fehlen verfügbare Stunden aus dem Arbeitszeitprofil.</p>}
        {days.length > 0 && !overloaded && days.every(day => day.availableMinutes !== null) && <p>Mit den erfassten Stunden ist an den betroffenen Tagen keine Überplanung sichtbar.</p>}
        {data.unallocatedProposal && <p>Der gewählte Zeitraum enthält laut Projektkalender keinen Arbeitstag für die geplanten Stunden.</p>}
        {!days.length && !data.unallocatedProposal && <p>Im neuen Zeitraum ändert sich kein Tageswert.</p>}
        {data.missingOtherPlans > 0 && <p>Andere Aufgaben ohne Planstunden: {data.missingOtherPlans}.</p>}
        {data.unallocatedOtherTasks > 0 && <p>Andere Aufgaben ohne planbaren Arbeitstag: {data.unallocatedOtherTasks}.</p>}
      </div>
      {days.length > 0 && <div role="region" aria-label="Täglicher Kapazitätsvergleich" tabIndex={0} className="max-h-64 overflow-auto rounded-md border">
        <table className="w-full min-w-[26rem] text-left text-sm">
          <thead className="sticky top-0 bg-muted"><tr>{['Tag', 'Verfügbar', 'Bisher geplant', 'Danach geplant', 'Danach überplant'].map(label =>
            <th scope="col" key={label} className="px-2 py-2">{label}</th>)}</tr></thead>
          <tbody>{days.map(day => {
            const excess = day.availableMinutes === null ? null : Math.max(0, day.afterMinutes - day.availableMinutes);
            return <tr key={day.date} className="border-t">
              <th scope="row" className="whitespace-nowrap px-2 py-2">{dateLabel.format(new Date(day.date))}
                {(day.closed || day.absent) && <span className="block whitespace-normal text-xs font-normal text-muted-foreground">{day.closed ? 'Firma geschlossen' : 'Abwesend'}</span>}
              </th>
              <td className="px-2 py-2 tabular-nums">{day.availableMinutes === null ? 'Offen' : formatPlanMinutes(day.availableMinutes)}</td>
              <td className="px-2 py-2 tabular-nums">{formatPlanMinutes(day.beforeMinutes)}</td>
              <td className="px-2 py-2 tabular-nums">{formatPlanMinutes(day.afterMinutes)}</td>
              <td className={`px-2 py-2 tabular-nums ${excess ? 'font-semibold text-amber-800 dark:text-amber-300' : ''}`}>{excess === null ? 'Offen' : formatPlanMinutes(excess)}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>}
      {canCompare && <div className="flex flex-wrap gap-2">
        {people.some(person => person.id !== data.assigneeId) && <Button type="button" variant="outline" disabled={disabled || !!current?.activity} onClick={() => void check('team')}>
          {data.alternatives ? 'Projektteam erneut vergleichen' : 'Projektteam vergleichen'}
        </Button>}
        <Button type="button" variant="outline" disabled={disabled || !!current?.activity} onClick={() => void check('dates')}>
          {data.dateAlternatives ? 'Spätere Termine erneut prüfen' : 'Spätere Termine suchen'}
        </Button>
      </div>}
      {current?.activity && current.activity !== 'single' && <p role="status" className="text-sm">{additionalChecks[current.activity].pending}</p>}
      {current?.error && current.error !== 'single' && <p role="alert" className="text-sm">{additionalChecks[current.error].failed} Die bisherige Kapazitätsprüfung bleibt sichtbar.</p>}
      {data.alternatives && <TaskCapacityAlternatives alternatives={data.alternatives} people={people} onSelect={onSelectAssignee} disabled={disabled} />}
      {data.dateAlternatives && <TaskCapacityDates dates={data.dateAlternatives.filter(allowsDate)} onSelect={onSelectDate} disabled={disabled} />}
    </>}
  </section>;
}
