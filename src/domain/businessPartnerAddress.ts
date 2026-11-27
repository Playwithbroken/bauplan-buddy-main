import type { BusinessPartnerOption } from "@/services/api/procurement.api";

export const selectBillingAddress = (partner: BusinessPartnerOption) =>
  partner.addresses.find((address) => address.type === "BILLING")
  ?? partner.addresses.find((address) => address.type === "REGISTERED")
  ?? partner.addresses.find((address) => address.isDefault && address.type !== "DELIVERY")
  ?? partner.addresses.find((address) => address.type !== "DELIVERY");

export const formatBusinessPartnerAddress = (partner: BusinessPartnerOption) => {
  const address = selectBillingAddress(partner);
  if (!address) return "";
  return [address.street, address.additionalLine, `${address.postalCode} ${address.city}`.trim(), address.countryCode]
    .filter(Boolean)
    .join(", ");
};
