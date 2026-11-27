import { Input } from '@/components/ui/input';
import type { SameDayAdvanceEvidence } from '../../../backend/common/src/sameDayAdvanceEvidence';

export const emptySameDayAdvanceEvidence: SameDayAdvanceEvidence = { latestReceiptTime: '', completionTime: '', reference: '' };

export function SameDayAdvanceEvidenceFields({ evidence, onChange }: { evidence: SameDayAdvanceEvidence; onChange: (value: SameDayAdvanceEvidence) => void }) {
  return <fieldset className="min-w-0 space-y-3 rounded-md border p-3 text-sm">
    <legend className="px-1 font-medium">Zahlung am Leistungstag</legend>
    <p className="text-muted-foreground">Bei mehreren Zahlungen zählt die Uhrzeit des letzten Eingangs an diesem Tag. Gib beide Uhrzeiten in deutscher Ortszeit an.</p>
    <div className="grid min-w-0 gap-3 dialog-sm:grid-cols-2">
      <label className="space-y-2">Letzter Zahlungseingang<Input type="time" value={evidence.latestReceiptTime} onChange={event => onChange({ ...evidence, latestReceiptTime: event.target.value })} /></label>
      <label className="space-y-2">Leistung ausgeführt um<Input type="time" value={evidence.completionTime} onChange={event => onChange({ ...evidence, completionTime: event.target.value })} /></label>
    </div>
    <label className="block min-w-0 space-y-2">Nachweis zu Zahlung und Leistung<Input maxLength={300} placeholder="z. B. Kontoauszug 42, Abnahmeprotokoll 17" value={evidence.reference} onChange={event => onChange({ ...evidence, reference: event.target.value })} /></label>
  </fieldset>;
}
