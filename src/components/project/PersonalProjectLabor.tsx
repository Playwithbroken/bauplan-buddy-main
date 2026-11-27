import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { DialogAccountProvider } from '@/contexts/DialogAccountContext';
import { projectKeys, useInvalidateProjectHours } from '@/hooks/api/useProjects';
import { useScopedFormDraft } from '@/hooks/useScopedFormDraft';
import { FormDraftNotice } from '@/components/ui/form-draft-notice';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/services/apiClient';
import { cancelPersonalLabor, createPersonalLabor, getPersonalLabor, isPersonalLaborDraft, isPersonalLaborReport, type PersonalLaborDraft } from '@/services/api/personalLabor.api';
import { formatPlanMinutes, parsePlanMinutes } from '@/services/api/projectCapacity.api';
import { taskDate, taskIdentifier } from '@/services/api/projectTasks.api';

type Props = { projectId: string; disabled: boolean; onDirtyChange: (value: boolean) => void; onEditingChange: (value: boolean) => void };
type Form = { projectId: string; requestKey: string; date: string; duration: string; activity: string; taskId: string; attempt: PersonalLaborDraft | null };
const empty = (projectId: string, date = ''): Form => ({ projectId, requestKey: crypto.randomUUID(), date, duration: '', activity: '', taskId: '', attempt: null });
const labels = { PENDING: 'Offen · wartet auf Freigabe', APPROVED: 'Freigegeben', CANCELLED: 'Storniert · Nachweis bleibt erhalten' };
export default function PersonalProjectLabor(props: Props) {
  const { user, isAuthenticated, isLoading } = useAuth();
  if (!isAuthenticated || isLoading || !user?.id || !user.organizationId || user.status !== 'ACTIVE' || user.role !== 'USER') return null;
  const account = JSON.stringify([user.organizationId, user.id, user.role]);
  return <DialogAccountProvider organizationId={user.organizationId} userId={user.id}><PersonalLabor key={`${account}/${props.projectId}`} {...props} account={account} /></DialogAccountProvider>;
}
function PersonalLabor({ projectId, disabled, onDirtyChange, onEditingChange, account }: Props & { account: string }) {
  const { user } = useAuth(), invalidateHours = useInvalidateProjectHours();
  const query = useQuery({ queryKey: projectKeys.personalLabor(projectId, account), queryFn: ({ signal }) => getPersonalLabor(projectId, user.organizationId, user.id, { signal }), retry: false });
  const report = isPersonalLaborReport(query.data, projectId, user.organizationId, user.id) ? query.data : null;
  const [form, setForm] = useState(() => empty(projectId)), [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [notice, setNotice] = useState(''), [limit, setLimit] = useState(20);
  const [cancel, setCancel] = useState<{ entryId: string; version: number; reason: string } | null>(null), [cancelReview, setCancelReview] = useState(false);
  const mounted = useRef(true), lock = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const draft = useScopedFormDraft(`personal-labor:${projectId}`, open, form, value => {
    if (!value || typeof value !== 'object') return false;
    const saved = value as Form;
    if (saved.projectId !== projectId || !taskIdentifier(saved.requestKey) || typeof saved.date !== 'string' || (saved.date !== '' && !taskDate(saved.date))
      || typeof saved.duration !== 'string' || saved.duration.length > 12 || typeof saved.activity !== 'string' || saved.activity.length > 500 || typeof saved.taskId !== 'string' || (saved.taskId !== '' && !taskIdentifier(saved.taskId))) return false;
    if (saved.attempt !== null) {
      const attempt = saved.attempt;
      if (!isPersonalLaborDraft(attempt) || attempt.requestKey !== saved.requestKey || attempt.workDate !== saved.date || attempt.activity !== saved.activity.trim() || attempt.taskId !== (saved.taskId || null) || attempt.minutes !== parsePlanMinutes(saved.duration)) return false;
    }
    setForm({ projectId, requestKey: saved.requestKey, date: saved.date, duration: saved.duration, activity: saved.activity, taskId: saved.taskId, attempt: saved.attempt }); return true;
  });
  const cancelDraft = useScopedFormDraft(`personal-labor-cancel:${projectId}:${cancel?.entryId ?? ''}`, !!cancel, { projectId, ...cancel, review: cancelReview }, value => {
    if (!value || typeof value !== 'object') return false;
    const saved = value as { projectId: string; entryId: string; version: number; reason: string; review: boolean };
    if (saved.projectId !== projectId || saved.entryId !== cancel?.entryId || !Number.isSafeInteger(saved.version) || saved.version < 1 || typeof saved.reason !== 'string' || saved.reason.length > 500 || typeof saved.review !== 'boolean') return false;
    setCancel({ entryId: saved.entryId, version: saved.version, reason: saved.reason }); setCancelReview(saved.review); return true;
  });
  useEffect(() => { onDirtyChange((open && draft.dirty) || !!form.attempt || !!cancel?.reason || cancelReview || busy); return () => onDirtyChange(false); }, [open, draft.dirty, form.attempt, cancel?.reason, cancelReview, busy, onDirtyChange]);
  useEffect(() => { onEditingChange(open || busy || !!cancel || !!form.attempt); return () => onEditingChange(false); }, [open, busy, cancel, form.attempt, onEditingChange]);
  const selected = report?.tasks.find(task => task.id === form.taskId), minutes = parsePlanMinutes(form.duration);
  const canSave = !!(report?.canCreate && !query.error && !disabled && !busy && !form.attempt && !cancel && taskDate(form.date) && form.date >= '2000-01-01' && form.date <= report.asOfDate
    && minutes !== null && minutes !== undefined && minutes > 0 && minutes <= 1440 && form.activity.trim() && (!form.taskId || selected));
  const clearConfirmed = (message: string) => {
    const next = empty(projectId, report?.asOfDate); draft.clear(next); setForm(next); setOpen(false); setNotice(message); invalidateHours(projectId);
  };
  const refresh = async (afterSave = false) => {
    try {
      const result = await query.refetch(); if (!mounted.current) return;
      if (result.error || !isPersonalLaborReport(result.data, projectId, user.organizationId, user.id)) throw new Error('refresh');
      const recovered = result.data.entries.find(entry => entry.ownRequestKey === form.requestKey);
      if (!afterSave && form.attempt && recovered) {
        if (recovered.workDate === form.attempt.workDate && recovered.minutes === form.attempt.minutes && recovered.activity === form.attempt.activity) clearConfirmed(`Buchung zentral nachgewiesen: ${labels[recovered.status]}. Nicht erneut anlegen.`);
        else setNotice('Buchungsschlüssel vorhanden, Inhalt weicht ab. Nicht neu anlegen oder umschreiben; Erfassung mit der Projektleitung klären.');
      }
      else if (cancelReview && cancel && result.data.entries.find(entry => entry.id === cancel.entryId)?.status === 'CANCELLED') { cancelDraft.clear(); setCancel(null); setCancelReview(false); setNotice('Storno zentral nachgewiesen.'); invalidateHours(projectId); }
      else if (!afterSave) setNotice(form.attempt ? 'Buchung noch nicht nachgewiesen. Nur dieselbe unveränderte Buchung erneut senden, nicht neu anlegen.' : 'Eigene Zeiten aktualisiert.');
    } catch { if (mounted.current) setNotice(afterSave ? 'Buchung bestätigt – Liste noch nicht aktualisiert. Bitte neu laden, nicht erneut anlegen.' : 'Aktualisierung fehlgeschlagen. Eingaben und letzter Stand bleiben erhalten.'); }
  };
  const save = async (repeat = false) => {
    if (lock.current || !report || (!repeat && !canSave) || (repeat && !form.attempt)) return;
    const previousUncertainty = !!form.attempt;
    const body = form.attempt ?? { workDate: form.date, minutes: minutes!, activity: form.activity.trim(), taskId: form.taskId || null, requestKey: form.requestKey };
    lock.current = true; setBusy(true); setNotice(''); setForm(current => ({ ...current, attempt: body }));
    try {
      const saved = await createPersonalLabor(projectId, report.employeeId, body); if (!mounted.current) return;
      clearConfirmed(`Eigene Arbeitszeit zentral erfasst: ${labels[saved.status]}.`); await refresh(true);
    } catch (error) {
      if (mounted.current) {
        const definiteFirstRejection = !previousUncertainty && error instanceof ApiError && [400, 403, 404, 409].includes(error.statusCode);
        if (definiteFirstRejection) { setForm(current => ({ ...current, attempt: null })); setNotice('Buchung abgewiesen. Angaben/Berechtigung prüfen und eigenen Stand aktualisieren. Keine Speicherung bestätigt.'); }
        else setNotice('Speicherung nicht bestätigt. Eingaben und Buchungsschlüssel behalten. Stand prüfen oder dieselbe unveränderte Buchung erneut senden.');
      }
    } finally { if (mounted.current) { lock.current = false; setBusy(false); } }
  };
  const cancelEntry = report?.entries.find(entry => entry.id === cancel?.entryId);
  const cancelSave = async () => {
    if (lock.current || disabled || !report || !cancel || !cancelEntry?.canCancel || cancelEntry.version !== cancel.version || !cancel.reason.trim() || query.error) return;
    lock.current = true; setBusy(true); setNotice('');
    try {
      await cancelPersonalLabor(projectId, report.employeeId, cancelEntry, cancel.reason); if (!mounted.current) return;
      cancelDraft.clear(); setCancel(null); setCancelReview(false); setNotice('Eigene offene Buchung storniert. Der Nachweis bleibt erhalten.'); invalidateHours(projectId); await refresh(true);
    } catch { if (mounted.current) { setCancelReview(true); setNotice('Storno nicht bestätigt. Eigenen Stand aktualisieren und prüfen; keine Buchung löschen oder ersetzen.'); } }
    finally { if (mounted.current) { lock.current = false; setBusy(false); } }
  };
  return <section aria-label="Meine Projektzeiten" className="dialog-container space-y-4 rounded-md border p-3 dialog-sm:p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Meine Projektzeiten</h3><Button className="min-h-11" variant="outline" size="sm" disabled={busy || query.isFetching} onClick={() => void refresh()}>Meine Zeiten aktualisieren</Button></div>
    <p className="text-sm text-muted-foreground">Nur Ihre eigenen Zeiten, ohne interne Kosten oder fremde Mitarbeiter. Datum, tatsächliche Arbeitsdauer und Tätigkeit eintragen; die eigene Aufgabe ist optional. Kein automatischer Timer und keine Lohnabrechnung.</p>
    {notice && <p role="status" className="rounded border bg-muted/20 p-3 text-sm">{notice}</p>}
    {query.isLoading && <p role="status">Eigene Projektzeiten werden geladen …</p>}
    {!query.isLoading && !report && <p role="alert">Eigene Zeiten nicht verfügbar. Keine lokalen Ersatzbuchungen oder angenommenen Nullzeiten.</p>}
    {report && <>
      {query.error && <p role="alert">Zuletzt geladene eigene Zeiten, nicht aktualisiert. Neue Buchungen sind bis zur erfolgreichen Aktualisierung gesperrt.</p>}
      <dl className="grid grid-cols-2 gap-3 text-sm"><div><dt>Freigegebene eigene Zeit</dt><dd className="font-medium">{formatPlanMinutes(report.approvedMinutes)}</dd></div><div><dt>Offen · wartet auf Freigabe</dt><dd className="font-medium">{formatPlanMinutes(report.pendingMinutes)}</dd></div></dl>
      {!report.canCreate && <p className="text-sm text-amber-700 dark:text-amber-400">Keine neue Erfassung: aktive Projektzuordnung fehlt oder Projekt ist archiviert/storniert. Eigene Nachweise bleiben sichtbar.</p>}
      {!open && report.canCreate && !form.attempt && <Button className="min-h-11 w-full dialog-sm:w-auto" disabled={disabled || busy || !!cancel || !!query.error} onClick={() => { setForm(current => ({ ...current, date: current.date || report.asOfDate })); setOpen(true); setNotice(''); }}>Eigene Arbeitszeit erfassen</Button>}
      {open && <form className="space-y-3 rounded border p-3" onSubmit={event => { event.preventDefault(); void save(); }}>
        <h4 className="font-medium">Eigene Arbeitszeit erfassen</h4><FormDraftNotice draft={draft} />
        <fieldset disabled={busy || disabled || !!form.attempt || !report.canCreate || !!query.error} className="grid min-w-0 gap-3 dialog-sm:grid-cols-2">
          <label className="space-y-1 text-sm">Leistungsdatum<Input aria-label="Mein Leistungsdatum" className="min-h-11" type="date" min="2000-01-01" max={report.asOfDate} value={form.date} onChange={event => setForm({ ...form, date: event.target.value })} required /></label>
          <label className="space-y-1 text-sm">Arbeitsdauer<Input aria-label="Meine Arbeitsdauer" className="min-h-11" inputMode="decimal" placeholder="z. B. 2:30 oder 2,5" maxLength={12} value={form.duration} onChange={event => setForm({ ...form, duration: event.target.value })} required /><span className="text-xs text-muted-foreground">Stunden:Minuten oder Dezimalstunden, minutengenau. Keine Pauschalstunden.</span></label>
          <label className="space-y-1 text-sm dialog-sm:col-span-2">Eigene Aufgabe · optional<select aria-label="Meine Aufgabe" className="min-h-11 w-full min-w-0 rounded-md border bg-background px-2" value={form.taskId} onChange={event => setForm({ ...form, taskId: event.target.value })}><option value="">Nur Projekt · ohne Aufgabenbezug</option>{report.tasks.map(task => <option key={task.id} value={task.id}>{task.title}{task.status === 'DONE' ? ' · erledigt, Nachtrag möglich' : ''}</option>)}{form.taskId && !selected && <option value={form.taskId}>Bisherige Auswahl · nicht mehr verfügbar</option>}</select></label>
          <label className="space-y-1 text-sm dialog-sm:col-span-2">Was haben Sie gemacht?<textarea aria-label="Meine Tätigkeit" className="min-h-24 w-full rounded-md border bg-background p-2" maxLength={500} value={form.activity} onChange={event => setForm({ ...form, activity: event.target.value })} placeholder="z. B. Geländer in der Werkstatt montiert" required /></label>
        </fieldset>
        {form.taskId && !selected && !form.attempt && <p role="alert">Gewählte Aufgabe nicht mehr verfügbar. Auswahl bewusst ändern; keine automatische Umzuordnung.</p>}
        {form.duration && (minutes === undefined || minutes === null || minutes < 1 || minutes > 1440) && <p role="alert">Arbeitsdauer minutengenau zwischen 0:01 und 24:00 angeben.</p>}
        <p className="text-xs text-muted-foreground">Maximal 24 Stunden je Mitarbeiter und Tag über alle Projekte zusammen: Plausibilitätsgrenze, keine arbeitsrechtliche Freigabe. Nach Speicherung kein Überschreiben; offene Buchung bei Bedarf stornieren und neu erfassen.</p>
        <div className="flex flex-wrap gap-2"><Button className="min-h-11" type="submit" disabled={!canSave}>Meine Zeit speichern</Button><Button className="min-h-11" type="button" variant="outline" disabled={busy} onClick={() => { if (!draft.dirty || confirm('Erfassung schließen? Der Zwischenentwurf mit Buchungsschlüssel bleibt in dieser Sitzung erhalten.')) setOpen(false); }}>Eigene Erfassung schließen</Button></div>
      </form>}
      {form.attempt && <div className="space-y-2 rounded border p-3 text-sm"><p>Ungeklärte Buchung · {form.attempt.workDate} · {formatPlanMinutes(form.attempt.minutes)}. Unverändert lassen, bis der zentrale Stand bestätigt ist.</p><Button className="min-h-11" variant="outline" disabled={busy || disabled} onClick={() => void save(true)}>Unveränderte Buchung erneut senden</Button></div>}
      {cancel && <form className="space-y-3 rounded border p-3" onSubmit={event => { event.preventDefault(); void cancelSave(); }}><h4 className="font-medium">Eigene offene Zeit stornieren</h4><FormDraftNotice draft={cancelDraft} /><p className="break-words text-sm">{cancelEntry?.workDate} · {cancelEntry && formatPlanMinutes(cancelEntry.minutes)} · {cancelEntry?.activity}</p>
        <label className="block text-sm">Stornogrund<Input aria-label="Mein Stornogrund" className="min-h-11" maxLength={500} value={cancel.reason} disabled={busy || cancelReview} onChange={event => setCancel({ ...cancel, reason: event.target.value })} required /></label>
        {cancelReview && <p role="alert">Storno noch nicht bestätigt. Eigenen Stand prüfen; nur dieselbe offene Version erneut versuchen.</p>}
        {(!cancelEntry?.canCancel || cancelEntry.version !== cancel.version) && <p role="alert">Buchung wurde inzwischen geändert oder freigegeben. Keine eigene Stornierung dieses veralteten Standes möglich.</p>}
        <div className="flex flex-wrap gap-2"><Button className="min-h-11" disabled={busy || disabled || !!query.error || !cancelEntry?.canCancel || cancelEntry.version !== cancel.version || !cancel.reason.trim()}>Meine offene Zeit stornieren</Button><Button className="min-h-11" type="button" variant="outline" disabled={busy} onClick={() => { if (!cancel.reason || confirm('Stornoprüfung beenden? Ein gesicherter Zwischenentwurf bleibt in dieser Sitzung erhalten; ein Storno ist damit nicht bestätigt.')) { setCancel(null); setCancelReview(false); } }}>Stornoprüfung beenden</Button></div>
      </form>}
      <ul className="space-y-3" aria-label="Meine Zeitbuchungen">{report.entries.slice(0, limit).map(entry => <li key={entry.id} className="space-y-2 rounded border p-3"><div className="flex flex-wrap justify-between gap-2 text-sm"><span>{entry.workDate} · {formatPlanMinutes(entry.minutes)}</span><span>{labels[entry.status]}</span></div><p className="break-words text-sm">{entry.activity}</p>{entry.cancellationReason && <p className="break-words text-xs text-muted-foreground">Storno: {entry.cancellationReason}</p>}{entry.canCancel && <Button className="min-h-11" variant="outline" size="sm" disabled={busy || disabled || open || !!cancel || !!form.attempt || !!query.error} aria-label={`Eigene Buchung ${entry.id} prüfen`} onClick={() => { setCancel({ entryId: entry.id, version: entry.version, reason: '' }); setNotice(''); }}>Offene Buchung prüfen</Button>}</li>)}</ul>
      {!report.entries.length && <p className="text-sm text-muted-foreground">Noch keine eigenen Zeitbuchungen in diesem Projekt.</p>}
      {report.entries.length > limit && <Button className="min-h-11" variant="outline" onClick={() => setLimit(limit + 20)}>Weitere 20 eigene Buchungen</Button>}
      <p className="text-xs text-muted-foreground">Eigene Nachweise bis {report.asOfDate}. Freigegebene Zeiten können Sie nicht selbst ändern oder stornieren. Verknüpfungen zu inzwischen fremden Aufgaben bleiben ausgeblendet. Zwischenentwürfe sind nur in dieser Browsersitzung verfügbar, keine Offline-Synchronisation.</p>
    </>}
  </section>;
}
