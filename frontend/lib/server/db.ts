import "server-only";
import { PrismaClient } from "@prisma/client";
import { invalidatePortalReadCache } from "./tokens/cache";

const WRITE_OPERATIONS = new Set([
  "create",
  "createMany",
  "createManyAndReturn",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "upsert",
  "delete",
  "deleteMany",
]);

function cacheTagsForModel(model: string | undefined): string[] {
  switch (model) {
    case "User":
      return ["auth-state", "portal-read", "portal:students", "portal:mentors"];
    case "Student":
      return ["portal-read", "portal:students", "portal:mentors", "portal:internships", "portal:projects"];
    case "Mentor":
      return ["portal-read", "portal:mentors", "portal:students"];
    case "Internship":
      return ["portal-read", "portal:internships", "portal:students", "portal:mentors", "portal:projects"];
    case "Attendance":
      return ["portal-read", "portal:attendance", "portal:students", "portal:mentors", "portal:internships"];
    case "Project":
      return ["portal-read", "portal:projects", "portal:students", "portal:internships"];
    case "Department":
    case "College":
      return ["portal-read", "portal:ref", "portal:students", "portal:mentors"];
    default:
      return ["portal-read"];
  }
}

function createPrismaClient() {
  return new PrismaClient().$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const result = await query(args);
          if (WRITE_OPERATIONS.has(operation)) {
            invalidatePortalReadCache(cacheTagsForModel(model));
          }
          return result;
        },
      },
    },
  });
}

type ExtendedPrismaClient = ReturnType<typeof createPrismaClient>;

// Reuse one client across hot reloads in development so we don't exhaust connections.
const globalForPrisma = globalThis as unknown as { prisma?: ExtendedPrismaClient };

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
