import { useForm, type Resolver } from 'react-hook-form';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Separator } from '@/components/ui/separator';
import { Eye, EyeOff, Loader2, LogIn, Building2, BriefcaseBusiness } from 'lucide-react';
import { useLoginPageState } from '@/components/auth/useLoginPageState';
import { Link } from 'react-router-dom';
import { getEnvVar } from '@/utils/env';

const loginSchema = z.object({
  email: z.string().email('Bitte geben Sie eine gültige E-Mail-Adresse ein.'),
  password: z.string().min(6, 'Das Passwort muss mindestens 6 Zeichen haben.')
});

type LoginFormData = z.infer<typeof loginSchema>;

const loginResolver: Resolver<LoginFormData> = async (values) => {
  const parsed = loginSchema.safeParse(values);
  if (parsed.success) {
    return { values: parsed.data, errors: {} };
  }
  const fieldErrors: Record<string, { type: string; message: string }> = {};
  for (const issue of parsed.error.issues) {
    const key = String(issue.path[0] ?? '');
    if (key && !fieldErrors[key]) {
      fieldErrors[key] = { type: issue.code, message: issue.message };
    }
  }
  return { values: {}, errors: fieldErrors };
};

const LoginPage = () => {
  const centralMode = getEnvVar('VITE_USE_API', 'false') === 'true';
  const {
    showPassword,
    setShowPassword,
    isLoading,
    error,
    notice,
    demoCredentials: localCredentials,
    submitLogin,
    quickLogin,
  } = useLoginPageState();

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isValid }
  } = useForm<LoginFormData>({
    resolver: loginResolver,
    mode: 'onChange',
    defaultValues: {
      email: centralMode ? "" : "admin@bauplan.de",
      password: centralMode ? "" : "admin123",
    },
  });

  const onSubmit = async (data: LoginFormData) => {
    await submitLogin(data.email, data.password);
  };

  const fillLocalCredentials = (email: string, password: string) => {
    setValue("email", email, { shouldValidate: true });
    setValue("password", password, { shouldValidate: true });
  };

  const handleQuickLogin = async (email: string, password: string) => {
    await quickLogin(email, password);
  };

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-background">
      <div className="flex min-h-screen flex-col lg:flex-row">
        <div className="flex w-full flex-1 flex-col justify-center px-6 py-10 sm:px-10 lg:w-1/2 lg:px-16">
          <div className="mx-auto w-full max-w-md space-y-6">
            <div className="space-y-3 text-center">
              <div className="flex items-center justify-center">
                <Building2 className="h-12 w-12 text-blue-600" />
              </div>
              <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Bauplan Buddy</h1>
              <p className="text-gray-600 dark:text-gray-400">{centralMode ? 'Sicher bei Ihrer Firma anmelden' : 'Lokale Desktop-Version anmelden'}</p>
            </div>

            <Card>
              <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col">
                <CardHeader className="space-y-1 text-center">
                  <CardTitle className="text-2xl">Anmeldung</CardTitle>
                  <CardDescription>{centralMode ? 'Mit Ihrem Firmenkonto fortfahren' : 'Mit lokalem Konto fortfahren'}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {notice && !error && <Alert role="status"><AlertDescription>{notice}</AlertDescription></Alert>}
                  {error && (
                    <Alert variant="destructive">
                      <AlertDescription>{error}</AlertDescription>
                    </Alert>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="email">E-Mail</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="E-Mail-Adresse eingeben"
                      disabled={isLoading}
                      autoComplete="username"
                      {...register('email')}
                    />
                    {errors.email && (
                      <p className="text-sm text-red-600">{errors.email.message}</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between"><Label htmlFor="password">Passwort</Label>{centralMode ? <Link to="/forgot-password" className="text-xs font-medium text-teal-700 underline">Passwort vergessen?</Link> : null}</div>
                    <div className="relative">
                      <Input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        placeholder="Passwort eingeben"
                        disabled={isLoading}
                        autoComplete="current-password"
                        {...register('password')}
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? 'Passwort verbergen' : 'Passwort anzeigen'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700"
                        onClick={() => setShowPassword(!showPassword)}
                        disabled={isLoading}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {errors.password && (
                      <p className="text-sm text-red-600">{errors.password.message}</p>
                    )}
                  </div>

                </CardContent>

                <CardFooter className="flex flex-col space-y-4">
                  <Button type="submit" className="w-full" disabled={isLoading || !isValid}>
                    {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <LogIn className="mr-2 h-4 w-4" />}
                    {isLoading ? 'Anmeldung läuft...' : 'Anmelden'}
                  </Button>

                  <p className="text-center text-sm text-gray-600">
                    {centralMode ? <>Noch keine Firma? <Link to="/register" className="font-medium text-teal-700 underline">Jetzt einrichten</Link></> : 'Lokale Konten bleiben von produktiven Web-Konten getrennt.'}
                  </p>
                </CardFooter>
              </form>
            </Card>

            {!centralMode && <Card className="border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-900/20">
              <CardHeader>
                <CardTitle className="text-sm text-blue-800 dark:text-blue-200">Lokale Konten</CardTitle>
                <CardDescription className="text-blue-600 dark:text-blue-300">
                  Rolle wählen und lokale Zugangsdaten übernehmen
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  {localCredentials.map((cred) => (
                    <Button
                      key={cred.role}
                      variant="outline"
                      size="sm"
                      onClick={() => fillLocalCredentials(cred.email, cred.password)}
                      className="justify-start text-xs"
                      disabled={isLoading}
                    >
                      {cred.role}
                    </Button>
                  ))}
                </div>

                <Separator />

                <Button
                  onClick={() => handleQuickLogin("admin@bauplan.de", "admin123")}
                  className="w-full bg-green-600 text-white hover:bg-green-700"
                  disabled={isLoading}
                >
                  {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <LogIn className="mr-2 h-4 w-4" />}
                  {isLoading ? 'Anmeldung läuft...' : 'Als Admin zum Dashboard'}
                </Button>
              </CardContent>
            </Card>}

            <div className="lg:hidden">
              <div className="rounded-2xl border bg-muted/50 p-6 text-center">
                <h2 className="text-lg font-semibold">Baustellen-Insights</h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  Behalten Sie Fortschritt, Budgets und Termine auch unterwegs im Blick.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="relative hidden lg:flex lg:w-1/2">
          <div className="absolute inset-0">
            <div className="h-full w-full bg-[#123c3f]" />
            <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.06)_1px,transparent_1px)] bg-[size:48px_48px]" />
          </div>
          <div className="relative z-10 flex h-full w-full flex-col justify-between p-12 text-white">
            <div className="space-y-6">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1 text-sm font-medium text-white/90 ring-1 ring-white/15">
                <BriefcaseBusiness className="h-4 w-4" /> {centralMode ? 'Ihr zentraler Firmenarbeitsplatz' : 'Lokale Desktop-Version'}
              </span>
              <h2 className="text-4xl font-semibold leading-tight">{centralMode ? 'Büro und Baustelle. Klar verbunden.' : 'Baualltag lokal im Griff.'}</h2>
              <p className="max-w-sm text-base text-white/80">
                {centralMode ? 'Projekte, Belege und Termine Ihrer Firma – mit Zugang passend zu Ihrer Rolle.' : 'Projekte, Angebote, Rechnungen, Termine und Dokumente bleiben lokal auf dem Desktop verfügbar.'}
              </p>
            </div>
            <div className="rounded-xl border border-white/15 bg-white/10 p-6 shadow-2xl backdrop-blur">
              <p className="text-sm uppercase tracking-wide text-white/70">Ihr Arbeitstag beginnt hier</p>
              <p className="mt-4 text-base font-medium">Anmelden. Überblick gewinnen. Gemeinsam arbeiten.</p>
              <p className="mt-3 text-sm leading-relaxed text-white/80">Persönliche Termine und Firmendaten werden erst nach erfolgreicher Anmeldung angezeigt. Dieser Bereich enthält keine Kontodaten.</p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
};

export default LoginPage;
