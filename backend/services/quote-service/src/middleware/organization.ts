import type { NextFunction, Request, Response } from 'express';
import { normalizeTenantId } from '../domain/quoteSafety';

export interface OrganizationRequest extends Request {
  tenantId?: string;
}

export const organizationContext = (
  req: OrganizationRequest,
  res: Response,
  next: NextFunction,
) => {
  const rawTenantId = req.header('x-tenant-id');

  if (!rawTenantId?.trim()) {
    return res.status(401).json({ error: 'Tenant context is required' });
  }

  const tenantId = normalizeTenantId(rawTenantId);
  if (!tenantId) {
    return res.status(400).json({ error: 'Tenant context is invalid' });
  }

  req.tenantId = tenantId;
  return next();
};
