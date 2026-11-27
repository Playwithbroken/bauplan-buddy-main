import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { formatReportCents, formatReportMoney } from '@/domain/reportMoney';
import { ApiError } from '@/services/apiClient';
import { purchasePositionCents as cents, savePurchasePositions, type PositionPurchaseEntry,
  type PurchasePositionReport } from '@/services/api/projectPurchasePositions.api';

export function PurchaseOfferComparison({ report, open, onOpenChange, onReview }: {
  report: PurchasePositionReport; open: boolean; onOpenChange: (open: boolean) => void;
  onReview: (position: PurchasePositionReport['positions'][number]) => void;
}) {
  return <section aria-label="Einkaufskosten je Angebotsposition" className="space-y-2 rounded-lg border p-3 text-sm [overflow-wrap:anywhere]">
    <h4 className="text-base font-semibold">Einkaufskosten je Angebotsposition</h4>
    <p className="text-muted-foreground">Angebot {report.quoteNumber} · Ohne Angebotsposition {formatReportMoney(report.unassignedNet)}</p>
    <details open={open} onToggle={event => onOpenChange(event.currentTarget.open)}>
      <summary className="w-fit cursor-pointer font-medium">Positionen ansehen ({report.positions.length})</summary>
      {open && <>
        <p className="mt-2 text-muted-foreground">Der Sollansatz umfasst Material, Geräte und Fremdleistungen vor Zuschlägen. Die Istbeträge zeigen zugeordnete Anteile aus freigegebenen EUR-Rechnungen mit Originaldatei.</p>
        <ul className="mt-2 grid gap-2 dialog-sm:grid-cols-2">{report.positions.map(position => <li key={position.positionId} className="min-w-0 space-y-1 rounded-md border p-3">
          <p className="font-medium">Position {position.position} · {position.title}</p>
          <dl className="space-y-1 text-muted-foreground">
            <div className="flex flex-wrap justify-between gap-x-2"><dt>Sollansatz netto</dt><dd>{position.plannedNet === null ? 'Keine Kalkulationsgrundlage' : formatReportMoney(position.plannedNet)}</dd></div>
            <div className="flex flex-wrap justify-between gap-x-2"><dt>Zugeordnete Istkosten</dt><dd>{position.actualNet === '0.00' ? 'Keine Beleganteile zugeordnet' : formatReportMoney(position.actualNet)}</dd></div>
          </dl>
          {report.canLearn && <Button type="button" size="sm" variant="link" className="h-auto min-h-9 whitespace-normal px-0"
            onClick={() => onReview(position)}>Materialwert prüfen</Button>}
        </li>)}</ul>
      </>}
    </details>
  </section>;
}

type Props = { projectId: string; description: string; entry: PositionPurchaseEntry; positions: PurchasePositionReport['positions'];
  onClose: () => void; onSaved: () => void; onRefresh: () => void };
const editedAmounts = (net: string) => net.replace('.', ',');
function normalizeAmount(input: string) {
  const match = /^(0|[1-9]\d{0,15})(?:[,.](\d{1,2}))?$/.exec(input.trim());
  if (!match) return null;
  const amount = `${match[1]}.${(match[2] ?? '').padEnd(2, '0')}`;
  return amount === '0.00' ? null : amount;
}

