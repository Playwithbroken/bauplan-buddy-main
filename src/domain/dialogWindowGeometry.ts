export type DialogGeometry = { width: number; height: number; x: number; y: number };

/** Keep the entire window, including its close/resize controls, reachable. */
export function fitDialogGeometry(value: DialogGeometry, viewport: { width: number; height: number }, limits: { minWidth?: number; minHeight?: number; maxWidth?: number; maxHeight?: number } = {}): DialogGeometry {
  const gap = viewport.width < 640 ? 8 : 20;
  const maxWidth = Math.max(1, Math.min(limits.maxWidth ?? Infinity, viewport.width - gap * 2));
  const maxHeight = Math.max(1, Math.min(limits.maxHeight ?? Infinity, viewport.height - gap * 2));
  const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(Number.isFinite(n) ? n : low, high));
  const width = clamp(value.width, Math.min(limits.minWidth ?? 320, maxWidth), maxWidth);
  const height = clamp(value.height, Math.min(limits.minHeight ?? 240, maxHeight), maxHeight);
  const horizontal = Math.max(0, (viewport.width - gap * 2 - width) / 2);
  const vertical = Math.max(0, (viewport.height - gap * 2 - height) / 2);
  return { width, height, x: clamp(value.x, -horizontal, horizontal) || 0, y: clamp(value.y, -vertical, vertical) || 0 };
}

export function parseDialogGeometry(raw: string | null): DialogGeometry | null {
  try {
    const value = JSON.parse(raw || 'null');
    return value && ['width', 'height', 'x', 'y'].every(key => typeof value[key] === 'number' && Number.isFinite(value[key]))
      && value.width > 0 && value.height > 0 ? value : null;
  } catch { return null; }
}
