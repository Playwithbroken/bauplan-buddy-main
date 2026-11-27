import { capacityHorizons, type CapacityGroup, type CapacityHorizon } from '@/services/api/companyPlanning.api';
import { planningTeamId } from '@/services/api/companyPlanningTeams.api';
import { weekMonday, type PlanningTeam } from '@/services/api/companyWeekPlan.api';
import { calendarAdvance, taskDate, taskIdentifier } from '@/services/api/projectTasks.api';
import { v4 as uuidv4 } from 'uuid';

type WeekPlanContext = {
  organizationId: string;
  viewerId: string;
  start: string;
  team: PlanningTeam | 'NONE' | '';
  projectId: string;
  search: string;
  horizon: CapacityHorizon;
  previewGroup: CapacityGroup;
  previewOrigin: string | null;
};
export type WeekPlanReturn = WeekPlanContext & {
  separateWindow: boolean;
  personId: string;
  date: string;
};
const weekViews = ['week', 'preview', 'calendar', 'teams'] as const;
export type WeekPlanView = typeof weekViews[number];
export type WeekPlanSnapshot = WeekPlanContext & { view: WeekPlanView };
const handoffPrefix = 'bauplan:week-plan-window:';
const handoffLifetime = 120_000;
const handoffToken = /^[0-9a-f]{32}$/;

function validContext(value: unknown, organizationId: string, viewerId: string): value is WeekPlanContext {
  if (!value || typeof value !== 'object') return false;
  const plan = value as WeekPlanContext;
  if (plan.organizationId !== organizationId || plan.viewerId !== viewerId
    || !taskDate(plan.start) || weekMonday(plan.start) !== plan.start
    || (plan.team !== '' && plan.team !== 'NONE' && !planningTeamId(plan.team))
    || (plan.projectId !== '' && !taskIdentifier(plan.projectId))
    || typeof plan.search !== 'string' || plan.search.length > 200 || !capacityHorizons.includes(plan.horizon)
    || (plan.previewGroup !== 'ALL' && plan.previewGroup !== 'NO_TEAM' && !planningTeamId(plan.previewGroup))
    || (plan.previewOrigin !== null && (!taskDate(plan.previewOrigin) || weekMonday(plan.previewOrigin) !== plan.previewOrigin
      || !calendarAdvance(plan.previewOrigin, plan.horizon * 7 - 1)))) return false;
  return true;
}

export function readWeekPlanReturn(state: unknown, organizationId: string, viewerId: string): WeekPlanReturn | null {
  if (!state || typeof state !== 'object' || !('weekPlan' in state) || !validContext(state.weekPlan, organizationId, viewerId)) return null;
  const plan = state.weekPlan as WeekPlanReturn;
  if (typeof plan.separateWindow !== 'boolean' || !taskDate(plan.date) || weekMonday(plan.date) !== plan.start
    || (plan.personId !== '' && !taskIdentifier(plan.personId))) return null;
  return plan;
}

export const newWeekPlanToken = () => uuidv4().replace(/-/g, '');

export function storeWeekPlanSnapshot(token: string, snapshot: WeekPlanSnapshot) {
  if (!handoffToken.test(token)) return false;
  const key = handoffPrefix + token;
  const now = Date.now();
  const raw = JSON.stringify({ expires: now + handoffLifetime, snapshot });
  try {
    const storage = window.localStorage;
    for (const name of Object.keys(storage)) {
      if (!name.startsWith(handoffPrefix)) continue;
      try {
        const entry = JSON.parse(storage.getItem(name) ?? 'null');
        if (!Number.isSafeInteger(entry?.expires) || entry.expires <= now) storage.removeItem(name);
      } catch { storage.removeItem(name); }
    }
    storage.setItem(key, raw);
    window.setTimeout(() => {
      try { if (storage.getItem(key) === raw) storage.removeItem(key); } catch { /* storage may have become unavailable */ }
    }, handoffLifetime);
    return true;
  } catch { return false; }
}

export function readWeekPlanSnapshot(token: string | null, organizationId: string, viewerId: string, start?: string) {
  if (!token || !handoffToken.test(token) || !start) return null;
  try {
    const entry = JSON.parse(window.localStorage.getItem(handoffPrefix + token) ?? 'null');
    const now = Date.now();
    if (!Number.isSafeInteger(entry?.expires) || entry.expires <= now || entry.expires > now + handoffLifetime
      || !validContext(entry.snapshot, organizationId, viewerId) || entry.snapshot.start !== start
      || !('view' in entry.snapshot) || !weekViews.includes(entry.snapshot.view as WeekPlanView)) return null;
    return entry.snapshot as WeekPlanSnapshot;
  } catch { return null; }
}

export function discardWeekPlanSnapshot(token: string) {
  if (!handoffToken.test(token)) return;
  try { window.localStorage.removeItem(handoffPrefix + token); } catch { /* the snapshot expires on read */ }
}
