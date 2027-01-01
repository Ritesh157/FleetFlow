import { DriverModel, UserModel, VehicleModel } from '../models';
import { query } from '../testing/query';
import { driverService } from './service';

jest.mock('../models', () => {
  const { mockModel } = jest.requireActual('../testing/query');
  return { DriverModel: mockModel(), UserModel: mockModel(), VehicleModel: mockModel() };
});

const Driver = jest.mocked(DriverModel);
const User = jest.mocked(UserModel);
const Vehicle = jest.mocked(VehicleModel);
const company = 'c'.repeat(24);
const userId = 'u'.repeat(24);
const vehicleId = 'v'.repeat(24);
const id = 'd'.repeat(24);

beforeEach(() => jest.resetAllMocks());

describe('list and get', () => {
  it('lists by company and optional status', async () => {
    const q = query([{ _id: id }]);
    Driver.find.mockReturnValue(q as never);
    Driver.countDocuments.mockResolvedValue(1 as never);
    const page = await driverService.list(company, { page: 1, limit: 20, status: 'available' });
    expect(Driver.find).toHaveBeenCalledWith({ companyId: company, status: 'available' });
    expect(page.items).toHaveLength(1);

    await driverService.list(company, { page: 1, limit: 20 });
    expect(Driver.find).toHaveBeenLastCalledWith({ companyId: company });
  });

  it('gets by company and id, or throws 404', async () => {
    Driver.findOne.mockReturnValueOnce(query({ _id: id }) as never);
    await expect(driverService.get(company, id)).resolves.toEqual({ _id: id });
    expect(Driver.findOne).toHaveBeenCalledWith({ _id: id, companyId: company });

    Driver.findOne.mockReturnValueOnce(query(null) as never);
    await expect(driverService.get(company, id)).rejects.toMatchObject({ status: 404 });
  });
});

describe('create', () => {
  it('rejects a user who is not a driver in this company', async () => {
    User.exists.mockResolvedValue(null as never);
    await expect(driverService.create(company, { userId })).rejects.toMatchObject({ status: 400 });
    expect(User.exists).toHaveBeenCalledWith({ _id: userId, companyId: company, role: 'driver' });
    expect(Driver.create).not.toHaveBeenCalled();
  });

  it('rejects a vehicle that is not active in this company', async () => {
    User.exists.mockResolvedValue({ _id: userId } as never);
    Vehicle.exists.mockResolvedValue(null as never);
    await expect(driverService.create(company, { userId, vehicleId })).rejects.toMatchObject({
      status: 400,
    });
    expect(Vehicle.exists).toHaveBeenCalledWith({
      _id: vehicleId,
      companyId: company,
      isActive: true,
    });
  });

  it('creates the profile in the company', async () => {
    User.exists.mockResolvedValue({ _id: userId } as never);
    Vehicle.exists.mockResolvedValue({ _id: vehicleId } as never);
    Driver.create.mockResolvedValue({ toObject: () => ({ _id: id }) } as never);
    await expect(driverService.create(company, { userId, vehicleId })).resolves.toEqual({
      _id: id,
    });
    expect(Driver.create).toHaveBeenCalledWith({ userId, vehicleId, companyId: company });
  });

  it('maps a second profile for the same user to 409 and rethrows other errors', async () => {
    User.exists.mockResolvedValue({ _id: userId } as never);
    Driver.create.mockRejectedValueOnce({ code: 11000 });
    await expect(driverService.create(company, { userId })).rejects.toMatchObject({ status: 409 });
    const boom = new Error('db down');
    Driver.create.mockRejectedValueOnce(boom);
    await expect(driverService.create(company, { userId })).rejects.toBe(boom);
  });
});

describe('update', () => {
  it('sets given fields', async () => {
    Vehicle.exists.mockResolvedValue({ _id: vehicleId } as never);
    Driver.findOneAndUpdate.mockReturnValue(query({ _id: id }) as never);
    await driverService.update(company, id, { status: 'available', phone: '555', vehicleId });
    expect(Driver.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: id, companyId: company },
      { $set: { status: 'available', phone: '555', vehicleId } },
      { new: true, runValidators: true },
    );
  });

  it('unsets phone and vehicle when given null', async () => {
    Driver.findOneAndUpdate.mockReturnValue(query({ _id: id }) as never);
    await driverService.update(company, id, { phone: null, vehicleId: null });
    expect(Driver.findOneAndUpdate.mock.calls[0]?.[1]).toEqual({
      $unset: { phone: 1, vehicleId: 1 },
    });
    expect(Vehicle.exists).not.toHaveBeenCalled();
  });

  it('rejects an unassignable vehicle before writing', async () => {
    Vehicle.exists.mockResolvedValue(null as never);
    await expect(driverService.update(company, id, { vehicleId })).rejects.toMatchObject({
      status: 400,
    });
    expect(Driver.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('throws 404 for a driver outside the company', async () => {
    Driver.findOneAndUpdate.mockReturnValue(query(null) as never);
    await expect(driverService.update(company, id, { status: 'off_duty' })).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe('remove', () => {
  it('throws 404 when missing', async () => {
    Driver.findOne.mockReturnValue(query(null) as never);
    await expect(driverService.remove(company, id)).rejects.toMatchObject({ status: 404 });
  });

  it('refuses while on a route', async () => {
    Driver.findOne.mockReturnValue(query({ status: 'on_route' }) as never);
    await expect(driverService.remove(company, id)).rejects.toMatchObject({ status: 409 });
    expect(Driver.deleteOne).not.toHaveBeenCalled();
  });

  it('deletes within the company otherwise', async () => {
    Driver.findOne.mockReturnValue(query({ status: 'off_duty' }) as never);
    await driverService.remove(company, id);
    expect(Driver.deleteOne).toHaveBeenCalledWith({ _id: id, companyId: company });
  });
});
