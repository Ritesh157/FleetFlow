import type { ObjectIdString, Timestamps } from './common';

/** A tenant. Its `_id` is the `companyId` stored on every other record. */
export interface Company extends Timestamps {
  _id: ObjectIdString;
  name: string;
}
