import type { Prisma } from '@bauplan/database';
import { ProjectInputError } from './projectRecord';

export type PlanningTeamDefinition = { id: string; name: string; archived?: true };
export const defaultPlanningTeams: readonly PlanningTeamDefinition[] = [
  { id: 'CONSTRUCTION', name: 'Konstruktion' }, { id: 'WORKSHOP', name: 'Werkstatt' }, { id: 'ASSEMBLY', name: 'Montage' },
];
export const defaultOfferTeams = { CONSTRUCTION: 'CONSTRUCTION', WORKSHOP: 'WORKSHOP', ASSEMBLY: 'ASSEMBLY' } as const;
export type OfferTeams = Record<keyof typeof defaultOfferTeams, string>;
const defaultIds = new Set(defaultPlanningTeams.map(team => team.id));
const offerAreas = Object.keys(defaultOfferTeams) as (keyof OfferTeams)[];
export function planningTeamId(value: unknown): value is string {
  return typeof value === 'string' && (defaultIds.has(value) || /^TEAM_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value));
}

function invalid(): never { throw new ProjectInputError('planning_teams_invalid'); }

export function planningTeamSettings(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !['version', 'teams', 'offerTeams'].includes(key))) return invalid();
  const { version, teams, offerTeams } = value as { version: number; teams: unknown[]; offerTeams?: unknown };
  if (!Number.isInteger(version) || version < 0 || version >= 2147483647 || !Array.isArray(teams)
    || teams.length < defaultPlanningTeams.length || teams.length > 24) return invalid();
  const ids = new Set<string>();
  const activeIds = new Set<string>();
  const names = new Set(['ohne team', 'firma gesamt']);
  const validated = teams.map((item): PlanningTeamDefinition => {
    if (!item || typeof item !== 'object' || Array.isArray(item) || Object.keys(item).some(key => !['id', 'name', 'archived'].includes(key))) return invalid();
    const { id, name, archived } = item as Record<string, unknown>;
    if (!planningTeamId(id) || ids.has(id) || typeof name !== 'string' || /[\u0000-\u001f\u007f\u2028\u2029]/.test(name)) return invalid();
    if (archived !== undefined && archived !== true) return invalid();
    const clean = name.trim().replace(/ {2,}/g, ' ');
    const normalized = clean.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de-DE');
    if (!clean || clean.length > 60 || names.has(normalized)) return invalid();
    ids.add(id);
    if (archived !== true) activeIds.add(id);
    names.add(normalized);
    const team: PlanningTeamDefinition = { id, name: clean };
    return archived === true ? { ...team, archived } : team;
  });
  if (!activeIds.size || defaultPlanningTeams.some(team => !ids.has(team.id))) return invalid();
  if (offerTeams === undefined) return { version, teams: validated };
  if (!offerTeams || typeof offerTeams !== 'object' || Array.isArray(offerTeams) || Object.keys(offerTeams).length !== 3) return invalid();
  const mapping = offerTeams as OfferTeams;
  if (!offerAreas.every(area => Object.hasOwn(mapping, area) && activeIds.has(mapping[area]))) return invalid();
  return { version, teams: validated, offerTeams: { CONSTRUCTION: mapping.CONSTRUCTION, WORKSHOP: mapping.WORKSHOP, ASSEMBLY: mapping.ASSEMBLY } };
}

export async function loadPlanningTeamSettings(tx: Prisma.TransactionClient, organizationId: string) {
  const row = await tx.companyPlanningTeamSettings.findUnique({ where: { organizationId }, select: { version: true, teams: true, offerTeams: true } });
  if (!row) return { version: 0, teams: defaultPlanningTeams, offerTeams: defaultOfferTeams };
  try {
    const settings = planningTeamSettings(row);
    return { ...settings, offerTeams: settings.offerTeams ?? defaultOfferTeams };
  }
  catch { throw new ProjectInputError('planning_team_settings_unavailable', 503); }
}

