BEGIN;

CREATE TYPE "webb_catalog_visibility" AS ENUM ('DRAFT', 'COMING_SOON', 'AVAILABLE', 'HIDDEN', 'RETIRED');

CREATE TABLE "webb_exam_families" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "position" INTEGER NOT NULL DEFAULT 0,
  "visibility" "webb_catalog_visibility" NOT NULL DEFAULT 'DRAFT',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "webb_exam_families_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "webb_exam_families_code_key" ON "webb_exam_families"("code");

CREATE TABLE "webb_subject_groups" (
  "id" TEXT NOT NULL,
  "familyId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "position" INTEGER NOT NULL DEFAULT 0,
  "visibility" "webb_catalog_visibility" NOT NULL DEFAULT 'DRAFT',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "webb_subject_groups_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webb_subject_groups_familyId_fkey" FOREIGN KEY ("familyId")
    REFERENCES "webb_exam_families"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "webb_subject_groups_familyId_code_key" ON "webb_subject_groups"("familyId", "code");
CREATE UNIQUE INDEX "webb_subject_groups_familyId_id_key" ON "webb_subject_groups"("familyId", "id");
CREATE INDEX "webb_subject_groups_familyId_position_idx" ON "webb_subject_groups"("familyId", "position");

CREATE TABLE "webb_subjects" (
  "id" TEXT NOT NULL,
  "familyId" TEXT NOT NULL,
  "subjectGroupId" TEXT,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "position" INTEGER NOT NULL DEFAULT 0,
  "visibility" "webb_catalog_visibility" NOT NULL DEFAULT 'DRAFT',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "webb_subjects_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webb_subjects_familyId_fkey" FOREIGN KEY ("familyId")
    REFERENCES "webb_exam_families"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "webb_subjects_familyId_subjectGroupId_fkey" FOREIGN KEY ("familyId", "subjectGroupId")
    REFERENCES "webb_subject_groups"("familyId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "webb_subjects_familyId_code_key" ON "webb_subjects"("familyId", "code");
CREATE UNIQUE INDEX "webb_subjects_familyId_id_key" ON "webb_subjects"("familyId", "id");
CREATE INDEX "webb_subjects_familyId_subjectGroupId_position_idx" ON "webb_subjects"("familyId", "subjectGroupId", "position");

ALTER TABLE "webb_exam_sets" ADD COLUMN "subjectId" TEXT;
ALTER TABLE "webb_exam_sets" ADD CONSTRAINT "webb_exam_sets_subjectId_fkey" FOREIGN KEY ("subjectId")
  REFERENCES "webb_subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "webb_exam_sets_subjectId_idx" ON "webb_exam_sets"("subjectId");

COMMIT;
