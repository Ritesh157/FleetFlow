/**
 * Local server for trying Google sign-in by hand until the Express app exists
 * (P7-1). Run `pnpm --filter api auth:dev`, then open the printed address.
 */
import express from 'express';
import { Redis } from 'ioredis';
import mongoose from 'mongoose';

import {
  createGoogleAuthRouter,
  createGoogleClient,
  createTokenService,
  findUserSubject,
  findUserSubjectByEmail,
  loadGoogleConfig,
  loadTokenConfig,
} from '../auth';

async function main(): Promise<void> {
  const { MONGODB_URI, REDIS_URL, NODE_ENV } = process.env;
  if (NODE_ENV === 'production') throw new Error('auth-dev is for local use only.');
  if (!MONGODB_URI || !REDIS_URL) throw new Error('MONGODB_URI and REDIS_URL must be set.');

  const google = createGoogleClient(loadGoogleConfig());
  const config = loadTokenConfig();
  await mongoose.connect(MONGODB_URI);
  const tokens = createTokenService({
    redis: new Redis(REDIS_URL),
    config,
    findSubject: findUserSubject,
  });

  const app = express();
  app.use(
    '/api/v1/auth',
    createGoogleAuthRouter({
      google,
      tokens,
      findByEmail: findUserSubjectByEmail,
      secureCookie: false,
    }),
  );
  app.listen(3001, 'localhost', () => {
    console.log('Open http://localhost:3001/api/v1/auth/google');
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
