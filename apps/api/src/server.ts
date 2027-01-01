import type { Server } from 'node:http';

import { Redis } from 'ioredis';
import mongoose from 'mongoose';

import { createApp } from './app';
import {
  createGoogleClient,
  createTokenService,
  findUserSubject,
  findUserSubjectByEmail,
  loadGoogleConfig,
  loadTokenConfig,
} from './auth';
import { createLogger } from './http';

async function main(): Promise<void> {
  const { MONGODB_URI, REDIS_URL, NODE_ENV, PORT } = process.env;
  if (!MONGODB_URI || !REDIS_URL) throw new Error('MONGODB_URI and REDIS_URL must be set.');

  const logger = createLogger();
  const isProduction = NODE_ENV === 'production';

  // Read config first so a missing secret fails before any connection opens.
  const tokenConfig = loadTokenConfig();
  const googleConfig = loadGoogleConfig();

  await mongoose.connect(MONGODB_URI);
  const redis = new Redis(REDIS_URL);
  redis.on('error', (error: Error) => logger.error('Redis error', { error: error.message }));

  const tokens = createTokenService({
    redis,
    config: tokenConfig,
    findSubject: findUserSubject,
  });
  const app = createApp({
    logger,
    crud: { tokens },
    googleAuth: {
      google: createGoogleClient(googleConfig),
      tokens,
      findByEmail: findUserSubjectByEmail,
      secureCookie: isProduction,
    },
  });

  const port = Number(PORT ?? 3001);
  const server: Server = app.listen(port, () => logger.info('API listening', { port }));

  const shutdown = (signal: string): void => {
    logger.info('Shutting down', { signal });
    server.close(() => {
      void Promise.all([mongoose.disconnect(), redis.quit()]).finally(() => process.exit(0));
    });
    // Do not hang forever on stuck connections.
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
