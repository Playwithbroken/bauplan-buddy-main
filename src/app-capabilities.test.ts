import { getAppCapabilities } from "@/utils/appCapabilities";

describe("app capabilities", () => {
  const originalDesktop = window.desktop;

  afterEach(() => {
    window.desktop = originalDesktop;
  });

  it("keeps web product mode free of desktop-only local file actions", () => {
    window.desktop = undefined;

    const capabilities = getAppCapabilities("product");

    expect(capabilities.mode).toBe("product");
    expect(capabilities.isDesktop).toBe(false);
    expect(capabilities.canImportDocuments).toBe(false);
    expect(capabilities.canLinkDocuments).toBe(false);
    expect(capabilities.canOpenDocuments).toBe(false);
    expect(capabilities.canDeleteImportedDocuments).toBe(false);
    expect(capabilities.canDeleteEInvoiceArtifacts).toBe(false);
    expect(capabilities.canCheckDesktopUpdates).toBe(false);
    expect(capabilities.showGlobalSearch).toBe(true);
  });

  it("enables desktop document capabilities only when the preload API is complete", () => {
    window.desktop = {
      isDesktop: true,
      openFileDialog: jest.fn(),
      readFile: jest.fn(),
      writeFile: jest.fn(),
      deleteImportedFile: jest.fn(),
      deleteEInvoiceArtifact: jest.fn(),
      fileExists: jest.fn(),
      openPath: jest.fn(),
      checkForUpdates: jest.fn(),
    } as unknown as Window["desktop"];

    const capabilities = getAppCapabilities("desktop-beta");

    expect(capabilities.isDesktop).toBe(true);
    expect(capabilities.isLocalFirst).toBe(true);
    expect(capabilities.canUseLocalFiles).toBe(true);
    expect(capabilities.canReadLocalFiles).toBe(true);
    expect(capabilities.canWriteLocalFiles).toBe(true);
    expect(capabilities.canImportDocuments).toBe(true);
    expect(capabilities.canLinkDocuments).toBe(true);
    expect(capabilities.canOpenDocuments).toBe(true);
    expect(capabilities.canDeleteImportedDocuments).toBe(true);
    expect(capabilities.canDeleteEInvoiceArtifacts).toBe(true);
    expect(capabilities.canRestoreDocumentFiles).toBe(true);
    expect(capabilities.canCheckDesktopUpdates).toBe(true);
    expect(capabilities.showGlobalSearch).toBe(false);
  });

  it("does not treat partial desktop APIs as import-ready", () => {
    window.desktop = {
      isDesktop: true,
      openFileDialog: jest.fn(),
      readFile: jest.fn(),
    } as unknown as Window["desktop"];

    const capabilities = getAppCapabilities("desktop-beta");

    expect(capabilities.canUseLocalFiles).toBe(true);
    expect(capabilities.canReadLocalFiles).toBe(true);
    expect(capabilities.canWriteLocalFiles).toBe(false);
    expect(capabilities.canImportDocuments).toBe(false);
    expect(capabilities.canLinkDocuments).toBe(true);
    expect(capabilities.canOpenDocuments).toBe(false);
    expect(capabilities.canDeleteImportedDocuments).toBe(false);
    expect(capabilities.canDeleteEInvoiceArtifacts).toBe(false);
    expect(capabilities.canCheckDesktopUpdates).toBe(false);
  });
});
