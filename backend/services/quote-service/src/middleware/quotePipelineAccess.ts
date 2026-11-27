import type { NextFunction, Response } from 'express';
import {
  hasQuotePipelinePermission,
  type QuotePipelinePermission,
} from '../domain/quotePipelineAccess';
import type { OrganizationRequest } from './organization';

export const requireQuotePipelinePermission =
  (permission: QuotePipelinePermission) =>
  (
    req: OrganizationRequest,
    res: Response,
    next: NextFunction,
  ) => {
    if (!hasQuotePipelinePermission(req.header('x-role'), permission)) {
      return res.status(403).json({
        error: 'Insufficient quote pipeline permission',
      });
    }
    return next();
  };
