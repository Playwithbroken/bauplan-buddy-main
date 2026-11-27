import { useEffect, useRef, useState } from 'react';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getLaborExperience, changeLaborExperience } from '@/services/api/laborExperience.api';
import { getMaterialExperience, changeMaterialExperience } from '@/services/api/materialExperience.api';
import { formatReportMoney } from '@/domain/reportMoney';

type Props = { projectId: string; organizationId: string; positionId: string; title: string; onClose: () => void; kind?: 'labor' | 'material' };
const labels = { NONE: 'Freigabe ausstehend', APPROVED: 'Für Kalkulationen freigegeben', REVOKED: 'Freigabe zurückgezogen', STALE: 'Buchungsstand geändert · erneute Prüfung nötig' };
export function PositionExperienceReviewDialog({ projectId, organizationId, positionId, title, onClose, kind = 'labor' }: Props) {
  const material = kind === 'material';
  const [data, setData] = useState<Awaited<ReturnType<typeof getLaborExperience> | ReturnType<typeof getMaterialExperience>> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [reason, setReason] = useState('');
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const write = useRef<AbortController | null>(null);
  useEffect(() => {
    const request = new AbortController();
    const load = material ? getMaterialExperience : getLaborExperience;
    void load(projectId, organizationId, positionId, { signal: request.signal }).then(
      result => { if (!request.signal.aborted) setData(result); },
      () => { if (!request.signal.aborted) setError(true); },
    );
    return () => { request.abort(); write.current?.abort(); };
  }, [projectId, organizationId, positionId, material, attempt]);
  function reload() { setError(false); setData(null); setChecked(false); setReason(''); setAttempt(value => value + 1); }
  const candidate = data?.candidate;
  async function save(action: 'APPROVE' | 'REVOKE') {
    if (!data || write.current || reason.trim().length < 5 || (action === 'APPROVE' && (!candidate || !checked))) return;
    const request = new AbortController(); write.current = request;
    setBusy(true); setError(false);
    try {
      const base = { expectedVersion: data.version, reason: reason.trim() };
      if (material) {
        await changeMaterialExperience(projectId, positionId, action === 'APPROVE' && candidate ?
          { ...base, action, materialConfirmed: true, fingerprint: candidate.fingerprint } : { ...base, action: 'REVOKE' }, { signal: request.signal });
      } else {
        await changeLaborExperience(projectId, positionId, action === 'APPROVE' && candidate ?
          { ...base, action, quantityConfirmed: true, fingerprint: candidate.fingerprint } : { ...base, action: 'REVOKE' }, { signal: request.signal });
      }
      if (!request.signal.aborted) reload();
    } catch { if (!request.signal.aborted) setError(true); }
    finally { write.current = null; if (!request.signal.aborted) setBusy(false); }
  }
  const revocable = data?.state === 'APPROVED' || data?.state === 'STALE';
  return <DocumentDialog open width="max-w-xl" title={material ? 'Materialkosten als Erfahrungswert freigeben' : 'Arbeitszeit als Erfahrungswert freigeben'} description={title} busy={busy}
    dirty={!!reason.trim() || checked} onOpenChange={open => { if (!open && !busy) onClose(); }} cancelLabel="Schließen" footer={null}>
    <div className="space-y-3 text-sm [overflow-wrap:anywhere]">
      {error && <div role="alert" className="space-y-2"><p>Der aktuelle Stand konnte nicht bestätigt werden. Lade den Nachweis erneut.</p>
        <Button type="button" variant="outline" onClick={reload}>Stand neu laden</Button></div>}
      {!data && !error && <p role="status">Nachweis wird geladen …</p>}
      {data && <p role="status" className="font-semibold">{labels[data.state]}</p>}
      {candidate ? <div className="rounded-md border p-3">
        <p>{candidate.projectNumber} · {candidate.quoteNumber} · Position {candidate.position}</p>
        {'materialPerUnit' in candidate ? <>
          <p>{candidate.quantity.replace('.', ',')} {candidate.unit} · {formatReportMoney(candidate.materialNet)} aus {candidate.evidenceCount} Rechnungsanteilen</p>
          <p className="font-semibold">{candidate.materialPerUnit.replace('.', ',')} € je {candidate.unit}</p>
          <p>Enthalten sind zugeordnete Einkaufspositionen. Separat berechnete Fracht, Rüsten und Beschichtung bleiben getrennt.</p>
        </> : <>
          <p>{candidate.quantity.replace('.', ',')} {candidate.unit} · {candidate.bookedMinutes} Minuten aus {candidate.bookingCount} freigegebenen Buchungen</p>
          <p className="font-semibold">{candidate.hoursPerUnit.replace('.', ',')} h je {candidate.unit}</p>
        </>}
      </div> : data && <p>{material ? 'Für diese Position liegen keine belegten Materialkosten je Einheit vor.' : 'Für diese Position liegt aktuell keine belegte Arbeitszeit je Einheit vor.'}</p>}
      {data && (candidate || revocable) && <fieldset disabled={busy || error} className="space-y-3">
        {candidate && data.state !== 'APPROVED' && <label className="flex items-start gap-2"><input type="checkbox" className="mt-1 size-4 shrink-0"
          checked={checked} onChange={event => setChecked(event.target.checked)} />
          {material ? 'Ausgeführte Menge und Einheit stimmen. Die zugeordneten Positionen enthalten die vollständigen Materialkosten für diese Leistung.'
            : 'Ausgeführte Menge, Einheit und Umfang stimmen mit der Angebotsposition überein. Alle zugehörigen Zeiten sind erfasst und freigegeben.'}
        </label>}
        <label className="block space-y-1">Begründung<Input value={reason} maxLength={500} onChange={event => setReason(event.target.value)} /></label>
        <div className="flex flex-wrap gap-2">
          {candidate && data.state !== 'APPROVED' && <Button disabled={!checked || reason.trim().length < 5} onClick={() => void save('APPROVE')}>Erfahrungswert freigeben</Button>}
          {revocable && <Button variant="outline" disabled={reason.trim().length < 5} onClick={() => void save('REVOKE')}>Freigabe zurückziehen</Button>}
        </div>
      </fieldset>}
    </div>
  </DocumentDialog>;
}
