export const PROCUREMENT_ROLLOUT_AUTHORIZE_CONFIRMATION =
  'AUTHORIZE_PROCUREMENT_SERVER_ROLLOUT' as const;
export const PROCUREMENT_ROLLOUT_REVOKE_CONFIRMATION =
  'REVOKE_PROCUREMENT_SERVER_ROLLOUT' as const;
export const PROCUREMENT_WRITE_AUTHORIZE_CONFIRMATION =
  'AUTHORIZE_PROCUREMENT_SERVER_WRITES' as const;
export const PROCUREMENT_WRITE_REVOKE_CONFIRMATION =
  'REVOKE_PROCUREMENT_SERVER_WRITES' as const;

type RolloutAction = 'authorize' | 'revoke';
type ParseResult =
  | { ok: true; value: { expectedRevision: number; confirmation: string } }
  | { ok: false; errors: string[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export const parseProcurementRolloutAction = (
  value: unknown,
  action: RolloutAction,
): ParseResult => {
  if (!isRecord(value)) return { ok: false, errors: ['Body must be an object'] };
  const allowed = action === 'authorize'
    ? ['source', 'expectedRevision', 'confirmation']
    : ['expectedRevision', 'confirmation'];
  const errors = Object.keys(value)
    .filter((key) => !allowed.includes(key))
    .map((key) => `Unknown field: ${key}`);
  if (!Number.isInteger(value.expectedRevision) || Number(value.expectedRevision) < 0) {
    errors.push('expectedRevision must be a non-negative integer');
  }
  const expectedConfirmation = action === 'authorize'
    ? PROCUREMENT_ROLLOUT_AUTHORIZE_CONFIRMATION
    : PROCUREMENT_ROLLOUT_REVOKE_CONFIRMATION;
  if (value.confirmation !== expectedConfirmation) {
    errors.push(`confirmation must be ${expectedConfirmation}`);
  }
  return errors.length > 0
    ? { ok: false, errors }
    : {
        ok: true,
        value: {
          expectedRevision: Number(value.expectedRevision),
          confirmation: expectedConfirmation,
        },
      };
};

export const procurementRolloutActive = (receipt: {
  rolloutAuthorizedAt: Date | null;
  rolloutRevokedAt: Date | null;
}) => Boolean(receipt.rolloutAuthorizedAt && !receipt.rolloutRevokedAt);

export const procurementWriteActive = (receipt: {
  rolloutAuthorizedAt: Date | null;
  rolloutRevokedAt: Date | null;
  writeAuthorizedAt: Date | null;
  writeRevokedAt: Date | null;
}) => procurementRolloutActive(receipt) && Boolean(
  receipt.writeAuthorizedAt && !receipt.writeRevokedAt,
);

export const parseProcurementWriteAction = (
  value: unknown,
  action: RolloutAction,
): ParseResult => {
  if (!isRecord(value)) return { ok: false, errors: ['Body must be an object'] };
  const allowed = action === 'authorize'
    ? ['source', 'expectedRevision', 'confirmation']
    : ['expectedRevision', 'confirmation'];
  const errors = Object.keys(value)
    .filter((key) => !allowed.includes(key))
    .map((key) => `Unknown field: ${key}`);
  if (!Number.isInteger(value.expectedRevision) || Number(value.expectedRevision) < 0) {
    errors.push('expectedRevision must be a non-negative integer');
  }
  const expectedConfirmation = action === 'authorize'
    ? PROCUREMENT_WRITE_AUTHORIZE_CONFIRMATION
    : PROCUREMENT_WRITE_REVOKE_CONFIRMATION;
  if (value.confirmation !== expectedConfirmation) {
    errors.push(`confirmation must be ${expectedConfirmation}`);
  }
  return errors.length > 0
    ? { ok: false, errors }
    : {
        ok: true,
        value: {
          expectedRevision: Number(value.expectedRevision),
          confirmation: expectedConfirmation,
        },
      };
};
