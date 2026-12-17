import test from "node:test";
import assert from "node:assert/strict";
import { displayStudentCitizenId } from "@/components/webb/student/student-profile-display";
import { maskCitizenId } from "@/components/webb/student/result-model";

test("result reports show a dash when the citizen ID is missing", () => {
  assert.equal(maskCitizenId(), "—");
  assert.equal(maskCitizenId("   "), "—");
});

test("live profile does not display a demo citizen ID when persisted data is absent", () => {
  assert.equal(displayStudentCitizenId(undefined, true), "");
  assert.equal(displayStudentCitizenId("", true), "");
});

test("live profile keeps masking behavior for persisted citizen IDs", () => {
  assert.equal(displayStudentCitizenId("1234567890123", true), "1-23**-*****-12-3");
  assert.equal(displayStudentCitizenId("1234567890123", false), "1234567890123");
});
