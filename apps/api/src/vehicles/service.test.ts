import { DriverModel, VehicleModel } from '../models';
import { query } from '../testing/query';
import { vehicleService } from './service';

jest.mock('../models', () => {
  const { mockModel } = jest.requireActual('../testing/query');
  return { VehicleModel: mockModel(), DriverModel: mockModel() };
});

const Vehicle = jest.mocked(VehicleModel);
const Driver = jest.mocked(DriverModel);
const company = 'c'.repeat(24);
const id = 'v'.repeat(24);

beforeEach(() => jest.resetAllMocks());

describe('list', () => {
  it('hides retired vehicles by default and paginates', async () => {
    const q = query([{ _id: id }]);
    Vehicle.find.mockReturnValue(q as never);
    Vehicle.countDocuments.mockResolvedValue(41 as never);

    const page = await vehicleService.list(company, { page: 3, limit: 10, includeInactive: false });

    expect(Vehicle.find).toHaveBeenCalledWith({ companyId: company, isActive: true });
    expect(q.skip).toHaveBeenCalledWith(20);
    expect(q.limit).toHaveBeenCalledWith(10);
    expect(page).toEqual({ items: [{ _id: id }], total: 41, page: 3, limit: 10 });
  });

  it('includes retired vehicles when asked', async () => {
    Vehicle.find.mockReturnValue(query([]) as never);
    Vehicle.countDocuments.mockResolvedValue(0 as never);
    await vehicleService.list(company, { page: 1, limit: 20, includeInactive: true });
    expect(Vehicle.find).toHaveBeenCalledWith({ companyId: company });
  });
});

describe('get', () => {
  it('filters by company and id', async () => {
    Vehicle.findOne.mockReturnValue(query({ _id: id }) as never);
    await expect(vehicleService.get(company, id)).resolves.toEqual({ _id: id });
    expect(Vehicle.findOne).toHaveBeenCalledWith({ _id: id, companyId: company });
  });

  it('throws 404 for a vehicle in another company', async () => {
    Vehicle.findOne.mockReturnValue(query(null) as never);
    await expect(vehicleService.get(company, id)).rejects.toMatchObject({ status: 404 });
  });
});

describe('create', () => {
  const body = { name: 'Van', plateNumber: 'AB1', capacityKg: 10 };

  it('stamps the company on the new vehicle', async () => {
    Vehicle.create.mockResolvedValue({ toObject: () => ({ _id: id }) } as never);
    await expect(vehicleService.create(company, body)).resolves.toEqual({ _id: id });
    expect(Vehicle.create).toHaveBeenCalledWith({ ...body, companyId: company });
  });

  it('turns a duplicate plate into 409', async () => {
    Vehicle.create.mockRejectedValue({ code: 11000 });
    await expect(vehicleService.create(company, body)).rejects.toMatchObject({ status: 409 });
  });

  it('rethrows other errors untouched', async () => {
    const boom = new Error('db down');
    Vehicle.create.mockRejectedValue(boom);
    await expect(vehicleService.create(company, body)).rejects.toBe(boom);
  });
});

describe('update', () => {
  it('sets only the given fields', async () => {
    Vehicle.findOneAndUpdate.mockReturnValue(query({ _id: id, isActive: true }) as never);
    await vehicleService.update(company, id, { name: 'New', capacityM3: 4 });
    expect(Vehicle.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: id, companyId: company },
      { $set: { name: 'New', capacityM3: 4 } },
      { new: true, runValidators: true },
    );
  });

  it('unsets capacityM3 when given null', async () => {
    Vehicle.findOneAndUpdate.mockReturnValue(query({ _id: id, isActive: true }) as never);
    await vehicleService.update(company, id, { capacityM3: null });
    expect(Vehicle.findOneAndUpdate.mock.calls[0]?.[1]).toEqual({
      $set: {},
      $unset: { capacityM3: 1 },
    });
  });

  it('unassigns drivers when the vehicle is retired', async () => {
    Vehicle.findOneAndUpdate.mockReturnValue(query({ _id: id, isActive: false }) as never);
    await vehicleService.update(company, id, { isActive: false });
    expect(Driver.updateMany).toHaveBeenCalledWith(
      { companyId: company, vehicleId: id },
      { $unset: { vehicleId: 1 } },
    );
  });

  it('throws 404 when missing and 409 on a duplicate plate', async () => {
    Vehicle.findOneAndUpdate.mockReturnValueOnce(query(null) as never);
    await expect(vehicleService.update(company, id, { name: 'x' })).rejects.toMatchObject({
      status: 404,
    });
    Vehicle.findOneAndUpdate.mockImplementationOnce(() => {
      throw { code: 11000 };
    });
    await expect(vehicleService.update(company, id, { plateNumber: 'X' })).rejects.toMatchObject({
      status: 409,
    });
  });
});

describe('remove', () => {
  it('retires the vehicle instead of deleting it, and unassigns drivers', async () => {
    Vehicle.findOneAndUpdate.mockReturnValue(query({ _id: id }) as never);
    await vehicleService.remove(company, id);
    expect(Vehicle.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: id, companyId: company },
      { $set: { isActive: false } },
    );
    expect(Driver.updateMany).toHaveBeenCalled();
  });

  it('throws 404 when the vehicle is not in the company', async () => {
    Vehicle.findOneAndUpdate.mockReturnValue(query(null) as never);
    await expect(vehicleService.remove(company, id)).rejects.toMatchObject({ status: 404 });
    expect(Driver.updateMany).not.toHaveBeenCalled();
  });
});
