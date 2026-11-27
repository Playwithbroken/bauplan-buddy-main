import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { DialogAccountProvider } from '@/contexts/DialogAccountContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormDraftNotice } from '@/components/ui/form-draft-notice';
import { useScopedFormDraft } from '@/hooks/useScopedFormDraft';
import { useProjectCapacity, useWriteUserCapacity } from '@/hooks/api/useProjects';
import { capacityPlanValid, formatPlanMinutes, minuteInput, parsePlanMinutes, type CapacityMember } from '@/services/api/projectCapacity.api';
import { taskDate } from '@/services/api/projectTasks.api';

const weekdays = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
type Props = { projectId: string; disabled: boolean; onDirtyChange: (dirty: boolean) => void; onEditingChange: (editing: boolean) => void };
type Form = { projectId: string; userId: string; version: number; weekly: string[]; exceptions: Array<{ date: string; minutes: number }>; reason: string; date: string; minutes: string };
const formFor = (projectId: string, member?: CapacityMember): Form => ({ projectId, userId: member?.userId ?? '', version: member?.profile?.version ?? 0,
  weekly: member?.profile?.weeklyMinutes.map(minuteInput) ?? Array(7).fill(''), exceptions: [...(member?.profile?.exceptions ?? [])], reason: '', date: '', minutes: '' });
