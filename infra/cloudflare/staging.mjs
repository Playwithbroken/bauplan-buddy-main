import { createHash } from 'node:crypto';
import { readFile, readdir, lstat, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isIP } from 'node:net';

export const infrastructureDirectory = path.dirname(fileURLToPath(import.meta.url));
export const workspaceDirectory = path.resolve(infrastructureDirectory, '../..');
export const ISOLATED_DATA_ACK = 'I_CONFIRM_SEPARATE_STAGING_API_DATABASE_AND_AUTH';
const fields = ['appUrl', 'apiUrl', 'supabaseUrl', 'supabaseAnonKey', 'isolatedDataAcknowledgement'];
const productionHosts = new Set(['bauplanbuddy.de', 'app.bauplanbuddy.de', 'api.bauplanbuddy.de', 'status.bauplanbuddy.de']);

// Local-only hosting profile: no custom commands, routes, env overrides or bindings.
// Deliberately accept the JSON subset used by these two .jsonc files, not arbitrary JSONC.
export function validateHostingConfiguration(config, target) {
  if (!['lab', 'staging'].includes(target)) return ['Unzulässiges Hostingziel.'];
  const keys = ['$schema', 'name', 'compatibility_date', 'workers_dev', 'preview_urls', 'routes', 'assets', 'observability'];
  const shape = (value, allowed) => value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).every(key => allowed.includes(key));
  if (!shape(config, keys)) return ['Hosting-Konfiguration: nur die lokalen Vorlagenfelder erlaubt; keine Bindings, Befehle oder Umgebungsüberschreibungen.'];
  const expectedName = target === 'lab' ? 'bauplan-buddy-local-packaging-only' : 'bauplan-buddy-web-staging';
  const safeAssets = shape(config.assets, ['directory', 'html_handling', 'not_found_handling']) &&
    config.assets.directory === `./.build/${target}` && config.assets.html_handling === 'auto-trailing-slash' &&
    config.assets.not_found_handling === 'none';
  const observation = config.observability;
  const safeSampling = value => Number.isFinite(value) && value >= 0 && value <= 1;
  const safeObservability = shape(observation, ['enabled', 'logs', 'traces']) && observation.enabled === true &&
    ['logs', 'traces'].every(key => shape(observation[key], ['enabled', 'head_sampling_rate']) &&
      observation[key].enabled === true && safeSampling(observation[key].head_sampling_rate));
  if (config.$schema !== './node_modules/wrangler/config-schema.json' || config.name !== expectedName ||
      !/^\d{4}-\d{2}-\d{2}$/.test(config.compatibility_date ?? '') ||
      config.workers_dev !== false || config.preview_urls !== false || !Array.isArray(config.routes) ||
      config.routes.length || !safeAssets || !safeObservability) {
    return ['Hosting-Konfiguration: Zielname, lokales Assetverzeichnis, geschlossenes Routing oder Überwachung entsprechen nicht dem freigegebenen Profil.'];
  }
  return [];
}

export async function hostingConfigurationFingerprint(target) {
  if (!['lab', 'staging'].includes(target)) throw new Error('Unzulässiges Hostingziel.');
  const filename = target === 'lab' ? 'wrangler.lab.jsonc' : 'wrangler.jsonc';
  let bytes, config;
  try {
    const file = path.join(infrastructureDirectory, filename);
    const info = await lstat(file);
    if (!info.isFile() || info.isSymbolicLink() || info.size > 65536) throw new Error();
    bytes = await readFile(file);
    config = JSON.parse(bytes.toString('utf8'));
  } catch { throw new Error('Hosting-Konfiguration: reguläre, kleine JSON-Vorlagendatei erforderlich.'); }
  const errors = validateHostingConfiguration(config, target);
  if (errors.length) throw new Error(errors.join('\n'));
  return createHash('sha256').update(bytes).digest('hex');
}

function validateUrl(value, field, errors) {
  if (typeof value !== 'string' || !value.trim()) {
    errors.push(`${field}: fehlt.`);
    return null;
  }
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    if (value !== value.trim() || /[\u0000-\u0020\u007f]/.test(value)) {
      errors.push(`${field}: keine Leer- oder Steuerzeichen erlaubt.`);
    }
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
      errors.push(`${field}: HTTPS ohne Zugangsdaten, Query oder Fragment erforderlich.`);
    }
    if (url.port || isIP(host.replace(/^\[|\]$/g, '')) || !host.includes('.') ||
        host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.invalid') ||
        host.endsWith('.test') || host === 'example.com' || host.endsWith('.example.com') ||
        productionHosts.has(host)) {
      errors.push(`${field}: keine Produktions-, lokalen oder Platzhalteradressen erlaubt.`);
    }
    if (field === 'apiUrl' ? !/^\/api\/?$/.test(url.pathname) : url.pathname !== '/') {
      errors.push(`${field}: ${field === 'apiUrl' ? 'Pfad /api' : 'reiner Ursprung'} erforderlich.`);
    }
    return url;
  } catch {
    errors.push(`${field}: ungültige Adresse.`);
    return null;
  }
}

