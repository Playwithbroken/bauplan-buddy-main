type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
type FieldValue = { type: string; value: string | boolean | string[] };
export type DialogFieldSnapshot = Record<string, FieldValue>;

const excluded = (field: Field, secure = true) => field.disabled || field.hasAttribute('data-autosave-ignore') || field.closest('[data-autosave-ignore]')
  || field instanceof HTMLInputElement && (secure ? ['password', 'file', 'hidden', 'submit', 'button'] : ['hidden', 'submit', 'button']).includes(field.type)
  || secure && /(?:password|one-time-code|cc-)/i.test(field.autocomplete);

/** Positional keys may detect changes, but must never be used to restore dynamic forms. */
export function captureDialogFields(container: HTMLElement, stableOnly = true): DialogFieldSnapshot {
  const result: DialogFieldSnapshot = Object.create(null);
  const duplicateKeys = new Set<string>();
  container.querySelectorAll<Field>('input, textarea, select').forEach((field, index) => {
    if (excluded(field, stableOnly)) return;
    const explicit = field.getAttribute('data-autosave-key') || field.name || (field.id && !field.id.includes(':') ? field.id : '');
    const key = explicit || (!stableOnly ? `#${index}` : '');
    if (!key || key === '__proto__' || key === 'constructor' || key === 'prototype') return;
    const type = field instanceof HTMLInputElement ? field.type : field instanceof HTMLSelectElement && field.multiple ? 'select-multiple' : field.tagName.toLowerCase();
    const resolved = type === 'radio' ? `${key}:${field.value}` : key;
    if (Object.prototype.hasOwnProperty.call(result, resolved)) { duplicateKeys.add(resolved); return; }
    result[resolved] = { type, value: field instanceof HTMLInputElement && ['checkbox', 'radio'].includes(type) ? field.checked
      : field instanceof HTMLSelectElement && field.multiple ? Array.from(field.selectedOptions, option => option.value) : field.value };
  });
  duplicateKeys.forEach(key => delete result[key]);
  return result;
}

/** Use native setters so React's controlled onChange sees the restored value. */
export function restoreDialogFields(container: HTMLElement, snapshot: DialogFieldSnapshot) {
  container.querySelectorAll<Field>('input, textarea, select').forEach(field => {
    if (excluded(field)) return;
    const key = field.getAttribute('data-autosave-key') || field.name || (field.id && !field.id.includes(':') ? field.id : '');
    const type = field instanceof HTMLInputElement ? field.type : field instanceof HTMLSelectElement && field.multiple ? 'select-multiple' : field.tagName.toLowerCase();
    const saved = key && snapshot[type === 'radio' ? `${key}:${field.value}` : key];
    if (!saved || saved.type !== type) return;
    if (field instanceof HTMLInputElement && ['checkbox', 'radio'].includes(type) && typeof saved.value === 'boolean') {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'checked')?.set?.call(field, saved.value);
      field.dispatchEvent(new Event('click', { bubbles: true }));
    } else if (field instanceof HTMLSelectElement && field.multiple && Array.isArray(saved.value)) {
      for (const option of field.options) option.selected = saved.value.includes(option.value);
      field.dispatchEvent(new Event('change', { bubbles: true }));
    } else if (typeof saved.value === 'string') {
      const prototype = field instanceof HTMLInputElement ? HTMLInputElement.prototype : field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLSelectElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(field, saved.value);
      field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
    }
  });
}

export function dialogDraftKey(organizationId: string | undefined, userId: string | undefined, key: string | undefined) {
  return organizationId && userId && key ? `bauplan.dialog.v1:${[organizationId, userId, key].map(encodeURIComponent).join(':')}` : null;
}

export const deviceDraftMaxAgeDays = 30;

export function parseDialogDraft<T>(raw: string | null, maxLength = 200_000, maxAgeDays = 7): T | null {
  try {
    if (!raw || raw.length > maxLength) return null;
    const saved = JSON.parse(raw);
    if (saved.version !== 1 || !Number.isFinite(saved.savedAt) || saved.savedAt > Date.now() || Date.now() - saved.savedAt > maxAgeDays * 86400000 || !saved.data || typeof saved.data !== 'object') return null;
    return saved.data;
  } catch { return null; }
}

export function readDialogDraft<T>(key: string, storage: Storage, maxLength?: number): T | null {
  try { return parseDialogDraft<T>(storage.getItem(key), maxLength); } catch { return null; }
}

export function serializeDialogDraft(data: unknown, maxLength = 200_000) {
  const serialized = JSON.stringify({ version: 1, savedAt: Date.now(), data });
  return serialized.length <= maxLength ? serialized : null;
}

export function writeDialogDraft(key: string, data: unknown, storage: Storage, maxLength = 200_000): boolean {
  try {
    const serialized = serializeDialogDraft(data, maxLength);
    if (!serialized) return false;
    storage.setItem(key, serialized);
    return true;
  } catch { return false; }
}
