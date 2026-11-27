import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { formatPlanMinutes } from '@/services/api/projectCapacity.api';
import type { WeekRow } from '@/services/api/companyWeekPlan.api';

const dateLabel = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' });
const pageSize = 10;

export function WeekPlanConflicts({ rows, projectId, closedByDate, onShowDay }: {
  rows: WeekRow[]; projectId: string; closedByDate: ReadonlyMap<string, string[]>;
  onShowDay: (personId: string, date: string) => void;
}) {
  const headingId = useId();
  const [shown, setShown] = useState(pageSize);
  const conflicts = rows.flatMap(row => row.daily.flatMap(day =>
    row.id && day.overloadMinutes && (!projectId || day.tasks.some(task => task.projectId === projectId))
      ? [{ personId: row.id, name: row.name, date: day.date, minutes: day.overloadMinutes, absence: day.absence }] : [],
  )).sort((a, b) => a.date.localeCompare(b.date) || b.minutes - a.minutes || a.name.localeCompare(b.name, 'de'));

  if (!conflicts.length) return <p className="text-sm text-muted-foreground">Für diese Auswahl ist keine Überplanung erfasst.</p>;
  return <section aria-labelledby={headingId} className="rounded-lg border p-3">
    <h2 id={headingId} className="font-medium">Überplanungen <span className="ml-1 text-sm text-muted-foreground">({conflicts.length})</span></h2>
    <ul className="mt-2 divide-y">
      {conflicts.slice(0, shown).map(({ personId, name, date, minutes, absence }) => {
        const causes = [...(closedByDate.get(date) ?? []), ...(absence ? [absence === 'VACATION' ? 'Urlaub' : 'Krank'] : [])];
        const day = dateLabel.format(new Date(date));
        return <li key={`${personId}:${date}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-sm">
          <p className="min-w-0 [overflow-wrap:anywhere]"><span className="font-medium">{name}</span> · {day}
            {causes.length > 0 && <span className="block text-xs text-muted-foreground">{causes.join(' · ')}</span>}
          </p>
          <Button type="button" size="sm" variant="outline" className="h-auto min-h-10 max-w-full whitespace-normal"
            aria-label={`Überplanung für ${name} am ${day} im Wochenplan anzeigen`}
            onClick={() => onShowDay(personId, date)}>{formatPlanMinutes(minutes)} · Tag anzeigen</Button>
        </li>;
      })}
    </ul>
    {shown < conflicts.length && <Button type="button" size="sm" variant="outline" onClick={() => setShown(value => value + pageSize)}>Weitere Überplanungen anzeigen</Button>}
  </section>;
}
