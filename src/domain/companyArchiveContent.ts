import { strFromU8, unzipSync } from "fflate";
import type {
  CompanyArchiveCalculationCandidate,
  CompanyArchiveCommercialEvidence,
  CompanyArchiveContentAnalysis,
  CompanyArchivePositionProposal,
  CompanyArchiveSourceAnalysis,
  CompanyArchiveSourceKind,
} from "@/domain/companyArchiveAnalysisModel";
import {
  inspectCompanyArchiveZipBytes,
  type CompanyArchiveLearningReview,
} from "@/domain/companyArchiveZip";
import { extractTenderTextFromGaebFile } from "@/domain/tenderGaebImport";
import { parseTenderLvText } from "@/domain/tenderLv";
import { extractTenderTextFromTabularFile } from "@/domain/tenderTabularImport";
import {
  classifyCompanyArchiveCommercialLabel,
  createCompanyArchiveCommercialEvidence,
  extractCompanyArchiveCommercialEvidenceFromText,
  parseCompanyArchiveMoney,
} from "@/domain/companyArchiveCommercial";

const MAX_SELECTED_FILES = 100;
const MAX_SELECTED_BYTES = 500_000_000;
const MAX_ANALYSIS_FILE_BYTES = 100_000_000;
const MAX_PROPOSALS = 2_000;
const MAX_WORKBOOK_SHEETS = 20;
const MAX_WORKBOOK_CELLS = 20_000;

function normalizedPath(value: string) {
  return value.replace(/\\/g, "/").toLocaleLowerCase("de-DE");
}

function extension(path: string) {
  return path.split(".").at(-1)?.toLocaleLowerCase("de-DE") ?? "";
}

