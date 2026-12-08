-- DropForeignKey
ALTER TABLE "food_members" DROP CONSTRAINT "food_members_stic_sid_fkey";

-- DropForeignKey
ALTER TABLE "food_members" DROP CONSTRAINT "food_members_mentor_id_fkey";

-- DropForeignKey
ALTER TABLE "daily_food_eligibilities" DROP CONSTRAINT "daily_food_eligibilities_mentor_id_fkey";

-- DropForeignKey
ALTER TABLE "food_tokens" DROP CONSTRAINT "food_tokens_mentor_id_fkey";

-- DropIndex
DROP INDEX "food_members_stic_sid_key";

-- AlterTable
ALTER TABLE "mentor" DROP COLUMN "department",
DROP COLUMN "designation",
DROP COLUMN "status";

-- AlterTable
ALTER TABLE "food_members" DROP COLUMN "stic_sid";

-- CreateTable
CREATE TABLE "food_mentors" (
    "id" VARCHAR(64) NOT NULL DEFAULT gen_random_uuid()::text,
    "name" VARCHAR(255) NOT NULL,
    "department" VARCHAR(255) NOT NULL,
    "designation" VARCHAR(255),
    "email" VARCHAR(255),
    "phone" VARCHAR(50),
    "status" VARCHAR(20) NOT NULL DEFAULT 'Active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "food_mentors_pkey" PRIMARY KEY ("id")
);

-- The token module now keeps its own mentors, separate from the STIC mentor logins. Links that pointed at
-- STIC mentors (and the copies of STIC students made by the earlier sync) are detached: the copies stay as
-- independent members, and mentor assignments are cleared.
UPDATE "food_members" SET "mentor_id" = NULL;
UPDATE "daily_food_eligibilities" SET "mentor_id" = NULL;
UPDATE "food_tokens" SET "mentor_id" = NULL;

-- AddForeignKey
ALTER TABLE "food_members" ADD CONSTRAINT "food_members_mentor_id_fkey" FOREIGN KEY ("mentor_id") REFERENCES "food_mentors"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "daily_food_eligibilities" ADD CONSTRAINT "daily_food_eligibilities_mentor_id_fkey" FOREIGN KEY ("mentor_id") REFERENCES "food_mentors"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "food_tokens" ADD CONSTRAINT "food_tokens_mentor_id_fkey" FOREIGN KEY ("mentor_id") REFERENCES "food_mentors"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

