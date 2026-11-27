import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useInvalidateProjectCapacity } from '@/hooks/api/useProjects';
import { germanStates, getPlanningCalendar, writePlanningCalendar, type CalendarPeriod, type PlanningCalendar } from '@/services/api/companyPlanning.api';
import { calendarAdvance, taskDate } from '@/services/api/projectTasks.api';

const emptyPeriod: CalendarPeriod = { kind: 'COMPANY_VACATION', start: '', end: '', label: '' };
const dateLabel = new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeZone: 'UTC' });
const periodKind: Record<CalendarPeriod['kind'], string> = { COMPANY_VACATION: 'Betriebsferien', HOLIDAY: 'Zusätzlicher Feiertag' };

export default function CompanyPlanningCalendar({ organizationId, viewerId, start }: { organizationId: string; viewerId: string; start: string }) {
  const client = useQueryClient();
  const invalidateCapacity = useInvalidateProjectCapacity();
  const key = ['company-planning-calendar', organizationId, viewerId];
  const source = useQuery({ queryKey: key, queryFn: ({ signal }) => getPlanningCalendar(organizationId, viewerId, signal), retry: false });
  const [draft, setDraft] = useState<PlanningCalendar | null>(null);
  const [period, setPeriod] = useState<CalendarPeriod | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const pending = useRef(false);
  const value = draft ?? source.data;
  const stale = !!draft && draft.version !== source.data?.version;

  async function save(calendar: PlanningCalendar) {
    if (pending.current || stale || source.isError || (calendar.country === 'DE' && !calendar.region)) return;
    pending.current = true;
    setSaving(true);
    setNotice('');
    try {
      const saved = await writePlanningCalendar(organizationId, viewerId, calendar);
      await client.cancelQueries({ queryKey: key });
      client.setQueryData(key, saved);
      setDraft(null);
      setNotice('Firmenkalender gespeichert.');
      void client.invalidateQueries({ queryKey: ['company-week-plan', organizationId, viewerId] });
      invalidateCapacity();
    } catch {
      setNotice('Speichern konnte nicht bestätigt werden. Prüfen Sie den gespeicherten Stand und versuchen Sie es erneut.');
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return <section className="max-w-4xl space-y-4" aria-label="Firmenkalender">
    {source.isPending && <p role="status">Firmenkalender wird geladen.</p>}
    {source.isError && <p role="alert">Firmenkalender konnte nicht geladen werden.</p>}
    {stale && <p role="alert">Der Firmenkalender wurde in einem anderen Fenster geändert. Laden Sie den gespeicherten Stand.</p>}
    {notice && <p role="status">{notice}</p>}
    <Button type="button" variant="outline" disabled={saving || source.isFetching} onClick={() => {
      setDraft(null);
      setPeriod(null);
      setNotice('');
      void source.refetch();
    }}>Gespeicherten Stand laden</Button>
    {value && <form className="space-y-4" onSubmit={event => {
      event.preventDefault();
      if (draft && !period) void save(draft);
    }}>
      <fieldset className="space-y-4" disabled={saving || source.isError || stale}>
        <div className="rounded-md border p-3">
          <h2 className="mb-2 font-medium">Feiertage am Firmenstandort</h2>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm">Land<select className="block h-11 rounded-md border bg-background px-2" value={value.country ?? ''} onChange={event => {
              const country = (event.target.value || null) as PlanningCalendar['country'];
              setDraft({ ...value, country, region: null });
            }}>
              <option value="">Nur eigene Einträge</option><option value="DE">Deutschland</option><option value="AT">Österreich</option>
            </select></label>
            {value.country === 'DE' && <label className="text-sm">Bundesland<select className="block h-11 rounded-md border bg-background px-2" value={value.region ?? ''}
              required onChange={event => setDraft({ ...value, region: (event.target.value || null) as PlanningCalendar['region'] })}>
              <option value="">Bitte auswählen</option>{Object.entries(germanStates).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select></label>}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">Automatische Feiertage gelten ab 2026. Örtliche Feiertage können Sie unten ergänzen.</p>
        </div>
        <div className="space-y-3 rounded-md border p-3">
          <h2 className="font-medium">Betriebsferien und zusätzliche Feiertage</h2>
          {value.periods.length > 0 && <ul className="divide-y">
            {value.periods.map((entry, index) => <li key={`${entry.start}/${entry.end}/${entry.kind}/${entry.label}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span>{periodKind[entry.kind]} · {entry.label}<span className="block text-xs text-muted-foreground">{dateLabel.format(new Date(entry.start))} bis {dateLabel.format(new Date(entry.end))}</span></span>
              <Button type="button" variant="ghost" size="sm" aria-label={`${entry.label} am ${entry.start} entfernen`}
                onClick={() => setDraft({ ...value, periods: value.periods.filter((_, selected) => selected !== index) })}>Entfernen</Button>
            </li>)}
          </ul>}
          {!period && <Button type="button" variant="outline" disabled={value.periods.length >= 200} onClick={() => setPeriod({ ...emptyPeriod, start, end: start })}>Zeitraum hinzufügen</Button>}
          {period && <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm">Art<select className="block h-11 rounded-md border bg-background px-2" value={period.kind}
              onChange={event => setPeriod({ ...period, kind: event.target.value === 'HOLIDAY' ? 'HOLIDAY' : 'COMPANY_VACATION' })}>
              {Object.entries(periodKind).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
            </select></label>
            <label className="text-sm">Bezeichnung<Input value={period.label} maxLength={100} onChange={event => setPeriod({ ...period, label: event.target.value })} /></label>
            <label className="text-sm">Von<Input type="date" min="1900-01-01" value={period.start} onChange={event => {
              const date = event.target.value;
              setPeriod({ ...period, start: date, end: period.end < date ? date : period.end });
            }} /></label>
            <label className="text-sm">Bis<Input type="date" min={period.start} value={period.end} onChange={event => setPeriod({ ...period, end: event.target.value })} /></label>
            <Button type="button" variant="secondary" disabled={!taskDate(period.start) || !taskDate(period.end) || period.end < period.start} onClick={() => {
              if (period.end > (calendarAdvance(period.start, 365) ?? '9999-12-31')) {
                setNotice('Ein Zeitraum darf höchstens 366 Tage umfassen.');
                return;
              }
              const entry = { ...period, label: period.label.trim() || (period.kind === 'COMPANY_VACATION' ? 'Betriebsurlaub' : 'Feiertag') };
              if (value.periods.some(current => current.start === entry.start && current.end === entry.end && current.kind === entry.kind && current.label === entry.label)) {
                setNotice('Dieser Zeitraum ist bereits eingetragen.');
                return;
              }
              setDraft({ ...value, periods: [...value.periods, entry] });
              setNotice('');
              setPeriod(null);
            }}>Zeitraum übernehmen</Button>
            <Button type="button" variant="ghost" onClick={() => setPeriod(null)}>Abbrechen</Button>
          </div>}
        </div>
        <Button type="submit" disabled={!draft || !!period}>Kalender speichern</Button>
      </fieldset>
    </form>}
  </section>;
}
