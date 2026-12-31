import express, { type RequestHandler } from 'express';
import request from 'supertest';

import { AuthError } from '../auth/errors';
import { createErrorHandler, notFoundHandler } from './error-handler';
import { badRequest, HttpError } from './errors';
import type { Logger } from './logger';
import { requestId } from './request-id';

function setup(handler: RequestHandler) {
  const logger: Logger = { info: jest.fn(), error: jest.fn() };
  const app = express();
  app.use(requestId);
  app.get('/boom', handler);
  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));
  return { app, logger };
}

describe('error handler', () => {
  it('answers an HttpError with its status, code and details', async () => {
    const { app, logger } = setup(() => {
      throw new HttpError(409, 'CONFLICT', 'Already exists.', { field: 'email' });
    });
    const res = await request(app).get('/boom').expect(409);
    expect(res.body).toEqual({
      error: 'Already exists.',
      code: 'CONFLICT',
      details: { field: 'email' },
      requestId: res.headers['x-request-id'],
    });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('builds common errors with the helpers', async () => {
    const { app } = setup(() => {
      throw badRequest('Bad input.');
    });
    const res = await request(app).get('/boom').expect(400);
    expect(res.body.code).toBe('BAD_REQUEST');
  });

  it('answers an AuthError with its own status and code', async () => {
    const { app } = setup(() => {
      throw new AuthError('TOKEN_EXPIRED', 'Token has expired.');
    });
    const res = await request(app).get('/boom').expect(401);
    expect(res.body).toMatchObject({ error: 'Token has expired.', code: 'TOKEN_EXPIRED' });
  });

  it('catches a rejected async handler (Express 5)', async () => {
    const { app } = setup(async () => {
      throw new HttpError(403, 'FORBIDDEN', 'No.');
    });
    await request(app).get('/boom').expect(403);
  });

  it('hides unexpected errors from the client but logs them with the request id', async () => {
    const { app, logger } = setup(() => {
      throw new Error('db password is hunter2');
    });
    const res = await request(app).get('/boom').expect(500);
    expect(res.body).toEqual({
      error: 'Internal server error.',
      code: 'INTERNAL_ERROR',
      requestId: res.headers['x-request-id'],
    });
    expect(JSON.stringify(res.body)).not.toContain('hunter2');
    expect(logger.error).toHaveBeenCalledWith(
      'Unhandled error',
      expect.objectContaining({
        requestId: res.headers['x-request-id'],
        error: 'db password is hunter2',
      }),
    );
  });

  it('copes with a non-Error being thrown', async () => {
    const { app, logger } = setup(() => {
      throw 'just a string';
    });
    await request(app).get('/boom').expect(500);
    expect(logger.error).toHaveBeenCalledWith(
      'Unhandled error',
      expect.objectContaining({ error: 'just a string' }),
    );
  });

  it('hands over to Express when the response has already started', async () => {
    const { app } = setup((_req, res) => {
      res.write('partial');
      throw new Error('late failure');
    });
    // Express closes the connection; the client sees a truncated response, not a second body.
    await request(app)
      .get('/boom')
      .then(
        (res) => expect(res.text).toBe('partial'),
        () => undefined,
      );
  });

  it('answers unknown routes with 404 NOT_FOUND', async () => {
    const { app } = setup(() => undefined);
    const res = await request(app).post('/missing').expect(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });
});
