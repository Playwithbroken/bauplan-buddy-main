import type { NextFunction, Request, Response } from 'express';
import {
  hasProcurementPermission,
  normalizePlatformRole,
  type PlatformRole,
  type ProcurementPermission,
} from '../domain/procurementAccess';

export interface ProcurementRequest extends Request {
  tenantId?: string;
  actorId?: string;
  actorRole?: PlatformRole;
}

const safeIdentifier = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/;

export const procurementContext = (
  req: ProcurementRequest,
  res: Response,
  next: NextFunction,
) => {
  const tenantId = req.header('x-tenant-id')?.trim();
  const actorId = req.header('x-user-id')?.trim();
  const actorRole = normalizePlatformRole(req.header('x-role'));

  if (!tenantId || !actorId || !actorRole) {
    return res.status(401).json({ error: 'Authenticated procurement context is required' });
  }
  if (!safeIdentifier.test(tenantId) || !safeIdentifier.test(actorId)) {
    return res.status(400).json({ error: 'Procurement context is invalid' });
  }

  req.tenantId = tenantId;
  req.actorId = actorId;
  req.actorRole = actorRole;
  return next();
};

export const requireProcurementPermission = (permission: ProcurementPermission) =>
  (req: ProcurementRequest, res: Response, next: NextFunction) => {
    if (!hasProcurementPermission(req.actorRole, permission)) {
      return res.status(403).json({ error: 'Insufficient procurement permission' });
    }
    return next();
  };
