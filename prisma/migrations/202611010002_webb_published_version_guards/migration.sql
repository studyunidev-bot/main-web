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

CREATE TRIGGER "webb_exam_version_immutability"
BEFORE UPDATE OR DELETE ON "webb_exam_versions"
FOR EACH ROW EXECUTE FUNCTION "webb_guard_exam_version_immutability"();

CREATE OR REPLACE FUNCTION "webb_guard_published_version_content"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP <> 'INSERT' AND EXISTS (
    SELECT 1 FROM "webb_exam_versions"
    WHERE "id" = OLD."examVersionId" AND "publishedAt" IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Content attached to a published WebB Exam Version is immutable';
  END IF;

  IF TG_OP <> 'DELETE' AND EXISTS (
    SELECT 1 FROM "webb_exam_versions"
    WHERE "id" = NEW."examVersionId" AND "publishedAt" IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Content cannot be attached to a published WebB Exam Version';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "webb_exam_questions_published_immutable"
BEFORE INSERT OR UPDATE OR DELETE ON "webb_exam_questions"
FOR EACH ROW EXECUTE FUNCTION "webb_guard_published_version_content"();

CREATE TRIGGER "webb_exam_version_artifacts_published_immutable"
BEFORE INSERT OR UPDATE OR DELETE ON "webb_exam_version_artifacts"
FOR EACH ROW EXECUTE FUNCTION "webb_guard_published_version_content"();

CREATE TRIGGER "webb_answer_key_revisions_published_immutable"
BEFORE INSERT OR UPDATE OR DELETE ON "webb_answer_key_revisions"
FOR EACH ROW EXECUTE FUNCTION "webb_guard_published_version_content"();

CREATE TRIGGER "webb_scoring_revisions_published_immutable"
BEFORE INSERT OR UPDATE OR DELETE ON "webb_scoring_revisions"
FOR EACH ROW EXECUTE FUNCTION "webb_guard_published_version_content"();

CREATE TRIGGER "webb_review_records_published_immutable"
BEFORE INSERT OR UPDATE OR DELETE ON "webb_review_records"
FOR EACH ROW EXECUTE FUNCTION "webb_guard_published_version_content"();

CREATE OR REPLACE FUNCTION "webb_reject_immutable_history_truncate"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'TRUNCATE is disabled for WebB version and historical content tables';
END;
$$;

CREATE TRIGGER "webb_exam_versions_no_truncate"
BEFORE TRUNCATE ON "webb_exam_versions"
FOR EACH STATEMENT EXECUTE FUNCTION "webb_reject_immutable_history_truncate"();

CREATE TRIGGER "webb_exam_questions_no_truncate"
BEFORE TRUNCATE ON "webb_exam_questions"
FOR EACH STATEMENT EXECUTE FUNCTION "webb_reject_immutable_history_truncate"();

CREATE TRIGGER "webb_exam_version_artifacts_no_truncate"
BEFORE TRUNCATE ON "webb_exam_version_artifacts"
FOR EACH STATEMENT EXECUTE FUNCTION "webb_reject_immutable_history_truncate"();

CREATE TRIGGER "webb_answer_key_revisions_no_truncate"
BEFORE TRUNCATE ON "webb_answer_key_revisions"
FOR EACH STATEMENT EXECUTE FUNCTION "webb_reject_immutable_history_truncate"();

CREATE TRIGGER "webb_scoring_revisions_no_truncate"
BEFORE TRUNCATE ON "webb_scoring_revisions"
FOR EACH STATEMENT EXECUTE FUNCTION "webb_reject_immutable_history_truncate"();

CREATE TRIGGER "webb_review_records_no_truncate"
BEFORE TRUNCATE ON "webb_review_records"
FOR EACH STATEMENT EXECUTE FUNCTION "webb_reject_immutable_history_truncate"();
