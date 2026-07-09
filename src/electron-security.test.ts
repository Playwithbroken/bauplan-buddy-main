import securityModule from "../electron/security.cjs";

const {
  createDesktopSecurityPolicy,
  isAllowedAppNavigation,
  isPathInside,
  sanitizeDesktopText,
  sanitizeFilename,
  sanitizeOpenDialogOptions,
  sanitizeWindowDimension,
  validateBase64Payload,
} = securityModule as {
  createDesktopSecurityPolicy: (options: {
    appPaths: Record<string, string>;
    allowedExternalHosts: string[];
  }) => {
    canAccessFile: (targetPath: string) => { ok: boolean; reason?: string; path?: string };
    registerSelectedPaths: (filePaths: string[]) => string[];
    resolveWritableFile: (
      filename: string,
      requestedDirectory?: string
    ) => { ok: boolean; reason?: string; path?: string; name?: string };
    isAllowedExternalUrl: (targetUrl: string) => boolean;
  };
  isPathInside: (parentPath: string, candidatePath: string) => boolean;
  isAllowedAppNavigation: (targetUrl: string, appBaseUrl: string) => boolean;
  sanitizeDesktopText: (value: unknown, fallback: string, maxLength?: number) => string;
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
  sanitizeWindowDimension: (
    value: unknown,
    fallback: number,
    min?: number,
    max?: number
  ) => number;
  validateBase64Payload: (
    dataBase64: string,
    maxBytes?: number
  ) => { ok: boolean; reason?: string; bytes?: number; dataBase64?: string };
};