function stableId(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function calculationLabel(path: string, sheetNames: string[]) {
  const filename = (path.split(/[\\/]/).at(-1) ?? "Kalkulation")
    .replace(/\.[a-z0-9]{1,16}$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const generic = /^(kalkulation|vorkalkulation|nachkalkulation|position)$/i.test(filename);
  const sheet = sheetNames.find((name) => !/^(tabelle\d*|sheet\d*)$/i.test(name));
  return generic && sheet && sheet.toLocaleLowerCase("de-DE") !== filename.toLocaleLowerCase("de-DE")
    ? `${filename} · ${sheet}`
    : filename || sheet || "Kalkulationsquelle";
}

function createSourceFile(path: string, bytes: Uint8Array) {
  const name = path.split(/[\\/]/).at(-1) ?? "quelle";
  const type = extension(path) === "pdf" ? "application/pdf" : "application/octet-stream";
  const buffer = () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  return {
    name,
    type,
    size: bytes.byteLength,
    arrayBuffer: async () => buffer(),
    text: async () => strFromU8(bytes),
  } as File;
}

async function analyzeTender(
  path: string,
  bytes: Uint8Array,
): Promise<{ source: CompanyArchiveSourceAnalysis; proposals: CompanyArchivePositionProposal[] }> {
  const format = extension(path);
  const file = createSourceFile(path, bytes);
  const extraction = format === "pdf"
    ? await (await import("@/domain/tenderPdfImport")).extractTenderTextFromPdfFile(file, {
        maxPages: 200,
      })
    : ["xls", "xlsx"].includes(format)
      ? await extractTenderTextFromTabularFile(file)
      : await extractTenderTextFromGaebFile(file);
  const parsed = parseTenderLvText(extraction.text);
  const warnings = [...extraction.warnings, ...parsed.warnings];
  const proposals = parsed.document.items.slice(0, MAX_PROPOSALS).map((item, index) => ({
    id: `position-${stableId(`${normalizedPath(path)}\0${item.ordinal}\0${index}`)}`,
    sourcePath: path,
    ordinal: item.ordinal,
    title: item.title,
    description: item.description,
    quantity: item.quantity,
    unit: item.unit,
    type: item.type,
    confidence: item.confidence,
    warnings: item.warnings,
    decision: "pending" as const,
  }));
  if (parsed.document.items.length > MAX_PROPOSALS) {
    warnings.push(`Die Analyse wurde auf ${MAX_PROPOSALS} Positionsvorschläge begrenzt.`);
  }
  return {
    source: {
      path,
      kind: "tender",
      status: proposals.length ? "parsed" : "manual_review",
      format,
      itemCount: parsed.document.items.length,
      ...(format === "pdf" && "pageCount" in extraction
        ? { pageCount: extraction.pageCount }
        : {}),
      warnings,
    },
    proposals,
  };
}

async function analyzeCalculation(
  path: string,
  bytes: Uint8Array,
): Promise<{
  source: CompanyArchiveSourceAnalysis;
  candidate: CompanyArchiveCalculationCandidate;
  commercialEvidence: CompanyArchiveCommercialEvidence[];
}> {
  const XLSX = await import("@e965/xlsx");
  const workbook = XLSX.read(bytes, { type: "array", cellFormula: true });
  const sheetNames = workbook.SheetNames.slice(0, MAX_WORKBOOK_SHEETS);
  const indicators = new Set<string>();
  const candidateId = `calculation-${stableId(normalizedPath(path))}`;
  const commercialEvidence: CompanyArchiveCommercialEvidence[] = [];
  let inspectedCells = 0;
  const patterns: Array<[RegExp, string]> = [
    [/material/i, "Material"],
    [/personal|lohn|stunden/i, "Personal/Lohn"],
    [/auftragswert|angebotssumme|verkaufspreis/i, "Auftragswert"],
    [/kalkulation|nachkalkulation/i, "Kalkulation"],
    [/position|leistungsposition/i, "Position"],
  ];
  for (const sheetName of sheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet || inspectedCells >= MAX_WORKBOOK_CELLS) break;
    const reference = sheet["!ref"];
    if (!reference) continue;
    const range = XLSX.utils.decode_range(reference);
    for (let row = range.s.r; row <= range.e.r && inspectedCells < MAX_WORKBOOK_CELLS; row += 1) {
      for (let column = range.s.c; column <= range.e.c && inspectedCells < MAX_WORKBOOK_CELLS; column += 1) {
        inspectedCells += 1;
        const cell = sheet[XLSX.utils.encode_cell({ r: row, c: column })];
        const text = String(cell?.w ?? cell?.v ?? "").trim();
        patterns.forEach(([pattern, label]) => {
          if (pattern.test(text)) indicators.add(label);
        });
        const commercialLabel = classifyCompanyArchiveCommercialLabel(text);
        if (commercialLabel) {
          for (let offset = 1; offset <= 3 && column + offset <= range.e.c; offset += 1) {
            const valueAddress = XLSX.utils.encode_cell({ r: row, c: column + offset });
            const valueCell = sheet[valueAddress];
            const amount = parseCompanyArchiveMoney(valueCell?.v ?? valueCell?.w);
            if (amount === null) continue;
            const labelAddress = XLSX.utils.encode_cell({ r: row, c: column });
            commercialEvidence.push(createCompanyArchiveCommercialEvidence({
              sourcePath: path,
              sourceKind: "calculation",
              calculationCandidateId: candidateId,
              label: commercialLabel.label,
              location: `${sheetName}!${labelAddress}:${valueAddress}`,
              valueType: commercialLabel.valueType,
              amount,
              confidence: offset === 1 ? "high" : "medium",
            }));
            break;
          }
        }
      }
    }
  }
  const warnings = [
    "Kalkulationswerte werden erst nach Positionszuordnung und kaufmännischer Freigabe verwendet.",
  ];
  if (workbook.SheetNames.length > MAX_WORKBOOK_SHEETS || inspectedCells >= MAX_WORKBOOK_CELLS) {
    warnings.push("Die Strukturprüfung wurde aus Sicherheitsgründen begrenzt.");
  }
  return {
    source: {
      path,
      kind: "calculation",
      status: indicators.size ? "parsed" : "manual_review",
      format: extension(path),
      itemCount: 1,
      sheetNames,
      indicators: [...indicators],
      warnings,
    },
    candidate: {
      id: candidateId,
      sourcePath: path,
      label: calculationLabel(path, sheetNames),
      sheetNames,
      indicators: [...indicators],
    },
    commercialEvidence,
  };
}

async function analyzeOrder(
  path: string,
  bytes: Uint8Array,
): Promise<{
  source: CompanyArchiveSourceAnalysis;
  commercialEvidence: CompanyArchiveCommercialEvidence[];
}> {
  if (extension(path) !== "pdf") {
    return {
      source: {
        path,
        kind: "order",
        status: "manual_review",
        format: extension(path),
        itemCount: 0,
        warnings: ["Dieses Auftragsformat muss manuell geprüft werden."],
      },
      commercialEvidence: [],
    };
  }
  const extraction = await (
    await import("@/domain/tenderPdfImport")
  ).extractTenderTextFromPdfFile(createSourceFile(path, bytes), { maxPages: 200 });
  const indicators = ([
    [/(pauschal|fest)preis/i, "Pauschal-/Festpreis"],
    [/nachlass|rabatt/i, "Nachlass/Rabatt"],
    [/angebotssumme|auftragssumme|vertragssumme/i, "Auftrags-/Vertragssumme"],
    [/nachtrag/i, "Nachtrag"],
  ] as Array<[RegExp, string]>).flatMap(([pattern, label]) =>
    pattern.test(extraction.text) ? [label] : [],
  );
  return {
    source: {
      path,
      kind: "order",
      status: extraction.text ? "parsed" : "manual_review",
      format: "pdf",
      itemCount: 0,
      pageCount: extraction.pageCount,
      indicators,
      warnings: [
        ...extraction.warnings,
        "Vertragswerte werden nur als Prüfhinweis erkannt und nicht automatisch übernommen.",
      ],
    },
    commercialEvidence: extractCompanyArchiveCommercialEvidenceFromText(
      path,
      extraction.text,
    ),
  };
}

function failedSource(path: string, kind: CompanyArchiveSourceKind, reason: unknown) {
  return {
    path,
    kind,
    status: "failed" as const,
    format: extension(path),
    itemCount: 0,
    warnings: [reason instanceof Error ? reason.message : "Die Quelle konnte nicht gelesen werden."],
  };
}

export async function analyzeCompanyArchiveReviewSources(
  file: Pick<File, "name" | "size" | "arrayBuffer">,
  review: CompanyArchiveLearningReview,
  analyzedAt = new Date().toISOString(),
): Promise<CompanyArchiveContentAnalysis> {
  if (file.name !== review.archiveName) {
    throw new Error(`Bitte das ursprüngliche Archiv „${review.archiveName}“ auswählen.`);
  }
  if (!Number.isFinite(Date.parse(analyzedAt))) {
    throw new Error("Der Analysezeitpunkt ist ungültig.");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const inspection = inspectCompanyArchiveZipBytes(file.name, file.size, bytes);
  const project = inspection.index.projects.find((item) => item.projectPath === review.projectPath);
  if (!project) throw new Error("Das vorgemerkte Projekt wurde im Archiv nicht gefunden.");

  const selected = [
    ...review.evidence.tenderFiles.map((path) => ({ path, kind: "tender" as const })),
    ...review.evidence.calculationFiles.map((path) => ({ path, kind: "calculation" as const })),
    ...review.evidence.orderFiles.map((path) => ({ path, kind: "order" as const })),
  ];
  if (selected.length > MAX_SELECTED_FILES) {
    throw new Error(`Es können höchstens ${MAX_SELECTED_FILES} ausgewählte Quellen analysiert werden.`);
  }
  const projectFiles = new Map(project.files.map((entry) => [normalizedPath(entry.relativePath), entry]));
  let selectedBytes = 0;
  selected.forEach(({ path }) => {
    const entry = projectFiles.get(normalizedPath(path));
    if (!entry?.usable) throw new Error(`Die Quelle „${path}“ ist nicht mehr gültig.`);
    if (entry.size > MAX_ANALYSIS_FILE_BYTES) {
      throw new Error(`Die Quelle „${path}“ überschreitet das Analyse-Limit von 100 MB.`);
    }
    selectedBytes += entry.size;
  });
  if (selectedBytes > MAX_SELECTED_BYTES) {
    throw new Error("Die ausgewählten Quellen überschreiten das Analyse-Limit von 500 MB.");
  }

  const wanted = new Set(selected.map(({ path }) => normalizedPath(path)));
  const extracted = unzipSync(bytes, {
    filter: (entry) => wanted.has(normalizedPath(entry.name)),
  });
  const extractedByPath = new Map(
    Object.entries(extracted).map(([path, content]) => [normalizedPath(path), content]),
  );
  const sources: CompanyArchiveSourceAnalysis[] = [];
  const positionProposals: CompanyArchivePositionProposal[] = [];
  const calculationCandidates: CompanyArchiveCalculationCandidate[] = [];
  const commercialEvidence: CompanyArchiveCommercialEvidence[] = [];
  for (const entry of selected) {
    const content = extractedByPath.get(normalizedPath(entry.path));
    if (!content) {
      sources.push(failedSource(entry.path, entry.kind, new Error("Quelle fehlt im ZIP-Archiv.")));
      continue;
    }
    try {
      if (entry.kind === "tender") {
        const result = await analyzeTender(entry.path, content);
        sources.push(result.source);
        positionProposals.push(...result.proposals);
      } else if (entry.kind === "calculation") {
        const result = await analyzeCalculation(entry.path, content);
        sources.push(result.source);
        calculationCandidates.push(result.candidate);
        commercialEvidence.push(...result.commercialEvidence);
      } else {
        const result = await analyzeOrder(entry.path, content);
        sources.push(result.source);
        commercialEvidence.push(...result.commercialEvidence);
      }
    } catch (reason) {
      sources.push(failedSource(entry.path, entry.kind, reason));
    }
  }
  return {
    analyzedAt,
    sources,
    positionProposals,
    calculationCandidates,
    positionMappings: [],
    commercialEvidence,
    approvedExperiences: [],
  };
}
