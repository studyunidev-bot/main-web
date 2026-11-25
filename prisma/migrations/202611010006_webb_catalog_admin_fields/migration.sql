ALTER TABLE "webb_products"
ADD COLUMN IF NOT EXISTS "isTrial" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "webb_exam_sets"
ADD COLUMN IF NOT EXISTS "legacyVersionLabel" TEXT;
