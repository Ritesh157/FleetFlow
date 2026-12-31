import { randomUUID } from 'node:crypto';

import type { RequestHandler } from 'express';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Unique per request. Set by `requestId`; appears in logs and error bodies. */
      id: string;
    }
  }
}

export const REQUEST_ID_HEADER = 'X-Request-Id';

/** Short and made of safe characters only, so a client cannot inject log lines or headers. */
const SAFE_ID = /^[A-Za-z0-9._-]{1,64}$/;

/** Gives every request an id: the caller's `X-Request-Id` if it is safe, otherwise a new UUID. */
export const requestId: RequestHandler = (req, res, next) => {
  const incoming = req.get(REQUEST_ID_HEADER);
  req.id = incoming && SAFE_ID.test(incoming) ? incoming : randomUUID();
  res.set(REQUEST_ID_HEADER, req.id);
  next();
};
