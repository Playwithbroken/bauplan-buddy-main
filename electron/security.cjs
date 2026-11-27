const path = require("path");
const { fileURLToPath } = require("url");

const MAX_DESKTOP_FILE_BYTES = 50 * 1024 * 1024;
const WINDOWS_RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
const SAFE_BASE64_RE = /^[A-Za-z0-9+/]*={0,2}$/;
const CONTROL_CHARS_RE = /[\x00-\x1F\x7F]/g;
const ALLOWED_OPEN_DIALOG_PROPERTIES = new Set(["openFile", "multiSelections"]);
const SAFE_FILE_EXTENSION_RE = /^[a-z0-9]{1,16}$/i;
const ALLOWED_DESKTOP_FILE_EXTENSIONS = new Set([
  "csv",
  "d80",
  "d81",
  "d82",
  "d83",
  "d84",
  "d85",
  "d86",
  "doc",
  "docx",
  "gaeb",
  "html",
  "jpeg",
  "jpg",
  "json",
  "p80",
  "p81",
  "p82",
  "p83",
  "p84",
  "p85",
  "p86",
  "pdf",
  "png",
  "rtf",
  "tif",
  "tiff",
  "txt",
  "webp",
  "x80",
  "x81",
  "x82",
  "x83",
  "x84",
  "x85",
  "x86",
  "xhtml",
  "xls",
  "xlsx",
  "xml",
  "zip",
]);
const ALLOWED_DESKTOP_SELECT_EXTENSIONS = new Set([
  "doc",
  "docx",
  "jpeg",
  "jpg",
  "pdf",
  "png",
  "rtf",
  "tif",
  "tiff",
  "txt",
  "webp",
  "xls",
  "xlsx",
]);
const ALLOWED_RENDERER_METHODS = new Set(["GET", "HEAD"]);
const ALLOWED_RENDERER_PERMISSIONS = new Set(["clipboard-sanitized-write"]);
const SAFE_CSP_NONCE_RE = /^[A-Za-z0-9+/_=-]{16,128}$/;
const PRINT_PREVIEW_FEATURES = new Set(["width=980", "height=760"]);
const DIAGNOSTIC_EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const DIAGNOSTIC_IBAN_RE = /\b[A-Z]{2}\d{2}(?:[\s-]?[A-Z0-9]){11,30}\b/gi;
const DIAGNOSTIC_URL_RE = /https?:\/\/[^\s"'<>]+/gi;

function compact(values) {
  return values.filter((value) => typeof value === "string" && value.trim());
}

function normalizePath(value) {
  if (typeof value !== "string" || !path.isAbsolute(value)) {
    return null;
  }

  return path.resolve(value);
}

function isPathInside(parentPath, candidatePath) {
  const parent = normalizePath(parentPath);
  const candidate = normalizePath(candidatePath);

  if (!parent || !candidate) {
    return false;
  }

  const relativePath = path.relative(parent, candidate);
  return (
    relativePath === "" ||
    (relativePath &&
      !relativePath.startsWith("..") &&
      !path.isAbsolute(relativePath))
  );
}

function dedupePaths(values) {
  const normalized = compact(values).map(normalizePath).filter(Boolean);
  return [...new Set(normalized)];
}

function sanitizeFilename(filename) {
  if (typeof filename !== "string") {
    return null;
  }

  const basename = path
    .basename(filename)
    .replace(/[\x00-\x1F<>:"/\\|?*]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

  if (!basename || basename === "." || basename === "..") {
    return null;
  }

  if (WINDOWS_RESERVED_NAMES.test(basename)) {
    return null;
  }

  return basename.slice(0, 160);
}

function isAllowedDesktopFileType(targetPath) {
  if (typeof targetPath !== "string") return false;
  const extension = path.extname(targetPath).slice(1).toLowerCase();
  return ALLOWED_DESKTOP_FILE_EXTENSIONS.has(extension);
}

function validateBase64Payload(dataBase64, maxBytes = MAX_DESKTOP_FILE_BYTES) {
  if (typeof dataBase64 !== "string") {
    return { ok: false, reason: "invalid_data" };
  }

  const normalized = dataBase64.replace(/\s/g, "");
  if (!normalized) {
    return { ok: true, dataBase64: "", bytes: 0 };
  }

  if (
    normalized.length % 4 !== 0 ||
    normalized.length > Math.ceil(maxBytes / 3) * 4 + 4 ||
    !SAFE_BASE64_RE.test(normalized)
  ) {
    return { ok: false, reason: "invalid_data" };
  }

  const bytes = Buffer.byteLength(Buffer.from(normalized, "base64"));
  if (bytes > maxBytes) {
    return { ok: false, reason: "payload_too_large" };
  }

  return { ok: true, dataBase64: normalized, bytes };
}

function sanitizeDesktopText(value, fallback, maxLength = 120) {
  if (typeof value !== "string") {
    return fallback;
  }

  const sanitized = value
    .replace(CONTROL_CHARS_RE, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);

  return sanitized || fallback;
}

function sanitizeDiagnosticLogText(value, maxLength = 1200) {
  if (typeof value !== "string") return "";

  const sanitized = value
    .replace(DIAGNOSTIC_EMAIL_RE, "[email]")
    .replace(DIAGNOSTIC_IBAN_RE, "[iban]")
    .replace(DIAGNOSTIC_URL_RE, (candidate) => {
      try {
        const url = new URL(candidate);
        return `${url.origin}${url.pathname}`;
      } catch {
        return "[url]";
      }
    })
    .replace(CONTROL_CHARS_RE, " ")
    .replace(/\s+/g, " ")
    .trim();

  return sanitized.slice(0, Math.max(0, maxLength));
}

function sanitizeWindowDimension(value, fallback, min = 480, max = 2400) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, Math.round(parsed)));
}

