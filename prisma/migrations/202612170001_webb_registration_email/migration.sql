BEGIN;

CREATE TABLE "webb_registration_emails" (
  "accountId" TEXT PRIMARY KEY REFERENCES "webb_student_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "recipient" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "firstAttemptAt" TIMESTAMP(3),
  "nextAttemptAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
  "acceptedAt" TIMESTAMP(3),
  "providerId" TEXT,
  "lastError" TEXT
);

CREATE INDEX "webb_registration_emails_nextAttemptAt_idx" ON "webb_registration_emails"("nextAttemptAt");

COMMIT;
