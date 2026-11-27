const { app, BrowserWindow, Menu, Tray, dialog, ipcMain, Notification, nativeImage, safeStorage, screen, session, shell } = require('electron');
const http = require('http');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs/promises');
const fsSync = require('fs');
const {
  MAX_DESKTOP_FILE_BYTES,
  addScriptNonceToHtml,
  createRendererContentSecurityPolicy,
  createRequestRateLimiter,
  createDesktopSecurityPolicy,
  installDesktopUnloadGuard,
  isAllowedAppNavigation,
  isAllowedDesktopFileType,
  isAllowedRendererHost,
  isAllowedRendererMethod,
  isAllowedRendererPermission,
  isAllowedPrintPreviewWindow,
  isTrustedIpcSender,
  resolveDevRendererUrl,
  resolveRendererServerPort,
  sanitizeDiagnosticLogText,
  sanitizeOpenDialogOptions,
  sanitizeTearOffRoute,
  sanitizeUpdaterInfo,
  sanitizeUpdaterProgress,
  sanitizeDesktopText,
  sanitizeWindowDimension,
  validateBase64Payload,
} = require("./security.cjs");
const { createEInvoiceValidator } = require("./einvoice-validator.cjs");
const { createAuditAnchorStore } = require("./audit-anchor.cjs");
const { createCalculationArchive } = require('./calculation-archive.cjs');
const { createDesktopApiProxy } = require("./api-proxy.cjs");
const {
  createPlanWindowPlacementStore, fitPlanWindowBounds, intersectsArea, planWindowKind, restorePlanWindowBounds, sameBounds,
} = require("./plan-window-placement.cjs");
const desktopApiProxy = createDesktopApiProxy(process.env.BAUPLAN_DESKTOP_API_URL);
const desktopAuthProxy = createDesktopApiProxy(process.env.BAUPLAN_DESKTOP_AUTH_URL, {
  routePrefix: "/auth-provider/", stripPrefix: true, allowApiKey: true,
});

let mainWindow;
let tray = null;
let updateReadyToInstall = false;
let updateCheckActive = false;
let updateDownloadActive = false;
let updateInstallRequested = false;
let updateAvailableInfo = null;
const tearOffWindows = new Set();
const tearOffWindowsByRoute = new Map();
const planWindows = new Set();
let planDisplayTimer;
const MAX_TEAR_OFF_WINDOWS = 4;
const notificationRateLimiter = createRequestRateLimiter({
  limit: 3,
  windowMs: 10_000,
});
let autoUpdater = null;
let rendererServer = null;
let rendererServerPromise = null;
let rendererBaseUrl = null;
const hasSingleInstanceLock = app.requestSingleInstanceLock();

const DIST_DIR = path.join(__dirname, "../dist");
const DEFAULT_PACKAGED_RENDERER_PORT = 43877;
const RENDERER_SERVER_PORT = resolveRendererServerPort(
  process.env.BAUPLAN_DESKTOP_RENDERER_PORT ||
    String(DEFAULT_PACKAGED_RENDERER_PORT),
);
const DEV_RENDERER_URL = resolveDevRendererUrl(
  process.env.ELECTRON_START_URL,
  app.isPackaged,
);
const STARTUP_LOG_PATH = path.join(
  process.env.TEMP || process.env.TMP || process.cwd(),
  "bauplan-buddy-desktop.log"
);
const MAX_STARTUP_LOG_BYTES = 512 * 1024;
const APP_DOCUMENT_DIR = path.join(app.getPath("documents"), "Bauplan Buddy");
const E_INVOICE_RUNTIME_DIR = app.isPackaged
  ? path.join(process.resourcesPath, "einvoice-validator")
  : path.join(__dirname, "..", ".cache", "einvoice-validator", "runtime");
const E_INVOICE_VALIDATION_DIR = path.join(app.getPath("userData"), "einvoice-validation");
const FILE_ACCESS_GRANTS_PATH = path.join(
  app.getPath("userData"),
  "file-access-grants.json",
);
const calculationArchive = createCalculationArchive(path.join(app.getPath('userData'), 'calculation-archive-folders.json'));
const planWindowPlacements = createPlanWindowPlacementStore(path.join(app.getPath("userData"), "plan-window-placement.json"),
  error => writeStartupLog("plan-window-placement:save-failed", error?.message));
const AUDIT_ANCHOR_PATH = path.join(
  app.getPath("userData"),
  "invoice-audit-anchor.bin",
);
const auditAnchorStore = createAuditAnchorStore({
  filePath: AUDIT_ANCHOR_PATH,
  encryption: safeStorage,
});
const SENSITIVE_LOG_PATHS = [
  app.getPath("home"),
  app.getPath("userData"),
  app.getPath("documents"),
  process.env.TEMP,
  process.env.TMP,
]
  .filter((item) => typeof item === "string" && item)
  .sort((left, right) => right.length - left.length);

function loadSelectedFileGrants() {
  try {
    const grantFile = fsSync.statSync(FILE_ACCESS_GRANTS_PATH);
    if (!grantFile.isFile() || grantFile.size > 1024 * 1024) return [];
    const parsed = JSON.parse(fsSync.readFileSync(FILE_ACCESS_GRANTS_PATH, "utf8"));
    return parsed?.version === 1 && Array.isArray(parsed.paths)
      ? parsed.paths
          .filter((item) => typeof item === "string" && item.length <= 32768)
          .slice(0, 10000)
      : [];
  } catch {
    return [];
  }
}

