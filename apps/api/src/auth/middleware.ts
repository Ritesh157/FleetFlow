import type { NextFunction, Request, RequestHandler, Response } from 'express';

import type { UserRole } from '@fleetflow/shared';
import { AuthError } from './errors';
import type { TokenService, TokenSubject } from './token-service';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set by `authenticate` from a verified access token. */
      auth?: TokenSubject;
      /** Set by `requireTenant`. Controllers must read the company from here, never from the token or body. */
      companyId?: string;
    }
  }
}

function reject(res: Response, status: number, error: string, code: string): void {
  res.status(status).json({ error, code });
}

/** Reads `Authorization: Bearer <access_token>` and sets `req.auth`. 401 if missing or invalid. */
export function authenticate(tokens: Pick<TokenService, 'verifyAccess'>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      reject(res, 401, 'Missing access token.', 'UNAUTHENTICATED');
      return;
    }
    try {
      req.auth = tokens.verifyAccess(token);
    } catch (error) {
      if (error instanceof AuthError) {
        reject(res, error.status, error.message, error.code);
        return;
      }
      next(error);
      return;
    }
    next();
  };
}

/**
 * Allows the request only if the signed-in user has one of `roles`.
 * Must run after `authenticate`. 401 if nobody is signed in, 403 `FORBIDDEN` on a role mismatch.
 */
export function requireRole(...roles: UserRole[]): RequestHandler {
  const allowed = new Set<UserRole>(roles);
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth) {
      reject(res, 401, 'Authentication required.', 'UNAUTHENTICATED');
      return;
    }
    if (!allowed.has(req.auth.role)) {
      reject(res, 403, 'You do not have permission to do this.', 'FORBIDDEN');
      return;
    }
    next();
  };
}

/**
 * Tenant isolation: copies the company from the verified token onto `req.companyId`.
 * Must run after `authenticate` and before every controller. 401 if there is no company.
 */
export const requireTenant: RequestHandler = (req, res, next) => {
  const companyId = req.auth?.companyId;
  if (!companyId) {
    reject(res, 401, 'Company could not be determined.', 'UNAUTHENTICATED');
    return;
  }
  req.companyId = companyId;
  next();
};

/**
 * The full chain for a protected route: authenticate, attach the tenant, then check roles
 * (when any are given). Mount it ahead of every controller.
 */
export function protect(
  tokens: Pick<TokenService, 'verifyAccess'>,
  ...roles: UserRole[]
): RequestHandler[] {
  const chain = [authenticate(tokens), requireTenant];
  return roles.length > 0 ? [...chain, requireRole(...roles)] : chain;
}
