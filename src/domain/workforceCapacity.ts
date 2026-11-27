import type {
  ProjectPlanningArea,
  WorkforceCapacityEvent,
  WorkforceMember,
} from "@/domain/workspace";

export {
  normalizeWorkforceCapacityEvents,
  normalizeWorkforceMembers,
} from "@/domain/workforceCapacityNormalization";

const dayMs = 86_400_000;
const areas: ProjectPlanningArea[] = [
  "construction",
  "workshop",
  "assembly",
];

function parseDate(value: string) {
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function weekKey(date: Date) {
  const target = new Date(date);
  const day = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1, 12));
  const week = Math.ceil(((target.getTime() - yearStart.getTime()) / dayMs + 1) / 7);
  return `${target.getUTCFullYear()}-KW${String(week).padStart(2, "0")}`;
}

export type WorkforceWeeklyCapacityRow = {
  week: string;
  area: ProjectPlanningArea;
  grossHours: number;
  absenceHours: number;
  additionalHours: number;
  netHours: number;
  plannableHours: number;
};

export type WorkforceMemberWeeklyCapacityRow = WorkforceWeeklyCapacityRow & {
  memberId: string;
};

function eventMatches(
  event: WorkforceCapacityEvent,
  member: WorkforceMember,
  value: string,
) {
  return (
    event.start <= value &&
    event.end >= value &&
    (!event.memberId || event.memberId === member.id) &&
    (!event.area || event.area === member.area)
  );
}

export function buildWorkforceMemberWeeklyCapacity(
  members: WorkforceMember[],
  events: WorkforceCapacityEvent[],
  rangeStart: string,
  rangeEnd: string,
) {
  const first = parseDate(rangeStart);
  const last = parseDate(rangeEnd);
  if (!first || !last || first > last) return [];
  const rows = new Map<string, WorkforceMemberWeeklyCapacityRow>();
  const cursor = new Date(first);
  while (cursor <= last) {
    const weekday = cursor.getUTCDay();
    if (weekday !== 0 && weekday !== 6) {
      const value = isoDate(cursor);
      for (const member of members) {
        if (
          !member.active ||
          (member.activeFrom && member.activeFrom > value) ||
          (member.activeUntil && member.activeUntil < value)
        ) {
          continue;
        }
        const dailyHours = member.weeklyHours / 5;
        const matching = events.filter((event) =>
          eventMatches(event, member, value),
        );
        const absenceHours = matching
          .filter((event) => event.type !== "overtime")
          .reduce(
            (maximum, event) =>
              Math.max(maximum, event.hoursPerDay ?? dailyHours),
            0,
          );
        const additionalHours = matching
          .filter((event) => event.type === "overtime")
          .reduce((sum, event) => sum + (event.hoursPerDay ?? 0), 0);
        const key = `${weekKey(cursor)}:${member.id}`;
        const row = rows.get(key) ?? {
          memberId: member.id,
          week: weekKey(cursor),
          area: member.area,
          grossHours: 0,
          absenceHours: 0,
          additionalHours: 0,
          netHours: 0,
          plannableHours: 0,
        };
        const availableRegular = Math.max(
          0,
          dailyHours - Math.min(dailyHours, absenceHours),
        );
        row.grossHours += dailyHours;
        row.absenceHours += Math.min(dailyHours, absenceHours);
        row.additionalHours += additionalHours;
        row.netHours += availableRegular + additionalHours;
        row.plannableHours +=
          availableRegular * (member.plannablePercent / 100) + additionalHours;
        rows.set(key, row);
      }
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return [...rows.values()]
    .sort((left, right) => left.week.localeCompare(right.week) || left.memberId.localeCompare(right.memberId))
    .map((row) => ({
      ...row,
      grossHours: Math.round(row.grossHours * 10) / 10,
      absenceHours: Math.round(row.absenceHours * 10) / 10,
      additionalHours: Math.round(row.additionalHours * 10) / 10,
      netHours: Math.round(row.netHours * 10) / 10,
      plannableHours: Math.round(row.plannableHours * 10) / 10,
    }));
}

export function buildWorkforceWeeklyCapacity(
  members: WorkforceMember[],
  events: WorkforceCapacityEvent[],
  rangeStart: string,
  rangeEnd: string,
) {
  const rows = new Map<string, WorkforceWeeklyCapacityRow>();
  for (const memberRow of buildWorkforceMemberWeeklyCapacity(
    members,
    events,
    rangeStart,
    rangeEnd,
  )) {
    const key = `${memberRow.week}:${memberRow.area}`;
    const row = rows.get(key) ?? {
      week: memberRow.week,
      area: memberRow.area,
      grossHours: 0,
      absenceHours: 0,
      additionalHours: 0,
      netHours: 0,
      plannableHours: 0,
    };
    row.grossHours += memberRow.grossHours;
    row.absenceHours += memberRow.absenceHours;
    row.additionalHours += memberRow.additionalHours;
    row.netHours += memberRow.netHours;
    row.plannableHours += memberRow.plannableHours;
    rows.set(key, row);
  }
  return [...rows.values()]
    .sort((left, right) =>
      left.week === right.week
        ? areas.indexOf(left.area) - areas.indexOf(right.area)
        : left.week.localeCompare(right.week),
    )
    .map((row) => ({
      ...row,
      grossHours: Math.round(row.grossHours * 10) / 10,
      absenceHours: Math.round(row.absenceHours * 10) / 10,
      additionalHours: Math.round(row.additionalHours * 10) / 10,
      netHours: Math.round(row.netHours * 10) / 10,
      plannableHours: Math.round(row.plannableHours * 10) / 10,
    }));
}

export function buildWorkforceCapacityComparison(
  capacity: WorkforceWeeklyCapacityRow[],
  demand: Array<{
    week: string;
    construction: number;
    workshop: number;
    assembly: number;
  }>,
) {
  const demandByWeek = new Map(demand.map((row) => [row.week, row]));
  const capacityByKey = new Map(
    capacity.map((row) => [`${row.week}:${row.area}`, row]),
  );
  const weeks = [
    ...new Set([
      ...capacity.map((row) => row.week),
      ...demand.map((row) => row.week),
    ]),
  ].sort();
  return weeks.flatMap((week) => areas.map((area) => {
    const row = capacityByKey.get(`${week}:${area}`) ?? {
      week,
      area,
      grossHours: 0,
      absenceHours: 0,
      additionalHours: 0,
      netHours: 0,
      plannableHours: 0,
    };
    const required = demandByWeek.get(row.week)?.[row.area] ?? 0;
    const balance = row.plannableHours - required;
    return {
      ...row,
      requiredHours: required,
      balanceHours: Math.round(balance * 10) / 10,
      utilizationPercent:
        row.plannableHours > 0
          ? Math.round((required / row.plannableHours) * 100)
          : required > 0
            ? 999
            : 0,
      bottleneck: balance < 0,
    };
  }));
}