const eInvoiceValidator = createEInvoiceValidator({
  runtimeDir: E_INVOICE_RUNTIME_DIR,
  workRoot: E_INVOICE_VALIDATION_DIR,
  manifestPath: path.join(__dirname, "resources", "einvoice-validator", "manifest.json"),
});
const desktopSecurity = createDesktopSecurityPolicy({
  appPaths: {
    appDocumentDir: APP_DOCUMENT_DIR,
    eInvoiceValidationDir: E_INVOICE_VALIDATION_DIR,
  },
  initialSelectedFiles: loadSelectedFileGrants(),
  allowedExternalHosts: [
    "bauplan-buddy.de",
    "www.bauplan-buddy.de",
    "bauplanbuddy.com",
    "www.bauplanbuddy.com",
    "updates.bauplanbuddy.com",
    "github.com",
  ],
});

async function persistSelectedFileGrants() {
  const temporaryPath = `${FILE_ACCESS_GRANTS_PATH}.tmp`;
  const payload = JSON.stringify({
    version: 1,
    paths: desktopSecurity.getSelectedPaths(),
  });

  try {
    await fs.mkdir(path.dirname(FILE_ACCESS_GRANTS_PATH), { recursive: true });
    await fs.writeFile(temporaryPath, payload, "utf8");
    await fs.rename(temporaryPath, FILE_ACCESS_GRANTS_PATH);
  } catch (error) {
    await fs.rm(temporaryPath, { force: true }).catch(() => {});
    writeStartupLog("file-access-grants:persist-failed", error?.message);
  }
}

function redactKnownPaths(value) {
  let redacted = value;
  for (const sensitivePath of SENSITIVE_LOG_PATHS) {
    redacted = redacted.split(sensitivePath).join("[local-path]");
    redacted = redacted
      .split(sensitivePath.replace(/\\/g, "\\\\"))
      .join("[local-path]");
  }
  return redacted;
}

function serializeStartupLogDetails(details) {
  if (details === undefined || details === null || details === "") return "";
  let serialized;
  try {
    serialized = typeof details === "string" ? details : JSON.stringify(details);
  } catch {
    serialized = "unserializable_details";
  }
  return sanitizeDiagnosticLogText(redactKnownPaths(serialized));
}

function writeStartupLog(message, details) {
  try {
    const timestamp = new Date().toISOString();
    const safeMessage = sanitizeDiagnosticLogText(message, 120) || "diagnostic";
    const safeDetails = serializeStartupLogDetails(details);
    const suffix = safeDetails ? ` ${safeDetails}` : "";
    const line = `[${timestamp}] ${safeMessage}${suffix}\n`;
    const currentSize = fsSync.statSync(STARTUP_LOG_PATH, {
      throwIfNoEntry: false,
    })?.size || 0;
    if (currentSize + Buffer.byteLength(line, "utf8") > MAX_STARTUP_LOG_BYTES) {
      fsSync.writeFileSync(
        STARTUP_LOG_PATH,
        `[${timestamp}] diagnostic:log-limit-reached\n`,
        "utf8",
      );
    }
    fsSync.appendFileSync(STARTUP_LOG_PATH, line, "utf8");
  } catch (error) {
    // Logging must never crash the desktop process.
  }
}

if (hasSingleInstanceLock) {
  try {
    fsSync.writeFileSync(STARTUP_LOG_PATH, "", "utf8");
  } catch {
    // Diagnostics remain optional when the temp directory is unavailable.
  }
}

const IPC_CHANNELS = {
  PING: "desktop:ping",
  OPEN_TEAR_OFF: "desktop:open-tear-off",
  NOTIFY: "desktop:notify",
  OPEN_EXTERNAL: "desktop:open-external",
  OPEN_PATH: "desktop:file:open-path",
  OPEN_FILE_DIALOG: "desktop:file:open-dialog",
  READ_FILE: "desktop:file:read",
  WRITE_FILE: "desktop:file:write",
  CHOOSE_CALCULATION_ARCHIVE: 'desktop:calculation-archive:choose',
  WRITE_CALCULATION_ARCHIVE: 'desktop:calculation-archive:write',
  PROJECT_ARCHIVE_FILES: 'desktop:calculation-archive:project-files',
  DELETE_IMPORTED_FILE: "desktop:file:delete-imported",
  DELETE_EINVOICE_ARTIFACT: "desktop:file:delete-einvoice-artifact",
  REVOKE_FILE_ACCESS: "desktop:file:revoke-access",
  FILE_EXISTS: "desktop:file:exists",
  CHECK_FOR_UPDATES: "desktop:updater:check",
  DOWNLOAD_UPDATE: "desktop:updater:download",
  INSTALL_UPDATE: "desktop:updater:install",
  GET_DIAGNOSTICS: "desktop:diagnostics:get",
  AUDIT_ANCHOR_INSPECT: "desktop:audit-anchor:inspect",
  AUDIT_ANCHOR_INITIALIZE: "desktop:audit-anchor:initialize",
  AUDIT_ANCHOR_ADVANCE: "desktop:audit-anchor:advance",
  AUDIT_ANCHOR_REPLACE_FOR_RESTORE:
    "desktop:audit-anchor:replace-for-restore",
  AUDIT_ANCHOR_RECOVER_FOR_RESTORE:
    "desktop:audit-anchor:recover-for-restore",
  GET_EINVOICE_VALIDATOR_STATUS: "desktop:einvoice-validator:status",
  VALIDATE_EINVOICE_XML: "desktop:einvoice-validator:validate",
  VALIDATE_GENERATED_EINVOICE_XML:
    "desktop:einvoice-validator:validate-generated",
};

function getMimeTypeForServer(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case ".html":
      return "text/html; charset=utf-8";
    case ".js":
    case ".mjs":
      return "application/javascript; charset=utf-8";
    case ".css":
      return "text/css; charset=utf-8";
    case ".json":
      return "application/json; charset=utf-8";
    case ".svg":
      return "image/svg+xml";
    case ".ico":
      return "image/x-icon";
    case ".png":
      return "image/png";
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".webp":
      return "image/webp";
    case ".woff":
      return "font/woff";
    case ".woff2":
      return "font/woff2";
    case ".ttf":
      return "font/ttf";
    default:
      return "application/octet-stream";
  }
}

