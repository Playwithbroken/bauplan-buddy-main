import { Prisma } from '@bauplan/database';
import { approvedLaborValue, berlinDate } from './projectLabor';
import { projectHours } from './projectHours';
import { ProjectInputError } from './projectRecord';
import { adjustmentLimit } from './projectCostAdjustments';

type Section = { id: string; name: string };
type Task = Parameters<typeof projectHours>[0][number] & { sectionId: string | null };
type Entry = Parameters<typeof projectHours>[1][number] & Parameters<typeof approvedLaborValue>[0] & {
  sectionId: string | null;
  sectionCapturedAt: Date | null;
};
type Adjustment = { id: string; sectionId: string | null; netAmount: Prisma.Decimal };

export function projectSectionLabor(sections: Section[], tasks: Task[], entries: Entry[], now: Date, adjustments: Adjustment[] = []) {
  const invalid = () => new ProjectInputError('project_section_labor_source_invalid', 503);
  if (sections.length > 1000 || tasks.length > 1000 || entries.length > 10000 || adjustments.length > adjustmentLimit
    || new Set(sections.map(section => section.id)).size !== sections.length
    || new Set(tasks.map(task => task.id)).size !== tasks.length
    || new Set(entries.map(entry => entry.id)).size !== entries.length
    || new Set(adjustments.map(row => row.id)).size !== adjustments.length) throw invalid();

  const bucket = (section: Section | null) => ({
    section, tasks: [] as Task[], entries: [] as Entry[], manualCount: 0, manualNet: new Prisma.Decimal(0),
  });
  const groups = new Map<string | null, ReturnType<typeof bucket>>();
  for (const section of sections) groups.set(section.id, bucket(section));
  groups.set(null, bucket(null));
  for (const task of tasks) {
    const group = groups.get(task.sectionId);
    if (!group) throw invalid();
    group.tasks.push(task);
  }
  for (const entry of entries) {
    const group = groups.get(entry.sectionId);
    if (!group || (entry.sectionId !== null && entry.sectionCapturedAt === null)) throw invalid();
    group.entries.push(entry);
  }
  for (const adjustment of adjustments) {
    const group = groups.get(adjustment.sectionId);
    if (!group || !adjustment.netAmount.isFinite() || adjustment.netAmount.isZero()
      || adjustment.netAmount.decimalPlaces() > 2 || adjustment.netAmount.abs().gte('1000000000000')) throw invalid();
    group.manualCount++;
    group.manualNet = group.manualNet.plus(adjustment.netAmount);
  }

  const asOfDate = berlinDate(now);
  const rows = [...groups.values()].map(({ section, tasks, entries, manualCount, manualNet }) => {
    const { plan, actual, comparison } = projectHours(tasks, entries, asOfDate);
    let laborNet = new Prisma.Decimal(0);
    let legacyEntries = 0;
    for (const entry of entries) {
      const approved = approvedLaborValue(entry, now);
      if (approved !== null) laborNet = laborNet.plus(approved);
      if (entry.status !== 'CANCELLED' && entry.sectionCapturedAt === null) legacyEntries++;
    }
    return {
      section, taskCount: plan.taskCount, missingTasks: plan.missingTasks,
      knownMinutes: plan.knownMinutes, budgetMinutes: plan.budgetMinutes,
      approvedMinutes: actual.approved.minutes, pendingMinutes: actual.pending.minutes,
      deltaMinutes: comparison.deltaMinutes, approvedLaborNet: laborNet.toFixed(2), legacyEntries,
      manualCosts: { count: manualCount, net: manualNet.toFixed(2) },
    };
  });
  return { asOfDate, rows };
}
