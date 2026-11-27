import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormDraftNotice } from '@/components/ui/form-draft-notice';
import { useScopedFormDraft } from '@/hooks/useScopedFormDraft';
import { useWriteProjectCalendar } from '@/hooks/api/useProjects';
import { taskDate, workCalendarPlanValid, type ProjectTasksReport, type WorkCalendarPlan } from '@/services/api/projectTasks.api';

const weekdays = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
type Form = WorkCalendarPlan & { projectId: string; version: number; reason: string; date: string; label: string; working: boolean };
const formFor = (report: ProjectTasksReport): Form => ({ projectId: report.projectId, version: report.calendar?.version ?? 0,
  workingWeekdays: [...(report.calendar?.workingWeekdays ?? [1, 2, 3, 4, 5])], exceptions: [...(report.calendar?.exceptions ?? [])], reason: '', date: '', label: '', working: false });
export default function CentralProjectCalendar({ report, disabled, onDirtyChange, onEditingChange, onRefresh }: {
  report: ProjectTasksReport; disabled: boolean; onDirtyChange: (dirty: boolean) => void; onEditingChange: (editing: boolean) => void;
  onRefresh: () => Promise<{ data?: ProjectTasksReport; error?: unknown }>;
}) {
  const mutation = useWriteProjectCalendar(), mounted = useRef(true), lock = useRef(false);
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [review, setReview] = useState(false), [notice, setNotice] = useState('');
  const [form, setForm] = useState(() => formFor(report));
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const draft = useScopedFormDraft(`project-work-calendar:${report.projectId}`, open, form, value => {
    if (!value || typeof value !== 'object') return false;
    const saved = value as Form;
    if (saved.projectId !== report.projectId || !Number.isInteger(saved.version) || saved.version < 0 || !Array.isArray(saved.workingWeekdays)
      || !saved.workingWeekdays.every(value => Number.isInteger(value) && value >= 1 && value <= 7) || new Set(saved.workingWeekdays).size !== saved.workingWeekdays.length
      || !workCalendarPlanValid({ workingWeekdays: saved.workingWeekdays.length ? saved.workingWeekdays : [1], exceptions: saved.exceptions })
      || typeof saved.reason !== 'string' || saved.reason.length > 500 || typeof saved.label !== 'string' || saved.label.length > 120
      || typeof saved.date !== 'string' || (saved.date !== '' && !taskDate(saved.date)) || typeof saved.working !== 'boolean') return false;
    setForm({ projectId: saved.projectId, version: saved.version, workingWeekdays: saved.workingWeekdays, exceptions: saved.exceptions,
      reason: saved.reason, date: saved.date, label: saved.label, working: saved.working }); return true;
  });
  useEffect(() => { onDirtyChange(open && draft.dirty); return () => onDirtyChange(false); }, [open, draft.dirty, onDirtyChange]);
  useEffect(() => { onEditingChange(open || busy || review); return () => onEditingChange(false); }, [open, busy, review, onEditingChange]);
  const writable = report.scope === 'PROJECT' && report.canPlan, stale = form.version !== (report.calendar?.version ?? 0);
  const staged = !!(form.date || form.label || form.working);
  const canSave = writable && !disabled && open && !busy && !review && !stale && !staged && workCalendarPlanValid(form) && !!form.reason.trim();
  const refresh = async (confirmed = false) => {
    try {
      const result = await onRefresh(); if (!mounted.current) return;
      if (result.error || result.data?.projectId !== report.projectId || result.data.organizationId !== report.organizationId || result.data.viewerId !== report.viewerId) throw new Error('refresh');
      setReview(false); if (!confirmed) setNotice('Kalenderstand aktualisiert. Entwurf vor erneutem Speichern prüfen.');
    } catch { if (mounted.current) setNotice(confirmed ? 'Kalender gespeichert – Aufgabenstand noch nicht aktualisiert. Bitte neu laden.' : 'Kalenderstand konnte nicht geladen werden. Eingaben bleiben erhalten.'); }
  };
  const save = async () => {
    if (!canSave || lock.current) return;
    lock.current = true; setBusy(true); setNotice('');
    try {
      await mutation.mutateAsync({ projectId: report.projectId, data: { version: form.version, reason: form.reason.trim(), workingWeekdays: [...form.workingWeekdays].sort((a, b) => a - b), exceptions: [...form.exceptions].sort((a, b) => a.date.localeCompare(b.date)) } });
      if (!mounted.current) return;
      const next = formFor(report); draft.clear(next); setForm(next); setOpen(false); setReview(true); setNotice('Arbeitskalender gespeichert.'); await refresh(true);
    } catch { if (mounted.current) { setReview(true); setNotice('Kalenderspeicherung nicht bestätigt. Eingaben behalten; Stand neu laden und prüfen, nicht blind wiederholen.'); } }
    finally { if (mounted.current) { lock.current = false; setBusy(false); } }
  };
  return <section className="dialog-container space-y-3 rounded-md border p-3" aria-label="Projekt-Arbeitskalender">
    <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-medium">Arbeitskalender</h4>{writable && !open && <Button variant="outline" disabled={disabled || busy || review} onClick={() => { const next = formFor(report); setForm(next); setOpen(true); setNotice(''); }}>{report.calendar ? 'Arbeitskalender anpassen' : 'Arbeitskalender einrichten'}</Button>}</div>
    <p className="text-sm text-muted-foreground">{report.calendar ? `Stand ${report.calendar.version} · Arbeitstage: ${report.calendar.workingWeekdays.map(day => weekdays[day - 1]).join(', ')} · ${report.calendar.exceptions.length} Datumsausnahmen` : 'Noch kein Arbeitskalender gespeichert. Bestehende Aufgaben bleiben bei Kalendertagen.'} Feiertage und Betriebsferien ausdrücklich pflegen; kein automatischer Feiertagsimport, keine persönlichen Urlaube oder Kapazitätsprüfung.</p>
    {notice && <p role="status" className="text-sm">{notice}</p>}
    {review && <Button variant="outline" disabled={busy} onClick={() => void refresh()}>Kalenderstand neu laden</Button>}
    {report.calendar && <details className="text-sm"><summary>Gespeicherte Datumsausnahmen{report.scope === 'PROJECT' ? ' und Änderungen' : ''}</summary><ul>{report.calendar.exceptions.map(entry => <li key={entry.date}>{entry.date} · {entry.working ? 'Arbeitstag' : 'Arbeitsfrei'} · {entry.label}</li>)}</ul>{report.calendar.changes.map(change => <p key={change.version}>Stand {change.version} · {change.reason} · {new Date(change.createdAt).toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })}</p>)}</details>}
    {open && <form className="space-y-3" onSubmit={event => { event.preventDefault(); void save(); }}>
      <FormDraftNotice draft={draft} />
      <fieldset disabled={busy || review || disabled || !writable} className="space-y-3">
        <legend className="text-sm font-medium">Wochenarbeitstage</legend>
        <div className="flex flex-wrap gap-3">{weekdays.map((name, index) => <label key={name} className="flex items-center gap-1 text-sm"><input type="checkbox" aria-label={`Arbeitstag ${name}`} checked={form.workingWeekdays.includes(index + 1)} onChange={event => setForm({ ...form, workingWeekdays: event.target.checked ? [...form.workingWeekdays, index + 1].sort((a, b) => a - b) : form.workingWeekdays.filter(day => day !== index + 1) })} />{name}</label>)}</div>
        <p className="text-xs text-muted-foreground">Mindestens ein Wochenarbeitstag. Kalenderänderungen berechnen Arbeitstagspuffer und Warnungen neu, verschieben aber keine eingetragenen Termine.</p>
        <div className="grid gap-2 dialog-sm:grid-cols-3"><label className="text-sm">Datum<Input aria-label="Kalenderausnahme Datum" type="date" value={form.date} onChange={event => setForm({ ...form, date: event.target.value })} /></label><label className="text-sm">Bezeichnung<Input aria-label="Kalenderausnahme Bezeichnung" maxLength={120} value={form.label} onChange={event => setForm({ ...form, label: event.target.value })} /></label><label className="text-sm">Ausnahme<select aria-label="Kalenderausnahme Art" className="h-10 w-full rounded-md border bg-background px-2" value={String(form.working)} onChange={event => setForm({ ...form, working: event.target.value === 'true' })}><option value="false">Arbeitsfrei</option><option value="true">Zusätzlicher Arbeitstag</option></select></label></div>
        <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={form.exceptions.length >= 366 || !workCalendarPlanValid({ workingWeekdays: [1], exceptions: [...form.exceptions, { date: form.date, label: form.label, working: form.working }] })} onClick={() => setForm({ ...form, exceptions: [...form.exceptions, { date: form.date, label: form.label.trim(), working: form.working }].sort((a, b) => a.date.localeCompare(b.date)), date: '', label: '', working: false })}>Datumsausnahme hinzufügen</Button>{staged && <Button type="button" variant="outline" onClick={() => setForm({ ...form, date: '', label: '', working: false })}>Ausnahmeeingabe leeren</Button>}</div>
        <ul className="space-y-1 text-sm">{form.exceptions.map(entry => <li key={entry.date} className="flex flex-wrap items-center justify-between gap-2 rounded border p-2"><span>{entry.date} · {entry.working ? 'Arbeitstag' : 'Arbeitsfrei'} · {entry.label}</span><Button type="button" size="sm" variant="outline" aria-label={`Datumsausnahme ${entry.date} entfernen`} onClick={() => setForm({ ...form, exceptions: form.exceptions.filter(value => value.date !== entry.date) })}>Entfernen</Button></li>)}</ul>
        <label className="block text-sm">Änderungsgrund<Input aria-label="Änderungsgrund des Arbeitskalenders" value={form.reason} maxLength={500} onChange={event => setForm({ ...form, reason: event.target.value })} required /></label>
      </fieldset>
      {stale && <p role="alert">Kalenderstand hat sich geändert. Eingaben behalten und aktuellen Kalender erneut zum Bearbeiten öffnen.</p>}
      {staged && <p className="text-sm">Datumsausnahme hinzufügen oder Eingabe leeren, bevor Sie den Kalender speichern.</p>}
      <div className="flex flex-wrap gap-2"><Button type="submit" disabled={!canSave}>Arbeitskalender speichern</Button><Button type="button" variant="outline" disabled={busy} onClick={() => { if (!draft.dirty || confirm('Kalenderformular schließen? Der gesicherte Zwischenentwurf bleibt in dieser Sitzung erhalten.')) setOpen(false); }}>Kalenderformular schließen</Button></div>
    </form>}
  </section>;
}
