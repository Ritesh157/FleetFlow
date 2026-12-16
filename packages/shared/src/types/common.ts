// These types describe data as it travels over the API (JSON), so ids and dates are strings.

/** MongoDB ObjectId as a 24-character hex string. */
export type ObjectIdString = string;

/** ISO 8601 date-time, for example "2026-01-31T09:30:00Z". */
export type ISODateString = string;

/** GeoJSON point, as required by a MongoDB 2dsphere index. */
export interface GeoPoint {
  type: 'Point';
  /** Longitude first, then latitude. */
  coordinates: [longitude: number, latitude: number];
}

export interface Timestamps {
  createdAt: ISODateString;
  updatedAt: ISODateString;
}
