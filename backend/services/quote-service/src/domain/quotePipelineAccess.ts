export type QuotePipelinePermission =
  | 'PIPELINE_UPDATE'
  | 'SETTINGS_UPDATE'
  | 'PILOT_GOVERNANCE_UPDATE'
  | 'PILOT_ROLLOUT_AUTHORIZE'
  | 'QUOTE_DISPATCH_READ'
  | 'QUOTE_DISPATCH_SEND'
  | 'CALCULATION_HISTORY_READ'
  | 'QUOTE_DRAFT_UPDATE'
  | 'QUOTE_REVISION_CREATE'
  | 'QUOTE_STATUS_UPDATE';

export type PlatformRole = 'ADMIN' | 'MANAGER' | 'USER' | 'GUEST';

const permissionsByRole: Record<
  PlatformRole,
  readonly QuotePipelinePermission[]
> = {
  ADMIN: [
    'PIPELINE_UPDATE',
    'SETTINGS_UPDATE',
    'PILOT_GOVERNANCE_UPDATE',
    'PILOT_ROLLOUT_AUTHORIZE',
    'QUOTE_DISPATCH_READ',
    'QUOTE_DISPATCH_SEND',
    'CALCULATION_HISTORY_READ',
    'QUOTE_DRAFT_UPDATE',
    'QUOTE_REVISION_CREATE',
    'QUOTE_STATUS_UPDATE',
  ],
  MANAGER: ['PIPELINE_UPDATE', 'SETTINGS_UPDATE', 'PILOT_GOVERNANCE_UPDATE', 'QUOTE_DISPATCH_READ', 'QUOTE_DISPATCH_SEND', 'CALCULATION_HISTORY_READ', 'QUOTE_DRAFT_UPDATE', 'QUOTE_STATUS_UPDATE', 'QUOTE_REVISION_CREATE'],
  USER: ['PIPELINE_UPDATE', 'QUOTE_DISPATCH_READ', 'CALCULATION_HISTORY_READ', 'QUOTE_DRAFT_UPDATE'],
  GUEST: [],
};

export const normalizePlatformRole = (
  rawRole: string | null | undefined,
): PlatformRole | null => {
  const normalized = rawRole?.trim().toUpperCase();
  return normalized === 'ADMIN' ||
    normalized === 'MANAGER' ||
    normalized === 'USER' ||
    normalized === 'GUEST'
    ? normalized
    : null;
};

export const hasQuotePipelinePermission = (
  rawRole: string | null | undefined,
  permission: QuotePipelinePermission,
) => {
  const role = normalizePlatformRole(rawRole);
  return role ? permissionsByRole[role].includes(permission) : false;
};
