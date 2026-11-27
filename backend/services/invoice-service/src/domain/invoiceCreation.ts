import { createHash } from 'node:crypto';

const keyPattern = /^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/;
const identifier = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

export function parseInvoiceCreationLookup(key: unknown, query: Record<string, unknown>) {
  if (typeof key !== 'string' || !keyPattern.test(key) || Object.keys(query).some(field => !['projectId', 'customerId'].includes(field))) return null;
  const { projectId, customerId } = query;
  if (typeof projectId !== 'string' || !identifier.test(projectId) || typeof customerId !== 'string' || !identifier.test(customerId)) return null;
  return { creationIdempotencyKey: key, projectId, customerId };
}

// Object key order is not a business change; array order (invoice positions) is.
// Hash the entire JSON request, including currently unsupported optional fields,
// rather than silently replaying a different request that happens to total alike.
function canonical(value: unknown, depth = 0): unknown {
  if (depth > 24) throw new Error('invoice_creation_request_too_deep');
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (Array.isArray(value)) return value.map(item => canonical(item, depth + 1));
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical((value as Record<string, unknown>)[key], depth + 1)]));
  }
  throw new Error('invoice_creation_request_not_json');
}

export function invoiceCreationAttempt(body: unknown, actorId: string) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || !actorId) return null;
  const { idempotencyKey, ...request } = body as Record<string, unknown>;
  if (typeof idempotencyKey !== 'string' || !keyPattern.test(idempotencyKey)) return null;
  try {
    const requestHash = createHash('sha256').update(JSON.stringify(canonical({ version: 1, actorId, request }))).digest('hex');
    return { idempotencyKey, requestHash };
  } catch { return null; }
}

export class InvoiceCreationConflict extends Error {
  constructor() { super('invoice_creation_idempotency_conflict'); }
}

export function assertInvoiceCreationReplay(saved: { creationRequestHash: string | null }, requestHash: string) {
  if (saved.creationRequestHash !== requestHash) throw new InvoiceCreationConflict();
}
