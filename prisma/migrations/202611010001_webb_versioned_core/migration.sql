-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "webb_order_status" AS ENUM ('PENDING', 'PAID', 'EXPIRED', 'FAILED', 'REFUNDED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "webb_exam_status" AS ENUM ('available', 'started', 'submitted', 'interrupted');

-- CreateEnum
CREATE TYPE "webb_exam_version_status" AS ENUM ('DRAFT', 'IN_REVIEW', 'PUBLISHED', 'RETIRED');

-- CreateEnum
CREATE TYPE "webb_offer_status" AS ENUM ('DRAFT', 'ACTIVE', 'INACTIVE', 'RETIRED');

-- CreateEnum
CREATE TYPE "webb_version_binding_status" AS ENUM ('KNOWN', 'legacy-unknown');

-- CreateTable
CREATE TABLE "webb_admin_roles" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "permissions" JSONB NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "webb_admin_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webb_admin_memberships" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "webb_admin_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webb_products" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isOnSale" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "webb_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webb_exam_sets" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "webb_exam_sets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webb_offers" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "price" DECIMAL(10,2) NOT NULL,
    "status" "webb_offer_status" NOT NULL DEFAULT 'DRAFT',
    "requiredParts" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "webb_offers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webb_offer_sets" (
    "offerId" TEXT NOT NULL,
    "examSetId" TEXT NOT NULL,
    "examVersionId" TEXT,
    "versionBindingStatus" "webb_version_binding_status" NOT NULL DEFAULT 'legacy-unknown',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webb_offer_sets_pkey" PRIMARY KEY ("offerId","examSetId")
);

-- CreateTable
CREATE TABLE "webb_exam_versions" (
    "id" TEXT NOT NULL,
    "examSetId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "status" "webb_exam_version_status" NOT NULL DEFAULT 'DRAFT',
    "manifest" JSONB NOT NULL,
    "manifestHash" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "canonicalization" TEXT NOT NULL DEFAULT 'RFC8785-v1',
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "webb_exam_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webb_exam_questions" (
    "id" TEXT NOT NULL,
    "examVersionId" TEXT NOT NULL,
    "partId" TEXT NOT NULL,
    "questionKey" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webb_exam_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webb_exam_version_artifacts" (
    "id" TEXT NOT NULL,
    "examVersionId" TEXT NOT NULL,
    "artifactId" TEXT NOT NULL,
    "objectKey" TEXT NOT NULL,
    "objectVersion" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "byteLength" BIGINT NOT NULL,
    "mediaType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webb_exam_version_artifacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webb_answer_key_revisions" (
    "id" TEXT NOT NULL,
    "examVersionId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "answerKey" JSONB NOT NULL,
    "contentHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webb_answer_key_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webb_scoring_revisions" (
    "id" TEXT NOT NULL,
    "examVersionId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "rules" JSONB NOT NULL,
    "contentHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webb_scoring_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webb_review_records" (
    "id" TEXT NOT NULL,
    "examVersionId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "evidence" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webb_review_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webb_student_profiles" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "citizenId" TEXT,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "displayName" TEXT,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "province" TEXT,
    "school" TEXT,
    "education" TEXT,
    "avatar" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ปกติ',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "webb_student_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webb_orders" (
    "id" TEXT NOT NULL,
    "orderRef" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "baseAmount" DOUBLE PRECISION NOT NULL,
    "chargedAmount" DOUBLE PRECISION NOT NULL,
    "paymentMethod" TEXT NOT NULL DEFAULT 'PromptPay QR',
    "status" "webb_order_status" NOT NULL DEFAULT 'PENDING',
    "paidAt" TIMESTAMP(3),
    "day" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "webb_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webb_order_items" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "price" DOUBLE PRECISION NOT NULL,
    "setId" TEXT NOT NULL DEFAULT 'A',
    "offerId" TEXT,
    "examSetId" TEXT,
    "examVersionId" TEXT,
    "manifestHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webb_order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webb_purchases" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "subjectTitle" TEXT NOT NULL,
    "setName" TEXT NOT NULL,
    "offerId" TEXT,
    "examSetId" TEXT,
    "examVersionId" TEXT,
    "manifestHash" TEXT,
    "versionBindingStatus" "webb_version_binding_status" NOT NULL DEFAULT 'legacy-unknown',
    "examStatus" "webb_exam_status" NOT NULL DEFAULT 'available',
    "attemptsLimit" INTEGER NOT NULL DEFAULT 1,
    "attemptsUsed" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "webb_purchases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webb_attempts" (
    "id" TEXT NOT NULL,
    "attemptRef" TEXT NOT NULL,
    "purchaseId" TEXT NOT NULL,
    "examVersionId" TEXT,
    "manifestHash" TEXT,
    "answerKeyRevisionId" TEXT,
    "scoringRevisionId" TEXT,
    "versionBindingStatus" "webb_version_binding_status" NOT NULL DEFAULT 'legacy-unknown',
    "scoringSnapshot" JSONB,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submittedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'in_progress',
    "answersJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "webb_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webb_exam_results" (
    "id" TEXT NOT NULL,
    "purchaseId" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "examVersionId" TEXT,
    "manifestHash" TEXT,
    "answerKeyRevisionId" TEXT,
    "scoringRevisionId" TEXT,
    "versionBindingStatus" "webb_version_binding_status" NOT NULL DEFAULT 'legacy-unknown',
    "answerKeySnapshot" JSONB,
    "scoringSnapshot" JSONB,
    "totalScore" DOUBLE PRECISION NOT NULL,
    "maxScore" DOUBLE PRECISION NOT NULL DEFAULT 100,
    "partsJson" JSONB NOT NULL,
    "rankPosition" INTEGER,
    "rankTotal" INTEGER,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "webb_exam_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webb_tickets" (
    "id" TEXT NOT NULL,
    "ticketRef" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "studentName" TEXT NOT NULL,
    "product" TEXT NOT NULL,
    "attemptRef" TEXT,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'รอพิจารณา',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "webb_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webb_audit_logs" (
    "id" TEXT NOT NULL,
    "time" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webb_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "webb_admin_roles_key_key" ON "webb_admin_roles"("key");

-- CreateIndex
CREATE INDEX "webb_admin_memberships_roleId_isActive_idx" ON "webb_admin_memberships"("roleId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "webb_admin_memberships_userId_roleId_key" ON "webb_admin_memberships"("userId", "roleId");

-- CreateIndex
CREATE UNIQUE INDEX "webb_products_code_key" ON "webb_products"("code");

-- CreateIndex
CREATE UNIQUE INDEX "webb_exam_sets_code_name_key" ON "webb_exam_sets"("code", "name");

-- CreateIndex
CREATE UNIQUE INDEX "webb_offers_code_key" ON "webb_offers"("code");

-- CreateIndex
CREATE INDEX "webb_offers_productId_status_idx" ON "webb_offers"("productId", "status");

-- CreateIndex
CREATE INDEX "webb_exam_versions_examSetId_status_idx" ON "webb_exam_versions"("examSetId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "webb_exam_versions_examSetId_revision_key" ON "webb_exam_versions"("examSetId", "revision");

-- CreateIndex
CREATE INDEX "webb_exam_questions_examVersionId_partId_idx" ON "webb_exam_questions"("examVersionId", "partId");

-- CreateIndex
CREATE UNIQUE INDEX "webb_exam_questions_examVersionId_questionKey_key" ON "webb_exam_questions"("examVersionId", "questionKey");

-- CreateIndex
CREATE INDEX "webb_exam_version_artifacts_sha256_idx" ON "webb_exam_version_artifacts"("sha256");

-- CreateIndex
CREATE UNIQUE INDEX "webb_exam_version_artifacts_examVersionId_artifactId_key" ON "webb_exam_version_artifacts"("examVersionId", "artifactId");

-- CreateIndex
CREATE UNIQUE INDEX "webb_answer_key_revisions_examVersionId_revision_key" ON "webb_answer_key_revisions"("examVersionId", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "webb_answer_key_revisions_examVersionId_id_key" ON "webb_answer_key_revisions"("examVersionId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "webb_scoring_revisions_examVersionId_revision_key" ON "webb_scoring_revisions"("examVersionId", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "webb_scoring_revisions_examVersionId_id_key" ON "webb_scoring_revisions"("examVersionId", "id");

-- CreateIndex
CREATE INDEX "webb_review_records_examVersionId_createdAt_idx" ON "webb_review_records"("examVersionId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "webb_student_profiles_userId_key" ON "webb_student_profiles"("userId");

-- CreateIndex
CREATE INDEX "webb_student_profiles_email_idx" ON "webb_student_profiles"("email");

-- CreateIndex
CREATE INDEX "webb_student_profiles_citizenId_idx" ON "webb_student_profiles"("citizenId");

-- CreateIndex
CREATE UNIQUE INDEX "webb_orders_orderRef_key" ON "webb_orders"("orderRef");

-- CreateIndex
CREATE INDEX "webb_orders_studentId_idx" ON "webb_orders"("studentId");

-- CreateIndex
CREATE INDEX "webb_orders_status_idx" ON "webb_orders"("status");

-- CreateIndex
CREATE INDEX "webb_order_items_orderId_idx" ON "webb_order_items"("orderId");

-- CreateIndex
CREATE INDEX "webb_purchases_studentId_idx" ON "webb_purchases"("studentId");

-- CreateIndex
CREATE INDEX "webb_purchases_orderId_idx" ON "webb_purchases"("orderId");

-- CreateIndex
CREATE INDEX "webb_purchases_productId_setName_idx" ON "webb_purchases"("productId", "setName");

-- CreateIndex
CREATE UNIQUE INDEX "webb_attempts_attemptRef_key" ON "webb_attempts"("attemptRef");

-- CreateIndex
CREATE INDEX "webb_attempts_purchaseId_idx" ON "webb_attempts"("purchaseId");

-- CreateIndex
CREATE INDEX "webb_attempts_status_idx" ON "webb_attempts"("status");

-- CreateIndex
CREATE UNIQUE INDEX "webb_exam_results_attemptId_key" ON "webb_exam_results"("attemptId");

-- CreateIndex
CREATE INDEX "webb_exam_results_purchaseId_idx" ON "webb_exam_results"("purchaseId");

-- CreateIndex
CREATE UNIQUE INDEX "webb_tickets_ticketRef_key" ON "webb_tickets"("ticketRef");

-- CreateIndex
CREATE INDEX "webb_tickets_status_idx" ON "webb_tickets"("status");

-- CreateIndex
CREATE INDEX "webb_audit_logs_createdAt_idx" ON "webb_audit_logs"("createdAt");

-- AddForeignKey
ALTER TABLE "webb_admin_memberships" ADD CONSTRAINT "webb_admin_memberships_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_admin_memberships" ADD CONSTRAINT "webb_admin_memberships_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "webb_admin_roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_offers" ADD CONSTRAINT "webb_offers_productId_fkey" FOREIGN KEY ("productId") REFERENCES "webb_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_offer_sets" ADD CONSTRAINT "webb_offer_sets_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "webb_offers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_offer_sets" ADD CONSTRAINT "webb_offer_sets_examSetId_fkey" FOREIGN KEY ("examSetId") REFERENCES "webb_exam_sets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_offer_sets" ADD CONSTRAINT "webb_offer_sets_examVersionId_fkey" FOREIGN KEY ("examVersionId") REFERENCES "webb_exam_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_exam_versions" ADD CONSTRAINT "webb_exam_versions_examSetId_fkey" FOREIGN KEY ("examSetId") REFERENCES "webb_exam_sets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_exam_questions" ADD CONSTRAINT "webb_exam_questions_examVersionId_fkey" FOREIGN KEY ("examVersionId") REFERENCES "webb_exam_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_exam_version_artifacts" ADD CONSTRAINT "webb_exam_version_artifacts_examVersionId_fkey" FOREIGN KEY ("examVersionId") REFERENCES "webb_exam_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_answer_key_revisions" ADD CONSTRAINT "webb_answer_key_revisions_examVersionId_fkey" FOREIGN KEY ("examVersionId") REFERENCES "webb_exam_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_scoring_revisions" ADD CONSTRAINT "webb_scoring_revisions_examVersionId_fkey" FOREIGN KEY ("examVersionId") REFERENCES "webb_exam_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_review_records" ADD CONSTRAINT "webb_review_records_examVersionId_fkey" FOREIGN KEY ("examVersionId") REFERENCES "webb_exam_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_review_records" ADD CONSTRAINT "webb_review_records_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_orders" ADD CONSTRAINT "webb_orders_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "webb_student_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_order_items" ADD CONSTRAINT "webb_order_items_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "webb_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_order_items" ADD CONSTRAINT "webb_order_items_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "webb_offers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_order_items" ADD CONSTRAINT "webb_order_items_examSetId_fkey" FOREIGN KEY ("examSetId") REFERENCES "webb_exam_sets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_order_items" ADD CONSTRAINT "webb_order_items_examVersionId_fkey" FOREIGN KEY ("examVersionId") REFERENCES "webb_exam_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_purchases" ADD CONSTRAINT "webb_purchases_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "webb_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_purchases" ADD CONSTRAINT "webb_purchases_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "webb_student_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_purchases" ADD CONSTRAINT "webb_purchases_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "webb_offers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_purchases" ADD CONSTRAINT "webb_purchases_examSetId_fkey" FOREIGN KEY ("examSetId") REFERENCES "webb_exam_sets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_purchases" ADD CONSTRAINT "webb_purchases_examVersionId_fkey" FOREIGN KEY ("examVersionId") REFERENCES "webb_exam_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_attempts" ADD CONSTRAINT "webb_attempts_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "webb_purchases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_attempts" ADD CONSTRAINT "webb_attempts_examVersionId_fkey" FOREIGN KEY ("examVersionId") REFERENCES "webb_exam_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_attempts" ADD CONSTRAINT "webb_attempts_examVersionId_answerKeyRevisionId_fkey" FOREIGN KEY ("examVersionId", "answerKeyRevisionId") REFERENCES "webb_answer_key_revisions"("examVersionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_attempts" ADD CONSTRAINT "webb_attempts_examVersionId_scoringRevisionId_fkey" FOREIGN KEY ("examVersionId", "scoringRevisionId") REFERENCES "webb_scoring_revisions"("examVersionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_exam_results" ADD CONSTRAINT "webb_exam_results_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "webb_purchases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_exam_results" ADD CONSTRAINT "webb_exam_results_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "webb_attempts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_exam_results" ADD CONSTRAINT "webb_exam_results_examVersionId_fkey" FOREIGN KEY ("examVersionId") REFERENCES "webb_exam_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_exam_results" ADD CONSTRAINT "webb_exam_results_examVersionId_answerKeyRevisionId_fkey" FOREIGN KEY ("examVersionId", "answerKeyRevisionId") REFERENCES "webb_answer_key_revisions"("examVersionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webb_exam_results" ADD CONSTRAINT "webb_exam_results_examVersionId_scoringRevisionId_fkey" FOREIGN KEY ("examVersionId", "scoringRevisionId") REFERENCES "webb_scoring_revisions"("examVersionId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
