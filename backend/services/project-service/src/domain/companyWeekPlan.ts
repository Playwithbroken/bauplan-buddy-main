import type { Prisma } from '@bauplan/database';
import { agendaName } from './agenda';
import { capacityDays, capacityLoad, capacityPlan, capacityWindow } from './projectCapacity';
import { ProjectInputError } from './projectRecord';
import { planningAbsences } from './planningAbsence';
import { defaultPlanningTeams, planningTeamId, type PlanningTeamDefinition } from './companyPlanningTeams';

export function planningTeamChange(value: unknown): { team: string | null; previousTeam: string | null } {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 2) {
    throw new ProjectInputError('planning_team_invalid');
  }
  const { team, previousTeam } = value as Record<string, unknown>;
  const valid = (entry: unknown): entry is string | null => entry === null || planningTeamId(entry);
  if (!valid(team) || !valid(previousTeam)) throw new ProjectInputError('planning_team_invalid');
  return { team, previousTeam };
}

export function companyWeekWindow(query: Record<string, unknown>) {
  if (Object.keys(query).some(key => key !== 'start')) throw new ProjectInputError('capacity_query_invalid');
  const week = capacityWindow({ ...query, days: '7' });
  if (week.start.getUTCDay() !== 1) throw new ProjectInputError('capacity_window_invalid');
  return week;
}

export async function companyPlanningData(tx: Prisma.TransactionClient, organizationId: string, window: ReturnType<typeof capacityWindow>, personIds?: string[]) {
  const selected = personIds ? { in: personIds } : undefined;
  const [people, tasks] = await Promise.all([
    tx.user.findMany({ where: { organizationId, id: selected, status: 'ACTIVE', role: { in: ['ADMIN', 'MANAGER', 'USER'] } },
      select: { id: true, firstName: true, lastName: true, email: true, planningTeam: true }, orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }, { id: 'asc' }], take: 201 }),
    tx.projectTask.findMany({ where: { organizationId, assigneeId: selected, status: { in: ['TODO', 'IN_PROGRESS'] }, startDate: { lte: window.end }, endDate: { gte: window.start },
      project: { is: { archivedAt: null, status: { notIn: ['CANCELLED', 'COMPLETED'] } } } },
      select: { id: true, title: true, projectId: true, assigneeId: true, startDate: true, endDate: true, plannedMinutes: true, calendarMode: true,
        assignee: { select: { removedAt: true } }, section: { select: { name: true } },
        project: { select: { name: true, workCalendar: { select: { workingWeekdays: true, exceptions: true } } } } },
      orderBy: [{ startDate: 'asc' }, { id: 'asc' }], take: 5001 }),
  ]);
  if (people.length > 200 || tasks.length > 5000) throw new ProjectInputError('capacity_source_limit', 503);
  const ids = new Set(people.map(person => person.id));
  const [profiles, absences] = await Promise.all([
    tx.userWorkCapacity.findMany({ where: { organizationId, userId: { in: [...ids] } }, select: { userId: true, weeklyMinutes: true, exceptions: true }, take: 201 }),
    planningAbsences(tx, organizationId, [...ids], window.start, window.end),
  ]);
  const byPerson = new Map(profiles.map(profile => [profile.userId, capacityPlan(profile)]));
  return { people, byPerson, absences, tasks: tasks.map(task => ({ ...task,
    assigneeId: task.assigneeId && task.assignee && !task.assignee.removedAt && ids.has(task.assigneeId) ? task.assigneeId : '',
  })) };
}

export async function companyWeekPlan(tx: Prisma.TransactionClient, organizationId: string, week: ReturnType<typeof companyWeekWindow>,
  closed: ReadonlyMap<string, string[]> = new Map(), teams: readonly PlanningTeamDefinition[] = defaultPlanningTeams) {
  const { people, byPerson, absences, tasks } = await companyPlanningData(tx, organizationId, week);
  const teamIds = new Set(teams.map(team => team.id));
  if (people.some(person => person.planningTeam && !teamIds.has(person.planningTeam))) throw new ProjectInputError('planning_team_settings_unavailable', 503);
  const describe = (task: typeof tasks[number]) => ({ id: task.id, title: task.title, projectId: task.projectId, project: task.project.name, section: task.section?.name ?? null });
  type Entry = ReturnType<typeof describe> & { minutes: number | null };
  const entries = new Map<string, Map<string, Entry[]>>();
  const load = capacityLoad(tasks, week.dates, '', (task, date, minutes) => {
    const daily = entries.get(task.assigneeId) ?? new Map<string, Entry[]>();
    const list = daily.get(date) ?? [];
    list.push({ ...describe(task), minutes });
    daily.set(date, list);
    entries.set(task.assigneeId, daily);
  });
  function row(id: string, name: string, team: string | null) {
    const profile = byPerson.get(id), demand = load.get(id), daysOff = absences.get(id);
    return { id, name, team, missingPlans: demand?.missingPlans ?? 0, unallocatedTasks: demand?.unallocatedTasks ?? 0,
      daily: capacityDays(week.dates, profile ?? null, true, demand, daysOff, id ? closed : undefined).map(({ projectMinutes: _projectMinutes, absent, closed: _closed, ...day }) => ({
        ...day, ...(absent ? { absence: daysOff?.get(day.date) } : {}), reducedCapacity: !!profile && day.availableMinutes! < profile.weeklyMinutes[(new Date(day.date).getUTCDay() || 7) - 1],
        tasks: entries.get(id)?.get(day.date) ?? [],
      })) };
  }

  return { start: week.dates[0], end: week.dates[6], dates: week.dates, teams, closedDays: [...closed].map(([date, labels]) => ({ date, labels })),
    rows: people.map(person => row(person.id, agendaName(person), person.planningTeam)),
    unassigned: load.has('') ? row('', 'Ohne aktive Zuordnung', null) : null };
}
