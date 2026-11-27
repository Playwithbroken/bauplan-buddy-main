import type { PostalAddress } from "@/domain/workspace";

export function createEmptyPostalAddress(): PostalAddress {
  return {
    street: "",
    postalCode: "",
    city: "",
    countryCode: "",
  };
}

export function normalizePostalAddress(value: unknown): PostalAddress {
  const source =
    value && typeof value === "object"
      ? (value as Partial<PostalAddress>)
      : {};
  return {
    street: typeof source.street === "string" ? source.street : "",
    postalCode:
      typeof source.postalCode === "string" ? source.postalCode : "",
    city: typeof source.city === "string" ? source.city : "",
    countryCode:
      typeof source.countryCode === "string"
        ? source.countryCode.trim().toUpperCase()
        : "",
  };
}

export function normalizeOptionalPostalAddress(value: unknown) {
  if (!value || typeof value !== "object") return undefined;
  const address = normalizePostalAddress(value);
  return Object.values(address).some((part) => part.trim()) ? address : undefined;
}

export function formatPostalAddress(address: PostalAddress | undefined) {
  if (!address) return "";
  const locality = [address.postalCode.trim(), address.city.trim()]
    .filter(Boolean)
    .join(" ");
  return [address.street.trim(), locality, address.countryCode.trim()]
    .filter(Boolean)
    .join("\n");
}
