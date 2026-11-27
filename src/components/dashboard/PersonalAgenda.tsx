import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/services/apiClient';
import { getPersonalAgenda, getAgendaOptions, createAgendaEntry, changeAgendaStatus, validAgendaDate, berlinToday, type AgendaEntry, type AgendaOptions, type AgendaReport } from '@/services/api/personalAgenda.api';
const labelDate = (date: string) => new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(date + 'T00:00:00Z'));
type Props = { full?: boolean; initialProjectId?: string };
export default function PersonalAgenda(props: Props) {
  const { user } = useAuth();
  if (!user?.organizationId || !['ADMIN', 'MANAGER', 'USER'].includes(user.role)) return null;
  return <AgendaContent key={`${user.organizationId}/${user.id}/${user.role}`} {...props} organizationId={user.organizationId} viewerId={user.id} manager={['ADMIN', 'MANAGER'].includes(user.role)} />;
}
function AgendaContent({ organizationId, viewerId, manager, full = false, initialProjectId }: Props & { organizationId: string; viewerId: string; manager: boolean }) {
  const [today, setToday] = useState(berlinToday);
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const date = pickedDate ?? today;
  const [scope, setScope] = useState<'SELF' | 'COMPANY'>('SELF');
  const [report, setReport] = useState<AgendaReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [mutationError, setMutationError] = useState('');
  const [options, setOptions] = useState<AgendaOptions | null>(null);
  const [optionsFailed, setOptionsFailed] = useState(false);
  const [optionsRevision, setOptionsRevision] = useState(0);
  const [showForm, setShowForm] = useState(Boolean(initialProjectId));
  const [formDate, setFormDate] = useState(today);
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState(initialProjectId ?? '');
  const [assignees, setAssignees] = useState<string[]>([]);
  const [allDay, setAllDay] = useState(false);
  const [start, setStart] = useState('08:30'); const [end, setEnd] = useState('09:00');
  const [statusAction, setStatusAction] = useState<{ entry: AgendaEntry; status: 'COMPLETED' | 'CANCELLED' } | null>(null);
  const [reason, setReason] = useState('');
  const mounted = useRef(true), readController = useRef<AbortController | null>(null);
  const busyRef = useRef(false);
  const contextKey = `${date}/${scope}`;
  const currentContext = useRef(contextKey); currentContext.current = contextKey;
  const createKey = useRef<{ payload: string; key: string } | null>(null);
  useEffect(() => {
    const update = () => setToday(berlinToday()); const timer = window.setInterval(update, 30000);
    window.addEventListener('focus', update); document.addEventListener('visibilitychange', update);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', update); document.removeEventListener('visibilitychange', update); };
  }, []);
  const load = useCallback(async () => {
    if (!mounted.current || currentContext.current !== contextKey) return;
    readController.current?.abort(); const controller = new AbortController(); readController.current = controller;
    setReport(null); setFailed(false); setLoading(true);
    try {
      const data = await getPersonalAgenda(organizationId, viewerId, date, scope, { signal: controller.signal });
      if (!controller.signal.aborted && mounted.current) setReport(data);
    } catch { if (!controller.signal.aborted && mounted.current) setFailed(true); }
    finally { if (!controller.signal.aborted && mounted.current) setLoading(false); }
  }, [organizationId, viewerId, date, scope, contextKey]);
  const latestLoad = useRef(load); latestLoad.current = load;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; readController.current?.abort(); }; }, []);
  useEffect(() => { setStatusAction(null); void load(); return () => readController.current?.abort(); }, [load]);
  useEffect(() => {
    if (!full || !showForm) return;
    let active = true; const controller = new AbortController(); setOptions(null); setOptionsFailed(false);
    void getAgendaOptions(organizationId, viewerId, { signal: controller.signal }).then(data => {
      if (active) { setOptions(data); setAssignees(previous => previous.length ? previous.filter(id => data.people.some(person => person.id === id)) : [data.selfId]); }
    }).catch(() => { if (active) setOptionsFailed(true); });
    return () => { active = false; controller.abort(); };
  }, [full, showForm, organizationId, viewerId, optionsRevision]);
  const run = async (operation: () => Promise<unknown>, success: string, reset: () => void) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true); setMutationError(''); setNotice('');
    try { await operation(); if (!mounted.current) return; reset(); setNotice(success); await latestLoad.current(); }
    catch (error) { if (mounted.current) setMutationError(error instanceof ApiError && error.statusCode === 409 ? 'Konflikt: Der Terminstand oder die Zuordnung hat sich geändert. Bitte aktualisieren und prüfen.' : 'Die Änderung wurde nicht bestätigt. Eingaben bleiben erhalten; bitte Verbindung und Berechtigung prüfen.'); }
    finally { busyRef.current = false; if (mounted.current) setBusy(false); }
  };
  const submit = () => {
    const body = { title: title.trim(), description: description.trim(), location: location.trim(), date: formDate, startTime: allDay ? null : start, endTime: allDay ? null : end,
      projectId: projectId || null, assigneeIds: [...assignees].sort() };
    const payload = JSON.stringify(body); if (createKey.current?.payload !== payload) createKey.current = { payload, key: crypto.randomUUID() };
    void run(() => createAgendaEntry({ ...body, requestKey: createKey.current!.key }), `Termin für ${labelDate(formDate)} zentral gespeichert. Er erscheint bei den zugeordneten Konten.`,
      () => { setTitle(''); setDescription(''); setLocation(''); setShowForm(false); createKey.current = null; });
  };
  const currentReport = report?.date === date && report.scope === scope ? report : null;
  const active = currentReport?.entries.filter(entry => entry.status === 'SCHEDULED') ?? [];
  const visible = full ? currentReport?.entries ?? [] : active.slice(0, 5);
  const validTime = allDay || /^([01]\d|2[0-3]):[0-5]\d$/.test(start) && /^([01]\d|2[0-3]):[0-5]\d$/.test(end) && end > start;
  return <section aria-label={full ? 'Zentrale Terminplanung' : 'Heute auf Ihrer Agenda'} className="min-w-0 space-y-4 rounded-xl border bg-card p-4 sm:p-5">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">{full ? 'Ihre Termine' : 'Heute auf Ihrer Agenda'}</h2><p className="mt-1 text-sm text-muted-foreground">{labelDate(date)} · Europe/Berlin</p></div><div className="flex flex-wrap gap-2">
      <Button size="sm" variant="outline" disabled={loading || busy} onClick={() => { setStatusAction(null); void load(); }}>Agenda aktualisieren</Button>
      {full ? <Button size="sm" disabled={busy || loading || failed} aria-expanded={showForm} onClick={() => { setShowForm(!showForm); setFormDate(date); setStatusAction(null); setMutationError(''); }}>{showForm ? 'Terminerfassung schließen' : 'Termin erstellen'}</Button>
        : <Button size="sm" asChild><Link to="/calendar">Termine öffnen</Link></Button>}</div></header>
    <p className="text-xs leading-relaxed text-muted-foreground">{scope === 'SELF' ? 'Nur Ihnen zugeordnete oder von Ihnen erstellte Termine aus Ihrer Firma.' : 'Firmenagenda · alle zentralen Termine Ihrer Firma. Nur für ADMIN und MANAGER.'}</p>
    {full && <div className="flex flex-wrap items-end gap-3"><label className="min-w-0 space-y-1 text-sm">Tag<Input aria-label="Tag der Agenda" type="date" value={date} disabled={busy} onInput={event => { const value = event.currentTarget.value; if (validAgendaDate(value)) setPickedDate(value === today ? null : value); }} /></label><Button size="sm" variant="outline" disabled={busy} onClick={() => setPickedDate(null)}>Heute</Button>
      {manager && <label className="space-y-1 text-sm">Ansicht<select aria-label="Agenda-Sichtbereich" disabled={busy} value={scope} onChange={event => setScope(event.target.value as 'SELF' | 'COMPANY')} className="block h-10 max-w-full rounded-md border bg-background px-2"><option value="SELF">Meine Termine</option><option value="COMPANY">Firmenagenda</option></select></label>}</div>}
    {loading && <p role="status" className="text-sm text-muted-foreground">Ihre zentralen Termine werden geladen …</p>}
    {failed && <div role="alert" className="space-y-2 rounded-md border border-destructive/40 p-3 text-sm"><p>Agenda nicht verfügbar. Es werden keine Beispieltermine oder lokalen Ersatzdaten angezeigt.</p><Button size="sm" variant="outline" onClick={() => void load()}>Agenda erneut laden</Button></div>}
    {notice && <p role="status" className="rounded-md border bg-muted/20 p-3 text-sm">{notice}</p>}
    {mutationError && <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm">{mutationError}</p>}
    {full && showForm && currentReport && <form onSubmit={event => { event.preventDefault(); submit(); }} className="space-y-3 rounded-md border p-3">
      <h3 className="text-base font-medium">Neuer zentraler Termin</h3>
      {!options ? optionsFailed ? <div role="alert" className="space-y-2 text-sm"><p>Die Mitarbeiter- und Projektauswahl ist nicht verfügbar. Kein lokaler Ersatz.</p><Button type="button" size="sm" variant="outline" onClick={() => setOptionsRevision(value => value + 1)}>Auswahl erneut laden</Button></div> : <p role="status" className="text-sm text-muted-foreground">Mitarbeiter und Projekte werden geladen …</p> : <><fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm sm:col-span-2">Titel<Input aria-label="Termintitel" value={title} maxLength={160} onChange={event => setTitle(event.target.value)} autoFocus /></label>
        <label className="min-w-0 space-y-1 text-sm">Datum<Input aria-label="Datum des neuen Termins" type="date" value={formDate} onInput={event => setFormDate(event.currentTarget.value)} /></label>
        <label className="min-w-0 space-y-1 text-sm">Projekt<select aria-label="Projekt des neuen Termins" value={projectId} onChange={event => setProjectId(event.target.value)} className="h-10 w-full min-w-0 rounded-md border bg-background px-2"><option value="">Ohne Projektbezug</option>{options.projects.map(project => <option key={project.id} value={project.id}>{project.number} · {project.name}</option>)}</select></label>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={allDay} onChange={event => setAllDay(event.target.checked)} />Ganztägig</label>
        {!allDay && <><label className="space-y-1 text-sm">Beginn<Input aria-label="Terminbeginn" type="time" value={start} onInput={event => setStart(event.currentTarget.value)} /></label><label className="space-y-1 text-sm">Ende<Input aria-label="Terminende" type="time" value={end} onInput={event => setEnd(event.currentTarget.value)} /></label></>}
        <label className="space-y-1 text-sm">Ort<Input aria-label="Terminort" value={location} maxLength={300} onChange={event => setLocation(event.target.value)} /></label>
        <label className="space-y-1 text-sm">Notiz<Input aria-label="Terminnotiz" value={description} maxLength={2000} onChange={event => setDescription(event.target.value)} /></label>
        <fieldset className="min-w-0 space-y-2 rounded-md border p-3 sm:col-span-2"><legend className="px-1 text-sm">Zugeordnete Mitarbeiter</legend><div className="max-h-48 space-y-2 overflow-y-auto">{options.people.map(person => <label key={person.id} className="flex items-start gap-2 break-words text-sm"><input type="checkbox" className="mt-1 shrink-0" checked={assignees.includes(person.id)} onChange={event => setAssignees(previous => event.target.checked ? [...previous, person.id] : previous.filter(id => id !== person.id))} /><span className="min-w-0 break-all">{person.name}</span></label>)}</div></fieldset>
      </fieldset><p className="text-xs text-muted-foreground">Mindestens ein aktives Firmenkonto zuordnen. Keine automatische E-Mail, Wiederholung oder Kalender-Synchronisierung. Änderungen erfolgen zunächst über Absage und neuen Termin.</p>
      <Button type="submit" disabled={busy || !title.trim() || !validAgendaDate(formDate) || !validTime || !assignees.length || assignees.length > 50 || projectId !== '' && !options.projects.some(project => project.id === projectId)}>Termin zentral speichern</Button></>}
    </form>}
    {statusAction && report && <div className="space-y-3 rounded-md border bg-muted/20 p-3"><h3 className="text-base font-medium">{statusAction.status === 'COMPLETED' ? 'Termin als erledigt markieren' : 'Termin absagen'}</h3><p className="break-words text-sm">{statusAction.entry.title}</p><label className="block space-y-1 text-sm">Grund / Vermerk<Input autoFocus aria-label="Vermerk zur Terminänderung" value={reason} maxLength={500} disabled={busy} onChange={event => setReason(event.target.value)} /></label><div className="flex flex-wrap gap-2"><Button disabled={busy || !reason.trim()} onClick={() => void run(() => changeAgendaStatus(statusAction.entry, statusAction.status, reason.trim()), 'Terminstatus zentral aktualisiert.', () => setStatusAction(null))}>Terminstatus bestätigen</Button><Button variant="outline" disabled={busy} onClick={() => setStatusAction(null)}>Änderung abbrechen</Button></div></div>}
    {report && <><div className="space-y-2">{visible.map(entry => <article key={entry.id} className="flex min-w-0 flex-col gap-3 rounded-md border p-3 sm:flex-row sm:items-start">
      <p className="shrink-0 text-sm font-medium tabular-nums sm:w-28">{entry.startTime === null ? 'Ganztägig' : `${entry.startTime}–${entry.endTime}`}</p>
      <div className="min-w-0 flex-1 space-y-1"><h3 className="break-words text-base font-medium">{entry.title}</h3>{entry.project && <p className="break-words text-xs text-muted-foreground">{entry.project.number} · {entry.project.name}</p>}{entry.location && <p className="break-words text-sm text-muted-foreground">{entry.location}</p>}{entry.description && <p className="break-words text-sm">{entry.description}</p>}<p className="break-words text-xs text-muted-foreground">{entry.assignees.map(person => person.name).join(' · ')}</p>{entry.status !== 'SCHEDULED' && <p className="text-xs text-muted-foreground">{entry.status === 'COMPLETED' ? 'Erledigt' : 'Abgesagt'} · {entry.changeReason}</p>}</div>
      {full && entry.canManage && entry.status === 'SCHEDULED' && <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={busy} aria-label={`Termin ${entry.title} erledigen`} onClick={() => { setStatusAction({ entry, status: 'COMPLETED' }); setReason(''); setShowForm(false); }}>Erledigt</Button><Button size="sm" variant="ghost" disabled={busy} aria-label={`Termin ${entry.title} absagen`} onClick={() => { setStatusAction({ entry, status: 'CANCELLED' }); setReason(''); setShowForm(false); }}>Absagen</Button></div>}</article>)}</div>
      {!visible.length && <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">{full ? 'Keine zentralen Termine für diesen Tag und Sichtbereich.' : 'Heute sind keine offenen zentralen Termine für Sie hinterlegt.'}</p>}
      {!full && active.length > 5 && <p className="text-sm text-muted-foreground">Weitere {active.length - 5} Termine finden Sie unter „Termine öffnen“.</p>}
      <p className="text-xs text-muted-foreground">Stand: {new Date(report.generatedAt).toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })}. Nur zentral gespeicherte Termine; lokale Kalenderdaten werden nicht automatisch übernommen.</p>
    </>}
  </section>;
}
