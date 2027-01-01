import request from 'supertest';

import { UserRole } from '@fleetflow/shared';
import { conflict, notFound } from '../http';
import { appWith, as, ID, tokens } from '../testing/http';
import { createVehicleRouter } from './routes';
import type { VehicleService } from './service';

const service: jest.Mocked<VehicleService> = {
  list: jest.fn(),
  get: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  remove: jest.fn(),
};
const app = appWith('/vehicles', createVehicleRouter(tokens, service));
const { Admin, Dispatcher, Driver } = UserRole;
const valid = { name: 'Van 1', plateNumber: 'ab-123', capacityKg: 900 };

beforeEach(() => jest.resetAllMocks());

describe('authentication and roles', () => {
  it('returns 401 without a token', async () => {
    await request(app).get('/vehicles').expect(401);
  });

  it.each([Admin, Dispatcher, Driver])('lets %s read', async (role) => {
    service.list.mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 });
    await request(app).get('/vehicles').set(as(role)).expect(200);
  });

  it('forbids drivers from writing', async () => {
    await request(app).post('/vehicles').set(as(Driver)).send(valid).expect(403);
    await request(app)
      .patch(`/vehicles/${ID.target}`)
      .set(as(Driver))
      .send({ name: 'x' })
      .expect(403);
    await request(app).delete(`/vehicles/${ID.target}`).set(as(Driver)).expect(403);
    expect(service.create).not.toHaveBeenCalled();
  });
});

describe('GET /vehicles', () => {
  it('scopes to the company in the token and applies pagination defaults', async () => {
    service.list.mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 });
    await request(app).get('/vehicles').set(as(Admin, ID.otherCompany)).expect(200);
    expect(service.list).toHaveBeenCalledWith(ID.otherCompany, {
      page: 1,
      limit: 20,
      includeInactive: false,
    });
  });

  it('returns 400 for a page size over the limit', async () => {
    const res = await request(app).get('/vehicles?limit=1000').set(as(Admin)).expect(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /vehicles/:id', () => {
  it('returns 400 for a malformed id instead of reaching the database', async () => {
    await request(app).get('/vehicles/not-an-id').set(as(Admin)).expect(400);
    expect(service.get).not.toHaveBeenCalled();
  });

  it('returns 404 when the service says not found', async () => {
    service.get.mockRejectedValue(notFound('Vehicle not found.'));
    const res = await request(app).get(`/vehicles/${ID.target}`).set(as(Admin)).expect(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });
});

describe('POST /vehicles', () => {
  it('creates with the company from the token and answers 201', async () => {
    service.create.mockResolvedValue({ _id: ID.target } as never);
    await request(app).post('/vehicles').set(as(Dispatcher)).send(valid).expect(201);
    expect(service.create).toHaveBeenCalledWith(ID.company, valid);
  });

  it('rejects a companyId in the body', async () => {
    await request(app)
      .post('/vehicles')
      .set(as(Admin))
      .send({ ...valid, companyId: ID.otherCompany })
      .expect(400);
    expect(service.create).not.toHaveBeenCalled();
  });

  it.each([{ ...valid, capacityKg: -1 }, { ...valid, name: '' }, { name: 'only name' }])(
    'returns 400 for invalid body %#',
    async (body) => {
      await request(app).post('/vehicles').set(as(Admin)).send(body).expect(400);
    },
  );

  it('returns 409 on a duplicate plate', async () => {
    service.create.mockRejectedValue(conflict('A vehicle with this plate number already exists.'));
    const res = await request(app).post('/vehicles').set(as(Admin)).send(valid).expect(409);
    expect(res.body.code).toBe('CONFLICT');
  });
});

describe('PATCH /vehicles/:id', () => {
  it('updates and returns the vehicle', async () => {
    service.update.mockResolvedValue({ _id: ID.target } as never);
    await request(app)
      .patch(`/vehicles/${ID.target}`)
      .set(as(Admin))
      .send({ capacityM3: null, isActive: true })
      .expect(200);
    expect(service.update).toHaveBeenCalledWith(ID.company, ID.target, {
      capacityM3: null,
      isActive: true,
    });
  });

  it('returns 400 for an empty body', async () => {
    await request(app).patch(`/vehicles/${ID.target}`).set(as(Admin)).send({}).expect(400);
  });
});

describe('DELETE /vehicles/:id', () => {
  it('answers 204 with no body', async () => {
    service.remove.mockResolvedValue();
    const res = await request(app).delete(`/vehicles/${ID.target}`).set(as(Admin)).expect(204);
    expect(res.text).toBe('');
    expect(service.remove).toHaveBeenCalledWith(ID.company, ID.target);
  });
});
