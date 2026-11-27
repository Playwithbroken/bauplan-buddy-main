import { useEffect, useRef, useState } from 'react';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { DialogAccountProvider } from '@/contexts/DialogAccountContext';
import { apiClient, ApiError } from '@/services/apiClient';
import { organizationProfileApi, applyOrganizationProfile, type OrganizationProfile } from '@/services/api/organizationProfile.api';
import { companyDetailsForm, companyDetailsInput, companyDetailsAcknowledged, validCompanyDetailsForm, usableCompanyProfile, readCompanyLogo, type CompanyDetails } from '@/domain/companyProfileDetails';

type Props = { open: boolean; onOpenChange: (open: boolean) => void; onSaved: (profile: OrganizationProfile) => void; onReloaded?: (profile: OrganizationProfile) => void };
export default function CompanyProfileDialog(props: Props) {
  const { user, isAuthenticated } = useAuth();
  if (!props.open || !isAuthenticated || user?.status !== 'ACTIVE' || !user.organizationId || !['ADMIN', 'MANAGER'].includes(user.role)) return null;
  return <DialogAccountProvider key={`${user.organizationId}:${user.id}:${user.role}`} organizationId={user.organizationId} userId={user.id}><Editor {...props} organizationId={user.organizationId} /></DialogAccountProvider>;
}
function Editor({ organizationId, onOpenChange, onSaved, onReloaded }: Props & { organizationId: string }) {
  const [profile, setProfile] = useState<OrganizationProfile | null>(null), [form, setForm] = useState<CompanyDetails | null>(null);
  const [loading, setLoading] = useState(true), [saving, setSaving] = useState(false), [importing, setImporting] = useState(false), [review, setReview] = useState(false), [revision, setRevision] = useState(0);
  const [error, setError] = useState(''); const active = useRef(true), pending = useRef(false), errorRef = useRef<HTMLParagraphElement>(null);
  const loadedCallback = useRef(onReloaded); loadedCallback.current = onReloaded;
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);
  useEffect(() => {
    let current = true; const identity = apiClient.captureIdentity(); setLoading(true); setError('');
    const load = async () => {
      try {
        if (apiClient.getOrganizationId() !== organizationId) throw new Error('company_changed');
        const next = await organizationProfileApi.get(); if (!current || !active.current) return;
        if (!identity() || !usableCompanyProfile(next)) throw new Error('company_profile_invalid');
        if (revision > 0) { applyOrganizationProfile(next, `org:${organizationId}`); loadedCallback.current?.(next); }
        setProfile(next); setForm(companyDetailsForm(next)); setReview(false);
      } catch { if (current && active.current) { setProfile(null); setForm(null); setError('Das Firmenprofil konnte nicht sicher geladen werden. Bitte erneut laden.'); } }
      finally { if (current && active.current) setLoading(false); }
    }; void load(); return () => { current = false; };
  }, [organizationId, revision]);
  const initial = profile ? companyDetailsForm(profile) : null;
  const dirty = Boolean(form && initial && JSON.stringify(form) !== JSON.stringify(initial)); const busy = loading || saving || importing;
  const input = form && initial && profile ? companyDetailsInput(form, initial, profile) : null;
  const valid = Boolean(form && validCompanyDetailsForm(form));
  const update = (key: keyof CompanyDetails, value: string) => { if (!pending.current && !importing) setForm(current => current ? { ...current, [key]: value } : current); };
  const upload = async (file?: File) => {
    if (!file || pending.current) return;
    pending.current = true; setImporting(true); setError(''); const identity = apiClient.captureIdentity();
    try { const logoUrl = await readCompanyLogo(file); if (active.current && identity()) setForm(current => current ? { ...current, logoUrl } : current); }
    catch (cause) { if (active.current && identity()) setError(cause instanceof Error ? cause.message : 'Logo konnte nicht gelesen werden.'); }
    finally { pending.current = false; if (active.current) setImporting(false); }
  };
  const save = async () => {
    if (!input || !valid || busy || review || pending.current) return;
    pending.current = true; setSaving(true); setError(''); const identity = apiClient.captureIdentity();
    try {
      const next = await organizationProfileApi.updateDetails(input, organizationId);
      if (!active.current) return;
      if (!identity() || !companyDetailsAcknowledged(next, input)) throw new Error('company_save_unconfirmed');
      applyOrganizationProfile(next, `org:${organizationId}`); setProfile(next); setForm(companyDetailsForm(next)); onSaved(next); onOpenChange(false);
    } catch (cause) { if (active.current) { setReview(true); setError(cause instanceof ApiError && cause.statusCode === 409 ? 'Die geänderten Felder wurden inzwischen bearbeitet. Es wurde nichts übernommen. Ihre Eingaben bleiben erhalten; bitte den gespeicherten Stand neu laden und abgleichen.' : 'Die Speicherung wurde nicht bestätigt. Ihre Eingaben bleiben erhalten. Bitte den gespeicherten Stand neu laden und prüfen, bevor Sie erneut speichern.'); } }
    finally { pending.current = false; if (active.current) setSaving(false); }
  };
  const reload = () => { if (!pending.current && !busy && (!dirty || window.confirm('Nicht gespeicherte Firmenangaben werden durch den gespeicherten Stand ersetzt. Möchten Sie neu laden?'))) setRevision(value => value + 1); };
  return <DocumentDialog open title="Firmenprofil bearbeiten" summary="Firma, Anschrift und Logo" description="Diese Angaben gelten zentral für Ihre Firma in Web, Programm und neuen Belegen. Vorhandene Belegstände bleiben erhalten." busy={busy} dirty={dirty} onOpenChange={onOpenChange} footer={<>{<Button variant="outline" disabled={busy} onClick={reload}>Gespeichertes Firmenprofil neu laden</Button>}<Button disabled={busy || !input || !valid || review} onClick={() => void save()}>{saving ? 'Wird gespeichert…' : 'Firmenprofil zentral speichern'}</Button></>}>
    {error ? <p ref={errorRef} role="alert" tabIndex={-1} className="text-sm text-destructive">{error}</p> : null}
    {loading ? <p role="status">Firmenprofil wird geladen…</p> : null}
    {form ? <fieldset disabled={busy} className="dialog-container min-w-0 space-y-5 [overflow-wrap:anywhere]">
      <div className="grid min-w-0 gap-4 dialog-sm:grid-cols-2">{([['name', 'Anzeigename in der App'], ['legalName', 'Firmenname auf Belegen'], ['street', 'Straße und Hausnummer'], ['postalCode', 'Postleitzahl'], ['city', 'Ort'], ['countryCode', 'Ländercode'], ['email', 'Geschäftliche E-Mail'], ['phone', 'Telefon'], ['website', 'Website']] as const).map(([key, label]) => <label key={key} className="min-w-0 space-y-1 text-sm"><span>{label}</span><Input aria-label={label} value={form[key]} maxLength={key === 'countryCode' ? 2 : 254} type={key === 'email' ? 'email' : 'text'} onChange={event => update(key, key === 'countryCode' ? event.target.value.toUpperCase() : event.target.value)} /></label>)}</div>
      <p className="text-xs text-muted-foreground">Der Anzeigename darf kürzer sein. Auf Belegen verwenden wir den vollständigen Firmennamen. Ländercode beispielsweise DE, AT oder CH.</p>
      <label className="block space-y-1 text-sm"><span>Dokumentenfuß und Registerangaben</span><Textarea aria-label="Dokumentenfuß und Registerangaben" maxLength={1000} rows={3} value={form.documentFooter} onChange={event => update('documentFooter', event.target.value)} /></label>
      <section aria-label="Firmenlogo bearbeiten" className="min-w-0 space-y-3 rounded-lg border p-4"><label className="block space-y-1 text-sm"><span>Firmenlogo (PNG, JPG, WebP bis 1 MB)</span><Input aria-label="Neues Firmenlogo auswählen" type="file" accept="image/png,image/jpeg,image/webp" onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; void upload(file); }} /></label>{form.logoUrl ? <><img alt="Vorschau des neuen Firmenlogos" src={form.logoUrl} className="max-h-28 max-w-full rounded bg-white p-2 object-contain" /><Button variant="outline" onClick={() => update('logoUrl', '')}>Firmenlogo entfernen</Button></> : <p className="text-sm text-muted-foreground">Kein Logo hinterlegt.</p>}{importing ? <p role="status">Firmenlogo wird geprüft…</p> : null}</section>
      {!valid ? <p role="alert" className="text-sm text-destructive">Anzeigename, Firmenname, Anschrift, Ländercode und gegebenenfalls E-Mail prüfen.</p> : null}
    </fieldset> : null}
  </DocumentDialog>;
}
