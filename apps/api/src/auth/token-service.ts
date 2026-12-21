import { randomUUID } from 'node:crypto';

import type { Redis } from 'ioredis';
import jwt, { type JwtPayload } from 'jsonwebtoken';

import { UserRole } from '@fleetflow/shared';
import type { TokenConfig } from './config';
import { AuthError } from './errors';

/** Who a token pair is for. */
export interface TokenSubject {
  userId: string;
  companyId: string;
  role: UserRole;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

/** Looks up a user as they are now. Returns null if they may no longer sign in. */
export type FindSubject = (userId: string, companyId: string) => Promise<TokenSubject | null>;

export interface TokenServiceDeps {
  redis: Redis;
  config: TokenConfig;
  findSubject: FindSubject;
}

export interface TokenService {
  /** Starts a new session, for example after a successful sign-in. */
  issueTokens(subject: TokenSubject): Promise<TokenPair>;
  /** Checks an access token without touching the database or Redis. */
  verifyAccess(accessToken: string): TokenSubject;
  /** Exchanges a refresh token for a new pair. Each refresh token works once. */
  rotateRefresh(refreshToken: string): Promise<TokenPair>;
  /** Ends the session a refresh token belongs to, for example on sign-out. */
  revokeRefresh(refreshToken: string): Promise<void>;
}

interface RefreshClaims {
  userId: string;
  companyId: string;
  sessionId: string;
  tokenId: string;
}

const ALGORITHM = 'HS256';

/**
 * Swaps the session's current token id for a new one in a single step, so two
 * requests cannot both use the same token. A token that was already swapped out
 * has been copied, so the whole session is deleted.
 * Returns 1 when rotated, 0 when there is no session, -1 on reuse.
 */
const ROTATE_SCRIPT = `
local current = redis.call('GET', KEYS[1])
if not current then return 0 end
if current ~= ARGV[1] then
  redis.call('DEL', KEYS[1])
  return -1
end
redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
return 1
`;

/** One key per session, so a user can be signed in on several devices. */
export function sessionKey(userId: string, sessionId: string): string {
  return `auth:refresh:${userId}:${sessionId}`;
}

function verify(token: string, secret: string): JwtPayload {
  try {
    const payload = jwt.verify(token, secret, { algorithms: [ALGORITHM] });
    if (typeof payload !== 'string') return payload;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new AuthError('TOKEN_EXPIRED', 'Token has expired.');
    }
  }
  throw new AuthError('TOKEN_INVALID', 'Token is not valid.');
}

function claim(payload: JwtPayload, name: string): string {
  const value: unknown = payload[name];
  if (typeof value !== 'string' || !value) {
    throw new AuthError('TOKEN_INVALID', 'Token is not valid.');
  }
  return value;
}

export function createTokenService({ redis, config, findSubject }: TokenServiceDeps): TokenService {
  function signPair(subject: TokenSubject, sessionId: string, tokenId: string): TokenPair {
    const { userId, companyId, role } = subject;
    return {
      accessToken: jwt.sign({ companyId, role }, config.accessSecret, {
        algorithm: ALGORITHM,
        subject: userId,
        expiresIn: config.accessTtlSeconds,
      }),
      refreshToken: jwt.sign({ companyId, sid: sessionId }, config.refreshSecret, {
        algorithm: ALGORITHM,
        subject: userId,
        jwtid: tokenId,
        expiresIn: config.refreshTtlSeconds,
      }),
    };
  }

  function readRefresh(token: string): RefreshClaims {
    const payload = verify(token, config.refreshSecret);
    return {
      userId: claim(payload, 'sub'),
      companyId: claim(payload, 'companyId'),
      sessionId: claim(payload, 'sid'),
      tokenId: claim(payload, 'jti'),
    };
  }

  return {
    async issueTokens(subject) {
      const sessionId = randomUUID();
      const tokenId = randomUUID();
      const pair = signPair(subject, sessionId, tokenId);
      await redis.set(
        sessionKey(subject.userId, sessionId),
        tokenId,
        'EX',
        config.refreshTtlSeconds,
      );
      return pair;
    },

    verifyAccess(accessToken) {
      const payload = verify(accessToken, config.accessSecret);
      const role = claim(payload, 'role');
      if (!(Object.values(UserRole) as string[]).includes(role)) {
        throw new AuthError('TOKEN_INVALID', 'Token is not valid.');
      }
      return {
        userId: claim(payload, 'sub'),
        companyId: claim(payload, 'companyId'),
        role: role as UserRole,
      };
    },

    async rotateRefresh(refreshToken) {
      const { userId, companyId, sessionId, tokenId } = readRefresh(refreshToken);
      const key = sessionKey(userId, sessionId);

      // Read the user again so a removed user or a changed role takes effect now.
      const subject = await findSubject(userId, companyId);
      if (!subject) {
        await redis.del(key);
        throw new AuthError('TOKEN_REVOKED', 'Session has ended. Sign in again.');
      }

      const nextTokenId = randomUUID();
      const rotated = await redis.eval(
        ROTATE_SCRIPT,
        1,
        key,
        tokenId,
        nextTokenId,
        config.refreshTtlSeconds,
      );
      if (rotated !== 1) {
        throw new AuthError('TOKEN_REVOKED', 'Session has ended. Sign in again.');
      }
      return signPair(subject, sessionId, nextTokenId);
    },

    async revokeRefresh(refreshToken) {
      const { userId, sessionId } = readRefresh(refreshToken);
      await redis.del(sessionKey(userId, sessionId));
    },
  };
}
