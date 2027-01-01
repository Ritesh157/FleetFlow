import request from 'supertest';

import { UserRole } from '@fleetflow/shared';
import { conflict } from '../http';
import { appWith, as, ID, tokens } from '../testing/http';
import { createDriverRouter } from './routes';
import type { DriverService } from './service';

const service: jest.Mocked<DriverService> = {
  list: jest.fn(),
  get: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  remove: jest.fn(),
};
const app = appWith('/drivers', createDriverRouter(tokens, service));
const { Admin, Dispatcher, Driver } = UserRole;
const valid = { userId: ID.user, phone: '555-0100', status: 'available', vehicleId: ID.target };

beforeEach(() => jest.resetAllMocks());

describe('roles', () => {
  it('returns 401 without a token', async () => {
    await request(app).get('/drivers').expect(401);
  });

  it.each([Admin, Dispatcher])('lets %s list and manage drivers', async (role) => {
    service.list.mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 });
    await request(app).get('/drivers').set(as(role)).expect(200);
  });

  it('forbids drivers from listing and writing', async () => {
    await request(app).get('/drivers').set(as(Driver)).expect(403);
    await request(app).post('/drivers').set(as(Driver)).send(valid).expect(403);
    await request(app)
      .patch(`/drivers/${ID.target}`)
      .set(as(Driver))
      .send({ phone: '1234' })
      .expect(403);
    await request(app).delete(`/drivers/${ID.target}`).set(as(Driver)).expect(403);
  });
});

describe('GET /drivers/:id', () => {
  const profile = { _id: ID.target, userId: ID.user };

  it('lets a driver read their own profile', async () => {
    service.get.mockResolvedValue(profile as never);
    await request(app)
      .get(`/drivers/${ID.target}`)
      .set(as(Driver, ID.company, ID.user))
      .expect(200);
  });

  it("answers 404 when a driver asks for someone else's profile", async () => {
    service.get.mockResolvedValue(profile as never);
    const other = 'e'.repeat(24);
    const res = await request(app)
      .get(`/drivers/${ID.target}`)
      .set(as(Driver, ID.company, other))
      .expect(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });

  it('lets a dispatcher read any profile in their company', async () => {
    service.get.mockResolvedValue(profile as never);
    await request(app).get(`/drivers/${ID.target}`).set(as(Dispatcher)).expect(200);
    expect(service.get).toHaveBeenCalledWith(ID.company, ID.target);
  });
});

describe('POST /drivers', () => {
  it('creates in the token’s company', async () => {
    service.create.mockResolvedValue({ _id: ID.target } as never);
    await request(app).post('/drivers').set(as(Admin)).send(valid).expect(201);
    expect(service.create).toHaveBeenCalledWith(ID.company, valid);
  });

  it.each([
    { phone: '555-0100' },
    { ...valid, userId: 'nope' },
    { ...valid, status: 'sleeping' },
    { ...valid, companyId: ID.otherCompany },
  ])('returns 400 for invalid body %#', async (body) => {
    await request(app).post('/drivers').set(as(Admin)).send(body).expect(400);
    expect(service.create).not.toHaveBeenCalled();
  });

  it('returns 409 when the user already has a profile', async () => {
    service.create.mockRejectedValue(conflict('This user already has a driver profile.'));
    await request(app).post('/drivers').set(as(Admin)).send(valid).expect(409);
  });
});

describe('PATCH and DELETE /drivers/:id', () => {
  it('accepts null to clear the phone and unassign the vehicle', async () => {
    service.update.mockResolvedValue({ _id: ID.target } as never);
    await request(app)
      .patch(`/drivers/${ID.target}`)
      .set(as(Dispatcher))
      .send({ phone: null, vehicleId: null })
      .expect(200);
    expect(service.update).toHaveBeenCalledWith(ID.company, ID.target, {
      phone: null,
      vehicleId: null,
    });
  });

  it('cannot change the linked user', async () => {
    await request(app)
      .patch(`/drivers/${ID.target}`)
      .set(as(Admin))
      .send({ userId: ID.user })
      .expect(400);
  });

  it('answers 204 on delete and 409 when the service refuses', async () => {
    service.remove.mockResolvedValueOnce();
    await request(app).delete(`/drivers/${ID.target}`).set(as(Admin)).expect(204);
    service.remove.mockRejectedValueOnce(conflict('on a route'));
    await request(app).delete(`/drivers/${ID.target}`).set(as(Admin)).expect(409);
  });
});
