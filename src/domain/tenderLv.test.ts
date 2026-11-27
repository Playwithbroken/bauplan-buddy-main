import {
  getTenderCalculationItems,
  parseTenderLvPages,
  parseTenderLvText,
} from "@/domain/tenderLv";

const sampleLvText = `
Projekt : 10756 Laar - Logistikzentrum Borghese
LV : 460060 Stahlbauarbeiten - konstruktiv
Ordnungszahl Leistungsbeschreibung Menge ME Einheitspreis Gesamtbetrag
in EUR in EUR
1 . Stahlbau - und Schlosserarbeiten
1.1 . Überladeplatz
1.1.10 . Statischer Nachweis Überladeplatz
Prüffähiger statischer Nachweis des nachfolgend
beschriebenen Überladeplatzes.
1,000 psch .........................
1.1.20 . Überladeplatz - BxT ca . 8.500 x 5.000 mm
Freistehender Überladeplatz verzinkt,
Einbauort :
Unit 4 Achse K 2-5.2
3,000 to ......................... .........................
1.1.30 . Zulage Tränenbleche
Zulage für die Ausführung der vorgenannten Bühne zusätzlich
mit Tränenblechen.
43,000 m 2 ......................... .........................
1.2 . Geländer
1 .2.20. *** Bedarfsposition ohne GB
Steckgeländer H = ca . 1.000 mm - Länge ca . 2.000 mm
1,000 St ......................... Nur Einh .- Pr .
Summe 1.2 . Geländer .........................
`;

describe("tender LV parsing", () => {
  it('keeps physical page numbers through a blank page and a position continuation', () => {
    const result = parseTenderLvPages([
      { pageNumber: 1, text: 'Projekt : 10756 Werkhalle' },
      { pageNumber: 2, text: '' },
      { pageNumber: 3, text: '1.1.10 . Geländer\nStahl S235, RAL 7016\nSeite 3 von 5' },
      { pageNumber: 4, text: 'Projekt : 10756 Werkhalle\nMontage nach Zeichnung\n12,000 m .................\n1.1.20 . Handlauf\n3,000 m .................' },
      { pageNumber: 5, text: 'Blatt 5 / 5' },
    ]);
    expect(result.document.items).toMatchObject([
      { ordinal: '1.1.10', pdfPages: { start: 3, end: 4 }, quantity: 12, description: 'Stahl S235, RAL 7016\nMontage nach Zeichnung' },
      { ordinal: '1.1.20', pdfPages: { start: 4, end: 4 }, quantity: 3, description: '' },
    ]);
    expect(parseTenderLvText(sampleLvText).document.items[0].pdfPages).toBeUndefined();
  });

  it("extracts project metadata, sections and LV positions", () => {
    const result = parseTenderLvText(sampleLvText);

    expect(result.warnings).toEqual([]);
    expect(result.document).toMatchObject({
      projectNumber: "10756",
      projectName: "Laar - Logistikzentrum Borghese",
      lvNumber: "460060",
      lvName: "Stahlbauarbeiten - konstruktiv",
    });
    expect(result.document.sections).toEqual([
      { ordinal: "1", title: "Stahlbau - und Schlosserarbeiten" },
      { ordinal: "1.1", title: "Überladeplatz" },
      { ordinal: "1.2", title: "Geländer" },
    ]);
    expect(result.document.items.map((item) => item.ordinal)).toEqual([
      "1.1.10",
      "1.1.20",
      "1.1.30",
      "1.2.20",
    ]);
  });

  it("keeps long text with the matching position across page-like text blocks", () => {
    const result = parseTenderLvText(sampleLvText);
    const platform = result.document.items.find(
      (item) => item.ordinal === "1.1.20",
    );

    expect(platform).toMatchObject({
      title: "Überladeplatz - BxT ca . 8.500 x 5.000 mm",
      quantity: 3,
      unit: "to",
      type: "normal",
      confidence: "high",
    });
    expect(platform?.description).toContain("Freistehender Überladeplatz");
    expect(platform?.description).toContain("Unit 4 Achse K 2-5.2");
  });

  it("marks optional positions and excludes them from calculation items", () => {
    const result = parseTenderLvText(sampleLvText);
    const optional = result.document.items.find(
      (item) => item.ordinal === "1.2.20",
    );

    expect(optional).toMatchObject({
      type: "optional",
      quantity: 1,
      unit: "st",
    });
    expect(getTenderCalculationItems(result.document).map((item) => item.ordinal)).toEqual([
      "1.1.10",
      "1.1.20",
      "1.1.30",
    ]);
  });

  it("extracts source unit and total prices when they are present", () => {
    const result = parseTenderLvText(`
      Projekt : 10756 Laar - Logistikzentrum Borghese
      LV : 460060 Stahlbauarbeiten - konstruktiv
      1.1 . Überladeplatz
      1.1.20 . Überladeplatz - BxT ca. 8.500 x 5.000 mm
      3,000 to 2.199,12 6.597,36
      1.1.30 . Zulage Tränenbleche
      43,000 m 2 ......................... 1.234,50 53.083,50
    `);

    expect(result.document.items[0]).toMatchObject({
      ordinal: "1.1.20",
      quantity: 3,
      unit: "to",
      unitPrice: 2199.12,
      totalPrice: 6597.36,
    });
    expect(result.document.items[1]).toMatchObject({
      ordinal: "1.1.30",
      quantity: 43,
      unit: "m2",
      unitPrice: 1234.5,
      totalPrice: 53083.5,
    });
  });

  it("does not create source prices from LV placeholders", () => {
    const result = parseTenderLvText(sampleLvText);
    const platform = result.document.items.find(
      (item) => item.ordinal === "1.1.20",
    );

    expect(platform).toMatchObject({
      unitPrice: null,
      totalPrice: null,
    });
  });

  it("warns when a position quantity is missing instead of guessing", () => {
    const result = parseTenderLvText(`
      Projekt : 10756 Laar - Logistikzentrum Borghese
      LV : 460060 Stahlbauarbeiten - konstruktiv
      1.1 . Überladeplatz
      1.1.50 . Fehlende Mengenzeile
      Text ohne Mengenzeile
    `);

    expect(result.document.items).toHaveLength(1);
    expect(result.document.items[0]).toMatchObject({
      ordinal: "1.1.50",
      quantity: null,
      confidence: "low",
      warnings: ["Menge wurde nicht sicher erkannt."],
    });
    expect(getTenderCalculationItems(result.document)).toEqual([]);
  });
});
