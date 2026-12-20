import { model, Schema } from 'mongoose';

import type { Driver, DriverStatus } from '@fleetflow/shared';
import { companyIdField, enumValues, type Fields } from './common';

const driverSchema = new Schema(
  {
    companyId: companyIdField,
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    phone: { type: String, trim: true },
    status: {
      type: String,
      enum: enumValues<DriverStatus>({ available: true, on_route: true, off_duty: true }),
      required: true,
      default: 'off_duty',
    },
    vehicleId: { type: Schema.Types.ObjectId, ref: 'Vehicle' },
  } satisfies Fields<Driver>,
  { collection: 'drivers', timestamps: true },
);

// One driving profile per user.
driverSchema.index({ companyId: 1, userId: 1 }, { unique: true });
driverSchema.index({ companyId: 1, status: 1 });

export const DriverModel = model('Driver', driverSchema);
