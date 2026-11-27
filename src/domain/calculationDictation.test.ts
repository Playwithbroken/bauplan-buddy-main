import type { CommercialWageGroupRecord } from "@/services/api/calculationCatalogApi";
import {
  calculationPositionFromDictation,
  calculationPositionFromTenderDictation,
  matchDictationToTender,
  parseCalculationDictation,
} from "./calculationDictation";
import { parseCustomerTenderInput } from "./calculationTenderImport";

const monteurGroup: CommercialWageGroupRecord = {
  id: "wg-1",
  code: "LG-MON",
  name: "Monteur",
  category: "MONTAGE",
  hourlyCostRate: "48.00",
  overheadPercent: "10",
  hourlySellRate: "72.00",
  effectiveHourlyCostRate: "52.80",
  marginPerHour: "19.20",
  marginPercent: "36.36",
  validFrom: null,
  validTo: null,
  sourceNote: null,
  active: true,
  version: 1,
  updatedAt: "2026-11-12T00:00:00.000Z",
};

describe("calculationDictation", () => {
  it("parses German spoken quantities, labor hours, project and LV ordinal without inventing prices", () => {
    const parsed = parseCalculationDictation(
      "Projekt Müller, sechs Monteurstunden und zehn Meter aus LV-Position 03.02",
      { wageGroups: [monteurGroup] },
    );

    expect(parsed.projectHint).toBe("Müller");
    expect(parsed.ordinalHint).toBe("03.02");
    expect(parsed.laborHours).toBe("6");
    expect(parsed.quantity).toBe("10");
    expect(parsed.unit).toBe("m");
    expect(parsed.matchedWageGroup?.code).toBe("LG-MON");
    expect(parsed.readyToAdopt).toBe(true);

    const position = calculationPositionFromDictation(parsed, "4");
    expect(position).not.toBeNull();
    expect(position?.quantity).toBe("10");
    expect(position?.unit).toBe("m");
    expect(position?.costs.laborHours).toBe("0,6");
    expect(position?.laborRate).toBe("52.80");
    expect(position?.costs.explicitUnitPrice).toBe("");
  });

  it("flags missing quantity and unit as open questions instead of guessing", () => {
    const parsed = parseCalculationDictation("Geländer nachbessern");
    expect(parsed.quantity).toBeNull();
    expect(parsed.unit).toBeNull();
    expect(parsed.readyToAdopt).toBe(false);
    expect(parsed.openQuestions.length).toBeGreaterThan(0);
    expect(calculationPositionFromDictation(parsed, "5")).toBeNull();
  });

  it("keeps an LV ordinal apart from quantity and keeps square metres distinct from metres", () => {
    expect(parseCalculationDictation("LV-Position 03.02 Meter")).toMatchObject({ ordinalHint: "03.02", quantity: null, unit: null });
    expect(parseCalculationDictation("2 m² aus Position 3.2")).toMatchObject({ ordinalHint: "3.2", quantity: "2", unit: "m2" });
    expect(parseCalculationDictation("zwei Meter und drei Meter aus Position 3.2")).toMatchObject({ quantityAmbiguous: true, readyToAdopt: false });
    expect(parseCalculationDictation("2 m aus Position 3.2 und Position 3.3")).toMatchObject({ ordinalAmbiguous: true, readyToAdopt: false });
    expect(parseCalculationDictation("2 m aus Positionen 3.2 und 3.3")).toMatchObject({ ordinalAmbiguous: true, readyToAdopt: false });
    expect(parseCalculationDictation("null Euro, minus zwei Meter aus Position 3.2")).toMatchObject({ quantityAmbiguous: true, readyToAdopt: false });
    expect(parseCalculationDictation("zwei Komma acht Meter aus Position 3.2")).toMatchObject({ quantityAmbiguous: true, readyToAdopt: false });
    expect(parseCalculationDictation("2 Monteurstunden, 6 Helferstunden für Position 3.2")).toMatchObject({ laborAmbiguous: true, readyToAdopt: false });
  });

  it("uses the LV quantity when none was dictated and requires confirmation for an optional item", async () => {
    const review = await parseCustomerTenderInput({ text: "0.03.02 . Bedarfsposition Geländer\nRAL 7016\n4,000 m ........................." });
    const parsed = parseCalculationDictation("LV-Position 03 Punkt 02, zwei Monteurstunden", { wageGroups: [monteurGroup] });
    const result = matchDictationToTender(parsed, review);
    if (!result || !("match" in result)) throw new Error("Expected a single LV position");
    expect(calculationPositionFromTenderDictation(parsed, result.match, "1", false)).toBeNull();
    expect(calculationPositionFromTenderDictation(parsed, result.match, "1", true)).toMatchObject({
      description: "RAL 7016", quantity: "4", unit: "m", laborRate: "52.80", costs: { laborHours: "0,5", explicitUnitPrice: "" },
    });
  });

  it('takes the PDF location from the matched LV item rather than the transcript', async () => {
    const review = await parseCustomerTenderInput({ text: '0.03.02 . Geländer\nRAL 7016\n4,000 m .................' });
    const parsed = parseCalculationDictation('LV-Position 03.02, zwei Monteurstunden, Seite 99');
    const document = { ...review.document, items: [{ ...review.document.items[0], pdfPages: { start: 3, end: 4 } }] };
    const lookup = matchDictationToTender(parsed, { ...review, document, extractionMethod: 'pdf', sourceLabel: 'Ausschreibung.pdf' });
    if (!lookup || !('match' in lookup)) throw new Error('Expected the identified position');
    expect(calculationPositionFromTenderDictation(parsed, lookup.match, '1', false)?.tenderOrigin?.pdfPages).toEqual({ start: 3, end: 4 });
    document.items[0] = { ...document.items[0], pdfOcr: true };
    expect(matchDictationToTender(parsed, { ...review, document, extractionMethod: 'pdf' })).toMatchObject({
      blocked: true, message: expect.stringContaining('aus einem Scan'),
    });
  });

  it("keeps three decimal places from turning metre quantities or hours into thousands", () => {
    const quantity = calculationPositionFromDictation(parseCalculationDictation('1,234 m Geländer'), '1');
    expect(quantity?.quantity).toBe('1,234');
    const time = calculationPositionFromDictation(parseCalculationDictation('eine Stunde für acht Meter'), '2');
    expect(time?.costs.laborHours).toBe('0,125');
  });

  it("blocks duplicate positions and does not search for partial ordinals or uncertain scans", async () => {
    const review = await parseCustomerTenderInput({ text: "0.03.02 . Geländer\n4,000 m ........\n00.03.02 . Treppe\n4,000 m ........" });
    const parsed = parseCalculationDictation("vier Meter aus Position 03.02");
    expect(matchDictationToTender(parsed, review)).toMatchObject({ blocked: true, message: expect.stringContaining("mehrfach") });
    expect(matchDictationToTender(parseCalculationDictation("vier Meter aus Position 2.03.02"), review)).toMatchObject({ blocked: true, message: expect.stringContaining("nicht gefunden") });
    const uncertain = { ...review, requiresOcrOrManualCheck: true, document: { ...review.document, items: review.document.items.slice(0, 1) } };
    expect(matchDictationToTender(parsed, uncertain)).toMatchObject({ blocked: true, message: expect.stringContaining("gesperrt") });
  });
});