export default function CentralProjectCapacity(props: Props) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const ready = !!(isAuthenticated && !isLoading && user?.id && user.organizationId && user.status === 'ACTIVE' && ['ADMIN', 'MANAGER', 'USER'].includes(user.role));
  const scope = JSON.stringify([props.projectId, user?.id, user?.organizationId, user?.role, ready]);
  return <DialogAccountProvider organizationId={ready ? user.organizationId : undefined} userId={ready ? user.id : undefined}><CapacityEditor key={scope} {...props} ready={ready} /></DialogAccountProvider>;
}
function CapacityEditor({ projectId, disabled, onDirtyChange, onEditingChange, ready }: Props & { ready: boolean }) {
  const { user } = useAuth(), [start, setStart] = useState<string | undefined>(), [days, setDays] = useState<7 | 14 | 28>(14);
  const query = useProjectCapacity(projectId, start, days), mutation = useWriteUserCapacity(), mounted = useRef(true), lock = useRef(false);
  const [form, setForm] = useState(() => formFor(projectId)), [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [review, setReview] = useState(false), [notice, setNotice] = useState(''), [expanded, setExpanded] = useState<string | null>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const report = query.data, valid = ready && report && report.projectId === projectId && report.organizationId === user?.organizationId && report.viewerId === user?.id && report.scope === (user?.role === 'USER' ? 'SELF' : 'PROJECT');
  const members = valid ? report.members : [], selected = members.find(member => member.userId === form.userId);
  const draft = useScopedFormDraft(`work-capacity:${projectId}:${user?.role}:${form.userId}`, open && !!valid, form, value => {
    if (!value || typeof value !== 'object') return false;
    const saved = value as Form;
    if (saved.projectId !== projectId || saved.userId !== form.userId || !Number.isInteger(saved.version) || saved.version < 0 || !Array.isArray(saved.weekly) || saved.weekly.length !== 7 || saved.weekly.some(value => typeof value !== 'string' || value.length > 12)
      || !capacityPlanValid({ weeklyMinutes: [0, 0, 0, 0, 0, 0, 0], exceptions: saved.exceptions }) || typeof saved.reason !== 'string' || saved.reason.length > 500
      || typeof saved.date !== 'string' || (saved.date !== '' && !taskDate(saved.date)) || typeof saved.minutes !== 'string' || saved.minutes.length > 12 || !selected?.canManage) return false;
    setForm({ projectId, userId: saved.userId, version: saved.version, weekly: saved.weekly, exceptions: saved.exceptions, reason: saved.reason, date: saved.date, minutes: saved.minutes }); return true;
  });
  useEffect(() => { onDirtyChange(open && draft.dirty); return () => onDirtyChange(false); }, [open, draft.dirty, onDirtyChange]);
  useEffect(() => { onEditingChange(open || busy || review); return () => onEditingChange(false); }, [open, busy, review, onEditingChange]);
  const weekly = form.weekly.map(parsePlanMinutes), exceptionMinutes = parsePlanMinutes(form.minutes), staged = !!(form.date || form.minutes);
  const plan = { weeklyMinutes: weekly as number[], exceptions: form.exceptions };
  const stale = open && (!selected || form.version !== (selected.profile?.version ?? 0));
  const canSave = !!(valid && !query.error && selected?.canManage && !disabled && !busy && !review && !stale && !staged && capacityPlanValid(plan) && form.reason.trim());
  const refresh = async (confirmed = false) => {
    try { const result = await query.refetch(); if (!mounted.current) return;
      if (result.error || result.data?.projectId !== projectId || result.data.organizationId !== user?.organizationId || result.data.viewerId !== user?.id) throw new Error('refresh');
      setReview(false); if (!confirmed) setNotice('Kapazitätsstand aktualisiert. Entwurf vor erneutem Speichern prüfen.');
    } catch { if (mounted.current) setNotice(confirmed ? 'Kapazität gespeichert – Übersicht noch nicht aktualisiert. Bitte neu laden.' : 'Kapazitätsstand konnte nicht geladen werden. Eingaben bleiben erhalten.'); }
  };
  const save = async () => {
    if (!canSave || lock.current) return;
    lock.current = true; setBusy(true); setNotice('');
    try {
      await mutation.mutateAsync({ projectId, userId: form.userId, data: { ...plan, version: form.version, reason: form.reason.trim() } });
      if (!mounted.current) return;
      const next = formFor(projectId); draft.clear(next); setForm(next); setOpen(false); setReview(true); setNotice('Kapazität gespeichert.'); await refresh(true);
    } catch { if (mounted.current) { setReview(true); setNotice('Kapazitätsspeicherung nicht bestätigt. Eingaben behalten; Stand neu laden und prüfen, nicht blind wiederholen.'); } }
    finally { if (mounted.current) { lock.current = false; setBusy(false); } }
  };
  if (!ready) return <p role="alert">Aktive Firmenanmeldung für Kapazitäten erforderlich.</p>;
  return <section aria-label="Zentrale Kapazitätsplanung" className="dialog-container space-y-3 rounded-md border p-3">
    <h4 className="font-medium">Planstunden und Kapazitäten</h4>
    <p className="text-sm text-muted-foreground">Team dieses Projekts; bekannte Last aus allen offenen Aufgaben aller nicht archivierten, nicht abgeschlossenen Projekte der Firma. Gleichmäßig auf die Aufgabentage verteilt, ohne Pufferstunden. Keine genaue Schichtplanung oder Ist-Zeit. Termine werden nicht verschoben; Kalendereinträge und Ist-Zeiten werden nicht zusätzlich abgezogen.</p>
    <div className="flex flex-wrap items-end gap-2"><label className="text-sm">Zeitraum ab<Input aria-label="Kapazitätszeitraum ab" type="date" value={start ?? (valid ? report.start : '')} disabled={disabled || open || busy || review} onChange={event => { if (taskDate(event.target.value)) setStart(event.target.value); }} /></label><label className="text-sm">Zeitraum<select aria-label="Kapazitätszeitraum Tage" className="h-10 rounded-md border bg-background px-2" value={days} disabled={disabled || open || busy || review} onChange={event => setDays(Number(event.target.value) as 7 | 14 | 28)}>{[7, 14, 28].map(value => <option key={value} value={value}>{value} Tage</option>)}</select></label><Button variant="outline" disabled={busy || query.isFetching} onClick={() => void refresh()}>Kapazitätsstand laden</Button></div>
    {notice && <p role="status" className="text-sm">{notice}</p>}
    {query.isLoading && <p role="status">Zentrale Kapazitäten werden geladen …</p>}
    {!query.isLoading && !valid && <p role="alert">Kapazitätsstand nicht verfügbar. Keine angenommenen 40-Stunden-Wochen oder lokalen Ersatzdaten.</p>}
    {valid && <>
      {query.error && <p role="alert">Zuletzt geladener Kapazitätsstand, nicht aktualisiert. Eingaben bleiben erhalten; Schreiben ist gesperrt.</p>}
      <p className="text-sm">{report.start} bis {report.end} · {report.scope === 'SELF' ? 'Nur Ihre eigene Planung.' : 'Zeitbudgets gelten firmenweit für den jeweiligen Mitarbeiter, nicht zusätzlich je Projekt.'}</p>
      {!!report.unassignedTasks && <p className="text-sm text-amber-700 dark:text-amber-400">{report.unassignedTasks} offene Projektaufgabe(n) ohne Zuständigkeit im Zeitraum – in keiner Mitarbeiterlast enthalten.</p>}
      {open && <form className="space-y-3 rounded border p-3" onSubmit={event => { event.preventDefault(); void save(); }}>
        <h5 className="font-medium">Firmenweite Kapazität: {selected?.name ?? 'Nicht mehr verfügbar'}</h5><FormDraftNotice draft={draft} />
        <fieldset disabled={busy || review || disabled || !!query.error || !selected?.canManage} className="space-y-3">
          <p className="text-sm">Jeden Wochentag ausdrücklich angeben. 0:00 bedeutet keine verfügbare Zeit, leer bedeutet noch nicht erfasst. Stundenformat z. B. 8:00 oder 7,5. Diese Pflege beeinflusst alle Projekte der Firma.</p>
          <div className="grid grid-cols-2 gap-2 dialog-sm:grid-cols-4 dialog-lg:grid-cols-7">{weekdays.map((name, index) => <label className="text-sm" key={name}>{name}<Input aria-label={`Verfügbare Stunden ${name}`} value={form.weekly[index]} maxLength={12} onChange={event => setForm({ ...form, weekly: form.weekly.map((value, i) => i === index ? event.target.value : value) })} placeholder="z. B. 8:00" /></label>)}</div>
          <div className="grid gap-2 dialog-sm:grid-cols-2"><label className="text-sm">Datumsausnahme<Input aria-label="Kapazitätsausnahme Datum" type="date" value={form.date} onChange={event => setForm({ ...form, date: event.target.value })} /></label><label className="text-sm">Verfügbare Stunden<Input aria-label="Kapazitätsausnahme Stunden" value={form.minutes} maxLength={12} onChange={event => setForm({ ...form, minutes: event.target.value })} placeholder="0:00 für nicht verfügbar" /></label></div>
          <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={!taskDate(form.date) || exceptionMinutes === null || exceptionMinutes === undefined || exceptionMinutes > 1440 || form.exceptions.length >= 366 || form.exceptions.some(entry => entry.date === form.date)} onClick={() => setForm({ ...form, exceptions: [...form.exceptions, { date: form.date, minutes: exceptionMinutes! }].sort((a, b) => a.date.localeCompare(b.date)), date: '', minutes: '' })}>Kapazitätsausnahme hinzufügen</Button>{staged && <Button type="button" variant="outline" onClick={() => setForm({ ...form, date: '', minutes: '' })}>Kapazitätsausnahme leeren</Button>}</div>
          <ul className="space-y-1 text-sm">{form.exceptions.map(entry => <li key={entry.date} className="flex flex-wrap items-center justify-between gap-2"><span>{entry.date} · {formatPlanMinutes(entry.minutes)}</span><Button type="button" size="sm" variant="outline" aria-label={`Kapazitätsausnahme ${entry.date} entfernen`} onClick={() => setForm({ ...form, exceptions: form.exceptions.filter(value => value.date !== entry.date) })}>Entfernen</Button></li>)}</ul>
          <label className="block text-sm">Änderungsgrund<Input aria-label="Änderungsgrund der Kapazität" value={form.reason} maxLength={500} onChange={event => setForm({ ...form, reason: event.target.value })} required /></label>
        </fieldset>
        {stale && <p role="alert">Kapazitätsprofil wurde geändert. Eingaben prüfen und aktuellen Stand erneut zum Bearbeiten öffnen.</p>}
        {staged && <p className="text-sm">Angefangene Datumsausnahme hinzufügen oder leeren, bevor Sie speichern.</p>}
        <div className="flex flex-wrap gap-2"><Button type="submit" disabled={!canSave}>Kapazität speichern</Button><Button type="button" variant="outline" disabled={busy} onClick={() => { if (!draft.dirty || confirm('Kapazitätsformular schließen? Der gesicherte Zwischenentwurf bleibt in dieser Sitzung erhalten.')) setOpen(false); }}>Kapazitätsformular schließen</Button></div>
      </form>}
      <ul className="space-y-3">{members.map(member => <li key={member.userId} className="space-y-2 rounded border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{member.name}{!member.memberActive ? ' · Projektzuordnung nicht aktiv' : ''}{!member.accountActive ? ' · Konto nicht aktiv einsetzbar' : ''}</p>{member.canManage && <Button variant="outline" disabled={disabled || open || busy || review || !!query.error || query.isFetching} aria-label={`Kapazität für ${member.name} bearbeiten`} onClick={() => { setForm(formFor(projectId, member)); setOpen(true); setNotice(''); }}>Kapazität pflegen</Button>}</div>
        <dl className="grid gap-2 text-sm dialog-sm:grid-cols-4"><div><dt>Bekannte Firmenlast</dt><dd>{formatPlanMinutes(member.plannedMinutes)}</dd></div><div><dt>Davon dieses Projekt</dt><dd>{formatPlanMinutes(member.projectMinutes)}</dd></div><div><dt>Verfügbar</dt><dd>{formatPlanMinutes(member.availableMinutes)}</dd></div><div><dt>{member.complete ? 'Überlastung an einzelnen Tagen' : 'Bekannte Mindestüberlastung'}</dt><dd className={member.overloadMinutes ? 'font-medium text-amber-700 dark:text-amber-400' : ''}>{formatPlanMinutes(member.overloadMinutes)}</dd></div></dl>
        {!member.complete && <p className="text-sm text-amber-700 dark:text-amber-400">Unvollständige Planung: {member.missingPlans} Aufgabe(n) ohne Planstunden · {member.unallocatedTasks} nicht auf vorgesehene Arbeitstage verteilbar ({formatPlanMinutes(member.unallocatedMinutes)}). Fehlende Kapazität ist nicht 0 Stunden.</p>}
        <Button variant="outline" size="sm" onClick={() => setExpanded(expanded === member.userId ? null : member.userId)}>Tageswerte {expanded === member.userId ? 'ausblenden' : 'anzeigen'}</Button>
          {expanded === member.userId && <div className="overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">Tageskapazitäten für {member.name}</caption><thead><tr><th>Tag</th><th>Firmenlast</th><th>Dieses Projekt</th><th>Verfügbar</th><th>Mindestüberlastung</th></tr></thead><tbody>{member.daily.map(day => <tr key={day.date} className="border-t"><td className="whitespace-nowrap py-2 pr-3">{day.date}{day.closed && <span className="block text-xs text-muted-foreground">Betrieb geschlossen</span>}{day.absent && <span className="block text-xs text-muted-foreground">Abwesend</span>}</td><td>{formatPlanMinutes(day.plannedMinutes)}</td><td>{formatPlanMinutes(day.projectMinutes)}</td><td>{formatPlanMinutes(day.availableMinutes)}</td><td className={day.overloadMinutes ? 'text-amber-700 dark:text-amber-400' : ''}>{formatPlanMinutes(day.overloadMinutes)}</td></tr>)}</tbody></table></div>}
        {member.profile && <details className="text-sm"><summary>Kapazitätsprofil · Stand {member.profile.version}</summary><p>{weekdays.map((name, i) => `${name} ${formatPlanMinutes(member.profile!.weeklyMinutes[i])}`).join(' · ')}</p>{member.profile.exceptions.map(entry => <p key={entry.date}>{entry.date} · {formatPlanMinutes(entry.minutes)}</p>)}{member.profile.changes.map(change => <p key={change.version}>Stand {change.version} · {change.reason} · {new Date(change.createdAt).toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })}</p>)}</details>}
      </li>)}</ul>
      {!members.length && <p className="text-sm">Keine Projektteam-Zuordnung für diese Sicht vorhanden. Keine Kapazität angenommen.</p>}
    </>}
  </section>;
}
