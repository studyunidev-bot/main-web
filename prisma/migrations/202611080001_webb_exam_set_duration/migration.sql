ALTER TABLE "webb_exam_sets" ADD COLUMN "durationMinutes" INTEGER;
ALTER TABLE "webb_exam_versions" ADD COLUMN "durationMinutesSnapshot" INTEGER;

ALTER TABLE "webb_exam_sets" ADD CONSTRAINT "webb_exam_sets_durationMinutes_check"
  CHECK ("durationMinutes" IS NULL OR "durationMinutes" BETWEEN 1 AND 1440);
ALTER TABLE "webb_exam_versions" ADD CONSTRAINT "webb_exam_versions_durationMinutesSnapshot_check"
  CHECK ("durationMinutesSnapshot" IS NULL OR "durationMinutesSnapshot" BETWEEN 1 AND 1440);
