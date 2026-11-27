import { createHash } from 'node:crypto';
import { readFile, lstat } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import path from 'node:path';
import { infrastructureDirectory, validateStagingSettings, isPublicSupabaseKey } from './staging.mjs';

export const TEST_MAIL_ACK = 'I_CONFIRM_SMTP_CAPTURES_ONLY_AND_IMAP_CONTAINS_ONLY_TEST_MAIL';
export const SERVICE_FIELDS = ['QUOTE', 'PROJECT', 'PROCUREMENT', 'DELIVERY', 'INVOICE', 'NOTIFICATION', 'PDF', 'CALENDAR']
  .map(name => `${name}_SERVICE_URL`);
const inventoryFields = ['appOrigins', 'apiOrigins', 'authOrigins', 'databaseHosts', 'messagingHosts', 'serviceOrigins', 'mailHosts'];
const knownProductionHosts = ['bauplanbuddy.de', 'app.bauplanbuddy.de', 'api.bauplanbuddy.de', 'status.bauplanbuddy.de'];
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const onlyFields = (value, fields) => object(value) && Object.keys(value).every(key => fields.includes(key));
const sha256 = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function origin(value, protocols = ['https:']) {
  try {
    if (typeof value !== 'string' || /[\s\u0000-\u001f\u007f]/.test(value)) return null;
    const url = new URL(value);
    if (!protocols.includes(url.protocol) || url.username || url.password || url.search || url.hash || url.pathname !== '/') return null;
    // The gateway's CORS comparison is literal: do not silently accept trailing-dot aliases.
    if (url.hostname.endsWith('.')) return null;
    return url;
  } catch { return null; }
}

function host(value) {
  try {
    if (typeof value !== 'string' || !value || /[\s/@?#\\\u0000-\u001f\u007f]/.test(value)) return null;
    const url = new URL(`http://${value}`);
    if (url.port || url.pathname !== '/' || url.username || url.password) return null;
    const normalized = url.hostname.toLowerCase().replace(/\.$/, '');
    return value.toLowerCase().replace(/\.$/, '') === normalized ? normalized : null;
  } catch { return null; }
}

function usableStagingHost(value) {
  return value && !knownProductionHosts.includes(value) &&
    !/^(localhost|0\.0\.0\.0|127\..*|\[::1\])$/.test(value) &&
    !/(^|\.)(localhost|invalid|test|example\.com)$/.test(value);
}

export function validateTopologyInventory(inventory) {
  const errors = [];
  if (!onlyFields(inventory, ['schemaVersion', 'production', 'testMail']) || inventory.schemaVersion !== 1) {
    return ['Inventar: Objekt mit schemaVersion 1 und ausschließlich den Vorlagenfeldern erforderlich.'];
  }
  if (!onlyFields(inventory.production, inventoryFields)) return ['Inventar: Produktionsziele fehlen oder enthalten unbekannte Felder.'];
  for (const field of inventoryFields) {
    const values = inventory.production[field];
    if (!Array.isArray(values) || !values.length || values.length > 100 || values.some(value =>
      field.endsWith('Origins') ? !origin(value, ['https:', 'http:']) : !host(value))) {
      errors.push(`Inventar production.${field}: vollständige, nichtleere Liste ohne Zugangsdaten erforderlich.`);
    }
  }
  const mail = inventory.testMail;
  if (!onlyFields(mail, ['smtpSinkHost', 'imapHost', 'imapUser', 'captureOnlyAcknowledgement'])) {
    errors.push('Inventar testMail: ausschließlich die Vorlagenfelder erforderlich.');
  } else {
    for (const field of ['smtpSinkHost', 'imapHost']) {
      if (!usableStagingHost(host(mail[field]))) errors.push(`Inventar testMail.${field}: echtes separates Testziel erforderlich.`);
    }
    if (typeof mail.imapUser !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail.imapUser)) {
      errors.push('Inventar testMail.imapUser: eigenes Testpostfach erforderlich.');
    }
    if (mail.captureOnlyAcknowledgement !== TEST_MAIL_ACK) errors.push('Inventar testMail: Mail-Sink und reiner Testeingang müssen ausdrücklich bestätigt werden.');
  }
  return errors;
}

// A deliberately narrow dotenv subset: one assignment per line, no substitution,
// no duplicate variables, no multiline or unclosed quotes. Never execute the file.
export function parseBackendEnvironment(source) {
  if (typeof source !== 'string' || Buffer.byteLength(source) > 65536 || /[\u0000\u007f]/.test(source)) {
    throw new Error('Backend-Konfiguration: höchstens 64 KiB UTF-8, keine Steuerzeichen.');
  }
  const seen = new Set();
  const environment = Object.create(null);
  for (const line of source.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const match = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*)$/);
    if (!match || seen.has(match[1]) || /\$\{|\$\(/.test(match[2])) {
      throw new Error('Backend-Konfiguration: eindeutige einzeilige NAME=WERT-Zuweisungen ohne Expansion erforderlich.');
    }
    const value = match[2];
    if (/^["']/.test(value) && !new RegExp(`^${value[0]}[^${value[0]}]*${value[0]}\\s*(?:#.*)?$`).test(value)) {
      throw new Error('Backend-Konfiguration: mehrzeilige oder ungeschlossene Werte sind nicht erlaubt.');
    }
    seen.add(match[1]);
    let parsed;
    try { parsed = parseEnv(line); }
    catch { throw new Error('Backend-Konfiguration: ungültige Zuweisung; Werte werden nicht ausgegeben.'); }
    if (!Object.hasOwn(parsed, match[1])) throw new Error('Backend-Konfiguration: ungültige Zuweisung.');
    environment[match[1]] = parsed[match[1]];
  }
  return environment;
}

function keyPayload(value) {
  try {
    if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value)) return null;
    return JSON.parse(Buffer.from(value.split('.')[1], 'base64url').toString('utf8'));
  } catch { return null; }
}

