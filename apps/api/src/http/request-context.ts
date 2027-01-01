import type { Request } from 'express';

import type { UserRole } from '@fleetflow/shared';
import { HttpError } from './errors';

/** The signed-in user and their company, as set by `protect`. Controllers read only from here. */
export interface Actor {
  userId: string;
  companyId: string;
  role: UserRole;
}

export function actorOf(req: Request): Actor {
  const { auth, companyId } = req;
  if (!auth || !companyId) {
    throw new HttpError(401, 'UNAUTHENTICATED', 'Authentication required.');
  }
  return { userId: auth.userId, companyId, role: auth.role };
}
