export type PilotPreflightResult = {
  ready: boolean;
  missing: string[];
  invalid: string[];
  configuration: {
    database: string;
    messaging: string;
    authentication: string;
    gateway: string;
    webOrigin: string;
  };
};

const hasValue = (value: string | undefined) => Boolean(value?.trim());

const validUrl = (value: string | undefined, protocols: string[]) => {
  if (!hasValue(value)) return false;
  try {
    return protocols.includes(new URL(value as string).protocol);
  } catch {
    return false;
  }
};

const validMailbox = (value: string | undefined) => {
  if (!hasValue(value)) return false;
  const candidate = (value as string).trim();
  const bracketed = candidate.match(/<([^<>]+)>$/)?.[1];
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(bracketed ?? candidate);
};

export function inspectPilotEnvironment(environment: NodeJS.ProcessEnv): PilotPreflightResult {
  const missing: string[] = [];
  const invalid: string[] = [];
  const production = environment.NODE_ENV === 'production';
  const authKey = environment.SUPABASE_SERVICE_ROLE_KEY || environment.SUPABASE_KEY;

  if (!hasValue(environment.DATABASE_URL)) missing.push('DATABASE_URL');
  else if (!validUrl(environment.DATABASE_URL, ['postgres:', 'postgresql:'])) invalid.push('DATABASE_URL');

  if (!hasValue(environment.RABBITMQ_URL)) missing.push('RABBITMQ_URL');
  else if (!validUrl(environment.RABBITMQ_URL, ['amqp:', 'amqps:'])) invalid.push('RABBITMQ_URL');

  if (!hasValue(environment.SUPABASE_URL)) missing.push('SUPABASE_URL');
  else if (!validUrl(environment.SUPABASE_URL, production ? ['https:'] : ['http:', 'https:'])) invalid.push('SUPABASE_URL');

  if (production && !hasValue(environment.SUPABASE_SERVICE_ROLE_KEY)) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  else if (!production && !hasValue(authKey)) missing.push('SUPABASE_SERVICE_ROLE_KEY or SUPABASE_KEY');

  const corsOrigins = environment.CORS_ORIGINS || environment.CORS_ORIGIN;
  if (!hasValue(corsOrigins)) missing.push('CORS_ORIGINS');
  else if ((corsOrigins as string).split(',').some((origin) => !validUrl(origin.trim(), production ? ['https:'] : ['http:', 'https:']))) invalid.push('CORS_ORIGINS');

  const gateway = environment.GATEWAY_URL || 'http://localhost:4000';
  if (!validUrl(gateway, production ? ['https:'] : ['http:', 'https:'])) invalid.push('GATEWAY_URL');

  if (production) {
    if (!hasValue(environment.APP_URL)) missing.push('APP_URL');
    else if (!validUrl(environment.APP_URL, ['https:'])) invalid.push('APP_URL');
    const proxyHops = Number(environment.TRUST_PROXY_HOPS);
    if (!hasValue(environment.TRUST_PROXY_HOPS)) missing.push('TRUST_PROXY_HOPS');
    else if (!Number.isInteger(proxyHops) || proxyHops < 1) invalid.push('TRUST_PROXY_HOPS');

    for (const key of ['PROCUREMENT_SMTP_HOST', 'PROCUREMENT_SMTP_PORT', 'PROCUREMENT_SMTP_USER', 'PROCUREMENT_SMTP_PASSWORD', 'PROCUREMENT_SMTP_FROM'] as const) {
      if (!hasValue(environment[key])) missing.push(key);
    }
    const smtpPort = Number(environment.PROCUREMENT_SMTP_PORT);
    if (hasValue(environment.PROCUREMENT_SMTP_PORT) && (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535)) invalid.push('PROCUREMENT_SMTP_PORT');
    if (hasValue(environment.PROCUREMENT_SMTP_FROM) && !validMailbox(environment.PROCUREMENT_SMTP_FROM)) invalid.push('PROCUREMENT_SMTP_FROM');
    if (environment.PROCUREMENT_EMAIL_REQUIRED !== 'true') invalid.push('PROCUREMENT_EMAIL_REQUIRED');

    for (const key of ['QUOTE_SMTP_HOST', 'QUOTE_SMTP_PORT', 'QUOTE_SMTP_USER', 'QUOTE_SMTP_PASSWORD', 'QUOTE_SMTP_FROM'] as const) {
      if (!hasValue(environment[key])) missing.push(key);
    }
    const quoteSmtpPort = Number(environment.QUOTE_SMTP_PORT);
    if (hasValue(environment.QUOTE_SMTP_PORT) && (!Number.isInteger(quoteSmtpPort) || quoteSmtpPort < 1 || quoteSmtpPort > 65535)) invalid.push('QUOTE_SMTP_PORT');
    if (hasValue(environment.QUOTE_SMTP_FROM) && !validMailbox(environment.QUOTE_SMTP_FROM)) invalid.push('QUOTE_SMTP_FROM');
    if (environment.QUOTE_EMAIL_REQUIRED !== 'true') invalid.push('QUOTE_EMAIL_REQUIRED');

    for (const key of ['INVOICE_SMTP_HOST', 'INVOICE_SMTP_PORT', 'INVOICE_SMTP_USER', 'INVOICE_SMTP_PASSWORD', 'INVOICE_SMTP_FROM'] as const) {
      if (!hasValue(environment[key])) missing.push(key);
    }
    const invoiceSmtpPort = Number(environment.INVOICE_SMTP_PORT);
    if (hasValue(environment.INVOICE_SMTP_PORT) && (!Number.isInteger(invoiceSmtpPort) || invoiceSmtpPort < 1 || invoiceSmtpPort > 65535)) invalid.push('INVOICE_SMTP_PORT');
    if (hasValue(environment.INVOICE_SMTP_FROM) && !validMailbox(environment.INVOICE_SMTP_FROM)) invalid.push('INVOICE_SMTP_FROM');
    if (environment.INVOICE_EMAIL_REQUIRED !== 'true') invalid.push('INVOICE_EMAIL_REQUIRED');

    for (const key of ['DOCUMENT_SCANNER_HOST', 'DOCUMENT_SCANNER_PORT'] as const) {
      if (!hasValue(environment[key])) missing.push(key);
    }
    const documentScannerPort = Number(environment.DOCUMENT_SCANNER_PORT);
    if (hasValue(environment.DOCUMENT_SCANNER_PORT) && (!Number.isInteger(documentScannerPort) || documentScannerPort < 1 || documentScannerPort > 65535)) invalid.push('DOCUMENT_SCANNER_PORT');
    if (environment.DOCUMENT_SCAN_REQUIRED !== 'true') invalid.push('DOCUMENT_SCAN_REQUIRED');

    for (const key of ['PROCUREMENT_IMAP_HOST', 'PROCUREMENT_IMAP_PORT', 'PROCUREMENT_IMAP_USER', 'PROCUREMENT_IMAP_ORGANIZATION_ID'] as const) {
      if (!hasValue(environment[key])) missing.push(key);
    }
    if (!hasValue(environment.PROCUREMENT_IMAP_PASSWORD) && !hasValue(environment.PROCUREMENT_IMAP_ACCESS_TOKEN)) missing.push('PROCUREMENT_IMAP_PASSWORD or PROCUREMENT_IMAP_ACCESS_TOKEN');
    const imapPort = Number(environment.PROCUREMENT_IMAP_PORT);
    if (hasValue(environment.PROCUREMENT_IMAP_PORT) && (!Number.isInteger(imapPort) || imapPort < 1 || imapPort > 65535)) invalid.push('PROCUREMENT_IMAP_PORT');
    if (environment.PROCUREMENT_IMAP_REQUIRED !== 'true') invalid.push('PROCUREMENT_IMAP_REQUIRED');
    if (environment.DOCUMENT_EXTRACTION_ENABLED !== 'true') invalid.push('DOCUMENT_EXTRACTION_ENABLED');
  }

  return {
    ready: missing.length === 0 && invalid.length === 0,
    missing,
    invalid,
    configuration: {
      database: hasValue(environment.DATABASE_URL) ? 'configured' : 'missing',
      messaging: hasValue(environment.RABBITMQ_URL) ? 'configured' : 'missing',
      authentication: hasValue(environment.SUPABASE_URL) && hasValue(authKey) ? 'configured' : 'missing',
      gateway,
      webOrigin: corsOrigins || 'missing',
    },
  };
}
