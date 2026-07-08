const path = require("path");
const { fileURLToPath } = require("url");

const MAX_DESKTOP_FILE_BYTES = 50 * 1024 * 1024;
const WINDOWS_RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
const SAFE_BASE64_RE = /^[A-Za-z0-9+/]*={0,2}$/;
const CONTROL_CHARS_RE = /[\x00-\x1F\x7F]/g;
const ALLOWED_OPEN_DIALOG_PROPERTIES = new Set(["openFile", "multiSelections"]);
const SAFE_FILE_EXTENSION_RE = /^[a-z0-9]{1,16}$/i;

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
  const normalized = compact(values)
    .map(normalizePath)
    .filter(Boolean);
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

function sanitizeWindowDimension(value, fallback, min = 480, max = 2400) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, Math.round(parsed)));
}

function sanitizeOpenDialogOptions(options = {}) {
  const requestedProperties = Array.isArray(options.properties)
    ? options.properties
    : [];
  const properties = requestedProperties.filter((property) =>
    ALLOWED_OPEN_DIALOG_PROPERTIES.has(property)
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
                    : ""
                )
                .filter((extension) => SAFE_FILE_EXTENSION_RE.test(extension))
                .slice(0, 32)
            : [];

          return extensions.length ? { name, extensions } : null;
        })
        .filter(Boolean)
    : undefined;

  return {
    properties,
    filters,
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
      return isPathInside(path.dirname(fileURLToPath(base)), fileURLToPath(target));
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

function createDesktopSecurityPolicy(options = {}) {
  const appPaths = options.appPaths || {};
  const appDocumentDir = normalizePath(appPaths.appDocumentDir);
  const allowedExternalHosts = new Set(
    (options.allowedExternalHosts || []).map((host) => host.toLowerCase())
  );
  const selectedFiles = new Set();
  const selectedDirectories = new Set();

  const readableRoots = dedupePaths([
    appDocumentDir,
    appPaths.userData,
    appPaths.documents,
    appPaths.desktop,
    appPaths.downloads,
    appPaths.pictures,
  ]);
  const writableRoots = dedupePaths([
    appDocumentDir,
    appPaths.documents,
    appPaths.desktop,
    appPaths.downloads,
  ]);

  function isUnderRoots(targetPath, roots) {
    return roots.some((root) => isPathInside(root, targetPath));
  }

  function registerSelectedPaths(filePaths = []) {
    const registered = [];
    for (const filePath of filePaths) {
      const normalized = normalizePath(filePath);
      if (!normalized) continue;

      selectedFiles.add(normalized);
      selectedDirectories.add(path.dirname(normalized));
      registered.push(normalized);
    }
    return registered;
  }

  function canAccessFile(targetPath) {
    const normalized = normalizePath(targetPath);
    if (!normalized) {
      return { ok: false, reason: "invalid_path" };
    }

    if (selectedFiles.has(normalized)) {
      return { ok: true, path: normalized };
    }

    if ([...selectedDirectories].some((directory) => isPathInside(directory, normalized))) {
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

  function isAllowedExternalUrl(targetUrl) {
    if (typeof targetUrl !== "string") {
      return false;
    }

    try {
      const url = new URL(targetUrl);
      return url.protocol === "https:" && allowedExternalHosts.has(url.hostname.toLowerCase());
    } catch {
      return false;
    }
  }

  return {
    canAccessFile,
    registerSelectedPaths,
    resolveWritableFile,
    isAllowedExternalUrl,
    readableRoots,
    writableRoots,
  };
}

module.exports = {
  MAX_DESKTOP_FILE_BYTES,
  createDesktopSecurityPolicy,
  isPathInside,
  isAllowedAppNavigation,
  sanitizeDesktopText,
  sanitizeFilename,
  sanitizeOpenDialogOptions,
  sanitizeWindowDimension,
  validateBase64Payload,
};
