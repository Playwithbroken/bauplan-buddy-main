import { mkdtempSync, readFileSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import placementModule from "../electron/plan-window-placement.cjs";
import securityModule from "../electron/security.cjs";

const { createPlanWindowPlacementStore, fitPlanWindowBounds, planWindowKind, restorePlanWindowBounds } = placementModule;

describe("native planning window placement", () => {
  const primary = { id: 1, workArea: { x: 0, y: 32, width: 1200, height: 768 } };
  const secondary = { id: 2, workArea: { x: -1600, y: -160, width: 1600, height: 900 } };
  const initialSize = { width: 1240, height: 840 };
  const saved = { displayId: secondary.id, bounds: { x: 120, y: 85, width: 850, height: 610 } };

  it("restores a window on a monitor with negative coordinates and follows monitor rearrangements", () => {
    expect(restorePlanWindowBounds(saved, [primary, secondary], primary, initialSize))
      .toEqual({ x: -1480, y: -75, width: 850, height: 610 });
    const moved = { ...secondary, workArea: { ...secondary.workArea, x: 1200, y: 48 } };
    expect(restorePlanWindowBounds(saved, [primary, moved], primary, initialSize))
      .toEqual({ x: 1320, y: 133, width: 850, height: 610 });
  });

  it("centers a missing monitor on the opening screen and fits within the working area", () => {
    expect(restorePlanWindowBounds(saved, [primary], primary, initialSize))
      .toEqual({ x: 175, y: 111, width: 850, height: 610 });
    expect(restorePlanWindowBounds(undefined, [primary], primary, initialSize))
      .toEqual({ x: 0, y: 32, width: 1200, height: 768 });
    const smaller = { ...secondary, workArea: { ...secondary.workArea, width: 800, height: 690 } };
    expect(restorePlanWindowBounds(saved, [primary, smaller], primary, initialSize))
      .toEqual({ x: -1600, y: -80, width: 800, height: 610 });
    expect(fitPlanWindowBounds({ x: -700, y: 40, width: 1500, height: 420 }, primary.workArea))
      .toEqual({ x: 0, y: 40, width: 1200, height: 420 });
  });

  it("stores each view independently with relative coordinates and rejects malformed saved bounds", () => {
    const dir = mkdtempSync(join(tmpdir(), "bauplan-window-test-"));
    const file = join(dir, "placement.json");
    try {
      writeFileSync(file, JSON.stringify({ version: 1, placements: {
        week: { displayId: 2, bounds: { x: 0, y: 0, width: -150, height: 600 } },
        project: saved,
      } }));
      const store = createPlanWindowPlacementStore(file);
      expect(store.get("week")).toBeUndefined();
      expect(store.get("project")).toEqual(saved);
      store.remember("week", secondary, { x: -1480, y: -100, width: 850, height: 610 });
      store.flush();
      const reopened = createPlanWindowPlacementStore(file);
      expect(reopened.get("week")).toEqual({ displayId: 2, bounds: { x: 120, y: 60, width: 850, height: 610 } });
      expect(reopened.get("project")).toEqual(saved);
      expect(JSON.parse(readFileSync(file, "utf8")).version).toBe(1);
      expect(planWindowKind("/week-plan/window/2026-11-16")).toBe("week");
      expect(planWindowKind("/project-plan/p1")).toBe("project");
      expect(planWindowKind("storage-warning")).toBeNull();
    } finally {
      rmSync(file, { force: true });
      rmSync(file + ".tmp", { force: true });
      rmdirSync(dir);
    }
  });
});

const {
  addScriptNonceToHtml,
  createRequestRateLimiter,
  createRendererContentSecurityPolicy,
  createDesktopSecurityPolicy,
  installDesktopUnloadGuard,
  isAllowedAppNavigation,
  isAllowedDesktopFileType,
  isAllowedRendererHost,
  isAllowedRendererMethod,
  isAllowedRendererPermission,
  isAllowedPrintPreviewWindow,
  isPathInside,
  isTrustedIpcSender,
  resolveDevRendererUrl,
  resolveRendererServerPort,
  sanitizeDiagnosticLogText,
  sanitizeDesktopText,
  sanitizeFilename,
  sanitizeOpenDialogOptions,
  sanitizeTearOffRoute,
  sanitizeUpdaterInfo,
  sanitizeUpdaterProgress,
  sanitizeWindowDimension,
  validateBase64Payload,
} = securityModule as {
  installDesktopUnloadGuard: (window: any, showQuestion: (options: any) => number) => void;
  addScriptNonceToHtml: (html: string, nonce: string) => string | null;
  createRequestRateLimiter: (options: {
    limit: number;
    windowMs: number;
    now?: () => number;
  }) => { tryConsume: () => boolean };
  createRendererContentSecurityPolicy: (nonce: string) => string | null;
  createDesktopSecurityPolicy: (options: {
    appPaths: Record<string, string>;
    allowedExternalHosts: string[];
    initialSelectedFiles?: string[];
  }) => {
    canAccessFile: (targetPath: string) => {
      ok: boolean;
      reason?: string;
      path?: string;
    };
    registerSelectedPaths: (filePaths: string[]) => string[];
    getSelectedPaths: () => string[];
    revokeSelectedPaths: (filePaths: string[]) => string[];
    resolveWritableFile: (
      filename: string,
      requestedDirectory?: string,
    ) => { ok: boolean; reason?: string; path?: string; name?: string };
    resolveImportedFileForDeletion: (targetPath: string) => {
      ok: boolean;
      reason?: string;
      path?: string;
    };
    resolveEInvoiceArtifactForDeletion: (targetPath: string) => {
      ok: boolean;
      reason?: string;
      path?: string;
    };
    isAllowedExternalUrl: (targetUrl: string) => boolean;
  };
  isPathInside: (parentPath: string, candidatePath: string) => boolean;
  isAllowedAppNavigation: (targetUrl: string, appBaseUrl: string) => boolean;
  isAllowedDesktopFileType: (targetPath: string) => boolean;
  isAllowedRendererHost: (hostHeader: string, port: number) => boolean;
  isAllowedRendererMethod: (method: string) => boolean;
  isAllowedRendererPermission: (permission: string) => boolean;
  isAllowedPrintPreviewWindow: (options?: {
    url?: string;
    frameName?: string;
    features?: string;
  }) => boolean;
  isTrustedIpcSender: (options: {
    senderUrl: string;
    appBaseUrl: string;
    isMainFrame: boolean;
    isKnownWindow: boolean;
  }) => boolean;
  resolveDevRendererUrl: (value: unknown, isPackaged: boolean) => string | null;
  resolveRendererServerPort: (value: unknown) => number;
  sanitizeDiagnosticLogText: (value: unknown, maxLength?: number) => string;
  sanitizeDesktopText: (
    value: unknown,
    fallback: string,
    maxLength?: number,
  ) => string;
  sanitizeFilename: (filename: string) => string | null;
  sanitizeOpenDialogOptions: (options?: {
    properties?: string[];
    filters?: Array<{ name: string; extensions: string[] }>;
    title?: string;
  }) => {
    properties: string[];
    filters?: Array<{ name: string; extensions: string[] }>;
    title: string;
  };
  sanitizeTearOffRoute: (routePath: unknown) => string;
  sanitizeUpdaterInfo: (info: unknown) =>
    | { version: string; releaseDate?: string }
    | null;
  sanitizeUpdaterProgress: (progress: unknown) => {
    percent: number;
    bytesPerSecond: number;
    transferred: number;
    total: number;
  };
  sanitizeWindowDimension: (
    value: unknown,
    fallback: number,
    min?: number,
    max?: number,
  ) => number;
  validateBase64Payload: (
    dataBase64: string,
    maxBytes?: number,
  ) => { ok: boolean; reason?: string; bytes?: number; dataBase64?: string };
};

describe("Electron desktop security policy", () => {
  it.each([0, 1, -1, 2])('only lets an unsaved desktop unload continue after explicit Leave: choice %s', choice => {
    const listeners: Record<string, (event: any) => void> = {};
    const owner = { isDestroyed: () => false, webContents: { on: jest.fn((name, handler) => { listeners[name] = handler; }) } };
    const question = jest.fn(() => choice); const event = { preventDefault: jest.fn() };
    installDesktopUnloadGuard(owner, question); installDesktopUnloadGuard(owner, question);
    expect(owner.webContents.on).toHaveBeenCalledTimes(1);
    listeners['will-prevent-unload'](event);
    expect(question).toHaveBeenCalledWith(expect.objectContaining({ defaultId: 0, cancelId: 0, buttons: ['Weiter bearbeiten', 'Ungespeichert verlassen'] }));
    expect(event.preventDefault).toHaveBeenCalledTimes(choice === 1 ? 1 : 0);
  });
  it('keeps inputs when the native question fails or its owner is destroyed', () => {
    let handler!: (event: any) => void; let destroyed = false;
    const owner = { isDestroyed: () => destroyed, webContents: { on: (_name: string, listener: any) => { handler = listener; } } };
    const question = jest.fn(() => { throw new Error('native UI unavailable'); });
    installDesktopUnloadGuard(owner, question);
    const event = { preventDefault: jest.fn() }; handler(event);
    expect(event.preventDefault).not.toHaveBeenCalled();
    destroyed = true; handler(event); expect(question).toHaveBeenCalledTimes(1);
  });
  const policy = createDesktopSecurityPolicy({
    appPaths: {
      appDocumentDir: "C:\\Users\\tester\\Documents\\Bauplan Buddy",
      userData: "C:\\Users\\tester\\AppData\\Roaming\\Bauplan Buddy",
      documents: "C:\\Users\\tester\\Documents",
      desktop: "C:\\Users\\tester\\Desktop",
      downloads: "C:\\Users\\tester\\Downloads",
      pictures: "C:\\Users\\tester\\Pictures",
      eInvoiceValidationDir:
        "C:\\Users\\tester\\AppData\\Roaming\\Bauplan Buddy\\einvoice-validation",
    },
    allowedExternalHosts: ["github.com", "updates.bauplanbuddy.com"],
  });

  it("keeps path containment strict", () => {
    expect(isPathInside("C:\\app\\dist", "C:\\app\\dist\\index.html")).toBe(
      true,
    );
    expect(
      isPathInside("C:\\app\\dist", "C:\\app\\dist-other\\index.html"),
    ).toBe(false);
    expect(isPathInside("C:\\app\\dist", "C:\\app\\dist\\..\\secret.txt")).toBe(
      false,
    );
  });

  it("allows managed files and blocks arbitrary user and system paths", () => {
    expect(
      policy.canAccessFile(
        "C:\\Users\\tester\\Documents\\Bauplan Buddy\\angebot.pdf",
      ).ok,
    ).toBe(true);
    expect(
      policy.canAccessFile("C:\\Users\\tester\\Documents\\angebot.pdf"),
    ).toEqual({ ok: false, reason: "path_not_allowed" });
    expect(
      policy.canAccessFile("C:\\Windows\\System32\\drivers\\etc\\hosts"),
    ).toEqual({
      ok: false,
      reason: "path_not_allowed",
    });
  });

  it("grants only exact selected files and can restore those grants", () => {
    const selected = policy.registerSelectedPaths([
      "D:\\Kunden\\Projekt A\\plan.pdf",
    ]);

    expect(selected).toEqual(["D:\\Kunden\\Projekt A\\plan.pdf"]);
    expect(policy.canAccessFile("D:\\Kunden\\Projekt A\\plan.pdf").ok).toBe(
      true,
    );
    expect(policy.canAccessFile("D:\\Kunden\\Projekt A\\angebot.pdf")).toEqual(
      { ok: false, reason: "path_not_allowed" },
    );
    expect(policy.canAccessFile("D:\\Kunden\\Projekt AB\\plan.pdf")).toEqual({
      ok: false,
      reason: "path_not_allowed",
    });
    expect(policy.getSelectedPaths()).toContain(
      "D:\\Kunden\\Projekt A\\plan.pdf",
    );

    const restartedPolicy = createDesktopSecurityPolicy({
      appPaths: {
        appDocumentDir: "C:\\Users\\tester\\Documents\\Bauplan Buddy",
        eInvoiceValidationDir:
          "C:\\Users\\tester\\AppData\\Roaming\\Bauplan Buddy\\einvoice-validation",
      },
      allowedExternalHosts: [],
      initialSelectedFiles: policy.getSelectedPaths(),
    });
    expect(
      restartedPolicy.canAccessFile("D:\\Kunden\\Projekt A\\plan.pdf").ok,
    ).toBe(true);
    expect(
      restartedPolicy.canAccessFile("D:\\Kunden\\Projekt A\\angebot.pdf"),
    ).toEqual({ ok: false, reason: "path_not_allowed" });

    expect(
      restartedPolicy.revokeSelectedPaths([
        "D:\\Kunden\\Projekt A\\plan.pdf",
      ]),
    ).toEqual(["D:\\Kunden\\Projekt A\\plan.pdf"]);
    expect(
      restartedPolicy.canAccessFile("D:\\Kunden\\Projekt A\\plan.pdf"),
    ).toEqual({ ok: false, reason: "path_not_allowed" });
  });

  it("allows only the fixed internal print-preview window shape", () => {
    expect(
      isAllowedPrintPreviewWindow({
        url: "about:blank",
        frameName: "",
        features: "width=980,height=760",
      }),
    ).toBe(true);
    expect(
      isAllowedPrintPreviewWindow({
        url: "about:blank",
        frameName: "_blank",
        features: "height=760,width=980",
      }),
    ).toBe(true);
    expect(
      isAllowedPrintPreviewWindow({
        url: "https://example.com",
        frameName: "_blank",
        features: "width=980,height=760",
      }),
    ).toBe(false);
    expect(
      isAllowedPrintPreviewWindow({
        url: "about:blank",
        frameName: "_blank",
        features: "width=980,height=760,nodeIntegration=yes",
      }),
    ).toBe(false);
    expect(
      isAllowedPrintPreviewWindow({
        url: "about:blank",
        frameName: "print-preview",
        features: "width=980,height=760",
      }),
    ).toBe(false);
  });

  it("sanitizes write filenames and blocks traversal directories", () => {
    const writable = policy.resolveWritableFile(
      "..\\rechnung:01?.json",
      "C:\\Users\\tester\\Documents\\Bauplan Buddy",
    );

    expect(writable.ok).toBe(true);
    expect(writable.name).toBe("rechnung-01-.json");
    expect(
      policy.resolveWritableFile(
        "rechnung.json",
        "C:\\Users\\tester\\Documents",
      ),
    ).toEqual({ ok: false, reason: "directory_not_allowed" });
    expect(
      policy.resolveWritableFile("rechnung.json", "C:\\Windows\\Temp"),
    ).toEqual({ ok: false, reason: "directory_not_allowed" });
    expect(sanitizeFilename("CON")).toBeNull();
  });

  it("allows deletion only for imported files below the app document directory", () => {
    expect(
      policy.resolveImportedFileForDeletion(
        "C:\\Users\\tester\\Documents\\Bauplan Buddy\\171234-plan.pdf",
      ),
    ).toEqual({
      ok: true,
      path: "C:\\Users\\tester\\Documents\\Bauplan Buddy\\171234-plan.pdf",
    });
    expect(
      policy.resolveImportedFileForDeletion(
        "C:\\Users\\tester\\Documents\\Bauplan Buddy",
      ),
    ).toEqual({ ok: false, reason: "path_not_allowed" });
    expect(
      policy.resolveImportedFileForDeletion(
        "C:\\Users\\tester\\Documents\\original.pdf",
      ),
    ).toEqual({ ok: false, reason: "path_not_allowed" });
    expect(
      policy.resolveImportedFileForDeletion(
        "C:\\Users\\tester\\Documents\\Bauplan Buddy\\..\\original.pdf",
      ),
    ).toEqual({ ok: false, reason: "path_not_allowed" });
  });

  it("allows E-invoice cleanup only in app-managed evidence roots", () => {
    expect(
      policy.resolveEInvoiceArtifactForDeletion(
        "C:\\Users\\tester\\AppData\\Roaming\\Bauplan Buddy\\einvoice-validation\\job-1\\invoice.xml",
      ).ok,
    ).toBe(true);
    expect(
      policy.resolveEInvoiceArtifactForDeletion(
        "C:\\Users\\tester\\Documents\\Bauplan Buddy\\einvoice-RE-1-report.xml",
      ).ok,
    ).toBe(true);
    expect(
      policy.resolveEInvoiceArtifactForDeletion(
        "C:\\Users\\tester\\Documents\\rechnung.xml",
      ),
    ).toEqual({ ok: false, reason: "path_not_allowed" });
    expect(
      policy.resolveEInvoiceArtifactForDeletion(
        "C:\\Users\\tester\\AppData\\Roaming\\Bauplan Buddy\\einvoice-validation",
      ),
    ).toEqual({ ok: false, reason: "path_not_allowed" });
  });

  it("validates payload size and base64 shape before writes", () => {
    expect(validateBase64Payload("", 4)).toEqual({
      ok: true,
      dataBase64: "",
      bytes: 0,
    });
    expect(
      validateBase64Payload(Buffer.from("ok").toString("base64"), 4).ok,
    ).toBe(true);
    expect(validateBase64Payload(" b2s= \n", 4)).toEqual({
      ok: true,
      dataBase64: "b2s=",
      bytes: 2,
    });
    expect(validateBase64Payload("not base64!", 100)).toEqual({
      ok: false,
      reason: "invalid_data",
    });
    expect(
      validateBase64Payload(Buffer.alloc(8).toString("base64"), 4),
    ).toEqual({
      ok: false,
      reason: "payload_too_large",
    });
  });

  it("allows business documents but blocks executable desktop file types", () => {
    expect(isAllowedDesktopFileType("C:\\Projekt\\plan.pdf")).toBe(true);
    expect(isAllowedDesktopFileType("C:\\Projekt\\lv.x83")).toBe(true);
    expect(isAllowedDesktopFileType("C:\\Projekt\\pruefbericht.html")).toBe(
      true,
    );
    expect(isAllowedDesktopFileType("C:\\Projekt\\programm.exe")).toBe(false);
    expect(isAllowedDesktopFileType("C:\\Projekt\\start.cmd")).toBe(false);
    expect(isAllowedDesktopFileType("C:\\Projekt\\verknuepfung.lnk")).toBe(
      false,
    );
    expect(isAllowedDesktopFileType("C:\\Projekt\\ohne-endung")).toBe(false);
  });

  it("allows only HTTPS links on explicit desktop hosts", () => {
    expect(
      policy.isAllowedExternalUrl("https://github.com/Playwithbroken/releases"),
    ).toBe(true);
    expect(
      policy.isAllowedExternalUrl("https://updates.bauplanbuddy.com/desktop"),
    ).toBe(true);
    expect(
      policy.isAllowedExternalUrl("http://github.com/Playwithbroken/releases"),
    ).toBe(false);
    expect(
      policy.isAllowedExternalUrl("file:///C:/Users/tester/Documents/plan.pdf"),
    ).toBe(false);
    expect(policy.isAllowedExternalUrl("javascript:alert(1)")).toBe(false);
    expect(policy.isAllowedExternalUrl("https://example.com")).toBe(false);
    expect(policy.isAllowedExternalUrl("https://erechnungsvalidator.service-bw.de/")).toBe(true);
    expect(policy.isAllowedExternalUrl("http://erechnungsvalidator.service-bw.de/")).toBe(false);
    expect(policy.isAllowedExternalUrl("https://erechnungsvalidator.service-bw.de/?filename=RE-1.xml")).toBe(false);
    expect(policy.isAllowedExternalUrl("https://erechnungsvalidator.service-bw.de.example.com/")).toBe(false);
  });

  it("keeps renderer navigation on the app origin or local app files", () => {
    expect(
      isAllowedAppNavigation(
        "http://127.0.0.1:43877/#/settings",
        "http://127.0.0.1:43877/#/dashboard",
      ),
    ).toBe(true);
    expect(
      isAllowedAppNavigation(
        "http://localhost:5173/#/settings",
        "http://localhost:5173/#/dashboard",
      ),
    ).toBe(true);
    expect(
      isAllowedAppNavigation(
        "https://updates.bauplanbuddy.com/desktop",
        "http://127.0.0.1:43877/#/dashboard",
      ),
    ).toBe(false);
    expect(
      isAllowedAppNavigation(
        "javascript:alert(1)",
        "http://127.0.0.1:43877/#/dashboard",
      ),
    ).toBe(false);
    expect(
      isAllowedAppNavigation(
        "file:///C:/app/dist/assets/index.js",
        "file:///C:/app/dist/index.html",
      ),
    ).toBe(true);
    expect(
      isAllowedAppNavigation(
        "file:///C:/app/secret.txt",
        "file:///C:/app/dist/index.html",
      ),
    ).toBe(false);
  });

  it("accepts IPC only from a known app window main frame on the app origin", () => {
    const trustedSender = {
      senderUrl: "http://127.0.0.1:43877/#/settings",
      appBaseUrl: "http://127.0.0.1:43877/#/dashboard",
      isMainFrame: true,
      isKnownWindow: true,
    };

    expect(isTrustedIpcSender(trustedSender)).toBe(true);
    expect(
      isTrustedIpcSender({
        ...trustedSender,
        senderUrl: "https://example.com/#/settings",
      }),
    ).toBe(false);
    expect(isTrustedIpcSender({ ...trustedSender, isMainFrame: false })).toBe(
      false,
    );
    expect(isTrustedIpcSender({ ...trustedSender, isKnownWindow: false })).toBe(
      false,
    );
  });

  it("validates configured ports and accepts only the exact loopback host", () => {
    expect(resolveRendererServerPort(undefined)).toBe(0);
    expect(resolveRendererServerPort("")).toBe(0);
    expect(resolveRendererServerPort("43877")).toBe(43877);
    expect(resolveRendererServerPort("0")).toBe(0);
    expect(resolveRendererServerPort("70000")).toBe(0);
    expect(resolveRendererServerPort("invalid")).toBe(0);

    expect(isAllowedRendererHost("127.0.0.1:43877", 43877)).toBe(true);
    expect(isAllowedRendererHost("127.0.0.1:43878", 43877)).toBe(false);
    expect(isAllowedRendererHost("localhost:43877", 43877)).toBe(false);
    expect(isAllowedRendererHost("example.com", 43877)).toBe(false);
  });

  it("serves the local renderer only through read-only HTTP methods", () => {
    expect(isAllowedRendererMethod("GET")).toBe(true);
    expect(isAllowedRendererMethod("head")).toBe(true);
    expect(isAllowedRendererMethod("POST")).toBe(false);
    expect(isAllowedRendererMethod("DELETE")).toBe(false);
  });

  it("keeps renderer permissions on the minimal clipboard-write allowlist", () => {
    expect(isAllowedRendererPermission("clipboard-sanitized-write")).toBe(true);
    expect(isAllowedRendererPermission("clipboard-read")).toBe(false);
    expect(isAllowedRendererPermission("media")).toBe(false);
    expect(isAllowedRendererPermission("geolocation")).toBe(false);
    expect(isAllowedRendererPermission("notifications")).toBe(false);
    expect(isAllowedRendererPermission("midiSysex")).toBe(false);
  });

  it("uses per-response nonces instead of unsafe inline script elements", () => {
    const nonce = "0123456789abcdef01234567";
    const html = [
      "<script>window.first = true;</script>",
      '<script type="module" src="/assets/app.js"></script>',
      `<script nonce="${nonce}">window.existing = true;</script>`,
    ].join("");
    const protectedHtml = addScriptNonceToHtml(html, nonce);

    expect(protectedHtml).not.toBeNull();
    expect(
      protectedHtml?.match(new RegExp(`nonce="${nonce}"`, "g")),
    ).toHaveLength(3);
    const csp = createRendererContentSecurityPolicy(nonce);
    expect(csp).toContain(`script-src 'self' 'nonce-${nonce}'`);
    expect(csp).toContain("script-src-attr 'none'");
    expect(csp).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).not.toContain("script-src-attr 'unsafe-inline'");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).toContain("font-src 'self' data:");
    expect(csp).not.toContain("fonts.googleapis.com");
    expect(csp).not.toContain("fonts.gstatic.com");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("frame-src 'none'");
  });

  it("rejects invalid CSP nonces", () => {
    expect(addScriptNonceToHtml("<script></script>", "short")).toBeNull();
    expect(createRendererContentSecurityPolicy("nonce with spaces")).toBeNull();
  });

  it("sanitizes desktop UI text and clamps renderer-provided window sizes", () => {
    expect(
      sanitizeDesktopText("  Angebot\u0000\nFenster  ", "Bauplan Buddy"),
    ).toBe("Angebot Fenster");
    expect(sanitizeDesktopText("", "Bauplan Buddy")).toBe("Bauplan Buddy");
    expect(sanitizeDesktopText("x".repeat(20), "fallback", 8)).toBe(
      "x".repeat(8),
    );

    expect(sanitizeWindowDimension(1200, 800)).toBe(1200);
    expect(sanitizeWindowDimension(100000, 800)).toBe(2400);
    expect(sanitizeWindowDimension(12, 800)).toBe(480);
    expect(sanitizeWindowDimension("not-a-number", 800)).toBe(800);
  });

  it("accepts a renderer override only for unpacked loopback development", () => {
    expect(resolveDevRendererUrl("http://localhost:5173", false)).toBe(
      "http://localhost:5173",
    );
    expect(resolveDevRendererUrl("http://127.0.0.1:4173/#/login", false)).toBe(
      "http://127.0.0.1:4173",
    );
    expect(resolveDevRendererUrl("http://localhost:5173", true)).toBeNull();
    expect(resolveDevRendererUrl("https://localhost:5173", false)).toBeNull();
    expect(resolveDevRendererUrl("http://localhost", false)).toBeNull();
    expect(resolveDevRendererUrl("http://user:secret@localhost:5173", false)).toBeNull();
    expect(resolveDevRendererUrl("http://example.com:5173", false)).toBeNull();
    expect(resolveDevRendererUrl("file:///C:/app/index.html", false)).toBeNull();
  });

  it("normalizes tear-off routes and rejects executable URL syntax", () => {
    expect(sanitizeTearOffRoute("storage-warning")).toBe("storage-warning");
    expect(sanitizeTearOffRoute(" /quotes/review ")).toBe("/quotes/review");
    expect(sanitizeTearOffRoute('/project-plan/p1%3Awest.2')).toBe('/project-plan/p1%3Awest.2');
    expect(sanitizeTearOffRoute('/project-plan/p1%2Fwest')).toBe('generic');
    const week = '/week-plan/window/2026-11-16';
    const view = `${week}?view=${'a'.repeat(32)}`;
    expect(sanitizeTearOffRoute(view)).toBe(view);
    expect(planWindowKind(view)).toBe('week');
    expect(sanitizeTearOffRoute(`${view}&next=https://example.com`)).toBe('generic');
    expect(sanitizeTearOffRoute(`${week}?view=%2Fexample`)).toBe('generic');
    expect(sanitizeTearOffRoute(`/project-plan/p1?view=${'a'.repeat(32)}`)).toBe('generic');
    expect(sanitizeTearOffRoute("javascript:alert(1)")).toBe("generic");
    expect(sanitizeTearOffRoute("//example.com/path")).toBe("generic");
    expect(sanitizeTearOffRoute(null)).toBe("generic");
  });

  it("rate limits repeated privileged requests inside one time window", () => {
    let now = 10_000;
    const limiter = createRequestRateLimiter({
      limit: 2,
      windowMs: 1_000,
      now: () => now,
    });
    expect(limiter.tryConsume()).toBe(true);
    expect(limiter.tryConsume()).toBe(true);
    expect(limiter.tryConsume()).toBe(false);
    now += 1_001;
    expect(limiter.tryConsume()).toBe(true);
  });

  it("exposes only bounded updater metadata and progress", () => {
    expect(
      sanitizeUpdaterInfo({
        version: "0.0.3-beta.1",
        releaseDate: "2026-08-21T12:00:00Z",
        files: [{ url: "https://example.com/private.exe" }],
        releaseNotes: "<script>alert(1)</script>",
      }),
    ).toEqual({
      version: "0.0.3-beta.1",
      releaseDate: "2026-08-21T12:00:00.000Z",
    });
    expect(sanitizeUpdaterInfo({ version: "../unsafe" })).toBeNull();
    expect(
      sanitizeUpdaterProgress({
        percent: 140,
        bytesPerSecond: -1,
        transferred: "12",
        total: Number.POSITIVE_INFINITY,
      }),
    ).toEqual({
      percent: 100,
      bytesPerSecond: 0,
      transferred: 12,
      total: 0,
    });
  });

  it("removes personal and secret-like values from diagnostic log text", () => {
    expect(
      sanitizeDiagnosticLogText(
        "Fehler für max@example.com, IBAN DE89 3704 0044 0532 0130 00, " +
          "URL https://updates.bauplanbuddy.com/check?token=secret#account",
      ),
    ).toBe(
      "Fehler für [email], IBAN [iban], URL https://updates.bauplanbuddy.com/check",
    );
    expect(sanitizeDiagnosticLogText("a\n\tb", 3)).toBe("a b");
    expect(sanitizeDiagnosticLogText(null)).toBe("");
  });

  it("keeps open-file dialog options inside the beta file picker scope", () => {
    expect(
      sanitizeOpenDialogOptions({
        properties: ["openDirectory", "showHiddenFiles", "multiSelections"],
        filters: [
          {
            name: "PDF\u0000 Dateien",
            extensions: [
              ".pdf",
              "exe",
              "../exe",
              "docx",
              "x".repeat(40),
            ],
          },
        ],
        title: "  Dokument\u0000 auswählen  ",
      }),
    ).toEqual({
      properties: ["openFile", "multiSelections"],
      filters: [{ name: "PDF Dateien", extensions: ["pdf", "docx"] }],
      title: "Dokument auswählen",
    });

    expect(
      sanitizeOpenDialogOptions({ properties: ["createDirectory"] }).properties,
    ).toEqual(["openFile"]);
  });
});
