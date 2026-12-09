-- AlterTable
ALTER TABLE "internships" ADD COLUMN IF NOT EXISTS "duration_days" INTEGER,
ADD COLUMN IF NOT EXISTS "signed_offer_rejection_reason" TEXT,
ADD COLUMN IF NOT EXISTS "signed_offer_status" VARCHAR(20),
ADD COLUMN IF NOT EXISTS "signed_offer_url" TEXT;

-- AlterTable
ALTER TABLE "student" ADD COLUMN IF NOT EXISTS "domain" VARCHAR(255),
ADD COLUMN IF NOT EXISTS "university_roll_no" VARCHAR(255),
ADD COLUMN IF NOT EXISTS "year" VARCHAR(50) DEFAULT 'III Year';

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "student_id_no_key" ON "student"("id_no");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "student_university_roll_no_key" ON "student"("university_roll_no");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "student_phone_key" ON "student"("phone");
