import type { Prisma } from '@bauplan/database';
import { companyPlanningData } from './companyWeekPlan';
import { capacityDays, capacityLoad, planningWindow } from './projectCapacity';
import { ProjectInputError, projectDate } from './projectRecord';
import { defaultOfferTeams, defaultPlanningTeams, type OfferTeams, type PlanningTeamDefinition } from './companyPlanningTeams';

const dayMs = 86_400_000;
const weekMs = 7 * dayMs;

export function companyPreviewWindow(query: Record<string, unknown>) {
  const start = projectDate(query.start);
  if (Object.keys(query).some(key => key !== 'start' && key !== 'weeks') || !start || start.getUTCDay() !== 1
    || (query.weeks !== '4' && query.weeks !== '8' && query.weeks !== '12')) throw new ProjectInputError('capacity_window_invalid');
  return planningWindow(start, Number(query.weeks) * 7);
}

const openOffer = (organizationId: string): Prisma.QuoteWhereInput => ({
  organizationId, status: 'SENT', nextRevision: null, projects: { none: {} },
  customerOrderConfirmation: { isNot: { status: { in: ['CONFIRMED', 'INVOICED'] } } },
  OR: [{ pipelineForecast: null }, { pipelineForecast: { pipelineStatus: { in: [
    'OFFER_SUBMITTED', 'OFFER_UNDER_REVIEW', 'CUSTOMER_QUESTION', 'NEGOTIATION', 'DECISION_PENDING', 'VERBALLY_ACCEPTED', 'POSTPONED',
  ] } } }],
});

const monday = (date: Date) => Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - (date.getUTCDay() || 7) + 1);
const totals = () => ({ availableMinutes: 0, fixedMinutes: 0, weightedMinutes: 0, overloadMinutes: 0, missingProfiles: 0, missingTaskHours: 0 });

export async function companyCapacityPreview(tx: Prisma.TransactionClient, organizationId: string, window: ReturnType<typeof companyPreviewWindow>,
  closed: ReadonlyMap<string, unknown>, teams: readonly PlanningTeamDefinition[] = defaultPlanningTeams, offerTeams: OfferTeams = defaultOfferTeams) {
  const [planning, offers, projectsWithoutTasks, confirmedWithoutProject] = await Promise.all([
    companyPlanningData(tx, organizationId, window),
    tx.quote.findMany({ where: { ...openOffer(organizationId), AND: [{ OR: [{ pipelineForecast: null }, { pipelineForecast: { OR: [
      { executionStart: null }, { executionEnd: null }, { executionStart: { lt: new Date(+window.end + dayMs) }, executionEnd: { gte: window.start } },
    ] } }] }] }, select: { pipelineForecast: { select: { executionStart: true, executionEnd: true, winProbability: true,
      capacityDemands: { where: { organizationId }, select: { area: true, hours: true } },
    } } }, take: 5001 }),
    tx.project.count({ where: { organizationId, archivedAt: null, status: { notIn: ['COMPLETED', 'CANCELLED'] }, tasks: { none: {} }, AND: [
      { OR: [{ startDate: null }, { startDate: { lt: new Date(+window.end + dayMs) } }] },
      { OR: [{ endDate: null }, { endDate: { gte: window.start } }] },
    ] } }),
    tx.quote.count({ where: { organizationId, nextRevision: null, projects: { none: {} },
      customerOrderConfirmation: { isNot: { projectId: { not: null } } }, OR: [
        { status: 'APPROVED' }, { status: 'SENT', pipelineForecast: { pipelineStatus: 'ORDER_RECEIVED' } },
        { customerOrderConfirmation: { status: { in: ['CONFIRMED', 'INVOICED'] } } },
      ],
    } }),
  ]);
  if (offers.length > 5000) throw new ProjectInputError('capacity_source_limit', 503);
  const { people, tasks, byPerson, absences } = planning;
  const teamIds = new Set(teams.map(team => team.id));
  if (people.some(person => person.planningTeam && !teamIds.has(person.planningTeam))) throw new ProjectInputError('planning_team_settings_unavailable', 503);
  const groups = ['ALL', ...teamIds, 'NO_TEAM'];
  const groupByPerson = new Map(people.map(person => [person.id, person.planningTeam ?? 'NO_TEAM' as const]));
  const load = capacityLoad(tasks, window.dates, '');
  const weeks = Array.from({ length: window.days / 7 }, (_, index) => {
    const dates = window.dates.slice(index * 7, index * 7 + 7);
    const rows = Object.fromEntries(groups.map(group => [group, totals()]));
    const start = dates[0], end = dates[6];
    let unassignedTasks = 0, unassignedMinutes = 0;
    for (const date of dates) unassignedMinutes += load.get('')?.daily.get(date)?.plannedMinutes ?? 0;
    rows.ALL.fixedMinutes = unassignedMinutes;
    for (const person of people) {
      const group = rows[groupByPerson.get(person.id)!];
      const days = capacityDays(dates, byPerson.get(person.id) ?? null, true, load.get(person.id), absences.get(person.id), closed);
      for (const day of days) for (const row of [group, rows.ALL]) {
        row.availableMinutes += day.availableMinutes ?? 0;
        row.fixedMinutes += day.plannedMinutes;
        row.overloadMinutes += day.overloadMinutes ?? 0;
      }
      if (days.some(day => day.availableMinutes === null)) {
        group.missingProfiles++;
        rows.ALL.missingProfiles++;
      }
    }
    for (const task of tasks) {
      if (+task.startDate > Date.parse(end) || +task.endDate < Date.parse(start)) continue;
      if (!task.assigneeId) unassignedTasks++;
      if (task.plannedMinutes !== null) continue;
      rows.ALL.missingTaskHours++;
      const group = groupByPerson.get(task.assigneeId);
      if (group) rows[group].missingTaskHours++;
    }
    return { start, end, rows, unassignedTasks, unassignedMinutes, closedDays: dates.filter(date => closed.has(date)).length };
  });
  let offersWithoutPlanning = 0;
  for (const { pipelineForecast: forecast } of offers) {
    const start = forecast?.executionStart, end = forecast?.executionEnd;
    const probability = forecast ? Number(forecast.winProbability) : NaN;
    if (!start || !end || end < start || !forecast.capacityDemands.length || !Number.isFinite(probability) || probability < 0 || probability > 100
      || forecast.capacityDemands.some(demand => !Number.isFinite(Number(demand.hours)) || Number(demand.hours) < 0 || Number(demand.hours) > 1_000_000)) {
      offersWithoutPlanning++;
      continue;
    }
    const first = monday(start), count = (monday(end) - first) / weekMs + 1;
    for (const { start: weekStart, rows } of weeks) {
      const offset = (Date.parse(weekStart) - first) / weekMs;
      if (offset < 0 || offset >= count) continue;
      for (const demand of forecast.capacityDemands) {
        const minutes = Math.round(Number(demand.hours) * 60 * probability / 100);
        const portion = Math.floor(minutes / count) + Number(offset < minutes % count);
        rows[offerTeams[demand.area]].weightedMinutes += portion;
        rows.ALL.weightedMinutes += portion;
      }
    }
  }
  const unallocatedTasks = [...load.values()].reduce((sum, row) => sum + row.unallocatedTasks, 0);
  return { start: window.dates[0], end: window.dates.at(-1), teams, offerTeams, weeks, offersWithoutPlanning, projectsWithoutTasks, confirmedWithoutProject, unallocatedTasks };
}
