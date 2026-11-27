export const dueBucketKeys = ['overdue_1_30', 'overdue_31_60', 'overdue_61_90', 'overdue_90_plus', 'today', 'next_7', 'next_30', 'later'] as const;
export type DueBucket = typeof dueBucketKeys[number];
const dayMilliseconds = 86400000;
const midnight = (value: string) => {
  const date = new Date(value + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new Error('management_due_date_invalid');
  return date;
};
export function dueBucketFor(dueDate: Date, today: string): DueBucket {
  // Calendar days, not elapsed local hours: DST must not shift a bucket boundary.
  const days = (midnight(dueDate.toISOString().slice(0, 10)).getTime() - midnight(today).getTime()) / dayMilliseconds;
  if (days < -90) return 'overdue_90_plus';
  if (days < -60) return 'overdue_61_90';
  if (days < -30) return 'overdue_31_60';
  if (days < 0) return 'overdue_1_30';
  if (days === 0) return 'today';
  if (days <= 7) return 'next_7';
  if (days <= 30) return 'next_30';
  return 'later';
}
export function dueDateFilter(bucket: DueBucket, today: string): { gte?: Date; lt?: Date } {
  const start = midnight(today).getTime();
  const day = (offset: number) => new Date(start + offset * dayMilliseconds);
  switch (bucket) {
    case 'overdue_1_30': return { gte: day(-30), lt: day(0) };
    case 'overdue_31_60': return { gte: day(-60), lt: day(-30) };
    case 'overdue_61_90': return { gte: day(-90), lt: day(-60) };
    case 'overdue_90_plus': return { lt: day(-90) };
    case 'today': return { gte: day(0), lt: day(1) };
    case 'next_7': return { gte: day(1), lt: day(8) };
    case 'next_30': return { gte: day(8), lt: day(31) };
    case 'later': return { gte: day(31) };
  }
}
