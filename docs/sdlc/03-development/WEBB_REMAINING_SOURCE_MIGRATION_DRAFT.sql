-- DRAFT ONLY — do not apply without separate Exact SQL + Exact Target approval.
-- Adds immutable Version-bound structured Solutions with explicit release state.
-- Existing Order, Purchase, Attempt, Result, Answer, Version and Audit rows are untouched.

CREATE TYPE "webb_solution_status" AS ENUM ('DRAFT', 'RELEASED', 'RETIRED');

CREATE TABLE "webb_exam_solutions" (
  "id" TEXT NOT NULL,
  "examVersionId" TEXT NOT NULL,
  "manifestHash" TEXT NOT NULL,
  "scopeKey" TEXT NOT NULL,
  "partId" TEXT,
  "content" JSONB NOT NULL,
  "contentHash" TEXT NOT NULL,
  "status" "webb_solution_status" NOT NULL DEFAULT 'DRAFT',
  "createdById" TEXT NOT NULL,
  "releasedById" TEXT,
  "releasedAt" TIMESTAMP(3),
  "retiredAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "webb_exam_solutions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webb_exam_solutions_examVersionId_fkey"
    FOREIGN KEY ("examVersionId") REFERENCES "webb_exam_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "webb_exam_solutions_examVersionId_scopeKey_key"
  ON "webb_exam_solutions"("examVersionId", "scopeKey");
CREATE INDEX "webb_exam_solutions_examVersionId_status_idx"
  ON "webb_exam_solutions"("examVersionId", "status");

-- Existing historical Attempts retain NULL duration/deadline and fail closed for new runtime writes.
ALTER TABLE "webb_attempts"
  ADD COLUMN "durationSeconds" INTEGER,
  ADD COLUMN "deadlineAt" TIMESTAMP(3),
  ADD COLUMN "expiredAt" TIMESTAMP(3);

ALTER TABLE "webb_attempts"
  ADD CONSTRAINT "webb_attempts_durationSeconds_check"
    CHECK ("durationSeconds" IS NULL OR ("durationSeconds" > 0 AND "durationSeconds" <= 86400)),
  ADD CONSTRAINT "webb_attempts_deadline_requires_duration_check"
    CHECK (("deadlineAt" IS NULL AND "durationSeconds" IS NULL) OR ("deadlineAt" IS NOT NULL AND "durationSeconds" IS NOT NULL));

-- Bundle checkout uses one aggregate Order and one immutable composition snapshot.
ALTER TABLE "webb_offers"
  ADD COLUMN "currencyCode" VARCHAR(3),
  ADD COLUMN "taxTreatment" TEXT;

ALTER TABLE "webb_orders"
  ADD COLUMN "currencyCode" VARCHAR(3);

CREATE TABLE "webb_order_bundles" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "offerId" TEXT NOT NULL,
  "composition" JSONB NOT NULL,
  "compositionHash" TEXT NOT NULL,
  "currencyCode" VARCHAR(3) NOT NULL,
  "taxTreatment" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "webb_order_bundles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webb_order_bundles_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "webb_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "webb_order_bundles_offerId_fkey"
    FOREIGN KEY ("offerId") REFERENCES "webb_offers"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "webb_order_bundles_orderId_key" ON "webb_order_bundles"("orderId");
CREATE INDEX "webb_order_bundles_offerId_createdAt_idx" ON "webb_order_bundles"("offerId", "createdAt");

-- Published artifact retirement is an audited tombstone; stored bytes and references remain.
CREATE TABLE "webb_artifact_retirements" (
  "id" TEXT NOT NULL,
  "examVersionId" TEXT NOT NULL,
  "artifactId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "retiredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "webb_artifact_retirements_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webb_artifact_retirements_artifact_fkey"
    FOREIGN KEY ("examVersionId", "artifactId") REFERENCES "webb_exam_version_artifacts"("examVersionId", "artifactId") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "webb_artifact_retirements_examVersionId_artifactId_key"
  ON "webb_artifact_retirements"("examVersionId", "artifactId");

-- Typed Student request targets and append-only transitions; no refund settlement or revoke side effect.
CREATE TYPE "webb_student_request_type" AS ENUM ('RETRY', 'REFUND', 'REVOKE');
CREATE TYPE "webb_student_request_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "webb_student_requests" (
  "id" TEXT NOT NULL,
  "requestRef" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "purchaseId" TEXT,
  "attemptId" TEXT,
  "type" "webb_student_request_type" NOT NULL,
  "status" "webb_student_request_status" NOT NULL DEFAULT 'PENDING',
  "requestKey" TEXT NOT NULL,
  "payloadHash" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "decisionNote" TEXT,
  "decidedById" TEXT,
  "decidedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "webb_student_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webb_student_requests_student_fkey" FOREIGN KEY ("studentId") REFERENCES "webb_student_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "webb_student_requests_purchase_fkey" FOREIGN KEY ("purchaseId") REFERENCES "webb_purchases"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "webb_student_requests_attempt_fkey" FOREIGN KEY ("attemptId") REFERENCES "webb_attempts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "webb_student_requests_target_check" CHECK (
    ("type" = 'RETRY' AND "purchaseId" IS NOT NULL AND "attemptId" IS NOT NULL) OR
    ("type" IN ('REFUND', 'REVOKE') AND "purchaseId" IS NOT NULL AND "attemptId" IS NULL)
  )
);
CREATE UNIQUE INDEX "webb_student_requests_requestRef_key" ON "webb_student_requests"("requestRef");
CREATE UNIQUE INDEX "webb_student_requests_studentId_requestKey_key" ON "webb_student_requests"("studentId", "requestKey");
CREATE INDEX "webb_student_requests_type_status_createdAt_idx" ON "webb_student_requests"("type", "status", "createdAt");
CREATE INDEX "webb_student_requests_studentId_createdAt_idx" ON "webb_student_requests"("studentId", "createdAt");
CREATE INDEX "webb_student_requests_purchaseId_attemptId_idx" ON "webb_student_requests"("purchaseId", "attemptId");

