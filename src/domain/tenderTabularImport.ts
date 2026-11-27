import {
  getTenderTabularProfile,
  listTenderTabularProfiles,
  normalizeTenderTabularHeader,
} from "@/domain/tenderTabularProfiles";
import type {
  TenderTabularColumnKey,
  TenderTabularProfile,
  TenderTabularProfileSelection,
} from "@/domain/tenderTabularProfiles";

export type TenderTabularExtractionResult = {
  text: string;
  itemCount: number;
  sheetName?: string;
  profileId?: TenderTabularProfile["id"];
  profileName?: string;
  warnings: string[];
};

type CellValue = string | number | boolean | null | undefined;

function cellText(value: CellValue) {
  return value === null || value === undefined ? "" : String(value).trim();
}

function getColumnMap(row: CellValue[], profile: TenderTabularProfile) {
  const normalized = row.map(normalizeTenderTabularHeader);
  return Object.fromEntries(
    Object.entries(profile.headerAliases).flatMap(([key, aliases]) => {
      const index = normalized.findIndex((header) => aliases.includes(header));
      return index >= 0 ? [[key, index]] : [];
    }),
  ) as Partial<Record<TenderTabularColumnKey, number>>;
}

function findHeaderRow(
  rows: CellValue[][],
  profileSelection: TenderTabularProfileSelection,
  customProfiles: unknown[],
) {
  const selectedProfile = getTenderTabularProfile(
    profileSelection,
    customProfiles,
  );
  const profiles = selectedProfile
    ? [selectedProfile]
    : listTenderTabularProfiles(customProfiles);
  let bestMatch: {
    index: number;
    columns: Partial<Record<TenderTabularColumnKey, number>>;
    profile: TenderTabularProfile;
    score: number;
  } | null = null;
  for (let index = 0; index < Math.min(rows.length, 20); index += 1) {
    for (const profile of profiles) {
      const columns = getColumnMap(rows[index] ?? [], profile);
      if (
        columns.ordinal !== undefined &&
        (columns.title !== undefined || columns.quantity !== undefined)
      ) {
        const score = Object.keys(columns).length;
        if (!bestMatch || score > bestMatch.score) {
          bestMatch = { index, columns, profile, score };
        }
      }
    }
  }
  return bestMatch;
}

function parseNumber(value: CellValue) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const raw = cellText(value).replace(/\s/g, "");
  if (!raw) return null;
  const normalized = raw.includes(",")
    ? raw.replace(/\./g, "").replace(",", ".")
    : raw;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatNumber(value: number, decimals: number) {
  return value.toLocaleString("de-DE", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: decimals === 2,
  });
}

function normalizeOrdinal(value: string, rowNumber: number) {
  const cleaned = value.replace(/\s+/g, "").replace(/\.+$/, "");
  const parts = cleaned.split(".").filter(Boolean);
  while (parts.length < 3) parts.unshift("0");
  return parts.join(".") || `0.0.${rowNumber}`;
}

function isOptionalPosition(value: string, title: string) {
  return /bedarf|optional|eventual|alternativ/i.test(`${value} ${title}`);
}

export function extractTenderTextFromTabularRows(
  rows: CellValue[][],
  options: {
    profileId?: TenderTabularProfileSelection;
    customProfiles?: unknown[];
  } = {},
): TenderTabularExtractionResult {
  const profileId = options.profileId ?? "auto";
  const customProfiles = options.customProfiles ?? [];
  const header = findHeaderRow(rows, profileId, customProfiles);
  if (!header) {
    const selectedProfile = getTenderTabularProfile(profileId, customProfiles);
    return {
      text: "",
      itemCount: 0,
      warnings: [
        selectedProfile
          ? `Keine passende LV-Kopfzeile für das Profil ${selectedProfile.name} gefunden. Erforderlich sind OZ sowie Kurztext oder Menge.`
          : "Keine passende LV-Kopfzeile gefunden. Erforderlich sind OZ sowie Kurztext oder Menge.",
      ],
    };
  }

  const lines: string[] = [];
  const warnings: string[] = [];
  let itemCount = 0;
  rows.slice(header.index + 1).forEach((row, offset) => {
    const value = (key: TenderTabularColumnKey) => {
      const index = header.columns[key];
      return index === undefined ? "" : cellText(row[index]);
    };
    const sourceOrdinal = value("ordinal");
    const title = value("title");
    const quantity = parseNumber(
      header.columns.quantity === undefined ? undefined : row[header.columns.quantity],
    );
    if (!sourceOrdinal && !title && quantity === null) return;

    itemCount += 1;
    const ordinal = normalizeOrdinal(sourceOrdinal, itemCount);
    if (!sourceOrdinal) {
      warnings.push(`Tabellenzeile ${header.index + offset + 2}: OZ fehlt.`);
    } else if (sourceOrdinal.split(".").filter(Boolean).length < 3) {
      warnings.push(`${sourceOrdinal}: OZ wurde für den Prüfflow ergänzt.`);
    }
    const safeTitle = title || `Tabellenposition ${sourceOrdinal || itemCount}`;
    const optional = isOptionalPosition(value("type"), safeTitle);
    const unit = value("unit") || "St";
    const unitPrice = parseNumber(
      header.columns.unitPrice === undefined ? undefined : row[header.columns.unitPrice],
    );
    const totalPrice = parseNumber(
      header.columns.totalPrice === undefined ? undefined : row[header.columns.totalPrice],
    );

    lines.push(`${ordinal} . ${optional ? "Bedarfsposition " : ""}${safeTitle}`);
    if (value("description")) lines.push(value("description"));
    if (optional) lines.push("Nur Einh .- Pr .");
    if (quantity !== null) {
      lines.push(
        `................ ${formatNumber(quantity, 3)} ${unit}${unitPrice !== null ? ` ${formatNumber(unitPrice, 2)}` : ""}${totalPrice !== null ? ` ${formatNumber(totalPrice, 2)}` : ""}`,
      );
    } else {
      warnings.push(`${sourceOrdinal || ordinal}: Menge fehlt oder ist ungültig.`);
    }
  });

  if (!itemCount) {
    warnings.push("In der Tabelle wurden keine LV-Positionen gefunden.");
  }
  return {
    text: lines.join("\n"),
    itemCount,
    profileId: header.profile.id,
    profileName: header.profile.name,
    warnings,
  };
}

export async function extractTenderTextFromTabularFile(
  file: File,
  options: {
    profileId?: TenderTabularProfileSelection;
    customProfiles?: unknown[];
  } = {},
): Promise<TenderTabularExtractionResult> {
  const XLSX = await import("@e965/xlsx");
  const lowerName = file.name.toLocaleLowerCase("de-DE");
  const workbook = lowerName.endsWith(".csv")
    ? XLSX.read(await file.text(), { type: "string" })
    : XLSX.read(await file.arrayBuffer(), { type: "array" });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    return {
      text: "",
      itemCount: 0,
      warnings: ["Die Tabellen-Datei enthält kein Arbeitsblatt."],
    };
  }
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<CellValue[]>(sheet, {
    header: 1,
    raw: true,
    defval: "",
  });
  return {
    ...extractTenderTextFromTabularRows(rows, options),
    sheetName,
  };
}
