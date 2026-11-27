import {
  getDocumentPath,
  getFileNameFromPath,
  normalizeBackupDocumentFile,
  type BackupDocumentFile,
} from "@/domain/documents";
import type { WorkspaceItem } from "@/domain/workspace";

interface ReadFileResult {
  ok: boolean;
  name?: string;
  mimeType?: string;
  size?: number;
  dataBase64?: string;
}

interface WriteFileResult {
  ok: boolean;
  path?: string;
  mimeType?: string;
}

export async function collectDocumentBackupFiles(
  documents: WorkspaceItem[],
  readFile: ((targetPath: string) => Promise<ReadFileResult>) | undefined,
) {
  const documentFiles: BackupDocumentFile[] = [];
  const documentFileWarnings: string[] = [];
  const fileDocuments = documents.filter(
    (item) =>
      item.documentSource === "imported" || item.documentSource === "linked",
  );

  if (!readFile) {
    if (fileDocuments.length) {
      documentFileWarnings.push(
        "Dateiinhalte konnten in dieser Umgebung nicht gelesen werden.",
      );
    }
    return { documentFiles, documentFileWarnings };
  }

  for (const item of fileDocuments) {
    const targetPath = getDocumentPath(item);
    if (!targetPath) {
      documentFileWarnings.push(`${item.id}: kein Dateipfad vorhanden.`);
      continue;
    }

    const result = await readFile(targetPath);
    if (!result.ok || !result.dataBase64) {
      documentFileWarnings.push(
        `${item.id}: Datei konnte nicht in die Sicherung aufgenommen werden.`,
      );
      continue;
    }

    documentFiles.push({
      documentId: item.id,
      filename: result.name || item.title || getFileNameFromPath(targetPath),
      source: item.documentSource as "imported" | "linked",
      mimeType: result.mimeType || item.mimeType,
      size: result.size ?? item.fileSize,
      dataBase64: result.dataBase64,
    });
  }

  return { documentFiles, documentFileWarnings };
}

export async function restoreDocumentBackupFiles(
  documents: WorkspaceItem[],
  documentFiles: BackupDocumentFile[],
  writeFile:
    | ((filename: string, dataBase64: string) => Promise<WriteFileResult>)
    | undefined,
  maxBytes: number,
) {
  const documentFileWarnings: string[] = [];
  if (!documentFiles.length) return { documents, documentFileWarnings };
  if (!writeFile) {
    return {
      documents,
      documentFileWarnings: [
        "Dokumentdateien konnten in dieser Umgebung nicht wiederhergestellt werden.",
      ],
    };
  }

  const knownDocumentIds = new Set(documents.map((item) => item.id));
  const safeDocumentFiles = documentFiles
    .map((file) =>
      normalizeBackupDocumentFile(file, knownDocumentIds, maxBytes),
    )
    .filter((file): file is BackupDocumentFile => Boolean(file));
  const invalidCount = documentFiles.length - safeDocumentFiles.length;
  if (invalidCount) {
    documentFileWarnings.push(
      `${invalidCount} Dokumentdatei-${invalidCount === 1 ? "Eintrag" : "Einträge"} aus der Datensicherung ${invalidCount === 1 ? "wurde" : "wurden"} wegen ungültiger Metadaten übersprungen.`,
    );
  }

  const restoredById = new Map<
    string,
    BackupDocumentFile & { path: string }
  >();
  for (const file of safeDocumentFiles) {
    const safeName = `${Date.now()}-${file.documentId}-${file.filename}`;
    const result = await writeFile(safeName, file.dataBase64);
    if (result.ok && result.path) {
      restoredById.set(file.documentId, {
        ...file,
        path: result.path,
        mimeType: file.mimeType || result.mimeType,
      });
    } else {
      documentFileWarnings.push(
        `${file.documentId}: Dokumentdatei konnte nicht wiederhergestellt werden.`,
      );
    }
  }

  return {
    documents: documents.map((item) => {
      const restored = restoredById.get(item.id);
      if (!restored) return item;
      return {
        ...item,
        title: item.title || restored.filename,
        subtitle: "Aus Datensicherung wiederhergestellt",
        documentSource: "imported" as const,
        documentPath: restored.path,
        originalPath: item.originalPath,
        fileSize: restored.size,
        mimeType: restored.mimeType,
        missing: false,
      };
    }),
    documentFileWarnings,
  };
}
