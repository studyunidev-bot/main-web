import assert from "node:assert/strict";
import test from "node:test";
import { projectStudentResultParts, selectReadableStudentPaidResults } from "@/server/webb/student-result-view";

function paidResult(id: string, purchaseId: string, binding: "KNOWN" | "LEGACY_UNKNOWN" = "KNOWN") {
  return {
    id,
    purchaseId,
    attemptId: `attempt-${id}`,
    examVersionId: "version-1",
    manifestHash: "hash-1",
    versionBindingStatus: binding,
    partsJson: [{ partId: "part-1", score: 80, maxScore: 100 }],
    purchase: { id: purchaseId, examVersionId: "version-1", manifestHash: "hash-1", versionBindingStatus: "KNOWN" },
    attempt: { id: `attempt-${id}`, purchaseId, examVersionId: "version-1", manifestHash: "hash-1", versionBindingStatus: "KNOWN", status: "submitted" },
    examVersion: { id: "version-1", manifestHash: "hash-1" },
  };
}

test("an old invalid result does not hide a student's valid paid result", () => {
  const rows = [paidResult("new", "purchase-a"), paidResult("legacy", "purchase-b", "LEGACY_UNKNOWN")];
  const selected = selectReadableStudentPaidResults(rows);
  assert.deepEqual(selected.results.map((row) => row.id), ["new"]);
  assert.equal(selected.invalidRequested, false);
  assert.deepEqual(selectReadableStudentPaidResults(rows, "legacy"), { results: [], invalidRequested: true });
});

test("a requested older valid result remains selectable by its own ID", () => {
  const rows = [paidResult("new", "purchase-a"), paidResult("old", "purchase-a")];
  assert.deepEqual(selectReadableStudentPaidResults(rows).results.map((row) => row.id), ["new"]);
  assert.deepEqual(selectReadableStudentPaidResults(rows, "old").results.map((row) => row.id), ["old"]);
});

test("projects a weighted part on its saved scale, retaining raw question points", () => {
  const part = {
    partId: "part-1", title: "Part 1", categoryScoring: true, score: 15, maxScore: 50,
    categories: [
      { categoryId: "a", title: "Category A", score: 10, maxScore: 30, questionCount: 1 },
      { categoryId: "b", title: "Category B", score: 5, maxScore: 20, questionCount: 1 },
    ],
    questions: [{ categoryId: "a", earned: 1, maximum: 3 }, { categoryId: "b", earned: 1, maximum: 4 }],
  };
  assert.deepEqual(projectStudentResultParts([part]), [part]);
});
