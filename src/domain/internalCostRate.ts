export const MAX_INTERNAL_HOURLY_COST_RATE = 1_000;

export function normalizeInternalHourlyCostRate(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return undefined;
  }
  return (
    Math.round(Math.min(MAX_INTERNAL_HOURLY_COST_RATE, value) * 100) / 100
  );
}

export function roundCurrency(value: number) {
  return Math.round(value * 100) / 100;
}
