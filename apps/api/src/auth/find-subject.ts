import { UserModel } from '../models';
import type { FindSubject } from './token-service';

/** The `FindSubject` backed by the `users` collection. */
export const findUserSubject: FindSubject = async (userId, companyId) => {
  const user = await UserModel.findOne({ _id: userId, companyId }).select('role').lean();
  return user ? { userId, companyId, role: user.role } : null;
};
