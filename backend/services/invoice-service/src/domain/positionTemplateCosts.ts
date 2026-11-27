// Strict decimal inputs: do not coerce null, booleans, blanks or exponent syntax to money.
export function validCatalogAmount(value: unknown, max = 1_000_000_000_000, places: 2 | 4 = 4): boolean {
  if (typeof value !== 'number' && typeof value !== 'string') return false;
  const text = String(value);
  const format = places === 2 ? /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/ : /^(?:0|[1-9]\d*)(?:\.\d{1,4})?$/;
  return format.test(text) && Number.isFinite(Number(text)) && Number(text) <= max;
}

export function validCatalogCosts(costPrice: unknown, costNote: unknown): boolean {
  return (costPrice === undefined || costPrice === null || validCatalogAmount(costPrice))
    && (costNote === undefined || costNote === null || (typeof costNote === 'string' && costNote.trim().length <= 500));
}
