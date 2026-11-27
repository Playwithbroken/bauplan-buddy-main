import { isProjectCostBasis, isProjectPlanAmount, isProjectQuoteBudgetProposal, isProjectQuoteBudgetSource,
  type ProjectCostBasis, type ProjectQuoteBudgetProposal, type ProjectQuoteBudgetSource } from '../../../backend/common/src/projectCostPlan';
import { apiClient, type ApiRequestOptions } from '@/services/apiClient';

type PlanEntry<Basis> = { version: number; amount: string; reason: string; confirmedAt: string; basis: Basis };
export type ProjectCostPlan = {
  schemaVersion: 1; organizationId: string; projectId: string; currency: 'EUR'; version: number; canWrite: boolean;
  budget: (PlanEntry<null> & { quoteBasis?: ProjectQuoteBudgetSource }) | null;
  forecast: PlanEntry<ProjectCostBasis> | null;
  quoteProposal?: ProjectQuoteBudgetProposal | null;
};
export type CostPlanInput = { expectedVersion: number; amount: string; reason: string }
  & ({ kind: 'BUDGET'; basis: null } | { kind: 'FORECAST'; basis: ProjectCostBasis });

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
function entry(value: unknown, forecast: boolean): value is PlanEntry<ProjectCostBasis | null> {
  return record(value) && typeof value.version === 'number' && Number.isSafeInteger(value.version) && value.version > 0
    && isProjectPlanAmount(value.amount) && typeof value.reason === 'string' && value.reason.trim().length >= 5 && value.reason.length <= 500
    && typeof value.confirmedAt === 'string' && Number.isFinite(Date.parse(value.confirmedAt))
    && (forecast ? isProjectCostBasis(value.basis) && value.quoteBasis === undefined
      : value.basis === null && (value.quoteBasis === undefined || isProjectQuoteBudgetSource(value.quoteBasis)));
}
function readPlan(value: unknown, projectId: string, organizationId: string): ProjectCostPlan {
  if (!record(value) || value.schemaVersion !== 1 || value.organizationId !== organizationId || value.projectId !== projectId || value.currency !== 'EUR'
    || typeof value.canWrite !== 'boolean' || (value.quoteProposal != null && !isProjectQuoteBudgetProposal(value.quoteProposal))) {
    throw new Error('project_cost_plan_response_invalid');
  }
  const budget = entry(value.budget, false) ? value.budget : null;
  const forecast = entry(value.forecast, true) ? value.forecast : null;
  if ((!budget && value.budget !== null) || (value.forecast !== null && (!forecast || !budget))
    || (budget && forecast && budget.version === forecast.version) || value.version !== Math.max(budget?.version ?? 0, forecast?.version ?? 0)) {
    throw new Error('project_cost_plan_response_invalid');
  }
  return value as unknown as ProjectCostPlan;
}
const path = (projectId: string) => `/projects/${encodeURIComponent(projectId)}/cost-plan`;
export async function getProjectCostPlan(projectId: string, organizationId: string, options?: ApiRequestOptions) {
  const response = await apiClient.get<{ data: unknown }>(path(projectId), { ...options, retries: 0 });
  return readPlan(response.data, projectId, organizationId);
}
export async function saveProjectCostPlan(projectId: string, organizationId: string, input: CostPlanInput, options?: ApiRequestOptions) {
  const response = await apiClient.post<{ data: unknown }>(path(projectId), input, { ...options, retries: 0 });
  const plan = readPlan(response.data, projectId, organizationId);
  const saved = input.kind === 'BUDGET' ? plan.budget : plan.forecast;
  if (saved?.version !== plan.version || plan.version !== input.expectedVersion + 1 || saved?.amount !== input.amount) throw new Error('project_cost_plan_response_invalid');
  return plan;
}

export async function confirmQuoteBudget(projectId: string, organizationId: string, proposal: ProjectQuoteBudgetProposal, reason: string, options?: ApiRequestOptions) {
  const { quoteId, fingerprint, amount } = proposal;
  if (amount === null) throw new Error('project_cost_plan_quote_basis_incomplete');
  const response = await apiClient.post<{ data: unknown }>(path(projectId), {
    kind: 'QUOTE_BUDGET', expectedVersion: 0, quoteId, fingerprint, reason,
  }, { ...options, retries: 0 });
  const plan = readPlan(response.data, projectId, organizationId);
  if (plan.version !== 1 || plan.budget?.amount !== amount || plan.budget.quoteBasis?.quoteId !== quoteId ||
    plan.budget.quoteBasis.fingerprint !== fingerprint || plan.budget.quoteBasis.positionCount !== proposal.positionCount ||
    plan.budget.quoteBasis.quoteNumber !== proposal.quoteNumber) throw new Error('project_cost_plan_response_invalid');
  return plan;
}
