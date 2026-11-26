import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('DemoPass123!', 10);

  const buyer = await prisma.user.upsert({
    where: { email: 'buyer@example.com' },
    update: {},
    create: {
      email: 'buyer@example.com',
      name: 'Sample Buyer',
      passwordHash,
      role: Role.BUYER,
    },
  });

  const admin = await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: {},
    create: {
      email: 'admin@example.com',
      name: 'Platform Admin',
      passwordHash,
      role: Role.ADMIN,
    },
  });

  const category = await prisma.category.upsert({
    where: { slug: 'industrial-machinery' },
    update: {},
    create: {
      slug: 'industrial-machinery',
      name: 'Industrial Machinery',
    },
  });

  const vendorUser = await prisma.user.upsert({
    where: { email: 'vendor@example.com' },
    update: {},
    create: {
      email: 'vendor@example.com',
      name: 'Verified Supplier',
      passwordHash,
      role: Role.VENDOR,
    },
  });

  await prisma.vendorProfile.upsert({
    where: { userId: vendorUser.id },
    update: {},
    create: {
      userId: vendorUser.id,
      companyName: 'Addis Industrial Supply PLC',
      verified: true,
      responseRate: 0.94,
      categories: { connect: [{ id: category.id }] },
    },
  });

  console.log('Seeded users & category:', {
    buyer: buyer.email,
    admin: admin.email,
    vendor: vendorUser.email,
    category: category.slug,
  });
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
