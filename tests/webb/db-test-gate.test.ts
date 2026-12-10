import test from "node:test";
import assert from "node:assert/strict";
import { isWebbLocalDbTestEnabled } from "./local-db-test-gate";

test("local database write tests require the explicit value 1", () => {
  const previous = process.env.WEBB_RUN_LOCAL_DB_TESTS;
  try {
    delete process.env.WEBB_RUN_LOCAL_DB_TESTS;
    assert.equal(isWebbLocalDbTestEnabled(), false);
  } finally {
    if (previous !== undefined) process.env.WEBB_RUN_LOCAL_DB_TESTS = previous;
  }
  assert.equal(isWebbLocalDbTestEnabled(""), false);
  assert.equal(isWebbLocalDbTestEnabled("0"), false);
  assert.equal(isWebbLocalDbTestEnabled("true"), false);
  assert.equal(isWebbLocalDbTestEnabled("1"), true);
});
