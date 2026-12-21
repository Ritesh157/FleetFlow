export interface GoogleConfig {
  clientId: string;
  clientSecret: string;
  /** Must match an authorized redirect URI of the Google OAuth client exactly. */
  redirectUri: string;
}

const LOCAL_REDIRECT_URI = 'http://localhost:3001/api/v1/auth/google/callback';

/** Reads the Google OAuth client settings. Throws at startup if any are missing. */
export function loadGoogleConfig(env: NodeJS.ProcessEnv = process.env): GoogleConfig {
  const clientId = env.GOOGLE_CLIENT_ID;
  const clientSecret = env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error('GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set.');
  }
  const production = env.NODE_ENV === 'production';
  const redirectUri = env.GOOGLE_REDIRECT_URI || (production ? '' : LOCAL_REDIRECT_URI);
  if (!redirectUri) throw new Error('GOOGLE_REDIRECT_URI must be set in production.');
  return { clientId, clientSecret, redirectUri };
}
