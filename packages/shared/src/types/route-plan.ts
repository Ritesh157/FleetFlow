import type { ISODateString, ObjectIdString, Timestamps } from './common';
import type { Delivery } from './delivery';

/** `pending` to `ready` follows the generation job; `active` onwards follows the driver. */
export type RoutePlanStatus =
  'pending' | 'processing' | 'ready' | 'active' | 'completed' | 'failed';

/** One visit in the optimised order. */
export interface RouteStop {
  deliveryId: ObjectIdString;
  /** Position in the route, starting at 1. */
  sequence: number;
  eta?: ISODateString;
}

export interface RouteCost {
  distanceKm: number;
  durationMinutes: number;
  fuel?: number;
  tolls?: number;
  total: number;
  /** ISO 4217 code, for example "USD". */
  currency: string;
}

export interface RoutePlan extends Timestamps {
  _id: ObjectIdString;
  companyId: ObjectIdString;
  /** The user who created the plan. */
  userId: ObjectIdString;
  driverId?: ObjectIdString;
  vehicleId?: ObjectIdString;
  deliveries: Delivery[];
  /** Empty until generation succeeds. */
  route: RouteStop[];
  cost?: RouteCost;
  status: RoutePlanStatus;
  /** Free-text instructions entered by the dispatcher. */
  constraintsText?: string;
}
