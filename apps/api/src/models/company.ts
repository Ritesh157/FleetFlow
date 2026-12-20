import { model, Schema } from 'mongoose';

import type { Company } from '@fleetflow/shared';
import type { Fields } from './common';

// A company is the tenant itself: its `_id` is the `companyId` used everywhere
// else, so the built-in `_id` index is its tenant index.
const companySchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
  } satisfies Fields<Company>,
  { collection: 'companies', timestamps: true },
);

export const CompanyModel = model('Company', companySchema);
