import express, { type Express, type Router } from 'express';

import type { UserRole } from '@fleetflow/shared';
import { createErrorHandler, silentLogger } from '../http';

/** Valid 24-character ids, so route-parameter validation passes. */
export const ID = {
  company: 'a'.repeat(24),
  otherCompany: 'b'.repeat(24),
  user: 'c'.repeat(24),
  target: 'd'.repeat(24),
};

/** A token verifier for tests: the "token" is simply `role:companyId:userId`. */
export const tokens = {
  verifyAccess: (token: string) => {
    const [role, companyId, userId] = token.split(':');
    return {
      userId: userId ?? ID.user,
      companyId: companyId ?? ID.company,
      role: role as UserRole,
    };
  },
};

/** The Authorization header for a signed-in user. */
export const as = (role: UserRole, companyId = ID.company, userId = ID.user) => ({
  Authorization: `Bearer ${role}:${companyId}:${userId}`,
});

/** A small app with one router and the real error handler, so tests see real error bodies. */
export function appWith(path: string, router: Router): Express {
  const app = express();
  app.use(express.json());
  app.use(path, router);
  app.use(createErrorHandler(silentLogger));
  return app;
}
