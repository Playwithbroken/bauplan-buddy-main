import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm, type UseFormRegisterReturn } from 'react-hook-form';
import { zodResolver } from '@/lib/zodResolver';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Building2, CheckCircle2, FileText, Loader2, ShieldCheck, UserPlus, X } from 'lucide-react';
import { PasswordVisibilityToggle } from '@/components/ui/password-visibility-toggle';
import { useRegisterPageState } from '@/components/auth/useRegisterPageState';
import { getEnvVar } from '@/utils/env';

const registerSchema = z.object({
  companyName: z.string().trim().min(2, 'Bitte geben Sie den Firmennamen ein.').max(160),
  name: z.string().trim().min(2, 'Bitte geben Sie Ihren vollständigen Namen ein.').max(200),
  email: z.string().trim().email('Bitte geben Sie eine gültige E-Mail-Adresse ein.'),
  password: z.string().min(12, 'Das Passwort muss mindestens 12 Zeichen enthalten.').max(128),
  confirmPassword: z.string(),
  acceptTerms: z.boolean().refine((accepted) => accepted, 'Bitte stimmen Sie den Bedingungen zu.'),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Die Passwörter stimmen nicht überein.',
  path: ['confirmPassword'],
});

type RegisterFormData = z.infer<typeof registerSchema>;
type RegistrationStatus = { available: boolean; termsUrl: string | null; privacyUrl: string | null; termsVersion: string | null; privacyVersion: string | null };

