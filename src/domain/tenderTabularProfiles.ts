export type TenderTabularColumnKey =
  | "ordinal"
  | "title"
  | "description"
  | "quantity"
  | "unit"
  | "unitPrice"
  | "totalPrice"
  | "type";

export interface TenderTabularProfile {
  id: string;
  name: string;
  customer?: string;
  headerAliases: Record<TenderTabularColumnKey, readonly string[]>;
}

export const TENDER_TABULAR_PROFILES: readonly TenderTabularProfile[] = [
  {
    id: "standard",
    name: "Standard-LV",
    headerAliases: {
      ordinal: ["oz", "ordnungszahl", "positionsnummer", "posnr", "positionnr"],
      title: [
        "kurztext",
        "leistungsbeschreibung",
        "beschreibung",
        "positionstext",
        "bezeichnung",
      ],
      description: ["langtext", "detailtext", "ausfuehrungstext", "zusatztext"],
      quantity: ["menge", "qty", "anzahl"],
      unit: ["einheit", "me", "mengeneinheit", "mengeneinheitme"],
      unitPrice: ["ep", "einheitspreis", "einzelpreis", "preisjeeinheit"],
      totalPrice: ["gb", "gesamtbetrag", "gesamtpreis", "positionssumme"],
      type: ["positionsart", "positionstyp", "typ"],
    },
  },
  {
    id: "goldbeck",
    name: "Goldbeck-Tabellen-LV",
    customer: "Goldbeck",
    headerAliases: {
      ordinal: ["oz", "oznummer", "positionsnr", "posnr", "position"],
      title: ["kurztext", "kurzbeschreibung", "leistung", "leistungstext"],
      description: ["langtext", "langbeschreibung", "volltext", "beschreibunglang"],
      quantity: ["ausschreibungsmenge", "lvmenge", "sollmenge", "menge"],
      unit: ["me", "mengeneinheit", "einheit"],
      unitPrice: ["angebotsep", "einheitspreis", "ep"],
      totalPrice: ["angebotsgb", "gesamtbetrag", "gb", "gp"],
      type: ["positionsart", "posart", "kennzeichen"],
    },
  },
  {
    id: "mbn",
    name: "MBN-Tabellen-LV",
    customer: "MBN",
    headerAliases: {
      ordinal: ["posnr", "positionsnr", "lfdnr", "oz", "position"],
      title: ["leistungkurz", "kurztext", "kurzbeschreibung", "leistung"],
      description: ["leistunglang", "langtext", "langbeschreibung", "beschreibung"],
      quantity: [
        "mengegesamt",
        "mengengesamt",
        "ausschreibungsmenge",
        "menge",
        "anzahl",
      ],
      unit: ["einh", "me", "einheit", "mengeneinheit"],
      unitPrice: ["eurep", "ep", "einheitspreis"],
      totalPrice: ["eurgb", "gb", "gp", "gesamtpreis"],
      type: ["posart", "positionsart", "bedarfskennzeichen", "typ"],
    },
  },
] as const;

export type TenderTabularProfileSelection = string;

export function normalizeTenderTabularHeader(value: unknown) {
  return typeof value === "string"
    ? value
        .trim()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLocaleLowerCase("de-DE")
        .replace(/[^a-z0-9]/g, "")
        .slice(0, 80)
    : "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeAliasList(value: unknown) {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .slice(0, 20)
        .map(normalizeTenderTabularHeader)
        .filter(Boolean),
    ),
  );
}

export function createTenderTabularProfile(input: {
  name: string;
  customer?: string;
  headerAliases: Partial<Record<TenderTabularColumnKey, string[]>>;
}): TenderTabularProfile | null {
  const name = input.name.trim().slice(0, 80);
  if (!name) return null;
  const headerAliases = Object.fromEntries(
    (
      [
        "ordinal",
        "title",
        "description",
        "quantity",
        "unit",
        "unitPrice",
        "totalPrice",
        "type",
      ] satisfies TenderTabularColumnKey[]
    ).map((key) => [key, normalizeAliasList(input.headerAliases[key])]),
  ) as Record<TenderTabularColumnKey, string[]>;
  if (
    !headerAliases.ordinal.length ||
    (!headerAliases.title.length && !headerAliases.quantity.length)
  ) {
    return null;
  }
  const slug = normalizeTenderTabularHeader(name).slice(0, 60) || "profil";
  return {
    id: `custom-${slug}`,
    name,
    customer: input.customer?.trim().slice(0, 80) || undefined,
    headerAliases,
  };
}

export function normalizeTenderTabularProfile(value: unknown) {
  if (!isRecord(value) || !isRecord(value.headerAliases)) return null;
  const profile = createTenderTabularProfile({
    name: typeof value.name === "string" ? value.name : "",
    customer: typeof value.customer === "string" ? value.customer : undefined,
    headerAliases: value.headerAliases as Partial<
      Record<TenderTabularColumnKey, string[]>
    >,
  });
  if (!profile) return null;
  const id =
    typeof value.id === "string"
      ? value.id
          .trim()
          .toLocaleLowerCase("de-DE")
          .replace(/[^a-z0-9-]/g, "-")
          .replace(/-+/g, "-")
          .slice(0, 80)
      : "";
  return id.startsWith("custom-") && id.length > "custom-".length
    ? { ...profile, id }
    : profile;
}

export function listTenderTabularProfiles(records: unknown[]) {
  const normalized = records
    .map(normalizeTenderTabularProfile)
    .filter((profile): profile is TenderTabularProfile => profile !== null);
  const custom = Array.from(
    new Map(normalized.map((profile) => [profile.id, profile])).values(),
  );
  return [
    ...TENDER_TABULAR_PROFILES,
    ...custom.filter(
      (profile) =>
        !TENDER_TABULAR_PROFILES.some((builtIn) => builtIn.id === profile.id),
    ),
  ];
}

export function getTenderTabularProfile(
  id: TenderTabularProfileSelection,
  customProfiles: unknown[] = [],
) {
  return id === "auto"
    ? undefined
    : listTenderTabularProfiles(customProfiles).find((profile) => profile.id === id);
}
