import type { Company } from '@fleetflow/shared';
import { notFound } from '../http';
import { CompanyModel } from '../models';
import type { UpdateCompanyBody } from './schemas';

/** A user can only ever reach their own company, so there is no list, create or delete. */
export interface CompanyService {
  get(companyId: string): Promise<Company>;
  update(companyId: string, body: UpdateCompanyBody): Promise<Company>;
}

const asCompany = (doc: unknown): Company => doc as Company;

export const companyService: CompanyService = {
  async get(companyId) {
    const company = await CompanyModel.findById(companyId).lean();
    if (!company) throw notFound('Company not found.');
    return asCompany(company);
  },

  async update(companyId, body) {
    const company = await CompanyModel.findByIdAndUpdate(
      companyId,
      { $set: body },
      { new: true, runValidators: true },
    ).lean();
    if (!company) throw notFound('Company not found.');
    return asCompany(company);
  },
};
