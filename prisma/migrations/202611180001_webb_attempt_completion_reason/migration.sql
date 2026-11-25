ALTER TABLE "webb_attempts"
  ADD COLUMN "lastSeenAt" TIMESTAMP(3),
  ADD COLUMN "completionReason" TEXT;

CREATE INDEX "webb_attempts_status_lastSeenAt_idx"
  ON "webb_attempts"("status", "lastSeenAt");
