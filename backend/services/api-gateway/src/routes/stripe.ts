import { Router, type Request, type Response } from 'express';

const router: Router = Router();

const unavailable = (_req: Request, res: Response) => res.status(503).json({
  error: 'Stripe billing is not enabled for this deployment',
});

// Billing is intentionally fail-closed until webhook persistence and a
// reviewed price catalogue are connected. Never create payment sessions from
// untrusted client-side price or customer identifiers.
router.post('/checkout', unavailable);
router.post('/portal', unavailable);
router.post('/webhook', unavailable);

export default router;
