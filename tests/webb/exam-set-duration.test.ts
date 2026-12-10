import test from "node:test";
import assert from "node:assert/strict";
import { getPublishedVersionDurationSeconds, resolveExamSetDurationMinutes } from "../../src/server/webb/exam-duration-contract.ts";
import { ALEVEL_DURATION_SETTING_KEY, paidDurationSettingKey, paidDurationSettingKeys, projectAdminExamSetTiming, resolvePaidDurationMinutes, TGAT_DISPLAY_SETTING_KEY } from "../../src/server/webb/tgat-exam-settings.ts";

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

test("paid timing uses an A-Level default, independent TPAT and NETSAT subject times, and legacy TPAT group fallback", () => {
  const alevel = { family: { code: "A-LEVEL" }, durationMinutes: 45 };
  const tpat = { subject: { id: "part", subjectGroupId: "arts", family: { code: "TPAT" } }, durationMinutes: null };
  const netsat = { subject: { id: "english", subjectGroupId: "general", family: { code: "NETSAT" } }, durationMinutes: 50 };
  const tgat = { family: { code: "TGAT" }, durationMinutes: 60 };
  const settings = new Map<string, unknown>([
    [ALEVEL_DURATION_SETTING_KEY, 95], ["exam-duration-group:arts", 120],
    ["exam-duration-subject:english", 75], [TGAT_DISPLAY_SETTING_KEY, { durationMinutes: 180, questionCount: 90 }],
  ]);
  assert.equal(resolvePaidDurationMinutes(alevel, new Map()), 90);
  assert.equal(resolvePaidDurationMinutes(alevel, settings), 95);
  assert.equal(resolvePaidDurationMinutes(tpat, settings), 120);
  settings.set("exam-duration-subject:part", 80);
  assert.deepEqual(paidDurationSettingKeys([tpat]), ["exam-duration-subject:part", "exam-duration-group:arts"]);
  assert.equal(resolvePaidDurationMinutes(tpat, settings), 80);
  assert.equal(projectAdminExamSetTiming({ ...tpat, offers: [] }, settings).durationMinutes, 80);
  assert.equal(resolvePaidDurationMinutes({ ...tpat, subject: { ...tpat.subject, id: "root" } }, settings), 120);
  assert.equal(resolvePaidDurationMinutes(netsat, settings), 75);
  assert.equal(resolvePaidDurationMinutes({ ...netsat, subject: { ...netsat.subject, id: "math" } }, settings), 50);
  assert.equal(resolvePaidDurationMinutes(tgat, settings), 180);
  assert.equal(paidDurationSettingKey({ family: { code: "ALEVEL-E2E" } }), null);
  const trial = { ...alevel, offers: [{ offer: { status: "ACTIVE", product: { isTrial: true } } }] };
  assert.equal(projectAdminExamSetTiming(trial, settings).durationMinutes, 45);
  assert.equal(projectAdminExamSetTiming({ ...tpat, offers: [] }, settings).durationSource, "SUBJECT");
});
