import assert from "node:assert/strict";
import test from "node:test";
import * as examDuration from "../../src/server/webb/exam-duration-contract";

test("resolves and validates the set's configurable warning threshold", () => {
  const resolve = (examDuration as unknown as Record<string, unknown>).resolveExamTimeWarningMinutes;
  const validate = (examDuration as unknown as Record<string, unknown>).isExamTimeWarningThresholdValid;
  const shouldShow = (examDuration as unknown as Record<string, unknown>).shouldShowExamTimeWarning;
  assert.equal(typeof resolve, "function", "exam-set warning threshold needs a resolver");
  assert.equal(typeof validate, "function", "warning threshold needs duration validation");
  assert.equal(typeof shouldShow, "function", "exam timer needs a warning trigger");
  if (typeof resolve !== "function" || typeof validate !== "function" || typeof shouldShow !== "function") return;

  assert.equal(resolve(15), 15);
  assert.equal(resolve(null), 5);
  assert.equal(resolve(-1), 5);
  assert.equal(validate(15, 60), true);
  assert.equal(validate(15, 10), false);
  assert.equal(validate(0, 10), true);
  assert.equal(shouldShow(901, 15, false), false);
  assert.equal(shouldShow(900, 15, false), true);
  assert.equal(shouldShow(899, 15, true), false);
  assert.equal(shouldShow(0, 15, false), false);
  assert.equal(shouldShow(10, 0, false), false);
});
