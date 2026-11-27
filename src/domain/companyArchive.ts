export type CompanyArchiveCategory =
  | "tender"
  | "calculation"
  | "plan"
  | "order"
  | "purchase"
  | "statics"
  | "other";

export type CompanyArchiveFileMetadata = {
  relativePath: string;
  size: number;
  modifiedAt?: string;
};

export type CompanyArchiveFile = CompanyArchiveFileMetadata & {
  category: CompanyArchiveCategory;
  extension: string;
  usable: boolean;
  exclusionReason?: "backup" | "empty" | "template" | "unsafe_path";
};

export type CompanyArchiveProjectPackage = {
  projectPath: string;
  files: CompanyArchiveFile[];
  tenderFiles: CompanyArchiveFile[];
  calculationFiles: CompanyArchiveFile[];
  planFiles: CompanyArchiveFile[];
  orderFiles: CompanyArchiveFile[];
  purchaseFiles: CompanyArchiveFile[];
  staticsFiles: CompanyArchiveFile[];
  learningCandidate: boolean;
  requiresReview: true;
};

export type CompanyArchiveIndex = {
  projects: CompanyArchiveProjectPackage[];
  totalFiles: number;
  excludedFiles: number;
  learningCandidates: number;
};

const CATEGORY_SEGMENTS = new Map<string, CompanyArchiveCategory>([
  ["ausschreibung bzw. anfrage", "tender"],
  ["kalkulationen", "calculation"],
  ["pläne auftraggeber", "plan"],
  ["plaene auftraggeber", "plan"],
  ["auftrag bzw. nachträge", "order"],
  ["auftrag bzw. nachtraege", "order"],
  ["einkauf", "purchase"],
  ["statiken", "statics"],
]);

const TEMPLATE_PATTERN = /angebotsstruktur.*ordnervorgabe/i;
const BACKUP_PATTERN =
  /(^|[\\/])(sicherungskopie von|backup|~\$)| - kopie(?=\.|$)/i;
const LEARNING_CALCULATION_EXTENSIONS = new Set(["xls", "xlsx"]);
const TENDER_EXTENSIONS = new Set([
  "pdf",
  "x83",
  "d83",
  "p83",
  "x81",
  "d81",
  "xls",
  "xlsx",
]);
const PLAN_EXTENSIONS = new Set(["pdf"]);

function splitSafeRelativePath(relativePath: string) {
  if (
    typeof relativePath !== "string" ||
    !relativePath.trim() ||
    /^[a-z]:[\\/]/i.test(relativePath) ||
    relativePath.startsWith("/") ||
    relativePath.startsWith("\\\\")
  ) {
    return null;
  }

  const segments = relativePath
    .split(/[\\/]+/)
    .map((segment) => segment.trim())
    .filter(Boolean);
  return segments.length > 1 &&
    !segments.some((segment) => segment === "." || segment === "..")
    ? segments
    : null;
}

function getExtension(filename: string) {
  const match = filename.match(/\.([a-z0-9]{1,16})$/i);
  return match?.[1].toLowerCase() ?? "";
}

function isUsableForCategory(
  category: CompanyArchiveCategory,
  extension: string,
) {
  if (category === "calculation") {
    return LEARNING_CALCULATION_EXTENSIONS.has(extension);
  }
  if (category === "tender") {
    return TENDER_EXTENSIONS.has(extension);
  }
  if (category === "plan") {
    return PLAN_EXTENSIONS.has(extension);
  }
  return category !== "other";
}

export function classifyCompanyArchiveFile(
  metadata: CompanyArchiveFileMetadata,
): { projectPath?: string; file: CompanyArchiveFile } {
  const segments = splitSafeRelativePath(metadata.relativePath);
  if (!segments) {
    return {
      file: {
        ...metadata,
        category: "other",
        extension: "",
        usable: false,
        exclusionReason: "unsafe_path",
      },
    };
  }

  const categoryIndex = segments.findIndex((segment) =>
    CATEGORY_SEGMENTS.has(segment.toLocaleLowerCase("de-DE")),
  );
  const category =
    categoryIndex >= 0
      ? CATEGORY_SEGMENTS.get(
          segments[categoryIndex].toLocaleLowerCase("de-DE"),
        ) ?? "other"
      : "other";
  const projectPath =
    categoryIndex > 0 ? segments.slice(0, categoryIndex).join("\\") : undefined;
  const extension = getExtension(segments.at(-1) ?? "");
  const isTemplate = Boolean(projectPath && TEMPLATE_PATTERN.test(projectPath));
  const isBackup =
    extension === "xlk" || BACKUP_PATTERN.test(metadata.relativePath);
  const isEmpty =
    !Number.isFinite(metadata.size) || metadata.size <= 0;
  const exclusionReason = isTemplate
    ? "template"
    : isBackup
      ? "backup"
      : isEmpty
        ? "empty"
        : undefined;

  return {
    projectPath,
    file: {
      ...metadata,
      category,
      extension,
      usable:
        Boolean(projectPath) &&
        !exclusionReason &&
        isUsableForCategory(category, extension),
      exclusionReason,
    },
  };
}

export function buildCompanyArchiveIndex(
  metadata: CompanyArchiveFileMetadata[],
): CompanyArchiveIndex {
  const grouped = new Map<string, CompanyArchiveFile[]>();
  let excludedFiles = 0;

  metadata.forEach((entry) => {
    const { projectPath, file } = classifyCompanyArchiveFile(entry);
    if (!projectPath || !file.usable) {
      excludedFiles += 1;
    }
    if (!projectPath || file.exclusionReason === "template") return;
    grouped.set(projectPath, [...(grouped.get(projectPath) ?? []), file]);
  });

  const projects = [...grouped.entries()]
    .map(([projectPath, files]): CompanyArchiveProjectPackage => {
      const usable = (category: CompanyArchiveCategory) =>
        files.filter((file) => file.usable && file.category === category);
      const tenderFiles = usable("tender");
      const calculationFiles = usable("calculation");
      const planFiles = usable("plan");
      const orderFiles = usable("order");
      const purchaseFiles = usable("purchase");
      const staticsFiles = usable("statics");
      return {
        projectPath,
        files,
        tenderFiles,
        calculationFiles,
        planFiles,
        orderFiles,
        purchaseFiles,
        staticsFiles,
        learningCandidate:
          tenderFiles.length > 0 &&
          calculationFiles.length > 0 &&
          planFiles.length > 0,
        requiresReview: true,
      };
    })
    .sort((left, right) =>
      left.projectPath.localeCompare(right.projectPath, "de"),
    );

  return {
    projects,
    totalFiles: metadata.length,
    excludedFiles,
    learningCandidates: projects.filter((project) => project.learningCandidate)
      .length,
  };
}
