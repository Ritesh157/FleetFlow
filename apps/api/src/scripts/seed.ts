import mongoose from 'mongoose';

import { seedDatabase } from '../seed/seed';

async function main(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set. Copy apps/api/.env.example to apps/api/.env.');
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to load demo data when NODE_ENV is production.');
  }

  await mongoose.connect(uri);
  try {
    const { companyId, totals } = await seedDatabase();
    console.log(`Demo company ${companyId.toString()} is ready:`, totals);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
