import type { ErrorRequestHandler, RequestHandler } from 'express';

import { AuthError } from '../auth/errors';
import { HttpError, notFound } from './errors';
import type { Logger } from './logger';

/** Last route in the chain: nothing matched the request. */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(notFound(`Cannot ${req.method} ${req.path}`));
};

interface Answer {
  status: number;
  error: string;
  code: string;
  details?: Record<string, unknown>;
}

/** Errors thrown by express.json() carry a `type` we can recognise. */
function bodyParserType(error: unknown): string | undefined {
  const type = (error as { type?: unknown } | null)?.type;
  return typeof type === 'string' ? type : undefined;
}

function toAnswer(error: unknown): Answer | null {
  if (error instanceof HttpError) {
    return { status: error.status, error: error.message, code: error.code, details: error.details };
  }
  if (error instanceof AuthError) {
    return { status: error.status, error: error.message, code: error.code };
  }
  switch (bodyParserType(error)) {
    case 'entity.parse.failed':
      return { status: 400, error: 'Request body is not valid JSON.', code: 'INVALID_JSON' };
    case 'entity.too.large':
      return { status: 413, error: 'Request body is too large.', code: 'PAYLOAD_TOO_LARGE' };
    default:
      return null;
  }
}

/**
 * The only place errors become responses: `{ error, code, details?, requestId }`.
 * Unknown errors are logged in full but answered with a generic 500, so nothing leaks.
 */
export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    const answer = toAnswer(error);
    if (!answer) {
      logger.error('Unhandled error', {
        requestId: req.id,
        method: req.method,
        path: req.path,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });
    }
    const { status, ...body } = answer ?? {
      status: 500,
      error: 'Internal server error.',
      code: 'INTERNAL_ERROR',
    };
    res.status(status).json({ ...body, requestId: req.id });
  };
}
