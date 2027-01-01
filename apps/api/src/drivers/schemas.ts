import { z } from 'zod';

import type { DriverStatus } from '@fleetflow/shared';
import { objectId } from '../http/validate';
import { paginationQuery } from '../http/pagination';

// Keys are checked against the shared type, so a new status cannot be forgotten here.
const statuses = ['available', 'on_route', 'off_duty'] as const satisfies readonly DriverStatus[];
const status = z.enum(statuses);
const phone = z.string().trim().min(3).max(30);

export const createDriverBody = z
  .object({
    userId: objectId,
    phone: phone.optional(),
    status: status.optional(),
    vehicleId: objectId.optional(),
  })
  .strict();

export const updateDriverBody = z
  .object({
    /** `null` clears the value. */
    phone: phone.nullable().optional(),
    status: status.optional(),
    /** `null` unassigns the vehicle. */
    vehicleId: objectId.nullable().optional(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'Send at least one field.' });

export const listDriversQuery = paginationQuery.extend({ status: status.optional() });

export type CreateDriverBody = z.output<typeof createDriverBody>;
export type UpdateDriverBody = z.output<typeof updateDriverBody>;
export type ListDriversQuery = z.output<typeof listDriversQuery>;
