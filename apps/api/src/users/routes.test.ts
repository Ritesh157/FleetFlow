import request from 'supertest';

import { UserRole } from '@fleetflow/shared';
import { conflict, HttpError } from '../http';
import { appWith, as, ID, tokens } from '../testing/http';
import { createUserRouter } from './routes';
import type { UserService } from './service';

const service: jest.Mocked<UserService> = {
  list: jest.fn(),
  get: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  remove: jest.fn(),
};
const app = appWith('/users', createUserRouter(tokens, service));
const { Admin, Dispatcher, Driver } = UserRole;
const valid = { name: 'Sam', email: 'Sam@Example.com', role: 'dispatcher' };

beforeEach(() => jest.resetAllMocks());

describe('roles', () => {
  it('returns 401 without a token', async () => {
    await request(app).get('/users').expect(401);
  });

  it.each([Admin, Dispatcher])('lets %s read', async (role) => {
    service.list.mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 });
    await request(app).get('/users').set(as(role)).expect(200);
  });

  it('forbids drivers from reading users', async () => {
    await request(app).get('/users').set(as(Driver)).expect(403);
    await request(app).get(`/users/${ID.target}`).set(as(Driver)).expect(403);
  });

  it.each([Dispatcher, Driver])('forbids %s from writing', async (role) => {
    await request(app).post('/users').set(as(role)).send(valid).expect(403);
    await request(app).patch(`/users/${ID.target}`).set(as(role)).send({ name: 'x' }).expect(403);
    await request(app).delete(`/users/${ID.target}`).set(as(role)).expect(403);
    expect(service.create).not.toHaveBeenCalled();
  });
});

describe('GET /users', () => {
  it('filters by role within the token’s company', async () => {
    service.list.mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 });
    await request(app).get('/users?role=driver').set(as(Admin, ID.otherCompany)).expect(200);
    expect(service.list).toHaveBeenCalledWith(ID.otherCompany, {
      page: 1,
      limit: 20,
      role: 'driver',
    });
  });

  it('returns 400 for an unknown role', async () => {
    await request(app).get('/users?role=boss').set(as(Admin)).expect(400);
  });
});

describe('POST /users', () => {
  it('normalises the email and creates in the token’s company', async () => {
    service.create.mockResolvedValue({ _id: ID.target } as never);
    await request(app).post('/users').set(as(Admin)).send(valid).expect(201);
    expect(service.create).toHaveBeenCalledWith(ID.company, {
      name: 'Sam',
      email: 'sam@example.com',
      role: 'dispatcher',
    });
  });

  it.each([
    { ...valid, email: 'not-an-email' },
    { ...valid, role: 'superuser' },
    { ...valid, companyId: ID.otherCompany },
    { ...valid, passwordHash: 'x' },
    { name: 'no email' },
  ])('returns 400 for invalid body %#', async (body) => {
    await request(app).post('/users').set(as(Admin)).send(body).expect(400);
    expect(service.create).not.toHaveBeenCalled();
  });

  it('returns 409 for a duplicate email', async () => {
    service.create.mockRejectedValue(conflict('A user with this email already exists.'));
    await request(app).post('/users').set(as(Admin)).send(valid).expect(409);
  });
});

describe('PATCH and DELETE /users/:id', () => {
  it('passes the acting user so the service can protect against self-harm', async () => {
    service.update.mockResolvedValue({ _id: ID.target } as never);
    await request(app)
      .patch(`/users/${ID.target}`)
      .set(as(Admin, ID.company, ID.user))
      .send({ role: 'driver' })
      .expect(200);
    expect(service.update).toHaveBeenCalledWith(ID.company, ID.user, ID.target, { role: 'driver' });

    service.remove.mockRejectedValue(new HttpError(403, 'FORBIDDEN', 'no'));
    await request(app)
      .delete(`/users/${ID.user}`)
      .set(as(Admin, ID.company, ID.user))
      .expect(403);
    expect(service.remove).toHaveBeenCalledWith(ID.company, ID.user, ID.user);
  });

  it('returns 400 for an empty patch and 204 for a delete', async () => {
    await request(app).patch(`/users/${ID.target}`).set(as(Admin)).send({}).expect(400);
    service.remove.mockResolvedValue();
    await request(app).delete(`/users/${ID.target}`).set(as(Admin)).expect(204);
  });
});
