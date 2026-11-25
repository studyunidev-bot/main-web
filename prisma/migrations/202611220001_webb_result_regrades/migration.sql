CREATE TABLE "webb_result_regrades" (
  "id" TEXT NOT NULL,
  "examVersionId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "previewHash" TEXT NOT NULL,
  "categoryWeights" JSONB,
  "undoesId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "webb_result_regrades_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webb_result_regrades_examVersionId_fkey" FOREIGN KEY ("examVersionId") REFERENCES "webb_exam_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "webb_result_regrades_undoesId_fkey" FOREIGN KEY ("undoesId") REFERENCES "webb_result_regrades"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "webb_result_regrades_kind_check" CHECK (("undoesId" IS NULL) <> ("categoryWeights" IS NULL))
);

CREATE UNIQUE INDEX "webb_result_regrades_undoesId_key" ON "webb_result_regrades"("undoesId");
CREATE INDEX "webb_result_regrades_examVersionId_createdAt_idx" ON "webb_result_regrades"("examVersionId", "createdAt");

CREATE TABLE "webb_result_score_revisions" (
  "regradeId" TEXT NOT NULL,
  "resultId" TEXT NOT NULL,
  "before" JSONB NOT NULL,
  "after" JSONB NOT NULL,
  CONSTRAINT "webb_result_score_revisions_pkey" PRIMARY KEY ("regradeId", "resultId"),
  CONSTRAINT "webb_result_score_revisions_regradeId_fkey" FOREIGN KEY ("regradeId") REFERENCES "webb_result_regrades"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "webb_result_score_revisions_resultId_fkey" FOREIGN KEY ("resultId") REFERENCES "webb_exam_results"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "webb_result_score_revisions_resultId_idx" ON "webb_result_score_revisions"("resultId");
