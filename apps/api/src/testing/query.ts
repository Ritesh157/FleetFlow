/** A stand-in for a Mongoose query: every chain method returns itself, and `.lean()` resolves `result`. */
export interface QueryStub<T> {
  sort: jest.Mock<QueryStub<T>>;
  skip: jest.Mock<QueryStub<T>>;
  limit: jest.Mock<QueryStub<T>>;
  select: jest.Mock<QueryStub<T>>;
  lean: jest.Mock<Promise<T>>;
}

export function query<T>(result: T): QueryStub<T> {
  const q: QueryStub<T> = {
    sort: jest.fn(() => q),
    skip: jest.fn(() => q),
    limit: jest.fn(() => q),
    select: jest.fn(() => q),
    lean: jest.fn(() => Promise.resolve(result)),
  };
  return q;
}

/** The mock-model shape `jest.mock('../models', ...)` factories return. */
export const mockModel = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  findById: jest.fn(),
  findOneAndUpdate: jest.fn(),
  findByIdAndUpdate: jest.fn(),
  updateMany: jest.fn(),
  deleteOne: jest.fn(),
  countDocuments: jest.fn(),
  exists: jest.fn(),
  create: jest.fn(),
});
