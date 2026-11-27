import type { CommercialServiceRecipeRecord } from "@/services/api/calculationCatalogApi";
import {
  calculationPositionFromTenderItem,
  applyTenderPdfOcr,
  filterCustomerTenderItems,
  matchTenderItemToServiceRecipes,
  formatTenderOcrPages,
  parseCustomerTenderInput,
  parseTenderOcrPages,
  tenderPositionOrigin,
} from "./calculationTenderImport";
import { parseCalculationInputNumber } from './tenderAutomaticCalculation';
import { alreadyAdoptedTenderPositions, tenderTextFingerprint, trackTenderPositions } from './tenderPositionTracking';

const sampleRecipe = (overrides: Partial<CommercialServiceRecipeRecord> = {}): CommercialServiceRecipeRecord => ({
  id: "rec-1",
  code: "REZ-001",
  name: "Stahltreppe feuerverzinkt montieren",
  description: "Stahltreppe inklusive Montage",
  unit: "Stk",
  taxRate: "19",
  overheadPercent: "10",
  riskPercent: "5",
  marginPercent: "15",
  referenceQuantity: "1",
  fixedSetupCost: "0",
  active: true,
  version: 1,
  items: [],
  unitSummary: {
    referenceQuantity: "1",
    materialCostPerUnit: "420.00",
    laborCostPerUnit: "180.00",
    equipmentCostPerUnit: "40.00",
    subcontractorCostPerUnit: "0.00",
    fixedSetupCost: "0.00",
    directCostPerUnit: "640.00",
    overheadAmount: "64.00",
    riskAmount: "35.20",
    totalCostPerUnit: "739.20",
    marginAmount: "110.88",
    netSellPerUnit: "850.08",
    totalSellAmount: "850.08",
  },
  ...overrides,
});