function resolveRendererServerPort(value) {
  if (value === undefined || value === null || value === "") {
    return 0;
  }

  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 65535
    ? parsed
    : 0;
}

function isAllowedPrintPreviewWindow({ url, frameName, features } = {}) {
  if (
    url !== "about:blank" ||
    (frameName !== "" && frameName !== "_blank")
  ) {
    return false;
  }

  const requestedFeatures = String(features || "")
    .split(",")
    .map((feature) => feature.trim().toLowerCase())
    .filter(Boolean);
  return (
    requestedFeatures.length === PRINT_PREVIEW_FEATURES.size &&
    requestedFeatures.every((feature) => PRINT_PREVIEW_FEATURES.has(feature))
  );
}

function resolveDevRendererUrl(value, isPackaged) {
  if (isPackaged === true || typeof value !== "string" || !value.trim()) {
    return null;
  }

  try {
    const url = new URL(value);
    const isLoopback =
      url.hostname.toLowerCase() === "localhost" ||
      url.hostname === "127.0.0.1";
    const port = Number(url.port);
    if (
      url.protocol !== "http:" ||
      !isLoopback ||
      !Number.isInteger(port) ||
      port < 1 ||
      port > 65535 ||
      url.username ||
      url.password
    ) {
      return null;
    }

    return url.origin;
  } catch {
    return null;
  }
}

function sanitizeTearOffRoute(routePath) {
  if (typeof routePath !== "string") return "generic";
  const trimmed = routePath.trim();
  if (!trimmed) return "generic";
  if (/^[a-z0-9_-]+$/i.test(trimmed)) return trimmed;
  if (/^\/week-plan\/window\/\d{4}-\d{2}-\d{2}\?view=[a-f0-9]{32}$/.test(trimmed)) return trimmed;
  if (/^\/project-plan\/[a-z0-9](?:[a-z0-9._-]|%3A){0,127}$/i.test(trimmed)) return trimmed;
  if (/^\/(?!\/)[a-z0-9/_-]*$/i.test(trimmed)) return trimmed;
  return "generic";
}

