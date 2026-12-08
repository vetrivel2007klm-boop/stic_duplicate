-- CreateEnum
CREATE TYPE "FoodPersonType" AS ENUM ('STUDENT', 'INTERN_STARTUP');

-- CreateEnum
CREATE TYPE "FoodMealType" AS ENUM ('BREAKFAST', 'LUNCH');

-- CreateEnum
CREATE TYPE "FoodPrintResult" AS ENUM ('SUCCESS', 'FAILURE');

-- CreateTable
CREATE TABLE "food_persons" (
    "institute_id" VARCHAR(64) NOT NULL,
    "name" VARCHAR(128) NOT NULL,
    "person_type" "FoodPersonType" NOT NULL DEFAULT 'INTERN_STARTUP',
    "dept" VARCHAR(64),
    "year" VARCHAR(16),
    "project" VARCHAR(128),
    "staff_coordinator" VARCHAR(128) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "food_persons_pkey" PRIMARY KEY ("institute_id")
);

-- CreateTable
CREATE TABLE "night_rosters" (
    "id" SERIAL NOT NULL,
    "roster_date" DATE NOT NULL,
    "created_by_user_id" UUID NOT NULL,
    "frozen_at" TIMESTAMPTZ(6),
    "frozen_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "night_rosters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roster_entries" (
    "id" SERIAL NOT NULL,
    "roster_id" INTEGER NOT NULL,
    "person_id" VARCHAR(64) NOT NULL,
    "name" VARCHAR(128) NOT NULL,
    "person_type" "FoodPersonType" NOT NULL,
    "dept" VARCHAR(64),
    "year" VARCHAR(16),
    "project" VARCHAR(128),
    "staff_coordinator" VARCHAR(128) NOT NULL,
    "added_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roster_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "token_issuances" (
    "id" SERIAL NOT NULL,
    "roster_id" INTEGER NOT NULL,
    "person_id" VARCHAR(64) NOT NULL,
    "meal_type" "FoodMealType" NOT NULL,
    "token_uid" VARCHAR(36) NOT NULL DEFAULT (gen_random_uuid())::text,
    "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "token_issuances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "print_logs" (
    "id" SERIAL NOT NULL,
    "token_issuance_id" INTEGER NOT NULL,
    "attempted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "result" "FoodPrintResult" NOT NULL,
    "error_message" VARCHAR(512),
    "operator_session" VARCHAR(128),

    CONSTRAINT "print_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "night_rosters_roster_date_key" ON "night_rosters"("roster_date");

-- CreateIndex
CREATE UNIQUE INDEX "uq_roster_entries_roster_person" ON "roster_entries"("roster_id", "person_id");

-- CreateIndex
CREATE UNIQUE INDEX "token_issuances_token_uid_key" ON "token_issuances"("token_uid");

-- CreateIndex
CREATE UNIQUE INDEX "uq_token_issuance_roster_person_meal" ON "token_issuances"("roster_id", "person_id", "meal_type");

-- AddForeignKey
ALTER TABLE "roster_entries" ADD CONSTRAINT "roster_entries_roster_id_fkey" FOREIGN KEY ("roster_id") REFERENCES "night_rosters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_issuances" ADD CONSTRAINT "token_issuances_roster_id_fkey" FOREIGN KEY ("roster_id") REFERENCES "night_rosters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "print_logs" ADD CONSTRAINT "print_logs_token_issuance_id_fkey" FOREIGN KEY ("token_issuance_id") REFERENCES "token_issuances"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Frozen rosters are immutable: the database itself rejects changes to their entries.
CREATE FUNCTION forbid_roster_entry_mutation_when_frozen() RETURNS trigger AS $$
DECLARE
  v_roster_id INTEGER;
  v_frozen_at TIMESTAMPTZ;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_roster_id := OLD.roster_id;
  ELSE
    v_roster_id := NEW.roster_id;
  END IF;

  SELECT frozen_at INTO v_frozen_at FROM night_rosters WHERE id = v_roster_id;

  IF v_frozen_at IS NOT NULL THEN
    RAISE EXCEPTION 'roster % is frozen; roster_entries rows are immutable', v_roster_id;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  ELSE
    RETURN NEW;
  END IF;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_forbid_roster_entry_mutation_when_frozen
BEFORE INSERT OR UPDATE OR DELETE ON roster_entries
FOR EACH ROW EXECUTE FUNCTION forbid_roster_entry_mutation_when_frozen();
