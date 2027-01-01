import { z } from 'zod';

export const updateCompanyBody = z.object({ name: z.string().trim().min(1).max(100) }).strict();

export type UpdateCompanyBody = z.output<typeof updateCompanyBody>;
