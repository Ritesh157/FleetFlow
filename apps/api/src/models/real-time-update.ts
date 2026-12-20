import { model, Schema } from 'mongoose';

import { companyIdField } from './common';

/** Traffic and weather conditions recorded for a route. */
const realTimeUpdateSchema = new Schema(
  {
    companyId: companyIdField,
    routePlanId: { type: Schema.Types.ObjectId, ref: 'RoutePlan', required: true },
    // Stored as received: the traffic and weather providers are not chosen yet.
    trafficData: Schema.Types.Mixed,
    weatherData: Schema.Types.Mixed,
    timestamp: { type: Date, required: true, default: Date.now },
  },
  { collection: 'realTimeUpdates' },
);

realTimeUpdateSchema.index({ companyId: 1, routePlanId: 1, timestamp: -1 });

export const RealTimeUpdateModel = model('RealTimeUpdate', realTimeUpdateSchema);
