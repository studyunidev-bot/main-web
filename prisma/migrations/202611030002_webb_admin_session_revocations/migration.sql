-- Persist a WebB-only JWT issue-time cutoff. This does not revoke the shared JWT globally.
CREATE TABLE "webb_admin_session_revocations" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "revokedBeforeEpochSeconds" INTEGER NOT NULL,
  "revokedById" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "webb_admin_session_revocations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webb_admin_session_revocations_user_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "webb_admin_session_revocations_userId_key" ON "webb_admin_session_revocations"("userId");
CREATE INDEX "webb_admin_session_revocations_revokedBeforeEpochSeconds_idx" ON "webb_admin_session_revocations"("revokedBeforeEpochSeconds");
