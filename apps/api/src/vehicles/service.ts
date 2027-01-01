import type { Vehicle } from '@fleetflow/shared';
import { conflict, isDuplicateKeyError, notFound, skipFor, type Page } from '../http';
import { DriverModel, VehicleModel } from '../models';
import type { CreateVehicleBody, ListVehiclesQuery, UpdateVehicleBody } from './schemas';

/** Every method takes the company first and only ever touches that company's vehicles. */
export interface VehicleService {
  list(companyId: string, query: ListVehiclesQuery): Promise<Page<Vehicle>>;
  get(companyId: string, id: string): Promise<Vehicle>;
  create(companyId: string, body: CreateVehicleBody): Promise<Vehicle>;
  update(companyId: string, id: string, body: UpdateVehicleBody): Promise<Vehicle>;
  /** Retires the vehicle (soft delete): routes may still refer to it. */
  remove(companyId: string, id: string): Promise<void>;
}

const plateTaken = () => conflict('A vehicle with this plate number already exists.');
const asVehicle = (doc: unknown): Vehicle => doc as Vehicle;

export const vehicleService: VehicleService = {
  async list(companyId, { page, limit, includeInactive }) {
    const filter = includeInactive ? { companyId } : { companyId, isActive: true };
    const [items, total] = await Promise.all([
      VehicleModel.find(filter).sort({ _id: 1 }).skip(skipFor({ page, limit })).limit(limit).lean(),
      VehicleModel.countDocuments(filter),
    ]);
    return { items: items.map(asVehicle), total, page, limit };
  },

  async get(companyId, id) {
    const vehicle = await VehicleModel.findOne({ _id: id, companyId }).lean();
    if (!vehicle) throw notFound('Vehicle not found.');
    return asVehicle(vehicle);
  },

  async create(companyId, body) {
    try {
      const vehicle = await VehicleModel.create({ ...body, companyId });
      return asVehicle(vehicle.toObject());
    } catch (error) {
      if (isDuplicateKeyError(error)) throw plateTaken();
      throw error;
    }
  },

  async update(companyId, id, { capacityM3, ...rest }) {
    // `null` means "clear it", which Mongo expresses as $unset.
    const $set: Record<string, unknown> = { ...rest };
    if (typeof capacityM3 === 'number') $set.capacityM3 = capacityM3;
    const update = capacityM3 === null ? { $set, $unset: { capacityM3: 1 } } : { $set };
    try {
      const vehicle = await VehicleModel.findOneAndUpdate({ _id: id, companyId }, update, {
        new: true,
        runValidators: true,
      }).lean();
      if (!vehicle) throw notFound('Vehicle not found.');
      // A retired vehicle cannot stay assigned to a driver.
      if (vehicle.isActive === false) {
        await DriverModel.updateMany({ companyId, vehicleId: id }, { $unset: { vehicleId: 1 } });
      }
      return asVehicle(vehicle);
    } catch (error) {
      if (isDuplicateKeyError(error)) throw plateTaken();
      throw error;
    }
  },

  async remove(companyId, id) {
    const vehicle = await VehicleModel.findOneAndUpdate(
      { _id: id, companyId },
      { $set: { isActive: false } },
    ).lean();
    if (!vehicle) throw notFound('Vehicle not found.');
    await DriverModel.updateMany({ companyId, vehicleId: id }, { $unset: { vehicleId: 1 } });
  },
};
