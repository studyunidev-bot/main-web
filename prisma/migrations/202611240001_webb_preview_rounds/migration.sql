CREATE TABLE "webb_preview_rounds" (
    "id" TEXT PRIMARY KEY,
    "adminId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "examSetId" TEXT NOT NULL,
    "kind" TEXT NOT NULL CHECK ("kind" IN ('paid', 'trial')),
    "examVersionId" TEXT NOT NULL REFERENCES "webb_exam_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "manifestHash" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "deadlineAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3),
    "durationSeconds" INTEGER NOT NULL CHECK ("durationSeconds" BETWEEN 60 AND 86400),
    "warningMinutes" INTEGER NOT NULL CHECK ("warningMinutes" BETWEEN 0 AND 1440),
    "status" TEXT NOT NULL CHECK ("status" IN ('in_progress', 'submitted', 'expired')),
    "revision" INTEGER NOT NULL DEFAULT 0,
    "answers" JSONB NOT NULL,
    "sections" JSONB NOT NULL,
    CHECK ("startedAt" <= "deadlineAt"),
    CHECK (("status" = 'in_progress') = ("finishedAt" IS NULL))
);

CREATE UNIQUE INDEX "webb_preview_rounds_adminId_examSetId_kind_key"
    ON "webb_preview_rounds" ("adminId", "examSetId", "kind");
CREATE INDEX "webb_preview_rounds_examVersionId_idx" ON "webb_preview_rounds" ("examVersionId");
