-- AlterTable
ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "forearm_cm" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "body_composition_snapshots" ADD COLUMN IF NOT EXISTS "forearm_cm" DOUBLE PRECISION;
