import type { AncillaryAllocationMethod, AncillaryCostType } from './ancillaryCostAllocation';

export const ANCILLARY_COST_CONFIRMATION = 'CONFIRM_ANCILLARY_COST_ALLOCATIONS' as const;

type Allocation = {
  orderId: string;
  orderNumber: string;
  projectId: string | null;
  baseNetAmount: number;
  allocatedNetAmount: number;
  sharePercent: number;
};

export type AncillaryCostSuggestion = {
  invoiceLineNumber: number;
  description: string;
  costType: AncillaryCostType;
  netAmount: number;
  recommendedMethod: AncillaryAllocationMethod;
  options: Array<{ method: AncillaryAllocationMethod; allocations: Allocation[] }>;
};

export type ConfirmedAncillaryCost = Omit<AncillaryCostSuggestion, 'recommendedMethod' | 'options'> & {
  allocationMethod: AncillaryAllocationMethod;
  allocations: Allocation[];
};

export const confirmAncillaryCostSelections = (
  suggestions: AncillaryCostSuggestion[],
  input: unknown,
  confirmation: unknown,
): ConfirmedAncillaryCost[] => {
  if (!suggestions.length) {
    if (Array.isArray(input) && input.length === 0 && confirmation === undefined) return [];
    if (input === undefined && confirmation === undefined) return [];
    throw new Error('ancillary_cost_selection_unexpected');
  }
  if (confirmation !== ANCILLARY_COST_CONFIRMATION || !Array.isArray(input) || input.length !== suggestions.length) {
    throw new Error('ancillary_cost_confirmation_required');
  }
  const selections = input.map((entry) => {
    if (!entry || typeof entry !== 'object') throw new Error('ancillary_cost_selection_invalid');
    const record = entry as Record<string, unknown>;
    const invoiceLineNumber = Number(record.invoiceLineNumber);
    const allocationMethod = String(record.allocationMethod ?? '') as AncillaryAllocationMethod;
    if (!Number.isInteger(invoiceLineNumber)) throw new Error('ancillary_cost_selection_invalid');
    return { invoiceLineNumber, allocationMethod };
  });
  if (new Set(selections.map((selection) => selection.invoiceLineNumber)).size !== selections.length) {
    throw new Error('ancillary_cost_selection_invalid');
  }
  return suggestions.map((suggestion) => {
    const selection = selections.find((candidate) => candidate.invoiceLineNumber === suggestion.invoiceLineNumber);
    const option = suggestion.options.find((candidate) => candidate.method === selection?.allocationMethod);
    if (!selection || !option) throw new Error('ancillary_cost_selection_invalid');
    return {
      invoiceLineNumber: suggestion.invoiceLineNumber,
      description: suggestion.description,
      costType: suggestion.costType,
      netAmount: suggestion.netAmount,
      allocationMethod: option.method,
      allocations: option.allocations,
    };
  });
};
