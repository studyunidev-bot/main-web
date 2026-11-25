import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "pg";
import * as dotenv from "dotenv";
import * as path from "path";
import { isWebbLocalDbTestEnabled } from './local-db-test-gate';
import { buildWebbAttemptDeadline, getWebbAttemptDeadlineState } from "@/server/webb/exam-attempt-deadline";
import { scoreWebbVersionedAnswers } from "@/server/webb/versioned-scoring";

dotenv.config({ path: path.resolve(process.cwd(), ".env.e2e.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

const dbUrl = process.env.DATABASE_URL;

test("Task 8: buildWebbAttemptDeadline calculates correct deadline", () => {
  const startedAt = new Date("2026-11-04T10:00:00.000Z");
  const durationSeconds = 3600;
  const deadline = buildWebbAttemptDeadline(startedAt, durationSeconds);
  assert.equal(deadline.toISOString(), "2026-11-04T11:00:00.000Z");

  assert.throws(() => buildWebbAttemptDeadline(new Date(NaN), 3600), /duration and server start time are required/);
  assert.throws(() => buildWebbAttemptDeadline(startedAt, 0), /duration and server start time are required/);
  assert.throws(() => buildWebbAttemptDeadline(startedAt, 100_000), /duration and server start time are required/);
});

test("Task 8: getWebbAttemptDeadlineState returns expected states", () => {
  const now = new Date("2026-11-04T10:30:00.000Z");
  const futureDeadline = new Date("2026-11-04T11:00:00.000Z");
  const pastDeadline = new Date("2026-11-04T10:00:00.000Z");

  assert.equal(getWebbAttemptDeadlineState("in_progress", futureDeadline, now), "active");
  assert.equal(getWebbAttemptDeadlineState("in_progress", pastDeadline, now), "expired");
  assert.equal(getWebbAttemptDeadlineState("in_progress", now, now), "expired");
  assert.equal(getWebbAttemptDeadlineState("submitted", futureDeadline, now), "terminal");
  assert.equal(getWebbAttemptDeadlineState("interrupted", futureDeadline, now), "terminal");
  assert.equal(getWebbAttemptDeadlineState("in_progress", null, now), "expired");
});

test("Task 8: scoreWebbVersionedAnswers computes correct score and handles wrong answer", () => {
  const qId = "q-001";
  const partId = "p-001";
  const questions = [{ partId, questionId: qId, ordinal: 1 }];
  const answerKey = { entries: [{ questionId: qId, value: "A" }] };
  const scoringRules = { entries: [{ questionId: qId, maxScore: 10 }] };
  const partMaximums = { [partId]: 10 };

  // Correct answer
  const correctResult = scoreWebbVersionedAnswers({
    questions,
    answerKey,
    scoringRules,
    answers: { [qId]: "A" },
    partMaximums,
  });
  assert.equal(correctResult.totalScore, 10);
  assert.equal(correctResult.maxScore, 10);

  // Wrong answer
  const wrongResult = scoreWebbVersionedAnswers({
    questions,
    answerKey,
    scoringRules,
    answers: { [qId]: "B" },
    partMaximums,
  });
  assert.equal(wrongResult.totalScore, 0);
  assert.equal(wrongResult.maxScore, 10);
});

test("Task 8: student exam attempt persistence and deadline rollback check in isolated DB", { skip: !isWebbLocalDbTestEnabled() }, async () => {
  assert.ok(dbUrl, "DATABASE_URL required");

  const client = new Client({ connectionString: dbUrl });
  await client.connect();

  try {
    await client.query("BEGIN");

    // Find synthetic student purchase with pinned exam version
    const purchaseRes = await client.query(`
      SELECT p.id, p."examVersionId", p."manifestHash", p."versionBindingStatus",
             v."answerKeyRevisionId", v."scoringRevisionId"
      FROM webb_purchases p
      JOIN webb_orders o ON p."orderId" = o.id
      JOIN webb_exam_versions v ON p."examVersionId" = v.id
      WHERE o.status = 'PAID'
      LIMIT 1;
    `);
    assert.ok(purchaseRes.rows.length > 0, "Must have an eligible purchase for attempt test");
    const purchase = purchaseRes.rows[0];

    const now = new Date();
    const pastStarted = new Date(now.getTime() - 7200 * 1000);
    const pastDeadline = new Date(now.getTime() - 3600 * 1000);
    const attemptRef = `att-expired-test-${Date.now()}`;

    const insertRes = await client.query(`
      INSERT INTO webb_attempts (
        id, "attemptRef", "purchaseId", "examVersionId", "manifestHash", "versionBindingStatus",
        "answerKeyRevisionId", "scoringRevisionId", "startedAt", "durationSeconds", "deadlineAt",
        status, "createdAt", "updatedAt"
      ) VALUES (
        gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, 3600, $9, 'in_progress', NOW(), NOW()
      ) RETURNING id, status, "deadlineAt";
    `, [
      attemptRef,
      purchase.id,
      purchase.examVersionId,
      purchase.manifestHash,
      purchase.versionBindingStatus,
      purchase.answerKeyRevisionId,
      purchase.scoringRevisionId,
      pastStarted,
      pastDeadline,
    ]);

    const created = insertRes.rows[0];
    assert.equal(getWebbAttemptDeadlineState(created.status, new Date(created.deadlineAt), now), "expired");

    // Transition to interrupted as submit endpoint does
    const updateRes = await client.query(`
      UPDATE webb_attempts
      SET status = 'interrupted', "expiredAt" = NOW()
      WHERE id = $1
      RETURNING status;
    `, [created.id]);
    assert.equal(updateRes.rows[0].status, "interrupted");

    await client.query("ROLLBACK");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    await client.end();
  }
});
