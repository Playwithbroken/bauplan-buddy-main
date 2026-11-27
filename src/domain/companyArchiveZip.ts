import {
  buildCompanyArchiveIndex,
  classifyCompanyArchiveFile,
  type CompanyArchiveFileMetadata,
  type CompanyArchiveIndex,
  type CompanyArchiveProjectPackage,
} from "@/domain/companyArchive";
import { strFromU8 } from "fflate";
import {
  normalizeCompanyArchiveContentAnalysis,
  type CompanyArchiveContentAnalysis,
} from "@/domain/companyArchiveAnalysisModel";
import {
  getCompanyArchiveMappingReadiness,
  getCompanyArchiveSourceReviewReadiness,
} from "@/domain/companyArchivePositionMapping";
import { getCompanyArchiveCommercialReadiness } from "@/domain/companyArchiveCommercial";

const MAX_ARCHIVE_BYTES = 1_000_000_000;
const MAX_ARCHIVE_ENTRIES = 20_000;
const MAX_ENTRY_BYTES = 2_000_000_000;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 10_000_000_000;
const MAX_COMPRESSION_RATIO = 300;

export type CompanyArchiveInspectionWarning =
  | "unsafe_paths"
  | "ignored_files"
  | "duplicate_paths"
  | "no_learning_candidate"
  | "manual_content_review_required";

export type CompanyArchiveInspection = {
  archiveName: string;
  archiveSize: number;
  totalUncompressedSize: number;
  entryCount: number;
  index: CompanyArchiveIndex;
  warnings: CompanyArchiveInspectionWarning[];
};

export type CompanyArchiveLearningReview = {
  schemaVersion: 2;
  id: string;
  archiveName: string;
  createdAt: string;
  updatedAt: string;
  status: "source_review" | "position_mapping" | "commercial_review" | "approved" | "rejected";
  projectPath: string;
  evidence: {
    tenderFiles: string[];
    calculationFiles: string[];
    planFiles: string[];
    orderFiles: string[];
  };
  safeguards: {
    sourceFilesRemainLocal: true;
    pricesAppliedAutomatically: false;
    requiresPositionMapping: true;
    requiresCommercialApproval: true;
  };
  gates: {
    sourceReviewComplete: boolean;
    positionMappingComplete: boolean;
    commercialApprovalComplete: boolean;
  };
  analysis?: CompanyArchiveContentAnalysis;
};

export type LegacyCompanyArchiveLearningReview = Omit<
  CompanyArchiveLearningReview,
  "schemaVersion" | "id" | "updatedAt" | "status" | "gates"
> & {
  schemaVersion: 1;
  status: "pending_review";
};

function isZipSignature(bytes: Uint8Array) {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    ((bytes[2] === 0x03 && bytes[3] === 0x04) ||
      (bytes[2] === 0x05 && bytes[3] === 0x06) ||
      (bytes[2] === 0x07 && bytes[3] === 0x08))
  );
}

function uniqueWarnings(warnings: CompanyArchiveInspectionWarning[]) {
  return Array.from(new Set(warnings));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeStringArray(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && Boolean(item.trim()))
    : [];
}

