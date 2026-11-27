const http = require("node:http");
const https = require("node:https");

const METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"]);
const MAX_BODY_BYTES = 21 * 1024 * 1024;

function resolveApiOrigin(value) {
  if (!value?.trim()) return null;
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new Error("Desktop API URL must be an origin without credentials, path or query");
  }
  if (url.protocol !== "https:" && !(url.protocol === "http:" && url.hostname === "127.0.0.1")) {
    throw new Error("Desktop API requires HTTPS or the explicit 127.0.0.1 test endpoint");
  }
  return url.origin;
}

function createDesktopApiProxy(configuredOrigin, options = {}) {
  const origin = resolveApiOrigin(configuredOrigin);
  const maximumBytes = options.maximumBytes ?? MAX_BODY_BYTES;
  const timeoutMs = options.timeoutMs ?? 120000;
  const routePrefix = options.routePrefix ?? "/api/";
  return function proxy(request, response, rendererOrigin) {
    const send = (status, error) => {
      if (response.writableEnded) return;
      if (response.headersSent) { response.destroy(); return; }
      response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
      response.end(JSON.stringify({ error }));
    };
    // Origin-form paths only. Never let request data select a different host.
    if (!request.url?.startsWith(routePrefix) || /[\\\r\n]/.test(request.url)) {
      send(400, "invalid_api_path"); return;
    }
    const targetPath = new URL(request.url, rendererOrigin);
    if (targetPath.origin !== rendererOrigin || !targetPath.pathname.startsWith(routePrefix)) {
      send(400, "invalid_api_path"); return;
    }
    if (!METHODS.has(request.method)) { send(405, "invalid_api_method"); return; }
    if (request.headers.origin && request.headers.origin !== rendererOrigin) {
      send(403, "invalid_api_origin"); return;
    }
    const fetchSite = request.headers["sec-fetch-site"];
    if (fetchSite && !["same-origin", "none"].includes(fetchSite)) {
      send(403, "invalid_api_origin"); return;
    }
    if (!origin) { send(503, "desktop_api_not_configured"); return; }
    const contentLength = request.headers["content-length"];
    if (contentLength && (!/^\d+$/.test(contentLength) || Number(contentLength) > maximumBytes)) {
      send(413, "api_body_too_large"); return;
    }
    const headers = {};
    // Trusted membership stays with the API; do not forward tenant/role headers,
    // browser cookies, proxy headers, or the local renderer's Host.
    for (const name of ["authorization", "content-type", "content-length", "accept", "x-file-name"]) {
      if (typeof request.headers[name] === "string") headers[name] = request.headers[name];
    }
    if (options.allowApiKey && typeof request.headers.apikey === "string") headers.apikey = request.headers.apikey;
    const pathname = options.stripPrefix ? targetPath.pathname.slice(routePrefix.length - 1) : targetPath.pathname;
    const target = new URL(pathname + targetPath.search, origin);
    if (target.origin !== origin) { send(400, "invalid_api_path"); return; }
    const transport = target.protocol === "https:" ? https : http;
    let stopped = false;
    const upstream = transport.request(target, { method: request.method, headers }, result => {
      if (stopped) { result.destroy(); return; }
      // Redirects are not followed and may not move credentials off this origin.
      if (result.statusCode >= 300 && result.statusCode < 400) {
        result.resume(); send(502, "api_redirect_rejected"); return;
      }
      response.writeHead(result.statusCode || 502, {
        "Content-Type": result.headers["content-type"] || "application/json",
        "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
      });
      result.on("error", () => response.destroy());
      result.pipe(response);
    });
    const timer = setTimeout(() => {
      stopped = true; send(504, "api_timeout"); upstream.destroy(); request.unpipe(upstream); request.resume();
    }, timeoutMs);
    response.on("close", () => { clearTimeout(timer); upstream.destroy(); });
    upstream.on("error", () => { if (!stopped) send(502, "api_unavailable"); });
    request.on("aborted", () => { stopped = true; upstream.destroy(); });
    let received = 0;
    request.on("data", chunk => {
      received += chunk.length;
      if (!stopped && received > maximumBytes) {
        stopped = true; request.unpipe(upstream); upstream.destroy(); request.resume(); send(413, "api_body_too_large");
      }
    });
    request.pipe(upstream);
  };
}

module.exports = { resolveApiOrigin, createDesktopApiProxy };
