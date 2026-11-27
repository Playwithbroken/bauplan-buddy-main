import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Building2, ChevronRight, ExternalLink, FileText, Palette, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { useFormChanges } from '@/hooks/useFormChanges';
import { applyOrganizationProfile, organizationProfileApi, type OrganizationProfile } from '@/services/api/organizationProfile.api';
import { getEnvVar } from '@/utils/env';
import { companyStorageApi, type CompanyStorageMode, type CompanyStorageStatus } from '@/services/api/companyStorage.api';

type Form = {
  name: string; street: string; postalCode: string; city: string; countryCode: string; email: string; phone: string; website: string;
  taxNumber: string; vatId: string; bankName: string; iban: string; bic: string;
  primaryColor: string; secondaryColor: string; accentColor: string; logoUrl: string; documentFooter: string;
  defaultTaxRate: number; defaultPaymentTermsDays: number; defaultDocumentOrientation: 'portrait' | 'landscape';
};
const emptyForm: Form = {
  name: '', street: '', postalCode: '', city: '', countryCode: 'DE', email: '', phone: '', website: '', taxNumber: '', vatId: '', bankName: '', iban: '', bic: '',
  primaryColor: '#0F766E', secondaryColor: '#334155', accentColor: '#0EA5E9', logoUrl: '', documentFooter: '', defaultTaxRate: 19, defaultPaymentTermsDays: 14, defaultDocumentOrientation: 'portrait',
};
const steps = [{ label: 'Firma', icon: Building2 }, { label: 'Steuer & Bank', icon: FileText }, { label: 'Logo & Belege', icon: Palette }, { label: 'Prüfen & Start', icon: ShieldCheck }];
const starterOptions = {
  later: { label: 'Später einrichten', path: '', hint: 'Sie können alle Daten später ergänzen. Es werden keine Beispieldaten angelegt.' },
  customers: { label: 'Erste Kunden eintragen', path: '/customers', hint: 'Kunden → Kunden verwalten: Firmenname, Rechnungsadresse, abweichende Lieferadresse und Ansprechpartner.' },
  suppliers: { label: 'Erste Lieferanten eintragen', path: '/operations', hint: 'Einkauf → Firmen, Lieferanten und Artikel verwalten → Lieferanten (Einkauf): Lieferanten für Bestellungen und Eingangsrechnungen anlegen.' },
  catalog: { label: 'Material, Lohn und Transport vorbereiten', path: '/invoices?tab=catalog', hint: 'Buchhaltung → Firmenkatalog → Neue Firmenposition: Material, Stunden für Meister oder Gesellen und Transport als eigene Positionen pflegen. Verkaufspreis und interne Selbstkosten getrennt eintragen.' },
};
const text = (value: unknown) => typeof value === 'string' ? value : '';
const toForm = (profile: Partial<OrganizationProfile>): Form => {
  const result = { ...emptyForm };
  for (const key of Object.keys(emptyForm) as Array<keyof Form>) if (typeof emptyForm[key] === 'string' && typeof profile[key] === 'string') Object.assign(result, { [key]: profile[key] });
  result.name = text(profile.legalName) || text(profile.name);
  result.countryCode = text(profile.countryCode) || 'DE';
  result.defaultTaxRate = Number(profile.defaultTaxRate ?? 19);
  result.defaultPaymentTermsDays = Number(profile.defaultPaymentTermsDays ?? 14);
  result.defaultDocumentOrientation = profile.defaultDocumentOrientation === 'landscape' ? 'landscape' : 'portrait';
  if (result.logoUrl && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(result.logoUrl)) result.logoUrl = '';
  return result;
};
const readProfile = (key: string): Partial<OrganizationProfile> => {
  try { const value = JSON.parse(localStorage.getItem(key) || '{}'); return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; } catch { return {}; }
};
const readLogo = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onerror = () => reject(new Error('Das Logo konnte nicht gelesen werden.'));
  reader.onload = () => {
    const data = text(reader.result);
    if (!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(data)) { reject(new Error('Bitte ein gültiges PNG- oder JPG-Logo wählen.')); return; }
    const image = new Image();
    image.onload = () => image.naturalWidth > 0 && image.naturalHeight > 0 ? resolve(data) : reject(new Error('Das Logo enthält kein lesbares Bild.'));
    image.onerror = () => reject(new Error('Das Logo enthält kein lesbares PNG- oder JPG-Bild.'));
    image.src = data;
  };
  reader.readAsDataURL(file);
});

