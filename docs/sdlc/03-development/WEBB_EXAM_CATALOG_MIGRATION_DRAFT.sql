-- DRAFT ONLY — DO NOT APPLY.
-- Target: separately approved disposable WebB Development PostgreSQL database.
-- Additive catalog hierarchy/content references; no Product/Offer/Set/Version/Question
-- rows are deleted or rewritten. Published Version manifests and history remain intact.

-- PRE-CHECKS (run read-only after target approval):
-- 1. Confirm the target database and migration history; do not run MIG-009/010/011 again.
-- 2. Confirm these tables/columns exist:
--    webb_exam_families(id, description, position, visibility),
--    webb_exam_sets(id, subjectId, createdAt), webb_offer_sets(offerId, examSetId, createdAt).
-- 3. Confirm the proposed new columns do not exist yet. Use the migration history and
--    PostgreSQL catalog, not a second ALTER attempt, to detect a prior application.
-- 4. Export read-only counts/IDs for families, sets, offers, offer-set bindings, versions,
--    purchases, attempts and results. Preserve as the pre-apply evidence set.

BEGIN;

ALTER TABLE "webb_exam_families"
  ADD COLUMN "homeSubtitle" TEXT,
  ADD COLUMN "homeCoverImage" TEXT;

ALTER TABLE "webb_exam_sets"
  ADD COLUMN "familyId" TEXT,
  ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "webb_offer_sets"
  ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "webb_exam_sets"
  ADD CONSTRAINT "webb_exam_sets_familyId_fkey"
  FOREIGN KEY ("familyId") REFERENCES "webb_exam_families"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- A Set belongs either directly to a Family (set-first) or through a Subject
-- (subject-first). NULL/NULL is retained as explicitly unmapped legacy data until
-- an owner-approved mapping is supplied. A Set must never be assigned both ways.
ALTER TABLE "webb_exam_sets"
  ADD CONSTRAINT "webb_exam_sets_one_catalog_parent_check"
  CHECK ("familyId" IS NULL OR "subjectId" IS NULL);

CREATE INDEX "webb_exam_sets_familyId_position_idx"
  ON "webb_exam_sets"("familyId", "position");
CREATE INDEX "webb_offer_sets_examSetId_position_idx"
  ON "webb_offer_sets"("examSetId", "position");

-- Deterministic initial ordering for existing offer/set bindings. This preserves
-- records and version bindings; an Admin may reorder later through the API.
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

-- POST-CHECKS (read-only):
-- 1. Compare all pre/post business row counts and preserved IDs; no history count may fall.
-- 2. Verify all direct family references resolve, no Set has both parents, and each Set's
--    offer bindings have the deterministic zero-based position sequence seeded above.
-- 3. Confirm existing subject-bound Sets remain subject-bound and all Version/Published
--    manifest, order, purchase, attempt and result references are unchanged.
-- 4. No family cover/content is fabricated: new home fields remain NULL until approved
--    content/asset references are supplied. Existing family description is reused for the
--    current detail description; no duplicate detailDescription column is introduced.
-- 5. Flow is derived: subject-linked children => subject-first; direct family Sets => set-first.
--    Mixed direct/subject children are rejected by the consumer. Unmapped NULL/NULL Sets
--    require owner-approved family mapping before they can be displayed.
-- 6. Part settings continue to use version-bound WebbExamVersionPart.metadataSnapshot;
--    no Set-level duplicate settings columns are added. Published manifests are immutable.
--
-- ROLLBACK PLAN (only with target approval and a verified backup):
-- Stop WebB writers; confirm no post-migration source has written non-NULL home fields,
-- familyId, or non-default ordering; then remove the CHECK/FK/indexes and added columns
-- in one approved rollback transaction. This loses any post-apply content/order edits.
-- If any such values exist, do NOT rollback; use a forward repair migration instead.
-- No rollback or SQL in this draft has been executed.
--
-- FORWARD-REPAIR PLAN:
-- If any pre/post-check fails, stop writes and preserve the target snapshot. Do not
-- re-run this draft and do not use rollback after catalog rows have been authored.
-- Prepare a separately reviewed additive repair migration from the exact failed check:
-- resolve only approved family/subject mappings, restore deterministic positions, or
-- correct the FK/check/index definition. Re-run the complete post-check set and compare
-- preserved history IDs/counts before reopening writers. Never rewrite a Published
-- Version manifest or infer ownership for NULL/NULL legacy Exam Sets.
