import { model, Schema } from 'mongoose';

import type {
  Delivery,
  DeliveryPriority,
  DeliveryStatus,
  PackageDetails,
  RouteCost,
  RoutePlan,
  RoutePlanStatus,
  RouteStop,
  TimeWindow,
} from '@fleetflow/shared';
import { companyIdField, enumValues, geoPointSchema, type Fields } from './common';

const timeWindowSchema = new Schema(
  {
    start: { type: Date, required: true },
    end: { type: Date, required: true },
  } satisfies Fields<TimeWindow>,
  { _id: false },
);

const packageDetailsSchema = new Schema(
  {
    description: { type: String, trim: true },
    quantity: { type: Number, min: 0 },
    weightKg: { type: Number, min: 0 },
    volumeM3: { type: Number, min: 0 },
  } satisfies Fields<PackageDetails>,
  { _id: false },
);

// Embedded in the route plan, which carries the companyId for its deliveries.
const deliverySchema = new Schema({
  address: { type: String, required: true, trim: true },
  location: { type: geoPointSchema, required: true },
  timeWindow: timeWindowSchema,
  packageDetails: packageDetailsSchema,
  priority: {
    type: String,
    enum: enumValues<DeliveryPriority>({ low: true, normal: true, high: true }),
    required: true,
    default: 'normal',
  },
  status: {
    type: String,
    enum: enumValues<DeliveryStatus>({ pending: true, delivered: true, failed: true }),
    required: true,
    default: 'pending',
  },
  deliveredAt: Date,
} satisfies Fields<Delivery>);

const routeStopSchema = new Schema(
  {
    deliveryId: { type: Schema.Types.ObjectId, required: true },
    sequence: { type: Number, required: true, min: 1 },
    eta: Date,
  } satisfies Fields<RouteStop>,
  { _id: false },
);

const routeCostSchema = new Schema(
  {
    distanceKm: { type: Number, required: true, min: 0 },
    durationMinutes: { type: Number, required: true, min: 0 },
    fuel: { type: Number, min: 0 },
    tolls: { type: Number, min: 0 },
    total: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, uppercase: true, minlength: 3, maxlength: 3 },
  } satisfies Fields<RouteCost>,
  { _id: false },
);

const routePlanSchema = new Schema(
  {
    companyId: companyIdField,
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    driverId: { type: Schema.Types.ObjectId, ref: 'Driver' },
    vehicleId: { type: Schema.Types.ObjectId, ref: 'Vehicle' },
    deliveries: [deliverySchema],
    route: [routeStopSchema],
    cost: routeCostSchema,
    status: {
      type: String,
      enum: enumValues<RoutePlanStatus>({
        pending: true,
        processing: true,
        ready: true,
        active: true,
        completed: true,
        failed: true,
      }),
      required: true,
      default: 'pending',
    },
    constraintsText: String,
  } satisfies Fields<RoutePlan>,
  { collection: 'routePlans', timestamps: true },
);

routePlanSchema.index({ companyId: 1, status: 1, createdAt: -1 });
routePlanSchema.index({ companyId: 1, driverId: 1, status: 1 });

export const RoutePlanModel = model('RoutePlan', routePlanSchema);
