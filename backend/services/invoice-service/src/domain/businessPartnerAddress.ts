export interface BusinessPartnerAddressLike {
  type?: string | null;
  isDefault?: boolean | null;
}

export const selectBillingAddress = <T extends BusinessPartnerAddressLike>(addresses: T[] = []): T | undefined =>
  addresses.find((address) => address.type === 'BILLING')
  ?? addresses.find((address) => address.type === 'REGISTERED')
  ?? addresses.find((address) => address.isDefault && address.type !== 'DELIVERY')
  ?? addresses.find((address) => address.type !== 'DELIVERY');
