import type { OrganizationProfile } from '@/services/api/organizationProfile.api';
import { companyDetailKeys, parseCompanyDetailsUpdate, type CompanyDetails, type CompanyDetailsUpdate } from '../../backend/common/src/companyProfileDetails';
export * from '../../backend/common/src/companyProfileDetails';
export const companyDetailsForm = (profile: OrganizationProfile): CompanyDetails => Object.fromEntries(companyDetailKeys.map(key => [key, typeof profile[key] === 'string' ? profile[key] : key === 'countryCode' ? 'DE' : key === 'legalName' ? profile.name : ''])) as CompanyDetails;
export function companyDetailsInput(form: CompanyDetails, initial: CompanyDetails, profile: OrganizationProfile): CompanyDetailsUpdate | null {
  const changes: CompanyDetailsUpdate['changes'] = {}, expectedValues: CompanyDetailsUpdate['expectedValues'] = {};
  for (const key of companyDetailKeys) if (form[key].trim() !== initial[key].trim()) { changes[key] = form[key].trim(); expectedValues[key] = typeof profile[key] === 'string' ? profile[key] : null; }
  return parseCompanyDetailsUpdate({ changes, expectedValues });
}
export const validCompanyDetailsForm = (form: CompanyDetails) => Boolean(parseCompanyDetailsUpdate({ changes: form, expectedValues: Object.fromEntries(companyDetailKeys.map(key => [key, ''])) }));
export function usableCompanyProfile(value: unknown): value is OrganizationProfile {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const profile = value as OrganizationProfile;
  return typeof profile.name === 'string' && Boolean(profile.name.trim()) && companyDetailKeys.every(key => profile[key] == null || typeof profile[key] === 'string')
    && [profile.primaryColor, profile.secondaryColor, profile.accentColor].every(color => typeof color === 'string' && /^#[0-9A-F]{6}$/i.test(color))
    && ['portrait', 'landscape'].includes(profile.defaultDocumentOrientation) && ['number', 'string'].includes(typeof profile.defaultTaxRate) && Number.isFinite(Number(profile.defaultTaxRate))
    && Number(profile.defaultTaxRate) >= 0 && Number(profile.defaultTaxRate) <= 100 && Number.isInteger(profile.defaultPaymentTermsDays) && profile.defaultPaymentTermsDays >= 0 && profile.defaultPaymentTermsDays <= 365;
}
export function companyDetailsAcknowledged(profile: OrganizationProfile, input: CompanyDetailsUpdate) {
  return usableCompanyProfile(profile) && Object.entries(input.changes).every(([key, value]) => (profile[key as keyof CompanyDetails] ?? '') === value);
}
export function readCompanyLogo(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || !file.size || file.size > 1_000_000) return Promise.reject(new Error('Logo bitte als PNG, JPG oder WebP bis 1 MB auswählen.'));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Das Logo konnte nicht gelesen werden.'));
    reader.onload = () => {
      const data = reader.result;
      if (typeof data !== 'string' || data.length > 1_400_000 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(data)) { reject(new Error('Die Logodatei ist ungültig.')); return; }
      const image = new Image();
      const done = (error?: string) => { image.onload = null; image.onerror = null; if (error) reject(new Error(error)); else resolve(data); };
      image.onload = () => done(image.naturalWidth > 0 && image.naturalHeight > 0 && image.naturalWidth <= 8192 && image.naturalHeight <= 8192 && image.naturalWidth * image.naturalHeight <= 16_000_000 ? undefined : 'Das Logo ist leer oder zu groß (höchstens 16 Megapixel).');
      image.onerror = () => done('Das Logo enthält kein lesbares Bild.'); image.src = data;
    };
    reader.readAsDataURL(file);
  });
}
