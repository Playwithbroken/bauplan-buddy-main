export const projectCostBasisFields = ['purchaseNet', 'laborNet', 'manualNet', 'openOrderNet', 'receivedUnbilledNet'] as const;
export type ProjectCostBasis = Record<typeof projectCostBasisFields[number], string>;

export function isProjectCostBasis(value: unknown): value is ProjectCostBasis {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== projectCostBasisFields.length) return false;
  const record = value as Record<string, unknown>;
  return projectCostBasisFields.every(field => typeof record[field] === 'string'
    && (field === 'manualNet' ? /^-?(?:0|[1-9]\d{0,26})\.\d{2}$/ : /^(?:0|[1-9]\d{0,26})\.\d{2}$/).test(record[field] as string));
}

export const isProjectPlanAmount = (value: unknown): value is string =>
  typeof value === 'string' && /^(?:0|[1-9]\d{0,11})\.\d{2}$/.test(value);

export type ProjectQuoteBudgetSource = { quoteId: string; quoteNumber: string; fingerprint: string; positionCount: number };
export type ProjectQuoteBudgetProposal = ProjectQuoteBudgetSource & { coveredCount: number; amount: string | null };
export const isCostPlanQuoteId = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
export const isCostPlanFingerprint = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

export function isProjectQuoteBudgetSource(value: unknown): value is ProjectQuoteBudgetSource {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const source = value as Partial<ProjectQuoteBudgetSource>;
  return isCostPlanQuoteId(source.quoteId) && isCostPlanFingerprint(source.fingerprint) &&
    typeof source.quoteNumber === 'string' && source.quoteNumber.trim().length > 0 && source.quoteNumber.length <= 120 &&
    typeof source.positionCount === 'number' && Number.isSafeInteger(source.positionCount) && source.positionCount >= 1 && source.positionCount <= 500;
}

export function isProjectQuoteBudgetProposal(value: unknown): value is ProjectQuoteBudgetProposal {
  if (!isProjectQuoteBudgetSource(value)) return false;
  const proposal = value as Partial<ProjectQuoteBudgetProposal>;
  return typeof proposal.coveredCount === 'number' && Number.isSafeInteger(proposal.coveredCount) && proposal.coveredCount >= 0 &&
    proposal.coveredCount <= value.positionCount &&
    (proposal.coveredCount === value.positionCount ? isProjectPlanAmount(proposal.amount) : proposal.amount === null);
}
