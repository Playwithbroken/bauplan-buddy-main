import { sanitizeBackupFilename } from "@/domain/documents";
import type { WorkspaceItem } from "@/domain/workspace";

export type EInvoiceBackupArtifactKind =
  | "invoice-xml"
  | "report-xml"
  | "report-html";

export interface EInvoiceBackupArtifact {
  invoiceId: string;
  kind: EInvoiceBackupArtifactKind;
  filename: string;
  mimeType: "application/xml" | "text/html";
  size: number;
  sha256: string;
  dataBase64: string;
}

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
}

type ReadFile = (targetPath: string) => Promise<ReadFileResult>;
type WriteFile = (
  filename: string,
  dataBase64: string,
) => Promise<WriteFileResult>;

const SHA256_PATTERN = /^[a-f0-9]{64}$/;
const BASE64_PATTERN = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const ARTIFACT_KINDS: EInvoiceBackupArtifactKind[] = [
  "invoice-xml",
  "report-xml",
  "report-html",
];

function expectedMimeType(kind: EInvoiceBackupArtifactKind) {
  return kind === "report-html" ? "text/html" : "application/xml";
}

function decodeBase64(dataBase64: string) {
  const binary = globalThis.atob(dataBase64);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

export async function sha256Base64(dataBase64: string) {
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    decodeBase64(dataBase64),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export function normalizeEInvoiceBackupArtifact(
  value: unknown,
  knownInvoiceIds: Set<string>,
  maxBytes: number,
): EInvoiceBackupArtifact | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Partial<EInvoiceBackupArtifact>;
  const maxBase64Length = Math.ceil(maxBytes / 3) * 4 + 4;
  const kind = ARTIFACT_KINDS.includes(source.kind as EInvoiceBackupArtifactKind)
    ? (source.kind as EInvoiceBackupArtifactKind)
    : null;

  if (
    typeof source.invoiceId !== "string" ||
    !knownInvoiceIds.has(source.invoiceId) ||
    !kind ||
    typeof source.dataBase64 !== "string" ||
    source.dataBase64.length === 0 ||
    source.dataBase64.length > maxBase64Length ||
    !BASE64_PATTERN.test(source.dataBase64) ||
    typeof source.sha256 !== "string" ||
    !SHA256_PATTERN.test(source.sha256) ||
    typeof source.size !== "number" ||
    !Number.isInteger(source.size) ||
    source.size < 1 ||
    source.size > maxBytes ||
    source.mimeType !== expectedMimeType(kind)
  ) {
    return null;
  }

  try {
    if (decodeBase64(source.dataBase64).byteLength !== source.size) return null;
  } catch {
    return null;
  }

  return {
    invoiceId: source.invoiceId,
    kind,
    filename: sanitizeBackupFilename(source.filename),
    mimeType: source.mimeType,
    size: source.size,
    sha256: source.sha256,
    dataBase64: source.dataBase64,
  };
}

function getEvidenceFiles(invoice: WorkspaceItem) {
  const evidence = invoice.eInvoiceEvidence;
  if (!evidence) return [];
  return [
    {
      kind: "invoice-xml" as const,
      path: evidence.invoiceXmlPath,
      sha256: evidence.documentSha256,
    },
    {
      kind: "report-xml" as const,
      path: evidence.reportXmlPath,
      sha256: evidence.reportXmlSha256,
    },
    {
      kind: "report-html" as const,
      path: evidence.reportHtmlPath,
      sha256: evidence.reportHtmlSha256,
    },
  ];
}

export async function collectEInvoiceBackupArtifacts(
  invoices: WorkspaceItem[],
  readFile: ReadFile | undefined,
  maxBytes: number,
) {
  const artifacts: EInvoiceBackupArtifact[] = [];
  const warnings: string[] = [];

  for (const invoice of invoices) {
    const evidenceFiles = getEvidenceFiles(invoice);
    if (!evidenceFiles.length) continue;
    if (
      invoice.eInvoiceEvidence?.invoiceId !== invoice.id ||
      invoice.eInvoiceEvidence.invoiceNumber !==
        (invoice.invoiceNumber || invoice.id)
    ) {
      warnings.push(
        `${invoice.invoiceNumber || invoice.id}: E-Rechnungsnachweis passt nicht zur Rechnung und wurde nicht gesichert.`,
      );
      continue;
    }
    if (!readFile) {
      warnings.push(
        `${invoice.invoiceNumber || invoice.id}: E-Rechnungsnachweis konnte nicht gelesen werden.`,
      );
      continue;
    }

    const invoiceArtifacts: EInvoiceBackupArtifact[] = [];
    let complete = true;
    for (const file of evidenceFiles) {
      try {
        const result = await readFile(file.path);
        if (!result.ok || !result.dataBase64) {
          complete = false;
          break;
        }
        const bytes = decodeBase64(result.dataBase64);
        const actualSha256 = await sha256Base64(result.dataBase64);
        if (
          bytes.byteLength < 1 ||
          bytes.byteLength > maxBytes ||
          actualSha256 !== file.sha256
        ) {
          complete = false;
          break;
        }
        invoiceArtifacts.push({
          invoiceId: invoice.id,
          kind: file.kind,
          filename: sanitizeBackupFilename(
            result.name || `${invoice.invoiceNumber || invoice.id}-${file.kind}`,
          ),
          mimeType: expectedMimeType(file.kind),
          size: bytes.byteLength,
          sha256: actualSha256,
          dataBase64: result.dataBase64,
        });
      } catch {
        complete = false;
        break;
      }
    }

    if (complete && invoiceArtifacts.length === ARTIFACT_KINDS.length) {
      artifacts.push(...invoiceArtifacts);
    } else {
      warnings.push(
        `${invoice.invoiceNumber || invoice.id}: E-Rechnungsnachweis ist unvollständig oder verändert und wurde nicht gesichert.`,
      );
    }
  }

  return { artifacts, warnings };
}

export async function restoreEInvoiceBackupArtifacts(
  invoices: WorkspaceItem[],
  rawArtifacts: unknown[],
  writeFile: WriteFile | undefined,
  maxBytes: number,
) {
  const warnings: string[] = [];
  const writtenPaths: string[] = [];
  const knownInvoiceIds = new Set(invoices.map((invoice) => invoice.id));
  const normalizedArtifacts = rawArtifacts
    .map((artifact) =>
      normalizeEInvoiceBackupArtifact(artifact, knownInvoiceIds, maxBytes),
    )
    .filter((artifact): artifact is EInvoiceBackupArtifact => Boolean(artifact));

  if (normalizedArtifacts.length !== rawArtifacts.length) {
    warnings.push(
      `${rawArtifacts.length - normalizedArtifacts.length} ungültige E-Rechnungsdatei-Einträge wurden übersprungen.`,
    );
  }

  const artifactsByInvoice = new Map<string, EInvoiceBackupArtifact[]>();
  for (const artifact of normalizedArtifacts) {
    const existing = artifactsByInvoice.get(artifact.invoiceId) ?? [];
    existing.push(artifact);
    artifactsByInvoice.set(artifact.invoiceId, existing);
  }

  const restoredInvoices: WorkspaceItem[] = [];
  for (const invoice of invoices) {
    const evidence = invoice.eInvoiceEvidence;
    if (!evidence) {
      restoredInvoices.push(invoice);
      continue;
    }

    const artifacts = artifactsByInvoice.get(invoice.id) ?? [];
    const byKind = new Map<EInvoiceBackupArtifactKind, EInvoiceBackupArtifact>();
    let valid = Boolean(writeFile) && artifacts.length === ARTIFACT_KINDS.length;
    for (const artifact of artifacts) {
      if (byKind.has(artifact.kind)) valid = false;
      byKind.set(artifact.kind, artifact);
    }

    const expectedHashes: Record<EInvoiceBackupArtifactKind, string> = {
      "invoice-xml": evidence.documentSha256,
      "report-xml": evidence.reportXmlSha256,
      "report-html": evidence.reportHtmlSha256,
    };
    if (
      evidence.invoiceId !== invoice.id ||
      evidence.invoiceNumber !== (invoice.invoiceNumber || invoice.id)
    ) {
      valid = false;
    }

    for (const kind of ARTIFACT_KINDS) {
      const artifact = byKind.get(kind);
      if (!artifact || artifact.sha256 !== expectedHashes[kind]) {
        valid = false;
        continue;
      }
      try {
        if ((await sha256Base64(artifact.dataBase64)) !== artifact.sha256) {
          valid = false;
        }
      } catch {
        valid = false;
      }
    }

    const restoredPaths = new Map<EInvoiceBackupArtifactKind, string>();
    if (valid && writeFile) {
      for (const kind of ARTIFACT_KINDS) {
        const artifact = byKind.get(kind)!;
        const extension = kind === "report-html" ? "html" : "xml";
        const safeName = `einvoice-${invoice.id}-${kind}.${extension}`;
        let result: WriteFileResult;
        try {
          result = await writeFile(safeName, artifact.dataBase64);
        } catch {
          valid = false;
          break;
        }
        if (!result.ok || !result.path) {
          valid = false;
          break;
        }
        restoredPaths.set(kind, result.path);
        writtenPaths.push(result.path);
      }
    }

    if (!valid || restoredPaths.size !== ARTIFACT_KINDS.length) {
      warnings.push(
        `${invoice.invoiceNumber || invoice.id}: E-Rechnungsnachweis wurde wegen fehlender oder veränderter Prüfdateien deaktiviert.`,
      );
      restoredInvoices.push({ ...invoice, eInvoiceEvidence: undefined });
      continue;
    }

    restoredInvoices.push({
      ...invoice,
      eInvoiceEvidence: {
        ...evidence,
        invoiceXmlPath: restoredPaths.get("invoice-xml")!,
        reportXmlPath: restoredPaths.get("report-xml")!,
        reportHtmlPath: restoredPaths.get("report-html")!,
      },
    });
  }

  return { invoices: restoredInvoices, warnings, writtenPaths };
}
