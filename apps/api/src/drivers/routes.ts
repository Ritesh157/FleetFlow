import { Router, type Request, type Response } from 'express';

import { UserRole } from '@fleetflow/shared';
import { protect, type TokenService } from '../auth';
import { actorOf, idOf, notFound, parse } from '../http';
import { createDriverBody, listDriversQuery, updateDriverBody } from './schemas';
import { driverService, type DriverService } from './service';

const { Admin, Dispatcher, Driver } = UserRole;

/**
 * Driver endpoints. Mount at `/api/v1/drivers`.
 * Admins and dispatchers manage drivers. A driver may read only their own profile.
 */
export function createDriverRouter(
  tokens: Pick<TokenService, 'verifyAccess'>,
  service: DriverService = driverService,
): Router {
  const router = Router();
  const manage = protect(tokens, Admin, Dispatcher);

  router.get('/', manage, async (req: Request, res: Response) => {
    const { companyId } = actorOf(req);
    res.json(await service.list(companyId, parse(listDriversQuery, req.query)));
  });

  router.get('/:id', protect(tokens), async (req: Request, res: Response) => {
    const { companyId, userId, role } = actorOf(req);
    const driver = await service.get(companyId, idOf(req));
    // Someone else's profile looks exactly like a missing one.
    if (role === Driver && String(driver.userId) !== userId) throw notFound('Driver not found.');
    res.json(driver);
  });

  router.post('/', manage, async (req: Request, res: Response) => {
    const { companyId } = actorOf(req);
    res.status(201).json(await service.create(companyId, parse(createDriverBody, req.body)));
  });

  router.patch('/:id', manage, async (req: Request, res: Response) => {
    const { companyId } = actorOf(req);
    const id = idOf(req);
    res.json(await service.update(companyId, id, parse(updateDriverBody, req.body)));
  });

  router.delete('/:id', manage, async (req: Request, res: Response) => {
    const { companyId } = actorOf(req);
    await service.remove(companyId, idOf(req));
    res.status(204).end();
  });

  return router;
}
