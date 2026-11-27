import * as XLSX from "@e965/xlsx";
import {
  buildExcelCalculationHandoff,
  buildExcelCalculationQuoteDraft,
  buildExcelCalculationWorkbook,
  detectExcelCalculationTemplate,
  parseExcelCalculationWorkbook,
  prepareExcelCalculation,
} from "./excelCalculationWorkflow";

describe("excelCalculationWorkflow", () => {
  it("detects calculation templates from German umlaut request text", () => {
    const request =
      "Geländer aus Edelstahl, Länge 18,5 m, Höhe 1,1 m, Oberfläche verzinkt, Anzahl Felder 6, mit Montage, Ort Halle A";

    expect(detectExcelCalculationTemplate(request)).toMatchObject({
      template: expect.objectContaining({ id: "railing" }),
    });

    const preparation = prepareExcelCalculation(request);

    expect(preparation.template?.id).toBe("railing");
    expect(preparation.values).toMatchObject({
      length: 18.5,
      height: 1.1,
      material: "Edelstahl",
      surface: "verzinkt",
      fieldCount: 6,
      installation: true,
    });
    expect(preparation.values).not.toHaveProperty("specialExecution");
    expect(preparation.missingRequiredFields).toEqual([]);
    expect(preparation.canPrepareExcelRun).toBe(true);
    expect(preparation.requiresManualReview).toBe(false);
    expect(preparation.confidence).toBe(0.53);
    expect(preparation.generatedPosition).toMatchObject({
      title: "Geländer",
      quantity: 18.5,
      unit: "m",
    });
  });

  it("detects ascii template keywords from umlaut variants", () => {
    expect(
      detectExcelCalculationTemplate(
        "Außentreppe Stahl verzinkt mit 12 Stufen, Breite 1,2 m, Montage, Standort Haus B",
      ).template?.id,
    ).toBe("stairs");
  });

  it("converts millimeter dimensions and B x T request notation to meters", () => {
    const preparation = prepareExcelCalculation(
      "Vordach B x T ca. 8.500 x 5.000 mm, Stahl S235, Oberfläche verzinkt, 1 St, mit Montage, Ort Eingang Nord",
    );

    expect(preparation.template?.id).toBe("canopy");
    expect(preparation.values).toMatchObject({
      width: 8.5,
      length: 5,
      material: "Stahl S235",
      surface: "verzinkt",
      quantity: 1,
      installation: true,
    });
    expect(preparation.missingRequiredFields).toEqual([]);
    expect(preparation.generatedPosition).toMatchObject({
      quantity: 1,
      unit: "Stk",
    });
  });

  it("converts labeled centimeter and millimeter dimensions to meters", () => {
    const preparation = prepareExcelCalculation(
      "Geländer Edelstahl, Länge 1.250 cm, H=1.100 mm, Oberfläche verzinkt, 4 Felder, mit Montage, Ort Galerie",
    );

    expect(preparation.template?.id).toBe("railing");
    expect(preparation.values).toMatchObject({
      length: 12.5,
      height: 1.1,
      fieldCount: 4,
    });
  });

  it("keeps zero or unusable dimensions as missing required fields", () => {
    const railing = prepareExcelCalculation(
      "Gelaender Edelstahl, Laenge 0 m, H=0 mm, Oberflaeche verzinkt, 0 Felder, mit Montage, Ort Galerie",
    );

    expect(railing.template?.id).toBe("railing");
    expect(railing.values).not.toHaveProperty("length");
    expect(railing.values).not.toHaveProperty("height");
    expect(railing.values).not.toHaveProperty("fieldCount");
    expect(railing.missingRequiredFields.map((field) => field.id)).toEqual(
      expect.arrayContaining(["length", "height", "fieldCount"]),
    );
    expect(railing.canPrepareExcelRun).toBe(false);
    expect(railing.requiresManualReview).toBe(false);
    expect(railing.confidence).toBeLessThanOrEqual(0.45);

    const canopy = prepareExcelCalculation(
      "Vordach B x T 0 x 5000 mm, Stahl S235, Oberflaeche verzinkt, 0 St, mit Montage, Ort Eingang",
    );

    expect(canopy.template?.id).toBe("canopy");
    expect(canopy.values).not.toHaveProperty("width");
    expect(canopy.values).not.toHaveProperty("length");
    expect(canopy.values).not.toHaveProperty("quantity");
    expect(canopy.missingRequiredFields.map((field) => field.id)).toEqual(
      expect.arrayContaining(["width", "length", "quantity"]),
    );
  });

  it("does not let empty or negative manual overrides satisfy required numbers", () => {
    const preparation = prepareExcelCalculation(
      "Gelaender Edelstahl, Laenge 12,5 m, H=1,1 m, Oberflaeche verzinkt, 4 Felder, mit Montage, Ort Galerie",
      {
        length: "",
        height: -1,
        fieldCount: 0,
      },
    );

    expect(preparation.values).not.toHaveProperty("length");
    expect(preparation.values).not.toHaveProperty("height");
    expect(preparation.values).not.toHaveProperty("fieldCount");
    expect(preparation.missingRequiredFields.map((field) => field.id)).toEqual(
      expect.arrayContaining(["length", "height", "fieldCount"]),
    );
    expect(preparation.canPrepareExcelRun).toBe(false);
    expect(preparation.confidence).toBeLessThanOrEqual(0.45);
    expect(
      preparation.excelInputMap.find((entry) => entry.fieldId === "length"),
    ).toMatchObject({ value: "-", source: "missing" });
  });

  it("marks automatic, manual and missing Excel input values by source", () => {
    const preparation = prepareExcelCalculation(
      "Gelaender Stahl S235, Laenge 12 m, Hoehe 1,1 m, verzinkt, 4 Felder, mit Montage, Ort Halle 2",
      { length: 15 },
    );

    expect(
      preparation.excelInputMap.find((entry) => entry.fieldId === "height"),
    ).toMatchObject({ value: "1.1", source: "automatic" });
    expect(
      preparation.excelInputMap.find((entry) => entry.fieldId === "length"),
    ).toMatchObject({ value: "15", source: "manual" });
    expect(
      preparation.excelInputMap.find((entry) => entry.fieldId === "specialExecution"),
    ).toMatchObject({ value: "-", source: "missing" });
  });

  it("warns about approximate dimensions and plan references", () => {
    const approximate = prepareExcelCalculation(
      "Vordach B x T ca. 8.500 x 5.000 mm, Stahl S235, Oberflaeche verzinkt, 1 St, mit Montage, Ort Eingang",
    );

    expect(approximate.values).toMatchObject({ width: 8.5, length: 5 });
    expect(approximate.warnings).toEqual([
      "Anfrage enthält Circa-Maße. Werte vor der Excel-Übergabe fachlich prüfen.",
    ]);
    expect(approximate.canPrepareExcelRun).toBe(true);
    expect(approximate.requiresManualReview).toBe(true);
    expect(approximate.confidence).toBeLessThanOrEqual(0.65);

    const planReference = prepareExcelCalculation(
      "Gelaender Edelstahl, Laenge 12,5 m, Hoehe gem. Planunterlagen, Oberflaeche verzinkt, 4 Felder, mit Montage, Ort Galerie",
    );

    expect(planReference.values).toMatchObject({ length: 12.5 });
    expect(planReference.values).not.toHaveProperty("height");
    expect(planReference.missingRequiredFields.map((field) => field.id)).toContain(
      "height",
    );
    expect(planReference.warnings).toContain(
      "Anfrage verweist auf Planunterlagen. Fehlende oder abgeleitete Maße mit Planbeleg prüfen.",
    );
    expect(planReference.canPrepareExcelRun).toBe(false);
    expect(planReference.requiresManualReview).toBe(true);
    expect(planReference.confidence).toBeLessThanOrEqual(0.45);
  });

  it("normalizes common steel grades and surface descriptions to template values", () => {
    const railing = prepareExcelCalculation(
      "Gelaender aus S235JR, Laenge 12 m, Hoehe 1,1 m, feuerverzinkt, 4 Felder, inkl. Montage, Ort Halle 2",
    );

    expect(railing.values).toMatchObject({
      material: "Stahl S235",
      surface: "verzinkt",
      installation: true,
    });

    const beam = prepareExcelCalculation(
      "Stahltraeger IPE 200 aus S355JR, Laenge 6 m, Anzahl 2, walzblank, ohne Montage, Ort Werkstatt",
    );

    expect(beam.values).toMatchObject({
      material: "S355",
      surface: "roh",
      installation: false,
    });
  });

  it("requires a manual decision when the installation scope is ambiguous", () => {
    const preparation = prepareExcelCalculation(
      "Gelaender Edelstahl, Laenge 12 m, Hoehe 1,1 m, verzinkt, 4 Felder, Montage nach Aufwand, Ort Halle 2",
    );

    expect(preparation.values).not.toHaveProperty("installation");
    expect(preparation.missingRequiredFields.map((field) => field.id)).toContain(
      "installation",
    );
    expect(preparation.warnings).toContain(
      "Montageumfang ist nicht eindeutig. Vor der Kalkulation als enthalten oder bauseits festlegen.",
    );
    expect(preparation.canPrepareExcelRun).toBe(false);
    expect(preparation.requiresManualReview).toBe(true);
    expect(preparation.confidence).toBeLessThanOrEqual(0.45);
  });

  it("extracts labelled and installation-related locations without following fields", () => {
    const labelled = prepareExcelCalculation(
      "Gelaender Edelstahl, Laenge 12 m, Hoehe 1,1 m, verzinkt, 4 Felder, mit Montage, Standort: München-Süd, Ausfuehrung laut Detail",
    );
    expect(labelled.values.location).toBe("München-Süd");

    const contextual = prepareExcelCalculation(
      "Aussentreppe aus verzinktem Stahl, 1 Stk, Breite 1,2 m, 14 Stufen, Montage in Augsburg.",
    );
    expect(contextual.values.location).toBe("Augsburg");
  });

  it("builds a versioned and populated Excel handoff from complete preparations", async () => {
    const complete = prepareExcelCalculation(
      "Geländer Edelstahl, Länge 12 m, Höhe 1,1 m, verzinkt, 4 Felder, mit Montage, Ort Halle 2",
    );
    const handoff = buildExcelCalculationHandoff(complete, {
      laborRate: 68.5,
      overheadPercent: 12,
      riskPercent: 4,
      marginPercent: 9,
    });

    expect(handoff).toMatchObject({
      schemaVersion: 2,
      templateId: "railing",
      templateName: "Geländer",
      workbookFile: "Gelaender.xlsx",
      quantityInputCell: "B5",
      calculationDefaults: {
        laborRate: 68.5,
        overheadPercent: 12,
        riskPercent: 4,
        marginPercent: 9,
      },
      requiresManualReview: false,
      generatedPosition: {
        title: "Geländer",
        quantity: 12,
        unit: "m",
      },
    });
    expect(handoff?.inputs.find((entry) => entry.fieldId === "length")).toMatchObject({
      excelCell: "B5",
      value: "12",
      typedValue: 12,
      source: "automatic",
    });
    expect(handoff?.outputs.find((entry) => entry.id === "unitPrice")).toMatchObject({
      excelCell: "F7",
    });

    const workbookData = await buildExcelCalculationWorkbook(handoff!);
    const workbook = XLSX.read(workbookData, { type: "array" });
    expect(workbook.SheetNames).toEqual(["Kalkulation", "Übersicht"]);
    expect(workbook.Sheets.Kalkulation?.B5?.v).toBe(12);
    expect(workbook.Sheets.Kalkulation?.B10?.v).toBe(true);
    expect(workbook.Sheets.Kalkulation?.E7?.v).toBe("Preis pro Meter");
    expect(workbook.Sheets.Kalkulation?.H4?.v).toBe("Materialkosten");
    expect(workbook.Sheets.Kalkulation?.I4?.v).toBe("");
    expect(workbook.Sheets.Kalkulation?.I6?.v).toBe(68.5);
    expect(workbook.Sheets.Kalkulation?.I9?.v).toBe(12);
    expect(workbook.Sheets.Kalkulation?.I10?.v).toBe(4);
    expect(workbook.Sheets.Kalkulation?.I11?.v).toBe(9);
    expect(workbook.Sheets.Kalkulation?.I12?.f).toBe(
      "ROUND(SUM(I4,I5*I6,I7,I8),2)",
    );
    expect(workbook.Sheets.Kalkulation?.F7?.f).toBe("ROUND(I16,2)");
    expect(workbook.Sheets.Kalkulation?.F8?.f).toBe("ROUND(F7*B5,2)");
    expect(workbook.Sheets["Übersicht"]?.A1?.v).toBe("Feld");

    const calculationSheet = workbook.Sheets.Kalkulation!;
    calculationSheet.F5 = { t: "n", v: 8000 };
    calculationSheet.F6 = { t: "n", v: 12000 };
    calculationSheet.F7 = { t: "n", v: 1000 };
    calculationSheet.F8 = { t: "n", v: 12000 };
    const calculatedWorkbook = XLSX.write(workbook, {
      bookType: "xlsx",
      type: "array",
    });
    await expect(
      parseExcelCalculationWorkbook(calculatedWorkbook, handoff!),
    ).resolves.toMatchObject({
      values: {
        purchaseCost: 8000,
        salesCost: 12000,
        unitPrice: 1000,
        totalPrice: 12000,
      },
      missingOutputs: [],
      warnings: [],
      isComplete: true,
    });

    const quoteDraft = buildExcelCalculationQuoteDraft(complete, {
      values: {
        purchaseCost: 8000,
        salesCost: 12000,
        unitPrice: 1000,
        totalPrice: 12000,
      },
      missingOutputs: [],
      warnings: [],
      isComplete: true,
    });
    expect(quoteDraft).toMatchObject({
      title: "Angebot Geländer",
      subtitle: "Aus geprüfter Excel-Kalkulation: Geländer",
      amount: 12000,
      lineItems: [
        {
          id: "POS-001",
          quantity: 12,
          unitPrice: 1000,
          unit: "m",
        },
      ],
    });

    calculationSheet.F8 = { t: "s", v: "13.500,00 EUR" };
    const inconsistentWorkbook = XLSX.write(workbook, {
      bookType: "xlsx",
      type: "array",
    });
    const inconsistentResult = await parseExcelCalculationWorkbook(
      inconsistentWorkbook,
      handoff!,
    );
    expect(inconsistentResult.values.totalPrice).toBe(13500);
    expect(inconsistentResult.warnings).toContain(
      "Gesamtpreis weicht von Menge × Einheitspreis ab. Excel-Formeln fachlich prüfen.",
    );
    expect(
      buildExcelCalculationQuoteDraft(complete, inconsistentResult),
    ).toBeNull();

    calculationSheet.B2 = { t: "s", v: "Treppen" };
    const wrongTemplateWorkbook = XLSX.write(workbook, {
      bookType: "xlsx",
      type: "array",
    });
    await expect(
      parseExcelCalculationWorkbook(wrongTemplateWorkbook, handoff!),
    ).resolves.toMatchObject({
      values: {},
      isComplete: false,
      warnings: ["Excel-Datei gehört nicht zur Vorlage Geländer."],
    });

    const incomplete = prepareExcelCalculation("Geländer aus Edelstahl");
    expect(buildExcelCalculationHandoff(incomplete)).toBeNull();
    expect(
      buildExcelCalculationQuoteDraft(incomplete, {
        values: {},
        missingOutputs: [],
        warnings: [],
        isComplete: false,
      }),
    ).toBeNull();
    expect(
      buildExcelCalculationQuoteDraft(complete, {
        values: {
          purchaseCost: 0,
          salesCost: 0,
          unitPrice: 0,
          totalPrice: 0,
        },
        missingOutputs: [],
        warnings: [],
        isComplete: true,
      }),
    ).toBeNull();
  });
});
