import type { ObjectIdString, Timestamps } from './common';

export type UserRole = 'admin' | 'dispatcher' | 'driver';

/** A user as returned by the API. It never carries password data. */
export interface User extends Timestamps {
  _id: ObjectIdString;
  companyId: ObjectIdString;
  name: string;
  email: string;
  role: UserRole;
}

/** Server-side only: the stored user. Never send this to a client. */
export interface UserRecord extends User {
  /** Absent for users who only sign in with Google. */
  passwordHash?: string;
}