export function isPublicSupabaseKey(value) {
  if (typeof value !== 'string') return false;
  if (/^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(value)) return true;
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value)) return false;
  try {
    const payload = JSON.parse(Buffer.from(value.split('.')[1], 'base64url').toString('utf8'));
    return payload.role === 'anon';
  } catch { return false; }
}

export function validateStagingSettings(settings) {
  const errors = [];
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    return ['Konfiguration: JSON-Objekt erforderlich.'];
  }
  if (Object.keys(settings).some(key => !fields.includes(key))) {
    errors.push('Konfiguration: unbekannte Felder; nur öffentliche Frontend-Werte erlaubt.');
  }
  const app = validateUrl(settings.appUrl, 'appUrl', errors);
  const api = validateUrl(settings.apiUrl, 'apiUrl', errors);
  const auth = validateUrl(settings.supabaseUrl, 'supabaseUrl', errors);
  if (app && api && auth && new Set([app.origin, api.origin, auth.origin]).size !== 3) {
    errors.push('Konfiguration: Web, API und Anmeldung müssen getrennte Ursprünge haben.');
  }
  if (!isPublicSupabaseKey(settings.supabaseAnonKey)) {
    errors.push('supabaseAnonKey: nur öffentlicher Publishable-/anon-Schlüssel erlaubt, kein geheimer Schlüssel oder Benutzertoken.');
  }
  if (settings.isolatedDataAcknowledgement !== ISOLATED_DATA_ACK) {
    errors.push('isolatedDataAcknowledgement: eigene Staging-API, Datenbank und Auth müssen ausdrücklich bestätigt werden.');
  }
  return errors;
}

export function labSettings() {
  return {
    appUrl: 'http://127.0.0.1:8787',
    apiUrl: 'https://api.packaging-test.invalid/api',
    supabaseUrl: 'https://auth.packaging-test.invalid',
    supabaseAnonKey: 'sb_publishable_synthetic_lab_only_no_access',
    isolatedDataAcknowledgement: 'LOCAL_PACKAGING_ONLY_NO_BACKEND',
  };
}

export async function loadSettings(target) {
  if (target === 'lab') return labSettings();
  if (target !== 'staging') throw new Error('Nur lab oder staging sind zulässig; kein Produktionsziel.');
  let settings;
  try {
    settings = JSON.parse(await readFile(path.join(infrastructureDirectory, 'staging.public.local.json'), 'utf8'));
  } catch {
    throw new Error('Staging-Konfiguration fehlt oder ist ungültig: staging.public.local.json anhand der Vorlage ausfüllen. Keine privaten Schlüssel eintragen.');
  }
  const errors = validateStagingSettings(settings);
  if (errors.length) throw new Error(errors.join('\n'));
  return settings;
}

export function frontendEnvironment(settings, target) {
  return {
    VITE_APP_URL: settings.appUrl,
    VITE_API_URL: settings.apiUrl.replace(/\/$/, ''),
    VITE_API_BASE_URL: new URL(settings.apiUrl).origin,
    VITE_SUPABASE_URL: settings.supabaseUrl,
    VITE_SUPABASE_ANON_KEY: settings.supabaseAnonKey,
    VITE_USE_AUTH: 'true',
    VITE_AUTH_MODE: 'supabase',
    VITE_USE_API: 'true',
    VITE_USE_MOCK_BACKEND: 'false',
    VITE_MOCK_API: 'false',
    VITE_DEV_MODE: 'false',
    VITE_DEBUG: 'false',
    VITE_PROCUREMENT_SERVER_REQUIRED: 'true',
    VITE_PROCUREMENT_MIGRATION_PILOT: 'false',
    // Request the existing server mode but do not bypass its per-user pilot gate.
    VITE_QUOTE_PIPELINE_ROLLOUT_MODE: 'server',
    VITE_DEPLOYMENT_ENV: target === 'lab' ? 'local-packaging-lab' : 'staging',
  };
}

export function isolatedBuildEnvironment(environment, settings, target) {
  return {
    ...Object.fromEntries(Object.entries(environment).filter(([key]) => !key.toUpperCase().startsWith('VITE_'))),
    ...frontendEnvironment(settings, target),
    NODE_ENV: 'production',
  };
}

