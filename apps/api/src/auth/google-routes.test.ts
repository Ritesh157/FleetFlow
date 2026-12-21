import { createHash } from 'node:crypto';

import express from 'express';
import { OAuth2Client } from 'google-auth-library';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';

import { UserRole } from '@fleetflow/shared';
import { UserModel } from '../models';
import { findUserSubjectByEmail } from './find-subject';
import { createGoogleClient } from './google-client';
import { loadGoogleConfig } from './google-config';
import { createGoogleAuthRouter, OAUTH_COOKIE } from './google-routes';
import type { TokenSubject } from './token-service';

// Needs `docker compose up -d`. Google itself is replaced by spies.
const MONGODB_URI =
  process.env.TEST_MONGODB_URI_GOOGLE ?? 'mongodb://localhost:27017/fleetflow_test_google';

const env = { GOOGLE_CLIENT_ID: 'client-id', GOOGLE_CLIENT_SECRET: 'client-secret' };
const issueTokens = jest.fn(async (_subject: TokenSubject) => ({
  accessToken: 'access',
  refreshToken: 'refresh',
}));

const app = express();
app.use(
  '/api/v1/auth',
  createGoogleAuthRouter({
    google: createGoogleClient(loadGoogleConfig(env)),
    tokens: { issueTokens },
    findByEmail: findUserSubjectByEmail,
    secureCookie: true,
  }),
);
app.use(((_error, _req, res, _next) => {
  res.status(500).end();
}) as express.ErrorRequestHandler);

const getToken = jest.spyOn(OAuth2Client.prototype, 'getToken');
const verifyIdToken = jest.spyOn(OAuth2Client.prototype, 'verifyIdToken');

function googleReturns(payload: object | undefined) {
  getToken.mockImplementation(async () => ({ tokens: { id_token: 'id-token' }, res: null }));
  verifyIdToken.mockImplementation(async () => ({ getPayload: () => payload }));
}

/** Starts a sign-in and returns what the browser and Google would hold. */
async function start() {
  const res = await request(app).get('/api/v1/auth/google').expect(302);
  const setCookie = res.headers['set-cookie']![0]!;
  return {
    setCookie,
    cookie: setCookie.split(';')[0]!,
    url: new URL(res.headers.location!),
  };
}

async function finish(query: Record<string, string> = { code: 'the-code' }) {
  const { cookie, url } = await start();
  return request(app)
    .get('/api/v1/auth/google/callback')
    .query({ state: url.searchParams.get('state'), ...query })
    .set('Cookie', cookie);
}

const companyId = new Types.ObjectId();
let userId: string;

beforeAll(async () => {
  await mongoose.connect(MONGODB_URI);
  await UserModel.init();
  const user = await UserModel.create({
    companyId,
    name: 'Test Dispatcher',
    email: 'someone@gmail.com',
    role: UserRole.Dispatcher,
  });
  userId = user._id.toString();
});

beforeEach(() => {
  jest.clearAllMocks();
  googleReturns({ email: 'Someone@gmail.com', email_verified: true });
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe('GET /auth/google', () => {
  it('redirects to Google with state and PKCE, and remembers them in a cookie', async () => {
    const { setCookie, cookie, url } = await start();

    expect(url.origin).toBe('https://accounts.google.com');
    expect(url.searchParams.get('client_id')).toBe('client-id');
    expect(url.searchParams.get('scope')).toBe('openid email');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    const [state, verifier] = cookie.slice(OAUTH_COOKIE.length + 1).split('.');
    expect(url.searchParams.get('state')).toBe(state);
    expect(url.searchParams.get('code_challenge')).toBe(
      createHash('sha256').update(verifier!).digest('base64url'),
    );
    expect(setCookie).toMatch(/Path=\/api\/v1\/auth\/google;/);
    expect(setCookie).toMatch(/HttpOnly; Secure; SameSite=Lax/);
  });
});

describe('GET /auth/google/callback', () => {
  it('issues tokens to an existing user', async () => {
    const res = await finish();

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ accessToken: 'access', refreshToken: 'refresh' });
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['set-cookie']![0]).toMatch(new RegExp(`^${OAUTH_COOKIE}=;`));
    expect(issueTokens).toHaveBeenCalledWith({
      userId,
      companyId: companyId.toString(),
      role: UserRole.Dispatcher,
    });
    expect(getToken).toHaveBeenCalledWith({ code: 'the-code', codeVerifier: expect.any(String) });
    expect(verifyIdToken).toHaveBeenCalledWith({ idToken: 'id-token', audience: 'client-id' });
  });

  it('accepts a Google Workspace address', async () => {
    await UserModel.create({
      companyId,
      name: 'Workspace User',
      email: 'user@acme.example',
      role: UserRole.Admin,
    });
    googleReturns({ email: 'user@acme.example', email_verified: true, hd: 'acme.example' });

    expect((await finish()).status).toBe(200);
  });

  it.each([
    ['an unknown user', { email: 'nobody@gmail.com', email_verified: true }],
    ['an unverified email', { email: 'someone@gmail.com', email_verified: false }],
    ['an email Google does not control', { email: 'user@acme.example', email_verified: true }],
  ])('refuses %s', async (_name, payload) => {
    googleReturns(payload);

    const res = await finish();

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('ACCOUNT_NOT_ALLOWED');
    expect(issueTokens).not.toHaveBeenCalled();
  });

  it.each([
    ['no cookie', undefined, 'abc'],
    ['a different state', `${OAUTH_COOKIE}=abc.def`, 'xyz'],
    ['no state', `${OAUTH_COOKIE}=abc.def`, undefined],
  ])('rejects %s before calling Google', async (_name, cookie, state) => {
    const res = await request(app)
      .get('/api/v1/auth/google/callback')
      .query({ code: 'the-code', ...(state && { state }) })
      .set('Cookie', cookie ?? '');

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('OAUTH_STATE_INVALID');
    expect(getToken).not.toHaveBeenCalled();
  });

  it('reports a cancelled sign-in', async () => {
    const res = await finish({ error: 'access_denied' });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('GOOGLE_SIGN_IN_FAILED');
  });

  it('rejects a code Google refuses', async () => {
    getToken.mockImplementation(async () => {
      throw Object.assign(new Error('invalid_grant'), { response: { status: 400 } });
    });

    expect((await finish()).body.code).toBe('GOOGLE_SIGN_IN_FAILED');
  });

  it('treats a Google outage as a server error', async () => {
    getToken.mockImplementation(async () => {
      throw new Error('network down');
    });

    expect((await finish()).status).toBe(500);
  });

  it('fails when Google sends no ID token or no email', async () => {
    googleReturns({});
    expect((await finish()).status).toBe(401);

    getToken.mockImplementation(async () => ({ tokens: {}, res: null }));
    expect((await finish()).status).toBe(401);
  });
});

describe('loadGoogleConfig', () => {
  it('requires the client credentials', () => {
    expect(() => loadGoogleConfig({})).toThrow(/GOOGLE_CLIENT_ID/);
  });

  it('requires an explicit redirect URI in production', () => {
    expect(() => loadGoogleConfig({ ...env, NODE_ENV: 'production' })).toThrow(/REDIRECT_URI/);
  });
});
