import request from 'supertest';

import { createApp } from './app';
import type { Logger } from './http';

function setup() {
  const logger: Logger = { info: jest.fn(), error: jest.fn() };
  return { app: createApp({ logger }), logger };
}

describe('GET /api/v1/health', () => {
  it('answers 200 without authentication', async () => {
    const { app } = setup();
    const res = await request(app).get('/api/v1/health').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('not found', () => {
  it('answers unknown paths with the JSON error shape', async () => {
    const { app } = setup();
    const res = await request(app).get('/api/v1/nope').expect(404);
    expect(res.body).toEqual({
      error: 'Cannot GET /api/v1/nope',
      code: 'NOT_FOUND',
      requestId: res.headers['x-request-id'],
    });
  });
});

describe('body parsing errors', () => {
  it('answers malformed JSON with 400 INVALID_JSON', async () => {
    const { app } = setup();
    const res = await request(app)
      .post('/api/v1/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":')
      .expect(400);
    expect(res.body.code).toBe('INVALID_JSON');
    expect(res.body.requestId).toBe(res.headers['x-request-id']);
  });

  it('answers an oversized body with 413', async () => {
    const { app } = setup();
    const res = await request(app)
      .post('/api/v1/health')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ data: 'x'.repeat(2 * 1024 * 1024) }))
      .expect(413);
    expect(res.body.code).toBe('PAYLOAD_TOO_LARGE');
  });
});

describe('company, user, vehicle and driver endpoints', () => {
  const logger: Logger = { info: jest.fn(), error: jest.fn() };
  const tokens = { verifyAccess: jest.fn() };

  it('is left unmounted unless `crud` is given', async () => {
    const { app } = setup();
    await request(app).get('/api/v1/vehicles').expect(404);
  });

  it.each(['companies/' + 'a'.repeat(24), 'users', 'vehicles', 'drivers'])(
    'mounts /api/v1/%s behind authentication',
    async (path) => {
      const app = createApp({ logger, crud: { tokens } });
      const res = await request(app).get(`/api/v1/${path}`).expect(401);
      expect(res.body.code).toBe('UNAUTHENTICATED');
    },
  );
});