describe("Electron desktop security policy", () => {
  const policy = createDesktopSecurityPolicy({
    appPaths: {
      appDocumentDir: "C:\\Users\\tester\\Documents\\Bauplan Buddy",
      userData: "C:\\Users\\tester\\AppData\\Roaming\\Bauplan Buddy",
      documents: "C:\\Users\\tester\\Documents",
      desktop: "C:\\Users\\tester\\Desktop",
      downloads: "C:\\Users\\tester\\Downloads",
      pictures: "C:\\Users\\tester\\Pictures",
    },
    allowedExternalHosts: ["github.com", "updates.bauplanbuddy.com"],
  });

  it("keeps path containment strict", () => {
    expect(isPathInside("C:\\app\\dist", "C:\\app\\dist\\index.html")).toBe(true);
    expect(isPathInside("C:\\app\\dist", "C:\\app\\dist-other\\index.html")).toBe(false);
    expect(isPathInside("C:\\app\\dist", "C:\\app\\dist\\..\\secret.txt")).toBe(false);
  });

  it("allows user document files and blocks system paths", () => {
    expect(
      policy.canAccessFile("C:\\Users\\tester\\Documents\\angebot.pdf").ok
    ).toBe(true);
    expect(policy.canAccessFile("C:\\Windows\\System32\\drivers\\etc\\hosts")).toEqual({
      ok: false,
      reason: "path_not_allowed",
    });
  });

  it("keeps selected files available for later read/open checks", () => {
    const selected = policy.registerSelectedPaths([
      "D:\\Kunden\\Projekt A\\plan.pdf",
    ]);

    expect(selected).toEqual(["D:\\Kunden\\Projekt A\\plan.pdf"]);
    expect(policy.canAccessFile("D:\\Kunden\\Projekt A\\plan.pdf").ok).toBe(true);
    expect(policy.canAccessFile("D:\\Kunden\\Projekt A\\angebot.pdf").ok).toBe(true);
    expect(policy.canAccessFile("D:\\Kunden\\Projekt AB\\plan.pdf")).toEqual({
      ok: false,
      reason: "path_not_allowed",
    });
  });

  it("sanitizes write filenames and blocks traversal directories", () => {
    const writable = policy.resolveWritableFile(
      "..\\rechnung:01?.json",
      "C:\\Users\\tester\\Documents\\Bauplan Buddy"
    );

    expect(writable.ok).toBe(true);
    expect(writable.name).toBe("rechnung-01-.json");
    expect(
      policy.resolveWritableFile("rechnung.json", "C:\\Windows\\Temp")
    ).toEqual({ ok: false, reason: "directory_not_allowed" });
    expect(sanitizeFilename("CON")).toBeNull();
  });

  it("validates payload size and base64 shape before writes", () => {
    expect(validateBase64Payload("", 4)).toEqual({
      ok: true,
      dataBase64: "",
      bytes: 0,
    });
    expect(validateBase64Payload(Buffer.from("ok").toString("base64"), 4).ok).toBe(true);
    expect(validateBase64Payload(" b2s= \n", 4)).toEqual({
      ok: true,
      dataBase64: "b2s=",
      bytes: 2,
    });
    expect(validateBase64Payload("not base64!", 100)).toEqual({
      ok: false,
      reason: "invalid_data",
    });
    expect(validateBase64Payload(Buffer.alloc(8).toString("base64"), 4)).toEqual({
      ok: false,
      reason: "payload_too_large",
    });
  });

  it("allows only HTTPS links on explicit desktop hosts", () => {
    expect(policy.isAllowedExternalUrl("https://github.com/Playwithbroken/releases")).toBe(true);
    expect(policy.isAllowedExternalUrl("https://updates.bauplanbuddy.com/desktop")).toBe(true);
    expect(policy.isAllowedExternalUrl("http://github.com/Playwithbroken/releases")).toBe(false);
    expect(policy.isAllowedExternalUrl("file:///C:/Users/tester/Documents/plan.pdf")).toBe(false);
    expect(policy.isAllowedExternalUrl("javascript:alert(1)")).toBe(false);
    expect(policy.isAllowedExternalUrl("https://example.com")).toBe(false);
  });

  it("keeps renderer navigation on the app origin or local app files", () => {
    expect(
      isAllowedAppNavigation(
        "http://127.0.0.1:43877/#/settings",
        "http://127.0.0.1:43877/#/dashboard"
      )
    ).toBe(true);
    expect(
      isAllowedAppNavigation(
        "http://localhost:5173/#/settings",
        "http://localhost:5173/#/dashboard"
      )
    ).toBe(true);
    expect(
      isAllowedAppNavigation(
        "https://updates.bauplanbuddy.com/desktop",
        "http://127.0.0.1:43877/#/dashboard"
      )
    ).toBe(false);
    expect(
      isAllowedAppNavigation(
        "javascript:alert(1)",
        "http://127.0.0.1:43877/#/dashboard"
      )
    ).toBe(false);
    expect(
      isAllowedAppNavigation(
        "file:///C:/app/dist/assets/index.js",
        "file:///C:/app/dist/index.html"
      )
    ).toBe(true);
    expect(
      isAllowedAppNavigation(
        "file:///C:/app/secret.txt",
        "file:///C:/app/dist/index.html"
      )
    ).toBe(false);
  });

  it("sanitizes desktop UI text and clamps renderer-provided window sizes", () => {
    expect(sanitizeDesktopText("  Angebot\u0000\nFenster  ", "Bauplan Buddy")).toBe(
      "Angebot Fenster"
    );
    expect(sanitizeDesktopText("", "Bauplan Buddy")).toBe("Bauplan Buddy");
    expect(sanitizeDesktopText("x".repeat(20), "fallback", 8)).toBe("x".repeat(8));

    expect(sanitizeWindowDimension(1200, 800)).toBe(1200);
    expect(sanitizeWindowDimension(100000, 800)).toBe(2400);
    expect(sanitizeWindowDimension(12, 800)).toBe(480);
    expect(sanitizeWindowDimension("not-a-number", 800)).toBe(800);
  });

  it("keeps open-file dialog options inside the beta file picker scope", () => {
    expect(
      sanitizeOpenDialogOptions({
        properties: ["openDirectory", "showHiddenFiles", "multiSelections"],
        filters: [
          {
            name: "PDF\u0000 Dateien",
            extensions: [".pdf", "../exe", "docx", "x".repeat(40)],
          },
        ],
        title: "  Dokument\u0000 auswählen  ",
      })
    ).toEqual({
      properties: ["openFile", "multiSelections"],
      filters: [{ name: "PDF Dateien", extensions: ["pdf", "docx"] }],
      title: "Dokument auswählen",
    });

    expect(sanitizeOpenDialogOptions({ properties: ["createDirectory"] }).properties).toEqual([
      "openFile",
    ]);
  });
});
