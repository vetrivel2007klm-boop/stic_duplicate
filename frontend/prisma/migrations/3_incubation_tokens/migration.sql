-- Replaces the first food-token model (rosters/entries/issuances) with the incubation-token-system model:
-- daily food lists, members (linked STIC students + startup interns), and per-meal tokens.
DROP TRIGGER IF EXISTS trg_forbid_roster_entry_mutation_when_frozen ON roster_entries;
DROP FUNCTION IF EXISTS forbid_roster_entry_mutation_when_frozen();
DROP TABLE IF EXISTS "print_logs";
DROP TABLE IF EXISTS "token_issuances";
DROP TABLE IF EXISTS "roster_entries";
DROP TABLE IF EXISTS "night_rosters";
DROP TABLE IF EXISTS "food_persons";
DROP TYPE IF EXISTS "FoodPersonType";
DROP TYPE IF EXISTS "FoodMealType";
DROP TYPE IF EXISTS "FoodPrintResult";

-- AlterTable
ALTER TABLE "mentor" ADD COLUMN     "department" VARCHAR(255),
ADD COLUMN     "designation" VARCHAR(255),
ADD COLUMN     "status" VARCHAR(20) NOT NULL DEFAULT 'Active';

-- CreateTable
CREATE TABLE "food_members" (
    "id" VARCHAR(64) NOT NULL,
    "stic_sid" VARCHAR(255),
    "name" VARCHAR(255) NOT NULL,
    "category" VARCHAR(20) NOT NULL DEFAULT 'Student',
    "startup_name" VARCHAR(255),
    "department" VARCHAR(255) NOT NULL,
    "course_type" VARCHAR(20) NOT NULL DEFAULT 'Bachelor',
    "year" INTEGER NOT NULL DEFAULT 1,
    "email" VARCHAR(255),
    "phone" VARCHAR(50),
    "status" VARCHAR(20) NOT NULL DEFAULT 'Active',
    "mentor_id" VARCHAR(255),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "food_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_food_lists" (
    "date" VARCHAR(10) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'Draft',
    "finalized_by" VARCHAR(255),
    "finalized_at" TIMESTAMPTZ(6),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "daily_food_lists_pkey" PRIMARY KEY ("date")
);

-- CreateTable
CREATE TABLE "daily_food_eligibilities" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "date" VARCHAR(10) NOT NULL,
    "student_id" VARCHAR(64) NOT NULL,
    "mentor_id" VARCHAR(255),
    "added_by" VARCHAR(255) NOT NULL DEFAULT 'Staff',
    "status" VARCHAR(20) NOT NULL DEFAULT 'Eligible',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "daily_food_eligibilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "food_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "token_number" VARCHAR(40) NOT NULL,
    "date" VARCHAR(10) NOT NULL,
    "student_id" VARCHAR(64) NOT NULL,
    "mentor_id" VARCHAR(255),
    "session" VARCHAR(20) NOT NULL DEFAULT 'LUNCH',
    "status" VARCHAR(20) NOT NULL DEFAULT 'Generated',
    "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "issued_by_id" UUID NOT NULL,

    CONSTRAINT "food_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "food_members_stic_sid_key" ON "food_members"("stic_sid");

-- CreateIndex
CREATE UNIQUE INDEX "food_members_email_key" ON "food_members"("email");

-- CreateIndex
CREATE INDEX "food_members_category_idx" ON "food_members"("category");

-- CreateIndex
CREATE INDEX "food_members_department_idx" ON "food_members"("department");

-- CreateIndex
CREATE INDEX "food_members_mentor_id_idx" ON "food_members"("mentor_id");

-- CreateIndex
CREATE INDEX "food_members_status_idx" ON "food_members"("status");

-- CreateIndex
CREATE INDEX "daily_food_eligibilities_date_idx" ON "daily_food_eligibilities"("date");

-- CreateIndex
CREATE INDEX "daily_food_eligibilities_student_id_idx" ON "daily_food_eligibilities"("student_id");

-- CreateIndex
CREATE INDEX "daily_food_eligibilities_mentor_id_idx" ON "daily_food_eligibilities"("mentor_id");

-- CreateIndex
CREATE INDEX "daily_food_eligibilities_date_status_idx" ON "daily_food_eligibilities"("date", "status");

-- CreateIndex
CREATE UNIQUE INDEX "daily_food_eligibilities_date_student_id_key" ON "daily_food_eligibilities"("date", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "food_tokens_token_number_key" ON "food_tokens"("token_number");

-- CreateIndex
CREATE INDEX "food_tokens_date_idx" ON "food_tokens"("date");

-- CreateIndex
CREATE INDEX "food_tokens_student_id_idx" ON "food_tokens"("student_id");

-- CreateIndex
CREATE INDEX "food_tokens_mentor_id_idx" ON "food_tokens"("mentor_id");

-- CreateIndex
CREATE INDEX "food_tokens_issued_at_idx" ON "food_tokens"("issued_at");

-- CreateIndex
CREATE INDEX "food_tokens_date_session_idx" ON "food_tokens"("date", "session");

-- CreateIndex
CREATE UNIQUE INDEX "food_tokens_date_student_id_session_key" ON "food_tokens"("date", "student_id", "session");

-- AddForeignKey
ALTER TABLE "food_members" ADD CONSTRAINT "food_members_stic_sid_fkey" FOREIGN KEY ("stic_sid") REFERENCES "student"("sid") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "food_members" ADD CONSTRAINT "food_members_mentor_id_fkey" FOREIGN KEY ("mentor_id") REFERENCES "mentor"("mid") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "daily_food_lists" ADD CONSTRAINT "daily_food_lists_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "daily_food_eligibilities" ADD CONSTRAINT "daily_food_eligibilities_date_fkey" FOREIGN KEY ("date") REFERENCES "daily_food_lists"("date") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "daily_food_eligibilities" ADD CONSTRAINT "daily_food_eligibilities_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "food_members"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "daily_food_eligibilities" ADD CONSTRAINT "daily_food_eligibilities_mentor_id_fkey" FOREIGN KEY ("mentor_id") REFERENCES "mentor"("mid") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "food_tokens" ADD CONSTRAINT "food_tokens_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "food_members"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "food_tokens" ADD CONSTRAINT "food_tokens_mentor_id_fkey" FOREIGN KEY ("mentor_id") REFERENCES "mentor"("mid") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "food_tokens" ADD CONSTRAINT "food_tokens_issued_by_id_fkey" FOREIGN KEY ("issued_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

