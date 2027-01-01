/** An error that is safe to show the client. Throw it anywhere; the error handler answers it. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export const badRequest = (message: string, details?: Record<string, unknown>) =>
  new HttpError(400, 'BAD_REQUEST', message, details);

export const notFound = (message = 'Resource not found.') =>
  new HttpError(404, 'NOT_FOUND', message);

/** The request is fine, but clashes with existing data (a duplicate, or something still in use). */
export const conflict = (message: string) => new HttpError(409, 'CONFLICT', message);

/** MongoDB error 11000: a unique index rejected the write. */
export function isDuplicateKeyError(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === 11000;
}