describe("calculationTenderImport", () => {
  it("parses pasted customer LV text with normal and optional items", async () => {
    const lvText = [
      "1.1.10 . Stahltreppe feuerverzinkt liefern und montieren",
      "2,000 St .........................",
      "1.1.20 . *** Bedarfsposition ohne GB",
      "Geländer Zusatz nach Aufmaß",
      "5,000 m ......................... Nur Einh.-Pr.",
    ].join("\n");

    const result = await parseCustomerTenderInput({ text: lvText });
    expect(result.extractionMethod).toBe("text");
    expect(result.document.items).toHaveLength(2);
    expect(result.document.items[0].ordinal).toBe("1.1.10");
    expect(result.document.items[0].type).toBe("normal");
    expect(result.document.items[0].quantity).toBe(2);
    expect(result.document.items[1].type).toBe("optional");
  });

  it("filters LV items by OZ, text, unit and type", async () => {
    const lvText = [
      "1.1.10 . Stahltreppe feuerverzinkt",
      "2,000 St .........................",
      "1.1.20 . *** Bedarfsposition ohne GB",
      "Geländer",
      "5,000 m ......................... Nur Einh.-Pr.",
    ].join("\n");
    const { document } = await parseCustomerTenderInput({ text: lvText });

    expect(filterCustomerTenderItems(document.items, "1.1.20", "all")).toHaveLength(1);
    expect(filterCustomerTenderItems(document.items, "", "normal")).toHaveLength(1);
    expect(filterCustomerTenderItems(document.items, "Geländer", "optional")).toHaveLength(1);
  });

  it("matches company service recipes and flags unit mismatches", async () => {
    const lvText = ["1.1.10 . Stahltreppe feuerverzinkt montieren", "10,000 m ........................."].join("\n");
    const { document } = await parseCustomerTenderInput({ text: lvText });
    const item = document.items[0];

    const matches = matchTenderItemToServiceRecipes(item, [
      sampleRecipe({ unit: "Stk" }),
      sampleRecipe({ id: "rec-2", code: "REZ-002", name: "Betonfundament", description: "Stahlbeton Fundament", unit: "m3", active: true }),
    ]);

    expect(matches).toHaveLength(1);
    expect(matches[0].recipe.code).toBe("REZ-001");
    expect(matches[0].unitMismatch).toBe(true);
    expect(matches[0].differenceHints[0]).toContain("Einheit abweichend");
  });

  it("blocks unconfirmed optional items and converts confirmed/normal items with recipe costs", async () => {
    const lvText = [
      "1.1.10 . Stahltreppe feuerverzinkt",
      "2,000 St .........................",
      "1.1.20 . *** Bedarfsposition ohne GB",
      "Zusatzlauf",
      "3,000 m ......................... Nur Einh.-Pr.",
    ].join("\n");
    const { document } = await parseCustomerTenderInput({ text: lvText });

    expect(calculationPositionFromTenderItem(document.items[1], "1")).toBeNull();

    const confirmedOptional = calculationPositionFromTenderItem(document.items[1], "2", {
      confirmOptional: true,
    });
    expect(confirmedOptional?.title).toContain("[Bedarfsposition]");
    expect(confirmedOptional?.quantity).toBe("3");

    const fromRecipe = calculationPositionFromTenderItem(document.items[0], "3", {
      recipe: sampleRecipe(),
    });
    expect(fromRecipe?.title).toBe("1.1.10 · Stahltreppe feuerverzinkt");
    expect(fromRecipe?.quantity).toBe("2");
    expect(fromRecipe?.costs.explicitUnitPrice).toBe("850.08");
  });

  it('passes LV quantities with three decimals into calculation at their true scale', async () => {
    const { document } = await parseCustomerTenderInput({ text: '1.1.10 . Geländer\n1,234 m ................' });
    const position = calculationPositionFromTenderItem(document.items[0], '1');
    expect(position?.quantity).toBe('1,234');
    expect(parseCalculationInputNumber(position!.quantity)).toBe(1.234);
  });

  it('reads physical page selections and rejects invalid or partially entered ranges', () => {
    expect(parseTenderOcrPages(' 7, 2–4, 3 ', 12)).toEqual([2, 3, 4, 7]);
    expect(formatTenderOcrPages([2, 3, 4, 7])).toBe('2-4, 7');
    for (const value of ['0', '2-1', '2-13', '2,', '1.2', '9999999999999999']) expect(parseTenderOcrPages(value, 12)).toEqual([]);
  });

  it('distinguishes repeated ordinals and keeps the same position tracked after an OCR page extension', async () => {
    const text = '1.1.10 . Geländer\n4,000 m .................\n1.1.10 . Handlauf\n2,000 m .................';
    const { document } = await parseCustomerTenderInput({ text });
    const items = document.items.map(item => ({ ...item, pdfPages: { start: 2, end: 2 } }));
    const key = tenderTextFingerprint(text);
    const before = [...trackTenderPositions(key, items).values()];
    expect(new Set(before).size).toBe(2);
    const extended = [{ ...items[0], pdfOcr: true as const, pdfPages: { start: 2, end: 3 } }, items[1]];
    expect([...trackTenderPositions(tenderTextFingerprint(`\r\n${text.replace(/\n/g, '\r\n')}`), extended).values()]).toEqual(before);
    expect([...trackTenderPositions(tenderTextFingerprint(`${text}\nZusatz`), items).values()][0]).not.toBe(before[0]);
    const draft = calculationPositionFromTenderItem(items[0], '1');
    if (!draft) throw new Error('Expected the prepared position');
    expect([...alreadyAdoptedTenderPositions(key, trackTenderPositions(key, extended), [{ ...draft, tenderImportKey: before[0] }])]).toEqual([before[0]]);
  });

  it('combines scan pages with native text while requiring reviewed quantities and preserving the source page', async () => {
    const text = '1.1.10 . Geländer\n12,000 m .................';
    const prior = await parseCustomerTenderInput({ text });
    const result = applyTenderPdfOcr({ ...prior, extractionMethod: 'pdf', sourceLabel: 'Muster-LV.pdf',
      pdf: { pageCount: 4, suggestedPages: [2, 3, 4], pages: [
        { pageNumber: 1, text }, { pageNumber: 2, text: '' }, { pageNumber: 3, text: '' }, { pageNumber: 4, text: 'Seite 4 von 4' },
      ] } }, [
      { pageNumber: 2, text: '1.1.20 Treppe herstellen\nStahl S235, RAL 7016' },
      { pageNumber: 3, text: '1.1.30. Handlauf liefern\n5,500 m' }, { pageNumber: 4, text: '' },
    ]);
    expect(result.pdf?.suggestedPages).toEqual([]);
    expect(result.document.items).toMatchObject([
      { ordinal: '1.1.10', quantity: 12, pdfPages: { start: 1, end: 1 } },
      { ordinal: '1.1.20', quantity: null, pdfOcr: true, pdfPages: { start: 2, end: 2 } },
      { ordinal: '1.1.30', quantity: 5.5, pdfOcr: true, pdfPages: { start: 3, end: 3 } },
    ]);
    expect(result.document.items[0].pdfOcr).toBeUndefined();
    const scan = result.document.items[1];
    expect(calculationPositionFromTenderItem(scan, '2')).toBeNull();
    expect(calculationPositionFromTenderItem(scan, '2', { scanReview: { quantity: '0', unit: 'm' } })).toBeNull();
    const item = calculationPositionFromTenderItem(scan, '2', { scanReview: { quantity: '12,500', unit: 'm' } });
    expect(item).toMatchObject({ quantity: '12,5', unit: 'm', costs: { explicitUnitPrice: '' } });
    expect(tenderPositionOrigin(result, scan, 'selection')).toMatchObject({ quantity: null, pdfOcr: true, pdfPages: { start: 2, end: 2 } });
    expect(result.warnings.join(' ')).toContain('PDF-Seiten 4');
  });
});
