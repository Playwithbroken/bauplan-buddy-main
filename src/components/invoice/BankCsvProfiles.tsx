import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/services/apiClient';
import { bankProfileFields, createBankProfile, listBankProfiles, validateBankDefinition, type BankCsvDefinition, type BankCsvProfile } from '@/services/api/bankCsvProfileApi';

const labels = { bookingId: 'Stabile Buchungs-ID der Bank', bookingDate: 'Buchungsdatum', name: 'Name / Gegenpartei', purpose: 'Verwendungszweck', amount: 'Betrag mit Vorzeichen', currency: 'Währung' };
const blank = () => Object.fromEntries(bankProfileFields.map(field => [field, ''])) as BankCsvDefinition['columns'];
function failure(error: unknown) {
  const code = error instanceof ApiError ? (error.details as { error?: string } | undefined)?.error : undefined;
  if (code === 'bank_profile_exists') return 'Profilname oder Spaltenzuordnung bereits vorhanden. Profile neu laden und das vorhandene Profil prüfen.';
  if (code === 'bank_profile_limit') return 'Das Pilotlimit von 50 Profilen pro Firma ist erreicht.';
  if (code === 'bank_profile_invalid' || error instanceof Error && error.message === 'bank_profile_response_invalid') return 'Bitte sechs unterschiedliche, vollständige Spaltennamen und nur ausdrücklich ausgelassene Zusatzspalten angeben.';
  return 'Profile konnten nicht verlässlich geladen oder gespeichert werden. Es wird kein Erfolg angenommen.';
}
export function BankCsvProfiles({ organizationId, value, disabled, onChange, onLockChange }: { organizationId: string; value: BankCsvProfile | null; disabled: boolean; onChange: (profile: BankCsvProfile | null) => void; onLockChange: (locked: boolean) => void }) {
  const [profiles, setProfiles] = useState<BankCsvProfile[] | null>(null); const [loadError, setLoadError] = useState(''); const [error, setError] = useState('');
  const [editing, setEditing] = useState(false); const [busy, setBusy] = useState(false); const [name, setName] = useState(''); const [separator, setSeparator] = useState<BankCsvDefinition['separator']>(';');
  const [columns, setColumns] = useState(blank); const [ignored, setIgnored] = useState(''); const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState<{ name: string; definition: BankCsvDefinition; key: string } | null>(null);
  const active = useRef(true); const lock = useRef(false); const version = useRef(0);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => { onLockChange(editing || busy || Boolean(pending)); return () => onLockChange(false); }, [editing, busy, pending, onLockChange]);
  const refresh = useCallback(async () => {
    const current = ++version.current; setLoadError('');
    try { const next = await listBankProfiles(organizationId); if (active.current && current === version.current) setProfiles(next); }
    catch (err) { if (active.current && current === version.current) { setProfiles(null); setLoadError(failure(err)); } }
  }, [organizationId]);
  useEffect(() => { void refresh(); }, [refresh]);
  const store = async () => {
    if (lock.current || disabled || (!pending && !confirmed)) return;
    lock.current = true; setBusy(true); setError('');
    try {
      let operation = pending;
      if (!operation) {
        const definition = validateBankDefinition({ schemaVersion: 1, separator, columns: Object.fromEntries(bankProfileFields.map(field => [field, columns[field].trim()])), ignoredHeaders: ignored.trim() ? ignored.split(/\r?\n/).map(header => header.trim()) : [] });
        operation = { name: name.trim(), definition, key: crypto.randomUUID() };
        setPending(operation);
      }
      const result = await createBankProfile(organizationId, operation.name, operation.definition, operation.key);
      if (!active.current) return;
      ++version.current; setProfiles(previous => [...(previous ?? []).filter(row => row.id !== result.data.id), result.data].sort((a, b) => a.name.localeCompare(b.name, 'de')));
      setPending(null); setEditing(false); setConfirmed(false); setName(''); setColumns(blank()); setIgnored(''); setLoadError(''); onChange(result.data);
    } catch (err) {
      if (!active.current) return;
      if (err instanceof ApiError && err.statusCode >= 400 && err.statusCode < 500 && err.statusCode !== 408 && err.statusCode !== 429) { setPending(null); setConfirmed(false); }
      setError(failure(err));
    } finally { lock.current = false; if (active.current) setBusy(false); }
  };
  const locked = disabled || busy || Boolean(pending);
  return <section className="space-y-3 rounded-lg border p-3" aria-label="CSV-Spaltenprofile">
    <label className="block space-y-2 text-sm">Spaltenprofil<select className="min-h-11 w-full min-w-0 rounded-md border bg-background px-3 text-sm" value={value?.id ?? ''} disabled={locked || editing} onChange={event => { const profile = profiles?.find(row => row.id === event.target.value); if (!event.target.value || profile) onChange(profile ?? null); }}><option value="">Standard · sechs Pflichtspalten</option>{value && !profiles?.some(row => row.id === value.id) ? <option value={value.id}>{value.name} · zuletzt gewählt</option> : null}{profiles?.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
    <p className="text-xs leading-relaxed text-muted-foreground">Profile werden in dieser Firma gespeichert. Keine Bank-IDs erfinden, keine Währung ergänzen und keine Betragsvorzeichen umdeuten. Neue oder fehlende Spalten sperren den Import.</p>
    {loadError ? <p role="alert" className="text-sm text-destructive">{loadError} Das ausdrücklich gewählte Standardformat bleibt verfügbar; kein automatischer Profilwechsel.</p> : profiles === null ? <p className="text-xs text-muted-foreground">Firmenprofile werden geladen…</p> : !profiles.length ? <p className="text-xs text-muted-foreground">Noch kein eigenes Spaltenprofil gespeichert.</p> : null}
    {value ? <details className="text-sm"><summary className="cursor-pointer break-words font-medium">Zuordnung ansehen · {value.name}</summary><dl className="mt-3 grid gap-2 sm:grid-cols-2">{bankProfileFields.map(field => <div key={field} className="min-w-0"><dt className="text-xs text-muted-foreground">{labels[field]}</dt><dd className="break-words">{value.definition.columns[field]}</dd></div>)}</dl><p className="mt-3 break-words text-xs text-muted-foreground">Trennzeichen: {value.definition.separator === '\t' ? 'Tab' : value.definition.separator} · Ausgelassene Zusatzspalten: {value.definition.ignoredHeaders.join(', ') || 'keine'}</p></details> : null}
    {!editing ? <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={locked || profiles === null} onClick={() => { setEditing(true); setError(''); }}>Neues Spaltenprofil</Button><Button variant="ghost" disabled={locked} onClick={() => void refresh()}>Profile neu laden</Button></div> : <section className="space-y-3" aria-label="Neues CSV-Profil">
      <p className="text-sm font-medium">CSV-Kopfzeile einmalig zuordnen</p><p className="text-xs leading-relaxed text-muted-foreground">Spaltennamen exakt übernehmen, Groß-/Kleinschreibung beachten. Profile sind unveränderbar; bei Formatwechsel ein neues Profil anlegen. Bis zu 32 Spalten und 50 Profile pro Firma.</p>
      <label className="block space-y-2 text-sm">Profilname<Input value={name} maxLength={80} disabled={locked} onChange={event => { setName(event.target.value); setConfirmed(false); }} /></label>
      <label className="block space-y-2 text-sm">CSV-Trennzeichen<select className="min-h-11 w-full rounded-md border bg-background px-3" disabled={locked} value={separator} onChange={event => { setSeparator(event.target.value as BankCsvDefinition['separator']); setConfirmed(false); }}><option value=";">Semikolon</option><option value=",">Komma</option><option value={'\t'}>Tabulator</option></select></label>
      <div className="grid gap-3 sm:grid-cols-2">{bankProfileFields.map(field => <label key={field} className="block min-w-0 space-y-2 text-sm">{labels[field]}<Input value={columns[field]} maxLength={100} disabled={locked} onChange={event => { setColumns(previous => ({ ...previous, [field]: event.target.value })); setConfirmed(false); }} /></label>)}</div>
      <label className="block space-y-2 text-sm">Ausgelassene Zusatzspalten · ein Name je Zeile<Textarea value={ignored} maxLength={2626} rows={3} disabled={locked} onChange={event => { setIgnored(event.target.value); setConfirmed(false); }} /></label>
      <p className="text-xs text-muted-foreground">Nur nicht benötigte Zusatzspalten auslassen. Das Bankoriginal bleibt vollständig erhalten. Datum, EUR und Centbeträge unterliegen weiterhin dem unterstützten CSV-Format.</p>
      <label className="flex items-start gap-2 text-sm leading-relaxed"><input type="checkbox" className="mt-1 shrink-0" checked={confirmed} disabled={locked} onChange={event => setConfirmed(event.target.checked)} />Spaltenzuordnung und ausgelassene Zusatzspalten geprüft. Nur Profil speichern, keine Bankbuchungen importieren.</label>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {pending ? <p className="text-sm">Speicherung noch nicht bestätigt. Nur dieses unveränderte Profil mit derselben Kennung erneut prüfen.</p> : null}
      <div className="flex flex-wrap gap-2"><Button className="h-auto min-h-11 whitespace-normal" disabled={disabled || busy || (!pending && (!confirmed || !name.trim() || bankProfileFields.some(field => !columns[field].trim())))} onClick={() => void store()}>{pending ? 'Profilspeicherung sicher erneut prüfen' : 'Spaltenprofil in der Firma speichern'}</Button><Button variant="ghost" disabled={locked} onClick={() => { setEditing(false); setConfirmed(false); }}>Abbrechen</Button></div>
    </section>}
  </section>;
}
