import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { ensureCatalogDefaults } from '../src/db/ensureCatalogDefaults.js';

const prisma = new PrismaClient();

async function seed() {
  await ensureCatalogDefaults(prisma);
  console.log('Seed complete: 12 categories and pricing rules ready (no fake products added).');
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