function resolveRendererFile(requestPath) {
  let decodedPath = "/";
  try {
    decodedPath = decodeURIComponent(requestPath || "/");
  } catch {
    return path.join(DIST_DIR, "index.html");
  }

  const sanitizedPath = decodedPath.replace(/^\/+/, "");
  const normalizedPath = path.normalize(sanitizedPath);
  const candidatePath = path.resolve(DIST_DIR, normalizedPath);
  const relativePath = path.relative(DIST_DIR, candidatePath);
  const isInsideDist =
    relativePath === "" ||
    (relativePath && !relativePath.startsWith("..") && !path.isAbsolute(relativePath));
  const hasFileExtension = path.extname(normalizedPath) !== "";

  if (!isInsideDist) {
    return path.join(DIST_DIR, "index.html");
  }

  if (hasFileExtension && fsSync.existsSync(candidatePath) && fsSync.statSync(candidatePath).isFile()) {
    return candidatePath;
  }

  return path.join(DIST_DIR, "index.html");
}

function ensureRendererServer() {
  if (isDev()) {
    return Promise.resolve(DEV_RENDERER_URL);
  }

  if (rendererBaseUrl) {
    return Promise.resolve(rendererBaseUrl);
  }

  if (rendererServerPromise) {
    return rendererServerPromise;
  }

  rendererServerPromise = new Promise((resolve, reject) => {
    const server = http.createServer(async (request, response) => {
      try {
        const address = server.address();
        const activePort =
          address && typeof address !== "string" ? address.port : 0;
        if (!isAllowedRendererHost(request.headers.host, activePort)) {
          response.writeHead(400, {
            "Content-Type": "text/plain; charset=utf-8",
          });
          response.end("Invalid host");
          return;
        }

        const requestUrl = new URL(request.url || "/", "http://127.0.0.1");
        if (requestUrl.pathname.startsWith("/auth-provider/")) {
          desktopAuthProxy(request, response, `http://127.0.0.1:${activePort}`);
          return;
        }
        if (requestUrl.pathname.startsWith("/api/")) {
          desktopApiProxy(request, response, `http://127.0.0.1:${activePort}`);
          return;
        }
        if (!isAllowedRendererMethod(request.method)) {
          response.writeHead(405, { "Content-Type": "text/plain; charset=utf-8", Allow: "GET, HEAD" });
          response.end("Method not allowed");
          return;
        }
        const filePath = resolveRendererFile(requestUrl.pathname);
        const mimeType = getMimeTypeForServer(filePath);
        const rawFileContents = await fs.readFile(filePath);
        const nonce = crypto.randomBytes(18).toString("base64url");
        const contentSecurityPolicy = createRendererContentSecurityPolicy(nonce, requestUrl.pathname);
        const fileContents = mimeType.startsWith("text/html")
          ? addScriptNonceToHtml(rawFileContents.toString("utf8"), nonce)
          : rawFileContents;
        if (!contentSecurityPolicy || fileContents === null) {
          throw new Error("Could not create renderer content security policy");
        }

        response.writeHead(200, {
          "Content-Type": mimeType,
          "Cache-Control": "no-store",
          "Content-Security-Policy": contentSecurityPolicy,
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "no-referrer",
        });
        response.end(request.method === "HEAD" ? undefined : fileContents);
      } catch (error) {
        writeStartupLog("renderer-server:error", error?.message || String(error));
        response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
        response.end("Renderer server error");
      }
    });

    server.on("error", (error) => {
      writeStartupLog("renderer-server:listen-error", error?.message || String(error));
      rendererServerPromise = null;
      reject(error);
    });

    server.listen(RENDERER_SERVER_PORT, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        rendererServerPromise = null;
        reject(new Error("Could not determine renderer server address"));
        return;
      }

      rendererServer = server;
      rendererBaseUrl = `http://127.0.0.1:${address.port}`;
      writeStartupLog("renderer-server:listening", rendererBaseUrl);
      resolve(rendererBaseUrl);
    });
  });

  return rendererServerPromise;
}

async function getStartUrl() {
  if (isDev()) {
    return DEV_RENDERER_URL;
  }

  return ensureRendererServer();
}

function isDev() {
  return Boolean(DEV_RENDERER_URL);
}

function getCurrentBaseUrl() {
  return DEV_RENDERER_URL || rendererBaseUrl || `file://${path.join(__dirname, "../dist/index.html")}`;
}

function isHttpUrl(value) {
  return typeof value === "string" && /^https?:\/\//i.test(value);
}

function isValidAbsoluteFilePath(targetPath) {
  return typeof targetPath === "string" && path.isAbsolute(targetPath);
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case ".pdf":
      return "application/pdf";
    case ".png":
      return "image/png";
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".webp":
      return "image/webp";
    case ".gif":
      return "image/gif";
    case ".txt":
      return "text/plain";
    case ".json":
      return "application/json";
    default:
      return "application/octet-stream";
  }
}

async function readStartupLogTail(maxLines = 60) {
  try {
    const contents = await fs.readFile(STARTUP_LOG_PATH, "utf8");
    return contents
      .split(/\r?\n/)
      .filter(Boolean)
      .slice(-maxLines)
      .join("\n");
  } catch {
    return "";
  }
}

function buildTearOffUrl(routePath) {
  const startUrl = getCurrentBaseUrl();
  const sanitizedRoute = sanitizeTearOffRoute(routePath);

  if (planWindowKind(sanitizedRoute)) {
    const url = new URL(startUrl);
    url.hash = sanitizedRoute;
    return url.toString();
  }

  if (isHttpUrl(startUrl) && sanitizedRoute.startsWith("/")) {
    const url = new URL(startUrl);
    url.pathname = sanitizedRoute;
    const params = new URLSearchParams(url.search);
    params.set("tearoff", "true");
    params.set("route", sanitizedRoute);
    url.search = params.toString();
    return url.toString();
  }

  if (sanitizedRoute.startsWith("/")) {
    return `${startUrl}#${sanitizedRoute}`;
  }

  const separator = startUrl.includes("?") ? "&" : "?";
  return `${startUrl}${separator}tearoff=true&route=${encodeURIComponent(sanitizedRoute)}`;
}