export function FirstLoginSetup() {
  const { user, isAuthenticated } = useAuth();
  const central = getEnvVar('VITE_USE_API', 'false') === 'true';
  if (!isAuthenticated || user?.role !== 'ADMIN' || !user.id || (central && !user.organizationId)) return null;
  const key = user.organizationId || user.id;
  const scope = user.organizationId ? 'org:' + user.organizationId : 'user:' + user.id;
  return <SetupLoader key={scope + ':' + user.id} central={central} storageKey={'bauplan_first_setup:' + key} scope={scope} />;
}

function SetupLoader({ central, storageKey, scope }: { central: boolean; storageKey: string; scope: string }) {
  const [profile, setProfile] = useState<Partial<OrganizationProfile> | null>(null);
  const [storage, setStorage] = useState<CompanyStorageStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [showFailure, setShowFailure] = useState(true);
  const profileKey = storageKey + ':profile';
  useEffect(() => {
    let active = true; setLoading(true); setFailed(false); setProfile(null); setStorage(null); setShowFailure(true);
    if (!central) {
      const local = readProfile(profileKey);
      if (localStorage.getItem(storageKey) === 'complete' && local.name) applyOrganizationProfile(toForm(local) as OrganizationProfile, scope);
      setProfile(localStorage.getItem(storageKey) === 'complete' ? { ...local, onboardingCompletedAt: 'local-complete' } : local);
      setLoading(false);
      return;
    }
    void organizationProfileApi.get().then(async next => {
      if (!active) return;
      if (!next.onboardingCompletedAt) {
        const nextStorage = await companyStorageApi.get();
        if (!active) return;
        setStorage(nextStorage);
      }
      setProfile(next);
    })
      .catch(() => { if (active) setFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [central, storageKey, profileKey, scope, retry]);
  if (loading) return null;
  if (failed && !showFailure) return <div role="alert" className="fixed bottom-4 right-4 z-40 flex max-w-[calc(100vw-2rem)] flex-wrap items-center gap-3 rounded-xl border bg-card p-3 text-sm shadow-lg"><span>Das Firmenprofil konnte nicht geladen werden.</span><Button onClick={() => setShowFailure(true)}>Firmeneinrichtung anzeigen</Button></div>;
  if (failed) return <DocumentDialog open title="Firmeneinrichtung" summary="Firmendaten erneut laden."
    description="Die vorhandenen Firmendaten konnten nicht sicher geladen werden. Bitte erneut versuchen; es wurden keine Ersatzdaten übernommen."
    dirty={false} cancelLabel="Später versuchen" onOpenChange={setShowFailure}
    footer={<Button onClick={() => setRetry(value => value + 1)}>Firmendaten erneut laden</Button>}><p role="alert" className="text-sm">Die Verbindung zum Firmenprofil ist momentan nicht verfügbar.</p></DocumentDialog>;
  if (!profile || profile.onboardingCompletedAt) return null;
  return <CompanySetup central={central} storageKey={storageKey} scope={scope} initial={toForm(profile)} storage={storage} />;
}

function CompanySetup({ central, storageKey, scope, initial, storage }: { central: boolean; storageKey: string; scope: string; initial: Form; storage: CompanyStorageStatus | null }) {
  const [open, setOpen] = useState(true); const [finished, setFinished] = useState(false);
  const [step, setStep] = useState(0); const [form, setForm] = useState(initial); const [reviewed, setReviewed] = useState(false);
  const [startWith, setStartWith] = useState<keyof typeof starterOptions>('later');
  const [storageMode, setStorageMode] = useState<CompanyStorageMode | null>(storage?.confirmation?.installation.mode ?? null);
  const [saving, setSaving] = useState(false); const [logoLoading, setLogoLoading] = useState(false);
  const [error, setError] = useState<{ message: string } | null>(null);
  const mounted = useRef(true); const inFlight = useRef(false); const errorRef = useRef<HTMLParagraphElement>(null);
  const changes = useFormChanges({ form, reviewed, storageMode });
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);
  const busy = saving || logoLoading;
  const update = <K extends keyof Form>(key: K, value: Form[K]) => { if (inFlight.current || logoLoading) return; setForm(current => ({ ...current, [key]: value })); setReviewed(false); };
  const companyValid = Boolean(form.name.trim() && form.street.trim() && form.postalCode.trim() && form.city.trim() && /^[A-Z]{2}$/.test(form.countryCode) && /^\S+@\S+\.\S+$/.test(form.email.trim()));
  const financeValid = Number.isFinite(form.defaultTaxRate) && form.defaultTaxRate >= 0 && form.defaultTaxRate <= 100 && Number.isInteger(form.defaultPaymentTermsDays) && form.defaultPaymentTermsDays >= 0 && form.defaultPaymentTermsDays <= 365;
  const colorsValid = [form.primaryColor, form.secondaryColor, form.accentColor].every(color => /^#[0-9A-F]{6}$/i.test(color)) && form.documentFooter.trim().length <= 1000;
  const storageValid = central ? Boolean(storage?.configured && !storage.migrationRequired && storage.installation?.mode === storageMode) : storageMode === 'local';
  const valid = step === 0 ? companyValid && storageValid : step === 1 ? financeValid : step === 2 ? colorsValid : reviewed && companyValid && financeValid && colorsValid && storageValid;
  const uploadLogo = async (file?: File) => {
    if (!file || inFlight.current || logoLoading) return;
    setReviewed(false);
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 1_000_000 || !file.size) { setError({ message: 'Logo bitte als PNG/JPG bis 1 MB auswählen.' }); return; }
    setLogoLoading(true); setError(null);
    try { const logoUrl = await readLogo(file); if (mounted.current) setForm(current => ({ ...current, logoUrl })); }
    catch (cause) { if (mounted.current) setError({ message: cause instanceof Error ? cause.message : 'Das Logo konnte nicht gelesen werden.' }); }
    finally { if (mounted.current) setLogoLoading(false); }
  };
  const complete = async () => {
    if (inFlight.current || logoLoading) return;
    if (!companyValid || !financeValid || !colorsValid || !reviewed || !storageValid) { setError({ message: 'Bitte Firmendaten, Logo und Speicherort prüfen und bestätigen.' }); return; }
    inFlight.current = true; setSaving(true); setError(null);
    const profilePatch: Partial<OrganizationProfile> = { ...form, name: form.name.trim(), legalName: form.name.trim(), onboardingCompletedAt: new Date().toISOString() };
    try {
      if (central) {
        await companyStorageApi.confirm(storage!.installation!);
        if (!mounted.current) return;
      } else {
        localStorage.setItem(storageKey + ':storage', JSON.stringify({ version: 1, mode: 'local', confirmedAt: new Date().toISOString() }));
      }
      const profile = central ? await organizationProfileApi.update(profilePatch) : profilePatch as OrganizationProfile;
      if (!mounted.current) return;
      applyOrganizationProfile(profile, scope);
      if (!central) localStorage.setItem(storageKey + ':profile', JSON.stringify(profile));
      localStorage.setItem(storageKey, 'complete');
      changes.markSaved(); setFinished(true); setOpen(false);
      if (central && starterOptions[startWith].path) window.location.hash = starterOptions[startWith].path;
    } catch { if (mounted.current) setError({ message: 'Die Firmeneinrichtung konnte nicht gespeichert werden. Ihre Eingaben bleiben erhalten. Prüfen Sie die Verbindung und versuchen Sie es erneut.' }); }
    finally { inFlight.current = false; if (mounted.current) setSaving(false); }
  };
  if (finished) return null;
  if (!open) return <div role="status" className="fixed bottom-4 right-4 z-40 flex max-w-[calc(100vw-2rem)] flex-wrap items-center gap-3 rounded-xl border bg-card p-3 text-sm shadow-lg"><span>Die Firmeneinrichtung ist noch offen.</span><Button size="sm" onClick={() => setOpen(true)}>Firmeneinrichtung fortsetzen</Button></div>;
  return <DocumentDialog open busy={busy} dirty={changes.dirty} title="Firma einrichten" summary={'Schritt ' + (step + 1) + ' von 4'}
    className="[&_.dialog-footer]:grid [&_.dialog-footer]:grid-cols-2 [&_.dialog-footer>button:last-child]:col-span-2 dialog-sm:[&_.dialog-footer]:flex"
    description="Hier hinterlegen Sie die Daten und das Logo Ihrer eigenen Firma für Web, Programm und Geschäftsbelege. Angaben vor dem Abschluss prüfen."
    cancelLabel="Später" onOpenChange={next => { if (!next && !inFlight.current && !logoLoading) setOpen(false); }}
    footer={<><Button variant="outline" disabled={step === 0 || busy} onClick={() => { if (!busy) { setError(null); setStep(value => value - 1); } }}>Zurück</Button>{step < 3 ? <Button disabled={!valid || busy} onClick={() => { if (valid && !busy) { setError(null); setStep(value => value + 1); } }}>Weiter<ChevronRight aria-hidden className="ml-1 h-4 w-4" /></Button> : <Button disabled={!valid || busy} onClick={() => void complete()}>{saving ? 'Wird gespeichert…' : 'Einrichtung abschließen'}</Button>}</>}>
    <div className="min-w-0 space-y-5 text-sm [overflow-wrap:anywhere]">
      <Progress aria-label="Fortschritt der Firmeneinrichtung" value={(step + 1) * 25} />
      <ol aria-label="Einrichtungsschritte" className="grid min-w-0 grid-cols-4 gap-2 text-center text-xs">{steps.map((item, index) => { const Icon = item.icon; return <li key={item.label} aria-current={step === index ? 'step' : undefined} className={index === step ? 'font-semibold text-primary' : 'text-muted-foreground'}><Icon aria-hidden className="mx-auto mb-1 h-5 w-5" />{item.label}</li>; })}</ol>
      {error ? <p role="alert" ref={errorRef} tabIndex={-1} className="rounded-lg border border-destructive/50 bg-destructive/5 p-3">{error.message}</p> : null}
      {step === 0 || step === 3 ? <StorageLocationSummary central={central} storage={storage} selected={storageMode} disabled={busy} onSelect={mode => { if (!inFlight.current && !logoLoading) { setStorageMode(mode); setReviewed(false); } }} /> : null}
      <fieldset disabled={busy} className="min-w-0 space-y-4"><legend className="sr-only">{steps[step].label}</legend>
        {step === 0 ? <><div className="grid min-w-0 gap-4 dialog-sm:grid-cols-2">
          <Field label="Firmenname einschließlich Rechtsform *"><Input maxLength={254} value={form.name} onChange={event => update('name', event.target.value)} placeholder="Metallbau Muster GmbH" /></Field>
          <Field label="Geschäftliche E-Mail *"><Input type="email" maxLength={254} value={form.email} onChange={event => update('email', event.target.value)} /></Field>
          <Field label="Straße und Hausnummer *"><Input maxLength={254} value={form.street} onChange={event => update('street', event.target.value)} /></Field>
          <Field label="Telefon"><Input maxLength={254} value={form.phone} onChange={event => update('phone', event.target.value)} /></Field>
          <Field label="Postleitzahl *"><Input maxLength={254} value={form.postalCode} onChange={event => update('postalCode', event.target.value)} /></Field>
          <Field label="Ort *"><Input maxLength={254} value={form.city} onChange={event => update('city', event.target.value)} /></Field>
          <Field label="Land"><select className="min-h-11 w-full min-w-0 rounded-md border bg-background px-3" value={form.countryCode} onChange={event => update('countryCode', event.target.value)}>{Array.from(new Set([form.countryCode, 'DE', 'AT', 'CH', 'NL', 'BE', 'LU', 'FR', 'DK', 'PL'])).map(code => <option key={code} value={code}>{({ DE: 'Deutschland', AT: 'Österreich', CH: 'Schweiz', NL: 'Niederlande', BE: 'Belgien', LU: 'Luxemburg', FR: 'Frankreich', DK: 'Dänemark', PL: 'Polen' } as Record<string, string>)[code] || code}</option>)}</select></Field>
          <Field label="Website (optional)"><Input maxLength={254} value={form.website} onChange={event => update('website', event.target.value)} placeholder="www.ihre-firma.de" /></Field>
        </div><section aria-label="Handelsregister oder eigene Angaben" className="space-y-3 rounded-lg border bg-muted/20 p-4"><h3 className="text-base font-semibold">Firmendaten selbst eintragen oder im Register prüfen</h3><p>Auch ohne Handelsregistereintrag können Sie Ihre Firma hier einrichten. Bei einem deutschen Registereintrag können Sie Namen und Anschrift im offiziellen Portal nachsehen und hier eintragen.</p><Button asChild variant="outline"><a href="https://www.handelsregister.de/rp_web/welcome.xhtml" target="_blank" rel="noopener noreferrer">Offizielles Registerportal öffnen<ExternalLink aria-hidden className="ml-2 h-4 w-4" /></a></Button><p className="text-xs leading-relaxed text-muted-foreground">Es werden keine Daten automatisch abgerufen oder übernommen. Registergericht, Registernummer und Geschäftsführung können Sie beim Dokumentenfuß ergänzen.</p></section></> : null}
        {step === 1 ? <div className="grid min-w-0 gap-4 dialog-sm:grid-cols-2">
          {([['taxNumber', 'Steuernummer'], ['vatId', 'USt-IdNr.'], ['bankName', 'Bank'], ['iban', 'IBAN'], ['bic', 'BIC']] as const).map(([key, label]) => <Field key={key} label={label}><Input maxLength={254} value={form[key]} onChange={event => update(key, event.target.value)} /></Field>)}
          <Field label="Standard-USt. in %"><Input type="number" min="0" max="100" value={form.defaultTaxRate} onChange={event => update('defaultTaxRate', Number(event.target.value))} /></Field>
          <Field label="Standard-Zahlungsziel in Tagen"><Input type="number" min="0" max="365" value={form.defaultPaymentTermsDays} onChange={event => update('defaultPaymentTermsDays', Number(event.target.value))} /></Field>
          <p className="rounded-lg border p-3 leading-relaxed dialog-sm:col-span-2">§ 13b wird später je Beleg bewusst gewählt. Der Firmenstandard ersetzt diese Prüfung nicht.</p>
        </div> : null}
        {step === 2 ? <div className="grid min-w-0 gap-4 dialog-sm:grid-cols-2">
          <Field label="Firmenlogo (optional, PNG/JPG bis 1 MB)"><Input type="file" accept="image/png,image/jpeg" onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; void uploadLogo(file); }} /></Field>
          <div className="min-w-0 space-y-2 rounded-lg border bg-white p-3">{form.logoUrl ? <><img src={form.logoUrl} alt="Vorschau Ihres Firmenlogos" className="mx-auto max-h-24 max-w-full object-contain" /><Button variant="outline" onClick={() => update('logoUrl', '')}>Logo entfernen</Button></> : <p className="text-sm text-slate-600">Noch kein Logo gewählt. Sie können es auch später ergänzen.</p>}</div>
          {logoLoading ? <p role="status">Logo wird geprüft…</p> : null}
          <ColorField label="Primärfarbe" value={form.primaryColor} onChange={value => update('primaryColor', value)} /><ColorField label="Sekundärfarbe" value={form.secondaryColor} onChange={value => update('secondaryColor', value)} /><ColorField label="Akzentfarbe" value={form.accentColor} onChange={value => update('accentColor', value)} />
          <Field label="Standard-Seitenformat"><select className="min-h-11 w-full min-w-0 rounded-md border bg-background px-3" value={form.defaultDocumentOrientation} onChange={event => update('defaultDocumentOrientation', event.target.value as Form['defaultDocumentOrientation'])}><option value="portrait">Hochformat</option><option value="landscape">Querformat</option></select></Field>
          <div className="min-w-0 dialog-sm:col-span-2"><Field label="Registerangaben und Dokumentenfuß (optional)"><Textarea maxLength={1000} rows={3} value={form.documentFooter} onChange={event => update('documentFooter', event.target.value)} placeholder="Registergericht, Registernummer, Geschäftsführung und weitere Fußangaben" /></Field></div>
          <p className="text-xs leading-relaxed text-muted-foreground dialog-sm:col-span-2">Logo und Firmenprofil werden für Ihre Belege verwendet. Hoch- und Querformat bleiben je Beleg wählbar. Eigenes Briefpapier richten Sie anschließend in den Dokumentenvorlagen ein.</p>
        </div> : null}
        {step === 3 ? <><section aria-label="Firmenangaben vor dem Abschluss" className="min-w-0 space-y-4 rounded-lg border p-4"><h3 className="text-base font-semibold">Ihre Firma prüfen</h3><div className="grid min-w-0 gap-4 dialog-sm:grid-cols-2"><address className="not-italic leading-relaxed"><strong>{form.name}</strong><div>{form.street}</div><div>{form.postalCode} {form.city}</div><div>{form.countryCode}</div><div className="mt-2">{form.email}</div>{form.phone && <div>{form.phone}</div>}{form.website && <div>{form.website}</div>}</address><div>{form.logoUrl ? <img src={form.logoUrl} alt="Firmenlogo vor dem Abschluss" className="max-h-24 max-w-full rounded bg-white p-2 object-contain" /> : <p>Kein Logo hinterlegt.</p>}<p className="mt-2">PDF-Standard: {form.defaultDocumentOrientation === 'portrait' ? 'Hochformat' : 'Querformat'}</p><p>Zahlungsziel: {form.defaultPaymentTermsDays} Tage</p><p>Standard-USt.: {form.defaultTaxRate} %</p></div></div>{form.documentFooter && <p className="whitespace-pre-wrap border-t pt-3">{form.documentFooter}</p>}</section>
          <section className="space-y-2 rounded-lg border bg-muted/20 p-4"><h3 className="text-base font-semibold">Rollen anschließend gezielt vergeben</h3><p>Administration verwaltet Firma und Rechte. Projektleitung bearbeitet Projekte und Freigaben. Das Team arbeitet mit Aufgaben, Zeiten und Nachweisen. Die tatsächlichen Rechte richten Sie in der Benutzerverwaltung ein.</p></section>
          {central ? <section aria-label="Freiwillige Starthilfe" className="min-w-0 space-y-3 rounded-lg border p-4">
            <h3 className="text-base font-semibold">Möchten Sie schon erste Daten vorbereiten?</h3>
            <p>Wählen Sie einen Einstieg. Nach dem Speichern Ihrer Firma öffnen wir den passenden Bereich. Dort tragen Sie die Daten ein und prüfen sie vor dem Speichern.</p>
            <Field label="Nach der Firmeneinrichtung starten mit"><select aria-label="Nach der Firmeneinrichtung starten mit" className="min-h-11 w-full min-w-0 rounded-md border bg-background px-3" value={startWith} onChange={event => setStartWith(event.target.value as keyof typeof starterOptions)}>{Object.entries(starterOptions).map(([key, option]) => <option key={key} value={key}>{option.label}</option>)}</select></Field>
            <p role="status" className="text-sm leading-relaxed text-muted-foreground">{starterOptions[startWith].hint}</p>
            <p className="text-xs leading-relaxed text-muted-foreground">Stundenpositionen sind der erste Schritt; vollständige Lohngruppen mit Gültigkeit folgen separat. Eigene Firmenansätze verwenden, keine erfundenen Marktpreise.</p>
          </section> : null}
          <label className="flex items-start gap-2 rounded-lg border p-3"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0" aria-label="Firmenangaben und Logo bestätigen" checked={reviewed} onChange={event => { if (!inFlight.current) setReviewed(event.target.checked); }} /><span>Ich habe Firmenname, Anschrift, Angaben und das gewählte Logo geprüft.</span></label>
          <p className="text-xs text-muted-foreground">{central ? 'Das Firmenprofil wird zentral für dieses Firmenkonto gespeichert.' : 'Diese lokale Beta speichert die Einrichtung auf diesem Gerät. Für die gemeinsame Nutzung auf mehreren Geräten ist das zentrale Firmenkonto erforderlich.'}</p>
        </> : null}
      </fieldset>
    </div>
  </DocumentDialog>;
}

