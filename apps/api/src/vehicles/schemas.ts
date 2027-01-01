import { z } from 'zod';

import { paginationQuery } from '../http/pagination';

const name = z.string().trim().min(1).max(100);
const plateNumber = z.string().trim().min(1).max(20);
const capacityKg = z.number().positive().max(1_000_000);
const capacityM3 = z.number().positive().max(10_000);

// `.strict()` everywhere: an unknown key (for example a `companyId`) is a 400, never silently kept.
export const createVehicleBody = z
  .object({ name, plateNumber, capacityKg, capacityM3: capacityM3.optional() })
  .strict();

export const updateVehicleBody = z
  .object({
    name: name.optional(),
    plateNumber: plateNumber.optional(),
    capacityKg: capacityKg.optional(),
    /** `null` clears the value. */
    capacityM3: capacityM3.nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'Send at least one field.' });

export const listVehiclesQuery = paginationQuery.extend({
  /** Retired vehicles are hidden unless asked for. */
  includeInactive: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

export type CreateVehicleBody = z.output<typeof createVehicleBody>;
export type UpdateVehicleBody = z.output<typeof updateVehicleBody>;
export type ListVehiclesQuery = z.output<typeof listVehiclesQuery>;
