import { useEffect, useRef, useState } from 'react';
import { useDialogAccount } from '@/contexts/DialogAccountContext';
import { deviceDraftMaxAgeDays, dialogDraftKey, parseDialogDraft, readDialogDraft, serializeDialogDraft, writeDialogDraft } from '@/domain/dialogDraftFields';
import { updateDraftGuard } from '@/services/updateDraftGuard';

type StorageMode = 'session' | 'device';

/** Owners of rows, custom selectors etc. must persist their typed state, not DOM indexes. */
export function useScopedFormDraft<T extends object>(name: string, open: boolean, value: T, restoreValue: (value: unknown) => boolean, maxLength?: number, mode: StorageMode = 'session') {
  const { organizationId, userId } = useDialogAccount();
  const key = dialogDraftKey(organizationId, userId, `form:${name}`);
  const serialized = JSON.stringify(value);
  const baseline = useRef(serialized);
  const last = useRef(serialized);
  const restoring = useRef(false);
  const deviceVersion = useRef<string | null>(null);
  const pendingChoice = useRef(false);
  const [available, setAvailable] = useState<unknown>(null);
  const [storedIn, setStoredIn] = useState<StorageMode>('session');
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState<'saved' | 'failed' | 'restored' | null>(null);
  useEffect(() => {
    baseline.current = serialized; last.current = serialized; setDirty(false); setStatus(null); setAvailable(null);
    pendingChoice.current = false; deviceVersion.current = null; setStoredIn('session');
    if (open && key) {
      try {
        const session = readDialogDraft<T>(key, window.sessionStorage, maxLength);
        const savedOnDevice = mode === 'device' ? readDeviceDraft<T>(key, maxLength) : null;
        // A tab with an independent session backup must not claim another tab's device copy.
        if (!session && savedOnDevice) {
          deviceVersion.current = savedOnDevice.raw;
          setStoredIn('device');
        }
        const saved = session ?? savedOnDevice?.data ?? null;
        pendingChoice.current = mode === 'device' && !!saved;
        setAvailable(saved);
        // Reopening the same unsaved in-memory form still needs close protection.
        if (saved && JSON.stringify(saved) === serialized) setDirty(true);
      } catch { setStatus('failed'); }
    }
    // The current value is intentionally a baseline only when a new scope opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, open, maxLength, mode]);

  function removeCurrentDraft() {
    if (!key) return;
    try { window.sessionStorage.removeItem(key); }
    finally {
      if (mode === 'device' && deviceVersion.current !== null) {
        const storage = window.localStorage;
        if (storage.getItem(key) === deviceVersion.current) storage.removeItem(key);
        deviceVersion.current = null;
      }
    }
  }

  useEffect(() => {
    if (!open || pendingChoice.current || last.current === serialized) return;
    last.current = serialized;
    const changed = baseline.current !== serialized;
    setDirty(changed);
    if (key && changed) {
      const deviceWrite = mode === 'device' ? writeDeviceDraft(key, value, deviceVersion.current, maxLength) : null;
      if (deviceWrite) {
        deviceVersion.current = deviceWrite;
        setStoredIn('device');
        setStatus(restoring.current ? 'restored' : 'saved');
        try { window.sessionStorage.removeItem(key); } catch { /* The device copy is already saved. */ }
      } else {
        setStoredIn('session');
        try { setStatus(writeDialogDraft(key, value, window.sessionStorage, maxLength) ? restoring.current ? 'restored' : 'saved' : 'failed'); } catch { setStatus('failed'); }
      }
    } else if (key && !changed) {
      try { removeCurrentDraft(); setAvailable(null); setStatus(null); } catch { setStatus('failed'); }
    }
    restoring.current = false;
    // The current storage snapshot is read synchronously only when a value changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, open, serialized, value, maxLength, mode]);
  // Inline forms stay mounted after a successful save/reset. Their next state must
  // become the baseline, otherwise that reset would immediately recreate a draft.
  const clear = (nextValue?: T) => {
    const nextSerialized = nextValue === undefined ? serialized : JSON.stringify(nextValue);
    baseline.current = nextSerialized; last.current = nextSerialized; restoring.current = false; pendingChoice.current = false; setDirty(false);
    try { removeCurrentDraft(); setAvailable(null); setStatus(null); }
    catch { setStatus('failed'); }
  };
  const restore = () => {
    if (!available || !restoreValue(available)) { setStatus('failed'); return; }
    pendingChoice.current = false;
    restoring.current = true; setAvailable(null); setDirty(true); setStatus('restored');
  };
  const discard = () => { try { removeCurrentDraft(); pendingChoice.current = false; setAvailable(null); setStatus(null); } catch { setStatus('failed'); } };

  useEffect(() => {
    const guardId = key ?? `form:${name}`;
    if (open && dirty && status) {
      updateDraftGuard.reportDraft({
        id: guardId,
        label: name,
        status,
        storageMode: storedIn,
      });
    } else {
      updateDraftGuard.clearDraft(guardId);
    }
    return () => {
      updateDraftGuard.clearDraft(guardId);
    };
  }, [key, name, open, dirty, status, storedIn]);

  return { available, status, dirty, restore, clear, discard, storedIn, mode };
}

function readDeviceDraft<T>(key: string, maxLength?: number) {
  try {
    const storage = window.localStorage;
    const raw = storage.getItem(key);
    const data = parseDialogDraft<T>(raw, maxLength, deviceDraftMaxAgeDays);
    if (raw !== null && data) return { raw, data };
    if (raw !== null && storage.getItem(key) === raw) storage.removeItem(key);
  } catch { /* Device storage may be unavailable in the current profile. */ }
  return null;
}

function writeDeviceDraft(key: string, data: unknown, version: string | null, maxLength?: number) {
  try {
    const next = serializeDialogDraft(data, maxLength);
    const storage = window.localStorage;
    if (!next || storage.getItem(key) !== version) return null;
    storage.setItem(key, next);
    return next;
  } catch { return null; }
}