export async function savePlanningTeamSettings(tx: Prisma.TransactionClient, organizationId: string, input: ReturnType<typeof planningTeamSettings>) {
  const current = await loadPlanningTeamSettings(tx, organizationId);
  if (input.version !== current.version) throw new ProjectInputError('planning_team_settings_conflict', 409);
  const previousTeams = new Map(current.teams.map(team => [team.id, team] as const));
  const ids = new Set(input.teams.map(team => team.id));
  if (current.teams.some(team => !ids.has(team.id))) throw new ProjectInputError('planning_team_removal_unsupported', 409);
  if (input.teams.some(team => team.archived !== previousTeams.get(team.id)?.archived)) {
    throw new ProjectInputError('planning_team_status_requires_transfer', 409);
  }
  const { version, teams, offerTeams = current.offerTeams } = input;
  return persistPlanningTeams(tx, organizationId, version, teams, offerTeams);
}

async function persistPlanningTeams(tx: Prisma.TransactionClient, organizationId: string, version: number, teams: PlanningTeamDefinition[], offerTeams: OfferTeams) {
  if (version === 0) await tx.companyPlanningTeamSettings.create({ data: { organizationId, teams, offerTeams } });
  else {
    const updated = await tx.companyPlanningTeamSettings.updateMany({ where: { organizationId, version }, data: { teams, offerTeams, version: { increment: 1 } } });
    if (updated.count !== 1) throw new ProjectInputError('planning_team_settings_conflict', 409);
  }
  return { version: version + 1, teams, offerTeams };
}

type PlanningTeamStatusChange = { teamId: string; version: number; replacementTeam?: string };

export function planningTeamStatusChange(teamId: unknown, value: unknown): PlanningTeamStatusChange {
  if (!planningTeamId(teamId) || !value || typeof value !== 'object' || Array.isArray(value)) return invalid();
  const { version, archived, replacementTeam } = value as Record<string, unknown>;
  if (Object.keys(value).some(key => !['version', 'archived', 'replacementTeam'].includes(key))
    || typeof version !== 'number' || !Number.isInteger(version) || version < 0 || version >= 2147483647) return invalid();
  if (archived === true && planningTeamId(replacementTeam) && replacementTeam !== teamId) return { teamId, version, replacementTeam };
  if (archived === false && replacementTeam === undefined) return { teamId, version };
  return invalid();
}

export async function changePlanningTeamStatus(tx: Prisma.TransactionClient, organizationId: string, input: PlanningTeamStatusChange) {
  const current = await loadPlanningTeamSettings(tx, organizationId);
  if (current.version !== input.version) throw new ProjectInputError('planning_team_settings_conflict', 409);
  const { teamId, version, replacementTeam } = input;
  const team = current.teams.find(item => item.id === teamId);
  const archiving = replacementTeam !== undefined;
  if (!team || Boolean(team.archived) === archiving) throw new ProjectInputError('planning_team_unavailable', 409);
  const activeReplacement = replacementTeam && current.teams.find(item => item.id === replacementTeam && !item.archived);
  if (replacementTeam && !activeReplacement) throw new ProjectInputError('planning_team_replacement_unavailable', 409);

  const teams = current.teams.map(item => {
    if (item.id !== teamId) return item;
    return replacementTeam ? { id: item.id, name: item.name, archived: true as const } : { id: item.id, name: item.name };
  });
  const offerTeams = { ...current.offerTeams };
  if (replacementTeam) {
    for (const area of offerAreas) {
      if (offerTeams[area] === teamId) offerTeams[area] = replacementTeam;
    }
  }
  const saved = await persistPlanningTeams(tx, organizationId, version, teams, offerTeams);
  if (replacementTeam) {
    await tx.user.updateMany({ where: { organizationId, planningTeam: teamId }, data: { planningTeam: replacementTeam } });
  }
  return saved;
}