const CompanyRegistrationPage = () => {
  const state = useRegisterPageState();
  const centralMode = getEnvVar('VITE_USE_API', 'false') === 'true';
  const apiUrl = (getEnvVar('VITE_API_URL', '/api') || '/api').replace(/\/+$/, '');
  const [serverStatus, setServerStatus] = useState<RegistrationStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(centralMode);
  const [legalPreview, setLegalPreview] = useState<'terms' | 'privacy' | null>(null);
  useEffect(() => {
    if (!legalPreview) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLegalPreview(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [legalPreview]);
  useEffect(() => {
    if (!centralMode) { setStatusLoading(false); return; }
    let active = true;
    void fetch(`${apiUrl}/auth/registration-status`, { headers: { Accept: 'application/json' }, cache: 'no-store' })
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload?.data) throw new Error('registration_status_unavailable');
        if (active) setServerStatus(payload.data as RegistrationStatus);
      })
      .catch(() => { if (active) setServerStatus(null); })
      .finally(() => { if (active) setStatusLoading(false); });
    return () => { active = false; };
  }, [apiUrl, centralMode]);
  const termsUrl = serverStatus?.termsUrl || '';
  const privacyUrl = serverStatus?.privacyUrl || '';
  const legalConfigured = termsUrl.startsWith('https://') && privacyUrl.startsWith('https://');
  const registrationAvailable = !centralMode || Boolean(serverStatus?.available && legalConfigured);
  const { register, handleSubmit, formState: { errors, isValid } } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    mode: 'onChange',
    defaultValues: { companyName: '', name: '', email: '', password: '', confirmPassword: '', acceptTerms: false },
  });

  const onSubmit = (data: RegisterFormData) => {
    // Enter/programmatic submission must obey the same server gate as the button.
    if (statusLoading || !registrationAvailable || state.isLoading) return;
    return state.submitRegistration(data.companyName, data.name, data.email, data.password);
  };

  if (state.success) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
        <Card className="w-full max-w-lg border-emerald-200 shadow-xl">
          <CardHeader className="text-center">
            <CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-emerald-600" />
            <CardTitle>Firma erfolgreich angelegt</CardTitle>
            <CardDescription>{state.success}</CardDescription>
          </CardHeader>
          <CardFooter><Button asChild className="w-full"><Link to="/login">Zur Anmeldung</Link></Button></CardFooter>
        </Card>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 via-white to-teal-50 p-4 dark:from-slate-950 dark:via-slate-900 dark:to-teal-950">
      <div className="w-full max-w-xl space-y-6 py-8">
        <header className="text-center">
          <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-lg"><Building2 className="h-7 w-7" /></span>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Neue Firma einrichten</h1>
          <p className="mt-2 text-slate-600 dark:text-slate-300">Sie werden als erster Administrator angelegt und führen danach das Firmen-Setup durch.</p>
        </header>

        <Card className="shadow-xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><UserPlus className="h-5 w-5" />Firmenkonto erstellen</CardTitle>
            <CardDescription>Firmen- und Kontodaten sicher erfassen</CardDescription>
          </CardHeader>
          <form onSubmit={handleSubmit(onSubmit)}>
            <CardContent className="space-y-4">
              {state.error && <Alert variant="destructive"><AlertDescription>{state.error}</AlertDescription></Alert>}
              {centralMode && statusLoading && <Alert><AlertDescription>Die Registrierungsfreigabe wird geprüft …</AlertDescription></Alert>}
              {centralMode && !statusLoading && !registrationAvailable && <Alert><AlertDescription>Die öffentliche Firmenregistrierung ist noch nicht freigeschaltet. AGB, Datenschutzhinweise und die Produktivkonfiguration müssen zuerst veröffentlicht werden.</AlertDescription></Alert>}

              <div className="space-y-2">
                <Label htmlFor="companyName">Firmenname</Label>
                <Input id="companyName" autoComplete="organization" placeholder="Mustermann Bau GmbH" disabled={state.isLoading} {...register('companyName')} />
                {errors.companyName && <p className="text-sm text-red-600">{errors.companyName.message}</p>}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="name">Ihr vollständiger Name</Label>
                  <Input id="name" autoComplete="name" placeholder="Max Mustermann" disabled={state.isLoading} {...register('name')} />
                  {errors.name && <p className="text-sm text-red-600">{errors.name.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Geschäftliche E-Mail</Label>
                  <Input id="email" type="email" autoComplete="email" placeholder="max@firma.de" disabled={state.isLoading} {...register('email')} />
                  {errors.email && <p className="text-sm text-red-600">{errors.email.message}</p>}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <PasswordField id="password" label="Passwort" shown={state.showPassword} onShownChange={state.setShowPassword} disabled={state.isLoading} registration={register('password')} error={errors.password?.message} />
                <PasswordField id="confirmPassword" label="Passwort bestätigen" shown={state.showConfirmPassword} onShownChange={state.setShowConfirmPassword} disabled={state.isLoading} registration={register('confirmPassword')} error={errors.confirmPassword?.message} />
              </div>
              <p className="text-xs text-muted-foreground">Mindestens 12 Zeichen. Verwenden Sie am besten eine lange, nur hier verwendete Passphrase.</p>

              <div className="flex items-start gap-3 rounded-lg border bg-muted/30 p-3">
                <input id="acceptTerms" type="checkbox" className="mt-1 h-4 w-4 accent-teal-700" disabled={state.isLoading || !registrationAvailable} {...register('acceptTerms')} />
                <div>
                  <p className="text-sm">
                    <Label htmlFor="acceptTerms" className="inline font-normal">Ich bestätige, dass ich die Firma vertreten darf, und akzeptiere </Label>
                    {legalConfigured ? (
                      <>
                        <a href={termsUrl} target="_blank" rel="noreferrer" className="font-medium text-teal-700 underline hover:text-teal-800">AGB</a>
                        {' sowie '}
                        <a href={privacyUrl} target="_blank" rel="noreferrer" className="font-medium text-teal-700 underline hover:text-teal-800">Datenschutzhinweise</a>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setLegalPreview('terms')}
                          style={{ minHeight: 'auto', minWidth: 'auto', padding: 0 }}
                          className="inline border-0 bg-transparent font-medium text-teal-700 underline hover:text-teal-800"
                        >
                          AGB
                        </button>
                        {' sowie '}
                        <button
                          type="button"
                          onClick={() => setLegalPreview('privacy')}
                          style={{ minHeight: 'auto', minWidth: 'auto', padding: 0 }}
                          className="inline border-0 bg-transparent font-medium text-teal-700 underline hover:text-teal-800"
                        >
                          Datenschutzhinweise
                        </button>
                      </>
                    )}
                    .
                  </p>
                  {errors.acceptTerms && <p className="mt-1 text-sm text-red-600">{errors.acceptTerms.message}</p>}
                </div>
              </div>
            </CardContent>
            <CardFooter className="flex flex-col gap-4">
              <Button type="submit" className="w-full bg-teal-700 hover:bg-teal-800" disabled={state.isLoading || !isValid || !registrationAvailable}>
                {state.isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserPlus className="mr-2 h-4 w-4" />}
                {state.isLoading ? 'Firma wird angelegt …' : 'Firma und Administratorkonto anlegen'}
              </Button>
              <p className="text-center text-sm text-muted-foreground">Bereits registriert? <Link to="/login" className="font-medium text-teal-700 underline">Zur Anmeldung</Link></p>
            </CardFooter>
          </form>
        </Card>
      </div>

      {legalPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-preview-title"
          onClick={() => setLegalPreview(null)}
        >
          <Card className="w-full max-w-lg shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
              <div className="space-y-1">
                <CardTitle id="legal-preview-title" className="flex items-center gap-2 text-lg">
                  {legalPreview === 'terms' ? <FileText className="h-5 w-5 text-teal-700" /> : <ShieldCheck className="h-5 w-5 text-teal-700" />}
                  {legalPreview === 'terms' ? 'Allgemeine Geschäftsbedingungen (AGB)' : 'Datenschutzhinweise (DSGVO)'}
                </CardTitle>
                <CardDescription>
                  {legalPreview === 'terms'
                    ? 'Übersicht zu Nutzung, Firmenkonto und Verantwortlichkeiten in Bauplan Buddy.'
                    : 'Übersicht zur Verarbeitung von Konto- und Projektdaten gemäß DSGVO.'}
                </CardDescription>
              </div>
              <button
                type="button"
                aria-label="Schließen"
                onClick={() => setLegalPreview(null)}
                style={{ minHeight: '28px', minWidth: '28px', height: '28px', width: '28px', padding: 0 }}
                className="inline-flex shrink-0 items-center justify-center rounded-md border-0 bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent className="max-h-[60vh] space-y-3 overflow-y-auto text-sm text-muted-foreground">
              {legalPreview === 'terms' ? (
                <>
                  <p><strong className="text-foreground">1. Geltungsbereich &amp; Firmenkonto:</strong> Bauplan Buddy richtet sich an Bau- und Handwerksbetriebe. Das registrierende Administratorkonto verwaltet Benutzer, Rollen und Zugriffsrechte innerhalb des eigenen Mandanten.</p>
                  <p><strong className="text-foreground">2. Leistungsumfang:</strong> Die Anwendung unterstützt Angebote, Projekte, Auftragsbestätigungen, Abschlags- und Schlussrechnungen, Termin- und Einsatzplanung sowie kaufmännische Auswertungen.</p>
                  <p><strong className="text-foreground">3. Zugangsdaten &amp; Sicherheit:</strong> Zugangsdaten sind vertraulich zu behandeln und durch ein starkes Passwort (mindestens 12 Zeichen) zu schützen.</p>
                  <p><strong className="text-foreground">4. Mandantendaten:</strong> Alle erfassten Geschäfts- und Projektdaten verbleiben im Eigentum des jeweiligen Betriebs.</p>
                </>
              ) : (
                <>
                  <p><strong className="text-foreground">1. Verarbeitete Daten:</strong> Zur Einrichtung und Nutzung des Firmenkontos werden Firmenname, Name, geschäftliche E-Mail-Adresse, Rollen sowie von Ihnen erfasste Projekt- und Belegdaten verarbeitet.</p>
                  <p><strong className="text-foreground">2. Zweck &amp; Rechtsgrundlage:</strong> Die Verarbeitung erfolgt zur Bereitstellung der Anwendung und Vertragserfüllung (Art. 6 Abs. 1 lit. b DSGVO) sowie zur Systemsicherheit (Art. 6 Abs. 1 lit. f DSGVO).</p>
                  <p><strong className="text-foreground">3. Mandantentrennung &amp; Zugriffsschutz:</strong> Daten werden strikt pro Firma getrennt gespeichert und rollenbasiert abgesichert.</p>
                  <p><strong className="text-foreground">4. Betroffenenrechte:</strong> Sie haben das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und Datenübertragbarkeit.</p>
                </>
              )}
              {centralMode && !legalConfigured && (
                <Alert>
                  <AlertDescription>
                    Hinweis: Dies ist die integrierte Vorschau. Für den öffentlichen Produktivbetrieb werden zusätzlich die final veröffentlichten HTTPS-Rechtsdokumente im Server hinterlegt.
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
            <CardFooter className="flex justify-end">
              <Button type="button" variant="outline" onClick={() => setLegalPreview(null)}>
                Schließen
              </Button>
            </CardFooter>
          </Card>
        </div>
      )}
    </main>
  );
};

type PasswordFieldProps = {
  id: string;
  label: string;
  shown: boolean;
  onShownChange: (shown: boolean) => void;
  disabled: boolean;
  registration: UseFormRegisterReturn;
  error?: string;
};

const PasswordField = ({ id, label, shown, onShownChange, disabled, registration, error }: PasswordFieldProps) => (
  <div className="space-y-2">
    <Label htmlFor={id}>{label}</Label>
    <div className="relative">
      <Input id={id} type={shown ? 'text' : 'password'} autoComplete="new-password" className={shown ? 'pr-16' : 'pr-10'} disabled={disabled} {...registration} />
      <PasswordVisibilityToggle shown={shown} onShownChange={onShownChange} disabled={disabled} />
    </div>
    {error && <p className="text-sm text-red-600">{error}</p>}
  </div>
);

export default CompanyRegistrationPage;
