import { probeRabbitMq } from '@bauplan/messaging';

export type CoreServiceName = 'quote' | 'project' | 'procurement' | 'delivery' | 'invoice';
export type CoreServiceReadiness = { service: CoreServiceName; ready: boolean; status: number | null };
export type DatabaseMigrationReadiness = { ready: boolean; expected: string; applied: boolean };
export type MessagingReadiness = { ready: boolean; configured: boolean };
export type AuthenticationReadiness = { ready: boolean; configured: boolean };

export const EXPECTED_DATABASE_MIGRATION = '20261127120000_company_storage_confirmation';

type MigrationDatabase = {
  $queryRawUnsafe<T>(query: string, ...values: unknown[]): Promise<T>;
};

const defaults: Record<CoreServiceName, string> = {
  quote: 'http://localhost:4001',
  project: 'http://localhost:4002',
  procurement: 'http://localhost:4003',
  delivery: 'http://localhost:4004',
  invoice: 'http://localhost:4005',
};

const hasValue = (value: string | undefined) => Boolean(value?.trim());
const validUrl = (value: string | undefined, protocols: string[]) => {
  if (!hasValue(value)) return false;
  try { return protocols.includes(new URL(value as string).protocol); } catch { return false; }
};

const deploymentReadiness = (environment: NodeJS.ProcessEnv) => {
  const production = environment.NODE_ENV === 'production';
  const missing: string[] = [];
  const invalid: string[] = [];
  if (!production) return { production, configured: true, missing, invalid };

  for (const key of ['DATABASE_URL', 'RABBITMQ_URL', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'APP_URL', 'GATEWAY_URL'] as const) {
    if (!hasValue(environment[key])) missing.push(key);
  }
  const corsOrigins = environment.CORS_ORIGINS || environment.CORS_ORIGIN;
  if (!hasValue(corsOrigins)) missing.push('CORS_ORIGINS');
  if (!hasValue(environment.TRUST_PROXY_HOPS)) missing.push('TRUST_PROXY_HOPS');

  if (hasValue(environment.DATABASE_URL) && !validUrl(environment.DATABASE_URL, ['postgres:', 'postgresql:'])) invalid.push('DATABASE_URL');
  if (hasValue(environment.RABBITMQ_URL) && !validUrl(environment.RABBITMQ_URL, ['amqp:', 'amqps:'])) invalid.push('RABBITMQ_URL');
  for (const key of ['SUPABASE_URL', 'APP_URL', 'GATEWAY_URL'] as const) {
    if (hasValue(environment[key]) && !validUrl(environment[key], ['https:'])) invalid.push(key);
  }
  if (hasValue(corsOrigins) && (corsOrigins as string).split(',').some((origin) => !validUrl(origin.trim(), ['https:']))) invalid.push('CORS_ORIGINS');
  const proxyHops = Number(environment.TRUST_PROXY_HOPS);
  if (hasValue(environment.TRUST_PROXY_HOPS) && (!Number.isInteger(proxyHops) || proxyHops < 1)) invalid.push('TRUST_PROXY_HOPS');

  return { production, configured: missing.length === 0 && invalid.length === 0, missing, invalid };
};

export const gatewayReadinessConfig = (environment: NodeJS.ProcessEnv = process.env) => ({
  authConfigured: Boolean(environment.SUPABASE_URL?.trim() && (environment.SUPABASE_SERVICE_ROLE_KEY?.trim() || environment.SUPABASE_KEY?.trim())),
  deployment: deploymentReadiness(environment),
  registration: (() => {
    const enabled = environment.REGISTRATION_ENABLED === 'true';
    const required = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'APP_URL', 'TERMS_VERSION', 'PRIVACY_VERSION', 'TERMS_URL', 'PRIVACY_URL'] as const;
    const missing = required.filter((key) => {
      const value = environment[key]?.trim();
      if (!value) return true;
      if (key !== 'APP_URL' && key !== 'TERMS_URL' && key !== 'PRIVACY_URL') return false;
      try {
        const parsed = new URL(value);
        if (parsed.protocol === 'https:') return false;
        return !(key === 'APP_URL' && environment.NODE_ENV !== 'production' && parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname));
      } catch { return true; }
    });
    return { enabled, configured: missing.length === 0, missing };
  })(),
  services: (Object.keys(defaults) as CoreServiceName[]).map((service) => ({
    service,
    url: (environment[`${service.toUpperCase()}_SERVICE_URL`] ?? defaults[service]).replace(/\/+$/, ''),
  })),
});

export const probeCoreServices = async (
  services: ReturnType<typeof gatewayReadinessConfig>['services'],
  fetcher: typeof fetch = fetch,
): Promise<CoreServiceReadiness[]> => Promise.all(services.map(async ({ service, url }) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3_000);
  try {
    const response = await fetcher(`${url}/ready`, { signal: controller.signal });
    return { service, ready: response.ok, status: response.status };
  } catch {
    return { service, ready: false, status: null };
  } finally {
    clearTimeout(timeout);
  }
}));

export const probeDatabaseMigration = async (
  database: MigrationDatabase,
  expected = EXPECTED_DATABASE_MIGRATION,
): Promise<DatabaseMigrationReadiness> => {
  try {
    const rows = await database.$queryRawUnsafe<Array<{ finished_at: Date | null; rolled_back_at: Date | null }>>(
      'SELECT "finished_at", "rolled_back_at" FROM "_prisma_migrations" WHERE "migration_name" = $1 ORDER BY "started_at" DESC LIMIT 1',
      expected,
    );
    const applied = rows.length === 1 && rows[0].finished_at != null && rows[0].rolled_back_at == null;
    return { ready: applied, expected, applied };
  } catch {
    return { ready: false, expected, applied: false };
  }
};

export const probeMessaging = async (
  url: string | undefined,
  probe: (value: string) => Promise<boolean> = probeRabbitMq,
): Promise<MessagingReadiness> => {
  const configured = Boolean(url?.trim());
  if (!configured) return { ready: false, configured: false };
  return { ready: await probe(url as string), configured: true };
};

export const probeAuthentication = async (
  url: string | undefined,
  key: string | undefined,
  fetcher: typeof fetch = fetch,
): Promise<AuthenticationReadiness> => {
  const configured = Boolean(url?.trim() && key?.trim());
  if (!configured) return { ready: false, configured: false };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3_000);
  try {
    const endpoint = `${(url as string).replace(/\/+$/, '')}/auth/v1/admin/users?page=1&per_page=1`;
    const response = await fetcher(endpoint, {
      method: 'GET',
      headers: { apikey: key as string, Authorization: `Bearer ${key as string}` },
      signal: controller.signal,
    });
    return { ready: response.ok, configured: true };
  } catch {
    return { ready: false, configured: true };
  } finally {
    clearTimeout(timeout);
  }
};
