-- Additive Draft content authorship attribution for P-05 reviewer separation.
-- Existing Versions remain unattributed and must fail closed for Review until
-- their content is revised or an Owner-approved attribution is supplied.
ALTER TABLE "webb_exam_versions"
  ADD COLUMN "contentAuthorIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
