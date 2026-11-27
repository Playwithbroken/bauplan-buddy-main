export type QuoteRevisionPositionLink = { sourceItemId: string; targetItemId: string };

/** Server-owned creation receipt, not editable position metadata. Missing legacy links stay unknown. */
export function parseQuoteRevisionPositionLinks(value: unknown): QuoteRevisionPositionLink[] | null {
  if (!Array.isArray(value) || !value.length || value.length > 500) return null;
  const sources = new Set<string>(); const targets = new Set<string>();
  const links: QuoteRevisionPositionLink[] = [];
  for (const row of value) {
    if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).some(key => !['sourceItemId', 'targetItemId'].includes(key))) return null;
    const { sourceItemId, targetItemId } = row;
    if (typeof sourceItemId !== 'string' || typeof targetItemId !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(sourceItemId) || !/^[A-Za-z0-9_-]{1,100}$/.test(targetItemId) || sourceItemId === targetItemId || sources.has(sourceItemId) || targets.has(targetItemId)) return null;
    sources.add(sourceItemId); targets.add(targetItemId); links.push({ sourceItemId, targetItemId });
  }
  if (links.some(row => targets.has(row.sourceItemId))) return null;
  return links;
}
