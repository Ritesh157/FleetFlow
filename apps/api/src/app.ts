import express, { type Express } from 'express';

import { createGoogleAuthRouter, type GoogleRouterDeps } from './auth';
import {
  createErrorHandler,
  createHealthRouter,
  type Logger,
  notFoundHandler,
  requestId,
} from './http';

export interface AppDeps {
  logger: Logger;
  /** Omit to leave Google sign-in unmounted (for example in tests). */
  googleAuth?: GoogleRouterDeps;
}

export const API_PREFIX = '/api/v1';
const JSON_BODY_LIMIT = '1mb';

/** Builds the Express app without listening, so tests and the server share one setup. */
export function createApp({ logger, googleAuth }: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');

  app.use(requestId);
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.use(API_PREFIX, createHealthRouter());
  if (googleAuth) app.use(`${API_PREFIX}/auth`, createGoogleAuthRouter(googleAuth));

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));
  return app;
}
