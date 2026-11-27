import { createHash } from 'node:crypto';
import { parseQuoteRevisionPositionLinks, positionTitleFields } from '@bauplan/common';
import type { Prisma } from '@bauplan/database';
import { ProjectInputError, projectDate, projectId } from './projectRecord';

export const surfaceKinds = ['PRIMER', 'GALVANIZING', 'COATING'] as const;
export type SurfaceKind = typeof surfaceKinds[number];
export const surfaceTitles: Record<SurfaceKind, string> = { PRIMER: 'Grundierung', GALVANIZING: 'Verzinkung', COATING: 'Beschichtung' };

const patterns: Record<SurfaceKind, RegExp> = {
  PRIMER: /\b(?:[\p{L}-]*grundier\p{L}*|haftgrund\p{L}*|primer\p{L}*)\b/iu,
  GALVANIZING: /\b[\p{L}-]*verzink\p{L}*\b/iu,
  COATING: /\b[\p{L}-]*beschicht\p{L}*\b|\b(?:pulver(?:n|lackier\p{L}*)|lackier\p{L}*)\b/iu,
};

export function detectSurfaceWork(text: string) {
  const kinds = surfaceKinds.filter(kind => patterns[kind].test(text));
  const ambiguous = /\b(?:ohne|gegebenenfalls|optional|alternativ|bauseits|oder|entfällt|vorhanden|bereits|nicht)\b/iu.test(text);
  return { kinds, ambiguous, colors: [...new Set(text.match(/\bRAL\s*\d{4}\b/gi)?.map(value => `RAL ${value.slice(-4)}`) ?? [])],
    thicknesses: [...new Set(text.match(/\d+(?:[.,]\d+)?\s*(?:[µμ]m|Mikrometer)(?!\p{L})/giu) ?? [])] };
}

export const surfaceHash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function object(value: unknown, keys: string[]) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !keys.includes(key))) {
    throw new ProjectInputError('project_surface_input_invalid');
  }
  return value as Record<string, unknown>;
}

function text(value: unknown, max: number, required = true) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim()) || value.includes('\0')) {
    throw new ProjectInputError('project_surface_input_invalid');
  }
  return value.trim();
}

export function surfaceInput(value: unknown, commit: boolean) {
  const input = object(value, commit ? ['sectionId', 'source', 'preview', 'steps'] : ['sectionId', 'source']);
  const sectionId = projectId(input.sectionId);
  const source = object(input.source, ['kind', 'reference', 'label', 'rows', 'quoteId']);
  if (source.kind !== 'QUOTE' && source.kind !== 'LV') throw new ProjectInputError('project_surface_input_invalid');
  if (source.kind === 'QUOTE' && Object.keys(source).some(key => !['kind', 'quoteId'].includes(key))) throw new ProjectInputError('project_surface_input_invalid');
  if (source.kind === 'LV' && Object.hasOwn(source, 'quoteId')) throw new ProjectInputError('project_surface_input_invalid');
  const quoteId = source.kind === 'QUOTE' && source.quoteId !== undefined ? projectId(source.quoteId) : undefined;
  const lv = source.kind === 'LV' ? readLv(source) : null;
  if (!commit) return { sectionId, lv, quoteId };
  if (typeof input.preview !== 'string' || !/^[a-f0-9]{64}$/.test(input.preview) || !Array.isArray(input.steps) || !input.steps.length || input.steps.length > 100) {
    throw new ProjectInputError('project_surface_input_invalid');
  }
  const steps = input.steps.map(value => {
    const step = object(value, ['key', 'startDate', 'endDate']);
    const startDate = projectDate(step.startDate), endDate = projectDate(step.endDate);
    if (typeof step.key !== 'string' || !/^[a-f0-9]{64}$/.test(step.key) || !startDate || !endDate || endDate < startDate || +endDate - +startDate > 3660 * 86400000) {
      throw new ProjectInputError('project_surface_input_invalid');
    }
    return { key: step.key, startDate, endDate };
  });
  if (new Set(steps.map(step => step.key)).size !== steps.length) throw new ProjectInputError('project_surface_input_invalid');
  return { sectionId, lv, quoteId, preview: input.preview, steps };
}

function readLv(source: Record<string, unknown>) {
  const reference = text(source.reference, 160);
  const label = text(source.label, 250);
  if (!Array.isArray(source.rows) || !source.rows.length || source.rows.length > 500) throw new ProjectInputError('project_surface_input_invalid');
  const rows = source.rows.map(value => {
    const row = object(value, ['position', 'title', 'description', 'optional']);
    if (typeof row.optional !== 'boolean') throw new ProjectInputError('project_surface_input_invalid');
    const position = text(row.position, 100);
    if (/[\r\n\t\u2028\u2029]/.test(position)) throw new ProjectInputError('project_surface_input_invalid');
    return { position, title: text(row.title, 300, false), description: text(row.description, 12000, false), optional: row.optional };
  });
  if (new Set(rows.map(row => row.position)).size !== rows.length) throw new ProjectInputError('project_surface_duplicate_position');
  return { reference, label, rows };
}

type SourceRow = { identity: string; position: string; title: string; description: string; optional: boolean };

