import { Router, type Request, type Response } from 'express';

import { UserRole } from '@fleetflow/shared';
import type { TokenService } from '../auth';
import { protect } from '../auth';
import { actorOf, idOf, parse } from '../http';
import { createVehicleBody, listVehiclesQuery, updateVehicleBody } from './schemas';
import { vehicleService, type VehicleService } from './service';

const { Admin, Dispatcher } = UserRole;

/** Vehicle endpoints. Mount at `/api/v1/vehicles`. Everyone in the company may read; admins and dispatchers write. */
export function createVehicleRouter(
  tokens: Pick<TokenService, 'verifyAccess'>,
  service: VehicleService = vehicleService,
): Router {
  const router = Router();
  const read = protect(tokens);
  const write = protect(tokens, Admin, Dispatcher);

  router.get('/', read, async (req: Request, res: Response) => {
    const { companyId } = actorOf(req);
    res.json(await service.list(companyId, parse(listVehiclesQuery, req.query)));
  });

  router.get('/:id', read, async (req: Request, res: Response) => {
    const { companyId } = actorOf(req);
    res.json(await service.get(companyId, idOf(req)));
  });

  router.post('/', write, async (req: Request, res: Response) => {
    const { companyId } = actorOf(req);
    res.status(201).json(await service.create(companyId, parse(createVehicleBody, req.body)));
  });

  router.patch('/:id', write, async (req: Request, res: Response) => {
    const { companyId } = actorOf(req);
    const id = idOf(req);
    res.json(await service.update(companyId, id, parse(updateVehicleBody, req.body)));
  });

  router.delete('/:id', write, async (req: Request, res: Response) => {
    const { companyId } = actorOf(req);
    await service.remove(companyId, idOf(req));
    res.status(204).end();
  });

  return router;
}
