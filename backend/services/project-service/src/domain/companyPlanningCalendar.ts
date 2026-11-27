import type { Prisma } from '@bauplan/database';
import { ProjectInputError, projectDate } from './projectRecord';

const dayMs = 86_400_000;
const germanStates = ['BW', 'BY', 'BE', 'BB', 'HB', 'HH', 'HE', 'MV', 'NI', 'NW', 'RP', 'SL', 'SN', 'ST', 'SH', 'TH'];
type Period = { start: string; end: string; kind: 'HOLIDAY' | 'COMPANY_VACATION'; label: string };
type Calendar = { version: number; country: 'DE' | 'AT' | null; region: string | null; periods: Period[] };
const emptyCalendar: Calendar = { version: 0, country: null, region: null, periods: [] };

function invalid(): never { throw new ProjectInputError('planning_calendar_invalid'); }

export function planningCalendar(value: unknown): Calendar {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 4) return invalid();
  const { version, country, region, periods } = value as Calendar;
  if (!Number.isInteger(version) || version < 0 || version >= 2147483647 || (country !== null && country !== 'DE' && country !== 'AT')
    || (country === 'DE' ? !region || !germanStates.includes(region) : region !== null) || !Array.isArray(periods) || periods.length > 200) return invalid();
  const clean = periods.map(period => {
    if (!period || typeof period !== 'object' || Array.isArray(period) || Object.keys(period).length !== 4) return invalid();
    const { start, end, kind } = period;
    const first = projectDate(start), last = projectDate(end), label = typeof period.label === 'string' ? period.label.trim() : '';
    if (!first || !last || last < first || +last - +first >= 366 * dayMs || (kind !== 'HOLIDAY' && kind !== 'COMPANY_VACATION')
      || !label || label.length > 100 || /[\u0000-\u001f\u007f\u2028\u2029]/.test(label)) return invalid();
    return { start, end, kind, label };
  }).sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end) || a.label.localeCompare(b.label));
  if (new Set(clean.map(period => JSON.stringify(period))).size !== clean.length) return invalid();
  return { version, country, region, periods: clean };
}

export async function loadPlanningCalendar(tx: Prisma.TransactionClient, organizationId: string): Promise<Calendar> {
  const row = await tx.companyPlanningCalendar.findUnique({ where: { organizationId }, select: { version: true, country: true, region: true, periods: true } });
  return row ? planningCalendar(row) : emptyCalendar;
}

export async function savePlanningCalendar(tx: Prisma.TransactionClient, organizationId: string, calendar: Calendar) {
  const { version, ...data } = calendar;
  if (version === 0) await tx.companyPlanningCalendar.create({ data: { organizationId, ...data } });
  else {
    const updated = await tx.companyPlanningCalendar.updateMany({ where: { organizationId, version }, data: { ...data, version: { increment: 1 } } });
    if (updated.count !== 1) throw new ProjectInputError('planning_calendar_conflict', 409);
  }
  return { ...calendar, version: version + 1 };
}

// Gregorian Easter (Meeus/Jones/Butcher). All planning dates use UTC date-only arithmetic.
function easterSunday(year: number) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const l = (32 + 2 * e + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const value = h + l - 7 * m + 114;
  return Date.UTC(year, Math.floor(value / 31) - 1, value % 31 + 1);
}

function publicHolidays(year: number, country: Exclude<Calendar['country'], null>, region: string | null) {
  const days = new Map<string, string>();
  const easter = easterSunday(year);
  const add = (stamp: number, label: string) => days.set(new Date(stamp).toISOString().slice(0, 10), label);
  const fixed = (month: number, day: number, label: string) => add(Date.UTC(year, month - 1, day), label);
  const movable = (offset: number, label: string) => add(easter + offset * dayMs, label);

  fixed(1, 1, 'Neujahr');
  fixed(5, 1, country === 'DE' ? 'Tag der Arbeit' : 'Staatsfeiertag');
  fixed(12, 25, 'Erster Weihnachtsfeiertag');
  fixed(12, 26, 'Zweiter Weihnachtsfeiertag');
  movable(1, 'Ostermontag');
  movable(39, 'Christi Himmelfahrt');
  movable(50, 'Pfingstmontag');
  if (country === 'AT') {
    fixed(1, 6, 'Heilige Drei Könige');
    fixed(8, 15, 'Mariä Himmelfahrt');
    fixed(10, 26, 'Nationalfeiertag');
    fixed(11, 1, 'Allerheiligen');
    fixed(12, 8, 'Mariä Empfängnis');
    movable(60, 'Fronleichnam');
    return days;
  }

  movable(-2, 'Karfreitag');
  fixed(10, 3, 'Tag der Deutschen Einheit');
  if (['BW', 'BY', 'ST'].includes(region!)) fixed(1, 6, 'Heilige Drei Könige');
  if (['BE', 'MV'].includes(region!)) fixed(3, 8, 'Internationaler Frauentag');
  if (region === 'BB') { movable(0, 'Ostersonntag'); movable(49, 'Pfingstsonntag'); }
  if (['BW', 'BY', 'HE', 'NW', 'RP', 'SL'].includes(region!)) movable(60, 'Fronleichnam');
  if (region === 'SL') fixed(8, 15, 'Mariä Himmelfahrt');
  if (region === 'TH') fixed(9, 20, 'Weltkindertag');
  if (['BB', 'HB', 'HH', 'MV', 'NI', 'SN', 'ST', 'SH', 'TH'].includes(region!)) fixed(10, 31, 'Reformationstag');
  if (['BW', 'BY', 'NW', 'RP', 'SL'].includes(region!)) fixed(11, 1, 'Allerheiligen');
  if (region === 'SN') {
    const november22 = new Date(Date.UTC(year, 10, 22));
    add(+november22 - ((november22.getUTCDay() + 4) % 7) * dayMs, 'Buß- und Bettag');
  }
  return days;
}

export function planningClosedDays(calendar: Calendar, dates: string[]) {
  const calendarByYear = new Map<number, ReturnType<typeof publicHolidays>>();
  const closed = new Map<string, string[]>();
  for (const date of dates) {
    const year = Number(date.slice(0, 4));
    const labels: string[] = [];
    if (calendar.country && year >= 2026) {
      if (!calendarByYear.has(year)) calendarByYear.set(year, publicHolidays(year, calendar.country, calendar.region));
      const holiday = calendarByYear.get(year)?.get(date);
      if (holiday) labels.push(holiday);
    }
    for (const period of calendar.periods) {
      if (date >= period.start && date <= period.end) labels.push(period.kind === 'COMPANY_VACATION' ? `Betriebsferien · ${period.label}` : period.label);
    }
    if (labels.length) closed.set(date, [...new Set(labels)]);
  }
  return closed;
}
