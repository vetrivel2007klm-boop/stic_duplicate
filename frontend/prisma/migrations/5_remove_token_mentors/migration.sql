-- The token module no longer has mentors: drop the mentor table and every mentor link.
-- DropForeignKey
ALTER TABLE "food_members" DROP CONSTRAINT "food_members_mentor_id_fkey";

-- DropForeignKey
ALTER TABLE "daily_food_eligibilities" DROP CONSTRAINT "daily_food_eligibilities_mentor_id_fkey";

-- DropForeignKey
ALTER TABLE "food_tokens" DROP CONSTRAINT "food_tokens_mentor_id_fkey";

-- DropIndex
DROP INDEX "food_members_mentor_id_idx";

-- DropIndex
DROP INDEX "daily_food_eligibilities_mentor_id_idx";

-- DropIndex
DROP INDEX "food_tokens_mentor_id_idx";

-- AlterTable
ALTER TABLE "food_members" DROP COLUMN "mentor_id";

-- AlterTable
ALTER TABLE "daily_food_eligibilities" DROP COLUMN "mentor_id";

-- AlterTable
ALTER TABLE "food_tokens" DROP COLUMN "mentor_id";

-- DropTable
DROP TABLE "food_mentors";

