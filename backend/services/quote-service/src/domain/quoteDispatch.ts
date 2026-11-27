import { createHash } from 'node:crypto';

export type QuoteDispatchSnapshot = {
  revisionReference?: import('@bauplan/common').QuoteRevisionPdfReference;
  documentAdjustment?: import('@bauplan/common').DocumentAdjustmentSummary;
  documentTemplate?: import('@bauplan/common').DocumentTemplate;
  schemaVersion: 1;
  capturedAt: string;
  quote: { id: string; number: string; status: string; updatedAt: string; currency: string; issueDate: string; validUntil: string | null; projectName: string; netAmount: string; taxTreatment: 'STANDARD' | 'REVERSE_CHARGE_13B'; taxRate: number; taxAmount: string; grossAmount: string; orientation?: 'portrait' | 'landscape' };
  issuer: { name: string; legalName: string | null; street: string | null; postalCode: string | null; city: string | null; countryCode: string | null; taxNumber: string | null; vatId: string | null; iban: string | null; bic: string | null; email: string | null; phone: string | null; website: string | null; logoUrl: string | null; primaryColor?: string | null };
  customer: { id: string; number: string; name: string; address: string | null; contact: string | null; email: string | null; phone: string | null };
  lines: Array<{ title?: string; position: number; description: string; quantity: string; unit: string; unitPrice: string; total: string }>;
};

const canonicalize = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${canonicalize(item)}`).join(',')}}`;
  return JSON.stringify(value);
};

export const hashQuoteDispatchSnapshot = (snapshot: QuoteDispatchSnapshot) =>
  createHash('sha256').update(canonicalize(snapshot)).digest('hex');

export const isValidEmailRecipient = (value: unknown) => typeof value === 'string'
  && value.length <= 254
  && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

export const getQuoteEmailRetryDelayMs = (attempt: number) => [60_000, 300_000, 900_000, 3_600_000][Math.min(Math.max(attempt - 1, 0), 3)];
export const sanitizeQuoteEmailError = (error: unknown) => (error instanceof Error ? error.message : 'email_delivery_failed').replace(/[\r\n]+/g, ' ').slice(0, 500);

export const canRetryQuoteEmailDispatch = (status: string, attempts: number, maxAttempts: number) =>
  status === 'FAILED'
  && Number.isInteger(attempts)
  && Number.isInteger(maxAttempts)
  && attempts >= 0
  && maxAttempts > 0
  && attempts >= maxAttempts;
