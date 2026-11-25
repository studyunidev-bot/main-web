import assert from "node:assert/strict";
import test from "node:test";
import * as examDocuments from "../../src/components/webb/exam-documents";

test("selects the exam document crossed by the PDF scroll activation line", () => {
  const select = (examDocuments as unknown as Record<string, unknown>).getExamDocumentSectionIndexAtLine;
  assert.equal(typeof select, "function", "PDF sequence needs an active-document selector");
  if (typeof select !== "function") return;

  assert.equal(select([
    { top: 0, bottom: 280 },
    { top: 280, bottom: 700 },
    { top: 700, bottom: 1_100 },
  ], 510), 1);
});

test("programmatic trial navigation ignores transient scroll positions until the user scrolls", () => {
  const allow = (examDocuments as unknown as Record<string, unknown>).shouldFollowExamDocumentScroll;
  assert.equal(typeof allow, "function");
  if (typeof allow !== "function") return;
  assert.equal(allow(0, 1), false);
  assert.equal(allow(1, 1), true);
  assert.equal(allow(0, null), true);
});
