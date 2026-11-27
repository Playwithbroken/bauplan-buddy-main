import type {
  RecipeComponentKind,
  ServiceRecipeCalculation,
  WageGroupCategory,
} from '../../../backend/common/src/calculationRecipes';
import { apiClient } from '@/services/apiClient';

const unwrap = <T>(response: { data: T } | T): T =>
  (response as { data: T }).data ?? (response as T);

export interface CommercialWageGroupRecord {
  id: string;
  code: string;
  name: string;
  category: WageGroupCategory;
  hourlyCostRate: string;
  overheadPercent: string;
  hourlySellRate: string;
  effectiveHourlyCostRate: string | null;
  marginPerHour: string | null;
  marginPercent: string | null;
  validFrom: string | null;
  validTo: string | null;
  sourceNote: string | null;
  active: boolean;
  version: number;
  updatedAt: string;
}

export interface CreateCommercialWageGroupInput {
  code: string;
  name: string;
  category: WageGroupCategory;
  hourlyCostRate: string;
  overheadPercent?: string;
  hourlySellRate: string;
  validFrom?: string | null;
  validTo?: string | null;
  sourceNote?: string | null;
  active?: boolean;
}

export interface CommercialServiceRecipeItemRecord {
  position: number;
  kind: RecipeComponentKind;
  description: string;
  unit: string;
  quantity: string;
  costUnitPrice: string;
  sellUnitPrice: string;
  isOneTimeSetup: boolean;
  wageGroupId: string | null;
  wageGroupVersion: number | null;
  positionTemplateId: string | null;
  positionTemplateVersion: number | null;
  sourceNote: string | null;
}

export interface CommercialServiceRecipeRecord {
  id: string;
  code: string;
  name: string;
  positionTitle: string | null;
  description: string;
  unit: string;
  taxRate: string;
  validFrom: string | null;
  validTo: string | null;
  sourceNote: string | null;
  active: boolean;
  version: number;
  updatedAt: string;
  items: CommercialServiceRecipeItemRecord[];
  unitSummary: ServiceRecipeCalculation | null;
}

export interface ServiceRecipePreviewResult {
  recipeId: string;
  recipeCode: string;
  recipeVersion: number;
  unit: string;
  calculation: ServiceRecipeCalculation;
  frozenCalculationTrace: {
    recipeId: string;
    recipeCode: string;
    recipeVersion: number;
    sourceNote: string | null;
    validFrom: string | null;
    validTo: string | null;
    calculatedAt: string;
  };
}

export interface CreateCommercialServiceRecipeItemInput {
  kind: RecipeComponentKind;
  description: string;
  unit: string;
  quantity: string;
  costUnitPrice: string;
  sellUnitPrice: string;
  isOneTimeSetup?: boolean;
  wageGroupId?: string | null;
  positionTemplateId?: string | null;
  sourceNote?: string | null;
}

export interface CreateCommercialServiceRecipeInput {
  code: string;
  name: string;
  positionTitle?: string | null;
  description: string;
  unit: string;
  taxRate?: string;
  validFrom?: string | null;
  validTo?: string | null;
  sourceNote?: string | null;
  items: CreateCommercialServiceRecipeItemInput[];
}

export const calculationCatalogApi = {
  async listWageGroups(activeOnly = false): Promise<CommercialWageGroupRecord[]> {
    const query = activeOnly ? '?activeOnly=true' : '';
    const response = await apiClient.get<{ data: CommercialWageGroupRecord[] }>(
      `/quotes/calculation-catalog/wage-groups${query}`,
    );
    return unwrap(response);
  },

  async createWageGroup(input: CreateCommercialWageGroupInput): Promise<CommercialWageGroupRecord> {
    const response = await apiClient.post<{ data: CommercialWageGroupRecord }>(
      '/quotes/calculation-catalog/wage-groups',
      input,
    );
    return unwrap(response);
  },

  async listServiceRecipes(activeOnly = false): Promise<CommercialServiceRecipeRecord[]> {
    const query = activeOnly ? '?activeOnly=true' : '';
    const response = await apiClient.get<{ data: CommercialServiceRecipeRecord[] }>(
      `/quotes/calculation-catalog/service-recipes${query}`,
    );
    return unwrap(response);
  },

  async createServiceRecipe(
    input: CreateCommercialServiceRecipeInput,
  ): Promise<CommercialServiceRecipeRecord> {
    const response = await apiClient.post<{ data: CommercialServiceRecipeRecord }>(
      '/quotes/calculation-catalog/service-recipes',
      input,
    );
    return unwrap(response);
  },

  async previewServiceRecipe(
    recipeId: string,
    targetQuantity: string,
  ): Promise<ServiceRecipePreviewResult> {
    const response = await apiClient.post<{ data: ServiceRecipePreviewResult }>(
      `/quotes/calculation-catalog/service-recipes/${encodeURIComponent(recipeId)}/preview`,
      { targetQuantity },
    );
    return unwrap(response);
  },
};