export function prepareHtml(html, target) {
  const cspMeta = /<meta\b(?=[^>]*http-equiv\s*=\s*["']Content-Security-Policy["'])[^>]*>/gi;
  return html.replace(cspMeta, '').replace(/<title>[^<]*<\/title>/i,
    `<title>Bauplan Buddy – ${target === 'lab' ? 'Lokales Hosting-Labor' : 'Staging'}</title>`);
}

export function securityHeaders(settings, html) {
  const api = new URL(settings.apiUrl).origin;
  const auth = new URL(settings.supabaseUrl).origin;
  const authWs = auth.replace(/^https:/, 'wss:');
  const hashes = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(([, attributes, body]) => !/\bsrc\s*=/i.test(attributes) && body.trim())
    // HTML parsing normalizes CRLF/lone CR to LF before browser CSP hashing.
    .map(([, , body]) => `'sha256-${createHash('sha256').update(body.replace(/\r\n?/g, '\n')).digest('base64')}'`);
  const csp = [
    "default-src 'self'", "base-uri 'self'", "object-src 'none'", "frame-ancestors 'none'",
    `script-src 'self' 'wasm-unsafe-eval' ${[...new Set(hashes)].join(' ')}`,
    "style-src 'self' 'unsafe-inline'", `img-src 'self' data: blob: ${api} ${auth}`,
    "font-src 'self' data:", `connect-src 'self' ${api} ${auth} ${authWs}`,
    "worker-src 'self' blob:", "frame-src 'self' blob:", "form-action 'self'",
  ].join('; ');
  return [
    '/*', `  Content-Security-Policy: ${csp}`, '  X-Content-Type-Options: nosniff',
    '  X-Frame-Options: DENY', '  Referrer-Policy: no-referrer',
    '  Permissions-Policy: camera=(self), microphone=(), geolocation=(self)',
    '  X-Robots-Tag: noindex, nofollow, noarchive', '  Cache-Control: no-store',
    '/', '  Cache-Control: no-store', '/index.html', '  Cache-Control: no-store',
    '/sw.js', '  Cache-Control: no-store', '',
  ].join('\n');
}

export function buildOptions(settings, target) {
  if (!['lab', 'staging'].includes(target)) throw new Error('Unzulässiges Buildziel.');
  return {
    root: workspaceDirectory,
    configFile: path.join(workspaceDirectory, 'vite.config.ts'),
    mode: 'production',
    envDir: false,
    base: '/',
    publicDir: false,
    cacheDir: path.join(infrastructureDirectory, '.cache/vite'),
    build: {
      outDir: path.join(infrastructureDirectory, '.build', target),
      emptyOutDir: true,
      sourcemap: false,
    },
    plugins: [{
      name: 'isolated-cloudflare-web-build',
      transformIndexHtml: { order: 'pre', handler: html => prepareHtml(html, target) },
    }],
  };
}

// Vite may empty its output directory. Refuse any symlink/reparse-point ancestor
// or unexpected resolved destination before allowing that normal build cleanup.
export async function assertOwnedBuildPath(target) {
  if (!['lab', 'staging'].includes(target)) throw new Error('Unzulässiges Buildziel.');
  const infra = await realpath(infrastructureDirectory);
  for (const candidate of [infrastructureDirectory, path.join(infrastructureDirectory, '.build'), path.join(infrastructureDirectory, '.build', target)]) {
    try {
      const info = await lstat(candidate);
      if (info.isSymbolicLink() || !info.isDirectory()) throw new Error('Buildziel darf kein Link oder fremdes Dateiziel sein.');
      const resolved = await realpath(candidate);
      if (candidate === infrastructureDirectory ? resolved !== infra : !resolved.startsWith(infra + path.sep)) {
        throw new Error('Buildziel liegt außerhalb des vorgesehenen Infrastrukturverzeichnisses.');
      }
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
}

export async function artifactFingerprint(directory) {
  const records = [];
  const walk = async (folder, prefix = '') => {
    for (const item of (await readdir(folder, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      const relative = `${prefix}${item.name}`;
      if (item.isSymbolicLink()) throw new Error('Links im Buildartefakt sind nicht erlaubt.');
      if (item.isDirectory()) await walk(path.join(folder, item.name), `${relative}/`);
      else if (item.isFile()) {
        if (/(^|\/)(\.env[^/]*|[^/]*\.map|[^/]*\.(sql|bak|pem|key|p12|pfx|env)|[^/]*\.local\.json|staging\.(public|topology)[^/]*)$/i.test(relative)) {
          throw new Error('Nichtöffentliche Datei im Buildartefakt.');
        }
        const bytes = await readFile(path.join(folder, item.name));
        records.push({ file: relative, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
      } else { throw new Error('Unbekannter Dateityp im Buildartefakt.'); }
    }
  };
  await walk(directory);
  return { files: records.length, bytes: records.reduce((sum, record) => sum + record.bytes, 0),
    sha256: createHash('sha256').update(JSON.stringify(records)).digest('hex') };
}
