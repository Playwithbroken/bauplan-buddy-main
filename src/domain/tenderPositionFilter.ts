import type { TenderCalculationRecipe } from "@/domain/tenderCalculation";
import type { TenderLineItem } from "@/domain/tenderLv";

export type TenderPositionFilter =
  "all" | "open" | "warnings" | "optional" | "calculated";

function normalizeSearchValue(value: string) {
  return value.trim().toLocaleLowerCase("de-DE");
}

export function filterTenderLineItems(
  items: TenderLineItem[],
  appliedRecipes: Pick<TenderCalculationRecipe, "lineItemOrdinal">[],
  query: string,
  filter: TenderPositionFilter,
) {
  const normalizedQuery = normalizeSearchValue(query);
  const calculatedOrdinals = new Set(
    appliedRecipes
      .map((recipe) => recipe.lineItemOrdinal.trim())
      .filter(Boolean),
  );

  return items.filter((item) => {
    const isCalculated = calculatedOrdinals.has(item.ordinal);
    const matchesFilter =
      filter === "all" ||
      (filter === "open" && item.type !== "note" && !isCalculated) ||
      (filter === "warnings" &&
        (item.warnings.length > 0 || item.confidence !== "high")) ||
      (filter === "optional" && item.type === "optional") ||
      (filter === "calculated" && isCalculated);

    if (!matchesFilter || !normalizedQuery) return matchesFilter;

    return [item.ordinal, item.title, item.description, item.unit ?? ""].some(
      (value) => normalizeSearchValue(value).includes(normalizedQuery),
    );
  });
}
