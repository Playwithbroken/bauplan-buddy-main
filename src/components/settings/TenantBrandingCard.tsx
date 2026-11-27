import { useEffect, useRef, useState } from 'react';
import { Building2, Save, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { BillingProfile, PrintSettings } from '@/components/settings/printSettingsTypes';
import { useAuth } from '@/contexts/AuthContext';
import brandingService, { getContrastRatio } from '@/services/brandingService';
import { applyOrganizationProfile, organizationProfileApi, type OrganizationProfile } from '@/services/api/organizationProfile.api';
import { apiClient } from '@/services/apiClient';
import { getEnvVar } from '@/utils/env';
import CompanyProfileDialog from './CompanyProfileDialog';

type Props = { billingProfile: BillingProfile; printSettings: PrintSettings };
type Colors = { primary: string; secondary: string; accent: string };
const defaults: Colors = { primary: '#0F766E', secondary: '#334155', accent: '#0EA5E9' };
const validColors = (colors: Colors) => Object.values(colors).every(color => /^#[0-9A-F]{6}$/i.test(color));
const profileColors = (profile: OrganizationProfile): Colors => ({ primary: profile.primaryColor, secondary: profile.secondaryColor, accent: profile.accentColor });
const usableProfile = (profile: OrganizationProfile | null | undefined): profile is OrganizationProfile => Boolean(profile && typeof profile.name === 'string' && profile.name.trim() && validColors(profileColors(profile)));
const localColors = (): Colors => {
  try { return { primary: localStorage.getItem('bauplan_primary_color') || defaults.primary, secondary: localStorage.getItem('bauplan_secondary_color') || defaults.secondary, accent: localStorage.getItem('bauplan_accent_color') || defaults.accent }; }
  catch { return { ...defaults }; }
};

export default function TenantBrandingCard(props: Props) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const central = getEnvVar('VITE_USE_API', 'false') === 'true';
  if (central && (isLoading || !isAuthenticated || !user?.organizationId || user.status !== 'ACTIVE' || !['ADMIN', 'MANAGER', 'USER'].includes(user.role))) {
    return <Card><CardContent className="p-5"><p role="status">{isLoading ? 'Firmenkonto wird geladen…' : 'Für den Firmenauftritt ist ein aktives Firmenkonto erforderlich.'}</p></CardContent></Card>;
  }
  return <BrandingEditor key={`${central}:${user?.organizationId}:${user?.id}:${user?.role}`} {...props} central={central} organizationId={user?.organizationId} editable={!central || Boolean(user && ['ADMIN', 'MANAGER'].includes(user.role))} />;
}

function BrandingEditor({ billingProfile, printSettings, central, organizationId, editable }: Props & { central: boolean; organizationId?: string; editable: boolean }) {
  const [colors, setColors] = useState<Colors>(() => central ? { ...defaults } : localColors());
  const [baseline, setBaseline] = useState(() => JSON.stringify(colors));
  const [profile, setProfile] = useState<OrganizationProfile | null>(null);
  const [loading, setLoading] = useState(central); const [saving, setSaving] = useState(false);
  const [needsReload, setNeedsReload] = useState(false); const [revision, setRevision] = useState(0);
  const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);
  const active = useRef(true); const writing = useRef(false); const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);
  useEffect(() => {
    if (!central) return;
    let current = true; const identity = apiClient.captureIdentity();
    setLoading(true); setProfile(null); setError(''); setNotice('');
    const load = async () => {
      try {
        if (!organizationId || apiClient.getOrganizationId() !== organizationId) throw new Error('company_identity_changed');
        const next = await organizationProfileApi.get();
        if (!current || !active.current) return;
        if (!identity() || !usableProfile(next)) throw new Error('company_profile_invalid');
        if (revision > 0) applyOrganizationProfile(next, `org:${organizationId}`);
        setProfile(next); setColors(profileColors(next)); setBaseline(JSON.stringify(profileColors(next))); setNeedsReload(false);
      } catch { if (current && active.current) { setNeedsReload(true); setError('Der Firmenauftritt konnte nicht sicher geladen werden. Bitte erneut laden.'); } }
      finally { if (current && active.current) setLoading(false); }
    };
    void load(); return () => { current = false; };
  }, [central, organizationId, revision]);
  const colorsValid = validColors(colors); const dirty = JSON.stringify(colors) !== baseline;
  const updateColor = (key: keyof Colors, value: string) => {
    if (!editable || loading || writing.current || profileOpen) return;
    setColors(current => ({ ...current, [key]: value.toUpperCase() })); setNotice('');
  };
  const save = async () => {
    if (!editable || !colorsValid || loading || writing.current || needsReload || profileOpen || (central && !profile)) return;
    const selected = { ...colors }; const identity = apiClient.captureIdentity();
    writing.current = true; setSaving(true); setError(''); setNotice('');
    try {
      if (central) {
        if (!organizationId || apiClient.getOrganizationId() !== organizationId) throw new Error('company_identity_changed');
        const next = await organizationProfileApi.update({ primaryColor: selected.primary, secondaryColor: selected.secondary, accentColor: selected.accent });
        if (!active.current) return;
        if (!identity() || !usableProfile(next) || Object.keys(selected).some(key => profileColors(next)[key as keyof Colors].toUpperCase() !== selected[key as keyof Colors].toUpperCase())) throw new Error('company_save_unconfirmed');
        applyOrganizationProfile(next, `org:${organizationId}`); setProfile(next);
      } else {
        brandingService.saveBranding({ companyName: billingProfile.supplierName || 'Bauplan Buddy', companyLogo: printSettings.logoDataUrl || undefined, primaryColor: selected.primary, secondaryColor: selected.secondary, accentColor: selected.accent });
      }
      setBaseline(JSON.stringify(selected)); setNotice(central ? 'Firmenfarben zentral gespeichert.' : 'Firmenfarben auf diesem Gerät gespeichert.');
    } catch { if (active.current) { if (central) setNeedsReload(true); setError(central ? 'Die Speicherung wurde nicht bestätigt. Ihre Farbauswahl bleibt erhalten. Bitte den gespeicherten Firmenauftritt neu laden und prüfen, bevor Sie erneut speichern.' : 'Die Firmenfarben konnten auf diesem Gerät nicht gespeichert werden.'); } }
    finally { writing.current = false; if (active.current) setSaving(false); }
  };
  const reload = () => {
    if (writing.current || loading || profileOpen) return;
    if (dirty && !window.confirm('Ihre nicht gespeicherte Farbauswahl wird durch den gespeicherten Firmenauftritt ersetzt. Möchten Sie neu laden?')) return;
    setRevision(value => value + 1);
  };
  const name = central ? profile?.legalName || profile?.name : billingProfile.supplierName;
  const address = central ? [profile?.street, [profile?.postalCode, profile?.city].filter(Boolean).join(' ')].filter(Boolean).join('\n') : billingProfile.supplierAddress;
  const logo = central ? profile?.logoUrl : printSettings.logoDataUrl;
  return <Card className="dialog-container min-w-0 [overflow-wrap:anywhere]">
    <CardHeader><CardTitle className="flex items-start gap-2 text-lg"><Building2 aria-hidden className="h-5 w-5 shrink-0" />Firmenauftritt</CardTitle><p className="text-sm text-muted-foreground">Firmenfarben für Web, Programm und neue Belege. Name, Anschrift und Logo stammen aus Ihrem Firmenprofil.</p></CardHeader>
    <CardContent className="min-w-0 space-y-5 p-5">
      {loading ? <p role="status">Gespeicherter Firmenauftritt wird geladen…</p> : null}
      {!loading && (!central || profile) ? <>
        <div className="grid min-w-0 gap-5 dialog-md:grid-cols-[180px_1fr]">
          <div className="flex min-h-32 min-w-0 items-center justify-center rounded-lg border bg-white p-5">{logo ? <img src={logo} alt="Vorschau des Firmenlogos" className="max-h-28 max-w-full object-contain" /> : <p className="text-center text-sm text-slate-600">Noch kein Logo hinterlegt</p>}</div>
          <div className="min-w-0 space-y-4"><div><p className="text-xl font-semibold">{name || 'Firmenname fehlt'}</p><p className="whitespace-pre-line text-sm text-muted-foreground">{address || 'Firmenanschrift fehlt'}</p></div>
            <fieldset disabled={!editable || saving || profileOpen} className="grid min-w-0 gap-3 dialog-md:grid-cols-3"><legend className="sr-only">Firmenfarben</legend>
              {([['primary', 'Primärfarbe'], ['secondary', 'Sekundärfarbe'], ['accent', 'Akzentfarbe']] as const).map(([key, label]) => <label key={key} className="min-w-0 space-y-2"><span className="text-sm font-medium">{label}</span><div className="flex min-w-0 gap-2"><input aria-label={`${label} auswählen`} type="color" value={/^#[0-9A-F]{6}$/i.test(colors[key]) ? colors[key] : defaults[key]} onChange={event => updateColor(key, event.target.value)} className="h-11 w-12 shrink-0 cursor-pointer rounded border" /><Input aria-label={label} aria-invalid={!/^#[0-9A-F]{6}$/i.test(colors[key])} value={colors[key]} maxLength={7} onChange={event => updateColor(key, event.target.value)} /></div></label>)}
            </fieldset>
            <div aria-label="Vorschau der Firmenfarben" className="flex min-w-0 flex-wrap gap-2 rounded-md border p-3">{([['primary', 'Primäre Aktion'], ['secondary', 'Navigation'], ['accent', 'Hervorhebung']] as const).map(([key, label]) => <span key={key} className="rounded px-3 py-1 text-sm font-medium" style={{ backgroundColor: colorsValid ? colors[key] : defaults[key], color: getContrastRatio(colorsValid ? colors[key] : defaults[key], '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#0F172A' }}>{label}</span>)}</div>
            <p className="text-xs leading-relaxed text-muted-foreground">Für lesbare Bedienelemente passt die Oberfläche sehr helle Farben an. Ihre gespeicherten Firmenfarben bleiben erhalten.</p>
          </div>
        </div>
        {!editable ? <p className="text-sm text-muted-foreground">Firmenfarben können Administration und Projektleitung ändern.</p> : null}
        {!colorsValid ? <p role="alert" className="text-sm text-destructive">Farben vollständig im Format #RRGGBB angeben.</p> : null}
      </> : null}
      <div className="flex flex-col items-stretch gap-3 dialog-sm:flex-row dialog-sm:flex-wrap dialog-sm:items-center [&>button]:h-auto [&>button]:min-h-11 [&>button]:whitespace-normal [&>button]:py-3">
        {editable && (!central || profile) ? <Button onClick={() => void save()} disabled={!colorsValid || saving || loading || needsReload || profileOpen}><Save aria-hidden className="h-4 w-4" />{saving ? 'Wird gespeichert…' : 'Firmenfarben speichern'}</Button> : null}
        {central && editable && profile ? <Button variant="outline" disabled={loading || saving || needsReload || profileOpen} onClick={() => {
          if (writing.current || (dirty && !window.confirm('Nicht gespeicherte Firmenfarben verwerfen und das Firmenprofil bearbeiten?'))) return;
          setColors(profileColors(profile)); setBaseline(JSON.stringify(profileColors(profile))); setProfileOpen(true);
        }}>Firmenprofil bearbeiten</Button> : null}
        {central ? <Button variant="outline" disabled={loading || saving || profileOpen} onClick={reload}>Gespeicherten Firmenauftritt neu laden</Button> : null}
      </div>
      {error ? <p role="alert" ref={errorRef} tabIndex={-1} className="text-sm text-destructive">{error}</p> : null}
      {notice ? <p role="status" className="flex items-start gap-2 text-sm"><ShieldCheck aria-hidden className="h-4 w-4 shrink-0" />{notice}</p> : null}
      <CompanyProfileDialog open={profileOpen} onOpenChange={setProfileOpen} onSaved={next => { setProfile(next); setColors(profileColors(next)); setBaseline(JSON.stringify(profileColors(next))); setNeedsReload(false); setNotice('Firmenprofil zentral gespeichert.'); }} onReloaded={next => { setProfile(next); setColors(profileColors(next)); setBaseline(JSON.stringify(profileColors(next))); setNeedsReload(false); setNotice('Gespeichertes Firmenprofil neu geladen.'); }} />
    </CardContent>
  </Card>;
}
