import { documentMoney } from './managementDocument';

export function parseSupplierPayableConfirmation(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !['amount', 'expectedRevision', 'originalSha256', 'reason', 'confirmation'].includes(key))) return null;
  const { amount, expectedRevision, originalSha256 } = input;
  if (input.confirmation !== 'CONFIRM_PAYABLE_FROM_ORIGINAL' || typeof amount !== 'string' || !/^(?:0|[1-9]\d{0,15})\.\d{2}$/.test(amount) || amount === '0.00'
    || typeof expectedRevision !== 'number' || !Number.isInteger(expectedRevision) || expectedRevision < 0 || expectedRevision >= 2147483647
    || typeof originalSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(originalSha256)) return null;
  if (expectedRevision === 0) return input.reason === undefined ? { amount, expectedRevision, originalSha256, reason: null } : null;
  if (typeof input.reason !== 'string' || /[\x00-\x1f\x7f]/.test(input.reason)) return null;
  const reason = input.reason.trim();
  return reason.length >= 5 && reason.length <= 500 ? { amount, expectedRevision, originalSha256, reason } : null;
}

export function presentSupplierPayable(value: { amount: { toString(): string }; revision: number; confirmedAt: Date; reason: string | null }) {
  return { amount: documentMoney(value.amount), revision: value.revision, confirmedAt: value.confirmedAt.toISOString(), reason: value.reason };
}
