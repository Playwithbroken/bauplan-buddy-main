import { createTenderExperienceRecord, normalizeTenderExperienceRecord, suggestTenderCalculationRecipes } from "./tenderLearning";
import { buildTenderAutomaticCalculationPlan, parseCalculationInputNumber } from "./tenderAutomaticCalculation";
import { assessTenderTechnicalMatch } from "./tenderTechnicalMatch";
import { buildTenderCalculationSnapshot, normalizeTenderCalculationSnapshot } from "./tenderCalculation";
import type { TenderLineItem } from "./tenderLv";

const now = new Date("2026-10-05T10:00:00Z");
const item: TenderLineItem = { ordinal: "1", title: "Geländer Stahl S235", description: "Feuerverzinkt, Höhe 1,10 m, inkl. Montage", quantity: 10, unit: "m", type: "normal", confidence: "high", warnings: [], unitPrice: null, totalPrice: null };
const record = (id: string, cost = 80, extra: any = {}) => createTenderExperienceRecord({ id, sourceProjectId: id, lineItem: item, recipe: { materialCost: cost, laborHours: 1, laborRate: 60 }, acceptedAt: "2026-10-01T00:00:00Z", ...extra });
const suggestions = (records = [record("a"), record("b"), record("c")], target = item) => suggestTenderCalculationRecipes(target, records, 10, now);

it("prepares a checked cost draft with traceable adoption and does not mutate sources", () => {
  const sources = [record("a"), record("b"), record("c")];
  const before = JSON.stringify(sources);
  const plan = buildTenderAutomaticCalculationPlan([item], { "1": suggestions(sources) }, [], now);
  expect(plan).toMatchObject({ readyCount: 1, reviewCount: 0, netTotal: 1400 });
  expect(plan.adoptions[0].suggestion.sourceRecordId).toBe("a");
  expect(JSON.stringify(sources)).toBe(before);
});

it("protects partial manual input and excludes optional and note positions", () => {
  const plan = buildTenderAutomaticCalculationPlan([item, { ...item, ordinal: "2", type: "optional" }, { ...item, ordinal: "3", type: "note" }], { "1": suggestions() }, [{ lineItemOrdinal: "1", laborHours: 0.25 }], now);
  expect(plan.rows.map(row => row.status)).toEqual(["preserved", "excluded", "excluded"]);
  expect(plan.recipes).toEqual([]);
});

it("requires recalculation when known current company rates changed", () => {
  const plan = buildTenderAutomaticCalculationPlan([item], { "1": suggestions() }, [], now, { laborRate: 75, overheadPercent: 0, riskPercent: 0, marginPercent: 0 });
  expect(plan.readyCount).toBe(0);
  expect(plan.rows[0].reasons.join(" ")).toContain("Aktuelle Firmenwerte");
});

it.each([
  ["age", { acceptedAt: "2025-01-01T00:00:00Z" }, "Preisstand"],
  ["quantity", { lineItem: { ...item, quantity: 20 } }, "Referenzmenge"],
  ["missing quantity", { lineItem: { ...item, quantity: undefined } }, "Referenzmenge"],
  ["price only", { recipe: { explicitUnitPrice: 200 } }, "Verkaufspreis"],
  ["different wording", { lineItem: { ...item, description: item.description + ", ohne Bohrungen" } }, "Leistungsumfang"],
  ["missing labor rate", { recipe: { materialCost: 80, laborHours: 2 } }, "Lohnsatz"],
])("blocks unsafe automatic use: %s", (_label, extra, reason) => {
  const found = suggestions([record("a", 80, extra)]);
  const plan = buildTenderAutomaticCalculationPlan([item], { "1": found }, [], now);
  expect(plan.readyCount).toBe(0);
  expect(plan.rows[0].reasons.join(" ")).toContain(reason);
});

it("can skip the first outlier and choose another safe candidate", () => {
  const found = suggestions([record("a", 300), record("b", 80), record("c", 82)]);
  expect(found[0].priceAssessment).toBe("outlier");
  expect(buildTenderAutomaticCalculationPlan([item], { "1": found }, [], now).adoptions[0].suggestion.sourceRecordId).toBe("b");
});

it("counts independent current exact project sources, not duplicate positions or stale prices", () => {
  const found = suggestions([record("a"), record("a"), record("b", 81, { sourceProjectId: "a" }), record("old", 82, { acceptedAt: "2025-01-01T00:00:00Z" })]);
  expect(found).toHaveLength(3);
  expect(found[0].comparisonSourceCount).toBe(1);
  expect(buildTenderAutomaticCalculationPlan([item], { "1": found }, [], now).readyCount).toBe(0);
});

it("rejects known technical conflicts rather than recommending the cheaper wrong material", () => {
  expect(suggestions([record("steel")], { ...item, title: "Geländer Aluminium" })).toEqual([]);
  expect(suggestions([record("steel")], { ...item, title: "Geländer Stahl S355" })).toEqual([]);
  expect(assessTenderTechnicalMatch({ ...item, description: "Lackierung RAL 9010" }, { ...item, description: "Lackierung RAL 9005" }).kind).toBe("conflict");
});

it("does not confuse dimensions, negation or a future source date", () => {
  expect(assessTenderTechnicalMatch(item, { ...item, description: "Feuerverzinkt, Höhe 11,0 m, inkl. Montage" }).kind).toBe("similar");
  expect(assessTenderTechnicalMatch({ ...item, description: "ohne Montage" }, { ...item, description: "mit Montage" }).kind).toBe("similar");
  expect(suggestions([record("future", 80, { acceptedAt: "2026-10-06T00:00:00Z" })])).toEqual([]);
});

it("does not treat today's archive approval as today's historical price", () => {
  const found = suggestions([record("archive-experience-1", 80, { origin: "company-archive", acceptedAt: now.toISOString() })]);
  expect(found[0]).toMatchObject({ freshness: "unknown", confidence: "low", comparisonSourceCount: 0 });
  expect(found[0].reason).toContain("Originalpreisdatum unbekannt");
});

it("retains reference quantity and normalizes equivalent units", () => {
  const target = { ...item, unit: "Stück" };
  const source = record("stk", 80, { lineItem: { ...item, unit: "St" } });
  expect(normalizeTenderExperienceRecord(source)?.lineItem.quantity).toBe(10);
  expect(suggestions([source], target)[0].technicalMatch.kind).toBe("exact");
});

it.each([["1.234,50", 1234.5], ["12,5", 12.5], ["12.5", 12.5], ["-1", null], ["2x", null], ["1,2,3", null], ["Infinity", null], ["", null]])("validates numeric input %s", (value, expected) => {
  expect(parseCalculationInputNumber(value as string)).toBe(expected);
});

it("does not report profit for a missing normal position or an empty cost basis, even after reload", () => {
  const snapshot = buildTenderCalculationSnapshot([item, { ...item, ordinal: "2" }], [{ lineItemOrdinal: "1", materialCost: 80 }], now.toISOString());
  expect(snapshot).toMatchObject({ expectedPositionCount: 2, costBasisComplete: false, contributionMargin: null });
  expect(normalizeTenderCalculationSnapshot(snapshot)?.costBasisComplete).toBe(false);
  expect(buildTenderCalculationSnapshot([], [], now.toISOString()).costBasisComplete).toBe(false);
});
