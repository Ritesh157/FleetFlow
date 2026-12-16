import type { ObjectIdString, Timestamps } from './common';

export type DriverStatus = 'available' | 'on_route' | 'off_duty';

/** Driving profile of a user whose role is `driver`. */
export interface Driver extends Timestamps {
  _id: ObjectIdString;
  companyId: ObjectIdString;
  userId: ObjectIdString;
  phone?: string;
  status: DriverStatus;
  vehicleId?: ObjectIdString;
}
