const record = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('master_data_input_invalid');
  return value as Record<string, unknown>;
};
const text = (value: unknown, max: number, required = false) => {
  if (value === undefined || value === null) {
    if (required) throw new Error('master_data_input_invalid');
    return undefined;
  }
  if (typeof value !== 'string') throw new Error('master_data_input_invalid');
  const normalized = value.trim();
  if ((required && !normalized) || normalized.length > max || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(normalized)) throw new Error('master_data_input_invalid');
  return normalized || undefined;
};

const email = (value: unknown, errorCode = 'business_partner_email_invalid') => {
  const normalized = text(value, 254);
  if (normalized && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new Error(errorCode);
  return normalized;
};

export const parseBusinessPartnerInput = (value: unknown) => {
  const input = record(value);
  const addressesSupplied = input.addresses !== undefined || input.address !== undefined;
  if (!Array.isArray(input.roles) || input.roles.length < 1 || input.roles.length > 2 ||
    input.roles.some((role) => role !== 'CUSTOMER' && role !== 'SUPPLIER')) throw new Error('business_partner_roles_invalid');
  const roles = [...new Set(input.roles)] as Array<'CUSTOMER' | 'SUPPLIER'>;
  const paymentTermsDays = input.paymentTermsDays === undefined || input.paymentTermsDays === null || input.paymentTermsDays === ''
    ? undefined : Number(input.paymentTermsDays);
  if (paymentTermsDays !== undefined && (!Number.isInteger(paymentTermsDays) || paymentTermsDays < 0 || paymentTermsDays > 365)) throw new Error('business_partner_payment_terms_invalid');
  const addressInputs = input.addresses === undefined
    ? (input.address === undefined ? [] : [record(input.address)])
    : (Array.isArray(input.addresses) ? input.addresses.map(record) : (() => { throw new Error('business_partner_addresses_invalid'); })());
  if (addressInputs.length > 10) throw new Error('business_partner_addresses_invalid');
  const contactInput = input.contact === undefined ? undefined : record(input.contact);
  const addresses = addressInputs.map((addressInput) => {
    const countryCode = text(addressInput.countryCode, 2) ?? 'DE';
    if (!/^[A-Za-z]{2}$/.test(countryCode)) throw new Error('business_partner_country_invalid');
    return {
      type: (addressInput.type === 'REGISTERED' || addressInput.type === 'BILLING' || addressInput.type === 'DELIVERY' || addressInput.type === 'OTHER' ? addressInput.type : 'REGISTERED') as 'REGISTERED' | 'BILLING' | 'DELIVERY' | 'OTHER',
      label: text(addressInput.label, 100), street: text(addressInput.street, 200, true)!, additionalLine: text(addressInput.additionalLine, 200),
      postalCode: text(addressInput.postalCode, 20, true)!, city: text(addressInput.city, 120, true)!, region: text(addressInput.region, 120),
      countryCode: countryCode.toUpperCase(), isDefault: addressInput.isDefault !== false,
    };
  });
  if (addresses.filter((address) => address.type === 'BILLING').length > 1 || addresses.filter((address) => address.type === 'DELIVERY').length > 1) {
    throw new Error('business_partner_addresses_invalid');
  }
  const contactEmail = contactInput ? email(contactInput.email, 'business_partner_contact_email_invalid') : undefined;
  const contact = contactInput ? {
    firstName: text(contactInput.firstName, 100), lastName: text(contactInput.lastName, 100, true)!, role: text(contactInput.role, 120),
    email: contactEmail, phone: text(contactInput.phone, 80), isPrimary: contactInput.isPrimary !== false,
  } : undefined;
  return {
    number: text(input.number, 80, true)!, legalName: text(input.legalName, 200, true)!, displayName: text(input.displayName, 200), roles,
    vatId: text(input.vatId, 40), taxNumber: text(input.taxNumber, 60), email: email(input.email), phone: text(input.phone, 80),
    website: text(input.website, 300), eInvoiceAddress: text(input.eInvoiceAddress, 254), eInvoiceAddressScheme: text(input.eInvoiceAddressScheme, 40),
    leitwegId: text(input.leitwegId, 100), paymentTermsDays, paymentTermsText: text(input.paymentTermsText, 500), addresses, addressesSupplied, contact,
  };
};

export const parseBusinessPartnerUpdateInput = (value: unknown) => {
  const input = record(value);
  const expectedVersion = Number(input.expectedVersion);
  if (!Number.isInteger(expectedVersion) || expectedVersion < 1 || input.confirmation !== 'UPDATE_BUSINESS_PARTNER') throw new Error('business_partner_revision_invalid');
  return { ...parseBusinessPartnerInput(input), expectedVersion };
};

export const parseSupplierInput = (value: unknown) => {
  const input = record(value);
  const supplierEmail = email(input.email, 'supplier_email_invalid');
  return {
    name: text(input.name, 200, true)!, code: text(input.code, 80, true)!,
    contactPerson: text(input.contactPerson, 200), email: supplierEmail, phone: text(input.phone, 80),
    address: text(input.address, 1000), paymentTerms: text(input.paymentTerms, 500),
  };
};

export const parseInventoryItemInput = (value: unknown) => {
  const input = record(value);
  if ((typeof input.unitPrice !== 'number' && typeof input.unitPrice !== 'string') ||
    !/^\d+(?:\.\d{1,4})?$/.test(String(input.unitPrice))) throw new Error('inventory_price_invalid');
  const unitPrice = Number(input.unitPrice);
  if (!Number.isFinite(unitPrice) || unitPrice < 0 || unitPrice * 10000 > Number.MAX_SAFE_INTEGER) throw new Error('inventory_price_invalid');
  return {
    sku: text(input.sku, 80, true)!, name: text(input.name, 200, true)!,
    category: text(input.category, 120, true)!, unit: text(input.unit, 30, true)!,
    unitPrice, supplierId: text(input.supplierId, 200),
  };
};

export const parseSupplierStatusInput = (value: unknown) => {
  const input = record(value);
  if (input.confirmation !== 'CHANGE_SUPPLIER_STATUS' || typeof input.status !== 'string' || !['ACTIVE', 'INACTIVE', 'BLOCKED'].includes(input.status)) throw new Error('supplier_status_input_invalid');
  const expectedUpdatedAt = text(input.expectedUpdatedAt, 30, true)!;
  const timestamp = new Date(expectedUpdatedAt);
  if (!Number.isFinite(timestamp.getTime()) || timestamp.toISOString() !== expectedUpdatedAt) throw new Error('supplier_revision_invalid');
  return { status: input.status as 'ACTIVE' | 'INACTIVE' | 'BLOCKED', expectedUpdatedAt: timestamp, reason: text(input.reason, 500, true)! };
};

export const parseInventoryPriceInput = (value: unknown) => {
  const input = record(value);
  if (input.confirmation !== 'CHANGE_INVENTORY_PRICE') throw new Error('inventory_price_confirmation_invalid');
  if ((typeof input.unitPrice !== 'number' && typeof input.unitPrice !== 'string') || !/^\d+(?:\.\d{1,4})?$/.test(String(input.unitPrice))) throw new Error('inventory_price_invalid');
  const unitPrice = Number(input.unitPrice);
  if (!Number.isFinite(unitPrice) || unitPrice < 0 || unitPrice * 10000 > Number.MAX_SAFE_INTEGER) throw new Error('inventory_price_invalid');
  const expectedUpdatedAt = text(input.expectedUpdatedAt, 30, true)!;
  const timestamp = new Date(expectedUpdatedAt);
  if (!Number.isFinite(timestamp.getTime()) || timestamp.toISOString() !== expectedUpdatedAt) throw new Error('inventory_revision_invalid');
  return { unitPrice, expectedUpdatedAt: timestamp, reason: text(input.reason, 500, true)! };
};

export const masterDataHistoryActions = {
  supplier: ['SUPPLIER_CREATED', 'SUPPLIER_STATUS_CHANGED'],
  item: ['INVENTORY_ITEM_CREATED', 'INVENTORY_PRICE_CHANGED'],
} as const;

export const projectMasterDataHistory = (event: {
  id: string; action: string; actorId: string; actorRole: string; occurredAt: Date; payload: unknown;
}) => {
  const payload = event.payload && typeof event.payload === 'object' && !Array.isArray(event.payload) ? event.payload as Record<string, unknown> : {};
  const read = (key: string) => typeof payload[key] === 'string' ? payload[key] as string : null;
  if (![...masterDataHistoryActions.supplier, ...masterDataHistoryActions.item].some((action) => action === event.action)) throw new Error('master_data_history_action_invalid');
  const statusChange = event.action === 'SUPPLIER_STATUS_CHANGED';
  const priceChange = event.action === 'INVENTORY_PRICE_CHANGED';
  return {
    id: event.id, action: event.action, actorId: event.actorId, actorRole: event.actorRole, occurredAt: event.occurredAt,
    fromValue: statusChange ? read('previousStatus') : priceChange ? read('previousUnitPrice') : null,
    toValue: statusChange ? read('status') : priceChange ? read('unitPrice') : null,
    reason: statusChange || priceChange ? read('reason') : null,
  };
};
