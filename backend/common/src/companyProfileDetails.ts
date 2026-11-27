export const companyDetailKeys = ['name', 'legalName', 'street', 'postalCode', 'city', 'countryCode', 'email', 'phone', 'website', 'documentFooter', 'logoUrl'] as const;
export type CompanyDetailKey = typeof companyDetailKeys[number];
export type CompanyDetails = Record<CompanyDetailKey, string>;
export type CompanyDetailsUpdate = { changes: Partial<CompanyDetails>; expectedValues: Partial<Record<CompanyDetailKey, string | null>> };
const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
export function parseCompanyDetailsUpdate(value: unknown): CompanyDetailsUpdate | null {
  if (!record(value) || Object.keys(value).length !== 2 || !record(value.changes) || !record(value.expectedValues)) return null;
  const keys = Object.keys(value.changes);
  if (!keys.length || keys.some(key => !companyDetailKeys.includes(key as CompanyDetailKey)) || Object.keys(value.expectedValues).length !== keys.length || Object.keys(value.expectedValues).some(key => !keys.includes(key))) return null;
  const changes: Partial<CompanyDetails> = {}, expectedValues: CompanyDetailsUpdate['expectedValues'] = {};
  for (const key of keys as CompanyDetailKey[]) {
    const next = value.changes[key], previous = value.expectedValues[key];
    const limit = key === 'logoUrl' ? 1_400_000 : key === 'documentFooter' ? 1000 : 254;
    if (typeof next !== 'string' || next.length > limit || !(previous === null || typeof previous === 'string' && previous.length <= limit) || key === 'name' && previous === null) return null;
    const normalized = next.trim();
    if (['name', 'legalName', 'street', 'postalCode', 'city', 'countryCode'].includes(key) && !normalized) return null;
    if (key === 'countryCode' && !/^[A-Z]{2}$/.test(normalized)) return null;
    if (key === 'email' && normalized && !/^\S+@\S+\.\S+$/.test(normalized)) return null;
    if (key === 'logoUrl' && normalized && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(normalized)) return null;
    if (key !== 'logoUrl' && (key === 'documentFooter' ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/ : /[\u0000-\u001f]/).test(normalized)) return null;
    changes[key] = normalized; expectedValues[key] = previous as string | null;
  }
  return { changes, expectedValues };
}
