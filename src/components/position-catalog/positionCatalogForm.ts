import type { PositionTemplateRecord, PositionType, WorkSheetLineInput } from '@/services/api/fieldServiceApi';

export const positionTypeLabels: Record<PositionType, string> = {
  material: 'Material', labor: 'Arbeitszeit / Lohn', travel: 'Transport / Fahrt',
  flat_rate: 'Leistung / Pauschale', repair: 'Reparatur', other: 'Sonstige Leistung',
};
export type CatalogForm = { code: string; name: string; title: string; description: string; type: PositionType; category: string; unit: string; unitPrice: string; costPrice: string; costNote: string; taxRate: string };
export const emptyCatalogForm = (): CatalogForm => ({ code: '', name: '', title: '', description: '', type: 'material', category: '', unit: 'Stück', unitPrice: '', costPrice: '', costNote: '', taxRate: '19' });
export const formFromTemplate = (entry: PositionTemplateRecord): CatalogForm => ({ code: entry.code, name: entry.name, title: entry.title ?? '', description: entry.description,
  type: entry.type, category: entry.category ?? '', unit: entry.unit, unitPrice: entry.unitPrice == null ? '' : String(entry.unitPrice),
  costPrice: entry.costPrice == null ? '' : String(entry.costPrice), costNote: entry.costNote ?? '', taxRate: entry.taxRate == null ? '' : String(entry.taxRate) });

// Copy customer-facing text only; never expose catalog pricing/costs on the proof of work.
export function workSheetTextFromCompanyTemplate(entry: PositionTemplateRecord): Pick<WorkSheetLineInput, 'positionTemplateId' | 'title' | 'type' | 'description' | 'unit'> | null {
  if (!entry.active || !entry.description.trim() || entry.description.trim().length > 4000) return null;
  return { positionTemplateId: entry.id, title: entry.title ?? '', type: entry.type, description: entry.description, unit: entry.unit };
}

const amount = (input: string, max = 1_000_000_000_000, places: 2 | 4 = 4) => {
  const text = input.trim().replace(',', '.');
  const format = places === 2 ? /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/ : /^(?:0|[1-9]\d*)(?:\.\d{1,4})?$/;
  return format.test(text) && Number(text) <= max ? Number(text) : null;
};
export function catalogFormPayload(form: CatalogForm) {
  const unitPrice = amount(form.unitPrice); const taxRate = amount(form.taxRate, 100, 2);
  const costPrice = form.costPrice.trim() ? amount(form.costPrice) : null;
  const hasForbiddenTitleCharacter = Array.from(form.title).some(character => { const code = character.charCodeAt(0); return code < 32 || [127, 133, 8232, 8233].includes(code); });
  if (form.title.trim().length > 150 || hasForbiddenTitleCharacter) throw new Error('Bitte eine einzeilige Positionsüberschrift mit höchstens 150 Zeichen eingeben.');
  if (!form.description.trim() || form.description.trim().length > 4000) throw new Error('Bitte einen Langtext mit 1 bis 4.000 Zeichen eingeben.');
  if (!form.code.trim() || form.code.trim().length > 40 || !form.name.trim() || form.name.trim().length > 120
    || !form.unit.trim() || form.unit.trim().length > 30
    || form.category.trim().length > 80 || form.costNote.trim().length > 500 || !Object.prototype.hasOwnProperty.call(positionTypeLabels, form.type)
    || unitPrice === null || taxRate === null || (form.costPrice.trim() && costPrice === null)) throw new Error('Bitte Pflichtfelder prüfen: nichtnegative Preise mit höchstens vier, Steuersätze mit höchstens zwei Nachkommastellen.');
  return { code: form.code.trim().toUpperCase(), name: form.name.trim(), title: form.title.trim() || null, description: form.description.trim(), type: form.type,
    category: form.category.trim() || null, unit: form.unit.trim(), unitPrice, taxRate, costPrice, costNote: form.costNote.trim() || null };
}
