import express, { type Request, type Response } from 'express';
import request from 'supertest';

import { UserRole } from '@fleetflow/shared';
import { AuthError } from './errors';
import { authenticate, protect, requireRole, requireTenant } from './middleware';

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

describe('requireTenant', () => {
  it('attaches companyId from the token', async () => {
    const a = express();
    a.use(authenticate({ verifyAccess }), requireTenant);
    a.get('/x', (req, res) => void res.json({ companyId: req.companyId }));
    const res = await request(a).get('/x').set(bearer(UserRole.Driver)).expect(200);
    expect(res.body).toEqual({ companyId: 'c1' });
  });

  it('returns 401 when the token has no company', async () => {
    const a = express();
    a.use(
      authenticate({ verifyAccess: () => ({ userId: 'u1', companyId: '', role: UserRole.Admin }) }),
      requireTenant,
    );
    a.get('/x', (_req, res) => void res.end());
    await request(a).get('/x').set(bearer('any')).expect(401);
  });

  it('returns 401 when nobody authenticated', async () => {
    const a = express();
    a.get('/x', requireTenant, (_req, res) => void res.end());
    await request(a).get('/x').expect(401);
  });
});

describe('protect', () => {
  const a = express();
  a.get('/open', protect({ verifyAccess }), (req: Request, res: Response) => void res.json({ c: req.companyId }));
  a.get('/admin', protect({ verifyAccess }, UserRole.Admin), (_req: Request, res: Response) => void res.end());

  it('sets the tenant with no role restriction', async () => {
    await request(a).get('/open').set(bearer(UserRole.Driver)).expect(200);
    await request(a).get('/open').expect(401);
  });

  it('also enforces roles when given', async () => {
    await request(a).get('/admin').set(bearer(UserRole.Driver)).expect(403);
    await request(a).get('/admin').set(bearer(UserRole.Admin)).expect(200);
  });
});
