import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { DocumentLetterhead } from '@/domain/documentTemplates';
import { useDialogAccount } from '@/contexts/DialogAccountContext';

type Props = { value?: DocumentLetterhead; onChange: (next: DocumentLetterhead | undefined) => void; disabled?: boolean; scopeKey?: string; onBusyChange?: (busy: boolean) => void };
export default function LetterheadPicker(props: Props) {
  const account = useDialogAccount();
  return <Picker key={JSON.stringify([account.organizationId, account.userId, props.scopeKey, Boolean(props.disabled)])} {...props} />;
}

function Picker({ value, onChange, disabled = false, onBusyChange }: Props) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const generation = useRef(0); const pending = useRef(false); const callback = useRef(onChange); callback.current = onChange;
  const busyCallback = useRef(onBusyChange); busyCallback.current = onBusyChange; const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => () => { generation.current++; if (pending.current) { pending.current = false; busyCallback.current?.(false); } }, []);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);
  const run = async (load: () => Promise<DocumentLetterhead>) => {
    if (disabled || pending.current) return;
    const started = ++generation.current; pending.current = true; setBusy(true); setError(''); busyCallback.current?.(true);
    try { const next = await load(); if (started === generation.current) callback.current(next); }
    catch (reason) { if (started === generation.current) setError(reason instanceof Error ? reason.message : 'Briefpapier konnte nicht geladen werden.'); }
    finally { if (started === generation.current) { pending.current = false; setBusy(false); busyCallback.current?.(false); } }
  };
  return <fieldset disabled={disabled || busy} className="min-w-0 space-y-3 rounded-md border p-3 [overflow-wrap:anywhere] [&_button]:h-auto [&_button]:min-h-11 [&_button]:whitespace-normal">
    <legend className="px-1 text-sm font-medium">Briefpapier im PDF</legend>
    <p className="text-sm text-muted-foreground">Logo und Firmenfuß werden auf jeder PDF-Seite eingebettet. Bitte ein leeres Briefpapier ohne Empfänger oder Beleginhalt verwenden.</p>
    <Button type="button" variant="outline" onClick={() => void run(async () => (await import('@/domain/letterheadImport')).loadHoefelmeyerLetterhead())}>Briefpapier MB Höfelmeyer übernehmen</Button>
    <label className="block space-y-1 text-sm"><span>Eigenes Briefpapier laden (PDF, PNG, JPG)</span><Input aria-label="Eigenes Briefpapier laden" type="file" accept="application/pdf,image/png,image/jpeg" onChange={event => {
      const file = event.target.files?.[0]; event.target.value = '';
      if (file) void run(async () => (await import('@/domain/letterheadImport')).importLetterhead(file));
    }} /></label>
    {busy ? <p role="status" className="text-sm">Briefpapier wird vorbereitet…</p> : null}
    {value ? <><p className="text-sm">Aktiv: {value.name}</p><img src={value.dataUrl} alt="Vorschau des eingebetteten Briefpapiers" className="max-h-80 max-w-full border bg-white object-contain" /><Button type="button" variant="outline" onClick={() => onChange(undefined)}>Briefpapier entfernen</Button></> : null}
    {error ? <p role="alert" ref={errorRef} tabIndex={-1} className="text-sm text-destructive">{error}</p> : null}
  </fieldset>;
}
