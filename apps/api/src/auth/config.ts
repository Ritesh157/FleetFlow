export interface TokenConfig {
  accessSecret: string;
  refreshSecret: string;
  accessTtlSeconds: number;
  refreshTtlSeconds: number;
}

export const ACCESS_TTL_SECONDS = 15 * 60;    // 15-minute
export const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60;  // 7-days

/** RFC 7518 requires an HS256 key of at least 256 bits. */
const MIN_SECRET_LENGTH = 32;

function requireSecret(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (!value || value.length < MIN_SECRET_LENGTH) {
    throw new Error(`${name} must be set to at least ${MIN_SECRET_LENGTH} characters.`);
  }
  return value;
}

/** Reads the signing secrets. Throws at startup rather than signing with a weak key. */
export function loadTokenConfig(env: NodeJS.ProcessEnv = process.env): TokenConfig {
  const accessSecret = requireSecret(env, 'JWT_SECRET');
  const refreshSecret = requireSecret(env, 'JWT_REFRESH_SECRET');
  // With one shared key, a refresh token would pass as an access token.
  if (accessSecret === refreshSecret) {
    throw new Error('JWT_SECRET and JWT_REFRESH_SECRET must be different.');
  }
  return {
    accessSecret,
    refreshSecret,
    accessTtlSeconds: ACCESS_TTL_SECONDS,
    refreshTtlSeconds: REFRESH_TTL_SECONDS,
  };
}