function installNavigationGuards(browserWindow, appBaseUrl) {
  installDesktopUnloadGuard(browserWindow, options => dialog.showMessageBoxSync(browserWindow, options));
  browserWindow.webContents.on("will-attach-webview", (event) => {
    event.preventDefault();
  });

  browserWindow.webContents.setWindowOpenHandler((details) => {
    if (details.url === "about:blank") {
      writeStartupLog("window:print-preview-request", {
        allowed: isAllowedPrintPreviewWindow(details),
        frameName: details.frameName,
        features: details.features,
      });
    }
    if (isAllowedPrintPreviewWindow(details)) {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          width: 980,
          height: 760,
          autoHideMenuBar: true,
          webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            webSecurity: true,
            webviewTag: false,
            allowRunningInsecureContent: false,
          },
        },
      };
    }

    const { url } = details;
    if (desktopSecurity.isAllowedExternalUrl(url)) {
      void shell.openExternal(url);
    }

    return { action: "deny" };
  });

  browserWindow.webContents.on("did-create-window", (childWindow) => {
    childWindow.setMenuBarVisibility(false);
    childWindow.webContents.on("will-attach-webview", (event) => {
      event.preventDefault();
    });
    childWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    childWindow.webContents.on("will-navigate", (event) => {
      event.preventDefault();
    });
  });

  browserWindow.webContents.on("will-navigate", (event, targetUrl) => {
    if (isAllowedAppNavigation(targetUrl, appBaseUrl)) {
      return;
    }

    event.preventDefault();
    if (desktopSecurity.isAllowedExternalUrl(targetUrl)) {
      void shell.openExternal(targetUrl);
    }
  });
}

function installRendererPermissionGuards() {
  const isTrustedPermissionRequest = (
    webContents,
    permission,
    requestingUrl,
    isMainFrame,
  ) => {
    const senderWindow = webContents
      ? BrowserWindow.fromWebContents(webContents)
      : null;
    const isKnownWindow = Boolean(
      senderWindow &&
        (senderWindow === mainWindow || tearOffWindows.has(senderWindow)),
    );
    return (
      isKnownWindow &&
      isMainFrame === true &&
      isAllowedRendererPermission(permission) &&
      isAllowedAppNavigation(requestingUrl, getCurrentBaseUrl())
    );
  };

  session.defaultSession.setPermissionRequestHandler(
    (webContents, permission, callback, details) => {
      callback(
        isTrustedPermissionRequest(
          webContents,
          permission,
          details?.requestingUrl || webContents?.getURL(),
          details?.isMainFrame,
        ),
      );
    },
  );
  session.defaultSession.setPermissionCheckHandler(
    (webContents, permission, requestingOrigin, details) =>
      isTrustedPermissionRequest(
        webContents,
        permission,
        details?.requestingUrl || requestingOrigin || webContents?.getURL(),
        true,
      ),
  );
}

function registerTrustedIpcHandler(channel, handler) {
  ipcMain.handle(channel, async (event, ...args) => {
    const senderWindow = BrowserWindow.fromWebContents(event.sender);
    const isKnownWindow = Boolean(
      senderWindow &&
        (senderWindow === mainWindow || tearOffWindows.has(senderWindow)),
    );
    const senderFrame = event.senderFrame;
    const trusted = isTrustedIpcSender({
      senderUrl: senderFrame?.url,
      appBaseUrl: getCurrentBaseUrl(),
      isMainFrame: Boolean(
        senderFrame && event.sender?.mainFrame === senderFrame,
      ),
      isKnownWindow,
    });

    if (!trusted) {
      writeStartupLog("ipc:blocked-untrusted-sender", {
        channel,
        senderUrl: senderFrame?.url || "unknown",
      });
      return { ok: false, reason: "untrusted_sender" };
    }

    return handler(event, ...args);
  });
}

async function createWindow() {
  writeStartupLog("window:create:start");
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      webviewTag: false,
      allowRunningInsecureContent: false,
    },
    show: false, // Don't show until ready-to-show
  });

  // Hide the default menu bar for a cleaner look
  mainWindow.setMenuBarVisibility(false);

  mainWindow.webContents.on("did-finish-load", () => {
    writeStartupLog("window:webcontents:did-finish-load", mainWindow.webContents.getURL());
  });

  mainWindow.webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedURL) => {
    writeStartupLog("window:webcontents:did-fail-load", {
      errorCode,
      errorDescription,
      validatedURL,
    });
  });

  mainWindow.webContents.on("render-process-gone", (_event, details) => {
    writeStartupLog("window:webcontents:render-process-gone", details);
  });

  // Determine URL to load based on environment
  const startUrl = await getStartUrl();
  installNavigationGuards(mainWindow, startUrl);
  writeStartupLog("window:create:load-url", startUrl);
  
  try {
    await mainWindow.loadURL(startUrl);
  } catch (error) {
    if (error?.code !== 'ERR_ABORTED' && error?.errno !== -3) {
      throw error;
    }
    writeStartupLog("window:create:load-url-aborted", startUrl);
  }
  writeStartupLog("window:create:load-url-complete", startUrl);

  mainWindow.once('ready-to-show', () => {
    writeStartupLog("window:ready-to-show");
    mainWindow.maximize();
    mainWindow.show();
  });

  mainWindow.on('closed', () => {
    writeStartupLog("window:closed");
    mainWindow = null;
  });
}

