import { extractTenderTextFromTabularRows } from "@/domain/tenderTabularImport";
import { parseTenderLvText } from "@/domain/tenderLv";
import {
  createTenderTabularProfile,
  listTenderTabularProfiles,
  normalizeTenderTabularProfile,
} from "@/domain/tenderTabularProfiles";

describe("tabular tender import", () => {
  it("maps German LV columns into the existing reviewed LV flow", () => {
    const extracted = extractTenderTextFromTabularRows([
      ["OZ", "Kurztext", "Langtext", "Menge", "ME", "EP", "GB", "Positionsart"],
      [
        "1.1.10",
        "Stahlbau Überladeplatz",
        "Ausführung verzinkt",
        3,
        "to",
        2199.12,
        6597.36,
        "Normal",
      ],
      ["1.1.20", "Steckgeländer", "", "1,000", "St", "450,00", "", "Bedarf"],
    ]);
    const parsed = parseTenderLvText(extracted.text);

    expect(extracted).toMatchObject({
      itemCount: 2,
      profileId: "standard",
      profileName: "Standard-LV",
      warnings: [],
    });
    expect(parsed.document.items[0]).toMatchObject({
      ordinal: "1.1.10",
      title: "Stahlbau Überladeplatz",
      description: "Ausführung verzinkt",
      quantity: 3,
      unit: "to",
      unitPrice: 2199.12,
      totalPrice: 6597.36,
      type: "normal",
    });
    expect(parsed.document.items[1]).toMatchObject({
      ordinal: "1.1.20",
      title: "Bedarfsposition Steckgeländer",
      quantity: 1,
      unit: "st",
      unitPrice: 450,
      type: "optional",
    });
  });

  it("detects a controlled Goldbeck column profile", () => {
    const extracted = extractTenderTextFromTabularRows([
      [
        "OZ-Nummer",
        "Kurzbeschreibung",
        "Langbeschreibung",
        "Ausschreibungsmenge",
        "ME",
        "Angebots-EP",
        "Angebots-GB",
        "Pos.-Art",
      ],
      [
        "3.2.10",
        "Rammschutz Stahl",
        "Liefern und montieren",
        8,
        "St",
        350,
        2800,
        "Normal",
      ],
    ]);
    const parsed = parseTenderLvText(extracted.text);

    expect(extracted).toMatchObject({
      itemCount: 1,
      profileId: "goldbeck",
      profileName: "Goldbeck-Tabellen-LV",
      warnings: [],
    });
    expect(parsed.document.items[0]).toMatchObject({
      ordinal: "3.2.10",
      title: "Rammschutz Stahl",
      quantity: 8,
      unit: "st",
      unitPrice: 350,
      totalPrice: 2800,
    });
  });

  it("uses an explicitly selected MBN profile and rejects profile mismatches", () => {
    const rows = [
      ["Lfd.-Nr.", "Leistung kurz", "Menge gesamt", "Einh.", "EUR/EP"],
      ["2.4.30", "Stahltreppe", "2,000", "St", "1.250,00"],
    ];

    expect(
      extractTenderTextFromTabularRows(rows, { profileId: "mbn" }),
    ).toMatchObject({
      itemCount: 1,
      profileId: "mbn",
      profileName: "MBN-Tabellen-LV",
      warnings: [],
    });
    expect(
      extractTenderTextFromTabularRows(rows, { profileId: "goldbeck" }),
    ).toEqual({
      text: "",
      itemCount: 0,
      warnings: [
        "Keine passende LV-Kopfzeile für das Profil Goldbeck-Tabellen-LV gefunden. Erforderlich sind OZ sowie Kurztext oder Menge.",
      ],
    });
  });

  it("rejects tables without a controlled LV header mapping", () => {
    expect(
      extractTenderTextFromTabularRows([
        ["Artikel", "Farbe"],
        ["A-1", "blau"],
      ]),
    ).toEqual({
      text: "",
      itemCount: 0,
      warnings: [
        "Keine passende LV-Kopfzeile gefunden. Erforderlich sind OZ sowie Kurztext oder Menge.",
      ],
    });
  });

  it("creates, normalizes and applies a reusable custom profile", () => {
    const profile = createTenderTabularProfile({
      name: "Generalunternehmer Nord",
      customer: "GU Nord",
      headerAliases: {
        ordinal: ["Positions-Code"],
        title: ["Leistung kompakt"],
        description: ["Technischer Text"],
        quantity: ["Vordersatz"],
        unit: ["Abrechnungseinheit"],
        unitPrice: ["Bieter-Einheitspreis"],
      },
    });
    expect(profile).toMatchObject({
      id: "custom-generalunternehmernord",
      customer: "GU Nord",
      headerAliases: {
        ordinal: ["positionscode"],
        title: ["leistungkompakt"],
        quantity: ["vordersatz"],
      },
    });
    const extracted = extractTenderTextFromTabularRows(
      [
        [
          "Positions-Code",
          "Leistung kompakt",
          "Technischer Text",
          "Vordersatz",
          "Abrechnungseinheit",
          "Bieter-Einheitspreis",
        ],
        ["7.1.10", "Stahltür", "T30, verzinkt", 4, "St", 950],
      ],
      { profileId: profile!.id, customProfiles: [profile] },
    );

    expect(extracted).toMatchObject({
      itemCount: 1,
      profileId: "custom-generalunternehmernord",
      profileName: "Generalunternehmer Nord",
      warnings: [],
    });
    expect(parseTenderLvText(extracted.text).document.items[0]).toMatchObject({
      ordinal: "7.1.10",
      title: "Stahltür",
      quantity: 4,
      unitPrice: 950,
    });
    expect(
      listTenderTabularProfiles([profile, profile, { broken: true }]),
    ).toHaveLength(4);
    expect(normalizeTenderTabularProfile(profile)).toEqual(profile);
  });

  it("rejects incomplete custom profiles", () => {
    expect(
      createTenderTabularProfile({
        name: "Ohne OZ",
        headerAliases: { title: ["Text"], quantity: ["Menge"] },
      }),
    ).toBeNull();
    expect(
      createTenderTabularProfile({
        name: "Ohne Inhalt",
        headerAliases: { ordinal: ["Pos"] },
      }),
    ).toBeNull();
  });
});
