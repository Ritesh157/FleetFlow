import express from 'express';
import request from 'supertest';

import { UserRole } from '@fleetflow/shared';
import { AuthError } from './errors';
import { authenticate, requireRole } from './middleware';

const verifyAccess = jest.fn((token: string) => {
  if (token === 'expired') throw new AuthError('TOKEN_EXPIRED', 'Token has expired.');
  const role = token as UserRole;
  return { userId: 'u1', companyId: 'c1', role };
});

const app = express();
app.use(authenticate({ verifyAccess }));
app.get('/admin', requireRole(UserRole.Admin), (_req, res) => void res.json({ ok: true }));
app.get(
  '/dispatch',
  requireRole(UserRole.Admin, UserRole.Dispatcher),
  (_req, res) => void res.json({ ok: true }),
);

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('authenticate', () => {
  it('returns 401 without a token', async () => {
    const res = await request(app).get('/admin').expect(401);
    expect(res.body.code).toBe('UNAUTHENTICATED');
  });

  it('returns 401 for an expired token', async () => {
    const res = await request(app).get('/admin').set(bearer('expired')).expect(401);
    expect(res.body).toEqual({ error: 'Token has expired.', code: 'TOKEN_EXPIRED' });
  });
});

describe('requireRole', () => {
  it('allows a listed role', async () => {
    await request(app).get('/admin').set(bearer(UserRole.Admin)).expect(200);
  });

  it('allows any of several roles', async () => {
    await request(app).get('/dispatch').set(bearer(UserRole.Dispatcher)).expect(200);
    await request(app).get('/dispatch').set(bearer(UserRole.Admin)).expect(200);
  });

  it('returns 403 FORBIDDEN on a role mismatch', async () => {
    const res = await request(app).get('/dispatch').set(bearer(UserRole.Driver)).expect(403);
    expect(res.body).toEqual({
      error: 'You do not have permission to do this.',
      code: 'FORBIDDEN',
    });
  });

  it('returns 401 when nothing has authenticated the request', async () => {
    const bare = express();
    bare.get('/x', requireRole(UserRole.Admin), (_req, res) => void res.end());
    await request(bare).get('/x').expect(401);
  });

  it('denies everyone when called with no roles', async () => {
    const none = express();
    none.use(authenticate({ verifyAccess }));
    none.get('/x', requireRole(), (_req, res) => void res.end());
    await request(none).get('/x').set(bearer(UserRole.Admin)).expect(403);
  });
});
