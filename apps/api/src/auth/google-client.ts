import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';

import { AuthError } from './errors';
import type { GoogleConfig } from './google-config';

export interface GoogleProfile {
  email: string;
  /** True only when Google is the authority on who owns this address. */
  emailIsAuthoritative: boolean;
}

export interface GoogleClient {
  /** The Google consent page to send the browser to. */
  authUrl(state: string, codeChallenge: string): string;
  /** Trades the code from the callback for the signed-in person's verified profile. */
  exchange(code: string, codeVerifier: string): Promise<GoogleProfile>;
}

function isRejectedCode(error: unknown): boolean {
  const status = (error as { response?: { status?: number } }).response?.status;
  return status === 400 || status === 401;
}

export function createGoogleClient({
  clientId,
  clientSecret,
  redirectUri,
}: GoogleConfig): GoogleClient {
  const oauth = new OAuth2Client({ clientId, clientSecret, redirectUri });

  return {
    authUrl(state, codeChallenge) {
      return oauth.generateAuthUrl({
        scope: ['openid', 'email'],
        state,
        code_challenge: codeChallenge,
        code_challenge_method: CodeChallengeMethod.S256,
        prompt: 'select_account',
      });
    },

    async exchange(code, codeVerifier) {
      const failed = new AuthError('GOOGLE_SIGN_IN_FAILED', 'Google sign-in failed. Try again.');
      let idToken: string | null | undefined;
      try {
        ({
          tokens: { id_token: idToken },
        } = await oauth.getToken({ code, codeVerifier }));
      } catch (error) {
        // A bad or reused code is the caller's fault; anything else is ours or Google's.
        throw isRejectedCode(error) ? failed : error;
      }
      if (!idToken) throw failed;

      const ticket = await oauth.verifyIdToken({ idToken, audience: clientId });
      const payload = ticket.getPayload();
      if (!payload?.email) throw failed;

      // Google vouches for Gmail and Workspace addresses. For others, "verified"
      // only means the address was checked once and may since have changed hands.
      const emailIsAuthoritative =
        payload.email_verified === true &&
        (payload.email.toLowerCase().endsWith('@gmail.com') || Boolean(payload.hd));
      return { email: payload.email, emailIsAuthoritative };
    },
  };
}
