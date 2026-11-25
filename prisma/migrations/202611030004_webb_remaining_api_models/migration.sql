-- Bring the existing WebB Development database in line with the current Prisma
-- models used by Attempts, Artifacts, Solutions, Bundles, Requests and Refunds.
-- New tables are empty; existing history is not rewritten.

BEGIN;

CREATE TYPE "webb_solution_status" AS ENUM ('DRAFT', 'RELEASED', 'RETIRED');
CREATE TYPE "webb_student_request_type" AS ENUM ('RETRY', 'REFUND', 'REVOKE');
CREATE TYPE "webb_student_request_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

ALTER TABLE "webb_attempts"
  ADD COLUMN "deadlineAt" TIMESTAMP(3),
  ADD COLUMN "durationSeconds" INTEGER,
  ADD COLUMN "expiredAt" TIMESTAMP(3);

CREATE TABLE "webb_artifact_retirements" (
  "id" TEXT NOT NULL,
  "examVersionId" TEXT NOT NULL,
  "artifactId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "retiredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "webb_artifact_retirements_pkey" PRIMARY KEY ("id")
);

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
  CONSTRAINT "webb_exam_solutions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "webb_order_bundles" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "offerId" TEXT NOT NULL,
  "composition" JSONB NOT NULL,
  "compositionHash" TEXT NOT NULL,
  "currencyCode" VARCHAR(3) NOT NULL,
  "taxTreatment" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "webb_order_bundles_pkey" PRIMARY KEY ("id")
);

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
  CONSTRAINT "webb_student_requests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "webb_student_request_events" (
  "id" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "fromStatus" "webb_student_request_status",
  "toStatus" "webb_student_request_status" NOT NULL,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "webb_student_request_events_pkey" PRIMARY KEY ("id")
);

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
  CONSTRAINT "webb_refund_decisions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "webb_purchase_revocations" (
  "id" TEXT NOT NULL,
  "purchaseId" TEXT NOT NULL,
  "revokedById" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "revokedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "webb_purchase_revocations_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "webb_artifact_retirements_retiredAt_idx" ON "webb_artifact_retirements"("retiredAt");
CREATE UNIQUE INDEX "webb_artifact_retirements_examVersionId_artifactId_key" ON "webb_artifact_retirements"("examVersionId", "artifactId");
CREATE INDEX "webb_exam_solutions_examVersionId_status_idx" ON "webb_exam_solutions"("examVersionId", "status");
CREATE UNIQUE INDEX "webb_exam_solutions_examVersionId_scopeKey_key" ON "webb_exam_solutions"("examVersionId", "scopeKey");
CREATE UNIQUE INDEX "webb_order_bundles_orderId_key" ON "webb_order_bundles"("orderId");
CREATE UNIQUE INDEX "webb_student_requests_requestRef_key" ON "webb_student_requests"("requestRef");
CREATE INDEX "webb_student_requests_type_status_createdAt_idx" ON "webb_student_requests"("type", "status", "createdAt");
CREATE INDEX "webb_student_requests_studentId_createdAt_idx" ON "webb_student_requests"("studentId", "createdAt");
CREATE INDEX "webb_student_requests_purchaseId_attemptId_idx" ON "webb_student_requests"("purchaseId", "attemptId");
CREATE UNIQUE INDEX "webb_student_requests_studentId_requestKey_key" ON "webb_student_requests"("studentId", "requestKey");
CREATE INDEX "webb_student_request_events_requestId_createdAt_idx" ON "webb_student_request_events"("requestId", "createdAt");
CREATE UNIQUE INDEX "webb_refund_decisions_requestId_key" ON "webb_refund_decisions"("requestId");
CREATE UNIQUE INDEX "webb_refund_decisions_orderId_key" ON "webb_refund_decisions"("orderId");
CREATE INDEX "webb_refund_decisions_status_authorizedAt_idx" ON "webb_refund_decisions"("status", "authorizedAt");
CREATE UNIQUE INDEX "webb_purchase_revocations_purchaseId_key" ON "webb_purchase_revocations"("purchaseId");
CREATE INDEX "webb_purchase_revocations_revokedAt_idx" ON "webb_purchase_revocations"("revokedAt");

ALTER TABLE "webb_artifact_retirements"
  ADD CONSTRAINT "webb_artifact_retirements_examVersionId_artifactId_fkey"
  FOREIGN KEY ("examVersionId", "artifactId") REFERENCES "webb_exam_version_artifacts"("examVersionId", "artifactId")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "webb_exam_solutions"
  ADD CONSTRAINT "webb_exam_solutions_examVersionId_fkey"
  FOREIGN KEY ("examVersionId") REFERENCES "webb_exam_versions"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "webb_order_bundles"
  ADD CONSTRAINT "webb_order_bundles_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "webb_orders"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "webb_order_bundles"
  ADD CONSTRAINT "webb_order_bundles_offerId_fkey"
  FOREIGN KEY ("offerId") REFERENCES "webb_offers"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "webb_student_requests"
  ADD CONSTRAINT "webb_student_requests_studentId_fkey"
  FOREIGN KEY ("studentId") REFERENCES "webb_student_profiles"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "webb_student_requests"
  ADD CONSTRAINT "webb_student_requests_purchaseId_fkey"
  FOREIGN KEY ("purchaseId") REFERENCES "webb_purchases"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "webb_student_requests"
  ADD CONSTRAINT "webb_student_requests_attemptId_fkey"
  FOREIGN KEY ("attemptId") REFERENCES "webb_attempts"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "webb_student_request_events"
  ADD CONSTRAINT "webb_student_request_events_requestId_fkey"
  FOREIGN KEY ("requestId") REFERENCES "webb_student_requests"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "webb_refund_decisions"
  ADD CONSTRAINT "webb_refund_decisions_requestId_fkey"
  FOREIGN KEY ("requestId") REFERENCES "webb_student_requests"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "webb_refund_decisions"
  ADD CONSTRAINT "webb_refund_decisions_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "webb_orders"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "webb_purchase_revocations"
  ADD CONSTRAINT "webb_purchase_revocations_purchaseId_fkey"
  FOREIGN KEY ("purchaseId") REFERENCES "webb_purchases"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
