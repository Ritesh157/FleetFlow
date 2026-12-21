import { Redis } from 'ioredis';
import jwt from 'jsonwebtoken';
import mongoose, { Types } from 'mongoose';

import { UserRole } from '@fleetflow/shared';
import { UserModel } from '../models';
import { ACCESS_TTL_SECONDS, loadTokenConfig, REFRESH_TTL_SECONDS } from './config';
import { findUserSubject } from './find-subject';
import { createTokenService, sessionKey, type TokenSubject } from './token-service';

// Needs `docker compose up -d`. Uses its own Redis database and MongoDB database.
const REDIS_URL = process.env.TEST_REDIS_URL ?? 'redis://localhost:6379/15';
const MONGODB_URI = process.env.TEST_MONGODB_URI ?? 'mongodb://localhost:27017/fleetflow_test_auth';

const config = loadTokenConfig({
  JWT_SECRET: 'a'.repeat(64),
  JWT_REFRESH_SECRET: 'b'.repeat(64),
});

const subject: TokenSubject = {
  userId: new Types.ObjectId().toString(),
  companyId: new Types.ObjectId().toString(),
  role: UserRole.Dispatcher,
};

let redis: Redis;
let current: TokenSubject | null;
const service = () => createTokenService({ redis, config, findSubject: async () => current });

const sessionKeys = () => redis.keys(sessionKey(subject.userId, '*'));

beforeAll(async () => {
  redis = new Redis(REDIS_URL);
  await mongoose.connect(MONGODB_URI);
  await UserModel.init();
});

beforeEach(() => {
  current = subject;
});

afterEach(async () => {
  const keys = await sessionKeys();
  if (keys.length) await redis.del(...keys);
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  await redis.quit();
});

describe('loadTokenConfig', () => {
  const long = 'x'.repeat(32);

  it.each([
    ['a missing access secret', { JWT_REFRESH_SECRET: long }],
    ['a short refresh secret', { JWT_SECRET: long, JWT_REFRESH_SECRET: 'short' }],
    ['two equal secrets', { JWT_SECRET: long, JWT_REFRESH_SECRET: long }],
  ])('rejects %s', (_name, env) => {
    expect(() => loadTokenConfig(env)).toThrow(/JWT_/);
  });
});

describe('issueTokens and verifyAccess', () => {
  it('issues an access token that identifies the user', async () => {
    const { accessToken } = await service().issueTokens(subject);

    expect(service().verifyAccess(accessToken)).toEqual(subject);
  });

  it('gives the tokens their lifetimes and stores the session in Redis', async () => {
    const pair = await service().issueTokens(subject);

    const lifetime = (token: string) => {
      const { exp, iat } = jwt.decode(token) as { exp: number; iat: number };
      return exp - iat;
    };
    expect(lifetime(pair.accessToken)).toBe(ACCESS_TTL_SECONDS);
    expect(lifetime(pair.refreshToken)).toBe(REFRESH_TTL_SECONDS);
    const [key] = await sessionKeys();
    expect(await redis.ttl(key!)).toBeGreaterThan(REFRESH_TTL_SECONDS - 60);
  });

  it('reports an expired access token', () => {
    const expired = jwt.sign(
      { companyId: subject.companyId, role: subject.role, exp: 1 },
      config.accessSecret,
      { subject: subject.userId },
    );

    expect(() => service().verifyAccess(expired)).toThrow(
      expect.objectContaining({ code: 'TOKEN_EXPIRED', status: 401 }),
    );
  });

  const forged = (payload: object, secret: string, options: jwt.SignOptions = {}) =>
    jwt.sign(payload, secret, { subject: subject.userId, ...options });
  const claims = { companyId: subject.companyId, role: subject.role };

  it.each([
    ['garbage', 'not-a-token'],
    ['a wrong signature', forged(claims, 'c'.repeat(64))],
    ['an unsigned token', forged(claims, '', { algorithm: 'none' })],
    ['another algorithm', forged(claims, config.accessSecret, { algorithm: 'HS512' })],
    ['an unknown role', forged({ ...claims, role: 'owner' }, config.accessSecret)],
    ['a missing company', forged({ role: subject.role }, config.accessSecret)],
  ])('rejects %s', (_name, token) => {
    expect(() => service().verifyAccess(token)).toThrow(
      expect.objectContaining({ code: 'TOKEN_INVALID' }),
    );
  });

  it('does not accept a refresh token as an access token', async () => {
    const { refreshToken } = await service().issueTokens(subject);

    expect(() => service().verifyAccess(refreshToken)).toThrow(
      expect.objectContaining({ code: 'TOKEN_INVALID' }),
    );
  });
});

