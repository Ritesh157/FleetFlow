import { Router } from 'express';

/** Liveness probe for the load balancer. Touches no database, needs no sign-in. */
export function createHealthRouter(): Router {
  const router = Router();
  router.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  return router;
}