CREATE TABLE "webb_student_request_events" (
  "id" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "fromStatus" "webb_student_request_status",
  "toStatus" "webb_student_request_status" NOT NULL,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "webb_student_request_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webb_student_request_events_request_fkey" FOREIGN KEY ("requestId") REFERENCES "webb_student_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "webb_student_request_events_requestId_createdAt_idx" ON "webb_student_request_events"("requestId", "createdAt");

-- Explicit operational refund authorization; this does not represent provider settlement.
CREATE TABLE "webb_refund_decisions" (
  "id" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "amount" DECIMAL(10,2) NOT NULL,
  "currencyCode" VARCHAR(3) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'AUTHORIZED_PENDING_SETTLEMENT',
  "authorizedById" TEXT NOT NULL,
  "authorizedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "decisionNote" TEXT NOT NULL,
  CONSTRAINT "webb_refund_decisions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webb_refund_decisions_request_fkey" FOREIGN KEY ("requestId") REFERENCES "webb_student_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "webb_refund_decisions_order_fkey" FOREIGN KEY ("orderId") REFERENCES "webb_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "webb_refund_decisions_amount_check" CHECK ("amount" > 0),
  CONSTRAINT "webb_refund_decisions_currency_check" CHECK ("currencyCode" ~ '^[A-Z]{3}$'),
  CONSTRAINT "webb_refund_decisions_status_check" CHECK ("status" = 'AUTHORIZED_PENDING_SETTLEMENT')
);
CREATE UNIQUE INDEX "webb_refund_decisions_requestId_key" ON "webb_refund_decisions"("requestId");
CREATE UNIQUE INDEX "webb_refund_decisions_orderId_key" ON "webb_refund_decisions"("orderId");

-- Explicit per-Purchase entitlement revocation; attempts, results and orders remain unchanged.
CREATE TABLE "webb_purchase_revocations" (
  "id" TEXT NOT NULL,
  "purchaseId" TEXT NOT NULL,
  "revokedById" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "revokedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "webb_purchase_revocations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webb_purchase_revocations_purchase_fkey" FOREIGN KEY ("purchaseId") REFERENCES "webb_purchases"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "webb_purchase_revocations_purchaseId_key" ON "webb_purchase_revocations"("purchaseId");
CREATE INDEX "webb_purchase_revocations_revokedAt_idx" ON "webb_purchase_revocations"("revokedAt");

-- Applied 2026-11-03 as prisma/migrations/202611030002_webb_admin_session_revocations/migration.sql.
-- WebB API access revocation cutoff. It does not revoke the NextAuth JWT from WebA/shared endpoints.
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