function focusMainWindow() {
  if (!mainWindow) {
    void createWindow();
    return;
  }

  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
}

if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    writeStartupLog("app:second-instance");
    focusMainWindow();
  });
}

function createTray() {
  if (tray) {
    return;
  }

  const iconCandidates = [
    path.join(__dirname, "..", "build", "icon.png"),
    path.join(__dirname, "..", "build", "tray.png"),
  ];
  const foundIcon = iconCandidates.find((candidate) => fsSync.existsSync(candidate));
  const trayImage = foundIcon
    ? nativeImage.createFromPath(foundIcon)
    : nativeImage.createFromDataURL(
        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGNgYAAAAAMAASsJTYQAAAAASUVORK5CYII="
      );

  tray = new Tray(trayImage);
  tray.setToolTip("Bauplan Buddy");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Bauplan Buddy öffnen", click: () => focusMainWindow() },
      { type: "separator" },
      { label: "Beenden", click: () => app.quit() },
    ])
  );
  tray.on("click", () => focusMainWindow());
}

function setupAutoUpdater() {
  try {
    ({ autoUpdater } = require("electron-updater"));
  } catch (error) {
    writeStartupLog("updater:unavailable", error?.message || String(error));
    autoUpdater = null;
    return;
  }

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.logger = {
    debug: (message) => writeStartupLog("updater:debug", message),
    info: (message) => writeStartupLog("updater:info", message),
    warn: (message) => writeStartupLog("updater:warn", message),
    error: (message) => writeStartupLog("updater:error", message),
  };

  const sendUpdaterEvent = (payload) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("desktop:updater:event", payload);
    }
  };

  autoUpdater.on("checking-for-update", () => {
    sendUpdaterEvent({ type: "checking-for-update" });
  });

  autoUpdater.on("update-available", (info) => {
    const safeInfo = sanitizeUpdaterInfo(info);
    updateReadyToInstall = false;
    updateAvailableInfo = safeInfo;
    sendUpdaterEvent({
      type: "update-available",
      version: updateAvailableInfo?.version || null,
    });
  });

  autoUpdater.on("update-not-available", (info) => {
    const safeInfo = sanitizeUpdaterInfo(info);
    updateReadyToInstall = false;
    updateAvailableInfo = null;
    sendUpdaterEvent({
      type: "update-not-available",
      version: safeInfo?.version || null,
    });
  });

  autoUpdater.on("download-progress", (progressObj) => {
    sendUpdaterEvent({
      type: "download-progress",
      progress: sanitizeUpdaterProgress(progressObj),
    });
  });

  autoUpdater.on("update-downloaded", (info) => {
    const safeInfo = sanitizeUpdaterInfo(info);
    updateReadyToInstall = true;
    updateDownloadActive = false;
    updateAvailableInfo = safeInfo || updateAvailableInfo;
    sendUpdaterEvent({
      type: "update-downloaded",
      version: updateAvailableInfo?.version || null,
    });
  });

  autoUpdater.on("error", (error) => {
    updateCheckActive = false;
    updateDownloadActive = false;
    writeStartupLog("updater:operation-failed", error?.message || String(error));
    sendUpdaterEvent({
      type: "error",
      message: "Der Update-Dienst ist derzeit nicht erreichbar.",
    });
  });
}

function ownerDisplay(owner) {
  return owner && !owner.isDestroyed() && !owner.isMinimized()
    ? screen.getDisplayMatching(owner.getBounds()) : screen.getPrimaryDisplay();
}

function normalPlanWindow(window) {
  return !window.isDestroyed() && !window.isMinimized() && !window.isMaximized() && !window.isFullScreen();
}

function keepPlanWindowVisible(window, onlyIfOffscreen = false) {
  if (!normalPlanWindow(window)) return;
  const bounds = window.getBounds();
  const match = screen.getDisplayMatching(bounds).workArea;
  const intersects = intersectsArea(bounds, match);
  if (intersects && onlyIfOffscreen) return;
  const area = intersects ? match : ownerDisplay(mainWindow).workArea;
  const fitted = fitPlanWindowBounds(bounds, area, !intersects);
  if (!sameBounds(bounds, fitted)) window.setBounds(fitted);
}

function schedulePlanDisplayRecovery() {
  clearTimeout(planDisplayTimer);
  planDisplayTimer = setTimeout(() => {
    for (const window of planWindows) keepPlanWindowVisible(window);
  }, 120);
  planDisplayTimer.unref();
}

function trackPlanWindow(window, kind) {
  planWindows.add(window);
  let lastBounds = window.getNormalBounds();
  function rememberPosition() {
    if (!normalPlanWindow(window)) return;
    const bounds = window.getNormalBounds();
    if (sameBounds(bounds, lastBounds)) return;
    lastBounds = bounds;
    planWindowPlacements.remember(kind, screen.getDisplayMatching(bounds), bounds);
  }
  window.on("move", rememberPosition);
  window.on("resize", rememberPosition);
  window.on("close", rememberPosition);
  const recover = () => setImmediate(() => keepPlanWindowVisible(window));
  window.on("unmaximize", recover);
  window.on("restore", recover);
  window.on("leave-full-screen", recover);
  window.on("closed", () => {
    planWindows.delete(window);
    planWindowPlacements.flush();
  });
}

