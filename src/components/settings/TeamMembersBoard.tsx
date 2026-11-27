import { useCallback, useEffect, useState } from 'react';
import { Mail, RefreshCw, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiClient } from '@/services/apiClient';
import { useAuth } from '@/contexts/AuthContext';

type TeamRole = 'ADMIN' | 'MANAGER' | 'USER' | 'GUEST';
type TeamUser = { id: string; email: string; firstName: string | null; lastName: string | null; role: TeamRole; status: string; emailVerified: boolean; lastLogin: string | null; createdAt: string; isCurrent: boolean };
type TeamResponse = { data: { users: TeamUser[]; seats: { used: number; limit: number } } };

export default function TeamMembersBoard() {
  const { user } = useAuth();
  const canInvite = user?.role === 'ADMIN';
  const canView = canInvite || user?.role === 'MANAGER';
  const [team, setTeam] = useState<TeamResponse['data'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [form, setForm] = useState({ name: '', email: '', role: 'USER' as 'MANAGER' | 'USER' });

  const load = useCallback(async () => {
    if (!canView) { setLoading(false); return; }
    setLoading(true);
    try { setTeam((await apiClient.get<TeamResponse>('/auth/team', { retries: 0 })).data); }
    catch (error) { setMessage({ kind: 'error', text: error instanceof Error ? error.message : 'Die Teamübersicht konnte nicht geladen werden.' }); }
    finally { setLoading(false); }
  }, [canView]);

  useEffect(() => { void load(); }, [load]);

  const invite = async () => {
    setPendingId('invite'); setMessage(null);
    try {
      await apiClient.post('/auth/team/invitations', { ...form, confirmation: 'INVITE_TEAM_MEMBER' }, { retries: 0 });
      setMessage({ kind: 'success', text: `Die Einladung wurde an ${form.email.trim()} gesendet.` });
      setForm({ name: '', email: '', role: 'USER' });
      await load();
    } catch (error) { setMessage({ kind: 'error', text: error instanceof Error ? error.message : 'Die Einladung konnte nicht gesendet werden.' }); }
    finally { setPendingId(null); }
  };

  const changeRole = async (member: TeamUser, role: 'MANAGER' | 'USER') => {
    if (role === member.role || !window.confirm(`Rolle von ${member.email} wirklich ändern? Die Person muss sich anschließend neu anmelden.`)) return;
    setPendingId(member.id); setMessage(null);
    try {
      await apiClient.patch(`/auth/team/${member.id}/role`, { role, confirmation: 'CHANGE_TEAM_MEMBER_ROLE' }, { retries: 0 });
      setMessage({ kind: 'success', text: 'Rolle geändert. Die Änderung gilt nach einer neuen Anmeldung.' });
      await load();
    } catch (error) { setMessage({ kind: 'error', text: error instanceof Error ? error.message : 'Die Rolle konnte nicht geändert werden.' }); }
    finally { setPendingId(null); }
  };

  const changeStatus = async (member: TeamUser) => {
    const nextStatus = member.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    const verb = nextStatus === 'ACTIVE' ? 'reaktivieren' : 'deaktivieren';
    if (!window.confirm(`${member.email} wirklich ${verb}?`)) return;
    setPendingId(member.id); setMessage(null);
    try {
      await apiClient.patch(`/auth/team/${member.id}/status`, { status: nextStatus, confirmation: 'CHANGE_TEAM_MEMBER_STATUS' }, { retries: 0 });
      setMessage({ kind: 'success', text: nextStatus === 'ACTIVE' ? 'Konto reaktiviert.' : 'Konto deaktiviert. Der Server verweigert ab sofort den Zugriff.' });
      await load();
    } catch (error) { setMessage({ kind: 'error', text: error instanceof Error ? error.message : 'Der Kontostatus konnte nicht geändert werden.' }); }
    finally { setPendingId(null); }
  };

  if (!canView) return <Alert variant="destructive"><AlertDescription>Sie haben keine Berechtigung für die Teamverwaltung.</AlertDescription></Alert>;

  return <div className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="flex items-center gap-2 text-2xl font-semibold"><Users className="h-6 w-6" />Team & Benutzer</h1><p className="text-sm text-muted-foreground">Mitarbeiter einladen, Rollen verwalten und Zugriffe sicher entziehen.</p></div>
      <Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />Aktualisieren</Button>
    </div>
    {message ? <Alert variant={message.kind === 'error' ? 'destructive' : 'default'}><AlertDescription>{message.text}</AlertDescription></Alert> : null}

    {canInvite ? <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><UserPlus className="h-5 w-5" />Mitarbeiter einladen</CardTitle><CardDescription>Die Person erhält einen sicheren Link und legt anschließend ihr eigenes Passwort fest.</CardDescription></CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-[1fr_1fr_180px_auto] md:items-end">
        <div className="space-y-2"><Label htmlFor="invite-name">Vollständiger Name</Label><Input id="invite-name" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} /></div>
        <div className="space-y-2"><Label htmlFor="invite-email">Geschäftliche E-Mail</Label><Input id="invite-email" type="email" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} /></div>
        <div className="space-y-2"><Label htmlFor="invite-role">Startrolle</Label><select id="invite-role" className="h-10 w-full rounded-md border bg-background px-3" value={form.role} onChange={(event) => setForm((current) => ({ ...current, role: event.target.value as 'MANAGER' | 'USER' }))}><option value="USER">Team</option><option value="MANAGER">Projektleitung</option></select></div>
        <Button onClick={() => void invite()} disabled={pendingId === 'invite' || form.name.trim().length < 2 || !/^\S+@\S+\.\S+$/.test(form.email)}><Mail className="mr-2 h-4 w-4" />{pendingId === 'invite' ? 'Wird gesendet …' : 'Einladen'}</Button>
      </CardContent>
    </Card> : null}

    <Card>
      <CardHeader><CardTitle>Firmenkonten</CardTitle><CardDescription>{team ? `${team.seats.used} von ${team.seats.limit} aktiven Plätzen belegt` : 'Konten werden geladen …'}</CardDescription></CardHeader>
      <CardContent>{loading ? <p className="text-sm text-muted-foreground">Team wird geladen …</p> : <div className="overflow-x-auto">
        <table className="w-full min-w-[920px] text-sm"><thead><tr className="border-b text-left"><th className="p-3">Name</th><th className="p-3">E-Mail</th><th className="p-3">Rolle</th><th className="p-3">Konto</th><th className="p-3">Letzter Login</th>{canInvite ? <th className="p-3 text-right">Aktionen</th> : null}</tr></thead>
          <tbody>{team?.users.map((member) => <tr key={member.id} className={member.status === 'ACTIVE' ? 'border-b' : 'border-b bg-muted/40 text-muted-foreground'}>
            <td className="p-3 font-medium">{[member.firstName, member.lastName].filter(Boolean).join(' ') || '–'}{member.isCurrent ? ' (Sie)' : ''}</td><td className="p-3">{member.email}</td>
            <td className="p-3">{canInvite && member.role !== 'ADMIN' && !member.isCurrent ? <select aria-label={`Rolle von ${member.email}`} className="h-9 rounded-md border bg-background px-2" value={member.role === 'MANAGER' ? 'MANAGER' : 'USER'} disabled={pendingId === member.id} onChange={(event) => void changeRole(member, event.target.value as 'MANAGER' | 'USER')}><option value="USER">Team</option><option value="MANAGER">Projektleitung</option></select> : roleLabel(member.role)}</td>
            <td className="p-3"><span className="inline-flex items-center gap-1"><ShieldCheck className={`h-4 w-4 ${member.status !== 'ACTIVE' ? 'text-slate-500' : member.emailVerified ? 'text-emerald-600' : 'text-amber-600'}`} />{member.status !== 'ACTIVE' ? 'Deaktiviert' : member.emailVerified ? 'Bestätigt' : 'Eingeladen'}</span></td>
            <td className="p-3">{member.lastLogin ? new Date(member.lastLogin).toLocaleString('de-DE') : 'Noch nie'}</td>
            {canInvite ? <td className="p-3 text-right">{member.role !== 'ADMIN' && !member.isCurrent ? <Button size="sm" variant={member.status === 'ACTIVE' ? 'outline' : 'default'} disabled={pendingId === member.id} onClick={() => void changeStatus(member)}>{member.status === 'ACTIVE' ? 'Deaktivieren' : 'Reaktivieren'}</Button> : <span className="text-xs text-muted-foreground">Geschützt</span>}</td> : null}
          </tr>)}</tbody>
        </table>{!team?.users.length ? <p className="p-4 text-sm text-muted-foreground">Noch keine Konten vorhanden.</p> : null}
      </div>}</CardContent>
    </Card>
  </div>;
}

const roleLabel = (role: TeamRole) => role === 'ADMIN' ? 'Administration' : role === 'MANAGER' ? 'Projektleitung' : role === 'USER' ? 'Team' : 'Gast';
