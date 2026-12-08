-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "StudentStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('ONGOING', 'COMPELETED');

-- CreateEnum
CREATE TYPE "InternshipStatus" AS ENUM ('VPENDING', 'ONGOING', 'COMPELETED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "role" VARCHAR(50) NOT NULL DEFAULT 'STUDENT',
    "is_first_login" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "dept_name" VARCHAR(255) NOT NULL,

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "colleges" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "college_name" VARCHAR(255) NOT NULL,

    CONSTRAINT "colleges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student" (
    "sid" VARCHAR(255) NOT NULL DEFAULT (gen_random_uuid())::text,
    "user_id" UUID,
    "name" VARCHAR(255) NOT NULL,
    "reg_no" VARCHAR(255) NOT NULL,
    "id_no" VARCHAR(255),
    "passout_year" INTEGER,
    "dept_id" UUID,
    "clg_id" UUID,
    "mentor_id" VARCHAR(255),
    "phone" VARCHAR(50),
    "status" "StudentStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_pkey" PRIMARY KEY ("sid")
);

-- CreateTable
CREATE TABLE "mentor" (
    "mid" VARCHAR(255) NOT NULL DEFAULT (gen_random_uuid())::text,
    "user_id" UUID,
    "name" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "phone" VARCHAR(50),

    CONSTRAINT "mentor_pkey" PRIMARY KEY ("mid")
);

-- CreateTable
CREATE TABLE "project" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(255) NOT NULL,
    "des" TEXT,
    "status" "ProjectStatus" NOT NULL DEFAULT 'ONGOING',
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "internships" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID,
    "stu_id" UUID,
    "stipend" BOOLEAN NOT NULL DEFAULT false,
    "start_date" TIMESTAMPTZ(6),
    "end_date" TIMESTAMPTZ(6),
    "ofr_ltr_url" TEXT,
    "od_ltr_url" TEXT,
    "comp_cert_url" TEXT,
    "project_doc_url" TEXT,
    "status" "InternshipStatus" NOT NULL DEFAULT 'VPENDING',
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "internships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "student_id" UUID,
    "date" DATE NOT NULL,
    "status" BOOLEAN NOT NULL DEFAULT true,
    "check_in" TIMESTAMPTZ(6),
    "check_out" TIMESTAMPTZ(6),
    "is_night_stay" BOOLEAN NOT NULL DEFAULT false,
    "is_half_day" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "attendance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "departments_dept_name_key" ON "departments"("dept_name");

-- CreateIndex
CREATE UNIQUE INDEX "colleges_college_name_key" ON "colleges"("college_name");

-- CreateIndex
CREATE UNIQUE INDEX "student_user_id_key" ON "student"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_reg_no_key" ON "student"("reg_no");

-- CreateIndex
CREATE INDEX "student_mentor_id_idx" ON "student"("mentor_id");

-- CreateIndex
CREATE UNIQUE INDEX "mentor_user_id_key" ON "mentor"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "mentor_email_key" ON "mentor"("email");

-- CreateIndex
CREATE UNIQUE INDEX "unique_student_date" ON "attendance"("student_id", "date");

-- AddForeignKey
ALTER TABLE "student" ADD CONSTRAINT "student_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "student" ADD CONSTRAINT "student_dept_id_fkey" FOREIGN KEY ("dept_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "student" ADD CONSTRAINT "student_clg_id_fkey" FOREIGN KEY ("clg_id") REFERENCES "colleges"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "student" ADD CONSTRAINT "student_mentor_id_fkey" FOREIGN KEY ("mentor_id") REFERENCES "mentor"("mid") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "mentor" ADD CONSTRAINT "mentor_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "internships" ADD CONSTRAINT "internships_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "internships" ADD CONSTRAINT "internships_stu_id_fkey" FOREIGN KEY ("stu_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

