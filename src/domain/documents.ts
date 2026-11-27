import type { WorkspaceItem } from "@/domain/workspace";

export interface BackupDocumentFile {
  documentId: string;
  filename: string;
  source: "imported" | "linked";
  mimeType?: string;
  size?: number;
  dataBase64: string;
}

export function getFileNameFromPath(filePath: string) {
  return filePath.split(/[\\/]/).filter(Boolean).pop() || "Dokument";
}

export function getDocumentPath(item: WorkspaceItem) {
  return item.documentSource === "imported"
    ? item.documentPath
    : item.originalPath || item.documentPath;
}

export function sanitizeBackupFilename(value: unknown) {
  const fallback = "Dokument";
  if (typeof value !== "string") return fallback;

  const filename = getFileNameFromPath(value)
    .split("")
    .map((char) => (char.charCodeAt(0) < 32 || /[<>:"|?*]/.test(char) ? "_" : char))
    .join("")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 128);

  return filename || fallback;
}

export function normalizeBackupDocumentFile(
  value: unknown,
  knownDocumentIds: Set<string>,
  maxBytes: number,
): BackupDocumentFile | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Partial<BackupDocumentFile>;
  const maxBase64Length = Math.ceil(maxBytes / 3) * 4 + 4;
  const isLikelyBase64 =
    typeof source.dataBase64 === "string" &&
    source.dataBase64.length > 0 &&
    source.dataBase64.length <= maxBase64Length &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(source.dataBase64);

  if (
    typeof source.documentId !== "string" ||
    !knownDocumentIds.has(source.documentId) ||
    !isLikelyBase64
  ) {
    return null;
  }

  const size =
    typeof source.size === "number" &&
    Number.isFinite(source.size) &&
    source.size >= 0 &&
    source.size <= maxBytes
      ? Math.round(source.size)
      : undefined;
  if (typeof source.size === "number" && size === undefined) return null;

  return {
    documentId: source.documentId,
    filename: sanitizeBackupFilename(source.filename),
    source: source.source === "linked" ? "linked" : "imported",
    mimeType: typeof source.mimeType === "string" ? source.mimeType : undefined,
    size,
    dataBase64: source.dataBase64,
  };
}