function StorageLocationSummary({ central, storage, selected, disabled, onSelect }: {
  central: boolean; storage: CompanyStorageStatus | null; selected: CompanyStorageMode | null;
  disabled: boolean; onSelect: (mode: CompanyStorageMode) => void;
}) {
  const options: Array<[CompanyStorageMode, string]> = [['cloud', 'Bauplan-Buddy-Cloud'], ['self-hosted', 'Eigener Firmenserver'], ['local', 'Nur auf diesem Gerät']];
  const activeMode = central ? storage?.configured && !storage.migrationRequired ? storage.installation?.mode : null : 'local';
  return <section aria-label="Speicherort für Ihre Firma" className="min-w-0 space-y-2 rounded-lg border bg-muted/20 p-4">
    <h3 className="text-base font-semibold">Speicherort auswählen</h3>
    <fieldset disabled={disabled} className="space-y-2"><legend className="sr-only">Betriebsart für die Firma</legend>{options.map(([mode, title]) =>
      <label key={mode} className="flex items-start gap-2 rounded border p-2"><input type="radio" name="company-storage-mode" value={mode} checked={selected === mode} disabled={disabled || mode !== activeMode} onChange={() => onSelect(mode)} className="mt-1" /><span>{title}{mode !== activeMode ? <span className="block text-xs text-muted-foreground">Für diese Installation nicht verfügbar.</span> : null}</span></label>
    )}</fieldset>
    {central && storage?.migrationRequired ? <p role="alert">Der bestätigte Speicherort passt nicht zur Installation. Bitte eine geprüfte Datenübernahme veranlassen; vorhandene Daten werden nicht automatisch verschoben.</p> : null}
    {central && !storage?.configured ? <p role="alert">Die Speicheranbindung ist noch nicht vollständig eingerichtet. Die Firmeneinrichtung kann erst nach Bestätigung der Speicherangaben abgeschlossen werden.</p> : null}
    {central && storage?.installation ? <dl className="space-y-1"><div><dt className="font-medium">Betreiber</dt><dd>{storage.installation.operator}</dd></div><div><dt className="font-medium">Datenbankstandort</dt><dd>{storage.installation.region}</dd></div><div><dt className="font-medium">Dokumentenablage</dt><dd>{storage.installation.documents}</dd></div><div><dt className="font-medium">Anmeldung und Kontodaten</dt><dd>{storage.installation.authentication}</dd></div></dl> : null}
    <p>{central
      ? 'Die Speicherangaben werden vom eingerichteten Firmendienst übermittelt. Ihre Auswahl gilt für die gesamte Firma und wird vor dem Abschluss dort bestätigt.'
      : 'Projekte, Angebote und Rechnungen dieser lokalen Version werden im Speicher dieses Browserprofils beziehungsweise der Desktop-App geführt. Eine automatische gemeinsame Bearbeitung auf mehreren Geräten ist damit nicht eingerichtet.'}</p>
    <p>{central
      ? 'Ein zusätzlich verbundener Projektordner ändert den Speicherort der zentralen Datenbank nicht.'
      : 'Ein Dokumentenordner wird separat verbunden. Der lokale Programmspeicher ist kein unabhängig gesichertes Dateiarchiv; planen Sie regelmäßige Sicherungen und Exporte ein.'}</p>
    <p className="text-xs leading-relaxed text-muted-foreground">Ein anderer Speicherort wird erst nach geprüfter Einrichtung und Datenübernahme aktiviert. Vorhandene Daten werden durch diese Firmeneinrichtung nicht verschoben.</p>
  </section>;
}

function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="block min-w-0 space-y-1.5"><span className="text-sm font-medium">{label}</span>{children}</label>; }
function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) { return <Field label={label}><div className="flex min-w-0 gap-2"><Input aria-label={label + ' auswählen'} type="color" className="w-14 shrink-0 p-1" value={value} onChange={event => onChange(event.target.value.toUpperCase())} /><Input aria-label={label + ' Farbwert'} value={value} maxLength={7} onChange={event => onChange(event.target.value.toUpperCase())} /></div></Field>; }
