import { useRef, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/services/apiClient';
import { cleanTeamName, defaultOfferTeams, getPlanningTeamSettings, offerAreas, planningTeamLimit, validOfferTeams, validTeamList, writePlanningTeamSettings,
  writePlanningTeamStatus, type OfferArea, type PlanningTeamDefinition, type PlanningTeamSettings } from '@/services/api/companyPlanningTeams.api';

const areas = Object.entries(offerAreas) as [OfferArea, string][];

export function CompanyPlanningTeams({ organizationId, viewerId }: { organizationId: string; viewerId: string }) {
  const queryClient = useQueryClient();
  const queryKey = ['company-week-plan', organizationId, viewerId] as const;
  const source = useQuery({ queryKey: [...queryKey, 'team-settings'], retry: false, refetchOnWindowFocus: 'always',
    queryFn: ({ signal }) => getPlanningTeamSettings(organizationId, viewerId, signal) });
  const [draft, setDraft] = useState<PlanningTeamSettings | null>(null);
  const [notice, setNotice] = useState('');
  const [statusChange, setStatusChange] = useState<{ team: PlanningTeamDefinition; version: number } | null>(null);
  const [replacement, setReplacement] = useState('');
  const statusTrigger = useRef<HTMLButtonElement | null>(null);
  const section = useRef<HTMLElement>(null);
  function install(saved: PlanningTeamSettings, message: string) {
    queryClient.setQueryData([...queryKey, 'team-settings'], saved);
    setNotice(message);
    void queryClient.invalidateQueries({ queryKey });
  }
  const save = useMutation({
    mutationFn: (input: PlanningTeamSettings) => writePlanningTeamSettings(organizationId, viewerId, input),
    onSuccess: saved => {
      setDraft(null);
      install(saved, 'Firmenteams gespeichert.');
    },
    onError: error => {
      if (error instanceof ApiError && error.statusCode === 409) void source.refetch();
    },
  });
  const status = useMutation({
    mutationFn: ({ settings, team }: { settings: PlanningTeamSettings; team: PlanningTeamDefinition }) =>
      writePlanningTeamStatus(organizationId, viewerId, settings, team.id, team.archived ? undefined : replacement),
    onSuccess: (saved, { team }) => {
      setStatusChange(null);
      install(saved, team.archived ? `${team.name} ist wieder aktiv.` : `${team.name} wurde archiviert.`);
    },
    onError: error => {
      if (error instanceof ApiError && error.statusCode === 409) void source.refetch();
    },
  });
  const current = draft ?? source.data;
  const activeTeams = current?.teams.filter(team => !team.archived) ?? [];
  const archivedTeams = current?.teams.filter(team => team.archived) ?? [];
  const outdated = !!draft && !!source.data && draft.version !== source.data.version;
  const editable = !save.isPending && !status.isPending && !source.isError && !outdated;
  const statusEditable = editable && !draft && !source.isFetching;
  const statusOutdated = !!statusChange && statusChange.version !== source.data?.version;
  const valid = !!draft && validTeamList(draft.teams) && validOfferTeams(draft.offerTeams, draft.teams);
  function openStatus(team: PlanningTeamDefinition, trigger: HTMLButtonElement) {
    if (!source.data || !statusEditable) return;
    statusTrigger.current = trigger;
    status.reset();
    setNotice('');
    setReplacement('');
    setStatusChange({ team, version: source.data.version });
  }
  function edit(next: PlanningTeamSettings) {
    setNotice('');
    save.reset();
    setDraft(next);
  }
  function reset() {
    setDraft(null);
    setNotice('');
    save.reset();
  }
  function removeDraftTeam(id: string) {
    if (!current) return;
    const offerTeams = { ...current.offerTeams };
    for (const [area] of areas) {
      if (offerTeams[area] === id) offerTeams[area] = source.data?.offerTeams[area] ?? defaultOfferTeams[area];
    }
    edit({ ...current, offerTeams, teams: current.teams.filter(team => team.id !== id) });
  }
  return <section ref={section} tabIndex={-1} aria-label="Firmenteams" className="max-w-2xl space-y-4">
    <p className="text-sm text-muted-foreground">Diese Namen erscheinen in der Teamzuordnung, im Wochenplan und in der Auslastungsvorschau.</p>
    {source.isPending && <p role="status">Firmenteams werden geladen.</p>}
    {source.isError && <div role="alert" className="space-y-2">
      <p>Firmenteams konnten nicht geladen werden.</p>
      <Button type="button" variant="outline" disabled={source.isFetching} onClick={() => void source.refetch()}>Erneut laden</Button>
    </div>}
    {notice && <p role="status" className="text-sm">{notice}</p>}
    {outdated && <p role="alert" className="text-sm">Firmenteams wurden inzwischen geändert. Übernimm den aktuellen Stand, bevor du neu bearbeitest.</p>}
    {save.isError && !outdated && <p role="alert" className="text-sm">Speichern konnte nicht bestätigt werden. Die Eingaben sind weiterhin im Entwurf.</p>}
    {current && <form className="space-y-4 rounded-lg border p-3 sm:p-4" onSubmit={event => {
      event.preventDefault();
      if (editable && valid && draft && !source.isFetching) save.mutate({ ...draft, teams: draft.teams.map(team => ({ ...team, name: cleanTeamName(team.name) })) });
    }}>
      {activeTeams.map((team, index) => {
        const saved = source.data?.teams.find(row => row.id === team.id);
        return <div key={team.id} className="flex flex-wrap items-end gap-2">
          <label className="min-w-0 flex-1 space-y-1 text-sm">Teamname
            <Input aria-label={saved ? `Teamname für ${saved.name}` : `Name des neuen Teams ${index + 1}`}
              disabled={!editable} maxLength={60} required value={team.name} onChange={event => edit({ ...current, teams: current.teams.map(row =>
                row.id === team.id ? { ...row, name: event.target.value } : row) })} />
          </label>
          {!saved && <Button type="button" variant="ghost" disabled={!editable}
            onClick={() => removeDraftTeam(team.id)}>Aus Entwurf entfernen</Button>}
          {saved && <Button type="button" variant="ghost" aria-label={`${team.name} archivieren`}
            disabled={!statusEditable || activeTeams.length <= 1}
            onClick={event => openStatus(saved, event.currentTarget)}>Archivieren</Button>}
        </div>;
      })}
      {draft && !valid && <p className="text-sm text-muted-foreground">Bitte vergib für jedes Team einen eindeutigen Namen.</p>}
      <fieldset disabled={!editable} className="grid min-w-0 gap-3 border-t pt-3 sm:grid-cols-2">
        <legend className="pt-3 text-sm font-semibold">Angebotsstunden zuordnen</legend>
        <p className="text-sm text-muted-foreground sm:col-span-2">Wähle je Angebotsbereich das Team, dem die gewichteten Stunden in der Auslastungsvorschau zugerechnet werden.</p>
        {areas.map(([area, label]) => <label key={area} className="min-w-0 space-y-1 text-sm">
          <span>{label}</span>
          <select aria-label={`Angebotsbereich ${label}`} className="block h-11 w-full rounded-md border bg-background px-2"
            value={current.offerTeams[area]} onChange={event => edit({ ...current, offerTeams: { ...current.offerTeams, [area]: event.target.value } })}>
            {activeTeams.map(team => <option key={team.id} value={team.id} disabled={!team.name.trim()}>{team.name || 'Neues Team'}</option>)}
          </select>
        </label>)}
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={!editable || current.teams.length >= planningTeamLimit}
          onClick={() => edit({ ...current, teams: [...current.teams, { id: `TEAM_${uuidv4()}`, name: '' }] })}>Team hinzufügen</Button>
        <Button type="submit" disabled={!editable || !valid || source.isFetching}>Teams speichern</Button>
        {draft && <Button type="button" variant="ghost" disabled={save.isPending} onClick={reset}>{outdated ? 'Aktuellen Stand übernehmen' : 'Entwurf verwerfen'}</Button>}
      </div>
      {draft && <p className="text-sm text-muted-foreground">Speichere oder verwirf den Entwurf, um ein Team zu archivieren oder wieder zu aktivieren.</p>}
    </form>}
    {archivedTeams.length > 0 && <details className="rounded-lg border p-3 sm:p-4">
      <summary className="cursor-pointer text-sm font-semibold">Archivierte Teams ({archivedTeams.length})</summary>
      <ul className="mt-2 divide-y">
        {archivedTeams.map(team => <li key={team.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <span className="text-sm [overflow-wrap:anywhere]">{team.name}</span>
          <Button type="button" variant="outline" disabled={!statusEditable} aria-label={`${team.name} wieder aktivieren`}
            onClick={event => openStatus(team, event.currentTarget)}>Wieder aktivieren</Button>
        </li>)}
      </ul>
    </details>}
    <Dialog modal busy={status.isPending} open={!!statusChange} onOpenChange={open => { if (!open) setStatusChange(null); }}>
      {statusChange && <DialogContent modal hideDefaultClose draggable={false} resizable={false} autosave={false}
        className="w-[calc(100%_-_2rem)] max-w-md gap-4 overflow-y-auto rounded-lg p-4 sm:p-6" onCloseAutoFocus={event => {
        event.preventDefault();
        if (statusTrigger.current?.isConnected && !statusTrigger.current.disabled) statusTrigger.current.focus();
        else section.current?.focus();
      }}>
        <DialogHeader>
          <DialogTitle className="break-words">{statusChange.team.name} {statusChange.team.archived ? 'wieder aktivieren' : 'archivieren'}</DialogTitle>
          <DialogDescription>{statusChange.team.archived
            ? 'Das Team steht danach wieder zur Auswahl. Mitarbeitende und Angebotsbereiche kannst du erneut zuordnen.'
            : 'Alle zugeordneten Mitarbeitenden und Angebotsbereiche wechseln zum Zielteam. Eingeplante Aufgaben bleiben bei den zugewiesenen Personen.'}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={event => {
          event.preventDefault();
          if (source.data && statusEditable && !statusOutdated && (statusChange.team.archived || replacement)) {
            status.mutate({ settings: source.data, team: statusChange.team });
          }
        }}>
          {!statusChange.team.archived && <label className="block space-y-1 text-sm">
            <span>Zielteam</span>
            <select required className="block h-11 w-full rounded-md border bg-background px-2" value={replacement}
              disabled={!statusEditable || statusOutdated} onChange={event => setReplacement(event.target.value)}>
              <option value="">Zielteam wählen</option>
              {activeTeams.filter(team => team.id !== statusChange.team.id).map(team => <option key={team.id} value={team.id}>{team.name}</option>)}
            </select>
          </label>}
          {statusOutdated && <p role="alert" className="text-sm">Firmenteams wurden inzwischen geändert. Schließe das Fenster und öffne die Aktion erneut.</p>}
          {status.isError && !statusOutdated && <p role="alert" className="text-sm">Die Änderung konnte nicht bestätigt werden. Bitte versuche es erneut.</p>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setStatusChange(null)} disabled={status.isPending}>Abbrechen</Button>
            <Button type="submit" disabled={!statusEditable || statusOutdated || (!statusChange.team.archived && !replacement)}>
              {statusChange.team.archived ? 'Team aktivieren' : 'Team archivieren'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>}
    </Dialog>
  </section>;
}
