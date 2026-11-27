import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { fieldServiceApi, type PositionTemplateRecord } from '@/services/api/fieldServiceApi';
import { Button } from '@/components/ui/button';

export function CompanyPositionPicker({ onSelect }: { onSelect: (template: PositionTemplateRecord) => void }) {
  const { user } = useAuth();
  const identity = `${user?.organizationId}:${user?.id}:${user?.role}`;
  const identityRef = useRef(identity); identityRef.current = identity;
  const sequence = useRef(0);
  const [entries, setEntries] = useState<PositionTemplateRecord[]>([]);
  const [loadedFor, setLoadedFor] = useState('');
  const [loading, setLoading] = useState(true); const [error, setError] = useState(false);
  const load = useCallback(async () => {
    const request = ++sequence.current; setLoading(true); setError(false);
    try {
      const records = await fieldServiceApi.getTemplates();
      if (request === sequence.current && identityRef.current === identity) { setEntries(records.filter(entry => entry.active)); setLoadedFor(identity); }
    } catch { if (request === sequence.current) setError(true); }
    finally { if (request === sequence.current) setLoading(false); }
  }, [identity]);
  useEffect(() => { const requestSequence = sequence; void load(); return () => { requestSequence.current++; }; }, [load]);
  const visible = loadedFor === identity ? entries : [];
  const priced = (entry: PositionTemplateRecord) => typeof entry.unitPrice === 'number' && Number.isFinite(entry.unitPrice) && entry.unitPrice >= 0 && typeof entry.taxRate === 'number' && Number.isFinite(entry.taxRate);
  return <div className="space-y-2">
    <label className="text-sm font-medium">Firmenposition einsetzen
      <select aria-label="Firmenposition einsetzen" className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm" value="" disabled={loading || error} onChange={event => {
        const entry = visible.find(candidate => candidate.id === event.target.value);
        if (!entry || !priced(entry) || loading || error) return;
        onSelect({ id: entry.id, code: entry.code, name: entry.name, ...(entry.title ? { title: entry.title } : {}), description: entry.description, type: entry.type, category: entry.category,
          unit: entry.unit, unitPrice: entry.unitPrice, taxRate: entry.taxRate, active: entry.active, version: entry.version });
      }}>
        <option value="">{loading ? 'Firmenkatalog wird geladen…' : 'Material, Arbeitszeit, Transport oder Leistung auswählen…'}</option>
        {visible.map(entry => <option key={entry.id} value={entry.id} disabled={!priced(entry)}>{entry.code} · {entry.name} · {priced(entry) ? new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 4 }).format(entry.unitPrice!) : 'Preisberechtigung erforderlich'} / {entry.unit}</option>)}
      </select>
    </label>
    {error ? <div className="flex flex-wrap items-center gap-2"><p role="alert" className="text-sm text-destructive">Firmenkatalog nicht verfügbar; es werden keine Ersatzpreise verwendet.</p><Button type="button" size="sm" variant="outline" onClick={() => void load()}>Firmenkatalog erneut laden</Button></div> : null}
    {!loading && !error && !visible.length ? <p className="text-xs text-muted-foreground">Noch keine aktiven Firmenpositionen. Anlegen unter Rechnungen → Material- und Leistungskatalog.</p> : null}
    <p className="text-xs text-muted-foreground">Übernimmt den Verkaufspreis, nicht interne Kosten. Eingesetzte Positionen behalten ihre Werte bei späteren Katalogänderungen.</p>
  </div>;
}
