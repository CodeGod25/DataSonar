import dotenv from 'dotenv';
import path from 'path';

// Load .env from the project root before initializing Prisma
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

import { PrismaClient, Role, AccountStatus } from '../src/generated/prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const isProduction = process.env.NODE_ENV === 'production';
const demoDataEnabled = !isProduction || process.env.SEED_DEMO_DATA === 'true';

async function main() {
  console.log('Seeding database...');

  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@datasonar.io';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || (isProduction ? '' : 'admin123!');
  if (!adminPassword) {
    throw new Error('SEED_ADMIN_PASSWORD must be set before seeding in production.');
  }
  if (adminPassword.length < 8) {
    throw new Error('SEED_ADMIN_PASSWORD must be at least 8 characters.');
  }

  // Create or keep the admin user
  const adminPasswordHash = await bcrypt.hash(adminPassword, 12);
  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      passwordHash: adminPasswordHash,
      firstName: 'Admin',
      lastName: 'User',
      role: Role.ADMIN,
      status: AccountStatus.ACTIVE,
      emailVerified: true,
    },
  });
  console.log(`  Admin user ready: ${admin.email}`);

  if (!demoDataEnabled) {
    console.log('Demo users and pipelines skipped. Set SEED_DEMO_DATA=true to add them.');
    return;
  }

  // Create demo viewer user
  const viewerPassword = await bcrypt.hash('viewer123!', 12);
  const viewer = await prisma.user.upsert({
    where: { email: 'viewer@datasonar.io' },
    update: {},
    create: {
      email: 'viewer@datasonar.io',
      passwordHash: viewerPassword,
      firstName: 'Demo',
      lastName: 'Viewer',
      role: Role.VIEWER,
      status: AccountStatus.ACTIVE,
      emailVerified: true,
    },
  });
  console.log(`  Viewer user created: ${viewer.email}`);

  // Create demo pipelines
  const pipelines = [
    {
      name: 'orders-etl',
      description: 'ETL pipeline for the orders database',
      sourceType: 'database',
      sourceConfig: { host: 'orders-db', port: 5432, database: 'orders' },
    },
    {
      name: 'user-events-stream',
      description: 'Real-time user activity event stream',
      sourceType: 'stream',
      sourceConfig: { topic: 'user-events', broker: 'kafka:9092' },
    },
    {
      name: 'payment-api-sync',
      description: 'Payment gateway API data sync',
      sourceType: 'api',
      sourceConfig: { endpoint: 'https://api.payments.com/v2/transactions' },
    },
  ];

  for (const pipeline of pipelines) {
    await prisma.pipeline.upsert({
      where: { name: pipeline.name },
      update: {},
      create: pipeline,
    });
    console.log(`  Pipeline created: ${pipeline.name}`);
  }

  console.log('\nSeeding complete!');
  console.log('\nDemo credentials:');
  console.log(`  Admin:  ${adminEmail} / ${process.env.SEED_ADMIN_PASSWORD ? '(from SEED_ADMIN_PASSWORD)' : 'admin123!'}`);
  console.log('  Viewer: viewer@datasonar.io / viewer123!');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
