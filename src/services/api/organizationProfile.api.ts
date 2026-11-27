import { apiClient } from '@/services/apiClient';
import brandingService from '@/services/brandingService';
import type { BillingProfile, PrintSettings } from '@/components/settings/printSettingsTypes';
import { parseCompanyDetailsUpdate, type CompanyDetailsUpdate } from '@/domain/companyProfileDetails';

export interface OrganizationProfile {
  name: string; legalName?: string | null; street?: string | null; postalCode?: string | null; city?: string | null; countryCode?: string | null;
  taxNumber?: string | null; vatId?: string | null; iban?: string | null; bic?: string | null; bankName?: string | null; email?: string | null; phone?: string | null; website?: string | null; eInvoiceAddress?: string | null; eInvoiceAddressScheme?: string | null;
  logoUrl?: string | null; primaryColor: string; secondaryColor: string; accentColor: string; documentFooter?: string | null; defaultTaxRate: string | number; defaultPaymentTermsDays: number; defaultDocumentOrientation: 'portrait' | 'landscape'; onboardingCompletedAt?: string | null;
}

type Envelope<T> = { data: T };
const unwrap = <T>(value: Envelope<T> | T): T => value && typeof value === 'object' && 'data' in value ? (value as Envelope<T>).data : value as T;

const object = (raw: string | null): Record<string, unknown> => {
  try { const value = JSON.parse(raw || '{}'); return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; } catch { return {}; }
};
export const applyOrganizationProfile = (profile: OrganizationProfile, scope?: string) => {
  const organizationId = apiClient.getOrganizationId();
  const owner = scope ?? (organizationId ? `org:${organizationId}` : undefined);
  const previousOwner = localStorage.getItem('bauplan_organization_profile_owner');
  let print = localStorage.getItem('bauplan_beta_print_settings');
  let billing = localStorage.getItem('bauplan_beta_billing_profile');
  if (owner && owner !== previousOwner) {
    // Preserve the previous presentation before switching; never inherit another company's letterhead or payment note.
    if (print || billing) localStorage.setItem(`bauplan_organization_presentation:${previousOwner || 'unassigned-legacy'}`, JSON.stringify({ print, billing }));
    const restored = object(localStorage.getItem(`bauplan_organization_presentation:${owner}`));
    print = typeof restored.print === 'string' ? restored.print : null;
    billing = typeof restored.billing === 'string' ? restored.billing : null;
  }
  const currentPrint = object(print) as Partial<PrintSettings>;
  const currentBilling = object(billing) as Partial<BillingProfile>;
  const supplierName = profile.legalName || profile.name;
  const street = profile.street || '';
  const postalCode = profile.postalCode || '';
  const city = profile.city || '';
  const letterhead = [supplierName, street, [postalCode, city].filter(Boolean).join(' '), profile.phone, profile.email, profile.website].filter(Boolean).join('\n');
  const generatedKey = owner ? `bauplan_organization_letterhead:${owner}` : null;
  const generated = typeof currentPrint.letterhead !== 'string' || Boolean(generatedKey && currentPrint.letterhead === localStorage.getItem(generatedKey));
  localStorage.setItem('bauplan_beta_print_settings', JSON.stringify({ ...currentPrint, letterhead: generated ? letterhead : currentPrint.letterhead, logoDataUrl: profile.logoUrl || '', logoName: profile.logoUrl ? 'Mandantenlogo' : '', footer: profile.documentFooter || '', orientation: profile.defaultDocumentOrientation || 'portrait' }));
  localStorage.setItem('bauplan_beta_billing_profile', JSON.stringify({ ...currentBilling, supplierName, supplierAddress: [street, [postalCode, city].filter(Boolean).join(' ')].filter(Boolean).join('\n'), supplierPostalAddress: { street, postalCode, city, countryCode: profile.countryCode || 'DE' }, supplierTaxId: profile.vatId || profile.taxNumber || '', supplierPhone: profile.phone || '', supplierElectronicAddress: profile.eInvoiceAddress || profile.email || '', supplierElectronicAddressScheme: profile.eInvoiceAddressScheme || 'EM', bankName: profile.bankName || '', iban: profile.iban || '', bic: profile.bic || '', defaultTaxRate: Number(profile.defaultTaxRate), defaultPaymentTermsDays: profile.defaultPaymentTermsDays }));
  brandingService.saveBranding({ companyName: profile.legalName || profile.name, companyLogo: profile.logoUrl || undefined, primaryColor: profile.primaryColor, secondaryColor: profile.secondaryColor, accentColor: profile.accentColor });
  if (generatedKey && generated) localStorage.setItem(generatedKey, letterhead);
  if (owner) localStorage.setItem('bauplan_organization_profile_owner', owner);
  window.dispatchEvent(new CustomEvent('bauplan:organization-profile-updated', { detail: profile }));
};

