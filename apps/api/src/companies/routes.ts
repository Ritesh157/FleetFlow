import { Router, type Request, type Response } from 'express';

import { UserRole } from '@fleetflow/shared';
import { protect, type TokenService } from '../auth';
import { actorOf, idOf, notFound, parse } from '../http';
import { updateCompanyBody } from './schemas';
import { companyService, type CompanyService } from './service';

/**
 * Company endpoints. Mount at `/api/v1/companies`.
 * A user can only reach their own company: any other id answers 404, so ids cannot be probed.
 * Creating a company belongs to registration, and deleting one is not offered.
 */
export function createCompanyRouter(
  tokens: Pick<TokenService, 'verifyAccess'>,
  service: CompanyService = companyService,
): Router {
  const router = Router();

  /** The id in the URL must be the caller's own company. */
  const ownCompany = (req: Request): string => {
    const { companyId } = actorOf(req);
    if (idOf(req) !== companyId) throw notFound('Company not found.');
    return companyId;
  };

  router.get('/:id', protect(tokens), async (req: Request, res: Response) => {
    res.json(await service.get(ownCompany(req)));
  });

  router.patch('/:id', protect(tokens, UserRole.Admin), async (req: Request, res: Response) => {
    const companyId = ownCompany(req);
    res.json(await service.update(companyId, parse(updateCompanyBody, req.body)));
  });

  return router;
}