function createTearOffWindow({ routePath, title, width, height }, owner) {
  const sanitizedRoute = sanitizeTearOffRoute(routePath);
  const existingWindow = tearOffWindowsByRoute.get(sanitizedRoute);
  if (existingWindow && !existingWindow.isDestroyed()) {
    if (existingWindow.isMinimized()) existingWindow.restore();
    if (planWindows.has(existingWindow)) keepPlanWindowVisible(existingWindow, true);
    existingWindow.show();
    existingWindow.focus();
    return {
      ok: true,
      reused: true,
      windowId: existingWindow.id,
      url: existingWindow.webContents.getURL() || buildTearOffUrl(sanitizedRoute),
    };
  }
  tearOffWindowsByRoute.delete(sanitizedRoute);
  if (tearOffWindows.size >= MAX_TEAR_OFF_WINDOWS) {
    return { ok: false, reason: "window_limit_reached" };
  }

  const kind = planWindowKind(sanitizedRoute);
  const size = { width: sanitizeWindowDimension(width, 800), height: sanitizeWindowDimension(height, 600) };
  const placement = kind
    ? restorePlanWindowBounds(planWindowPlacements.get(kind), screen.getAllDisplays(), ownerDisplay(owner), size)
    : size;
  const popoutWindow = new BrowserWindow({
    ...placement,
    title: sanitizeDesktopText(title, "Bauplan Buddy", 80),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      webviewTag: false,
      allowRunningInsecureContent: false,
    },
  });

  popoutWindow.setMenuBarVisibility(false);
  const fullUrl = buildTearOffUrl(sanitizedRoute);
  installNavigationGuards(popoutWindow, fullUrl);
  tearOffWindows.add(popoutWindow);
  tearOffWindowsByRoute.set(sanitizedRoute, popoutWindow);
  if (kind) trackPlanWindow(popoutWindow, kind);
  popoutWindow.on("closed", () => {
    tearOffWindows.delete(popoutWindow);
    if (tearOffWindowsByRoute.get(sanitizedRoute) === popoutWindow) {
      tearOffWindowsByRoute.delete(sanitizedRoute);
    }
  });

  popoutWindow.loadURL(fullUrl);
  return {
    ok: true,
    reused: false,
    windowId: popoutWindow.id,
    url: fullUrl,
  };
}

registerTrustedIpcHandler(IPC_CHANNELS.PING, () => ({
  ok: true,
  platform: process.platform,
  appVersion: app.getVersion(),
}));

registerTrustedIpcHandler(IPC_CHANNELS.AUDIT_ANCHOR_INSPECT, (_event, snapshot) =>
  auditAnchorStore.inspect(snapshot),
);

registerTrustedIpcHandler(
  IPC_CHANNELS.AUDIT_ANCHOR_INITIALIZE,
  (_event, snapshot) => auditAnchorStore.initialize(snapshot),
);

registerTrustedIpcHandler(
  IPC_CHANNELS.AUDIT_ANCHOR_ADVANCE,
  (_event, payload) =>
    auditAnchorStore.advance(payload?.previous, payload?.next),
);

registerTrustedIpcHandler(
  IPC_CHANNELS.AUDIT_ANCHOR_REPLACE_FOR_RESTORE,
  (_event, payload) =>
    auditAnchorStore.replaceForRestore(payload?.previous, payload?.next),
);

registerTrustedIpcHandler(
  IPC_CHANNELS.AUDIT_ANCHOR_RECOVER_FOR_RESTORE,
  (_event, payload) =>
    auditAnchorStore.recoverForRestore(payload?.current, payload?.next),
);

registerTrustedIpcHandler(IPC_CHANNELS.OPEN_TEAR_OFF, (event, payload) => {
  const { path: routePath, title, width, height } = payload || {};
  return createTearOffWindow({ routePath, title, width, height }, BrowserWindow.fromWebContents(event.sender));
});

registerTrustedIpcHandler(IPC_CHANNELS.NOTIFY, (_event, payload) => {
  const { title, body } = payload || {};
  if (!Notification.isSupported()) {
    return { ok: false, reason: "unsupported" };
  }
  if (!notificationRateLimiter.tryConsume()) {
    return { ok: false, reason: "rate_limited" };
  }

  const notification = new Notification({
    title: sanitizeDesktopText(title, "Bauplan Buddy", 80),
    body: sanitizeDesktopText(body, "", 240),
  });
  notification.show();
  return { ok: true };
});

registerTrustedIpcHandler(IPC_CHANNELS.OPEN_EXTERNAL, (_event, targetUrl) => {
  if (!desktopSecurity.isAllowedExternalUrl(targetUrl)) {
    return { ok: false, reason: "invalid_url" };
  }

  void shell.openExternal(targetUrl);
  return { ok: true };
});

async function resolveReadableRegularFile(targetPath) {
  const access = desktopSecurity.canAccessFile(targetPath);
  if (!access.ok) return access;
  if (!isAllowedDesktopFileType(access.path)) {
    return { ok: false, reason: "unsupported_file_type" };
  }

  try {
    const stat = await fs.lstat(access.path);
    if (stat.isSymbolicLink()) {
      return { ok: false, reason: "symbolic_link_not_allowed" };
    }
    if (!stat.isFile()) {
      return { ok: false, reason: "not_a_file" };
    }
    return { ok: true, path: access.path, stat };
  } catch (error) {
    return error?.code === "ENOENT"
      ? { ok: false, reason: "not_found" }
      : {
          ok: false,
          reason: "file_check_failed",
          message: error?.message || "Could not inspect file",
        };
  }
}

registerTrustedIpcHandler(IPC_CHANNELS.OPEN_PATH, async (_event, targetPath) => {
  const access = await resolveReadableRegularFile(targetPath);
  if (!access.ok) {
    return { ok: false, reason: access.reason };
  }

  try {
    const result = await shell.openPath(access.path);
    return result
      ? { ok: false, reason: "open_failed", message: result }
      : { ok: true };
  } catch (error) {
    return {
      ok: false,
      reason: "open_failed",
      message: error?.message || "Could not open file",
    };
  }
});

