const COOKIE_NAME = '__Host-bb_gate';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 Tage
const encoder = new TextEncoder();

async function sha256Bytes(value) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return new Uint8Array(digest);
}

function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function toBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function signPayload(payload, secret) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  return toBase64Url(new Uint8Array(sig));
}

async function createSessionToken(secret, nowMs = Date.now()) {
  const exp = Math.floor(nowMs / 1000) + SESSION_TTL_SECONDS;
  const payload = `v1.${exp}`;
  const sig = await signPayload(payload, secret);
  return `${payload}.${sig}`;
}

async function verifySessionToken(token, secret, nowMs = Date.now()) {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp < Math.floor(nowMs / 1000)) return false;
  const expectedSig = await signPayload(`${parts[0]}.${parts[1]}`, secret);
  return constantTimeEqual(encoder.encode(parts[2]), encoder.encode(expectedSig));
}

function readCookie(request, name) {
  const header = request.headers.get('Cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

function sanitizeRedirectPath(raw) {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//')) {
    return '/';
  }
  return raw;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderGatePage({ error = '', nextPath = '/' } = {}) {
  const safeNext = escapeHtml(sanitizeRedirectPath(nextPath));
  const errorBlock = error
    ? `<div class="err" role="alert">${escapeHtml(error)}</div>`
    : '';
  return `<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow, noarchive" />
  <title>Bauplan Buddy – Geschützter Zugang</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: radial-gradient(circle at top, #134e4a 0%, #0f172a 55%, #020617 100%);
      color: #f8fafc;
    }
    .card {
      width: 100%;
      max-width: 400px;
      background: rgba(15, 23, 42, 0.88);
      border: 1px solid rgba(148, 163, 184, 0.22);
      border-radius: 16px;
      padding: 28px;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
      backdrop-filter: blur(12px);
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 999px;
      background: rgba(20, 184, 166, 0.14);
      border: 1px solid rgba(45, 212, 191, 0.3);
      color: #5eead4;
      font-size: 12px;
      font-weight: 600;
      margin-bottom: 14px;
    }
    h1 { margin: 0 0 8px; font-size: 22px; font-weight: 700; }
    p { margin: 0 0 20px; color: #94a3b8; font-size: 14px; line-height: 1.5; }
    label { display: block; font-size: 13px; font-weight: 600; margin-bottom: 6px; color: #e2e8f0; }
    input[type="password"] {
      width: 100%;
      height: 44px;
      padding: 0 14px;
      border-radius: 10px;
      border: 1px solid rgba(148, 163, 184, 0.35);
      background: rgba(2, 6, 23, 0.7);
      color: #f8fafc;
      font-size: 15px;
      outline: none;
    }
    input[type="password"]:focus {
      border-color: #14b8a6;
      box-shadow: 0 0 0 3px rgba(20, 184, 166, 0.22);
    }
    button {
      margin-top: 16px;
      width: 100%;
      height: 44px;
      border: 0;
      border-radius: 10px;
      background: #0f766e;
      color: #ffffff;
      font-size: 15px;
      font-weight: 600;
      cursor: pointer;
    }
    button:hover { background: #115e59; }
    .err {
      margin-bottom: 14px;
      padding: 10px 12px;
      border-radius: 10px;
      background: rgba(239, 68, 68, 0.14);
      border: 1px solid rgba(248, 113, 113, 0.35);
      color: #fecaca;
      font-size: 13px;
    }
  </style>
</head>
<body>
  <main class="card">
    <span class="badge">Geschützter Vorabzugang</span>
    <h1>Bauplan Buddy</h1>
    <p>Diese Web-App ist aktuell nur mit Zugangspasswort erreichbar.</p>
    ${errorBlock}
    <form method="POST" action="/__gate/login">
      <input type="hidden" name="next" value="${safeNext}" />
      <label for="gate-password">Zugangspasswort</label>
      <input id="gate-password" name="password" type="password" autocomplete="current-password" required autofocus placeholder="Passwort eingeben" />
      <button type="submit">Zugang freischalten</button>
    </form>
  </main>
</body>
</html>`;
}

function gateResponseHeaders(extra = {}) {
  return {
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    ...extra,
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const gatePassword = env.GATE_PASSWORD;
    const cookieSecret = env.GATE_COOKIE_SECRET || gatePassword;

    if (!gatePassword) {
      return new Response('Zugangsschutz ist nicht konfiguriert (GATE_PASSWORD fehlt).', {
        status: 503,
        headers: gateResponseHeaders({ 'Content-Type': 'text/plain; charset=utf-8' }),
      });
    }

    if (url.pathname === '/__gate/logout' && request.method === 'POST') {
      return new Response(null, {
        status: 303,
        headers: gateResponseHeaders({
          Location: '/',
          'Set-Cookie': `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`,
        }),
      });
    }

    if (url.pathname === '/__gate/login' && request.method === 'POST') {
      const formData = await request.formData().catch(() => null);
      const submitted = String(formData?.get('password') ?? '');
      const nextPath = sanitizeRedirectPath(String(formData?.get('next') ?? '/'));

      const [submittedHash, expectedHash] = await Promise.all([
        sha256Bytes(submitted),
        sha256Bytes(gatePassword),
      ]);

      if (!constantTimeEqual(submittedHash, expectedHash)) {
        return new Response(
          renderGatePage({
            error: 'Das eingegebene Passwort ist nicht korrekt.',
            nextPath,
          }),
          {
            status: 401,
            headers: gateResponseHeaders({ 'Content-Type': 'text/html; charset=utf-8' }),
          },
        );
      }

      const token = await createSessionToken(cookieSecret);
      return new Response(null, {
        status: 303,
        headers: gateResponseHeaders({
          Location: nextPath,
          'Set-Cookie': `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_SECONDS}`,
        }),
      });
    }

    const token = readCookie(request, COOKIE_NAME);
    const authorized = await verifySessionToken(token, cookieSecret);

    if (!authorized) {
      const accept = request.headers.get('Accept') || '';
      const wantsHtml = request.method === 'GET' && (accept.includes('text/html') || url.pathname === '/' || !url.pathname.includes('.'));
      if (wantsHtml) {
        return new Response(
          renderGatePage({ nextPath: `${url.pathname}${url.search}` }),
          {
            status: 401,
            headers: gateResponseHeaders({ 'Content-Type': 'text/html; charset=utf-8' }),
          },
        );
      }
      return new Response('Unauthorized', {
        status: 401,
        headers: gateResponseHeaders({ 'Content-Type': 'text/plain; charset=utf-8' }),
      });
    }

    const assetResponse = await env.ASSETS.fetch(request);
    const headers = new Headers(assetResponse.headers);
    headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Frame-Options', 'DENY');
    headers.set('Referrer-Policy', 'no-referrer');
    return new Response(assetResponse.body, {
      status: assetResponse.status,
      statusText: assetResponse.statusText,
      headers,
    });
  },
};
