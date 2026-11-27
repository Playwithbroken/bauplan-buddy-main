const hexColor = /^#[0-9A-F]{6}$/i;
const allowedLogo = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export const parseOrganizationProfilePatch = (value: unknown) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const allowed = new Set(['name', 'legalName', 'street', 'postalCode', 'city', 'countryCode', 'taxNumber', 'vatId', 'iban', 'bic', 'bankName', 'email', 'phone', 'website', 'eInvoiceAddress', 'eInvoiceAddressScheme', 'logoUrl', 'primaryColor', 'secondaryColor', 'accentColor', 'documentFooter', 'defaultTaxRate', 'defaultPaymentTermsDays', 'defaultDocumentOrientation', 'onboardingCompletedAt']);
  if (Object.keys(input).some((key) => !allowed.has(key))) return null;
  const result: Record<string, string | number | null> = {};
  for (const [key, raw] of Object.entries(input)) {
    if (raw === null && ['legalName', 'taxNumber', 'vatId', 'iban', 'bic', 'bankName', 'email', 'phone', 'website', 'eInvoiceAddress', 'eInvoiceAddressScheme', 'logoUrl', 'documentFooter'].includes(key)) { result[key] = null; continue; }
    if (key === 'defaultTaxRate') { const number = Number(raw); if (!Number.isFinite(number) || number < 0 || number > 100) return null; result[key] = Math.round(number * 100) / 100; continue; }
    if (key === 'defaultPaymentTermsDays') { const number = Number(raw); if (!Number.isInteger(number) || number < 0 || number > 365) return null; result[key] = number; continue; }
    if (key === 'defaultDocumentOrientation') { if (raw !== 'portrait' && raw !== 'landscape') return null; result[key] = raw; continue; }
    if (key === 'onboardingCompletedAt') { if (typeof raw !== 'string' || Number.isNaN(Date.parse(raw))) return null; result[key] = new Date(raw).toISOString(); continue; }
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    if (['primaryColor', 'secondaryColor', 'accentColor'].includes(key) && !hexColor.test(text)) return null;
    if (key === 'logoUrl') {
      if (text && (text.length > 1_400_000 || !allowedLogo.test(text))) return null;
      result[key] = text;
      continue;
    }
    if (text.length > (key === 'documentFooter' ? 1000 : 254)) return null;
    if (['name', 'street', 'postalCode', 'city', 'countryCode'].includes(key) && !text) return null;
    result[key] = text;
  }
  return Object.keys(result).length ? result : null;
};
