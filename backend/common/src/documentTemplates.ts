export const documentKinds = ['quote', 'orderConfirmation', 'invoice', 'deliveryNote'] as const;
export type DocumentKind = typeof documentKinds[number];
export type DocumentPaper = 'digital' | 'letterhead';
export type DocumentTemplateVersions = Record<DocumentKind, number>;
export type CompanyStationery = { letterhead: DocumentLetterhead; layout: DocumentTemplate['layout'] };
export type CompanyStationeryUpdate = CompanyStationery & { expectedVersions: DocumentTemplateVersions };

export function parseDocumentTemplateVersions(value: unknown): DocumentTemplateVersions | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).length !== documentKinds.length || Object.keys(input).some(key => !isDocumentKind(key))) return null;
  if (documentKinds.some(kind => !Number.isSafeInteger(input[kind]) || (input[kind] as number) < 0)) return null;
  return Object.fromEntries(documentKinds.map(kind => [kind, input[kind]])) as DocumentTemplateVersions;
}

export function parseCompanyStationeryUpdate(value: unknown): CompanyStationeryUpdate | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).length !== 3 || Object.keys(input).some(key => !['letterhead', 'layout', 'expectedVersions'].includes(key))) return null;
  const versions = parseDocumentTemplateVersions(input.expectedVersions);
  const template = parseDocumentTemplate({ ...defaultDocumentTemplate('quote'), beforeText: '', afterText: '', letterhead: input.letterhead, layout: input.layout });
  if (!versions || !template?.letterhead) return null;
  return { letterhead: template.letterhead, layout: template.layout, expectedVersions: versions };
}
export interface DocumentLetterhead {
  name: string;
  dataUrl: string;
  widthMm: number;
  heightMm: number;
}
export function parseDocumentLetterhead(value: unknown): DocumentLetterhead | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  if (Object.keys(item).length !== 4 || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 160) return null;
  if (typeof item.dataUrl !== 'string' || item.dataUrl.length > 1_400_000 || !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(item.dataUrl)) return null;
  if (typeof item.widthMm !== 'number' || typeof item.heightMm !== 'number' || !Number.isFinite(item.widthMm) || !Number.isFinite(item.heightMm) || item.widthMm < 140 || item.widthMm > 310 || item.heightMm < 140 || item.heightMm > 440) return null;
  return { name: item.name.trim(), dataUrl: item.dataUrl, widthMm: item.widthMm, heightMm: item.heightMm };
}
export interface DocumentTemplate {
  schemaVersion: 1;
  letterhead?: DocumentLetterhead;
  beforeText: string;
  afterText: string;
  layout: {
    leftMm: number; rightMm: number; topMm: number; bottomMm: number;
    letterheadFirstMm: number; letterheadFollowMm: number; letterheadBottomMm: number;
    beforeTableMm: number; afterTableMm: number;
  };
}
export const defaultDocumentTemplate = (kind: DocumentKind): DocumentTemplate => ({
  schemaVersion: 1,
  beforeText: {
    quote: 'Vielen Dank für Ihre Anfrage. Gern bieten wir Ihnen folgende Lieferungen und Leistungen an:',
    orderConfirmation: 'Vielen Dank für Ihren Auftrag. Wir bestätigen folgende Lieferungen und Leistungen:',
    invoice: 'Für die ausgeführten Lieferungen und Leistungen berechnen wir:',
    deliveryNote: 'Vielen Dank für Ihre Bestellung. Wir liefern Ihnen wie vereinbart folgende Waren:',
  }[kind],
  afterText: '',
  layout: { leftMm: 15, rightMm: 15, topMm: 15, bottomMm: 15, letterheadFirstMm: 42, letterheadFollowMm: 20, letterheadBottomMm: 20, beforeTableMm: 5, afterTableMm: 5 },
});
export const isDocumentKind = (value: unknown): value is DocumentKind => documentKinds.includes(value as DocumentKind);
export function parseDocumentTemplate(value: unknown): DocumentTemplate | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  if (Object.keys(item).some(key => !['schemaVersion', 'beforeText', 'afterText', 'layout', 'letterhead'].includes(key)) || item.schemaVersion !== 1) return null;
  const letterhead = item.letterhead === undefined ? undefined : parseDocumentLetterhead(item.letterhead);
  if (letterhead === null) return null;
  for (const text of [item.beforeText, item.afterText]) {
    if (typeof text !== 'string' || text.length > 2000 || text.split('\n').length > 40 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)) return null;
  }
  if (!item.layout || typeof item.layout !== 'object' || Array.isArray(item.layout)) return null;
  const layout = item.layout as Record<string, unknown>;
  const bounds: Record<keyof DocumentTemplate['layout'], [number, number]> = {
    leftMm: [10, 30], rightMm: [10, 30], topMm: [10, 30], bottomMm: [10, 25],
    letterheadFirstMm: [10, 50], letterheadFollowMm: [10, 50], letterheadBottomMm: [0, 25], beforeTableMm: [0, 15], afterTableMm: [0, 15],
  };
  if (Object.keys(layout).length !== Object.keys(bounds).length) return null;
  for (const [key, [min, max]] of Object.entries(bounds)) {
    const number = layout[key];
    if (typeof number !== 'number' || !Number.isFinite(number) || number < min || number > max || Math.round(number * 10) / 10 !== number) return null;
  }
  return { schemaVersion: 1, ...(letterhead ? { letterhead } : {}), beforeText: (item.beforeText as string).replace(/\r\n/g, '\n'), afterText: (item.afterText as string).replace(/\r\n/g, '\n'), layout: { ...layout } as DocumentTemplate['layout'] };
}
export interface TemplateReader { documentTemplateProfile: { findMany(input: any): Promise<Array<{ profileKey: string; template: unknown; version: number }>> } }
export async function readDocumentTemplate(db: TemplateReader, organizationId: string, kind: DocumentKind, customerId?: string | null) {
  const profileKey = customerId ? `customer:${customerId}` : 'company';
  const profiles = await db.documentTemplateProfile.findMany({ where: { organizationId, kind, profileKey: { in: [...new Set(['company', profileKey])] } } });
  const company = profiles.find(row => row.profileKey === 'company');
  const selected = profiles.find(row => row.profileKey === profileKey);
  const template = parseDocumentTemplate(selected?.template ?? company?.template) ?? defaultDocumentTemplate(kind);
  return { template, version: selected?.version ?? 0, inherited: !selected, source: selected ? profileKey : company ? 'company' : 'default' };
}
export async function freezeDocumentTemplate(db: TemplateReader, organizationId: string, kind: DocumentKind, customerId: string, override?: unknown): Promise<DocumentTemplate> {
  if (override !== undefined) { const parsed = parseDocumentTemplate(override); if (!parsed) throw new Error('document_template_invalid'); return parsed; }
  return (await readDocumentTemplate(db, organizationId, kind, customerId)).template;
}
export function documentGeometry(template: DocumentTemplate, widthMm: number, heightMm: number, paper: DocumentPaper = 'digital') {
  const layout = template.layout; const digital = paper === 'digital' && !template.letterhead;
  const top = digital ? layout.topMm : Math.max(layout.topMm, layout.letterheadFirstMm);
  const followTop = digital ? layout.topMm : Math.max(layout.topMm, layout.letterheadFollowMm);
  const bottom = heightMm - layout.bottomMm - (digital ? 20 : layout.letterheadBottomMm);
  return { left: layout.leftMm, right: widthMm - layout.rightMm, width: widthMm - layout.leftMm - layout.rightMm, top, followTop, bottom, digital };
}

// Preserve proportions on both orientations. The scanned blank body is omitted;
// only the reserved header and footer are painted, before any document content.
export function documentLetterheadPlacement(letterhead: DocumentLetterhead, width: number, height: number, top: number, bottom: number) {
  const scale = Math.min(1, width / letterhead.widthMm);
  const imageWidth = letterhead.widthMm * scale; const imageHeight = letterhead.heightMm * scale;
  return {
    header: { x: width - imageWidth, y: 0, width: imageWidth, height: imageHeight, clipY: 0, clipHeight: top },
    footer: { x: (width - imageWidth) / 2, y: height - imageHeight, width: imageWidth, height: imageHeight, clipY: bottom, clipHeight: height - bottom },
  };
}

// Auxiliary documents share the company stationery, without inheriting invoice text.
export async function readCompanyLetterhead(db: TemplateReader, organizationId: string) {
  const { template } = await readDocumentTemplate(db, organizationId, 'invoice');
  return { ...defaultDocumentTemplate('invoice'), beforeText: '', afterText: '', ...(template.letterhead ? { letterhead: template.letterhead, layout: template.layout } : {}) };
}