describe('rotateRefresh', () => {
  it('returns a new working pair', async () => {
    const first = await service().issueTokens(subject);
    const second = await service().rotateRefresh(first.refreshToken);
    const third = await service().rotateRefresh(second.refreshToken);

    expect(second.refreshToken).not.toBe(first.refreshToken);
    expect(service().verifyAccess(third.accessToken)).toEqual(subject);
  });

  it('ends the session when a used token is presented again', async () => {
    const first = await service().issueTokens(subject);
    const second = await service().rotateRefresh(first.refreshToken);

    await expect(service().rotateRefresh(first.refreshToken)).rejects.toMatchObject({
      code: 'TOKEN_REVOKED',
    });
    await expect(service().rotateRefresh(second.refreshToken)).rejects.toMatchObject({
      code: 'TOKEN_REVOKED',
    });
  });

  it('lets only one of two simultaneous requests use a token', async () => {
    const { refreshToken } = await service().issueTokens(subject);

    const results = await Promise.allSettled([
      service().rotateRefresh(refreshToken),
      service().rotateRefresh(refreshToken),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  });

  it('keeps other sessions of the same user signed in', async () => {
    const laptop = await service().issueTokens(subject);
    const phone = await service().issueTokens(subject);
    await service().revokeRefresh(laptop.refreshToken);

    await expect(service().rotateRefresh(phone.refreshToken)).resolves.toBeDefined();
  });

  it("uses the user's current role", async () => {
    const { refreshToken } = await service().issueTokens(subject);
    current = { ...subject, role: UserRole.Driver };

    const { accessToken } = await service().rotateRefresh(refreshToken);

    expect(service().verifyAccess(accessToken).role).toBe(UserRole.Driver);
  });

  it('ends the session of a removed user', async () => {
    const { refreshToken } = await service().issueTokens(subject);
    current = null;

    await expect(service().rotateRefresh(refreshToken)).rejects.toMatchObject({
      code: 'TOKEN_REVOKED',
    });
    expect(await sessionKeys()).toEqual([]);
  });

  it('rejects an access token', async () => {
    const { accessToken } = await service().issueTokens(subject);

    await expect(service().rotateRefresh(accessToken)).rejects.toMatchObject({
      code: 'TOKEN_INVALID',
    });
  });
});

describe('revokeRefresh', () => {
  it('stops the token from being used', async () => {
    const { refreshToken } = await service().issueTokens(subject);
    await service().revokeRefresh(refreshToken);

    await expect(service().rotateRefresh(refreshToken)).rejects.toMatchObject({
      code: 'TOKEN_REVOKED',
    });
  });
});

describe('findUserSubject', () => {
  it('finds a user only within their own company', async () => {
    const user = await UserModel.create({
      companyId: subject.companyId,
      name: 'Test Admin',
      email: 'admin@fleetflow.example',
      role: UserRole.Admin,
    });
    const userId = user._id.toString();

    expect(await findUserSubject(userId, subject.companyId)).toEqual({
      userId,
      companyId: subject.companyId,
      role: UserRole.Admin,
    });
    expect(await findUserSubject(userId, new Types.ObjectId().toString())).toBeNull();
  });
});