let profileWriteVersion = 0;
export const clearOrganizationPresentation = () => {
  const owner = localStorage.getItem('bauplan_organization_profile_owner');
  const print = localStorage.getItem('bauplan_beta_print_settings'), billing = localStorage.getItem('bauplan_beta_billing_profile');
  if (print || billing) localStorage.setItem(`bauplan_organization_presentation:${owner || 'unassigned-legacy'}`, JSON.stringify({ print, billing }));
  for (const key of ['bauplan_beta_print_settings', 'bauplan_beta_billing_profile', 'bauplan_organization_profile_owner', 'brandColor_primary', 'brandColor_secondary', 'brandColor_accent']) localStorage.removeItem(key);
  brandingService.resetBranding();
  window.dispatchEvent(new CustomEvent('bauplan:organization-profile-updated', { detail: null }));
};
export const organizationProfileApi = {
  get: async () => {
    const current = apiClient.captureIdentity();
    const writeVersion = profileWriteVersion;
    const profile = unwrap(await apiClient.get<Envelope<OrganizationProfile> | OrganizationProfile>('/invoices/issuer-profile', { retries: 0, cache: 'no-store' }));
    if (!current()) throw new Error('Die Firmensitzung hat gewechselt. Bitte das aktuelle Firmenprofil neu laden.');
    if (writeVersion !== profileWriteVersion) throw new Error('Das Firmenprofil wurde zwischenzeitlich bearbeitet. Bitte die aktuellen Firmendaten neu laden.');
    return profile;
  },
  update: async (patch: Partial<OrganizationProfile>) => {
    profileWriteVersion++;
    const current = apiClient.captureIdentity();
    const profile = unwrap(await apiClient.patch<Envelope<OrganizationProfile> | OrganizationProfile>('/invoices/issuer-profile', patch, { retries: 0 }));
    if (!current()) throw new Error('Die Firmensitzung hat gewechselt. Bitte das aktuelle Firmenprofil neu laden.');
    return profile;
  },
  synchronize: async () => { const profile = await organizationProfileApi.get(); applyOrganizationProfile(profile); return profile; },
  updateDetails: async (input: CompanyDetailsUpdate, organizationId: string) => {
    if (!organizationId || apiClient.getOrganizationId() !== organizationId) throw new Error('Die Firmensitzung hat gewechselt. Bitte neu laden.');
    const prepared = parseCompanyDetailsUpdate(input);
    if (!prepared) throw new Error('Die Firmenangaben sind ungültig.');
    const current = apiClient.captureIdentity();
    // Compare the old image without sending two full logos in a 2 MiB request.
    if (typeof prepared.expectedValues.logoUrl === 'string' && !/^sha256:[a-f0-9]{64}$/.test(prepared.expectedValues.logoUrl)) {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(prepared.expectedValues.logoUrl));
      prepared.expectedValues.logoUrl = 'sha256:' + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    }
    if (!current() || apiClient.getOrganizationId() !== organizationId) throw new Error('Die Firmensitzung hat gewechselt. Bitte neu laden.');
    profileWriteVersion++;
    const profile = unwrap(await apiClient.patch<Envelope<OrganizationProfile> | OrganizationProfile>('/invoices/issuer-profile/details', prepared, { retries: 0 }));
    if (!current()) throw new Error('Die Firmensitzung hat gewechselt. Bitte neu laden.');
    return profile;
  },
};
