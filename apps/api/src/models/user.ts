import { model, Schema } from 'mongoose';

import { UserRole, type UserRecord } from '@fleetflow/shared';
import { companyIdField, type Fields } from './common';

const userSchema = new Schema(
  {
    companyId: companyIdField,
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    role: { type: String, enum: Object.values(UserRole), required: true },
    // Left out of query results unless asked for with .select('+passwordHash').
    passwordHash: { type: String, select: false },
  } satisfies Fields<UserRecord>,
  { collection: 'users', timestamps: true },
);

userSchema.index({ companyId: 1, role: 1 });
// Unique across all companies: sign-in looks a user up by email alone.
userSchema.index({ email: 1 }, { unique: true });

export const UserModel = model('User', userSchema);
