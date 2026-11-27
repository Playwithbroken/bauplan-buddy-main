import { Router } from 'express';
import { readQuoteTenderOrigin, tenderComparisonTitle } from '@bauplan/common';
import type { OrganizationRequest } from '../middleware/organization';
import { requireQuotePipelinePermission } from '../middleware/quotePipelineAccess';

export function createCalculationHistoryRouter(db: { quoteItem: { findMany: (args: any) => Promise<any[]> } }): Router {
  const router = Router();
  router.get('/', requireQuotePipelinePermission('CALCULATION_HISTORY_READ'), async (req: OrganizationRequest, res) => {
    if (!req.tenantId) return res.status(401).json({ error: 'Tenant context is required' });
    const after = req.query.after;
    if (after !== undefined && (typeof after !== 'string' || !/^[a-zA-Z0-9-]{1,100}$/.test(after))) {
      return res.status(400).json({ error: 'Invalid history cursor' });
    }
    try {
      // No client-supplied organization, arbitrary metadata, costs or draft
      // quotes. Every page is filtered through the authenticated tenant.
      const items = await db.quoteItem.findMany({
        where: {
          ...(after ? { id: { gt: after } } : {}),
          quantity: { gt: 0 }, unitPrice: { gt: 0 },
          quote: { organizationId: req.tenantId, status: { in: ['APPROVED', 'CONVERTED'] }, currency: 'EUR' },
        },
        orderBy: { id: 'asc' }, take: 201,
        select: {
          id: true, position: true, description: true, unit: true, quantity: true, unitPrice: true, metadata: true,
          quote: { select: { id: true, number: true, createdAt: true, customer: { select: { legalName: true, displayName: true } } } },
        },
      });
      const page = items.slice(0, 200);
      const records = page.flatMap(item => {
        const metadata = item.metadata && typeof item.metadata === 'object' && !Array.isArray(item.metadata) ? item.metadata : {};
        // Do not teach the estimator undiscounted EPs as final accepted prices.
        // Effective document-term allocation needs a separate history model.
        if (metadata.documentAdjustment != null || ['note', 'optional'].includes(metadata.positionType) || !item.unit?.trim() || !item.description?.trim()) return [];
        const title = typeof metadata.positionTitle === 'string' && metadata.positionTitle.trim() ? metadata.positionTitle.trim() : item.description.split('\n')[0].slice(0, 200);
        const comparisonTitle = tenderComparisonTitle(readQuoteTenderOrigin(metadata.tenderOrigin), title, item.description);
        return [{
          id: `central-quote-${item.id}`, kind: 'experience', origin: 'central-quote',
          sourceProjectId: item.quote.id, sourceProjectName: item.quote.number,
          sourceCustomerName: item.quote.customer.displayName || item.quote.customer.legalName,
          lineItem: {
            ordinal: String(item.position),
            title,
            description: item.description, quantity: Number(item.quantity), unit: item.unit, type: 'normal',
          },
          ...(comparisonTitle ? { comparisonTitle } : {}),
          // These are accepted sales prices, NOT actual procurement/labor costs.
          recipe: { explicitUnitPrice: Number(item.unitPrice) },
          acceptedAt: item.quote.createdAt.toISOString(),
        }];
      });
      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({ data: {
        records, nextCursor: items.length > 200 ? page[page.length - 1].id : null,
        basis: 'accepted-quote-sales-prices',
      } });
    } catch {
      return res.status(500).json({ error: 'Calculation history could not be loaded' });
    }
  });
  return router;
}
