import { apiClient } from '@/services/apiClient';
import { calendarAdvance, taskDate } from './projectTasks.api';
import { defaultOfferTeams, defaultPlanningTeams, validOfferTeams, validTeamList, type OfferTeams, type PlanningTeamDefinition } from './companyPlanningTeams.api';

const endpoint = '/projects/week-plan';
const nonnegative = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
export const capacityHorizons = [4, 8, 12] as const;
export type CapacityHorizon = typeof capacityHorizons[number];
export type CapacityGroup = string;
export const capacityGroups = (teams: PlanningTeamDefinition[]) => [
  { id: 'ALL', name: 'Firma gesamt' }, ...teams, { id: 'NO_TEAM', name: 'Ohne Team' },
];
type CapacityTotals = { availableMinutes: number; fixedMinutes: number; weightedMinutes: number; overloadMinutes: number; missingProfiles: number; missingTaskHours: number };
type PreviewWeek = { start: string; end: string; rows: Record<CapacityGroup, CapacityTotals>; unassignedTasks: number; unassignedMinutes: number; closedDays: number };
type PreviewResponse = { schemaVersion: 1; organizationId: string; viewerId: string; start: string; end: string;
  teams?: PlanningTeamDefinition[]; offerTeams?: OfferTeams; weeks: PreviewWeek[]; offersWithoutPlanning: number; projectsWithoutTasks: number; confirmedWithoutProject: number; unallocatedTasks: number };

const totalFields = ['availableMinutes', 'fixedMinutes', 'weightedMinutes', 'overloadMinutes', 'missingProfiles', 'missingTaskHours'] as const;
export async function getCapacityPreview(organizationId: string, viewerId: string, start: string, horizon: CapacityHorizon, signal: AbortSignal) {
  const { data } = await apiClient.get<{ data: PreviewResponse }>(`${endpoint}/preview?start=${encodeURIComponent(start)}&weeks=${horizon}`, { signal, retries: 0 });
  const teams = data?.teams === undefined ? defaultPlanningTeams : data.teams;
  if (!validTeamList(teams, true)) throw new Error('Firmenteams in der Vorschau sind unvollständig.');
  const offerTeams = data?.offerTeams === undefined ? defaultOfferTeams : data.offerTeams;
  if (!validOfferTeams(offerTeams, teams)) throw new Error('Zuordnung der Angebotsbereiche ist unvollständig.');
  const receiving = new Set(Object.values(offerTeams));
  const allGroups = capacityGroups(teams).map(team => team.id);
  const teamGroups = allGroups.filter(group => group !== 'ALL');
  const validWeek = (week: PreviewWeek, index: number) => {
    if (!week || week.start !== calendarAdvance(start, index * 7) || week.end !== calendarAdvance(start, index * 7 + 6)
      || !nonnegative(week.unassignedTasks) || !nonnegative(week.unassignedMinutes) || !nonnegative(week.closedDays) || week.closedDays > 7
      || !week.rows || Object.keys(week.rows).length !== allGroups.length || !allGroups.every(key => {
        const row = week.rows[key];
        return row && totalFields.every(field => nonnegative(row[field])) && row.overloadMinutes <= row.fixedMinutes
          && (key === 'ALL' || receiving.has(key) || row.weightedMinutes === 0);
      })) return false;
    return totalFields.every(field => {
      const subtotal = teamGroups.reduce((sum, team) => sum + week.rows[team][field], 0);
      if (field === 'missingTaskHours') return week.rows.ALL[field] >= subtotal && week.rows.ALL[field] - subtotal <= week.unassignedTasks;
      return week.rows.ALL[field] === subtotal + (field === 'fixedMinutes' ? week.unassignedMinutes : 0);
    });
  };
  if (!data || data.schemaVersion !== 1 || data.organizationId !== organizationId || data.viewerId !== viewerId || data.start !== start
    || data.end !== calendarAdvance(start, horizon * 7 - 1) || !Array.isArray(data.weeks) || data.weeks.length !== horizon || !data.weeks.every(validWeek)
    || ![data.offersWithoutPlanning, data.projectsWithoutTasks, data.confirmedWithoutProject, data.unallocatedTasks].every(nonnegative)) throw new Error('Auslastungsvorschau ist unvollständig.');
  return data;
}

export const germanStates = {
  BW: 'Baden-Württemberg', BY: 'Bayern', BE: 'Berlin', BB: 'Brandenburg', HB: 'Bremen', HH: 'Hamburg', HE: 'Hessen',
  MV: 'Mecklenburg-Vorpommern', NI: 'Niedersachsen', NW: 'Nordrhein-Westfalen', RP: 'Rheinland-Pfalz', SL: 'Saarland',
  SN: 'Sachsen', ST: 'Sachsen-Anhalt', SH: 'Schleswig-Holstein', TH: 'Thüringen',
} as const;
export type CalendarPeriod = { start: string; end: string; kind: 'HOLIDAY' | 'COMPANY_VACATION'; label: string };
export type PlanningCalendar = { version: number; country: 'DE' | 'AT' | null; region: keyof typeof germanStates | null; periods: CalendarPeriod[] };
type CalendarResponse = PlanningCalendar & { organizationId: string; viewerId: string };

function readCalendar(data: CalendarResponse, organizationId: string, viewerId: string): PlanningCalendar {
  if (!data || data.organizationId !== organizationId || data.viewerId !== viewerId || !nonnegative(data.version)
    || ![null, 'DE', 'AT'].includes(data.country) || (data.country === 'DE' ? !data.region || !Object.prototype.hasOwnProperty.call(germanStates, data.region) : data.region !== null)
    || !Array.isArray(data.periods) || data.periods.length > 200 || !data.periods.every(period => period && taskDate(period.start) && taskDate(period.end)
      && period.end >= period.start && (period.kind === 'HOLIDAY' || period.kind === 'COMPANY_VACATION') && typeof period.label === 'string' && !!period.label.trim())) {
    throw new Error('Firmenkalender ist unvollständig.');
  }
  const { version, country, region, periods } = data;
  return { version, country, region, periods };
}

export async function getPlanningCalendar(organizationId: string, viewerId: string, signal: AbortSignal) {
  const { data } = await apiClient.get<{ data: CalendarResponse }>(`${endpoint}/calendar`, { signal, retries: 0 });
  return readCalendar(data, organizationId, viewerId);
}

export async function writePlanningCalendar(organizationId: string, viewerId: string, calendar: PlanningCalendar) {
  const { data } = await apiClient.put<{ data: CalendarResponse }>(`${endpoint}/calendar`, calendar, { retries: 0 });
  const saved = readCalendar(data, organizationId, viewerId);
  if (saved.version !== calendar.version + 1 || saved.country !== calendar.country || saved.region !== calendar.region
    || saved.periods.length !== calendar.periods.length || !calendar.periods.every(period => saved.periods.some(current =>
      current.start === period.start && current.end === period.end && current.kind === period.kind && current.label === period.label.trim()))) {
    throw new Error('Speichern des Firmenkalenders nicht bestätigt.');
  }
  return saved;
}
