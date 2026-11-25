ALTER TABLE "webb_exam_versions"
ADD COLUMN "parentVersionId" TEXT;

ALTER TABLE "webb_exam_versions"
ADD CONSTRAINT "webb_exam_versions_parentVersionId_fkey"
FOREIGN KEY ("parentVersionId") REFERENCES "webb_exam_versions"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "webb_exam_versions_parentVersionId_idx"
ON "webb_exam_versions"("parentVersionId");

ALTER TABLE "webb_scoring_revisions"
ADD COLUMN "dynamicRules" JSONB;
