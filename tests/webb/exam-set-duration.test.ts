import test from "node:test";
import assert from "node:assert/strict";
import { getPublishedVersionDurationSeconds, resolveExamSetDurationMinutes } from "../../src/server/webb/exam-duration-contract.ts";

test("Webb published set duration overrides the sum of part durations", () => {
  const parts = [
    { metadataSnapshot: { durationMinutes: 30 } },
    { metadataSnapshot: { durationMinutes: 45 } },
  ];
  assert.equal(getPublishedVersionDurationSeconds(parts, 90), 90 * 60);
  assert.equal(getPublishedVersionDurationSeconds(parts), 75 * 60);
  assert.equal(getPublishedVersionDurationSeconds(parts, 0), null);
  assert.equal(getPublishedVersionDurationSeconds(parts, 1441), null);
});

test("TGAT set durations use their family value without changing other families or the stored fallback", () => {
  const tgat = { family: { code: "TGAT" }, durationMinutes: 60 };
  const subjectSet = { subject: { family: { code: "tgat" } }, durationMinutes: 20 };
  assert.equal(resolveExamSetDurationMinutes(tgat, 180), 180);
  assert.equal(resolveExamSetDurationMinutes(subjectSet, 180), 180);
  assert.equal(resolveExamSetDurationMinutes(tgat, null), 60);
  assert.equal(resolveExamSetDurationMinutes({ ...tgat, family: { code: "TPAT" } }, 180), 60);
  assert.equal(resolveExamSetDurationMinutes({ durationMinutes: null }, 180), null);
});
