// Applies Prisma migrations. Databases created by the old Flyway setup (V1–V4)
// already contain the 0_init schema, so they are baselined first instead of
// having their tables re-created. Usage: `npm run db:deploy`.
import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

const run = (command) => execSync(command, { stdio: "inherit" });

const prisma = new PrismaClient();
let flywayVersion = null;
let hasPrismaHistory = false;
try {
  const [tables] = await prisma.$queryRaw`
    SELECT to_regclass('public.flyway_schema_history') IS NOT NULL AS flyway,
           to_regclass('public._prisma_migrations') IS NOT NULL AS prisma`;
  hasPrismaHistory = tables.prisma;
  if (tables.flyway) {
    const [row] = await prisma.$queryRaw`
      SELECT max(version::int) AS version FROM flyway_schema_history WHERE success AND version IS NOT NULL`;
    flywayVersion = row.version;
  }
} finally {
  await prisma.$disconnect();
}

if (flywayVersion !== null && !hasPrismaHistory) {
  if (flywayVersion < 4) {
    console.error(
      `This database is at Flyway V${flywayVersion}; apply V1–V4 (git history: migrations/) before switching to Prisma.`
    );
    process.exit(1);
  }
  console.log("Flyway-managed database detected: marking 0_init as already applied.");
  run("npx prisma migrate resolve --applied 0_init");
}

run("npx prisma migrate deploy");
