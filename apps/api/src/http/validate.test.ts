import { z } from 'zod';

import { paginationQuery, skipFor } from './pagination';
import { HttpError } from './errors';
import { actorOf } from './request-context';
import { idOf, objectId, parse } from './validate';

describe('parse', () => {
  const schema = z.object({ name: z.string().min(1), age: z.coerce.number() }).strict();

  it('returns the parsed, typed value', () => {
    expect(parse(schema, { name: 'Ann', age: '5' })).toEqual({ name: 'Ann', age: 5 });
  });

  it('throws a 400 VALIDATION_ERROR listing each bad field', () => {
    try {
      parse(schema, { name: '', extra: 1 });
      throw new Error('should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(HttpError);
      const { status, code, details } = error as HttpError;
      expect(status).toBe(400);
      expect(code).toBe('VALIDATION_ERROR');
      const paths = (details?.issues as { path: string }[]).map((issue) => issue.path);
      expect(paths).toContain('name');
    }
  });
});

describe('objectId / idOf', () => {
  it('accepts 24 hex characters only', () => {
    expect(objectId.safeParse('a'.repeat(24)).success).toBe(true);
    expect(objectId.safeParse('nope').success).toBe(false);
    expect(objectId.safeParse('g'.repeat(24)).success).toBe(false);
  });

  it('idOf reads the :id parameter and rejects a malformed one', () => {
    const req = (id: string) => ({ params: { id } }) as never;
    expect(idOf(req('a'.repeat(24)))).toBe('a'.repeat(24));
    expect(() => idOf(req('bad'))).toThrow(HttpError);
  });
});

describe('pagination', () => {
  it('defaults to page 1 with 20 items', () => {
    expect(paginationQuery.parse({})).toEqual({ page: 1, limit: 20 });
  });

  it('coerces strings and caps the page size', () => {
    expect(paginationQuery.parse({ page: '2', limit: '50' })).toEqual({ page: 2, limit: 50 });
    expect(paginationQuery.safeParse({ limit: '101' }).success).toBe(false);
    expect(paginationQuery.safeParse({ page: '0' }).success).toBe(false);
  });

  it('skips whole pages', () => {
    expect(skipFor({ page: 3, limit: 20 })).toBe(40);
  });
});

describe('actorOf', () => {
  it('returns the signed-in user and company', () => {
    const req = { auth: { userId: 'u', companyId: 'c', role: 'admin' }, companyId: 'c' } as never;
    expect(actorOf(req)).toEqual({ userId: 'u', companyId: 'c', role: 'admin' });
  });

  it('throws 401 when the request was not authenticated', () => {
    expect(() => actorOf({} as never)).toThrow(HttpError);
  });
});
