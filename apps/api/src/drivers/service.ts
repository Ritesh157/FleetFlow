import { UserRole, type Driver } from '@fleetflow/shared';
import { badRequest, conflict, isDuplicateKeyError, notFound, skipFor, type Page } from '../http';
import { DriverModel, UserModel, VehicleModel } from '../models';
import type { CreateDriverBody, ListDriversQuery, UpdateDriverBody } from './schemas';

/** Every method takes the company first and only ever touches that company's drivers. */
export interface DriverService {
  list(companyId: string, query: ListDriversQuery): Promise<Page<Driver>>;
  get(companyId: string, id: string): Promise<Driver>;
  create(companyId: string, body: CreateDriverBody): Promise<Driver>;
  update(companyId: string, id: string, body: UpdateDriverBody): Promise<Driver>;
  remove(companyId: string, id: string): Promise<void>;
}

const asDriver = (doc: unknown): Driver => doc as Driver;

/** A vehicle can only be assigned if it is this company's and still in service. */
async function assertAssignableVehicle(companyId: string, vehicleId: string): Promise<void> {
  const vehicle = await VehicleModel.exists({ _id: vehicleId, companyId, isActive: true });
  if (!vehicle) throw badRequest('vehicleId must be an active vehicle in your company.');
}

export const driverService: DriverService = {
  async list(companyId, { page, limit, status }) {
    const filter = status ? { companyId, status } : { companyId };
    const [items, total] = await Promise.all([
      DriverModel.find(filter).sort({ _id: 1 }).skip(skipFor({ page, limit })).limit(limit).lean(),
      DriverModel.countDocuments(filter),
    ]);
    return { items: items.map(asDriver), total, page, limit };
  },

  async get(companyId, id) {
    const driver = await DriverModel.findOne({ _id: id, companyId }).lean();
    if (!driver) throw notFound('Driver not found.');
    return asDriver(driver);
  },

  async create(companyId, body) {
    const user = await UserModel.exists({ _id: body.userId, companyId, role: UserRole.Driver });
    if (!user) throw badRequest('userId must be a user with the driver role in your company.');
    if (body.vehicleId) await assertAssignableVehicle(companyId, body.vehicleId);

    try {
      const driver = await DriverModel.create({ ...body, companyId });
      return asDriver(driver.toObject());
    } catch (error) {
      if (isDuplicateKeyError(error)) throw conflict('This user already has a driver profile.');
      throw error;
    }
  },

  async update(companyId, id, { phone, vehicleId, status }) {
    if (vehicleId) await assertAssignableVehicle(companyId, vehicleId);

    // `null` means "clear it", which Mongo expresses as $unset.
    const $set: Record<string, unknown> = {};
    const $unset: Record<string, 1> = {};
    if (status) $set.status = status;
    if (typeof phone === 'string') $set.phone = phone;
    if (phone === null) $unset.phone = 1;
    if (typeof vehicleId === 'string') $set.vehicleId = vehicleId;
    if (vehicleId === null) $unset.vehicleId = 1;

    const update = {
      ...(Object.keys($set).length > 0 && { $set }),
      ...(Object.keys($unset).length > 0 && { $unset }),
    };
    const driver = await DriverModel.findOneAndUpdate({ _id: id, companyId }, update, {
      new: true,
      runValidators: true,
    }).lean();
    if (!driver) throw notFound('Driver not found.');
    return asDriver(driver);
  },

  async remove(companyId, id) {
    const driver = await DriverModel.findOne({ _id: id, companyId }).select('status').lean();
    if (!driver) throw notFound('Driver not found.');
    if (driver.status === 'on_route') {
      throw conflict('This driver is on an active route and cannot be deleted.');
    }
    await DriverModel.deleteOne({ _id: id, companyId });
  },
};
