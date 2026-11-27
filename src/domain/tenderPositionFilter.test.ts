import { filterTenderLineItems } from "@/domain/tenderPositionFilter";
import type { TenderLineItem } from "@/domain/tenderLv";

const items: TenderLineItem[] = [
  {
    ordinal: "1.1.10",
    title: "Stahlgeländer liefern",
    description: "Ausführung feuerverzinkt",
    quantity: 12,
    unit: "m",
    unitPrice: null,
    totalPrice: null,
    type: "normal",
    confidence: "high",
    warnings: [],
  },
  {
    ordinal: "1.1.20",
    title: "Rammschutz",
    description: "Bedarfsposition Lagerhalle",
    quantity: 2,
    unit: "St",
    unitPrice: null,
    totalPrice: null,
    type: "optional",
    confidence: "medium",
    warnings: ["Positionsart bitte prüfen."],
  },
  {
    ordinal: "1.1.30",
    title: "Technischer Hinweis",
    description: "Keine Preisabgabe",
    quantity: null,
    unit: null,
    unitPrice: null,
    totalPrice: null,
    type: "note",
    confidence: "high",
    warnings: [],
  },
];

const recipes = [{ lineItemOrdinal: "1.1.10" }];

describe("tender position filter", () => {
  it("searches ordinal, title, description and unit without changing order", () => {
    expect(
      filterTenderLineItems(items, recipes, "FEUERVERZINKT", "all"),
    ).toEqual([items[0]]);
    expect(filterTenderLineItems(items, recipes, "1.1.20", "all")).toEqual([
      items[1],
    ]);
    expect(filterTenderLineItems(items, recipes, "st", "optional")).toEqual([
      items[1],
    ]);
  });

  it("separates open, calculated, optional and warning positions", () => {
    expect(filterTenderLineItems(items, recipes, "", "calculated")).toEqual([
      items[0],
    ]);
    expect(filterTenderLineItems(items, recipes, "", "open")).toEqual([
      items[1],
    ]);
    expect(filterTenderLineItems(items, recipes, "", "optional")).toEqual([
      items[1],
    ]);
    expect(filterTenderLineItems(items, recipes, "", "warnings")).toEqual([
      items[1],
    ]);
  });

  it("does not treat non-calculable notes as open positions", () => {
    expect(filterTenderLineItems(items, [], "Hinweis", "open")).toEqual([]);
  });
});
