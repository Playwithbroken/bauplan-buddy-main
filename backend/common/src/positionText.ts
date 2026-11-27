export const POSITION_TITLE_MAX = 150;
export const POSITION_DESCRIPTION_MAX = 4000;
export function parsePositionTitle(value: unknown): string | undefined | null {
  if (value == null) return undefined;
  if (typeof value !== 'string' || value.trim().length > POSITION_TITLE_MAX || /[\u0000-\u001f\u007f\u0085\u2028\u2029]/.test(value)) return null;
  return value.trim() || undefined;
}
export function positionTitleFromMetadata(metadata: unknown): string | undefined {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return undefined;
  return parsePositionTitle((metadata as Record<string, unknown>).positionTitle) ?? undefined;
}
export function positionTitleFields(metadata: unknown): { title?: string } {
  const title = positionTitleFromMetadata(metadata);
  return title ? { title } : {};
}
