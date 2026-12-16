import type { GeoPoint, ISODateString, ObjectIdString } from './common';

export type DeliveryPriority = 'low' | 'normal' | 'high';

export type DeliveryStatus = 'pending' | 'delivered' | 'failed';

export interface TimeWindow {
  start: ISODateString;
  end: ISODateString;
}

export interface PackageDetails {
  description?: string;
  quantity?: number;
  weightKg?: number;
  volumeM3?: number;
}

/** A stop to be served. Embedded inside a RoutePlan, so it has no `companyId` of its own. */
export interface Delivery {
  _id: ObjectIdString;
  address: string;
  location: GeoPoint;
  timeWindow?: TimeWindow;
  packageDetails?: PackageDetails;
  priority: DeliveryPriority;
  status: DeliveryStatus;
  deliveredAt?: ISODateString;
}
