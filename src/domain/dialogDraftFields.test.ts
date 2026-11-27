import { captureDialogFields, dialogDraftKey, readDialogDraft, restoreDialogFields, writeDialogDraft } from './dialogDraftFields';

it('never persists credentials, files, unkeyed fields or duplicate field keys', () => {
  const form = document.createElement('div');
  form.innerHTML = '<input name="text" value="Test"><input name="password" type="password" value="not-a-real-secret"><input name="file" type="file"><input name="hidden" type="hidden" value="private"><input value="unkeyed"><input name="double" value="a"><input name="double" value="b"><input name="otp" autocomplete="one-time-code" value="123"><textarea name="ignored" data-autosave-ignore>x</textarea>';
  expect(captureDialogFields(form)).toEqual({ text: { type: 'text', value: 'Test' } });
  expect(captureDialogFields(form, false).password.value).toBe('not-a-real-secret');
});
it('only restores compatible, explicitly keyed fields', () => {
  const form = document.createElement('div'); form.innerHTML = '<input name="title"><textarea name="long"></textarea><input type="password" name="password"><input name="number" type="number">';
  restoreDialogFields(form, { title: { type: 'text', value: 'Reparatur' }, long: { type: 'textarea', value: 'Langtext' }, password: { type: 'password', value: 'forbidden' }, number: { type: 'text', value: 'wrong-kind' } });
  expect((form.querySelector('[name="title"]') as HTMLInputElement).value).toBe('Reparatur');
  expect((form.querySelector('textarea') as HTMLTextAreaElement).value).toBe('Langtext');
  expect((form.querySelector('[name="password"]') as HTMLInputElement).value).toBe('');
  expect((form.querySelector('[name="number"]') as HTMLInputElement).value).toBe('');
});
it('requires both company and user and separates record and account keys', () => {
  expect(dialogDraftKey(undefined, 'u', 'f')).toBeNull(); expect(dialogDraftKey('a', undefined, 'f')).toBeNull(); expect(dialogDraftKey('a', 'u', undefined)).toBeNull();
  const keys = [dialogDraftKey('a', 'u', 'f'), dialogDraftKey('b', 'u', 'f'), dialogDraftKey('a', 'v', 'f'), dialogDraftKey('a', 'u', 'g')]; expect(new Set(keys).size).toBe(4);
});
it('roundtrips bounded session drafts and rejects unknown versions, expired/future dates and corruption', () => {
  const map = new Map<string, string>(); const storage = { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => { map.set(key, value); } } as Storage;
  expect(writeDialogDraft('k', { lines: ['a', 'b'] }, storage)).toBe(true); expect(readDialogDraft('k', storage)).toEqual({ lines: ['a', 'b'] });
  for (const raw of ['invalid', JSON.stringify({ version: 2, savedAt: Date.now(), data: {} }), JSON.stringify({ version: 1, savedAt: Date.now() - 8 * 86400000, data: {} }), JSON.stringify({ version: 1, savedAt: Date.now() + 1000, data: {} })]) { map.set('k', raw); expect(readDialogDraft('k', storage)).toBeNull(); }
});
it('reports storage failure and oversized drafts instead of claiming success', () => {
  const failing = { setItem: () => { throw new Error('quota'); } } as unknown as Storage;
  expect(writeDialogDraft('k', {}, failing)).toBe(false); expect(writeDialogDraft('k', { text: 'x'.repeat(200_001) }, window.sessionStorage)).toBe(false);
});
