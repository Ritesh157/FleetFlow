import { model, Schema } from 'mongoose';

import { companyIdField, geoPointSchema, RETENTION_SECONDS } from './common';

/** One location report from a driver's browser. */
const driverPositionSchema = new Schema(
  {
    companyId: companyIdField,
    driverId: { type: Schema.Types.ObjectId, ref: 'Driver', required: true },
    routePlanId: { type: Schema.Types.ObjectId, ref: 'RoutePlan' },
    location: { type: geoPointSchema, required: true },
    accuracyM: { type: Number, min: 0 },
    recordedAt: { type: Date, required: true, default: Date.now },
  },
  { collection: 'driverPositions' },
);

driverPositionSchema.index({ companyId: 1, driverId: 1, recordedAt: -1 });
// MongoDB deletes each report 30 days after it was recorded.
driverPositionSchema.index({ recordedAt: 1 }, { expireAfterSeconds: RETENTION_SECONDS });

export const DriverPositionModel = model('DriverPosition', driverPositionSchema);
