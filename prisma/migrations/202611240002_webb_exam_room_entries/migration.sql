ALTER TABLE "webb_trial_attempts" ADD COLUMN "entryKey" TEXT;
CREATE UNIQUE INDEX "webb_trial_attempts_entryKey_key" ON "webb_trial_attempts" ("entryKey");

ALTER TABLE "webb_preview_rounds"
    ADD COLUMN "entryId" TEXT,
    ADD COLUMN "isCurrent" BOOLEAN DEFAULT TRUE,
    DROP CONSTRAINT "webb_preview_rounds_status_check",
    ADD CONSTRAINT "webb_preview_rounds_status_check"
        CHECK ("status" IN ('in_progress', 'submitted', 'expired', 'superseded')),
    ADD CONSTRAINT "webb_preview_rounds_current_status_check"
        CHECK ("isCurrent" IS TRUE OR ("isCurrent" IS NULL AND "status" <> 'in_progress'));

CREATE UNIQUE INDEX "webb_preview_rounds_current_key"
    ON "webb_preview_rounds" ("adminId", "examSetId", "kind", "isCurrent");
CREATE UNIQUE INDEX "webb_preview_rounds_entry_key"
    ON "webb_preview_rounds" ("adminId", "examSetId", "kind", "entryId");
DROP INDEX "webb_preview_rounds_adminId_examSetId_kind_key";
