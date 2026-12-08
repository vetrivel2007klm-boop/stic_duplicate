-- The application always sets these columns; the Flyway schema just never enforced it.
-- Backfill timestamps defensively so the NOT NULL constraints apply cleanly to old rows.
UPDATE "users" SET "created_at" = CURRENT_TIMESTAMP WHERE "created_at" IS NULL;
UPDATE "student" SET "created_at" = CURRENT_TIMESTAMP WHERE "created_at" IS NULL;
UPDATE "project" SET "created_at" = CURRENT_TIMESTAMP WHERE "created_at" IS NULL;
UPDATE "internships" SET "created_at" = CURRENT_TIMESTAMP WHERE "created_at" IS NULL;

-- AlterTable
ALTER TABLE "users" ALTER COLUMN "created_at" SET NOT NULL;

-- AlterTable
ALTER TABLE "student" ALTER COLUMN "user_id" SET NOT NULL,
ALTER COLUMN "created_at" SET NOT NULL;

-- AlterTable
ALTER TABLE "project" ALTER COLUMN "created_at" SET NOT NULL;

-- AlterTable
ALTER TABLE "internships" ALTER COLUMN "stu_id" SET NOT NULL,
ALTER COLUMN "created_at" SET NOT NULL;

-- AlterTable
ALTER TABLE "attendance" ALTER COLUMN "student_id" SET NOT NULL;
