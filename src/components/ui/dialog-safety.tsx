import * as React from 'react';
import { Button } from './button';

type Safety = { setDirty: (dirty: boolean) => void; requestClose: (close?: () => void) => void; markSaved: () => void; registerClear: (clear: () => void) => () => void };
const DialogSafetyContext = React.createContext<Safety>({ setDirty: () => undefined, requestClose: close => close?.(), markSaved: () => undefined, registerClear: () => () => undefined });
export const useDialogSafety = () => React.useContext(DialogSafetyContext);

/** Footer cancel actions must use the same guard as X and Escape. */
export function DialogCancelButton({ onCancel, ...props }: Omit<React.ComponentProps<typeof Button>, 'onClick'> & { onCancel?: () => void }) {
  const { requestClose } = useDialogSafety();
  return <Button type="button" {...props} onClick={event => { event.preventDefault(); requestClose(onCancel); }} />;
}

export function DialogSafetyProvider({ children, onOpenChange, dirty, busy = false, confirmClose = true, open }: {
  children: (change: (open: boolean) => void) => React.ReactNode;
  onOpenChange?: (open: boolean) => void; dirty?: boolean; busy?: boolean; confirmClose?: boolean; open?: boolean;
}) {
  const changed = React.useRef(false);
  const clears = React.useRef(new Set<() => void>());
  const [stateDirty, setStateDirty] = React.useState(false);
  const setDirty = React.useCallback((next: boolean) => { if (changed.current === next) return; changed.current = next; setStateDirty(next); }, []);
  React.useEffect(() => { if (open === false) setDirty(false); }, [open, setDirty]);
  const isDirty = open !== false && (dirty ?? stateDirty);
  React.useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);
  const requestClose = React.useCallback((close?: () => void) => {
    if (busy) return;
    if (confirmClose && (dirty ?? changed.current) && !window.confirm('Es gibt ungespeicherte Eingaben. Möchten Sie das Fenster wirklich schließen?\nEin verfügbarer Zwischenentwurf bleibt erhalten; noch nicht gesicherte Inhalte können verloren gehen.')) return;
    if (close) close(); else onOpenChange?.(false);
  }, [busy, confirmClose, dirty, onOpenChange]);
  const markSaved = React.useCallback(() => { setDirty(false); clears.current.forEach(clear => clear()); }, [setDirty]);
  const registerClear = React.useCallback((clear: () => void) => { clears.current.add(clear); return () => { clears.current.delete(clear); }; }, []);
  const change = React.useCallback((next: boolean) => { if (next) { setDirty(false); onOpenChange?.(true); } else requestClose(); }, [onOpenChange, requestClose, setDirty]);
  return <DialogSafetyContext.Provider value={{ setDirty, requestClose, markSaved, registerClear }}>{children(change)}</DialogSafetyContext.Provider>;
}
