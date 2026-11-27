import {
  getDocumentPath,
  normalizeBackupDocumentFile,
  sanitizeBackupFilename,
} from "@/domain/documents";
import type { WorkspaceItem } from "@/domain/workspace";

describe("document domain", () => {
  it("uses the managed path for imports and the original path for links", () => {
    const imported = { documentSource: "imported", documentPath: "C:\\App\\plan.pdf" } as WorkspaceItem;
    const linked = {
      documentSource: "linked",
      documentPath: "C:\\App\\fallback.pdf",
      originalPath: "D:\\Projekt\\plan.pdf",
    } as WorkspaceItem;

    expect(getDocumentPath(imported)).toBe("C:\\App\\plan.pdf");
    expect(getDocumentPath(linked)).toBe("D:\\Projekt\\plan.pdf");
  });

  it("sanitizes backup metadata and rejects unknown document IDs", () => {
    expect(sanitizeBackupFilename("C:\\Temp\\a<b>.pdf")).toBe("a_b_.pdf");
    expect(
      normalizeBackupDocumentFile(
        {
          documentId: "DOK-001",
          filename: "plan.pdf",
          source: "linked",
          size: 3,
          dataBase64: "YWJj",
        },
        new Set(["DOK-001"]),
        1024,
      ),
    ).toMatchObject({ documentId: "DOK-001", source: "linked" });
    expect(
      normalizeBackupDocumentFile(
        { documentId: "DOK-999", filename: "plan.pdf", dataBase64: "YWJj" },
        new Set(["DOK-001"]),
        1024,
      ),
    ).toBeNull();
  });
});
