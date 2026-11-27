export type PlatformRole = 'ADMIN' | 'MANAGER' | 'USER' | 'GUEST';

export type ProcurementPermission =
  | 'PROCUREMENT_READ'
  | 'PROJECT_COST_READ'
  | 'DOCUMENT_REPROCESS'
  | 'MASTER_DATA_MANAGE'
  | 'ORDER_CREATE'
  | 'ORDER_APPROVE'
  | 'ORDER_REJECT'
  | 'ORDER_CANCEL'
  | 'ORDER_RESCHEDULE'
  | 'ORDER_AMEND'
  | 'ORDER_FOLLOW_UP'
  | 'ORDER_DISPATCH'
  | 'ORDER_CONFIRMATION_RECORD'
  | 'ORDER_HISTORY'
  | 'RECEIPT_CREATE'
  | 'INVOICE_CREATE'
  | 'INVOICE_APPROVE'
  | 'INVOICE_REJECT'
  | 'INVOICE_HISTORY'
  | 'INVOICE_PAY'
  | 'PRICE_DEVIATION_OVERRIDE'
  | 'MIGRATION_IMPORT';

const permissionsByRole: Record<PlatformRole, readonly ProcurementPermission[]> = {
  ADMIN: [
    'MASTER_DATA_MANAGE',
    'PROCUREMENT_READ',
    'PROJECT_COST_READ',
    'DOCUMENT_REPROCESS',
    'ORDER_CREATE',
    'ORDER_APPROVE',
    'ORDER_REJECT',
    'ORDER_CANCEL',
    'ORDER_RESCHEDULE',
    'ORDER_AMEND',
    'ORDER_FOLLOW_UP',
    'ORDER_DISPATCH',
    'ORDER_CONFIRMATION_RECORD',
    'ORDER_HISTORY',
    'RECEIPT_CREATE',
    'INVOICE_CREATE',
    'INVOICE_APPROVE',
    'INVOICE_REJECT',
    'INVOICE_HISTORY',
    'INVOICE_PAY',
    'PRICE_DEVIATION_OVERRIDE',
    'MIGRATION_IMPORT',
  ],
  MANAGER: [
    'PROCUREMENT_READ',
    'PROJECT_COST_READ',
    'DOCUMENT_REPROCESS',
    'ORDER_CREATE',
    'ORDER_APPROVE',
    'ORDER_REJECT',
    'ORDER_CANCEL',
    'ORDER_RESCHEDULE',
    'ORDER_AMEND',
    'ORDER_FOLLOW_UP',
    'ORDER_DISPATCH',
    'ORDER_CONFIRMATION_RECORD',
    'ORDER_HISTORY',
    'RECEIPT_CREATE',
    'INVOICE_CREATE',
    'INVOICE_APPROVE',
    'INVOICE_REJECT',
    'INVOICE_HISTORY',
  ],
  USER: ['PROCUREMENT_READ', 'RECEIPT_CREATE', 'INVOICE_CREATE'],
  GUEST: [],
};

export const normalizePlatformRole = (
  rawRole: string | null | undefined,
): PlatformRole | null => {
  const role = rawRole?.trim().toUpperCase();
  return role === 'ADMIN' || role === 'MANAGER' || role === 'USER' || role === 'GUEST'
    ? role
    : null;
};

export const hasProcurementPermission = (
  rawRole: string | null | undefined,
  permission: ProcurementPermission,
) => {
  const role = normalizePlatformRole(rawRole);
  return role ? permissionsByRole[role].includes(permission) : false;
};
