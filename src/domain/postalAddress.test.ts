import {
  formatPostalAddress,
  normalizeOptionalPostalAddress,
  normalizePostalAddress,
} from "@/domain/postalAddress";

describe("postal address", () => {
  it("normalizes a structured address and its ISO country code", () => {
    expect(
      normalizePostalAddress({
        street: "Musterstraße 12",
        postalCode: "12345",
        city: "Musterstadt",
        countryCode: " de ",
      }),
    ).toEqual({
      street: "Musterstraße 12",
      postalCode: "12345",
      city: "Musterstadt",
      countryCode: "DE",
    });
  });

  it("does not guess structured fields from a legacy free-text address", () => {
    expect(
      normalizeOptionalPostalAddress("Musterstraße 12\n12345 Musterstadt"),
    ).toBeUndefined();
  });

  it("formats the canonical address for print output", () => {
    expect(
      formatPostalAddress({
        street: "Musterstraße 12",
        postalCode: "12345",
        city: "Musterstadt",
        countryCode: "DE",
      }),
    ).toBe("Musterstraße 12\n12345 Musterstadt\nDE");
  });
});