async function quoteRows(tx: Prisma.TransactionClient, organizationId: string, project: { quoteId: string | null; customerId: string }, selectedId?: string) {
  let id = project.quoteId;
  if (!id) throw new ProjectInputError('project_surface_quote_missing', 409);
  const seen = new Set<string>();
  const identities = new Map<string, string>();
  const versions: Array<{ id: string; number: string; revision: string }> = [];
  let selected: { label: string; revision: string; identity: string; rows: SourceRow[] } | undefined;
  while (id) {
    if (seen.has(id) || seen.size >= 30) throw new ProjectInputError('project_surface_revision_unavailable', 409);
    seen.add(id);
    const quote = await tx.quote.findUnique({ where: { organizationId_id_customerId: { organizationId, id, customerId: project.customerId } }, select: {
      id: true, number: true, updatedAt: true, items: { orderBy: [{ position: 'asc' }, { id: 'asc' }], take: 501, select: { id: true, position: true, description: true, metadata: true } },
      nextRevision: { select: { targetQuoteId: true, positionLinks: true } },
    } });
    if (!quote || quote.items.length > 500) throw new ProjectInputError('project_surface_revision_unavailable', 409);
    const revision = quote.updatedAt.toISOString();
    versions.push({ id: quote.id, number: quote.number, revision });
    if ((!selectedId && !selected) || selectedId === quote.id) {
      selected = { label: quote.number, revision, identity: quote.id, rows: quote.items.map(item => ({
        identity: identities.get(item.id) ?? item.id, position: String(item.position), title: positionTitleFields(item.metadata).title ?? '', description: item.description, optional: false,
      })) };
    }
    if (!quote.nextRevision) break;
    const links = parseQuoteRevisionPositionLinks(quote.nextRevision.positionLinks);
    if (!links) break;
    const parentIds = new Set(quote.items.map(item => item.id));
    links.forEach(link => {
      if (parentIds.has(link.sourceItemId)) identities.set(link.targetItemId, identities.get(link.sourceItemId) ?? link.sourceItemId);
    });
    id = quote.nextRevision.targetQuoteId;
  }
  if (!selected) throw new ProjectInputError('project_surface_revision_unavailable', 409);
  return { ...selected, versions };
}

export async function surfacePreview(tx: Prisma.TransactionClient, organizationId: string, projectId: string, input: ReturnType<typeof surfaceInput>) {
  const section = await tx.projectSection.findUnique({ where: { organizationId_projectId_id: { organizationId, projectId, id: input.sectionId } } });
  if (!section) throw new ProjectInputError('project_section_not_found', 409);
  const kind = input.lv ? 'LV' : 'QUOTE';
  const project = input.lv ? null : await tx.project.findUnique({ where: { organizationId, id: projectId }, select: { quoteId: true, customerId: true } });
  if (!input.lv && !project) throw new ProjectInputError('project_not_found', 404);
  const source = input.lv ? { label: input.lv.label, identity: input.lv.reference, revision: surfaceHash(input.lv.rows), versions: [],
    rows: input.lv.rows.map(row => ({ ...row, identity: row.position })) } : await quoteRows(tx, organizationId, project!, input.quoteId);
  const existing = await tx.projectTask.findMany({ where: { organizationId, projectId, surfaceSourceKey: { not: null } },
    select: { surfaceSourceKey: true, surfaceSource: true }, orderBy: { id: 'asc' }, take: 1001 });
  if (existing.length > 1000) throw new ProjectInputError('project_tasks_limit', 503);
  const byKey = new Map(existing.map(task => [task.surfaceSourceKey, task]));
  const keyFor = (identity: string, work: SurfaceKind) => surfaceHash([kind, section.id, kind === 'LV' ? source.identity : project!.quoteId, identity, work]);
  const candidates = source.rows.flatMap(row => {
    const excerpt = [row.title, row.description].filter(Boolean).join('\n');
    const { kinds, ambiguous, colors, thicknesses } = detectSurfaceWork(excerpt);
    const content = surfaceHash([row.title, row.description, row.optional]);
    return kinds.map(work => {
      const key = keyFor(row.identity, work);
      const task = byKey.get(key);
      const previous = task?.surfaceSource as { content?: string; excerpt?: string; label?: string } | undefined;
      const evidence = { kind, work, sectionId: section.id, identity: source.identity, label: source.label, revision: source.revision,
        position: row.position, excerpt: excerpt.slice(0, 2000), content, colors, thicknesses };
      return { key, evidence, reviewRequired: ambiguous || row.optional || colors.length > 1 || thicknesses.length > 1,
        state: !task ? 'NEW' : previous?.content === content ? 'IMPORTED' : 'CHANGED', previous: previous?.excerpt ?? null };
    });
  });
  const keys = new Set(candidates.map(candidate => candidate.key));
  const removed = existing.flatMap(task => {
    const saved = task.surfaceSource as { kind?: string; sectionId?: string; group?: string; position?: string; work?: string; label?: string; excerpt?: string } | null;
    const group = kind === 'LV' ? source.identity : project!.quoteId;
    return saved?.kind === kind && saved.sectionId === section.id && saved.group === group && !keys.has(task.surfaceSourceKey!)
      ? [{ position: saved.position, work: saved.work, label: saved.label, excerpt: saved.excerpt }] : [];
  });
  return { preview: surfaceHash([section.id, section.version, source.identity, source.revision, candidates, removed]), candidates, removed, versions: source.versions,
    group: kind === 'LV' ? source.identity : project!.quoteId };
}

export function surfaceRequestKey(hash: string) {
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}
