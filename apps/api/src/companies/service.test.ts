import { CompanyModel } from '../models';
import { query } from '../testing/query';
import { companyService } from './service';

jest.mock('../models', () => {
  const { mockModel } = jest.requireActual('../testing/query');
  return { CompanyModel: mockModel() };
});

const Company = jest.mocked(CompanyModel);
const id = 'c'.repeat(24);

beforeEach(() => jest.resetAllMocks());

describe('get', () => {
  it('returns the company', async () => {
    Company.findById.mockReturnValue(query({ _id: id, name: 'Acme' }) as never);
    await expect(companyService.get(id)).resolves.toEqual({ _id: id, name: 'Acme' });
  });

  it('throws 404 when it does not exist', async () => {
    Company.findById.mockReturnValue(query(null) as never);
    await expect(companyService.get(id)).rejects.toMatchObject({ status: 404 });
  });
});

describe('update', () => {
  it('sets the name', async () => {
    Company.findByIdAndUpdate.mockReturnValue(query({ _id: id, name: 'New' }) as never);
    await companyService.update(id, { name: 'New' });
    expect(Company.findByIdAndUpdate).toHaveBeenCalledWith(
      id,
      { $set: { name: 'New' } },
      { new: true, runValidators: true },
    );
  });

  it('throws 404 when it does not exist', async () => {
    Company.findByIdAndUpdate.mockReturnValue(query(null) as never);
    await expect(companyService.update(id, { name: 'x' })).rejects.toMatchObject({ status: 404 });
  });
});
