-- Add explicit, version-bound PDF response slots. No rows are inferred or backfilled.
BEGIN;

CREATE TABLE "webb_exam_answer_slots" (
  "id" TEXT NOT NULL,
  "examVersionId" TEXT NOT NULL,
  "partId" TEXT NOT NULL,
  "slotKey" TEXT NOT NULL,
  "ordinal" INTEGER NOT NULL,
  "responseType" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "webb_exam_answer_slots_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webb_exam_answer_slots_slot_key_check" CHECK (length(btrim("slotKey")) > 0),
  CONSTRAINT "webb_exam_answer_slots_ordinal_check" CHECK ("ordinal" > 0),
  CONSTRAINT "webb_exam_answer_slots_response_type_check" CHECK ("responseType" IN ('single', 'multiple', 'linked')),
  CONSTRAINT "webb_exam_answer_slots_version_part_fkey" FOREIGN KEY ("examVersionId", "partId")
    REFERENCES "webb_exam_version_parts"("examVersionId", "partId") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "webb_exam_answer_slots_examVersionId_slotKey_key"
  ON "webb_exam_answer_slots"("examVersionId", "slotKey");
CREATE UNIQUE INDEX "webb_exam_answer_slots_examVersionId_partId_ordinal_key"
  ON "webb_exam_answer_slots"("examVersionId", "partId", "ordinal");
CREATE UNIQUE INDEX "webb_exam_answer_slots_examVersionId_id_key"
  ON "webb_exam_answer_slots"("examVersionId", "id");
CREATE INDEX "webb_exam_answer_slots_examVersionId_partId_idx"
  ON "webb_exam_answer_slots"("examVersionId", "partId");

-- A slot can only be authored for a Draft PDF Part in its exact Version.
CREATE FUNCTION "webb_guard_exam_answer_slot"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  target_version_id TEXT;
  target_part_id TEXT;
  target_status "webb_exam_version_status";
  target_published_at TIMESTAMP(3);
  target_mode "webb_exam_content_mode";
BEGIN
  IF TG_OP = 'DELETE' THEN
    target_version_id := OLD."examVersionId";
    target_part_id := OLD."partId";
  ELSE
    target_version_id := NEW."examVersionId";
    target_part_id := NEW."partId";
  END IF;

  SELECT v."status", v."publishedAt", p."contentMode"
    INTO target_status, target_published_at, target_mode
    FROM "webb_exam_versions" v
    JOIN "webb_exam_version_parts" p
      ON p."examVersionId" = v."id" AND p."partId" = target_part_id
    WHERE v."id" = target_version_id;

  IF target_status IS DISTINCT FROM 'DRAFT'::"webb_exam_version_status"
    OR target_published_at IS NOT NULL
    OR target_mode IS DISTINCT FROM 'PDF'::"webb_exam_content_mode" THEN
    RAISE EXCEPTION 'Answer Slots require a Draft PDF Part in the same WebB Exam Version';
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "webb_exam_answer_slots_draft_pdf_guard"
BEFORE INSERT OR UPDATE OR DELETE ON "webb_exam_answer_slots"
FOR EACH ROW EXECUTE FUNCTION "webb_guard_exam_answer_slot"();
CREATE TRIGGER "webb_exam_answer_slots_published_immutable"
BEFORE INSERT OR UPDATE OR DELETE ON "webb_exam_answer_slots"
FOR EACH ROW EXECUTE FUNCTION "webb_guard_published_version_content"();
CREATE TRIGGER "webb_exam_answer_slots_no_truncate"
BEFORE TRUNCATE ON "webb_exam_answer_slots"
FOR EACH STATEMENT EXECUTE FUNCTION "webb_reject_immutable_history_truncate"();

COMMIT;
