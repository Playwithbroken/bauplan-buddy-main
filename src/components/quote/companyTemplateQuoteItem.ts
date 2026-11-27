import type { PositionTemplateRecord } from '@/services/api/fieldServiceApi';
import type { CommercialServiceRecipeRecord } from '@/services/api/calculationCatalogApi';
import type { QuoteItem } from './QuoteItemsEditor';
import {createCalculationAssistantPosition,type CalculationAssistantPosition} from '@/domain/calculationAssistantDraft';

export function quoteItemFromCompanyTemplate(template: PositionTemplateRecord, id: string): QuoteItem | null {
  if (!template.active || typeof template.unitPrice !== 'number' || !Number.isFinite(template.unitPrice) || template.unitPrice < 0 || !template.unit.trim()) return null;
  const unit = template.unit.trim().toLowerCase();
  const known = ['stk', 'h', 'm', 'm2', 'm3', 'kg', 't', 'l', 'km', 'pauschal'];
  const aliases: Record<string, string> = { 'std': 'h', 'std.': 'h', 'stunden': 'h', 'stunde': 'h', 'stück': 'stk', 'st': 'stk', 'st.': 'stk', 'stk.': 'stk', 'm²': 'm2', 'm³': 'm3', 'pauschale': 'pauschal' };
  const normalized = Object.prototype.hasOwnProperty.call(aliases, unit) ? aliases[unit] : known.includes(unit) ? unit : template.unit.trim();
  // Explicit selection: internal costs and notes never become customer-facing quote fields.
  return { id, type: 'item', ...(template.title?.trim() ? { title: template.title.trim() } : {}), description: template.description, quantity: 1, unit: normalized, unitPrice: template.unitPrice, total: template.unitPrice, presetId: template.id };
}

export function quotePositionDraftFromCompanyTemplate(template: PositionTemplateRecord, quoteTaxRate: number) {
  const item = quoteItemFromCompanyTemplate(template, 'draft');
  // This quote form has one VAT rate for all lines. Never silently replace it for a new line.
  if (!item || typeof template.taxRate !== 'number' || !Number.isFinite(template.taxRate) || template.taxRate !== quoteTaxRate) return null;
  return { title: template.title?.trim() || '', description: item.description, unit: item.unit, unitPrice: item.unitPrice, category: template.category?.trim() || 'other' };
}

/** Explicit selling-price adoption. Private cost fields and the internal
 * catalog name are deliberately excluded from the customer-facing draft. */
export function calculationPositionFromCompanyTemplate(template:PositionTemplateRecord,id:string):CalculationAssistantPosition|null{
  if(typeof template.id!=='string'||!template.id.trim()||typeof template.code!=='string'||!template.code.trim()||template.code.length>40||!Number.isSafeInteger(template.version)||template.version<1||typeof template.unit!=='string'||!template.unit.trim()||typeof template.description!=='string'||!template.description.trim()||template.description.length>4000||template.title!=null&&typeof template.title!=='string')return null;
  const values=quotePositionDraftFromCompanyTemplate(template,19);
  if(!values||values.title.length>200||values.unit.length>20||values.unitPrice>1000000)return null;
  const position=createCalculationAssistantPosition(id);
  return{...position,title:values.title,description:values.description,unit:values.unit,costs:{...position.costs,explicitUnitPrice:String(values.unitPrice)}};
}

export function calculationPositionFromServiceRecipe(
  recipe: CommercialServiceRecipeRecord,
  id: string,
): CalculationAssistantPosition | null {
  if (!recipe.active || Number(recipe.taxRate) !== 19 || !recipe.unitSummary) return null;
  const sellPrice = Number(recipe.unitSummary.totalSellAmount);
  if (!Number.isFinite(sellPrice) || sellPrice < 0 || sellPrice > 1000000) return null;
  const title = (recipe.positionTitle ?? recipe.name).trim();
  if (!title || title.length > 200 || !recipe.description.trim() || recipe.description.length > 4000 || !recipe.unit.trim() || recipe.unit.length > 20) return null;
  const position = createCalculationAssistantPosition(id);
  return {
    ...position,
    title,
    description: recipe.description.trim(),
    unit: recipe.unit.trim(),
    costs: { ...position.costs, explicitUnitPrice: recipe.unitSummary.totalSellAmount },
  };
}
