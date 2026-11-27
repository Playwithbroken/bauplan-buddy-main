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
import { Building2, CheckCircle2, Eye, EyeOff, Loader2, UserPlus } from 'lucide-react';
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
                <PasswordField id="password" label="Passwort" shown={state.showPassword} toggle={() => state.setShowPassword(!state.showPassword)} disabled={state.isLoading} registration={register('password')} error={errors.password?.message} />
                <PasswordField id="confirmPassword" label="Passwort bestätigen" shown={state.showConfirmPassword} toggle={() => state.setShowConfirmPassword(!state.showConfirmPassword)} disabled={state.isLoading} registration={register('confirmPassword')} error={errors.confirmPassword?.message} />
              </div>
              <p className="text-xs text-muted-foreground">Mindestens 12 Zeichen. Verwenden Sie am besten eine lange, nur hier verwendete Passphrase.</p>

              <div className="flex items-start gap-3 rounded-lg border bg-muted/30 p-3">
                <input id="acceptTerms" type="checkbox" className="mt-1 h-4 w-4 accent-teal-700" disabled={state.isLoading || !registrationAvailable} {...register('acceptTerms')} />
                <div>
                  <p className="text-sm"><Label htmlFor="acceptTerms" className="inline font-normal">Ich bestätige, dass ich die Firma vertreten darf, und akzeptiere </Label>{legalConfigured ? <><a href={termsUrl} target="_blank" rel="noreferrer" className="text-teal-700 underline">AGB</a> sowie <a href={privacyUrl} target="_blank" rel="noreferrer" className="text-teal-700 underline">Datenschutzhinweise</a></> : <>AGB sowie Datenschutzhinweise</>}.</p>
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
    </main>
  );
};

type PasswordFieldProps = {
  id: string;
  label: string;
  shown: boolean;
  toggle: () => void;
  disabled: boolean;
  registration: UseFormRegisterReturn;
  error?: string;
};

const PasswordField = ({ id, label, shown, toggle, disabled, registration, error }: PasswordFieldProps) => (
  <div className="space-y-2">
    <Label htmlFor={id}>{label}</Label>
    <div className="relative">
      <Input id={id} type={shown ? 'text' : 'password'} autoComplete="new-password" className="pr-10" disabled={disabled} {...registration} />
      <button type="button" aria-label={shown ? 'Passwort verbergen' : 'Passwort anzeigen'} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" onClick={toggle} disabled={disabled}>
        {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
    {error && <p className="text-sm text-red-600">{error}</p>}
  </div>
);

export default CompanyRegistrationPage;
