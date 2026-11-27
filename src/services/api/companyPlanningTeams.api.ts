import { apiClient } from '@/services/apiClient';

export type PlanningTeamDefinition = { id: string; name: string; archived?: true };
export const offerAreas = { CONSTRUCTION: 'Konstruktion', WORKSHOP: 'Werkstatt', ASSEMBLY: 'Montage' } as const;
export type OfferArea = keyof typeof offerAreas;
export type OfferTeams = Record<OfferArea, string>;
export const defaultOfferTeams: Readonly<OfferTeams> = { CONSTRUCTION: 'CONSTRUCTION', WORKSHOP: 'WORKSHOP', ASSEMBLY: 'ASSEMBLY' };
export type PlanningTeamSettings = { version: number; teams: PlanningTeamDefinition[]; offerTeams: OfferTeams };
export const planningTeamLimit = 24;
export const defaultPlanningTeams: PlanningTeamDefinition[] = [
  { id: 'CONSTRUCTION', name: 'Konstruktion' }, { id: 'WORKSHOP', name: 'Werkstatt' }, { id: 'ASSEMBLY', name: 'Montage' },
];
const defaultIds = new Set(defaultPlanningTeams.map(team => team.id));
export function planningTeamId(value: unknown): value is string {
  return typeof value === 'string' && (defaultIds.has(value) || /^TEAM_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value));
}
export const cleanTeamName = (name: string) => name.trim().replace(/ {2,}/g, ' ');
const teamNameKey = (name: string) => cleanTeamName(name).normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de-DE');
const hasControl = (name: string) => [...name].some(character => {
  const code = character.charCodeAt(0);
  return code < 32 || [127, 0x2028, 0x2029].includes(code);
});

export function validTeamList(value: unknown, activeOnly = false): value is PlanningTeamDefinition[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > planningTeamLimit) return false;
  const ids = new Set<string>();
  const names = new Set(['ohne team', 'firma gesamt']);
  for (const entry of value) {
    if (!entry || !planningTeamId(entry.id) || ids.has(entry.id) || typeof entry.name !== 'string' || hasControl(entry.name)) return false;
    if (entry.archived !== undefined && (activeOnly || entry.archived !== true)) return false;
    const key = teamNameKey(entry.name);
    if (!key || cleanTeamName(entry.name).length > 60 || names.has(key)) return false;
    ids.add(entry.id);
    names.add(key);
  }
  return activeOnly || ([...defaultIds].every(id => ids.has(id)) && value.some(team => !team.archived));
}

export function validOfferTeams(value: unknown, teams: PlanningTeamDefinition[]): value is OfferTeams {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 3) return false;
  const ids = new Set(teams.filter(team => !team.archived).map(team => team.id));
  return (Object.keys(offerAreas) as OfferArea[]).every(area =>
    Object.prototype.hasOwnProperty.call(value, area) && ids.has((value as OfferTeams)[area]));
}

const endpoint = '/projects/week-plan/team-settings';
type TeamResponse = PlanningTeamSettings & { organizationId: string; viewerId: string };
function readSettings(data: TeamResponse, organizationId: string, viewerId: string): PlanningTeamSettings {
  if (!data || data.organizationId !== organizationId || data.viewerId !== viewerId
    || !Number.isSafeInteger(data.version) || data.version < 0 || !validTeamList(data.teams)) throw new Error('Firmenteams sind unvollständig.');
  const offerTeams = data.offerTeams === undefined ? defaultOfferTeams : data.offerTeams;
  if (!validOfferTeams(offerTeams, data.teams)) throw new Error('Zuordnung der Angebotsbereiche ist unvollständig.');
  return { version: data.version, teams: data.teams, offerTeams };
}

export async function getPlanningTeamSettings(organizationId: string, viewerId: string, signal: AbortSignal) {
  const { data } = await apiClient.get<{ data: TeamResponse }>(endpoint, { signal, retries: 0 });
  return readSettings(data, organizationId, viewerId);
}

export async function writePlanningTeamSettings(organizationId: string, viewerId: string, settings: PlanningTeamSettings) {
  const { data } = await apiClient.put<{ data: TeamResponse }>(endpoint, settings, { retries: 0 });
  const saved = readSettings(data, organizationId, viewerId);
  return confirmSettings(saved, settings);
}

function confirmSettings(saved: PlanningTeamSettings, settings: PlanningTeamSettings) {
  if (saved.version !== settings.version + 1 || saved.teams.length !== settings.teams.length || !saved.teams.every((team, index) => {
    const requested = settings.teams[index];
    return team.id === requested.id && team.name === cleanTeamName(requested.name) && team.archived === requested.archived;
  })
    || !(Object.keys(offerAreas) as OfferArea[]).every(area => saved.offerTeams[area] === settings.offerTeams[area])) throw new Error('Firmenteams wurden nicht bestätigt.');
  return saved;
}

export async function writePlanningTeamStatus(
  organizationId: string, viewerId: string, settings: PlanningTeamSettings, teamId: string, replacementTeam?: string,
) {
  const path = `${endpoint}/${encodeURIComponent(teamId)}/status`;
  const body = replacementTeam ? { version: settings.version, archived: true, replacementTeam } : { version: settings.version, archived: false };
  const { data } = await apiClient.put<{ data: TeamResponse }>(path, body, { retries: 0 });
  const saved = readSettings(data, organizationId, viewerId);
  const teams = settings.teams.map(team => team.id === teamId ? { id: team.id, name: team.name, archived: replacementTeam ? true as const : undefined } : team);
  const offerTeams = { ...settings.offerTeams };
  if (replacementTeam) {
    for (const area of Object.keys(offerAreas) as OfferArea[]) {
      if (offerTeams[area] === teamId) offerTeams[area] = replacementTeam;
    }
  }
  return confirmSettings(saved, { ...settings, teams, offerTeams });
}
