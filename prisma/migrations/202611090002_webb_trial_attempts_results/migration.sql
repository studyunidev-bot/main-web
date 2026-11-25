BEGIN;

CREATE TABLE "webb_trial_attempts" (
  "id" TEXT NOT NULL,
  "attemptRef" TEXT NOT NULL,
  "activeKey" TEXT,
  "studentId" TEXT NOT NULL,
  "productCode" TEXT NOT NULL,
  "productTitle" TEXT NOT NULL,
  "setName" TEXT NOT NULL,
  "examVersionId" TEXT NOT NULL,
  "manifestHash" TEXT NOT NULL,
  "answerKeyRevisionId" TEXT NOT NULL,
  "scoringRevisionId" TEXT NOT NULL,
  "versionBindingStatus" "webb_version_binding_status" NOT NULL DEFAULT 'KNOWN',
  "answerKeySnapshot" JSONB NOT NULL,
  "scoringSnapshot" JSONB NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "durationSeconds" INTEGER NOT NULL,
  "deadlineAt" TIMESTAMP(3) NOT NULL,
  "expiredAt" TIMESTAMP(3),
  "submittedAt" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'in_progress',
  "answersJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "webb_trial_attempts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webb_trial_attempts_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "webb_student_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "webb_trial_attempts_examVersionId_fkey" FOREIGN KEY ("examVersionId") REFERENCES "webb_exam_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "webb_trial_attempts_examVersionId_answerKeyRevisionId_fkey" FOREIGN KEY ("examVersionId", "answerKeyRevisionId") REFERENCES "webb_answer_key_revisions"("examVersionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "webb_trial_attempts_examVersionId_scoringRevisionId_fkey" FOREIGN KEY ("examVersionId", "scoringRevisionId") REFERENCES "webb_scoring_revisions"("examVersionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "webb_trial_attempts_attemptRef_key" ON "webb_trial_attempts"("attemptRef");
CREATE UNIQUE INDEX "webb_trial_attempts_activeKey_key" ON "webb_trial_attempts"("activeKey");
CREATE INDEX "webb_trial_attempts_studentId_status_createdAt_idx" ON "webb_trial_attempts"("studentId", "status", "createdAt");
CREATE INDEX "webb_trial_attempts_examVersionId_status_idx" ON "webb_trial_attempts"("examVersionId", "status");

CREATE TABLE "webb_trial_results" (
  "id" TEXT NOT NULL,
  "attemptId" TEXT NOT NULL,
  "examVersionId" TEXT NOT NULL,
  "manifestHash" TEXT NOT NULL,
  "totalScore" DOUBLE PRECISION NOT NULL,
  "maxScore" DOUBLE PRECISION NOT NULL,
  "partsJson" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "webb_trial_results_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webb_trial_results_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "webb_trial_attempts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "webb_trial_results_examVersionId_fkey" FOREIGN KEY ("examVersionId") REFERENCES "webb_exam_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "webb_trial_results_attemptId_key" ON "webb_trial_results"("attemptId");
CREATE INDEX "webb_trial_results_examVersionId_createdAt_idx" ON "webb_trial_results"("examVersionId", "createdAt");

COMMIT;
