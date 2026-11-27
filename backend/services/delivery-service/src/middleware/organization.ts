import type { NextFunction, Request, Response } from 'express';

export type DeliveryRole = 'ADMIN' | 'MANAGER' | 'USER';
export interface OrganizationRequest extends Request { tenantId?: string; actorId?: string; actorRole?: DeliveryRole }
const identifier = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

export const organizationContext = (req: OrganizationRequest, res: Response, next: NextFunction) => {
  const tenantId = req.header('x-tenant-id')?.trim();
  const actorId = req.header('x-user-id')?.trim();
  const role = req.header('x-role')?.trim().toUpperCase();
  if (!tenantId || !actorId || !role) return res.status(401).json({ error: 'Authenticated delivery context is required' });
  if (!identifier.test(tenantId) || !identifier.test(actorId) || !new Set(['ADMIN', 'MANAGER', 'USER']).has(role)) return res.status(400).json({ error: 'Delivery context is invalid' });
  req.tenantId = tenantId; req.actorId = actorId; req.actorRole = role as DeliveryRole;
  return next();
};

export const requireDeliveryRole = (...roles: DeliveryRole[]) => (req: OrganizationRequest, res: Response, next: NextFunction) =>
  req.actorRole && roles.includes(req.actorRole) ? next() : res.status(403).json({ error: 'Insufficient delivery permission' });
