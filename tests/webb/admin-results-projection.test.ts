import test from "node:test";
import assert from "node:assert/strict";
import { findTgatResultPart, mapAdminResultsResponse } from "@/components/webb/admin/admin-results-api";
import { summarizeResultScorePercent } from "@/server/webb/admin-results-reporting";

test("admin result shows purchased package and separates allowed time from elapsed time", () => {
  const page = mapAdminResultsResponse({
    ok: true,
    data: [{
      id: "result", attemptRef: "attempt", student: { id: "student", name: "ผู้สอบ", education: null, school: null, province: null },
      productId: "product", productTitle: "TGAT", packageName: "TGAT ALL", setName: "A", examVersionId: "version",
      totalScore: 25, maxScore: 50, parts: [], rankPosition: null, rankTotal: null, isPublished: true,
      submittedAt: "2026-01-01T17:30:00.000Z", durationSeconds: 26, examDurationSeconds: 4200,
    }],
    pagination: { page: 1, limit: 10, total: 1 }, nextPage: null,
    report: { count: 1, totalScore: 25, highestScore: 25, averageScore: 25, averageMaxScore: 50 },
  });
  assert.equal(page.rows[0].packageName, "TGAT ALL");
  assert.equal(page.rows[0].duration, "26 วินาที");
  assert.equal(page.rows[0].examDuration, "1 ชั่วโมง 10 นาที");
  assert.equal(page.rows[0].maxScore, 50);
  assert.equal(page.rows[0].submittedAt, "2/1/2569 00:30:00");
});

test("admin score summaries weight each result equally across different maximums", () => {
  const report = summarizeResultScorePercent([
    { maxScore: 100, _count: { _all: 2 }, _avg: { totalScore: 45 }, _max: { totalScore: 50 } },
    { maxScore: 80, _count: { _all: 1 }, _avg: { totalScore: 48 }, _max: { totalScore: 48 } },
    { maxScore: 0, _count: { _all: 1 }, _avg: { totalScore: 0 }, _max: { totalScore: 0 } },
  ]);
  assert.deepEqual(report, { averageScorePercent: 50, highestScorePercent: 60 });
  assert.deepEqual(summarizeResultScorePercent([]), { averageScorePercent: null, highestScorePercent: null });
});

test("TGAT columns use version codes and preserve legacy results, zero and missing parts", () => {
  const uuid = "4d582bb4-5e04-4bad-8a66-300b54eb0ff1";
  const parts = [
    { partId: "other", partCode: "TGAT10", title: "TGAT10", score: 10, maxScore: 100 },
    { partId: "old-id", title: "TGAT2 การคิดอย่างมีเหตุผล", score: 0, maxScore: 80 },
    { partId: uuid, partCode: "TGAT1", title: "การสื่อสารภาษาอังกฤษ", score: 10 / 3, maxScore: 100 },
  ];
  assert.equal(findTgatResultPart(parts, "tgat1"), parts[2]);
  assert.equal(findTgatResultPart(parts, "tgat2"), parts[1]);
  assert.equal(findTgatResultPart(parts, "tgat3"), undefined);
  const legacy = { ...parts[1], partId: "tgat3-part", title: "สมรรถนะการทำงาน" };
  assert.equal(findTgatResultPart([legacy], "tgat3"), legacy);
});
