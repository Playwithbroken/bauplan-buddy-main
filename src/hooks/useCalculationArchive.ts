import { useEffect, useRef, useState } from 'react';
import { archiveAccountKey, authorizeCalculationArchive, calculationArchiveError, chooseCalculationArchiveDestination,
  downloadCalculationArchive, prepareCalculationArchive, readCalculationArchiveDestination, removeCalculationArchiveDestination,
  saveCalculationArchive, supportsArchiveFolder, type ArchiveDestination } from '@/services/quoteCalculationArchive';

export function useCalculationArchive(organizationId?: string, userId?: string) {
  const key = archiveAccountKey(organizationId, userId);
  const [destination, setDestination] = useState<ArchiveDestination | null>(null);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean; desktopPath?: string }>();
  const active = useRef<AbortController | null>(null);
  const scope = useRef(key);
  scope.current = key;
  useEffect(() => {
    let open = true;
    setDestination(null);
    setFeedback(undefined);
    if (key) void readCalculationArchiveDestination(key).then(folder => { if (open) setDestination(folder); }, () => undefined);
    return () => { open = false; active.current?.abort(); active.current = null; };
  }, [key]);

  async function run(action: (signal: AbortSignal) => Promise<void>) {
    if (active.current || !key) return;
    const request = new AbortController();
    active.current = request;
    setPending(true); setFeedback(undefined);
    try { await action(request.signal); }
    catch (error) {
      const message = calculationArchiveError(error);
      if (message && !request.signal.aborted && scope.current === key) setFeedback({ text: message, error: true });
    } finally {
      if (active.current === request) { active.current = null; setPending(false); }
    }
  }

  const choose = () => run(async signal => {
    const folder = await chooseCalculationArchiveDestination(key!);
    if (folder && !signal.aborted && scope.current === key) setDestination(folder);
  });
  const clear = () => run(async signal => {
    await removeCalculationArchiveDestination(key!);
    if (!signal.aborted && scope.current === key) setDestination(null);
  });
  const archive = (quoteId: string, mode: 'automatic' | 'folder' | 'download') => run(async signal => {
    if (!organizationId) return;
    const selected = mode === 'automatic' ? await readCalculationArchiveDestination(key!) : destination;
    if (mode !== 'download' && !selected) return;
    if (mode === 'folder' && selected) await authorizeCalculationArchive(selected);
    if (signal.aborted) return;
    const prepared = await prepareCalculationArchive(organizationId, quoteId, signal);
    if (mode === 'download') {
      await downloadCalculationArchive(prepared, signal);
      if (!signal.aborted) setFeedback({ text: 'ZIP mit der Jahres- und Projektstruktur wurde heruntergeladen.' });
      return;
    }
    const result = await saveCalculationArchive(selected!, prepared, signal);
    if (!signal.aborted) setFeedback({ text: `Abgelegt unter ${result.path}`, desktopPath: result.desktopPath });
  });
  return { destination, pending, feedback, choose, clear, archive, supported: supportsArchiveFolder() };
}