registerTrustedIpcHandler(IPC_CHANNELS.OPEN_FILE_DIALOG, async (_event, payload) => {
  const options = sanitizeOpenDialogOptions(payload);
  const result = await dialog.showOpenDialog({
    properties: options.properties,
    filters: options.filters,
    title: options.title,
  });

  const filePaths = desktopSecurity.registerSelectedPaths(
    result.filePaths.filter(isAllowedDesktopFileType),
  );
  if (filePaths.length) {
    await persistSelectedFileGrants();
  }

  return {
    canceled: result.canceled,
    filePaths,
  };
});

registerTrustedIpcHandler(IPC_CHANNELS.READ_FILE, async (_event, targetPath) => {
  const access = await resolveReadableRegularFile(targetPath);
  if (!access.ok) {
    return { ok: false, reason: access.reason };
  }

  try {
    if (access.stat.size > MAX_DESKTOP_FILE_BYTES) {
      return { ok: false, reason: "payload_too_large" };
    }

    const data = await fs.readFile(access.path);
    const encoded = data.toString("base64");
    const validation = validateBase64Payload(encoded);
    if (!validation.ok) {
      return { ok: false, reason: validation.reason };
    }

    return {
      ok: true,
      path: access.path,
      name: path.basename(access.path),
      mimeType: getMimeType(access.path),
      size: data.byteLength,
      dataBase64: encoded,
    };
  } catch (error) {
    return {
      ok: false,
      reason: "read_failed",
      message: error?.message || "Could not read file",
    };
  }
});

