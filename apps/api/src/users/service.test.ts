import { UserRole } from '@fleetflow/shared';
import { DriverModel, UserModel } from '../models';
import { query } from '../testing/query';
import { userService } from './service';

jest.mock('../models', () => {
  const { mockModel } = jest.requireActual('../testing/query');
  return { UserModel: mockModel(), DriverModel: mockModel() };
});

const User = jest.mocked(UserModel);
const Driver = jest.mocked(DriverModel);
const company = 'c'.repeat(24);
const actor = 'a'.repeat(24);
const id = 'u'.repeat(24);

beforeEach(() => jest.resetAllMocks());

describe('list', () => {
  it('filters by company and optional role', async () => {
    const q = query([{ _id: id }]);
    User.find.mockReturnValue(q as never);
    User.countDocuments.mockResolvedValue(1 as never);
    const page = await userService.list(company, { page: 2, limit: 5, role: UserRole.Driver });
    expect(User.find).toHaveBeenCalledWith({ companyId: company, role: UserRole.Driver });
    expect(q.skip).toHaveBeenCalledWith(5);
    expect(page.total).toBe(1);
  });

  it('lists every role when none is given', async () => {
    User.find.mockReturnValue(query([]) as never);
    User.countDocuments.mockResolvedValue(0 as never);
    await userService.list(company, { page: 1, limit: 20 });
    expect(User.find).toHaveBeenCalledWith({ companyId: company });
  });
});

describe('get', () => {
  it('throws 404 for a user outside the company', async () => {
    User.findOne.mockReturnValue(query(null) as never);
    await expect(userService.get(company, id)).rejects.toMatchObject({ status: 404 });
    expect(User.findOne).toHaveBeenCalledWith({ _id: id, companyId: company });
  });
});

describe('create', () => {
  const body = { name: 'Sam', email: 'sam@example.com', role: UserRole.Dispatcher };

  it('stamps the company', async () => {
    User.create.mockResolvedValue({ toObject: () => ({ _id: id }) } as never);
    await userService.create(company, body);
    expect(User.create).toHaveBeenCalledWith({ ...body, companyId: company });
  });

  it('turns a duplicate email into 409', async () => {
    User.create.mockRejectedValue({ code: 11000 });
    await expect(userService.create(company, body)).rejects.toMatchObject({ status: 409 });
  });
});

describe('update', () => {
  it('throws 404 for an unknown user', async () => {
    User.findOne.mockReturnValue(query(null) as never);
    await expect(userService.update(company, actor, id, { name: 'x' })).rejects.toMatchObject({
      status: 404,
    });
  });

  it('forbids changing your own role', async () => {
    User.findOne.mockReturnValue(query({ role: 'admin' }) as never);
    await expect(
      userService.update(company, actor, actor, { role: UserRole.Driver }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('lets you rename yourself', async () => {
    User.findOne.mockReturnValue(query({ role: 'admin' }) as never);
    User.findOneAndUpdate.mockReturnValue(query({ _id: actor }) as never);
    await expect(userService.update(company, actor, actor, { name: 'New' })).resolves.toEqual({
      _id: actor,
    });
  });

  it('refuses to change the role of a user who has a driver profile', async () => {
    User.findOne.mockReturnValue(query({ role: UserRole.Driver }) as never);
    Driver.exists.mockResolvedValue({ _id: 'd' } as never);
    await expect(
      userService.update(company, actor, id, { role: UserRole.Dispatcher }),
    ).rejects.toMatchObject({ status: 409 });
    expect(Driver.exists).toHaveBeenCalledWith({ companyId: company, userId: id });
  });

  it('updates within the company and maps a duplicate email to 409', async () => {
    User.findOne.mockReturnValue(query({ role: UserRole.Dispatcher }) as never);
    User.findOneAndUpdate.mockReturnValueOnce(query({ _id: id }) as never);
    await userService.update(company, actor, id, { email: 'a@b.co' });
    expect(User.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: id, companyId: company },
      { $set: { email: 'a@b.co' } },
      { new: true, runValidators: true },
    );

    User.findOneAndUpdate.mockImplementationOnce(() => {
      throw { code: 11000 };
    });
    await expect(userService.update(company, actor, id, { email: 'a@b.co' })).rejects.toMatchObject(
      {
        status: 409,
      },
    );
  });

  it('throws 404 if the user vanishes during the update', async () => {
    User.findOne.mockReturnValue(query({ role: UserRole.Dispatcher }) as never);
    User.findOneAndUpdate.mockReturnValue(query(null) as never);
    await expect(userService.update(company, actor, id, { name: 'x' })).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe('remove', () => {
  it('forbids deleting yourself', async () => {
    await expect(userService.remove(company, actor, actor)).rejects.toMatchObject({ status: 403 });
    expect(User.deleteOne).not.toHaveBeenCalled();
  });

  it('throws 404 for an unknown user', async () => {
    User.findOne.mockReturnValue(query(null) as never);
    await expect(userService.remove(company, actor, id)).rejects.toMatchObject({ status: 404 });
  });

  it('refuses while the user is driving an active route', async () => {
    User.findOne.mockReturnValue(query({ _id: id }) as never);
    Driver.findOne.mockReturnValue(query({ _id: 'd', status: 'on_route' }) as never);
    await expect(userService.remove(company, actor, id)).rejects.toMatchObject({ status: 409 });
    expect(User.deleteOne).not.toHaveBeenCalled();
  });

  it('deletes the driver profile together with the user', async () => {
    User.findOne.mockReturnValue(query({ _id: id }) as never);
    Driver.findOne.mockReturnValue(query({ _id: 'd', status: 'available' }) as never);
    await userService.remove(company, actor, id);
    expect(Driver.deleteOne).toHaveBeenCalledWith({ _id: 'd', companyId: company });
    expect(User.deleteOne).toHaveBeenCalledWith({ _id: id, companyId: company });
  });

  it('deletes a user who has no driver profile', async () => {
    User.findOne.mockReturnValue(query({ _id: id }) as never);
    Driver.findOne.mockReturnValue(query(null) as never);
    await userService.remove(company, actor, id);
    expect(Driver.deleteOne).not.toHaveBeenCalled();
    expect(User.deleteOne).toHaveBeenCalled();
  });
});
