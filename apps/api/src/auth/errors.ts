export type AuthErrorCode =
  | 'TOKEN_EXPIRED'
  | 'TOKEN_INVALID'
  | 'TOKEN_REVOKED'
  | 'OAUTH_STATE_INVALID'
  | 'GOOGLE_SIGN_IN_FAILED'
  | 'ACCOUNT_NOT_ALLOWED';

/** A rejected sign-in or token. Callers answer with `status` and `{ error: message, code }`. */
export class AuthError extends Error {
  constructor(
    readonly code: AuthErrorCode,
    message: string,
    readonly status: 400 | 401 | 403 = 401,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}
