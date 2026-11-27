import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { discardWeekPlanSnapshot, newWeekPlanToken, storeWeekPlanSnapshot, type WeekPlanSnapshot } from '@/domain/weekPlanNavigation';

export default function PlanWindowButton({ route, title, weekPlan }: { route: string; title: string; weekPlan?: WeekPlanSnapshot }) {
  const [blocked, setBlocked] = useState(false);
  const nativeViews = useRef(new Map<string, string>());
  function prepare(native = false) {
    if (!weekPlan) return { route };
    const signature = JSON.stringify(weekPlan);
    const known = native ? nativeViews.current.get(signature) : undefined;
    const token = known ?? newWeekPlanToken();
    if (!storeWeekPlanSnapshot(token, weekPlan)) return { route };
    if (native) {
      const views = nativeViews.current;
      views.delete(signature);
      views.set(signature, token);
      if (views.size > 8) views.delete(views.keys().next().value!);
    }
    return { route: `${route}?view=${token}`, token };
  }
  async function open() {
    setBlocked(false);
    const launch = prepare(Boolean(window.desktop?.openTearOff));
    try {
      if (window.desktop?.openTearOff) {
        const result = await window.desktop.openTearOff(launch.route, title, 1240, 840);
        if (!result.ok) throw new Error('window unavailable');
        return;
      }
      const url = new URL(window.location.href);
      url.search = '';
      url.hash = launch.route;
      const child = window.open('about:blank', '_blank', 'popup,width=1240,height=840');
      if (!child) throw new Error('window blocked');
      child.opener = null;
      child.location.replace(url.href);
    } catch {
      if (launch.token) discardWeekPlanSnapshot(launch.token);
      setBlocked(true);
    }
  }

  return <div className="space-y-2">
    <Button type="button" variant="outline" onClick={() => void open()}>{title} in separatem Fenster öffnen</Button>
    {blocked && <p role="status" className="text-sm">Das Planungsfenster konnte nicht geöffnet werden. {window.desktop?.openTearOff
      ? 'Prüfen Sie die geöffneten Programmfenster und versuchen Sie es erneut.'
      : <a className="underline" href={`#${route}`} target="_blank" rel="noopener noreferrer"
        onClick={event => { event.currentTarget.href = `#${prepare().route}`; }}>{title} als Tab öffnen</a>}</p>}
  </div>;
}
