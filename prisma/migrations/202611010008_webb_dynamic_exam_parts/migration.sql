-- Additive WebB-only dynamic part model. No legacy rows are backfilled or rewritten.
CREATE TYPE "webb_exam_content_mode" AS ENUM ('PDF', 'STRUCTURED');

CREATE TABLE "webb_exam_parts" (
  "id" TEXT NOT NULL,
  "examSetId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "position" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "webb_exam_parts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webb_exam_parts_examSetId_fkey" FOREIGN KEY ("examSetId")
    REFERENCES "webb_exam_sets"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "webb_exam_parts_examSetId_code_key"
  ON "webb_exam_parts"("examSetId", "code");
CREATE UNIQUE INDEX "webb_exam_parts_examSetId_position_key"
  ON "webb_exam_parts"("examSetId", "position");
CREATE INDEX "webb_exam_parts_examSetId_idx"
  ON "webb_exam_parts"("examSetId");

CREATE TABLE "webb_exam_version_parts" (
  "id" TEXT NOT NULL,
  "examVersionId" TEXT NOT NULL,
  "partId" TEXT NOT NULL,
  "partCodeSnapshot" TEXT NOT NULL,
  "titleSnapshot" TEXT NOT NULL,
  "position" INTEGER NOT NULL,
  "contentMode" "webb_exam_content_mode" NOT NULL,
  "metadataSnapshot" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "webb_exam_version_parts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webb_exam_version_parts_examVersionId_fkey" FOREIGN KEY ("examVersionId")
    REFERENCES "webb_exam_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "webb_exam_version_parts_partId_fkey" FOREIGN KEY ("partId")
    REFERENCES "webb_exam_parts"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "webb_exam_version_parts_examVersionId_partId_key"
  ON "webb_exam_version_parts"("examVersionId", "partId");
CREATE UNIQUE INDEX "webb_exam_version_parts_examVersionId_position_key"
  ON "webb_exam_version_parts"("examVersionId", "position");
CREATE UNIQUE INDEX "webb_exam_version_parts_examVersionId_id_key"
  ON "webb_exam_version_parts"("examVersionId", "id");
CREATE INDEX "webb_exam_version_parts_partId_idx"
  ON "webb_exam_version_parts"("partId");

ALTER TABLE "webb_exam_questions"
  ADD COLUMN "versionPartId" TEXT,
  ADD CONSTRAINT "webb_exam_questions_versionPartId_fkey" FOREIGN KEY ("versionPartId")
    REFERENCES "webb_exam_version_parts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "webb_exam_questions_versionPartId_idx"
  ON "webb_exam_questions"("versionPartId");

ALTER TABLE "webb_exam_version_artifacts"
  ADD COLUMN "versionPartId" TEXT,
  ADD CONSTRAINT "webb_exam_version_artifacts_versionPartId_fkey" FOREIGN KEY ("versionPartId")
    REFERENCES "webb_exam_version_parts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "webb_exam_version_artifacts_versionPartId_idx"
  ON "webb_exam_version_artifacts"("versionPartId");
