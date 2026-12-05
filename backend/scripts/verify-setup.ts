import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { createRedisClient, checkRedisHealth } from '../src/db/redis.js';

const EXPECTED_TABLES = [
  'users',
  'addresses',
  'categories',
  'makerworld_models',
  'products',
  'product_images',
  'product_variants',
  'pricing_rules',
  'product_price_breakdowns',
  'carts',
  'cart_items',
  'orders',
  'order_items',
  'payments',
  'order_status_history',
  'catalog_sync_logs',
];

async function verify() {
  const dbUrl = process.env.DATABASE_URL ?? '';
  if (!dbUrl || dbUrl.includes('<YOUR_POSTGRES_PASSWORD>')) {
    console.error(
      'DATABASE_URL in backend/.env still contains the placeholder password. Please set your local PostgreSQL password in backend/.env first.'
    );
    process.exit(1);
  }

  const prisma = new PrismaClient();
  const redis = createRedisClient(process.env.REDIS_URL ?? 'redis://127.0.0.1:6379');

  try {
    const dbCheck = await prisma.$queryRaw<Array<{ db: string; version: string }>>`
      SELECT current_database() AS db, version() AS version
    `;
    console.log('Connected database:', dbCheck[0]?.db);
    console.log('PostgreSQL version:', dbCheck[0]?.version?.split(',')[0]);

    const tables = await prisma.$queryRaw<Array<{ tablename: string }>>`
      SELECT tablename
      FROM pg_tables
      WHERE schemaname = 'public'
      ORDER BY tablename
    `;
    const tableNames = new Set(tables.map((t) => t.tablename));
    const missingTables = EXPECTED_TABLES.filter((t) => !tableNames.has(t));

    console.log(`Public tables found (${tableNames.size}):`, [...tableNames].join(', '));
    if (missingTables.length > 0) {
      console.error('Missing expected tables:', missingTables.join(', '));
      process.exitCode = 1;
    }

    const categories = await prisma.category.findMany({
      orderBy: { displayOrder: 'asc' },
      select: { slug: true, name: true },
    });
    console.log(`Categories count: ${categories.length}`);
    console.log('Categories:', categories.map((c) => `${c.slug} (${c.name})`).join(', '));

    const pricingRules = await prisma.pricingRule.findMany({
      select: { name: true, isDefaultGlobal: true, minSellingPricePaise: true },
    });
    console.log(`Pricing rules count: ${pricingRules.length}`);
    for (const r of pricingRules) {
      console.log(
        ` - ${r.name} | global=${r.isDefaultGlobal} | minPriceINR=₹${r.minSellingPricePaise / 100}`
      );
    }

    const redisCheck = await checkRedisHealth(redis);
    console.log('Redis health:', redisCheck);
    if (!redisCheck.ok) {
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
    redis.disconnect();
  }
}

verify().catch((err) => {
  console.error('Verification failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
