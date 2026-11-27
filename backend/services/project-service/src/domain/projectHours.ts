import { ProjectInputError, projectDate } from './projectRecord';

type Task = { id: string; status: string; plannedMinutes: number | null };
type Entry = { id: string; status: string; minutes: number; workDate: Date; approvedAt: Date | null; cancelledAt: Date | null };
/** Project-level lifetime budget vs approved time. No inferred task matching, earned value, or money. */
export function projectHours(tasks: Task[], entries: Entry[], asOfDate: string) {
  const invalid = () => { throw new ProjectInputError('project_hours_source_invalid', 503); };
  if (!projectDate(asOfDate) || tasks.length > 1000 || entries.length > 10000
    || new Set(tasks.map(task => task.id)).size !== tasks.length || new Set(entries.map(entry => entry.id)).size !== entries.length) invalid();
  const plan = { taskCount: 0, estimatedTasks: 0, missingTasks: 0, cancelledTasks: 0, knownMinutes: 0, budgetMinutes: null as number | null };
  for (const task of tasks) {
    if (!['TODO', 'IN_PROGRESS', 'DONE', 'CANCELLED'].includes(task.status)
      || (task.plannedMinutes !== null && (!Number.isInteger(task.plannedMinutes) || task.plannedMinutes < 0 || task.plannedMinutes > 600000))) invalid();
    if (task.status === 'CANCELLED') { plan.cancelledTasks++; continue; }
    plan.taskCount++;
    if (task.plannedMinutes === null) plan.missingTasks++;
    else { plan.estimatedTasks++; plan.knownMinutes += task.plannedMinutes; }
  }
  if (plan.taskCount > 0 && plan.missingTasks === 0) plan.budgetMinutes = plan.knownMinutes;
  const actual = { approved: { entries: 0, minutes: 0 }, pending: { entries: 0, minutes: 0 }, cancelled: { entries: 0, minutes: 0 } };
  const monthly = new Map<string, { month: string; approvedMinutes: number; pendingMinutes: number; approvedEntries: number; pendingEntries: number }>();
  for (const entry of entries) {
    if (!(entry.workDate instanceof Date) || !Number.isFinite(entry.workDate.getTime())) invalid();
    const date = entry.workDate.toISOString().slice(0, 10);
    if (!projectDate(date) || date < '2000-01-01' || date > asOfDate || entry.workDate.toISOString() !== `${date}T00:00:00.000Z`
      || !Number.isInteger(entry.minutes) || entry.minutes < 1 || entry.minutes > 1440
      || !['PENDING', 'APPROVED', 'CANCELLED'].includes(entry.status)
      || (entry.approvedAt !== null && (!(entry.approvedAt instanceof Date) || !Number.isFinite(entry.approvedAt.getTime())))
      || (entry.status === 'PENDING' && entry.approvedAt !== null)
      || (entry.status === 'APPROVED' && entry.approvedAt === null)
      || (entry.status === 'CANCELLED' ? !(entry.cancelledAt instanceof Date) || !Number.isFinite(entry.cancelledAt.getTime()) : entry.cancelledAt !== null)) invalid();
    const bucket = entry.status === 'APPROVED' ? actual.approved : entry.status === 'PENDING' ? actual.pending : actual.cancelled;
    bucket.entries++; bucket.minutes += entry.minutes;
    if (entry.status === 'CANCELLED') continue;
    const month = date.slice(0, 7), row = monthly.get(month) ?? { month, approvedMinutes: 0, pendingMinutes: 0, approvedEntries: 0, pendingEntries: 0 };
    if (entry.status === 'APPROVED') { row.approvedMinutes += entry.minutes; row.approvedEntries++; }
    else { row.pendingMinutes += entry.minutes; row.pendingEntries++; }
    monthly.set(month, row);
  }
  const budget = plan.budgetMinutes, approved = actual.approved.minutes;
  return { plan, actual, comparison: {
    deltaMinutes: budget === null ? null : approved - budget,
    remainingMinutes: budget === null ? null : Math.max(0, budget - approved),
    consumedBasisPoints: budget === null || budget === 0 ? null : Math.round(approved * 10000 / budget),
  }, months: [...monthly.values()].sort((a, b) => b.month.localeCompare(a.month)) };
}
