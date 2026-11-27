import { Prisma, ProjectStatus } from '@bauplan/database';

export class ProjectInputError extends Error {
  constructor(public readonly code: string, public readonly status = 400) { super(code); }
}

const statuses: Record<string, ProjectStatus> = {
  planning: ProjectStatus.PLANNING, active: ProjectStatus.ACTIVE,
  'on-hold': ProjectStatus.PAUSED, paused: ProjectStatus.PAUSED,
  completed: ProjectStatus.COMPLETED, cancelled: ProjectStatus.CANCELLED,
};
const frontendStatuses: Record<ProjectStatus, string> = {
  PLANNING: 'planning', ACTIVE: 'active', PAUSED: 'on-hold',
  COMPLETED: 'completed', CANCELLED: 'cancelled',
};
export function projectStatus(value: unknown): ProjectStatus {
  if (typeof value !== 'string') throw new ProjectInputError('project_status_invalid');
  if ((Object.values(ProjectStatus) as string[]).includes(value)) return value as ProjectStatus;
  if (!Object.hasOwn(statuses, value)) throw new ProjectInputError('project_status_invalid');
  return statuses[value];
}
export function projectId(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value)) {
    throw new ProjectInputError('project_identifier_invalid');
  }
  return value;
}
function projectText(value: unknown, maximum: number, required = false, multiline = true): string | null {
  if (value === null && !required) return null;
  if (typeof value !== 'string' || value.length > maximum
    || (multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/ : /[\u0000-\u001f\u007f\u2028\u2029]/).test(value)) {
    throw new ProjectInputError('project_text_invalid');
  }
  const text = value.trim();
  if (required && !text) throw new ProjectInputError('project_name_required');
  return text || null;
}
export function projectDate(value: unknown): Date | null {
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number(value.slice(0, 4)) < 1900) {
    throw new ProjectInputError('project_date_invalid');
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) throw new ProjectInputError('project_date_invalid');
  return parsed;
}
export function projectDateRange(start: Date | null, end: Date | null) {
  if (start && end && end < start) throw new ProjectInputError('project_date_order_invalid');
}
function projectBudget(value: unknown): Prisma.Decimal | null {
  if (value === null || value === '') return null;
  if (!['number', 'string'].includes(typeof value) || !/^\d+(\.\d{1,2})?$/.test(String(value))) {
    throw new ProjectInputError('project_budget_invalid');
  }
  const amount = new Prisma.Decimal(String(value));
  if (amount.gt('90071992547409.91')) throw new ProjectInputError('project_budget_invalid');
  return amount;
}
export type ProjectFields = {
  name?: string; customerId?: string; quoteId?: string | null;
  description?: string | null; address?: string | null; status?: ProjectStatus;
  budget?: Prisma.Decimal | null; startDate?: Date | null; endDate?: Date | null;
};
export function projectFields(value: unknown, create: boolean): ProjectFields {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ProjectInputError('project_body_invalid');
  const body = value as Record<string, unknown>;
  const allowed = ['name', 'customerId', 'customerName', 'description', 'address', 'status', 'budget', 'startDate', 'endDate', ...(create ? ['quoteId'] : [])];
  if (Object.keys(body).some(key => !allowed.includes(key)) || (!create && !Object.keys(body).some(key => key !== 'customerName'))) {
    throw new ProjectInputError('project_body_invalid');
  }
  const fields: ProjectFields = {};
  if (create || 'name' in body) fields.name = projectText(body.name, 200, true, false)!;
  if (create || 'customerId' in body) fields.customerId = projectId(body.customerId);
  // Accepted for compatibility with the form, never used as authoritative customer data.
  if ('customerName' in body) projectText(body.customerName, 300, false, false);
  if ('description' in body) fields.description = projectText(body.description, 10000);
  if ('address' in body) fields.address = projectText(body.address, 1000) ?? '';
  if ('quoteId' in body) fields.quoteId = body.quoteId === null || body.quoteId === '' ? null : projectId(body.quoteId);
  if ('status' in body) fields.status = projectStatus(body.status);
  if ('budget' in body) fields.budget = projectBudget(body.budget);
  if ('startDate' in body) fields.startDate = projectDate(body.startDate);
  if ('endDate' in body) fields.endDate = projectDate(body.endDate);
  projectDateRange(fields.startDate ?? null, fields.endDate ?? null);
  return fields;
}

export const customerInclude = Prisma.validator<Prisma.BusinessPartnerDefaultArgs>()({
  select: { legalName: true, displayName: true, email: true, legacyAddress: true,
    addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] } },
});
type ProjectRecord = Prisma.ProjectGetPayload<{ include: { customer: typeof customerInclude } }>;
export function presentProject(project: ProjectRecord, financial = true) {
  const { customer, ...record } = project;
  const addresses = customer?.addresses ?? [];
  const billing = addresses.find(address => address.type === 'BILLING')
    ?? addresses.find(address => address.type === 'REGISTERED')
    ?? addresses.find(address => address.isDefault && address.type !== 'DELIVERY')
    ?? addresses.find(address => address.type !== 'DELIVERY');
  const delivery = addresses.find(address => address.type === 'DELIVERY')
    ?? addresses.find(address => address.isDefault) ?? billing;
  const formatted = (address: typeof billing) => address
    ? [address.street, address.additionalLine, `${address.postalCode} ${address.city}`.trim(), address.countryCode].filter(Boolean).join(', ')
    : customer?.legacyAddress ?? undefined;
  // SELF uses an explicit allowlist: neither invoice relations nor future fields
  // may leak through an object spread on the employee's project entry point.
  const visible = financial ? { ...record, budget: project.budget === null ? 0 : Number(project.budget) } : {
    id: project.id, number: project.number, organizationId: project.organizationId, customerId: project.customerId,
    name: project.name, startDate: project.startDate, endDate: project.endDate, archivedAt: project.archivedAt,
    createdAt: project.createdAt, updatedAt: project.updatedAt,
  };
  return { ...visible, status: frontendStatuses[project.status],
    description: project.description ?? '',
    // Older records keep their historical fallback. An explicit empty site stays empty.
    address: project.address ?? formatted(delivery),
    customerName: customer?.displayName ?? customer?.legalName ?? project.customerId,
    customerEmail: customer?.email ?? undefined, customerAddress: formatted(billing),
    billingAddress: formatted(billing), deliveryAddress: formatted(delivery),
    customerAddresses: addresses.map(address => ({ id: address.id, type: String(address.type).toLowerCase(), label: address.label, formatted: formatted(address) })),
  };
}
