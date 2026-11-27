import {
  defaultCalculationProfile,
  hasCalculationProfileValues,
  normalizeCalculationProfile,
} from "@/domain/calculationProfile";

describe("calculation profile", () => {
  it("keeps defaults empty so the app never invents company rates", () => {
    expect(defaultCalculationProfile).toEqual({
      laborRate: 0,
      overheadPercent: 0,
      riskPercent: 0,
      marginPercent: 0,
    });
    expect(hasCalculationProfileValues(defaultCalculationProfile)).toBe(false);
  });

  it("normalizes local company rates defensively", () => {
    const profile = normalizeCalculationProfile({
      laborRate: "68,50",
      overheadPercent: 12.345,
      riskPercent: -4,
      marginPercent: 999,
    });

    expect(profile).toEqual({
      laborRate: 68.5,
      overheadPercent: 12.35,
      riskPercent: 0,
      marginPercent: 500,
    });
    expect(hasCalculationProfileValues(profile)).toBe(true);
  });
});
