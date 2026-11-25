-- Align the existing WebB Development database with Prisma fields used by the
-- Admin/Public catalog APIs. All additions are nullable or have a safe default.
-- No product, offer, set, binding, order, purchase, attempt, or result is removed.

BEGIN;

ALTER TABLE "webb_exam_families"
  ADD COLUMN "homeSubtitle" TEXT,
  ADD COLUMN "homeCoverImage" TEXT;

ALTER TABLE "webb_exam_sets"
  ADD COLUMN "familyId" TEXT,
  ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "webb_offers"
  ADD COLUMN "currencyCode" VARCHAR(3),
  ADD COLUMN "taxTreatment" TEXT;

ALTER TABLE "webb_offer_sets"
  ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "webb_orders"
  ADD COLUMN "currencyCode" VARCHAR(3);

ALTER TABLE "webb_exam_sets"
  ADD CONSTRAINT "webb_exam_sets_familyId_fkey"
  FOREIGN KEY ("familyId") REFERENCES "webb_exam_families"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "webb_exam_sets"
  ADD CONSTRAINT "webb_exam_sets_one_catalog_parent_check"
  CHECK ("familyId" IS NULL OR "subjectId" IS NULL);

CREATE INDEX "webb_exam_sets_familyId_position_idx"
  ON "webb_exam_sets"("familyId", "position");

CREATE INDEX "webb_offer_sets_examSetId_position_idx"
  ON "webb_offer_sets"("examSetId", "position");

WITH ranked AS (
  SELECT "offerId", "examSetId",
         ROW_NUMBER() OVER (PARTITION BY "examSetId" ORDER BY "createdAt", "offerId") - 1 AS ordinal
  FROM "webb_offer_sets"
)
UPDATE "webb_offer_sets" AS binding
SET "position" = ranked.ordinal::INTEGER
FROM ranked
WHERE binding."offerId" = ranked."offerId"
  AND binding."examSetId" = ranked."examSetId";

WITH ranked AS (
  SELECT "id",
         ROW_NUMBER() OVER (
           PARTITION BY COALESCE("subjectId", "familyId", '__UNMAPPED__')
           ORDER BY "createdAt", "id"
         ) - 1 AS ordinal
  FROM "webb_exam_sets"
)
UPDATE "webb_exam_sets" AS exam_set
SET "position" = ranked.ordinal::INTEGER
FROM ranked
WHERE exam_set."id" = ranked."id";

COMMIT;
