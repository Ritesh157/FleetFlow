import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import { type ErrorRequestHandler, type Request, Router } from 'express';

import { AuthError } from './errors';
import type { FindSubjectByEmail } from './find-subject';
import type { GoogleClient } from './google-client';
import type { TokenService } from './token-service';

export interface GoogleRouterDeps {
  google: GoogleClient;
  tokens: Pick<TokenService, 'issueTokens'>;
  findByEmail: FindSubjectByEmail;
  /** Sends the sign-in cookie over HTTPS only. Turn off for local HTTP. */
  secureCookie: boolean;
}

export const OAUTH_COOKIE = 'ff_google_oauth';
const COOKIE_MAX_AGE_MS = 10 * 60 * 1000;

function randomToken(): string {
  return randomBytes(32).toString('base64url');
}

/** The state and PKCE verifier saved for this browser when sign-in started. */
function readCookie(req: Request): { state: string; codeVerifier: string } | null {
  const prefix = `${OAUTH_COOKIE}=`;
  const cookie = req.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  const [state, codeVerifier] = cookie?.slice(prefix.length).split('.') ?? [];
  return state && codeVerifier ? { state, codeVerifier } : null;
}

function sameValue(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

const handleAuthError: ErrorRequestHandler = (error, _req, res, next) => {
  if (!(error instanceof AuthError)) return next(error);
  res.status(error.status).json({ error: error.message, code: error.code });
};

/** Google sign-in routes. Mount at `/api/v1/auth`. */
export function createGoogleAuthRouter({
  google,
  tokens,
  findByEmail,
  secureCookie,
}: GoogleRouterDeps): Router {
  const router = Router();
  // Lax, not Strict: the cookie must come back on the redirect from Google.
  const cookieOptions = (path: string) =>
    ({ httpOnly: true, sameSite: 'lax', secure: secureCookie, path }) as const;

  router.get('/google', (req, res) => {
    const state = randomToken();
    const codeVerifier = randomToken();
    const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');

    res.cookie(OAUTH_COOKIE, `${state}.${codeVerifier}`, {
      ...cookieOptions(`${req.baseUrl}/google`),
      maxAge: COOKIE_MAX_AGE_MS,
    });
    res.redirect(google.authUrl(state, codeChallenge));
  });

  router.get('/google/callback', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const saved = readCookie(req);
    res.clearCookie(OAUTH_COOKIE, cookieOptions(`${req.baseUrl}/google`));

    // Proves this browser started the sign-in, so nobody can be signed in by a link.
    const { state, code } = req.query;
    if (!saved || typeof state !== 'string' || !sameValue(state, saved.state)) {
      throw new AuthError('OAUTH_STATE_INVALID', 'Sign-in expired. Start again.', 400);
    }
    // No code means the user cancelled or Google reported an error.
    if (typeof code !== 'string' || !code) {
      throw new AuthError('GOOGLE_SIGN_IN_FAILED', 'Google sign-in failed. Try again.');
    }

    const profile = await google.exchange(code, saved.codeVerifier);
    // Sign-in never creates an account: a user needs a company and a role first.
    const subject = profile.emailIsAuthoritative ? await findByEmail(profile.email) : null;
    if (!subject) {
      throw new AuthError(
        'ACCOUNT_NOT_ALLOWED',
        'This Google account cannot sign in to FleetFlow. Ask your administrator.',
        403,
      );
    }
    res.json(await tokens.issueTokens(subject));
  });

  router.use(handleAuthError);
  return router;
}
