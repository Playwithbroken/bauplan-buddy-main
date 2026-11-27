import { createClient, type User } from '@supabase/supabase-js';
import type { NextFunction, Request, Response } from 'express';
import { getPrismaClient } from '@bauplan/database';
import { storageBindingMatches, storageInstallation, storageSetupRequestAllowed } from '../domain/companyStorage';

export type GatewayRole = 'ADMIN' | 'MANAGER' | 'USER' | 'GUEST';

export interface GatewayIdentity {
  id: string;
  email: string;
  tenantId: string;
  role: GatewayRole;
  emailVerified: boolean;
  plan?: string;
  stripeCustomerId?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: GatewayIdentity;
    }
  }
}

const safeIdentifier = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/;
const db = getPrismaClient();

const normalizeRole = (value: unknown): GatewayRole | null => {
  const role = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return role === 'ADMIN' || role === 'MANAGER' || role === 'USER' || role === 'GUEST'
    ? role
    : null;
};

export const resolveGatewayIdentity = (user: User): GatewayIdentity | null => {
  const metadata = user.app_metadata ?? {};
  const tenantId = String(metadata.organization_id ?? metadata.tenant_id ?? '').trim();
  const role = normalizeRole(metadata.role);
  if (!user.id || !user.email || !safeIdentifier.test(tenantId) || !role) return null;
  return {
    id: user.id,
    email: user.email,
    tenantId,
    role,
    emailVerified: Boolean(user.email_confirmed_at),
    plan: typeof metadata.plan === 'string' ? metadata.plan : undefined,
    stripeCustomerId: typeof metadata.stripe_customer_id === 'string'
      ? metadata.stripe_customer_id
      : undefined,
  };
};

export const authMiddleware = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const supabaseKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_KEY
  )?.trim();
  if (!supabaseUrl || !supabaseKey) {
    return res.status(503).json({ error: 'Authentication service is not configured' });
  }

  const authorization = req.header('authorization')?.trim() ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  if (!match) return res.status(401).json({ error: 'Bearer token is required' });

  try {
    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await supabase.auth.getUser(match[1]);
    if (error || !data.user) {
      return res.status(401).json({ error: 'Token is invalid or expired' });
    }
    const identity = resolveGatewayIdentity(data.user);
    if (!identity) {
      return res.status(403).json({ error: 'Tenant and role claims are required' });
    }
    if (!identity.emailVerified) {
      return res.status(403).json({ error: { message: 'Bitte bestätigen Sie zuerst Ihre E-Mail-Adresse.' } });
    }
    const mirroredIdentity = await db.user.findFirst({ where: { supabaseId: identity.id, organizationId: identity.tenantId }, select: { status: true, role: true, organization: { select: { storageConfirmation: true, storageSelectionRequired: true } } } });
    if (!mirroredIdentity || mirroredIdentity.status !== 'ACTIVE') {
      return res.status(403).json({ error: { message: 'Dieses Firmenkonto ist nicht aktiv.' } });
    }
    if (mirroredIdentity.role !== identity.role) {
      return res.status(403).json({ error: { message: 'Die Berechtigungen wurden geändert. Bitte melden Sie sich erneut an.' } });
    }
    if (!storageBindingMatches(mirroredIdentity.organization?.storageConfirmation ?? null, storageInstallation(process.env))) {
      return res.status(409).json({ error: { code: 'storage_migration_required', message: 'Der bestätigte Speicherort passt nicht zur Installation. Eine geprüfte Datenübernahme ist erforderlich.' } });
    }
    if (mirroredIdentity.organization?.storageSelectionRequired && !mirroredIdentity.organization.storageConfirmation &&
      !storageSetupRequestAllowed(req.method, req.originalUrl.split('?')[0])) {
      return res.status(409).json({ error: { code: 'storage_selection_required', message: 'Bitte zuerst den Speicherort in der Firmeneinrichtung bestätigen.' } });
    }
    req.user = identity;
    return next();
  } catch {
    return res.status(503).json({ error: 'Authentication service is unavailable' });
  }
};
