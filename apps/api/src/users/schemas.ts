import { z } from 'zod';

import { UserRole } from '@fleetflow/shared';
import { paginationQuery } from '../http/pagination';

const name = z.string().trim().min(1).max(100);
const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const role = z.enum(UserRole);

// No password field: users sign in with Google, and an unknown key is rejected by `.strict()`.
export const createUserBody = z.object({ name, email, role }).strict();

export const updateUserBody = z
  .object({ name: name.optional(), email: email.optional(), role: role.optional() })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'Send at least one field.' });

export const listUsersQuery = paginationQuery.extend({ role: role.optional() });

export type CreateUserBody = z.output<typeof createUserBody>;
export type UpdateUserBody = z.output<typeof updateUserBody>;
export type ListUsersQuery = z.output<typeof listUsersQuery>;
