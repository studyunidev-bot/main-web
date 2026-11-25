import assert from "node:assert/strict";
import test from "node:test";
import { resolveTrialExamDuration, resolveTrialExamWarning } from "../../src/server/webb/trial-duration-setting";

test("defaults a new trial duration to 15 minutes and preserves a configured value", () => {
  assert.equal(resolveTrialExamDuration(null, null), 15);
  assert.equal(resolveTrialExamDuration(20, null), 20);
});

test("trial warning accepts a configured minute or zero to disable the reminder", () => {
  assert.equal(resolveTrialExamWarning(null), 5);
  assert.equal(resolveTrialExamWarning(15), 15);
  assert.equal(resolveTrialExamWarning(0), 0);
});