function createRequestRateLimiter({ limit, windowMs, now = Date.now } = {}) {
  const safeLimit = Number.isInteger(limit) && limit > 0 ? limit : 1;
  const safeWindowMs =
    Number.isFinite(windowMs) && windowMs > 0 ? windowMs : 1000;
  const attempts = [];

  return {
    tryConsume() {
      const currentTime = Number(now());
      const cutoff = currentTime - safeWindowMs;
      while (attempts.length && attempts[0] <= cutoff) attempts.shift();
      if (attempts.length >= safeLimit) return false;
      attempts.push(currentTime);
      return true;
    },
  };
}

function sanitizeUpdaterInfo(info) {
  const version =
    typeof info?.version === "string" &&
    /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(info.version.trim())
      ? info.version.trim()
      : null;
  if (!version) return null;

  const releaseDateValue =
    typeof info?.releaseDate === "string" ? Date.parse(info.releaseDate) : NaN;
  return {
    version,
    releaseDate: Number.isFinite(releaseDateValue)
      ? new Date(releaseDateValue).toISOString()
      : undefined,
  };
}

function sanitizeUpdaterProgress(progress) {
  const finiteNonNegative = (value) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  };

  return {
    percent: Math.min(100, finiteNonNegative(progress?.percent)),
    bytesPerSecond: finiteNonNegative(progress?.bytesPerSecond),
    transferred: finiteNonNegative(progress?.transferred),
    total: finiteNonNegative(progress?.total),
  };
}

function isAllowedRendererMethod(method) {
  return (
    typeof method === "string" &&
    ALLOWED_RENDERER_METHODS.has(method.toUpperCase())
  );
}

function isAllowedRendererHost(hostHeader, port) {
  return (
    typeof hostHeader === "string" &&
    Number.isInteger(port) &&
    port >= 1 &&
    port <= 65535 &&
    hostHeader.toLowerCase() === `127.0.0.1:${port}`
  );
}

function isAllowedRendererPermission(permission) {
  return (
    typeof permission === "string" &&
    ALLOWED_RENDERER_PERMISSIONS.has(permission)
  );
}

function addScriptNonceToHtml(html, nonce) {
  if (typeof html !== "string" || !SAFE_CSP_NONCE_RE.test(nonce || "")) {
    return null;
  }

  return html.replace(
    /<script(?![^>]*\bnonce\s*=)/gi,
    `<script nonce="${nonce}"`,
  );
}

