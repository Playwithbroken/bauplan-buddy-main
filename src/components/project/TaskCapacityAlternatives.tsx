import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { formatPlanMinutes } from '@/services/api/projectCapacity.api';
import type { TaskCapacityAlternative } from '@/services/api/taskCapacityPreview.api';

const hasGaps = (row: TaskCapacityAlternative) => row.unknownDays > 0 || row.missingOtherPlans > 0 || row.unallocatedOtherTasks > 0;

export function TaskCapacityAlternatives({ alternatives, people, onSelect, disabled }: {
  alternatives: TaskCapacityAlternative[]; people: { id: string; name: string }[]; onSelect: (assigneeId: string) => void;
  disabled: boolean;
}) {
  const [shown, setShown] = useState(5);
  const byPerson = new Map(people.map(person => [person.id, person.name]));
  const order = alternatives.flatMap(row => {
    const name = byPerson.get(row.assigneeId);
    return name ? [{ ...row, name }] : [];
  }).sort((a, b) => Number(hasGaps(a)) - Number(hasGaps(b)) || a.overloadMinutes - b.overloadMinutes
    || b.freeMinutes - a.freeMinutes || a.name.localeCompare(b.name, 'de') || a.assigneeId.localeCompare(b.assigneeId));
  return <section aria-label="Alternativen im Projektteam" className="space-y-2 rounded-md border p-3">
    <h6 className="text-sm font-semibold">Alternativen im Projektteam</h6>
    <p className="text-xs text-muted-foreground">Verglichen werden die Tage, an denen die Aufgabe Stunden beansprucht.</p>
    {order.length === 0 ? <p role="status" className="text-sm">Im aktuellen Projektteam sind keine weiteren Personen für den Vergleich verfügbar.</p> : <>
      <ul className="divide-y">
        {order.slice(0, shown).map(row => <li key={row.assigneeId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <p className="font-medium">{row.name}</p>
            {row.overbookedDays > 0 && <p className="text-amber-800 dark:text-amber-300">{formatPlanMinutes(row.overloadMinutes)} überplant · {row.overbookedDays} {row.overbookedDays === 1 ? 'Tag' : 'Tage'}</p>}
            {!row.overbookedDays && !hasGaps(row) && <p>Keine Überplanung · {formatPlanMinutes(row.freeMinutes)} frei nach Zuordnung</p>}
            {row.unknownDays > 0 && <p className="text-muted-foreground">Verfügbare Stunden offen: {row.unknownDays} {row.unknownDays === 1 ? 'Tag' : 'Tage'}</p>}
            {row.missingOtherPlans > 0 && <p className="text-muted-foreground">Andere Aufgaben ohne Planstunden: {row.missingOtherPlans}</p>}
            {row.unallocatedOtherTasks > 0 && <p className="text-muted-foreground">Andere Aufgaben ohne planbaren Arbeitstag: {row.unallocatedOtherTasks}</p>}
          </div>
          <Button type="button" size="sm" variant="outline" disabled={disabled} aria-label={`${row.name} in den Entwurf übernehmen`}
            className="h-auto min-h-10 max-w-full whitespace-normal" onClick={() => onSelect(row.assigneeId)}>In Entwurf übernehmen</Button>
        </li>)}
      </ul>
      {shown < order.length && <Button type="button" size="sm" variant="ghost" onClick={() => setShown(value => value + 5)}>Weitere Personen anzeigen</Button>}
    </>}
  </section>;
}
