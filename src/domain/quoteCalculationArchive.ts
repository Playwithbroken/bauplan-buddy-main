import type { Quote, QuotePurchaseCostSources } from '@/services/api/quotes.api';

export const calculationProjectSections = ['Auftrag bzw. Nachträge', 'Ausschreibung bzw. Anfrage', 'Dokumentationsunterlagen', 'Einkauf',
  'Fotodokumentation', 'Kalkulationen', 'Pläne Auftraggeber', 'Protokolle', 'Schriftverkehr', 'Statiken', 'Technische Zeichnungen'] as const;
export const tenderArchiveSection = 'Ausschreibung bzw. Anfrage';
export const workbookArchiveSection = 'Kalkulationen';
export const annualFolderPattern = /^Kalkulationen \d{4}$/;
const berlinYear = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Berlin', year: 'numeric' });
const safeName = (value: string, limit: number) => value.normalize('NFC').replace(/[^\p{L}\p{N} ._–-]+/gu, ' ')
  .replace(/\s+/g, ' ').trim().slice(0, limit).replace(/[ .]+$/g, '');

export function calculationArchiveProject(quote: Pick<Quote, 'number' | 'projectName' | 'createdAt' | 'date'>) {
  const date = new Date(quote.createdAt || quote.date);
  if (!Number.isFinite(date.getTime()) || !/^ANG[\p{L}\p{N}._-]{1,45}$/u.test(quote.number)) throw new Error('archive_quote_invalid');
  const name = safeName(quote.projectName, 116) || 'Bauvorhaben';
  const letter = name.normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'SS').match(/[a-z]/i)?.[0].toUpperCase() ?? '0-9';
  return { yearFolder: `Kalkulationen ${berlinYear.format(date)}`, letter, project: `${name} – ${quote.number}`, quoteNumber: quote.number };
}

export type CalculationArchiveProject = ReturnType<typeof calculationArchiveProject>;
export type CalculationProjectSection = (typeof calculationProjectSections)[number];
export const MAX_PROJECT_ARCHIVE_FILE_BYTES = 20 * 1024 * 1024;
export const PROJECT_ARCHIVE_LIST_LIMIT = 200;
export const projectArchiveFileExtensions = ['pdf', 'x83', 'x84', 'd83', 'xml', 'xlsx', 'xls', 'csv', 'txt', 'docx', 'odt',
  'eml', 'msg', 'jpg', 'jpeg', 'png', 'webp', 'heic', 'step', 'stp', 'dxf', 'dwg', 'ifc', 'mp4'] as const;
const allowedProjectExtensions = new Set<string>(projectArchiveFileExtensions);

export function isProjectArchiveFileName(name: string) {
  // eslint-disable-next-line no-control-regex -- Filesystem names must exclude control characters as well as path separators.
  return name.length <= 180 && !/^[. ]|[. ]$|[<>:"/\\|?*\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(name) &&
    !/^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])\s*(?:\.|$)/i.test(name) &&
    name.includes('.') && allowedProjectExtensions.has(name.slice(name.lastIndexOf('.') + 1).toLowerCase());
}

export function calculationArchiveLocation(quote: Pick<Quote, 'number' | 'projectName' | 'createdAt' | 'date'>, at = new Date(), suffix = crypto.randomUUID().slice(0, 8)) {
  const { yearFolder, letter, project } = calculationArchiveProject(quote);
  const iso = at.toISOString();
  const filename = `Kalkulation-${iso.slice(0, 10).replace(/-/g, '')}-${iso.slice(11, 23).replace(/[:.]/g, '')}-${suffix}.xlsx`;
  return { yearFolder, letter, project, filename };
}

export type CalculationArchiveLocation = ReturnType<typeof calculationArchiveLocation>;
export type CalculationArchiveFile = { filename: string; bytes: ArrayBuffer; section: typeof tenderArchiveSection | typeof workbookArchiveSection };

export function archiveTenderFilename(name: string, sha256: string) {
  const dot = name.lastIndexOf('.');
  const extension = name.slice(dot + 1).toLowerCase();
  if (dot < 1 || !/^[a-f0-9]{64}$/.test(sha256) || !/^(?:pdf|x83|x84|d83|xml|xlsx|xls|csv|txt)$/.test(extension)) return null;
  return `LV-${sha256.slice(0, 12)}-${safeName(name.slice(0, dot), 110) || 'Original'}.${extension}`;
}

