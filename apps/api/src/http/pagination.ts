import { z } from 'zod';

export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 20;

/** `?page=1&limit=20`, with a hard cap on the page size. */
export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});

export type PaginationQuery = z.output<typeof paginationQuery>;

/** What every list endpoint returns. */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export const skipFor = ({ page, limit }: PaginationQuery): number => (page - 1) * limit;
