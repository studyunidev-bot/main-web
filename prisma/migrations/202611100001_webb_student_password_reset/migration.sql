BEGIN;

CREATE TABLE "webb_student_password_resets" (
  "id" TEXT NOT NULL,
  "accountId" TEXT NOT NULL,
  "otpHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "resendAfter" TIMESTAMP(3) NOT NULL,
  "verifiedAt" TIMESTAMP(3),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "webb_student_password_resets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webb_student_password_resets_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "webb_student_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "webb_student_password_resets_accountId_key" ON "webb_student_password_resets"("accountId");
CREATE INDEX "webb_student_password_resets_expiresAt_idx" ON "webb_student_password_resets"("expiresAt");

COMMIT;
