import { model, Schema } from 'mongoose';

import type { Vehicle } from '@fleetflow/shared';
import { companyIdField, type Fields } from './common';

const vehicleSchema = new Schema(
  {
    companyId: companyIdField,
    name: { type: String, required: true, trim: true },
    plateNumber: { type: String, required: true, trim: true, uppercase: true },
    capacityKg: { type: Number, required: true, min: 0 },
    capacityM3: { type: Number, min: 0 },
    isActive: { type: Boolean, required: true, default: true },
  } satisfies Fields<Vehicle>,
  { collection: 'vehicles', timestamps: true },
);

vehicleSchema.index({ companyId: 1, plateNumber: 1 }, { unique: true });

export const VehicleModel = model('Vehicle', vehicleSchema);
