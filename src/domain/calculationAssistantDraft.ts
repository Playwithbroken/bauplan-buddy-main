import type { TenderCalculationRecipe } from "./tenderCalculation";
import { calculateQuotePosition, quoteCalculationInputScale, type QuoteCalculationInputs } from '../../backend/common/src/calculationRecipes';
import { parseCalculationInputNumber } from "./tenderAutomaticCalculation";
import { normalizeCalculationUnit } from "./tenderTechnicalMatch";
import type { TenderLineItem } from "./tenderLv";
import type { QuoteTenderFile, QuoteTenderOrigin } from '../../backend/common/src/quoteTenderOrigin';

export type CalculationCostField = "materialCost" | "laborHours" | "equipmentCost" | "subcontractorCost" | "explicitUnitPrice";
export type CalculationRateField = "laborRate" | "overheadPercent" | "riskPercent" | "marginPercent";
export type CalculationPositionField = 'title' | 'quantity' | 'description' | 'unit' | 'costs' | 'laborRate' | 'firmRates' | CalculationCostField;
export interface CalculationAssistantPosition {
  id: string; title: string; description: string; quantity: string; unit: string;
  costs: Record<CalculationCostField, string>;
  laborRate?: string;
  tenderOrigin?: QuoteTenderOrigin;
  tenderFile?: QuoteTenderFile;
  tenderImportKey?: string;
}

export const calculationCostLabels: Record<CalculationCostField, string> = {
  materialCost: "Material €/Einheit", laborHours: "Arbeitsstunden/Einheit", equipmentCost: "Geräte €/Einheit",
  subcontractorCost: "Fremdleistung €/Einheit", explicitUnitPrice: "Verkaufspreis direkt €/Einheit",
};
export const calculationRateLabels: Record<CalculationRateField, string> = {
  laborRate: "Interner Lohnkostensatz €/h", overheadPercent: "Gemeinkosten %", riskPercent: "Risiko %", marginPercent: "Gewinnzuschlag auf Kosten %",
};

export function createCalculationAssistantPosition(id: string): CalculationAssistantPosition {
  return { id, title: "", description: "", quantity: "1", unit: "m", laborRate: "", costs: { materialCost: "", laborHours: "", equipmentCost: "", subcontractorCost: "", explicitUnitPrice: "" } };
}

export function isEmptyCalculationStarter(positions: CalculationAssistantPosition[]) {
  if (positions.length !== 1) return false;
  const row = positions[0];
  return row.title === '' && row.description === '' && row.quantity === '1' && row.unit === 'm' && !row.laborRate &&
    !row.tenderOrigin && !row.tenderFile && !row.tenderImportKey && Object.values(row.costs).every(value => value === '');
}

