import test from "node:test";
import assert from "node:assert/strict";
import { classifyStudentResultsResponse, selectStudentResult, selectStudentResultRows } from "@/components/webb/student/student-results-state";

test("Student Results distinguishes server/API failure from an empty persisted result list", () => {
  assert.equal(classifyStudentResultsResponse(false, { ok: false }), "error");
  assert.equal(classifyStudentResultsResponse(true, { ok: false, data: [] }), "error");
  assert.equal(classifyStudentResultsResponse(true, { ok: true, data: [] }), "empty");
  assert.equal(classifyStudentResultsResponse(true, { ok: true, data: [{ id: "result-1" }] }), "ready");
});

test("a requested result never falls back to the result from another purchase", () => {
  const rows = [{ id: "latest" }, { id: "selected" }];
  assert.equal(selectStudentResult(rows)?.id, "latest");
  assert.equal(selectStudentResult(rows, "selected")?.id, "selected");
  assert.equal(selectStudentResult(rows, "unavailable"), undefined);
});

test("Student Results never substitutes demo rows for missing live result parts or questions", () => {
  const demoRows = [{ id: "demo" }];
  assert.deepEqual(selectStudentResultRows(true, undefined, demoRows), []);
  assert.deepEqual(selectStudentResultRows(true, [], demoRows), []);
  assert.deepEqual(selectStudentResultRows(false, undefined, demoRows), demoRows);
});
