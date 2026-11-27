export type CalculationProfile = {
  laborRate: number;
  overheadPercent: number;
  riskPercent: number;
  marginPercent: number;
};

export const defaultCalculationProfile: CalculationProfile = {
  laborRate: 0,
  overheadPercent: 0,
  riskPercent: 0,
  marginPercent: 0,
};

function normalizeNumber(value: unknown, max: number) {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value.replace(",", "."))
        : Number.NaN;
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(Math.min(max, Math.max(0, parsed)) * 100) / 100;
}

export function normalizeCalculationProfile(
  value: unknown,
): CalculationProfile {
  const source =
    value && typeof value === "object"
      ? (value as Partial<CalculationProfile>)
      : {};

  return {
    laborRate: normalizeNumber(source.laborRate, 1000),
    overheadPercent: normalizeNumber(source.overheadPercent, 500),
    riskPercent: normalizeNumber(source.riskPercent, 500),
    marginPercent: normalizeNumber(source.marginPercent, 500),
  };
}

export function hasCalculationProfileValues(profile: CalculationProfile) {
  return Object.values(profile).some((value) => value > 0);
}
