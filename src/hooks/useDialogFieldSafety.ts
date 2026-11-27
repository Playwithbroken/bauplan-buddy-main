import * as React from 'react';
import { useDialogAccount } from '@/contexts/DialogAccountContext';
import { useDialogSafety } from '@/components/ui/dialog-safety';
import { captureDialogFields, dialogDraftKey, readDialogDraft, restoreDialogFields, writeDialogDraft, type DialogFieldSnapshot } from '@/domain/dialogDraftFields';

/** Same-tab recovery only: never a business save, approval, cross-device sync or backup. */
export function useDialogFieldSafety(container: React.RefObject<HTMLElement>, mounted: boolean, autosave: boolean, key?: string) {
  const { organizationId, userId } = useDialogAccount();
  const scopedKey = autosave ? dialogDraftKey(organizationId, userId, key) : null;
  const { setDirty, registerClear } = useDialogSafety();
  const [available, setAvailable] = React.useState<DialogFieldSnapshot | null>(null);
  const [status, setStatus] = React.useState<'saved' | 'failed' | 'restored' | null>(null);
  const captureRef = React.useRef<(() => void) | null>(null);
  // Commit-time capture includes custom buttons adding/removing controlled rows.
  React.useLayoutEffect(() => { captureRef.current?.(); });
  React.useEffect(() => {
    if (!mounted || !container.current) return;
    const element = container.current;
    let disposed = false;
    const baseline = JSON.stringify(captureDialogFields(element, false));
    let previous = baseline;
    setStatus(null); setAvailable(null); setDirty(false);
    let storage: Storage | null = null;
    try { storage = window.sessionStorage; } catch { /* disabled browser storage */ }
    if (scopedKey) { if (storage) setAvailable(readDialogDraft<DialogFieldSnapshot>(scopedKey, storage)); else setStatus('failed'); }
    const capture = () => {
      if (disposed) return;
      const current = JSON.stringify(captureDialogFields(element, false));
      if (current === previous) return;
      previous = current;
      const dirty = current !== baseline;
      setDirty(dirty);
      if (scopedKey && dirty) {
        const fields = captureDialogFields(element);
        if (Object.keys(fields).length) setStatus(storage && writeDialogDraft(scopedKey, fields, storage) ? 'saved' : 'failed');
      } else if (scopedKey && !dirty) {
        try { window.sessionStorage.removeItem(scopedKey); setAvailable(null); setStatus(null); } catch { setStatus('failed'); }
      }
    };
    captureRef.current = capture;
    const changed = () => { capture(); };
    element.addEventListener('input', changed, true);
    element.addEventListener('change', changed, true);
    element.addEventListener('click', changed);
    const clear = () => { if (scopedKey) { try { window.sessionStorage.removeItem(scopedKey); } catch { /* existing inputs remain */ } } setAvailable(null); setStatus(null); };
    const unregister = registerClear(clear);
    return () => {
      disposed = true; captureRef.current = null; unregister();
      element.removeEventListener('input', changed, true); element.removeEventListener('change', changed, true); element.removeEventListener('click', changed);
    };
  }, [container, mounted, scopedKey, setDirty, registerClear]);
  const restore = () => { if (available && container.current) { restoreDialogFields(container.current, available); setAvailable(null); setStatus('restored'); setDirty(true); } };
  const discard = () => { if (scopedKey) { try { window.sessionStorage.removeItem(scopedKey); setAvailable(null); setStatus(null); } catch { setStatus('failed'); } } };
  return { available, status, restore, discard };
}