function createRendererContentSecurityPolicy(nonce, resourcePath) {
  if (!SAFE_CSP_NONCE_RE.test(nonce || "")) {
    return null;
  }

  const ocrWasm = resourcePath === '/ocr/worker.min.js' ? " 'wasm-unsafe-eval'" : '';
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'${ocrWasm}`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

function sanitizeOpenDialogOptions(options = {}) {
  const requestedProperties = Array.isArray(options.properties)
    ? options.properties
    : [];
  const properties = requestedProperties.filter((property) =>
    ALLOWED_OPEN_DIALOG_PROPERTIES.has(property),
  );

  if (!properties.includes("openFile")) {
    properties.unshift("openFile");
  }

  const filters = Array.isArray(options.filters)
    ? options.filters
        .slice(0, 8)
        .map((filter) => {
          const name = sanitizeDesktopText(filter?.name, "Dateien", 60);
          const extensions = Array.isArray(filter?.extensions)
            ? filter.extensions
                .map((extension) =>
                  typeof extension === "string"
                    ? extension.replace(/^\./, "").trim()
                    : "",
                )
                .filter(
                  (extension) =>
                    SAFE_FILE_EXTENSION_RE.test(extension) &&
                    ALLOWED_DESKTOP_SELECT_EXTENSIONS.has(
                      extension.toLowerCase(),
                    ),
                )
                .slice(0, 32)
            : [];

          return extensions.length ? { name, extensions } : null;
        })
        .filter(Boolean)
    : undefined;

  const safeFilters = filters?.length
    ? filters
    : [
        {
          name: "Unterstützte Dokumente",
          extensions: [...ALLOWED_DESKTOP_SELECT_EXTENSIONS],
        },
      ];

  return {
    properties,
    filters: safeFilters,
    title: sanitizeDesktopText(options.title, "Datei auswählen", 80),
  };
}

function isAllowedAppNavigation(targetUrl, appBaseUrl) {
  if (typeof targetUrl !== "string" || typeof appBaseUrl !== "string") {
    return false;
  }

  try {
    const target = new URL(targetUrl);
    const base = new URL(appBaseUrl);

    if (target.protocol === "file:" && base.protocol === "file:") {
      return isPathInside(
        path.dirname(fileURLToPath(base)),
        fileURLToPath(target),
      );
    }

    if (
      (target.protocol === "http:" || target.protocol === "https:") &&
      (base.protocol === "http:" || base.protocol === "https:")
    ) {
      return target.origin === base.origin;
    }

    return false;
  } catch {
    return false;
  }
}

function isTrustedIpcSender({
  senderUrl,
  appBaseUrl,
  isMainFrame,
  isKnownWindow,
} = {}) {
  return (
    isMainFrame === true &&
    isKnownWindow === true &&
    isAllowedAppNavigation(senderUrl, appBaseUrl)
  );
}

function createDesktopSecurityPolicy(options = {}) {
  const appPaths = options.appPaths || {};
  const appDocumentDir = normalizePath(appPaths.appDocumentDir);
  const eInvoiceValidationDir = normalizePath(appPaths.eInvoiceValidationDir);
  const allowedExternalHosts = new Set(
    (options.allowedExternalHosts || []).map((host) => host.toLowerCase()),
  );
  const selectedFiles = new Set(
    dedupePaths(options.initialSelectedFiles || []),
  );

  const readableRoots = dedupePaths([
    appDocumentDir,
    eInvoiceValidationDir,
  ]);
  const writableRoots = dedupePaths([appDocumentDir]);

  function isUnderRoots(targetPath, roots) {
    return roots.some((root) => isPathInside(root, targetPath));
  }

  function registerSelectedPaths(filePaths = []) {
    const registered = [];
    for (const filePath of filePaths) {
      const normalized = normalizePath(filePath);
      if (!normalized) continue;

      selectedFiles.add(normalized);
      registered.push(normalized);
    }
    return registered;
  }

  function getSelectedPaths() {
    return [...selectedFiles];
  }

  function revokeSelectedPaths(filePaths = []) {
    const revoked = [];
    for (const filePath of filePaths) {
      const normalized = normalizePath(filePath);
      if (normalized && selectedFiles.delete(normalized)) {
        revoked.push(normalized);
      }
    }
    return revoked;
  }

  function canAccessFile(targetPath) {
    const normalized = normalizePath(targetPath);
    if (!normalized) {
      return { ok: false, reason: "invalid_path" };
    }

    if (selectedFiles.has(normalized)) {
      return { ok: true, path: normalized };
    }

    if (isUnderRoots(normalized, readableRoots)) {
      return { ok: true, path: normalized };
    }

    return { ok: false, reason: "path_not_allowed" };
  }

  function resolveWritableFile(filename, requestedDirectory) {
    const safeName = sanitizeFilename(filename);
    if (!safeName) {
      return { ok: false, reason: "invalid_filename" };
    }
    if (!isAllowedDesktopFileType(safeName)) {
      return { ok: false, reason: "unsupported_file_type" };
    }

    const targetDirectory = normalizePath(requestedDirectory) || appDocumentDir;
    if (!targetDirectory || !isUnderRoots(targetDirectory, writableRoots)) {
      return { ok: false, reason: "directory_not_allowed" };
    }

    const targetPath = path.resolve(targetDirectory, safeName);
    if (!isPathInside(targetDirectory, targetPath)) {
      return { ok: false, reason: "path_not_allowed" };
    }

    return {
      ok: true,
      directory: targetDirectory,
      path: targetPath,
      name: safeName,
    };
  }

  function resolveImportedFileForDeletion(targetPath) {
    const normalized = normalizePath(targetPath);
    if (!normalized) {
      return { ok: false, reason: "invalid_path" };
    }

    if (
      !appDocumentDir ||
      normalized === appDocumentDir ||
      !isPathInside(appDocumentDir, normalized)
    ) {
      return { ok: false, reason: "path_not_allowed" };
    }

    return { ok: true, path: normalized };
  }

  function resolveEInvoiceArtifactForDeletion(targetPath) {
    const normalized = normalizePath(targetPath);
    if (!normalized) {
      return { ok: false, reason: "invalid_path" };
    }

    const allowedRoots = [appDocumentDir, eInvoiceValidationDir].filter(
      Boolean,
    );
    if (
      allowedRoots.some((root) => normalized === root) ||
      !allowedRoots.some((root) => isPathInside(root, normalized))
    ) {
      return { ok: false, reason: "path_not_allowed" };
    }

    return { ok: true, path: normalized };
  }

  function isAllowedExternalUrl(targetUrl) {
    if (typeof targetUrl !== "string") {
      return false;
    }

    try {
      const url = new URL(targetUrl);
      return (
        url.protocol === "https:" &&
        (allowedExternalHosts.has(url.hostname.toLowerCase()) ||
          url.href === "https://erechnungsvalidator.service-bw.de/")
      );
    } catch {
      return false;
    }
  }

  return {
    canAccessFile,
    getSelectedPaths,
    registerSelectedPaths,
    revokeSelectedPaths,
    resolveImportedFileForDeletion,
    resolveEInvoiceArtifactForDeletion,
    resolveWritableFile,
    isAllowedExternalUrl,
    readableRoots,
    writableRoots,
  };
}

const unloadGuardWindows = new WeakSet();

/** Electron does not show a browser beforeunload prompt by itself. Stay is the safe default. */
function installDesktopUnloadGuard(browserWindow, showQuestion) {
  if (unloadGuardWindows.has(browserWindow)) return;
  unloadGuardWindows.add(browserWindow);
  let asking = false;
  browserWindow.webContents.on('will-prevent-unload', (event) => {
    if (asking || browserWindow.isDestroyed()) return;
    asking = true;
    try {
      const choice = showQuestion({
        type: 'question', title: 'Ungespeicherte Eingaben',
        message: 'Möchten Sie die Ansicht wirklich verlassen oder neu laden?',
        detail: 'Es gibt ungespeicherte Eingaben oder einen laufenden Vorgang. Nur ein verfügbarer Sitzungsentwurf kann wiederhergestellt werden. Beim Beenden der App kann er verloren gehen.',
        buttons: ['Weiter bearbeiten', 'Ungespeichert verlassen'], defaultId: 0, cancelId: 0, noLink: true,
      });
      // For this Electron event preventDefault means ALLOW unload, not cancel it.
      if (choice === 1 && !browserWindow.isDestroyed()) event.preventDefault();
    } catch { /* Failed/dismissed prompts must never discard inputs. */ }
    finally { asking = false; }
  });
}

module.exports = {
  installDesktopUnloadGuard,
  MAX_DESKTOP_FILE_BYTES,
  addScriptNonceToHtml,
  createRendererContentSecurityPolicy,
  createRequestRateLimiter,
  createDesktopSecurityPolicy,
  isPathInside,
  isAllowedAppNavigation,
  isAllowedDesktopFileType,
  isAllowedRendererHost,
  isAllowedRendererMethod,
  isAllowedRendererPermission,
  isAllowedPrintPreviewWindow,
  isTrustedIpcSender,
  resolveDevRendererUrl,
  resolveRendererServerPort,
  sanitizeDesktopText,
  sanitizeDiagnosticLogText,
  sanitizeFilename,
  sanitizeOpenDialogOptions,
  sanitizeTearOffRoute,
  sanitizeUpdaterInfo,
  sanitizeUpdaterProgress,
  sanitizeWindowDimension,
  validateBase64Payload,
};