function stableReviewHash(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function getCompanyArchiveLearningReviewId(
  archiveName: string,
  projectPath: string,
) {
  return `archive-review-${stableReviewHash(
    `${archiveName.trim().toLocaleLowerCase("de-DE")}\u0000${projectPath
      .trim()
      .toLocaleLowerCase("de-DE")}`,
  )}`;
}

export function normalizeCompanyArchiveLearningReview(
  value: unknown,
): CompanyArchiveLearningReview | null {
  if (!isRecord(value) || !isRecord(value.evidence)) return null;
  const archiveName = typeof value.archiveName === "string" ? value.archiveName.trim() : "";
  const projectPath = typeof value.projectPath === "string" ? value.projectPath.trim() : "";
  const createdAt = typeof value.createdAt === "string" ? value.createdAt : "";
  if (!archiveName || !projectPath || !Number.isFinite(Date.parse(createdAt))) return null;

  const evidence = {
    tenderFiles: normalizeStringArray(value.evidence.tenderFiles),
    calculationFiles: normalizeStringArray(value.evidence.calculationFiles),
    planFiles: normalizeStringArray(value.evidence.planFiles),
    orderFiles: normalizeStringArray(value.evidence.orderFiles),
  };
  if (!evidence.tenderFiles.length || !evidence.calculationFiles.length || !evidence.planFiles.length) {
    return null;
  }

  const isVersionTwo = value.schemaVersion === 2;
  const allowedStatuses = new Set<CompanyArchiveLearningReview["status"]>([
    "source_review",
    "position_mapping",
    "commercial_review",
    "approved",
    "rejected",
  ]);
  const storedStatus =
    isVersionTwo && allowedStatuses.has(value.status as CompanyArchiveLearningReview["status"])
      ? (value.status as CompanyArchiveLearningReview["status"])
      : "source_review";
  const updatedAt =
    isVersionTwo &&
    typeof value.updatedAt === "string" &&
    Number.isFinite(Date.parse(value.updatedAt))
      ? value.updatedAt
      : createdAt;
  const gates = isVersionTwo && isRecord(value.gates) ? value.gates : {};
  const analysis = normalizeCompanyArchiveContentAnalysis(value.analysis);
  const sourceReviewComplete = Boolean(
    gates.sourceReviewComplete === true &&
    analysis &&
    getCompanyArchiveSourceReviewReadiness(analysis).complete,
  );
  const positionMappingComplete = Boolean(
    gates.positionMappingComplete === true &&
    sourceReviewComplete &&
    analysis &&
    getCompanyArchiveMappingReadiness(analysis).complete,
  );
  const commercialApprovalComplete = Boolean(
    gates.commercialApprovalComplete === true &&
    positionMappingComplete &&
    analysis &&
    getCompanyArchiveCommercialReadiness(analysis).complete,
  );
  const status: CompanyArchiveLearningReview["status"] = storedStatus === "rejected"
    ? "rejected"
    : commercialApprovalComplete
      ? "approved"
      : positionMappingComplete
        ? "commercial_review"
        : sourceReviewComplete
          ? "position_mapping"
          : "source_review";

  return {
    schemaVersion: 2,
    id: getCompanyArchiveLearningReviewId(archiveName, projectPath),
    archiveName,
    projectPath,
    createdAt,
    updatedAt,
    status,
    evidence,
    safeguards: {
      sourceFilesRemainLocal: true,
      pricesAppliedAutomatically: false,
      requiresPositionMapping: true,
      requiresCommercialApproval: true,
    },
    gates: {
      sourceReviewComplete,
      positionMappingComplete,
      commercialApprovalComplete,
    },
    ...(analysis ? { analysis } : {}),
  };
}

type ZipEntryMetadata = {
  name: string;
  compressedSize: number;
  originalSize: number;
};

function findEndOfCentralDirectory(view: DataView) {
  const minimumOffset = Math.max(0, view.byteLength - 65_557);
  for (let offset = view.byteLength - 22; offset >= minimumOffset; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) return offset;
  }
  return -1;
}

function readZipEntries(bytes: Uint8Array): ZipEntryMetadata[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const endOffset = findEndOfCentralDirectory(view);
  if (endOffset < 0) {
    throw new Error("Das ZIP-Zentralverzeichnis ist beschädigt oder fehlt.");
  }

  const entryCount = view.getUint16(endOffset + 10, true);
  const centralSize = view.getUint32(endOffset + 12, true);
  const centralOffset = view.getUint32(endOffset + 16, true);
  if (entryCount === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff) {
    throw new Error("ZIP64-Archive werden für den Firmenimport noch nicht unterstützt.");
  }
  if (entryCount > MAX_ARCHIVE_ENTRIES) {
    throw new Error(
      `Das ZIP-Archiv enthält mehr als ${MAX_ARCHIVE_ENTRIES.toLocaleString("de-DE")} Dateien.`,
    );
  }
  if (centralOffset + centralSize > bytes.byteLength) {
    throw new Error("Das ZIP-Zentralverzeichnis liegt außerhalb der Datei.");
  }

  const entries: ZipEntryMetadata[] = [];
  let offset = centralOffset;
  for (let index = 0; index < entryCount; index += 1) {
    if (offset + 46 > bytes.byteLength || view.getUint32(offset, true) !== 0x02014b50) {
      throw new Error("Ein ZIP-Verzeichniseintrag ist beschädigt.");
    }
    const compressedSize = view.getUint32(offset + 20, true);
    const originalSize = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const end = offset + 46 + nameLength + extraLength + commentLength;
    if (end > bytes.byteLength) {
      throw new Error("Ein ZIP-Verzeichniseintrag ist unvollständig.");
    }
    let name: string;
    try {
      name = strFromU8(bytes.subarray(offset + 46, offset + 46 + nameLength));
    } catch {
      throw new Error("Ein ZIP-Dateiname ist nicht gültig UTF-8-kodiert.");
    }
    if (name.includes("\uFFFD")) {
      throw new Error("Ein ZIP-Dateiname ist nicht gültig UTF-8-kodiert.");
    }
    if (!name.endsWith("/")) {
      entries.push({ name, compressedSize, originalSize });
    }
    offset = end;
  }
  return entries;
}

