import { Types } from 'mongoose';

import { UserRole } from '@fleetflow/shared';
import { CompanyModel, DriverModel, RoutePlanModel, UserModel, VehicleModel } from '../models';

export const DEMO_COMPANY_NAME = 'Demo Logistics Co.';
const DEMO_ROUTE_NOTE = 'Demo route: ten Bengaluru deliveries, heavy parcels before noon.';

const dispatchers = [
  { name: 'Asha Rao', email: 'asha.dispatcher@fleetflow.example' },
  { name: 'Vikram Shah', email: 'vikram.dispatcher@fleetflow.example' },
];

const drivers = [
  { name: 'Ravi Kumar', email: 'ravi.driver@fleetflow.example', phone: '+91 90000 00001' },
  { name: 'Meena Iyer', email: 'meena.driver@fleetflow.example', phone: '+91 90000 00002' },
  { name: 'Arjun Nair', email: 'arjun.driver@fleetflow.example', phone: '+91 90000 00003' },
];

const vehicles = [
  { name: 'Van 1', plateNumber: 'KA01AB1001', capacityKg: 800, capacityM3: 6 },
  { name: 'Van 2', plateNumber: 'KA01AB1002', capacityKg: 800, capacityM3: 6 },
  { name: 'Truck 1', plateNumber: 'KA01AB2001', capacityKg: 2500, capacityM3: 18 },
  { name: 'Truck 2', plateNumber: 'KA01AB2002', capacityKg: 2500, capacityM3: 18 },
  { name: 'Bike 1', plateNumber: 'KA01AB3001', capacityKg: 40, capacityM3: 0.3 },
];

// [address, longitude, latitude, priority, weightKg]
const stops: [string, number, number, 'low' | 'normal' | 'high', number][] = [
  ['MG Road, Bengaluru', 77.6068, 12.9756, 'high', 25],
  ['Indiranagar 100 Feet Rd, Bengaluru', 77.6408, 12.9784, 'normal', 12],
  ['Koramangala 5th Block, Bengaluru', 77.6245, 12.9352, 'normal', 40],
  ['HSR Layout Sector 1, Bengaluru', 77.6474, 12.9116, 'low', 8],
  ['Jayanagar 4th Block, Bengaluru', 77.5838, 12.925, 'normal', 30],
  ['Basavanagudi, Bengaluru', 77.5742, 12.943, 'low', 15],
  ['Malleshwaram 8th Cross, Bengaluru', 77.5713, 13.0035, 'high', 22],
  ['Yeshwanthpur, Bengaluru', 77.5385, 13.0285, 'normal', 60],
  ['Whitefield Main Rd, Bengaluru', 77.7499, 12.9698, 'normal', 18],
  ['Electronic City Phase 1, Bengaluru', 77.6648, 12.8452, 'low', 35],
];

export interface SeedResult {
  companyId: Types.ObjectId;
  /** Documents the demo company has once seeding finishes. */
  totals: { users: number; drivers: number; vehicles: number; routePlans: number };
}

/**
 * Loads demo data. Safe to run repeatedly: every record is matched on a natural
 * key and only inserted when missing, so nothing is duplicated and edits survive.
 */
export async function seedDatabase(): Promise<SeedResult> {
  const company = await CompanyModel.findOneAndUpdate(
    { name: DEMO_COMPANY_NAME },
    { $setOnInsert: { name: DEMO_COMPANY_NAME } },
    { upsert: true, returnDocument: 'after' },
  );
  const companyId = company._id;

  // No passwordHash: sign-in arrives with the auth tasks (P4).
  const userId = async (u: { name: string; email: string }, role: UserRole) => {
    const doc = await UserModel.findOneAndUpdate(
      { email: u.email },
      { $setOnInsert: { companyId, name: u.name, role } },
      { upsert: true, returnDocument: 'after' },
    );
    return doc._id;
  };

  const dispatcherIds: Types.ObjectId[] = [];
  for (const d of dispatchers) dispatcherIds.push(await userId(d, UserRole.Dispatcher));

  const vehicleIds: Types.ObjectId[] = [];
  for (const v of vehicles) {
    const doc = await VehicleModel.findOneAndUpdate(
      { companyId, plateNumber: v.plateNumber },
      { $setOnInsert: { ...v, isActive: true } },
      { upsert: true, returnDocument: 'after' },
    );
    vehicleIds.push(doc._id);
  }

  const driverIds: Types.ObjectId[] = [];
  for (const [i, d] of drivers.entries()) {
    const uid = await userId(d, UserRole.Driver);
    const doc = await DriverModel.findOneAndUpdate(
      { companyId, userId: uid },
      { $setOnInsert: { phone: d.phone, status: 'available', vehicleId: vehicleIds[i] } },
      { upsert: true, returnDocument: 'after' },
    );
    driverIds.push(doc._id);
  }

  const deliveries = stops.map(([address, lng, lat, priority, weightKg]) => ({
    _id: new Types.ObjectId(),
    address,
    location: { type: 'Point' as const, coordinates: [lng, lat] },
    priority,
    packageDetails: { quantity: 1, weightKg },
  }));
  const eta = (i: number) => new Date(Date.UTC(2026, 0, 5, 3, 30 + i * 25)); // from 09:00 IST
  await RoutePlanModel.findOneAndUpdate(
    { companyId, constraintsText: DEMO_ROUTE_NOTE },
    {
      $setOnInsert: {
        userId: dispatcherIds[0],
        driverId: driverIds[0],
        vehicleId: vehicleIds[0],
        status: 'ready',
        deliveries,
        route: deliveries.map((d, i) => ({ deliveryId: d._id, sequence: i + 1, eta: eta(i) })),
        cost: {
          distanceKm: 96.4,
          durationMinutes: 250,
          fuel: 1150,
          tolls: 0,
          total: 1150,
          currency: 'INR',
        },
      },
    },
    { upsert: true, returnDocument: 'after' },
  );

  const [users, driverCount, vehicleCount, routePlans] = await Promise.all([
    UserModel.countDocuments({ companyId }),
    DriverModel.countDocuments({ companyId }),
    VehicleModel.countDocuments({ companyId }),
    RoutePlanModel.countDocuments({ companyId }),
  ]);
  return { companyId, totals: { users, drivers: driverCount, vehicles: vehicleCount, routePlans } };
}
