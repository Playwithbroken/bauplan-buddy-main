export const managementDueBuckets = [
  { key: 'overdue_1_30', label: '1–30 Tage überfällig' },
  { key: 'overdue_31_60', label: '31–60 Tage überfällig' },
  { key: 'overdue_61_90', label: '61–90 Tage überfällig' },
  { key: 'overdue_90_plus', label: 'Mehr als 90 Tage überfällig' },
  { key: 'today', label: 'Heute fällig' },
  { key: 'next_7', label: 'In 1–7 Tagen fällig' },
  { key: 'next_30', label: 'In 8–30 Tagen fällig' },
  { key: 'later', label: 'Später als in 30 Tagen fällig' },
] as const;
export type ManagementDueBucket = typeof managementDueBuckets[number]['key'];
export function dueBucketForDate(dueDate: string, today: string): ManagementDueBucket | null {
  const days = (Date.parse(dueDate + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000;
  if (!Number.isInteger(days)) return null;
  const index = days < -90 ? 3 : days < -60 ? 2 : days < -30 ? 1 : days < 0 ? 0 : days === 0 ? 4 : days <= 7 ? 5 : days <= 30 ? 6 : 7;
  return managementDueBuckets[index].key;
}