export function PurchaseOfferEditor({ projectId, description, entry, positions, onClose, onSaved, onRefresh }: Props) {
  const [rows, setRows] = useState(() => entry.splits.map(split => ({ positionId: split.positionId, amount: editedAmounts(split.net) })));
  const [selected, setSelected] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<'conflict' | 'other' | null>(null);
  const request = useRef<AbortController | null>(null);
  const formId = useId();
  useEffect(() => () => request.current?.abort(), []);

  const available = positions.filter(position => !rows.some(row => row.positionId === position.positionId));
  const names = new Map(positions.map(position => [position.positionId, `Position ${position.position} · ${position.title}`]));
  const splits = rows.flatMap(row => {
    const net = normalizeAmount(row.amount);
    return net ? [{ positionId: row.positionId, net }] : [];
  });
  const residual = cents(entry.amount) - splits.reduce((sum, split) => sum + cents(split.net), 0n);
  const changed = rows.length !== entry.splits.length || rows.some(row => !entry.splits.some(split =>
    split.positionId === row.positionId && editedAmounts(split.net) === row.amount));
  const editable = !busy && failure !== 'conflict';
  const canSave = editable && residual >= 0n && splits.length === rows.length && reason.trim().length >= 5 && (changed || entry.needsReview);

  async function submit() {
    if (!canSave || request.current) return;
    const controller = new AbortController(); request.current = controller;
    setBusy(true); setFailure(null);
    try {
      await savePurchasePositions(projectId, {
        entryId: entry.entryId, basis: entry.basis, expectedVersion: entry.version, reason: reason.trim(), splits,
      }, { signal: controller.signal });
      if (!controller.signal.aborted) onSaved();
    } catch (error) {
      if (!controller.signal.aborted) setFailure(error instanceof ApiError && error.statusCode === 409 ? 'conflict' : 'other');
    } finally { request.current = null; if (!controller.signal.aborted) setBusy(false); }
  }

  return <DocumentDialog open busy={busy} dirty={changed || reason.trim().length > 0}
    title="Beleganteil auf Angebotspositionen verteilen" description={description}
    onOpenChange={open => { if (!open && !busy) onClose(); }} cancelLabel="Schließen"
    footer={<Button type="submit" form={formId} disabled={!canSave}>Zuordnung speichern</Button>}>
    <form id={formId} className="min-w-0 space-y-3 text-sm [overflow-wrap:anywhere]" onSubmit={event => { event.preventDefault(); void submit(); }}>
      <dl className="space-y-2 rounded-md border p-3">
        <div className="flex flex-wrap justify-between gap-2"><dt>Verfügbarer Beleganteil</dt><dd className="font-semibold">{formatReportMoney(entry.amount)}</dd></div>
        <div className="flex flex-wrap justify-between gap-2"><dt>{residual < 0n ? 'Zu viel verteilt' : 'Ohne Angebotsposition'}</dt>
          <dd className="font-semibold">{formatReportCents(residual < 0n ? -residual : residual)}</dd></div>
      </dl>
      {entry.needsReview && <p role="status">Der Belegstand hat sich geändert. Bitte verteile den aktuellen Betrag erneut.</p>}
      {failure && <div role="alert" className="space-y-2">
        <p>{failure === 'conflict' ? 'Der Beleg oder seine Zuordnung hat sich geändert.' : 'Das Speichern wurde nicht bestätigt. Bitte prüfe Beträge und Verbindung.'}</p>
        {failure === 'conflict' && <Button type="button" variant="outline" onClick={onRefresh}>Eingaben verwerfen und neu laden</Button>}
      </div>}
      <fieldset disabled={!editable} className="min-w-0 space-y-3">
        {rows.map(row => <div key={row.positionId} className="flex flex-wrap items-end gap-2">
          <label className="min-w-0 flex-1 basis-44 space-y-1">{names.get(row.positionId)} · EUR netto
            <Input inputMode="decimal" maxLength={19} value={row.amount}
              onChange={event => setRows(current => current.map(item => item.positionId === row.positionId ? { ...item, amount: event.target.value } : item))} />
          </label>
          <Button type="button" variant="ghost" aria-label={`${names.get(row.positionId)} entfernen`}
            onClick={() => setRows(current => current.filter(item => item.positionId !== row.positionId))}>Entfernen</Button>
        </div>)}
        {available.length > 0 && rows.length < 50 && <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-0 flex-1 basis-44 space-y-1">Angebotsposition
            <select className="h-10 w-full min-w-0 rounded-md border bg-background px-2" value={selected} onChange={event => setSelected(event.target.value)}>
              <option value="">Position auswählen</option>
              {available.map(position => <option key={position.positionId} value={position.positionId}>{names.get(position.positionId)}</option>)}
            </select>
          </label>
          <Button type="button" variant="outline" disabled={!selected} onClick={() => {
            const amount = residual > 0n ? `${residual / 100n},${String(residual % 100n).padStart(2, '0')}` : '';
            setRows(current => [...current, { positionId: selected, amount }]);
            setSelected('');
          }}>Hinzufügen</Button>
        </div>}
        {(rows.length > 0 || changed || entry.needsReview) && <label className="block space-y-1">Begründung
          <Input maxLength={500} value={reason} onChange={event => setReason(event.target.value)} />
        </label>}
      </fieldset>
    </form>
  </DocumentDialog>;
}
