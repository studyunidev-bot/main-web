import test from "node:test";
import assert from "node:assert/strict";
import { isWebbLocalDbTestEnabled } from "./local-db-test-gate";

test("local database write tests require the explicit value 1", () => {
  assert.equal(isWebbLocalDbTestEnabled(undefined), false);
  assert.equal(isWebbLocalDbTestEnabled(""), false);
  assert.equal(isWebbLocalDbTestEnabled("0"), false);
  assert.equal(isWebbLocalDbTestEnabled("true"), false);
  assert.equal(isWebbLocalDbTestEnabled("1"), true);
});
