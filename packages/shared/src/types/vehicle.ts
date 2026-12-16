import type { ObjectIdString, Timestamps } from './common';

export interface Vehicle extends Timestamps {
  _id: ObjectIdString;
  companyId: ObjectIdString;
  name: string;
  plateNumber: string;
  capacityKg: number;
  capacityM3?: number;
  isActive: boolean;
}