export function projectNameFromEmailSubject(subject: string) {
  return subject.trim().replace(/^(?:(?:re|aw|wg|fw|fwd)\s*:\s*)+/i, '')
    .replace(/^(?:bauvorhaben|bv|projekt|anfrage|ausschreibung)\s*[:–-]\s*/i, '')
    .replace(/\s+/g, ' ').trim().slice(0, 120);
}

export async function buildArchivedCalculationWorkbook(quote: Quote, evidence: QuotePurchaseCostSources): Promise<ArrayBuffer> {
  const calculations = new Map((evidence.calculations ?? []).map(row => [row.positionId, row.basis]));
  if (!calculations.size || evidence.quoteId !== quote.id || evidence.quoteNumber !== quote.number) throw new Error('archive_without_calculation');
  const sources = new Map(evidence.sources.map(row => [row.positionId, row.evidence]));
  const correct = quote.positions.every(row => {
    const basis = calculations.get(row.id);
    return !basis || (Number(basis.quantity) === row.quantity && Number(basis.salesPerUnit) === row.unitPrice);
  });
  if (!correct || [...calculations.keys()].some(id => !quote.positions.some(row => row.id === id))) throw new Error('archive_quote_changed');
  const XLSX = await import('@e965/xlsx');
  const workbook = XLSX.utils.book_new();
  const completeCosts = quote.positions.every(row => calculations.get(row.id)?.plannedNet != null);
  const planCents = [...calculations.values()].reduce((sum, basis) => sum + Math.round(Number(basis.plannedNet ?? 0) * 100), 0);
  const main = XLSX.utils.aoa_to_sheet([
    ['Interne Kalkulation'], ['Angebot', quote.number], ['Bauvorhaben', quote.projectName], ['Kunde', quote.customerName],
    ['Angebotsdatum', quote.date], ['Stand', quote.updatedAt], ['Status', quote.status], ['Währung', quote.currency ?? 'EUR'],
    ['Verkauf netto', quote.amount], ['Sollkosten', completeCosts ? planCents / 100 : 'Kostenbasis unvollständig'],
  ]);
  main['!cols'] = [{ wch: 23 }, { wch: 65 }];
  const rows = XLSX.utils.aoa_to_sheet([
    ['Pos.', 'LV-OZ', 'Bezeichnung', 'Leistungsbeschreibung', 'Menge', 'Einheit', 'Material / Einheit', 'Stunden / Einheit', 'Lohnkosten / h',
      'Geräte / Einheit', 'Fremdleistung / Einheit', 'Gemeinkosten %', 'Risiko %', 'Gewinnzuschlag %', 'Verkauf / Einheit', 'Verkauf netto',
      'Sollkosten netto', 'Kalkulationsart', 'Einkaufsbeleg', 'Zeitquelle', 'Materialquelle', 'LV-Datei'],
    ...quote.positions.map((row, index) => {
      const basis = calculations.get(row.id);
      const inputs = basis?.inputs;
      const purchase = sources.get(row.id);
      const sourceLabel = (source?: { projectNumber: string; quoteNumber: string; position: number }) =>
        source ? `${source.projectNumber} · ${source.quoteNumber} · Position ${source.position}` : '';
      return [index + 1, row.tenderOrigin?.ordinal ?? '', row.title ?? '', row.description, row.quantity, row.unit,
        inputs ? Number(inputs.materialCost) : null, inputs ? Number(inputs.laborHours) : null, inputs ? Number(inputs.laborRate) : null,
        inputs ? Number(inputs.equipmentCost) : null, inputs ? Number(inputs.subcontractorCost) : null, inputs ? Number(inputs.overheadPercent) : null,
        inputs ? Number(inputs.riskPercent) : null, basis?.salesMode === 'cost' ? Number(inputs?.marginPercent) : null, row.unitPrice, row.total,
        basis?.plannedNet != null ? Number(basis.plannedNet) : null, basis?.salesMode === 'cost' ? 'Aus Kosten' : 'Direkter Verkaufspreis',
        purchase ? `${purchase.supplierInvoiceNumber} · ${purchase.supplierName}` : '', sourceLabel(basis?.laborExperience),
        sourceLabel(basis?.materialExperience), row.tenderOriginal?.fileName ?? row.tenderOrigin?.sourceLabel ?? ''];
    }),
  ]);
  rows['!cols'] = [8, 15, 36, 66, 14, 11, ...Array(12).fill(20), 30, 34, 34, 42].map(wch => ({ wch }));
  XLSX.utils.book_append_sheet(workbook, main, 'Übersicht');
  XLSX.utils.book_append_sheet(workbook, rows, 'Positionen');
  return XLSX.write(workbook, { type: 'array', bookType: 'xlsx', compression: true }) as ArrayBuffer;
}
