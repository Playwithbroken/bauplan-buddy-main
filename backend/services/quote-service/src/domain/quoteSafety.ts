export type StoredQuoteStatus =
  | 'DRAFT'
  | 'SENT'
  | 'APPROVED'
  | 'REJECTED'
  | 'CONVERTED';

export type QuoteStatusResolution =
  | { ok: true; status: StoredQuoteStatus }
  | { ok: false };

const PATCH_STATUS_MAP: Record<string, StoredQuoteStatus> = {
  draft: 'DRAFT',
  sent: 'SENT',
  accepted: 'APPROVED',
  rejected: 'REJECTED',
};

export const resolveQuotePatchStatus = (
  requestedStatus: unknown,
  currentStatus: StoredQuoteStatus,
): QuoteStatusResolution => {
  if (requestedStatus === undefined) {
    return { ok: true, status: currentStatus };
  }

  if (typeof requestedStatus !== 'string') {
    return { ok: false };
  }

  const status = PATCH_STATUS_MAP[requestedStatus.trim().toLowerCase()];
  return status ? { ok: true, status } : { ok: false };
};

export const buildNextQuoteNumber = (
  existingNumbers: readonly string[],
  year: number,
): string => {
  const prefix = `ANG-${year}-`;
  const highestSequence = existingNumbers.reduce((highest, number) => {
    if (!number.startsWith(prefix)) {
      return highest;
    }

    const sequenceText = number.slice(prefix.length);
    if (!/^\d+$/.test(sequenceText)) {
      return highest;
    }

    return Math.max(highest, Number(sequenceText));
  }, 0);

  return `${prefix}${String(highestSequence + 1).padStart(4, '0')}`;
};

export const buildNextProjectNumber = (
  existingNumbers: readonly string[],
  year: number,
): string => {
  const prefix = `PRJ-${year}-`;
  const highestSequence = existingNumbers.reduce((highest, number) => {
    if (!number.startsWith(prefix)) {
      return highest;
    }

    const sequenceText = number.slice(prefix.length);
    if (!/^\d+$/.test(sequenceText)) {
      return highest;
    }

    return Math.max(highest, Number(sequenceText));
  }, 0);

  return `${prefix}${String(highestSequence + 1).padStart(4, '0')}`;
};

export const isUniqueConstraintCollision = (
  error: unknown,
  requiredTargetParts: readonly string[],
): boolean => {
  if (!error || typeof error !== 'object' || !('code' in error) || error.code !== 'P2002') {
    return false;
  }

  const meta = 'meta' in error && error.meta && typeof error.meta === 'object'
    ? error.meta
    : undefined;
  const target = meta && 'target' in meta ? meta.target : undefined;

  const normalizedTarget = Array.isArray(target)
    ? target.map(String).join(' ').toLowerCase()
    : typeof target === 'string'
      ? target.toLowerCase()
      : '';

  return requiredTargetParts.every((part) =>
    normalizedTarget.includes(part.toLowerCase()),
  );
};

export const isQuoteNumberCollision = (error: unknown): boolean =>
  isUniqueConstraintCollision(error, ['organizationId', 'number']);

export const isProjectQuoteCollision = (error: unknown): boolean =>
  isUniqueConstraintCollision(error, ['organizationId', 'quoteId']);

export const createWithQuoteNumberRetry = async <T>(
  createQuote: () => Promise<T>,
  maxAttempts = 10,
): Promise<T> => {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      return await createQuote();
    } catch (error) {
      if (!isQuoteNumberCollision(error) || attempt === maxAttempts - 1) {
        throw error;
      }
    }
  }

  throw new Error('Failed to allocate a unique quote number');
};

export const isTerminalConversionJobExpired = (
  status: string,
  updatedAt: string,
  now: number,
  retentionMs: number,
): boolean => {
  if (status !== 'completed' && status !== 'failed') {
    return false;
  }

  const updatedAtMs = Date.parse(updatedAt);
  return !Number.isFinite(updatedAtMs) || now - updatedAtMs >= retentionMs;
};

const TENANT_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export const normalizeTenantId = (value: unknown): string | null => {
  if (typeof value !== 'string') {
    return null;
  }

  const tenantId = value.trim();
  return TENANT_ID_PATTERN.test(tenantId) ? tenantId : null;
};

export const isConversionJobOwnedByTenant = (
  jobTenantId: string,
  requestTenantId: string | undefined,
): boolean => Boolean(requestTenantId) && jobTenantId === requestTenantId;
