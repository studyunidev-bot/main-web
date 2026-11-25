ALTER TABLE "webb_products"
ADD COLUMN "isPublished" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "webb_exam_versions"
ADD COLUMN "answerKeyRevisionId" TEXT,
ADD COLUMN "scoringRevisionId" TEXT;

ALTER TABLE "webb_exam_version_artifacts"
ADD COLUMN "partId" TEXT;

CREATE UNIQUE INDEX "webb_exam_versions_answerKeyRevisionId_key"
ON "webb_exam_versions"("answerKeyRevisionId");

CREATE UNIQUE INDEX "webb_exam_versions_scoringRevisionId_key"
ON "webb_exam_versions"("scoringRevisionId");

ALTER TABLE "webb_exam_versions"
ADD CONSTRAINT "webb_exam_versions_answerKeyRevisionId_fkey"
FOREIGN KEY ("answerKeyRevisionId") REFERENCES "webb_answer_key_revisions"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "webb_exam_versions"
ADD CONSTRAINT "webb_exam_versions_scoringRevisionId_fkey"
FOREIGN KEY ("scoringRevisionId") REFERENCES "webb_scoring_revisions"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE OR REPLACE FUNCTION "webb_guard_exam_version_immutability"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."publishedAt" IS NOT NULL THEN
      RAISE EXCEPTION 'Published WebB Exam Versions cannot be deleted';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD."publishedAt" IS NOT NULL THEN
    IF NEW."examSetId" IS DISTINCT FROM OLD."examSetId"
      OR NEW."revision" IS DISTINCT FROM OLD."revision"
      OR NEW."manifest" IS DISTINCT FROM OLD."manifest"
      OR NEW."manifestHash" IS DISTINCT FROM OLD."manifestHash"
      OR NEW."contentHash" IS DISTINCT FROM OLD."contentHash"
      OR NEW."canonicalization" IS DISTINCT FROM OLD."canonicalization"
      OR NEW."answerKeyRevisionId" IS DISTINCT FROM OLD."answerKeyRevisionId"
      OR NEW."scoringRevisionId" IS DISTINCT FROM OLD."scoringRevisionId"
      OR NEW."publishedAt" IS DISTINCT FROM OLD."publishedAt" THEN
      RAISE EXCEPTION 'Published WebB Exam Version identity is immutable';
    END IF;

    IF NEW."status" IS DISTINCT FROM OLD."status"
      AND NOT (OLD."status" = 'PUBLISHED' AND NEW."status" = 'RETIRED') THEN
      RAISE EXCEPTION 'Published WebB Exam Version status transition is invalid';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION "webb_validate_exam_version_revision_binding"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW."status" = 'PUBLISHED' THEN
    RAISE EXCEPTION 'Create a WebB Exam Version as Draft before publication';
  END IF;

  IF NEW."publishedAt" IS NOT NULL AND NEW."status" NOT IN ('PUBLISHED', 'RETIRED') THEN
    RAISE EXCEPTION 'Only published or retired WebB Exam Versions may have publishedAt';
  END IF;

  IF NEW."status" = 'PUBLISHED' OR NEW."status" = 'RETIRED' THEN
    IF NEW."publishedAt" IS NULL
      OR NEW."answerKeyRevisionId" IS NULL
      OR NEW."scoringRevisionId" IS NULL THEN
      RAISE EXCEPTION 'Published WebB Exam Version requires publication time and pinned Answer Key and Scoring revisions';
    END IF;
  END IF;

  IF NEW."answerKeyRevisionId" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "webb_answer_key_revisions"
    WHERE "id" = NEW."answerKeyRevisionId" AND "examVersionId" = NEW."id"
  ) THEN
    RAISE EXCEPTION 'Answer Key revision must belong to the same WebB Exam Version';
  END IF;

  IF NEW."scoringRevisionId" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "webb_scoring_revisions"
    WHERE "id" = NEW."scoringRevisionId" AND "examVersionId" = NEW."id"
  ) THEN
    RAISE EXCEPTION 'Scoring revision must belong to the same WebB Exam Version';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "webb_exam_version_revision_binding"
BEFORE INSERT OR UPDATE ON "webb_exam_versions"
FOR EACH ROW EXECUTE FUNCTION "webb_validate_exam_version_revision_binding"();
