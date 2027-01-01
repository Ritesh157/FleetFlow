import { Router, type Request, type Response } from 'express';

import { UserRole } from '@fleetflow/shared';
import { protect, type TokenService } from '../auth';
import { actorOf, idOf, parse } from '../http';
import { createUserBody, listUsersQuery, updateUserBody } from './schemas';
import { userService, type UserService } from './service';

const { Admin, Dispatcher } = UserRole;

/** User endpoints. Mount at `/api/v1/users`. Admins and dispatchers read; only admins change users. */
export function createUserRouter(
  tokens: Pick<TokenService, 'verifyAccess'>,
  service: UserService = userService,
): Router {
  const router = Router();
  const read = protect(tokens, Admin, Dispatcher);
  const write = protect(tokens, Admin);

  router.get('/', read, async (req: Request, res: Response) => {
    const { companyId } = actorOf(req);
    res.json(await service.list(companyId, parse(listUsersQuery, req.query)));
  });

  router.get('/:id', read, async (req: Request, res: Response) => {
    const { companyId } = actorOf(req);
    res.json(await service.get(companyId, idOf(req)));
  });

  router.post('/', write, async (req: Request, res: Response) => {
    const { companyId } = actorOf(req);
    res.status(201).json(await service.create(companyId, parse(createUserBody, req.body)));
  });

  router.patch('/:id', write, async (req: Request, res: Response) => {
    const { companyId, userId } = actorOf(req);
    const id = idOf(req);
    res.json(await service.update(companyId, userId, id, parse(updateUserBody, req.body)));
  });

  router.delete('/:id', write, async (req: Request, res: Response) => {
    const { companyId, userId } = actorOf(req);
    await service.remove(companyId, userId, idOf(req));
    res.status(204).end();
  });

  return router;
}
