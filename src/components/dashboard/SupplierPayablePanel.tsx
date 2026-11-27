import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { formatReportMoney } from '@/domain/reportMoney';
import { confirmSupplierPayable, type ManagementDocument, type SupplierPayableConfirmation } from '@/services/api/managementReportApi';
import { ApiError } from '@/services/apiClient';

function parseAmount(value: string) {
  const parts = /^(0|[1-9]\d{0,15})(?:[,.](\d{1,2}))?$/.exec(value.trim());
  if (!parts) return null;
  const amount = `${parts[1]}.${(parts[2] ?? '').padEnd(2, '0')}`;
  return amount === '0.00' ? null : amount;
}

export function SupplierPayablePanel({ document, signal, onConfirmed, onReload }: {
  document: ManagementDocument; signal?: AbortSignal; onConfirmed?: (value: SupplierPayableConfirmation) => void; onReload: () => void;
}) {
  const current = document.payableConfirmation;
  const sourceHash = document.original?.sha256;
  const canEdit = document.canConfirmPayable && sourceHash && signal && onConfirmed;
  const [editing, setEditing] = useState(false);
  const [input, setInput] = useState('');
  const [reason, setReason] = useState('');
  const [checked, setChecked] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [conflict, setConflict] = useState(false);
  const running = useRef(false);
  const amount = parseAmount(input);
  const note = reason.trim();
  const valid = amount && amount !== current?.amount && (!current || note.length >= 5);

  const save = async () => {
    if (!canEdit || !checked || !valid || !amount || conflict || running.current) return;
    running.current = true;
    setPending(true); setMessage('');
    try {
      const confirmed = await confirmSupplierPayable(document.organizationId, document.id, {
        amount, originalSha256: sourceHash, expectedRevision: current?.revision ?? 0, ...(current ? { reason: note } : {}),
      }, signal);
      if (signal.aborted) return;
      setEditing(false); setInput(''); setReason(''); setChecked(false);
      onConfirmed(confirmed);
    } catch (error) {
      if (signal.aborted) return;
      if (error instanceof ApiError && error.statusCode === 409) {
        setConflict(true); setMessage('Der aktuelle Belegstand lässt diese Bestätigung nicht zu. Lade den Beleg neu.');
      } else if (error instanceof ApiError && error.statusCode === 403) {
        setMessage('Die Berechtigung zum Bestätigen des Zahlbetrags fehlt.');
      } else {
        setMessage('Der Speicherstand ist unklar. Du kannst dieselbe Bestätigung erneut senden oder den Belegstand neu laden.');
      }
    } finally {
      running.current = false;
      if (!signal.aborted) setPending(false);
    }
  };

  return <section className="space-y-3 rounded-lg border p-4" aria-label="Zahlbetrag laut Original">
    <h3 className="text-base font-semibold">Zahlbetrag laut Original</h3>
    {current ? <>
      <p className="break-words font-semibold tabular-nums" role="status">Bestätigt · {formatReportMoney(current.amount)}</p>
      <p className="text-sm text-muted-foreground">Stand {current.revision} · {new Date(current.confirmedAt).toLocaleString('de-DE')}</p>
      {current.reason && <p className="break-words text-sm">Letzte Korrektur · {current.reason}</p>}
    </> : <p className="text-sm text-muted-foreground">Bisher nicht bestätigt.</p>}
    {canEdit && !editing && <Button type="button" variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" onClick={() => setEditing(true)}>{current ? 'Zahlbetrag korrigieren' : 'Zahlbetrag erfassen'}</Button>}
    {canEdit && editing && <form className="space-y-3" onSubmit={event => { event.preventDefault(); void save(); }}>
      <p className="text-sm text-muted-foreground">Übernimm den ausgewiesenen Zahlbetrag aus der Originaldatei. Die Bestätigung löst keine Zahlung aus.</p>
      <fieldset disabled={pending || conflict} className="space-y-3">
        <label className="block space-y-2 text-sm">Zahlbetrag in EUR<Input inputMode="decimal" maxLength={19} placeholder="119,00" value={input} onChange={event => { setInput(event.target.value); setChecked(false); }} /></label>
        {current && <label className="block space-y-2 text-sm">Grund der Korrektur<Input maxLength={500} value={reason} onChange={event => { setReason(event.target.value); setChecked(false); }} /></label>}
        <label className="flex items-start gap-2 text-sm"><Checkbox className="mt-0.5 shrink-0" checked={checked} onCheckedChange={value => setChecked(value === true)} />Ich habe den Zahlbetrag im Original geprüft.</label>
      </fieldset>
      <Button type="submit" disabled={!checked || !valid || pending || conflict} className="h-auto min-h-11 max-w-full whitespace-normal">{pending ? 'Bestätigung wird gespeichert…' : 'Zahlbetrag bestätigen'}</Button>
      {message && <div className="space-y-2"><p role="alert" className="text-sm text-destructive">{message}</p><Button type="button" variant="outline" onClick={onReload}>Belegstand neu laden</Button></div>}
    </form>}
  </section>;
}
