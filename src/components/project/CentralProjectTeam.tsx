import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useProjectTeam, useSetProjectTeamMember } from '@/hooks/api/useProjects';
import { Button } from '@/components/ui/button';

export default function CentralProjectTeam({ projectId }: { projectId: string }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const query = useProjectTeam(projectId);
  const mutation = useSetProjectTeamMember();
  const scope = JSON.stringify([projectId, user?.organizationId, user?.id, user?.role, user?.status, isAuthenticated, isLoading]);
  const currentScope = useRef(scope); currentScope.current = scope;
  const mounted = useRef(true), pending = useRef<object | null>(null);
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { pending.current = null; setSelected(''); setBusy(false); setReview(false); setNotice(''); }, [scope]);
  const ready = isAuthenticated && !isLoading && user?.id && user.organizationId && user.status === 'ACTIVE' && ['ADMIN', 'MANAGER', 'USER'].includes(user.role);
  const report = query.data;
  const valid = ready && report && report.projectId === projectId && report.organizationId === user.organizationId && report.viewerId === user.id
    && report.scope === (user.role === 'USER' ? 'SELF' : 'PROJECT');
  const canManage = valid && report.canManage && ['ADMIN', 'MANAGER'].includes(user.role) && !query.error;
  const members = valid ? report.members : [];
  const candidates = valid ? report.people.filter(person => !members.some(member => member.userId === person.id && member.removedAt === null)) : [];
  const run = async (userId: string, active: boolean) => {
    if (!canManage || review || pending.current || !mounted.current || currentScope.current !== scope) return;
    if (!active && !confirm('Teamzuordnung entfernen? Belege, Arbeitszeiten und Änderungshistorie bleiben erhalten.')) return;
    const attempt = {}; pending.current = attempt; setBusy(true); setNotice('');
    const isCurrent = () => mounted.current && currentScope.current === scope && pending.current === attempt;
    try {
      await mutation.mutateAsync({ projectId, userId, active, version: members.find(member => member.userId === userId)?.version ?? null });
      if (!isCurrent()) return;
      setSelected(''); setReview(true);
      setNotice('Teamzuordnung gespeichert.');
      try {
        const refreshed = await query.refetch();
        if (!isCurrent()) return;
        if (refreshed.error || refreshed.data?.projectId !== projectId || refreshed.data.organizationId !== user.organizationId || refreshed.data.viewerId !== user.id) throw new Error('refresh failed');
        setReview(false);
      } catch {
        if (isCurrent()) setNotice('Teamzuordnung gespeichert – Teamstand noch nicht aktualisiert. Bitte Teamstand laden; nicht erneut speichern.');
      }
    } catch {
      if (isCurrent()) { setReview(true); setNotice('Speicherung nicht bestätigt. Bitte den aktuellen Teamstand laden und prüfen, bevor Sie die Aktion wiederholen.'); }
    } finally { if (isCurrent()) { pending.current = null; setBusy(false); } }
  };
  const reload = async () => {
    if (pending.current) return;
    const captured = scope;
    try {
      const result = await query.refetch();
      if (!mounted.current || currentScope.current !== captured) return;
      if (!result.error && result.data?.projectId === projectId && result.data.organizationId === user?.organizationId && result.data.viewerId === user?.id) { setReview(false); setNotice('Teamstand aktualisiert.'); }
    } catch { if (mounted.current && currentScope.current === captured) setNotice('Teamstand konnte nicht geladen werden. Bitte erneut versuchen.'); }
  };
  if (!ready) return <p role="alert">Aktive Firmenanmeldung für die Teamzuordnung erforderlich.</p>;
  if (query.isLoading) return <p role="status">Zentrales Projektteam wird geladen …</p>;
  return <section className="space-y-4" aria-label="Zentrales Projektteam">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{report?.scope === 'SELF' ? 'Meine Projektzuordnung' : 'Projektteam'}</h3><Button variant="outline" disabled={busy || query.isFetching} onClick={() => void reload()}>Teamstand laden</Button></div>
    {notice && <p role="status" className="rounded-md border bg-muted/20 p-3 text-sm">{notice}</p>}
    {query.error || !valid ? <p role="alert">Teamzuordnung nicht verfügbar. Keine lokalen Ersatzdaten oder Null-Teamgröße.</p> : <>
      <p className="text-sm text-muted-foreground">{report.scope === 'SELF' ? 'Sie sehen nur Ihre eigene Zuordnung, keine anderen Teammitglieder.' : 'Zentral gespeicherte Zuordnungen. Inaktive Konten sind gekennzeichnet und können nicht erneut zugeordnet werden.'}</p>
      {!report.canManage && report.scope === 'PROJECT' && <p className="text-sm">Dieses Projekt ist archiviert oder storniert. Teamzuordnungen sind nur lesbar.</p>}
      {canManage && <form className="flex flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); if (selected) void run(selected, true); }}>
        <label className="min-w-0 flex-1 text-sm">Mitarbeiter zuordnen<select className="mt-1 h-10 w-full rounded-md border bg-background px-2" aria-label="Mitarbeiter für Projektteam" value={selected} disabled={busy || review || query.isFetching} onChange={event => setSelected(event.target.value)}><option value="">Mitarbeiter wählen</option>{candidates.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
        <Button type="submit" disabled={!selected || busy || review || query.isFetching}>Zuordnung speichern</Button>
      </form>}
      <ul className="space-y-3">{members.map(member => <li key={member.userId} className="rounded-md border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-medium">{member.name}</p><p className="text-sm text-muted-foreground">{member.removedAt ? 'Zuordnung entfernt' : member.isActive ? 'Aktiv zugeordnet' : 'Konto nicht aktiv – nicht für neue Aufgaben verfügbar'}</p></div>
          {canManage && !member.removedAt && <Button variant="outline" disabled={busy || review || query.isFetching} aria-label={`Zuordnung von ${member.name} entfernen`} onClick={() => void run(member.userId, false)}>Entfernen</Button>}</div>
        <details className="mt-2 text-sm"><summary className="cursor-pointer">Änderungen · letzte {Math.min(member.version, 10)} Einträge</summary><ul>{member.changes.map(change => <li key={change.version}>{new Date(change.createdAt).toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })} · {change.active ? 'Zugeordnet' : 'Entfernt'} · Stand {change.version}</li>)}</ul></details>
      </li>)}</ul>
      {!members.length && <p className="text-sm">{report.scope === 'SELF' ? 'Sie sind diesem Projekt nicht zugeordnet.' : 'Noch keine zentralen Teamzuordnungen vorhanden.'}</p>}
      <p className="text-xs text-muted-foreground">Entfernen löscht keine Arbeitszeiten oder Dokumente. Die Zuordnung vergibt keine zusätzlichen Profil- oder Finanzrechte und erfasst noch keine Aufgaben, Kapazitäten oder Bauleistung.</p>
    </>}
  </section>;
}
