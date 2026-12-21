import { UserModel } from '../models';
import type { FindSubject, TokenSubject } from './token-service';

/** The `FindSubject` backed by the `users` collection. */
export const findUserSubject: FindSubject = async (userId, companyId) => {
  const user = await UserModel.findOne({ _id: userId, companyId }).select('role').lean();
  return user ? { userId, companyId, role: user.role } : null;
};

export type FindSubjectByEmail = (email: string) => Promise<TokenSubject | null>;

/**
 * For sign-in, where the company is not yet known. Email is unique across all
 * companies, so this is the one lookup that does not filter by `companyId`.
 */
export const findUserSubjectByEmail: FindSubjectByEmail = async (email) => {
  const user = await UserModel.findOne({ email: email.toLowerCase() })
    .select('companyId role')
    .lean();
  return user
    ? { userId: user._id.toString(), companyId: user.companyId.toString(), role: user.role }
    : null;
};
