import express from 'express';
import request from 'supertest';

import { REQUEST_ID_HEADER, requestId } from './request-id';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const app = express();
app.use(requestId);
app.get('/id', (req, res) => {
  res.json({ id: req.id });
});

describe('requestId', () => {
  it('generates a UUID and returns it in the response header', async () => {
    const res = await request(app).get('/id').expect(200);
    expect(res.body.id).toMatch(UUID);
    expect(res.headers['x-request-id']).toBe(res.body.id);
  });

  it('reuses a safe id sent by the caller', async () => {
    const res = await request(app).get('/id').set(REQUEST_ID_HEADER, 'trace-123.abc_X').expect(200);
    expect(res.body.id).toBe('trace-123.abc_X');
    expect(res.headers['x-request-id']).toBe('trace-123.abc_X');
  });

  it.each(['has space', 'semi;colon', 'a'.repeat(65), '<script>'])(
    'replaces an unsafe id (%s)',
    async (bad) => {
      const res = await request(app).get('/id').set(REQUEST_ID_HEADER, bad).expect(200);
      expect(res.body.id).toMatch(UUID);
    },
  );

  it('gives each request its own id', async () => {
    const [a, b] = await Promise.all([request(app).get('/id'), request(app).get('/id')]);
    expect(a.body.id).not.toBe(b.body.id);
  });
});
