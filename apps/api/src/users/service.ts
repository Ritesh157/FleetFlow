import { UserRole, type User } from '@fleetflow/shared';
import { conflict, HttpError, isDuplicateKeyError, notFound, skipFor, type Page } from '../http';
import { DriverModel, UserModel } from '../models';
import type { CreateUserBody, ListUsersQuery, UpdateUserBody } from './schemas';

/** Every method takes the company first. `actorId` is the signed-in user making the change. */
export interface UserService {
  list(companyId: string, query: ListUsersQuery): Promise<Page<User>>;
  get(companyId: string, id: string): Promise<User>;
  create(companyId: string, body: CreateUserBody): Promise<User>;
  update(companyId: string, actorId: string, id: string, body: UpdateUserBody): Promise<User>;
  remove(companyId: string, actorId: string, id: string): Promise<void>;
}

const emailTaken = () => conflict('A user with this email already exists.');
const asUser = (doc: unknown): User => doc as User;

export const userService: UserService = {
  async list(companyId, { page, limit, role }) {
    const filter = role ? { companyId, role } : { companyId };
    const [items, total] = await Promise.all([
      // passwordHash is `select: false`, so it is never loaded.
      UserModel.find(filter).sort({ _id: 1 }).skip(skipFor({ page, limit })).limit(limit).lean(),
      UserModel.countDocuments(filter),
    ]);
    return { items: items.map(asUser), total, page, limit };
  },

  async get(companyId, id) {
    const user = await UserModel.findOne({ _id: id, companyId }).lean();
    if (!user) throw notFound('User not found.');
    return asUser(user);
  },

  async create(companyId, body) {
    try {
      const user = await UserModel.create({ ...body, companyId });
      return asUser(user.toObject());
    } catch (error) {
      if (isDuplicateKeyError(error)) throw emailTaken();
      throw error;
    }
  },

  async update(companyId, actorId, id, body) {
    const current = await UserModel.findOne({ _id: id, companyId }).select('role').lean();
    if (!current) throw notFound('User not found.');

    if (body.role && body.role !== current.role) {
      if (id === actorId) {
        throw new HttpError(403, 'FORBIDDEN', 'You cannot change your own role.');
      }
      if (
        current.role === UserRole.Driver &&
        (await DriverModel.exists({ companyId, userId: id }))
      ) {
        throw conflict('Delete this user’s driver profile before changing their role.');
      }
    }

    try {
      const user = await UserModel.findOneAndUpdate(
        { _id: id, companyId },
        { $set: body },
        { new: true, runValidators: true },
      ).lean();
      if (!user) throw notFound('User not found.');
      return asUser(user);
    } catch (error) {
      if (isDuplicateKeyError(error)) throw emailTaken();
      throw error;
    }
  },

  async remove(companyId, actorId, id) {
    // Stops an admin locking their whole company out.
    if (id === actorId)
      throw new HttpError(403, 'FORBIDDEN', 'You cannot delete your own account.');

    const user = await UserModel.findOne({ _id: id, companyId }).select('_id').lean();
    if (!user) throw notFound('User not found.');

    const driver = await DriverModel.findOne({ companyId, userId: id }).select('status').lean();
    if (driver?.status === 'on_route') {
      throw conflict('This user is driving an active route and cannot be deleted.');
    }
    if (driver) await DriverModel.deleteOne({ _id: driver._id, companyId });
    await UserModel.deleteOne({ _id: id, companyId });
  },
};
