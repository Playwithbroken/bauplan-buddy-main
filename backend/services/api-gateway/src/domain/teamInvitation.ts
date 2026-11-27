export type InvitableRole = 'MANAGER' | 'USER';

export interface TeamInvitationInput {
  email: string;
  name: string;
  role: InvitableRole;
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const parseTeamInvitation = (value: unknown): TeamInvitationInput | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  const allowed = new Set(['email', 'name', 'role', 'confirmation']);
  if (Object.keys(body).some((key) => !allowed.has(key))) return null;
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const role = typeof body.role === 'string' ? body.role.trim().toUpperCase() : '';
  if (!emailPattern.test(email) || email.length > 254 || name.length < 2 || name.length > 200) return null;
  if (role !== 'MANAGER' && role !== 'USER') return null;
  if (body.confirmation !== 'INVITE_TEAM_MEMBER') return null;
  return { email, name, role };
};

export const splitPersonName = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return { firstName: parts.shift() || '', lastName: parts.join(' ') };
};

const hasOnlyKeys = (body: Record<string, unknown>, allowed: string[]) => Object.keys(body).every((key) => allowed.includes(key));

export const parseTeamStatusChange = (value: unknown): 'ACTIVE' | 'INACTIVE' | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (!hasOnlyKeys(body, ['status', 'confirmation']) || body.confirmation !== 'CHANGE_TEAM_MEMBER_STATUS') return null;
  return body.status === 'ACTIVE' || body.status === 'INACTIVE' ? body.status : null;
};

export const parseTeamRoleChange = (value: unknown): InvitableRole | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (!hasOnlyKeys(body, ['role', 'confirmation']) || body.confirmation !== 'CHANGE_TEAM_MEMBER_ROLE') return null;
  return body.role === 'MANAGER' || body.role === 'USER' ? body.role : null;
};