// Pure configuration check. No DNS, API, mailbox, DB or broker is contacted.
export function inspectStagingTopology(settings, backend, inventory) {
  const errors = [...validateStagingSettings(settings), ...validateTopologyInventory(inventory)];
  const checks = {};
  const record = (name, valid, message) => {
    checks[name] = Boolean(valid);
    if (!valid) errors.push(message);
  };
  if (!object(backend)) errors.push('Backend-Konfiguration: expliziter Staging-Export erforderlich.');
  if (errors.length) return { configurationValid: false, checks, errors, backendIsolationVerified: false, runtimeReadinessVerified: false, deployed: false };

  const productionHosts = new Set(knownProductionHosts);
  for (const field of inventoryFields) {
    for (const value of inventory.production[field]) {
      productionHosts.add(field.endsWith('Origins') ? origin(value, ['https:', 'http:']).hostname.toLowerCase() : host(value));
    }
  }
  const allowedHost = value => usableStagingHost(value) && !productionHosts.has(value);
  const app = origin(settings.appUrl);
  const api = origin(new URL(settings.apiUrl).origin);
  const auth = origin(settings.supabaseUrl);
  const endpoints = {};
  record('productionInventory', [app, api, auth].every(url => url && allowedHost(url.hostname)),
    'Frontend-Ziele: Produktionsinventar oder lokale/Platzhalterziele dürfen nicht verwendet werden.');
  record('productionSecurityMode', backend.NODE_ENV === 'production', 'NODE_ENV: production erforderlich, auch im Staging.');
  for (const [field, expected] of [['APP_URL', app], ['GATEWAY_URL', api], ['SUPABASE_URL', auth]]) {
    const url = origin(backend[field]);
    endpoints[field] = url?.origin;
    record(field, url && expected && url.origin === expected.origin && allowedHost(url.hostname),
      `${field}: muss exakt zum Frontend passen, ohne API-Pfad, Zugangsdaten oder Produktionsziel.`);
  }
  // Mirror the existing gateway's precedence, but reject ambiguous conflicting aliases.
  const cors = backend.CORS_ORIGINS || backend.CORS_ORIGIN;
  const corsMatches = typeof cors === 'string' && cors.split(',').length === 1 && cors.trim().replace(/\/$/, '') === app?.origin;
  record('cors', corsMatches && (!backend.CORS_ORIGIN || backend.CORS_ORIGIN.trim().replace(/\/$/, '') === app?.origin),
    'CORS_ORIGINS/CORS_ORIGIN: ausschließlich der genaue Staging-Webursprung erlaubt.');
  record('proxy', /^[1-9]\d*$/.test(backend.TRUST_PROXY_HOPS ?? ''), 'TRUST_PROXY_HOPS: explizite positive Ganzzahl erforderlich.');
  record('publicAuthKey', isPublicSupabaseKey(backend.SUPABASE_ANON_KEY) && backend.SUPABASE_ANON_KEY === settings.supabaseAnonKey,
    'SUPABASE_ANON_KEY: derselbe öffentliche Schlüssel wie im Frontend erforderlich.');
  const privateKey = backend.SUPABASE_SERVICE_ROLE_KEY;
  const privatePayload = keyPayload(privateKey);
  record('privateAuthKey', /^sb_secret_[A-Za-z0-9_-]{20,}$/.test(privateKey ?? '') || privatePayload?.role === 'service_role',
    'SUPABASE_SERVICE_ROLE_KEY: serverseitiger Secret-/service_role-Schlüssel erforderlich; niemals im Frontend.');
  record('authFallback', !backend.SUPABASE_KEY || backend.SUPABASE_KEY === privateKey,
    'SUPABASE_KEY: widersprüchlicher alter Auth-Fallback darf nicht gesetzt sein.');
  const publicPayload = keyPayload(settings.supabaseAnonKey);
  const projectRef = auth?.hostname.match(/^([a-z0-9]+)\.supabase\.co$/)?.[1];
  record('legacyAuthProject', [publicPayload, privatePayload].every(payload =>
    !payload?.ref || (!projectRef || payload.ref === projectRef) && (!publicPayload?.ref || !privatePayload?.ref || publicPayload.ref === privatePayload.ref)),
    'Auth-Schlüssel: erkennbare Legacy-Projektkennungen stimmen nicht mit dem Staging-Projekt überein.');

  const connections = {};
  for (const [field, protocols] of [['DATABASE_URL', ['postgres:', 'postgresql:']], ['RABBITMQ_URL', ['amqp:', 'amqps:']]]) {
    let url;
    try { url = new URL(backend[field]); } catch { /* Only constant, sanitized messages below. */ }
    const hostname = url && host(url.hostname);
    connections[field] = url && { protocol: url.protocol, host: hostname, port: url.port,
      databaseOrVhost: url.pathname, options: [...url.searchParams].sort() };
    record(field, url && protocols.includes(url.protocol) && allowedHost(hostname) && !url.hash &&
      !/[\s\u0000-\u001f\u007f]/.test(backend[field]) && (field !== 'DATABASE_URL' || url.pathname.length > 1),
      `${field}: explizites separates Daten-/Brokerziel erforderlich, kein Produktions- oder lokales Ziel.`);
    // Prisma/libpq connection query parameters can otherwise override the URL host.
    const allowedOptions = field === 'DATABASE_URL' ? ['schema', 'sslmode', 'connection_limit', 'pool_timeout', 'connect_timeout', 'pgbouncer'] : [];
    record(`${field}Overrides`, url && [...url.searchParams.keys()].every(key => allowedOptions.includes(key)),
      `${field}: nur freigegebene Verbindungsoptionen erlaubt, keine versteckten Zielüberschreibungen oder Query-Zugangsdaten.`);
  }
  for (const field of SERVICE_FIELDS) {
    const url = origin(backend[field], ['https:', 'http:']);
    endpoints[field] = url?.origin;
    record(field, url && allowedHost(url.hostname), `${field}: explizites separates Dienstziel erforderlich; kein Produktions-/localhost-Fallback.`);
  }
  const testMail = inventory.testMail;
  for (const field of ['PROCUREMENT_SMTP_HOST', 'QUOTE_SMTP_HOST', 'INVOICE_SMTP_HOST']) {
    record(field, host(backend[field]) === host(testMail.smtpSinkHost) && allowedHost(host(backend[field])),
      `${field}: nur der ausdrücklich bestätigte Test-Mail-Sink erlaubt.`);
  }
  record('imap', host(backend.PROCUREMENT_IMAP_HOST) === host(testMail.imapHost) && allowedHost(host(testMail.imapHost)) &&
    backend.PROCUREMENT_IMAP_USER === testMail.imapUser,
    'IMAP: nur der ausdrücklich erfasste Testserver und das eigene Testpostfach erlaubt.');
  record('paymentsDisabled', !Object.entries(backend).some(([key, value]) => key.startsWith('STRIPE_') && Boolean(value)),
    'Zahlungen: Stripe-Konfiguration im ersten isolierten Staging-Paket deaktiviert lassen.');
  record('noFrontendSecrets', !Object.keys(backend).some(key => key.startsWith('VITE_')),
    'Backend-Export: keine VITE_-Variablen oder Frontend-/Backend-Vermischung erlaubt.');

  const configurationValid = errors.length === 0;
  return {
    configurationValid, checks, errors,
    // Deliberately exclude ALL private credentials, including their hashes.
    ...(configurationValid ? { topologyConfigurationSha256: sha256({ settings, inventory, endpoints, connections,
      cors, mode: backend.NODE_ENV, proxyHops: backend.TRUST_PROXY_HOPS,
      smtpHosts: ['PROCUREMENT', 'QUOTE', 'INVOICE'].map(name => host(backend[`${name}_SMTP_HOST`])),
      imapHost: host(backend.PROCUREMENT_IMAP_HOST), imapUser: backend.PROCUREMENT_IMAP_USER }) } : {}),
    backendIsolationVerified: false, runtimeReadinessVerified: false, deployed: false,
  };
}

async function localFile(filename) {
  try {
    const file = path.join(infrastructureDirectory, filename);
    const info = await lstat(file);
    if (!info.isFile() || info.isSymbolicLink() || info.size > 65536) throw new Error();
    return await readFile(file, 'utf8');
  } catch { throw new Error(`${filename}: eigene lokale Datei fehlt oder ist kein reguläres kleines Konfigurationsdokument. Vorlagen ausfüllen; keine Geheimnisse in Chat oder Git.`); }
}

export async function loadStagingTopology(settings) {
  let inventory;
  try { inventory = JSON.parse(await localFile('staging.topology.local.json')); }
  catch { throw new Error('staging.topology.local.json: separate Produktions-/Testzielkennungen anhand der Vorlage erfassen. Keine Zugangsdaten.'); }
  const backend = parseBackendEnvironment(await localFile('backend.staging.local.env'));
  const report = inspectStagingTopology(settings, backend, inventory);
  if (!report.configurationValid) throw new Error(report.errors.join('\n'));
  return report;
}
