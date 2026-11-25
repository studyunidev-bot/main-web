import assert from "node:assert/strict";
import { test } from "node:test";
import { parseDraftExamPdf, draftExamPdfKey } from "../../src/server/webb/exam-draft-pdf";

test("draft PDF references are scoped to their own Part and validate persisted size", () => {
  const hash = "a".repeat(64);
  const pdf = {
    ref: { id: `dev-artifact-part-a-${hash}`, partId: "part-a", objectKey: `devfs://${hash}`, objectVersion: hash, sha256: hash },
    byteLength: 100,
  };
  assert.equal(draftExamPdfKey("set-a", "part-a"), "exam-part-draft-pdf:set-a:part-a");
  assert.deepEqual(parseDraftExamPdf(pdf, "part-a"), pdf);
  assert.equal(parseDraftExamPdf(pdf, "part-b"), null);
  assert.equal(parseDraftExamPdf({ ...pdf, byteLength: 0 }, "part-a"), null);
  assert.equal(parseDraftExamPdf({ ...pdf, ref: { ...pdf.ref, objectKey: "devfs://other" } }, "part-a"), null);
});
