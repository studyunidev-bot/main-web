BEGIN;

ALTER TABLE "webb_trial_attempts"
  DROP CONSTRAINT "webb_trial_attempts_examVersionId_answerKeyRevisionId_fkey",
  DROP CONSTRAINT "webb_trial_attempts_examVersionId_scoringRevisionId_fkey";

ALTER TABLE "webb_trial_attempts"
  ALTER COLUMN "answerKeyRevisionId" DROP NOT NULL,
  ALTER COLUMN "scoringRevisionId" DROP NOT NULL,
  ADD COLUMN "contentSnapshot" JSONB;

ALTER TABLE "webb_trial_attempts"
  ADD CONSTRAINT "webb_trial_attempts_examVersionId_answerKeyRevisionId_fkey"
    FOREIGN KEY ("examVersionId", "answerKeyRevisionId")
    REFERENCES "webb_answer_key_revisions"("examVersionId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "webb_trial_attempts_examVersionId_scoringRevisionId_fkey"
    FOREIGN KEY ("examVersionId", "scoringRevisionId")
    REFERENCES "webb_scoring_revisions"("examVersionId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