registerTrustedIpcHandler(IPC_CHANNELS.WRITE_FILE, async (_event, payload) => {
  const { filename, dataBase64, directory } = payload || {};
  const target = desktopSecurity.resolveWritableFile(filename, directory);
  if (!target.ok) {
    return { ok: false, reason: target.reason };
  }
  const payloadValidation = validateBase64Payload(dataBase64);
  if (!payloadValidation.ok) {
    return { ok: false, reason: payloadValidation.reason };
  }

  try {
    await fs.mkdir(target.directory, { recursive: true });
    try {
      const existing = await fs.lstat(target.path);
      if (existing.isSymbolicLink() || !existing.isFile()) {
        return { ok: false, reason: "target_not_a_regular_file" };
      }
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
    await fs.writeFile(target.path, Buffer.from(payloadValidation.dataBase64, "base64"));
    desktopSecurity.registerSelectedPaths([target.path]);
    return {
      ok: true,
      path: target.path,
      name: target.name,
      mimeType: getMimeType(target.path),
    };
  } catch (error) {
    return {
      ok: false,
      reason: "write_failed",
      message: error?.message || "Could not write file",
    };
  }
});

registerTrustedIpcHandler(IPC_CHANNELS.CHOOSE_CALCULATION_ARCHIVE, async event => {
  const owner = BrowserWindow.fromWebContents(event.sender);
  const options = { title: 'Stammordner für Kalkulationen wählen', properties: ['openDirectory', 'createDirectory'] };
  try {
    const result = await (owner ? dialog.showOpenDialog(owner, options) : dialog.showOpenDialog(options));
    if (result.canceled || !result.filePaths[0]) return { canceled: true };
    return { folder: await calculationArchive.remember(result.filePaths[0]) };
  } catch { return { reason: 'archive_directory_invalid' }; }
});

registerTrustedIpcHandler(IPC_CHANNELS.WRITE_CALCULATION_ARCHIVE, async (_event, payload) => {
  const result = await calculationArchive.write(payload);
  if (result.ok) desktopSecurity.registerSelectedPaths([result.path]);
  return result;
});

registerTrustedIpcHandler(IPC_CHANNELS.PROJECT_ARCHIVE_FILES, (_event, payload) => calculationArchive.projectFiles(payload));

async function deleteManagedFile(target) {
  try {
    const stat = await fs.lstat(target.path);
    if (!stat.isFile()) {
      return { ok: false, reason: "not_a_file" };
    }
    await fs.unlink(target.path);
    return { ok: true, deleted: true };
  } catch (error) {
    if (error?.code === "ENOENT") {
      return { ok: true, deleted: false };
    }
    return {
      ok: false,
      reason: "delete_failed",
      message: error?.message || "Could not delete imported file",
    };
  }
}

registerTrustedIpcHandler(IPC_CHANNELS.DELETE_IMPORTED_FILE, async (_event, targetPath) => {
  const target = desktopSecurity.resolveImportedFileForDeletion(targetPath);
  if (!target.ok) return { ok: false, reason: target.reason };
  return deleteManagedFile(target);
});

registerTrustedIpcHandler(IPC_CHANNELS.DELETE_EINVOICE_ARTIFACT, async (_event, targetPath) => {
  const target = desktopSecurity.resolveEInvoiceArtifactForDeletion(targetPath);
  if (!target.ok) return { ok: false, reason: target.reason };
  return deleteManagedFile(target);
});

registerTrustedIpcHandler(IPC_CHANNELS.REVOKE_FILE_ACCESS, async (_event, targetPath) => {
  const revoked = desktopSecurity.revokeSelectedPaths([targetPath]);
  if (!revoked.length) return { ok: true, revoked: false };
  await persistSelectedFileGrants();
  return { ok: true, revoked: true };
});

registerTrustedIpcHandler(IPC_CHANNELS.FILE_EXISTS, async (_event, targetPath) => {
  const access = await resolveReadableRegularFile(targetPath);
  if (access.reason === "not_found") {
    return { ok: true, exists: false };
  }
  return access.ok
    ? { ok: true, exists: true }
    : { ok: false, reason: access.reason, message: access.message };
});

registerTrustedIpcHandler(IPC_CHANNELS.CHECK_FOR_UPDATES, async () => {
  if (isDev()) {
    return { ok: false, reason: "dev_mode" };
  }
  if (!autoUpdater) {
    return { ok: false, reason: "updater_unavailable" };
  }
  if (updateCheckActive || updateDownloadActive) {
    return { ok: false, reason: "operation_in_progress" };
  }

  updateCheckActive = true;
  try {
    const result = await autoUpdater.checkForUpdates();
    return {
      ok: true,
      update: updateAvailableInfo,
      updateReadyToInstall,
    };
  } catch (error) {
    writeStartupLog("updater:check-failed", error?.message || String(error));
    return {
      ok: false,
      reason: "check_failed",
      message: "Der Update-Dienst ist derzeit nicht erreichbar.",
    };
  } finally {
    updateCheckActive = false;
  }
});

registerTrustedIpcHandler(IPC_CHANNELS.DOWNLOAD_UPDATE, async () => {
  if (isDev()) {
    return { ok: false, reason: "dev_mode" };
  }
  if (!autoUpdater) {
    return { ok: false, reason: "updater_unavailable" };
  }
  if (updateCheckActive || updateDownloadActive) {
    return { ok: false, reason: "operation_in_progress" };
  }
  if (!updateAvailableInfo || updateReadyToInstall) {
    return {
      ok: false,
      reason: updateReadyToInstall ? "already_downloaded" : "no_update_available",
    };
  }

  updateDownloadActive = true;
  try {
    await autoUpdater.downloadUpdate();
    return { ok: true };
  } catch (error) {
    writeStartupLog("updater:download-failed", error?.message || String(error));
    return {
      ok: false,
      reason: "download_failed",
      message: "Das Update konnte nicht sicher heruntergeladen werden.",
    };
  } finally {
    updateDownloadActive = false;
  }
});

registerTrustedIpcHandler(IPC_CHANNELS.INSTALL_UPDATE, async () => {
  if (isDev()) {
    return { ok: false, reason: "dev_mode" };
  }
  if (!autoUpdater) {
    return { ok: false, reason: "updater_unavailable" };
  }
  if (!updateReadyToInstall) {
    return { ok: false, reason: "no_downloaded_update" };
  }
  if (updateInstallRequested) {
    return { ok: false, reason: "operation_in_progress" };
  }

  updateInstallRequested = true;
  setImmediate(() => {
    autoUpdater.quitAndInstall(false, true);
  });
  return { ok: true };
});

registerTrustedIpcHandler(IPC_CHANNELS.GET_EINVOICE_VALIDATOR_STATUS, () =>
  eInvoiceValidator.getStatus(),
);

registerTrustedIpcHandler(IPC_CHANNELS.VALIDATE_EINVOICE_XML, async (_event, targetPath) => {
  const access = await resolveReadableRegularFile(targetPath);
  if (!access.ok) return { ok: false, reason: access.reason };
  const result = await eInvoiceValidator.validate(access.path);
  if (result.ok) {
    desktopSecurity.registerSelectedPaths([
      result.invoiceXmlPath,
      result.reportXmlPath,
      result.reportHtmlPath,
    ]);
  }
  return result;
});

registerTrustedIpcHandler(
  IPC_CHANNELS.VALIDATE_GENERATED_EINVOICE_XML,
  async (_event, payload) => {
    const invoiceId = sanitizeDesktopText(payload?.invoiceId, "", 100);
    if (!invoiceId || typeof payload?.xml !== "string") {
      return { ok: false, reason: "invalid_payload" };
    }
    const result = await eInvoiceValidator.validateXmlContent(payload.xml);
    if (result.ok) {
      desktopSecurity.registerSelectedPaths([
        result.invoiceXmlPath,
        result.reportXmlPath,
        result.reportHtmlPath,
      ]);
    }
    return { ...result, invoiceId };
  },
);

registerTrustedIpcHandler(IPC_CHANNELS.GET_DIAGNOSTICS, async () => {
  return {
    ok: true,
    platform: process.platform,
    appVersion: app.getVersion(),
    startupLogPath: path.basename(STARTUP_LOG_PATH),
    startupLogTail: await readStartupLogTail(),
    currentUrl:
      mainWindow && !mainWindow.isDestroyed()
        ? mainWindow.webContents.getURL()
        : null,
    updateReadyToInstall,
    isDev: isDev(),
  };
});

app.on('ready', () => {
  if (!hasSingleInstanceLock) {
    return;
  }

  writeStartupLog("app:ready");
  screen.on("display-removed", schedulePlanDisplayRecovery);
  screen.on("display-metrics-changed", schedulePlanDisplayRecovery);
  void (async () => {
    try {
      installRendererPermissionGuards();
      await ensureRendererServer();
      await createWindow();
      createTray();
      setupAutoUpdater();
      writeStartupLog("app:startup-complete");
    } catch (error) {
      writeStartupLog("app:startup-error", error?.stack || error?.message || String(error));
      if (error?.code === "EADDRINUSE") {
        dialog.showErrorBox(
          "Bauplan Buddy konnte nicht gestartet werden",
          `Der lokale Desktop-Port ${RENDERER_SERVER_PORT} wird bereits verwendet. ` +
            "Beenden Sie die andere Anwendung und starten Sie Bauplan Buddy erneut.",
        );
        app.quit();
        return;
      }
      throw error;
    }
  })();
});

app.on('window-all-closed', () => {
  writeStartupLog("app:window-all-closed", process.platform);
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  writeStartupLog("app:activate");
  if (mainWindow === null) {
    void createWindow();
    createTray();
  }
});

app.on("will-quit", () => {
  writeStartupLog("app:will-quit");
  clearTimeout(planDisplayTimer);
  planWindowPlacements.flush();
  if (rendererServer) {
    rendererServer.close();
    rendererServer = null;
    rendererServerPromise = null;
    rendererBaseUrl = null;
  }
});

process.on("uncaughtException", (error) => {
  writeStartupLog("process:uncaught-exception", error?.stack || error?.message || String(error));
});

process.on("unhandledRejection", (reason) => {
  writeStartupLog("process:unhandled-rejection", reason?.stack || reason?.message || String(reason));
});
