export interface PartnerAddressLike {
  type?: string | null;
  street?: string | null;
  additionalLine?: string | null;
  postalCode?: string | null;
  city?: string | null;
  countryCode?: string | null;
  isDefault?: boolean | null;
}

export const formatPartnerAddress = (address?: PartnerAddressLike | null) => address
  ? [address.street, address.additionalLine, `${address.postalCode ?? ''} ${address.city ?? ''}`.trim(), address.countryCode].filter(Boolean).join(', ')
  : undefined;

export const formatProjectDeliveryAddress = (customer?: { legacyAddress?: string | null; addresses?: PartnerAddressLike[] } | null) => {
  const addresses = customer?.addresses ?? [];
  const address = addresses.find((candidate) => candidate.type === 'DELIVERY')
    ?? addresses.find((candidate) => candidate.type === 'REGISTERED')
    ?? addresses.find((candidate) => candidate.type === 'BILLING')
    ?? addresses.find((candidate) => candidate.isDefault)
    ?? addresses[0];
  return formatPartnerAddress(address) ?? customer?.legacyAddress ?? undefined;
};
