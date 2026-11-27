import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { formatPlanMinutes } from '@/services/api/projectCapacity.api';
import type { TaskCapacityDate } from '@/services/api/taskCapacityPreview.api';

const dateLabel = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeZone: 'UTC' });
const incomplete = (row: TaskCapacityDate) => row.unknownDays + row.missingOtherPlans + row.unallocatedOtherTasks > 0;

export function TaskCapacityDates({ dates, disabled, onSelect }: {
  dates: TaskCapacityDate[]; disabled: boolean; onSelect: (period: TaskCapacityDate) => void;
}) {
  const [shown, setShown] = useState(5);
  const ordered = [...dates].sort((a, b) => Number(incomplete(a)) - Number(incomplete(b))
    || a.overloadMinutes - b.overloadMinutes || a.start.localeCompare(b.start));
  return <section aria-label="Spätere Termine" className="space-y-2 rounded-md border p-3">
    <h6 className="text-sm font-semibold">Spätere Termine</h6>
    <p className="text-xs text-muted-foreground">Geprüft werden spätere Starttermine innerhalb von vier Wochen für dieselbe Person und dieselben Planstunden.</p>
    {!ordered.length ? <p role="status" className="text-sm">Im Suchzeitraum passt kein späterer Termin zu den erfassten Projektvorgaben.</p> : <ul className="divide-y">
      {ordered.slice(0, shown).map(period => {
        const start = dateLabel.format(new Date(period.start)), end = dateLabel.format(new Date(period.end));
        const label = start === end ? start : `${start} bis ${end}`;
        return <li key={period.start} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <div className="min-w-0">
            <p className="font-medium">{label}</p>
            {!!period.overbookedDays && <p className="text-amber-800 dark:text-amber-300">{formatPlanMinutes(period.overloadMinutes)} überplant</p>}
            {!period.overbookedDays && !incomplete(period) && <p>Keine Überplanung · {formatPlanMinutes(period.freeMinutes)} frei</p>}
            {incomplete(period) && <p className="text-muted-foreground">Kapazität wegen fehlender Planungsdaten nur teilweise bewertbar</p>}
          </div>
          <Button type="button" size="sm" variant="outline" disabled={disabled} aria-label={`Termin ${label} in den Entwurf übernehmen`}
            className="h-auto min-h-10 max-w-full whitespace-normal" onClick={() => onSelect(period)}>In Entwurf übernehmen</Button>
        </li>;
      })}
    </ul>}
    {shown < ordered.length && <Button type="button" variant="ghost" size="sm" onClick={() => setShown(value => value + 5)}>Weitere Termine anzeigen</Button>}
  </section>;
}
