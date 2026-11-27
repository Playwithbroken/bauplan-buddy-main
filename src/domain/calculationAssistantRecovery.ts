import { calculationCostLabels, calculationRateLabels, type CalculationAssistantPosition, type CalculationRateField } from './calculationAssistantDraft';
import { readQuoteTenderFile, readQuoteTenderOrigin } from '../../backend/common/src/quoteTenderOrigin';

export interface CalculationAssistantRecovery {
  schemaVersion: 1;
  projectName: string;
  positions: CalculationAssistantPosition[];
  rates: Record<CalculationRateField, string>;
}

const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;

/** Restore unfinished inputs and the imported LV text, without restoring customer, approval or cost references. */
export function parseCalculationAssistantRecovery(value: unknown): CalculationAssistantRecovery | null {
  if (!object(value) || value.schemaVersion !== 1 || !text(value.projectName, 120) || !object(value.rates)
    || !Array.isArray(value.positions) || value.positions.length < 1 || value.positions.length > 100) return null;
  const rates = {} as CalculationAssistantRecovery['rates'];
  for (const key of Object.keys(calculationRateLabels) as CalculationRateField[]) {
    if (!text(value.rates[key], 40)) return null;
    rates[key] = value.rates[key];
  }
  const positions: CalculationAssistantPosition[] = [];
  for (const entry of value.positions) {
    if (!object(entry) || !text(entry.title, 200) || !text(entry.description, 4000)
      || !text(entry.quantity, 40) || !text(entry.unit, 20) || !object(entry.costs)
      || entry.laborRate!==undefined&&!text(entry.laborRate,40)) return null;
    const costs = {} as CalculationAssistantPosition['costs'];
    for (const key of Object.keys(calculationCostLabels) as (keyof CalculationAssistantPosition['costs'])[]) {
      if (!text(entry.costs[key], 40)) return null;
      costs[key] = entry.costs[key];
    }
    // Fresh sequential identities avoid collisions or reference injection from stored data.
    const tenderOrigin = readQuoteTenderOrigin(entry.tenderOrigin);
    const tenderFile = readQuoteTenderFile(entry.tenderFile);
    positions.push({ id: String(positions.length + 1), title: entry.title, description: entry.description, quantity: entry.quantity, unit: entry.unit, costs, laborRate:typeof entry.laborRate==='string'?entry.laborRate:'',
      ...(tenderOrigin ? { tenderOrigin } : {}), ...(tenderFile && tenderFile.fileName === tenderOrigin?.sourceLabel ? { tenderFile } : {}),
      ...(tenderOrigin && typeof entry.tenderImportKey === 'string' && /^[a-f0-9]{64}$/.test(entry.tenderImportKey) ? { tenderImportKey: entry.tenderImportKey } : {}) });
  }
  return { schemaVersion: 1, projectName: value.projectName, positions, rates };
}
