import {
  buildTenderReviewExport,
  getTenderReviewFilenameStem,
  tenderReviewExportToCsv,
} from "@/domain/tenderReviewExport";
import { buildTenderImportSession } from "@/domain/tenderImportSession";

describe("tender review export", () => {
  const session = buildTenderImportSession({
    sourceText: `
Projektbezeichnung: Hallenneubau Süd
LV: 10756 Stahlbauarbeiten
1.1.10 . Geländer liefern und montieren
12,000 m ......................... 180,00 2.160,00
1.1.20 . Rammschutz als Bedarfsposition
2,000 St ......................... 250,00 500,00
`,
    recipes: [
      {
        lineItemOrdinal: "1.1.10",
        materialCost: 80,
        laborHours: 1,
        laborRate: 50,
        overheadPercent: 10,
      },
    ],
    lineItemCorrections: {
      "1.1.10": { title: "Geländer, geprüft" },
    },
  });

  it("builds a versioned and reproducible review payload", () => {
    const result = buildTenderReviewExport(session, {
      exportedAt: "2026-07-13T10:00:00.000Z",
      sourceFilename: "10756.xlsx",
    });

    expect(result).toMatchObject({
      app: "Bauplan Buddy",
      type: "tender-review",
      schemaVersion: 1,
      exportedAt: "2026-07-13T10:00:00.000Z",
      sourceFilename: "10756.xlsx",
      tender: { lvNumber: "10756", projectName: "Hallenneubau Süd" },
      summary: { itemCount: 2, optionalTotal: 0, reviewRequired: true },
    });
    expect(result.items[0]).toMatchObject({
      ordinal: "1.1.10",
      title: "Geländer, geprüft",
      corrected: true,
      sourceUnitPrice: 180,
      recipe: { materialCost: 80, laborHours: 1, laborRate: 50 },
      calculation: { unitPrice: 143, totalPrice: 1716 },
    });
    expect(result.items[1].type).toBe("optional");
    expect(getTenderReviewFilenameStem(session)).toBe(
      "bauplan-buddy-lv-pruefung-10756",
    );
  });

  it("creates an Excel-friendly semicolon CSV without formula injection", () => {
    const payload = buildTenderReviewExport(session, {
      exportedAt: "2026-07-13T10:00:00.000Z",
    });
    payload.items[0].title = '=HYPERLINK("https://example.invalid")';

    const csv = tenderReviewExportToCsv(payload);

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"OZ";"Kurztext"');
    expect(csv).toContain('"1.1.10";"\'=HYPERLINK(""https://example.invalid"")"');
    expect(csv).toContain('"143,00";"1716,00"');
  });
});
