import request from 'supertest';

import { UserRole } from '@fleetflow/shared';
import { appWith, as, ID, tokens } from '../testing/http';
import { createCompanyRouter } from './routes';
import type { CompanyService } from './service';

const service: jest.Mocked<CompanyService> = { get: jest.fn(), update: jest.fn() };
const app = appWith('/companies', createCompanyRouter(tokens, service));
const { Admin, Dispatcher, Driver } = UserRole;

beforeEach(() => jest.resetAllMocks());

describe('GET /companies/:id', () => {
  it('returns 401 without a token', async () => {
    await request(app).get(`/companies/${ID.company}`).expect(401);
  });

  it.each([Admin, Dispatcher, Driver])('lets %s read their own company', async (role) => {
    service.get.mockResolvedValue({ _id: ID.company, name: 'Acme' } as never);
    await request(app).get(`/companies/${ID.company}`).set(as(role)).expect(200);
    expect(service.get).toHaveBeenCalledWith(ID.company);
  });

  it("answers 404, not 403, for another company's id", async () => {
    const res = await request(app).get(`/companies/${ID.otherCompany}`).set(as(Admin)).expect(404);
    expect(res.body.code).toBe('NOT_FOUND');
    expect(service.get).not.toHaveBeenCalled();
  });

  it('returns 400 for a malformed id', async () => {
    await request(app).get('/companies/nope').set(as(Admin)).expect(400);
  });
});

describe('PATCH /companies/:id', () => {
  it('lets an admin rename their company', async () => {
    service.update.mockResolvedValue({ _id: ID.company, name: 'New' } as never);
    await request(app)
      .patch(`/companies/${ID.company}`)
      .set(as(Admin))
      .send({ name: '  New  ' })
      .expect(200);
    expect(service.update).toHaveBeenCalledWith(ID.company, { name: 'New' });
  });

  it.each([Dispatcher, Driver])('forbids %s', async (role) => {
    await request(app)
      .patch(`/companies/${ID.company}`)
      .set(as(role))
      .send({ name: 'New' })
      .expect(403);
  });

  it('cannot edit another company, even as an admin', async () => {
    await request(app)
      .patch(`/companies/${ID.otherCompany}`)
      .set(as(Admin))
      .send({ name: 'Hijack' })
      .expect(404);
    expect(service.update).not.toHaveBeenCalled();
  });

  it('returns 400 for unknown or invalid fields', async () => {
    await request(app)
      .patch(`/companies/${ID.company}`)
      .set(as(Admin))
      .send({ name: '' })
      .expect(400);
    await request(app)
      .patch(`/companies/${ID.company}`)
      .set(as(Admin))
      .send({ name: 'x', _id: ID.otherCompany })
      .expect(400);
  });
});

describe('not offered', () => {
  it('has no list, create or delete', async () => {
    await request(app).post('/companies').set(as(Admin)).send({ name: 'x' }).expect(404);
    await request(app).delete(`/companies/${ID.company}`).set(as(Admin)).expect(404);
  });
});
