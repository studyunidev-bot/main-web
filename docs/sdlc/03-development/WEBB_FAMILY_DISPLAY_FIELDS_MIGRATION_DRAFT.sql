-- DRAFT ONLY — DO NOT APPLY without separate Exact SQL + Exact Target approval.
-- Proposed target: container webb-e2e-postgres-20261103, database
-- studyunith_webb_e2e_disposable, schema public. Never use Shared or Production DB.
-- This adds nullable display fields already present in Prisma's WebbExamFamily model.
-- Existing rows remain NULL; no business data is backfilled or rewritten.

-- PRE-CHECKS (read-only):
-- 1. Confirm the approved container ID, loopback port 55432, database and schema.
-- 2. Confirm the target is the isolated disposable WebB E2E database and inspect
--    completed Prisma migration history; do not run prisma migrate deploy.
-- 3. Confirm webb_exam_families exists and both homeSubtitle and homeCoverImage
--    are absent. Stop if either column already exists.
-- 4. Record family, product, set, version, review, order, purchase, attempt and
--    result counts plus stable IDs as the pre-apply evidence set.

BEGIN;

ALTER TABLE "webb_exam_families"
  ADD COLUMN "homeSubtitle" TEXT,
  ADD COLUMN "homeCoverImage" TEXT;

COMMIT;

-- POST-CHECKS (read-only):
-- 1. Confirm both columns exist as nullable TEXT in public.webb_exam_families.
-- 2. Confirm all pre-apply business row counts and stable IDs are preserved.
-- 3. Confirm existing rows have NULL in both fields; no author, image or display
--    content was inferred or backfilled.
-- 4. Confirm the Test App can read and write family records through its API and
--    Prisma, with PostgreSQL readback and reload persistence.
-- 5. Verify the migration history entry only if applied through an explicitly
--    approved migration-aware procedure. Do not apply unrelated pending migrations.

-- REPAIR:
-- If the transaction fails, PostgreSQL rolls both column additions back together.
-- If an externally interrupted apply leaves either column present, stop and inspect
-- the catalog/history before any repair. Do not drop columns automatically.
