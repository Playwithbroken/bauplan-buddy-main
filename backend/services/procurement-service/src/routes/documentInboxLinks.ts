import { Router } from 'express';
import { getPrismaClient, Prisma } from '@bauplan/database';
import { requireProcurementPermission, type ProcurementRequest } from '../middleware/context';
import { loadDocumentInboxLinks } from '../domain/documentInboxLinks';

const router: Router = Router();
const db = getPrismaClient();
router.get('/document-inbox/:id/links', requireProcurementPermission('PROCUREMENT_READ'), async (req: ProcurementRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(req.params.id ?? '') || Object.keys(req.query).length) return res.status(400).json({ error: 'document_links_query_invalid' });
  try {
    const data = await db.$transaction(tx => loadDocumentInboxLinks(tx, req.tenantId!, req.params.id), { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30000 });
    if (!data) return res.status(404).json({ error: 'document_not_found' });
    return res.json({ data });
  } catch {
    return res.status(503).json({ error: 'document_links_unavailable' });
  }
});
export default router;
