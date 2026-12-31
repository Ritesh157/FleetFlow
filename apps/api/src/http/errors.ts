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
