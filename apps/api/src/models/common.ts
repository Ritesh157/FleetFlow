import { Schema } from 'mongoose';

import type { GeoPoint } from '@fleetflow/shared';

/**
 * The keys a schema definition must declare to match a shared type. `_id`,
 * `createdAt` and `updatedAt` are left out because Mongoose adds them.
 */
export type Fields<T> = Record<Exclude<keyof T, '_id' | 'createdAt' | 'updatedAt'>, unknown>;

/**
 * Lists the values of a string union for a Mongoose `enum`. Taking a Record makes
 * the compiler reject both missing and unknown values.
 */
export function enumValues<T extends string>(values: Record<T, true>): T[] {
  return Object.keys(values) as T[];
}

/** The tenant that owns a document. Every collection except `companies` has one. */
export const companyIdField = {
  type: Schema.Types.ObjectId,
  ref: 'Company',
  required: true,
  immutable: true,
} as const;

function isLngLat(value: number[]): boolean {
  const [lng, lat] = value;
  return (
    value.length === 2 &&
    lng !== undefined &&
    lat !== undefined &&
    Math.abs(lng) <= 180 &&
    Math.abs(lat) <= 90
  );
}

export const geoPointSchema = new Schema(
  {
    type: { type: String, enum: ['Point'], required: true, default: 'Point' },
    coordinates: {
      type: [Number],
      required: true,
      // Arrays default to [], which would hide a missing value.
      default: undefined,
      validate: { validator: isLngLat, message: 'coordinates must be [longitude, latitude]' },
    },
  } satisfies Fields<GeoPoint>,
  { _id: false },
);

/** How long position and condition records are kept: 30 days. */
export const RETENTION_SECONDS = 30 * 24 * 60 * 60;