export function buildCalculationAssistantDraft(positions: CalculationAssistantPosition[], rates: Record<CalculationRateField, string>) {
  const errors: string[] = [];
  const parsedRates: Partial<TenderCalculationRecipe> = {};
  for (const [key, label] of Object.entries(calculationRateLabels)) {
    const value = rates[key] === "" ? 0 : parseCalculationInputNumber(rates[key]);
    if (value === null || value > (key === "laborRate" ? 1000000 : 500)) errors.push(`${label}: gültigen Wert eingeben.`);
    parsedRates[key] = value ?? 0;
  }
  const ratesValid = errors.length === 0;
  const rows = positions.map((position, index) => {
    const prefix = `Position ${index + 1}`;
    const issues: { field: CalculationPositionField; text: string }[] = [];
    function addIssue(field: CalculationPositionField, message: string, label?: string) {
      issues.push({ field, text: label ? `${label}: ${message}` : message });
      errors.push(`${prefix}${label ? `, ${label}` : ''}: ${message}`);
    }
    const quantity = parseCalculationInputNumber(position.quantity);
    if (quantity === null || quantity <= 0 || quantity > 1000000) addIssue('quantity', 'Gültige Menge fehlt.');
    if (!position.title.trim() || position.title.length > 200) addIssue('title', 'Überschrift fehlt oder ist zu lang.');
    if (position.description.length > 4000) addIssue('description', 'Langtext ist zu lang.');
    if (!position.unit.trim() || position.unit.length > 20) addIssue('unit', 'Gültige Einheit fehlt.');
    const costs: Partial<TenderCalculationRecipe> = {};
    for (const [key, label] of Object.entries(calculationCostLabels) as [CalculationCostField, string][]) {
      const value = position.costs[key] === "" ? 0 : parseCalculationInputNumber(position.costs[key]);
      if (value === null || value > 1000000) addIssue(key, 'Gültigen Wert eingeben.', label);
      costs[key] = value ?? 0;
    }
    const item: TenderLineItem = { ordinal: position.id, title: position.title.trim(), description: position.description.trim(), quantity, unit: normalizeCalculationUnit(position.unit), type: "normal", confidence: "high", warnings: [], unitPrice: null, totalPrice: null };
    const ownRate=position.laborRate??'';
    const parsedOwnRate=ownRate===''?null:parseCalculationInputNumber(ownRate);
    if (ownRate !== '' && (parsedOwnRate === null || parsedOwnRate > 1000000)) addIssue('laborRate', 'Gültigen abweichenden Lohnkostensatz eingeben.');
    const entered = { ...costs, ...parsedRates, ...(ownRate !== '' ? { laborRate: parsedOwnRate ?? 0 } : {}) };
    const inputs = Object.fromEntries(Object.entries(quoteCalculationInputScale).map(([field, scale]) => {
      const value = entered[field as keyof typeof quoteCalculationInputScale] ?? 0;
      const factor = 10 ** scale;
      return [field, (Math.round(value * factor) / factor).toFixed(scale)];
    })) as QuoteCalculationInputs;
    const recipe = { lineItemOrdinal: item.ordinal, ...Object.fromEntries(Object.entries(inputs).map(([field, value]) => [field, Number(value)])) } as TenderCalculationRecipe;
    const quantityText = (quantity ?? 0).toFixed(8);
    if (quantity !== null && Number(quantityText) !== quantity && !issues.some(issue => issue.field === 'quantity')) {
      addIssue('quantity', 'Höchstens acht Nachkommastellen bei der Menge verwenden.');
    }
    const calculation = calculateQuotePosition(quantityText, inputs);
    const result = { quantity: quantity ?? 0, unitPrice: Number(calculation?.salesPerUnit ?? 0), totalPrice: Number(calculation?.salesNet ?? 0) };
    if (recipe.laborHours > 0 && recipe.laborRate <= 0) {
      if (!issues.some(issue => issue.field === 'laborRate')) addIssue('laborRate', 'Lohnkostensatz fehlt.');
    } else if (!calculation && ratesValid && issues.length === 0) addIssue('costs', 'Positionsbetrag überschreitet den unterstützten Wertebereich.');
    else if (calculation && result.unitPrice <= 0) addIssue('costs', 'Kostenansatz oder Verkaufspreis fehlt.');
    else if (!calculation && issues.length === 0) addIssue('firmRates', 'Firmenwerte für die Kalkulation prüfen.');
    const costBasisComplete = calculation?.plannedNet != null;
    return { item, recipe, result, issues, costBasisComplete, plannedCosts: Number(calculation?.plannedNet ?? 0), calculation };
  });
  const netTotal = Math.round(rows.reduce((sum, row) => sum + row.result.totalPrice, 0) * 100) / 100;
  if (!positions.length) errors.push("Mindestens eine Position erfassen.");
  if (!Number.isFinite(netTotal) || netTotal > 100000000) errors.push("Entwurfssumme überschreitet den unterstützten Wertebereich.");
  const costBasisComplete = rows.length > 0 && rows.every(row => row.costBasisComplete) && errors.length === 0;
  const plannedCostTotal = Math.round(rows.reduce((sum, row) => sum + row.plannedCosts, 0) * 100) / 100;
  return { rows, errors, netTotal, costBasisComplete,
    plannedCostTotal: costBasisComplete ? plannedCostTotal : null,
    plannedResult: costBasisComplete ? Math.round((netTotal - plannedCostTotal) * 100) / 100 : null,
  };
}
