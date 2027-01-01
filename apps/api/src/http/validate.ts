import type { Request } from 'express';
import { z } from 'zod';

import { HttpError } from './errors';

/** A 24-character hex string, the shape of a MongoDB ObjectId. */
export const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Must be a valid id.');

/** For routes shaped `/:id`. */
export const idParams = z.object({ id: objectId });

/**
 * Checks `data` against `schema` and returns the parsed value, typed.
 * Throws a 400 `VALIDATION_ERROR` listing every bad field, so handlers never see bad input.
 */
export function parse<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  throw new HttpError(400, 'VALIDATION_ERROR', 'Request is not valid.', {
    issues: result.error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    })),
  });
}

/** Reads and checks the `:id` route parameter. */
export const idOf = (req: Request): string => parse(idParams, req.params).id;
