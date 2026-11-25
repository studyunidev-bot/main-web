-- Expand trial ownership while preserving every existing student-owned attempt.
-- Disable guest starts before rollback; once guest rows exist, keep this nullable
-- schema or restore a reviewed backup rather than dropping their owner data.
ALTER TABLE "webb_trial_attempts"
  ALTER COLUMN "studentId" DROP NOT NULL,
  ADD COLUMN "guestSessionHash" TEXT;

CREATE INDEX "webb_trial_attempts_guestSessionHash_status_createdAt_idx"
  ON "webb_trial_attempts"("guestSessionHash", "status", "createdAt");

ALTER TABLE "webb_trial_attempts"
  ADD CONSTRAINT "webb_trial_attempt_owner_check"
  CHECK (
    ("studentId" IS NOT NULL AND "guestSessionHash" IS NULL)
    OR ("studentId" IS NULL AND "guestSessionHash" ~ '^[a-f0-9]{64}$')
  );
