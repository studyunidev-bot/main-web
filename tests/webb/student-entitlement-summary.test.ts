import test from "node:test";
import assert from "node:assert/strict";
import { pinnedDurationMinutes, pinnedQuestionCount } from "@/server/webb/student-entitlement-summary";

test("paid exam card uses its pinned Version instead of mutable Admin settings", () => {
  assert.equal(pinnedQuestionCount(2, 39, 0), 2);
  assert.equal(pinnedQuestionCount(39, 2, 0), 39);
  assert.equal(pinnedDurationMinutes(15, 15, 120), 15);
});

test("legacy entitlement retains a bounded fallback when no Version snapshot exists", () => {
  assert.equal(pinnedQuestionCount(null, 9, 0), 9);
  assert.equal(pinnedDurationMinutes(null, null, 60), 60);
});
