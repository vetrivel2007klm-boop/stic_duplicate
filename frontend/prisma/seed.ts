import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

// Run with `npx prisma db seed`. Idempotent: populates baseline config/master records without dummy data.
const prisma = new PrismaClient();

async function seed() {
  console.log('Seeding baseline database configuration...');

  // 1. Seed Default Admin Account (hashed password, configurable via env)
  const adminEmail = 'admin@stic.edu.in';
  const adminRawPassword = process.env.ADMIN_SEED_PASSWORD?.trim() || 'admin';
  const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!existingAdmin) {
    const adminPasswordHash = await bcrypt.hash(adminRawPassword, 10);
    await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash: adminPasswordHash,
        role: 'ADMIN',
        isFirstLogin: false,
      },
    });
    console.log('Seeded Admin account: admin@stic.edu.in');
  }

  // 2. Seed Institutional Departments (B.E. / B.Tech, M.Tech CSE & MBA)
  const departments = [
    'Civil Engineering',
    'Computer Science & Engineering',
    'Electrical and Electronics Engineering',
    'Electronics & Communication Engineering',
    'Electronics and Instrumentation Engineering',
    'Mechanical Engineering',
    'Mechatronics Engineering',
    'Computer and Communication Engineering',
    'Computer Science and Engineering (Artificial Intelligence and Machine Learning)',
    'Computer Science and Engineering (Cyber Security)',
    'Computer Science and Engineering (Internet of Things)',
    'Information Technology',
    'Artificial Intelligence & Data Science',
    'Computer Science and Business Systems (B.Tech)',
    'M.Tech. Computer Science and Engineering (5 Years Integrated)',
    'Master of Business Administration (MBA)',
  ];
  for (const deptName of departments) {
    await prisma.department.upsert({
      where: { deptName },
      update: {},
      create: { deptName },
    });
  }
  console.log(`Verified ${departments.length} departments.`);

  // 3. Seed Colleges
  const colleges = [
    'Sri Sairam Institute of Technology',
    'Sri Sairam Engineering College',
  ];
  for (const collegeName of colleges) {
    await prisma.college.upsert({
      where: { collegeName },
      update: {},
      create: { collegeName },
    });
  }
  console.log(`Verified ${colleges.length} colleges.`);

  // 4. Seed Operational System Logins (Night-Stay Token Desk & Counter)
  const tokenEmail = 'tokens@stic.edu.in';
  if (!(await prisma.user.findUnique({ where: { email: tokenEmail } }))) {
    const tokenPassword = process.env.TOKEN_DESK_PASSWORD?.trim() || 'tokens123';
    await prisma.user.create({
      data: {
        email: tokenEmail,
        passwordHash: await bcrypt.hash(tokenPassword, 10),
        role: 'TOKEN',
        isFirstLogin: false,
      },
    });
    console.log('Seeded Token Desk account: tokens@stic.edu.in');
  }

  const counterEmail = 'counter@stic.edu.in';
  if (!(await prisma.user.findUnique({ where: { email: counterEmail } }))) {
    const counterPassword = process.env.COUNTER_PASSWORD?.trim() || 'counter123';
    await prisma.user.create({
      data: {
        email: counterEmail,
        passwordHash: await bcrypt.hash(counterPassword, 10),
        role: 'COUNTER',
        isFirstLogin: false,
      },
    });
    console.log('Seeded Counter account: counter@stic.edu.in');
  }

  console.log('Database seeding finished.');
}

seed()
  .catch((e) => {
    console.error('Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