export function inspectCompanyArchiveZipBytes(
  archiveName: string,
  archiveSize: number,
  bytes: Uint8Array,
): CompanyArchiveInspection {
  if (!archiveName.toLocaleLowerCase("de-DE").endsWith(".zip")) {
    throw new Error("Bitte eine ZIP-Datei auswählen.");
  }
  if (!Number.isFinite(archiveSize) || archiveSize <= 0) {
    throw new Error("Die ZIP-Datei ist leer.");
  }
  if (archiveSize > MAX_ARCHIVE_BYTES) {
    throw new Error("Die ZIP-Datei ist größer als das erlaubte Limit von 1 GB.");
  }

  if (!isZipSignature(bytes)) {
    throw new Error("Die ausgewählte Datei ist kein gültiges ZIP-Archiv.");
  }

  const entries = readZipEntries(bytes);
  const metadata: CompanyArchiveFileMetadata[] = [];
  let totalUncompressedSize = 0;
  const normalizedPaths = new Set<string>();
  let duplicatePaths = 0;
  for (const entry of entries) {
    if (entry.originalSize > MAX_ENTRY_BYTES) {
      throw new Error("Eine Datei im ZIP-Archiv überschreitet das 2-GB-Limit.");
    }
    totalUncompressedSize += entry.originalSize;
    if (totalUncompressedSize > MAX_TOTAL_UNCOMPRESSED_BYTES) {
      throw new Error("Der entpackte Inhalt des ZIP-Archivs überschreitet 10 GB.");
    }
    const ratio = entry.originalSize / Math.max(entry.compressedSize, 1);
    if (ratio > MAX_COMPRESSION_RATIO && entry.originalSize > 1_000_000) {
      throw new Error("Das ZIP-Archiv weist eine verdächtige Kompressionsrate auf.");
    }

    const normalizedPath = entry.name
      .replace(/\\/g, "/")
      .toLocaleLowerCase("de-DE");
    if (normalizedPaths.has(normalizedPath)) duplicatePaths += 1;
    normalizedPaths.add(normalizedPath);
    metadata.push({ relativePath: entry.name, size: entry.originalSize });
  }

  if (!metadata.length) {
    throw new Error("Das ZIP-Archiv enthält keine Dateien.");
  }

  const index = buildCompanyArchiveIndex(metadata);
  const warnings: CompanyArchiveInspectionWarning[] = [
    "manual_content_review_required",
  ];
  if (index.excludedFiles > 0) warnings.push("ignored_files");
  if (
    metadata.some(
      (entry) =>
        classifyCompanyArchiveFile(entry).file.exclusionReason === "unsafe_path",
    )
  ) {
    warnings.push("unsafe_paths");
  }
  if (duplicatePaths > 0) warnings.push("duplicate_paths");
  if (index.learningCandidates === 0) warnings.push("no_learning_candidate");

  return {
    archiveName,
    archiveSize,
    totalUncompressedSize,
    entryCount: metadata.length,
    index,
    warnings: uniqueWarnings(warnings),
  };
}

export async function inspectCompanyArchiveZip(
  file: Pick<File, "name" | "size" | "arrayBuffer">,
): Promise<CompanyArchiveInspection> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return inspectCompanyArchiveZipBytes(file.name, file.size, bytes);
}

export function createCompanyArchiveLearningReview(
  inspection: CompanyArchiveInspection,
  project: CompanyArchiveProjectPackage,
  createdAt: string,
): CompanyArchiveLearningReview {
  if (!project.learningCandidate) {
    throw new Error(
      "Für eine Lernprüfung werden mindestens LV, Kalkulation und Plan benötigt.",
    );
  }
  if (!Number.isFinite(Date.parse(createdAt))) {
    throw new Error("Der Zeitstempel der Lernprüfung ist ungültig.");
  }

  const paths = (files: CompanyArchiveProjectPackage["files"]) =>
    files.map((file) => file.relativePath).sort((left, right) =>
      left.localeCompare(right, "de"),
    );

  return {
    schemaVersion: 2,
    id: getCompanyArchiveLearningReviewId(
      inspection.archiveName,
      project.projectPath,
    ),
    archiveName: inspection.archiveName,
    createdAt,
    updatedAt: createdAt,
    status: "source_review",
    projectPath: project.projectPath,
    evidence: {
      tenderFiles: paths(project.tenderFiles),
      calculationFiles: paths(project.calculationFiles),
      planFiles: paths(project.planFiles),
      orderFiles: paths(project.orderFiles),
    },
    safeguards: {
      sourceFilesRemainLocal: true,
      pricesAppliedAutomatically: false,
      requiresPositionMapping: true,
      requiresCommercialApproval: true,
    },
    gates: {
      sourceReviewComplete: false,
      positionMappingComplete: false,
      commercialApprovalComplete: false,
    },
  };
}
