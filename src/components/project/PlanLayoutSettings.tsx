import { planWidths, type PlanLayoutControl, type PlanWidth, planLayoutDetails } from '@/hooks/usePlanLayout';
import { Button } from '@/components/ui/button';

export function PlanLayoutSettings<V extends keyof typeof planLayoutDetails>({ settings, widthLabel }: {
  settings: PlanLayoutControl<V>;
  widthLabel: string;
}) {
  const { layout, details, keys, unavailable, setWidth, setDetail, reset } = settings;
  return <details className="w-full max-w-xl rounded-md border bg-background">
    <summary className="cursor-pointer rounded-md px-3 py-2.5 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
      Ansicht einstellen
    </summary>
    <div className="space-y-3 border-t px-3 py-3">
      <label className="block max-w-56 space-y-1 text-sm">
        <span>{widthLabel}</span>
        <select className="block h-11 w-full rounded-md border bg-background px-2" value={layout.width}
          onChange={event => setWidth(event.target.value as PlanWidth)}>
          {Object.entries(planWidths).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <fieldset className="flex flex-wrap gap-x-4 gap-y-1">
        <legend className="mb-1 text-sm font-medium">Zusatzinfos anzeigen</legend>
        {keys.map(id => <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm" key={id}>
          <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={layout.visible.includes(id)}
            onChange={event => setDetail(id, event.target.checked)} />
          {details[id]}
        </label>)}
      </fieldset>
      <Button type="button" size="sm" variant="outline" onClick={reset}>Standard wiederherstellen</Button>
      {unavailable && <p role="status" className="text-sm">Die Einstellung gilt für dieses Fenster und konnte hier nicht gespeichert werden.</p>}
    </div>
  </details>;
}
