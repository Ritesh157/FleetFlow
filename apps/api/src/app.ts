import express, { type Express } from 'express';

import { createGoogleAuthRouter, type GoogleRouterDeps, type TokenService } from './auth';
import { createCompanyRouter } from './companies/routes';
import { createDriverRouter } from './drivers/routes';
import {
  createErrorHandler,
  createHealthRouter,
  type Logger,
  notFoundHandler,
  requestId,
} from './http';
import { createUserRouter } from './users/routes';
import { createVehicleRouter } from './vehicles/routes';

export interface AppDeps {
  logger: Logger;
  /** Omit to leave Google sign-in unmounted (for example in tests). */
  googleAuth?: GoogleRouterDeps;
  /** Omit to leave the company, user, vehicle and driver endpoints unmounted. */
  crud?: { tokens: Pick<TokenService, 'verifyAccess'> };
}

export const API_PREFIX = '/api/v1';
const JSON_BODY_LIMIT = '1mb';

/** Builds the Express app without listening, so tests and the server share one setup. */
export function createApp({ logger, googleAuth, crud }: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');

  app.use(requestId);
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.use(API_PREFIX, createHealthRouter());
  if (googleAuth) app.use(`${API_PREFIX}/auth`, createGoogleAuthRouter(googleAuth));
  if (crud) {
    app.use(`${API_PREFIX}/companies`, createCompanyRouter(crud.tokens));
    app.use(`${API_PREFIX}/users`, createUserRouter(crud.tokens));
    app.use(`${API_PREFIX}/vehicles`, createVehicleRouter(crud.tokens));
    app.use(`${API_PREFIX}/drivers`, createDriverRouter(crud.tokens));
  }

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));
  return app;
}
