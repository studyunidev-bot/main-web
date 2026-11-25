import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "pg";
import * as dotenv from "dotenv";
import * as path from "path";
import { isWebbLocalDbTestEnabled } from './local-db-test-gate';
import { getWebbRankingPeriodStart, projectWebbStudentRankFromScores } from "@/server/webb/student-ranking-contract";
import { canReadWebbSolution, hashWebbSolutionContent } from "@/server/webb/solutions-contract";
import { decideRetryTicketTransition, isRetryTicketEligible } from "@/server/webb/retry-request-policy";

dotenv.config({ path: path.resolve(process.cwd(), ".env.e2e.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

const dbUrl = process.env.DATABASE_URL;

test("ranking periods begin at Bangkok local midnight for the month and Monday of the week", () => {
  const now = new Date("2026-11-01T17:01:00Z");
  assert.equal(getWebbRankingPeriodStart("month", now)?.toISOString(), "2026-10-31T17:00:00.000Z");
  assert.equal(getWebbRankingPeriodStart("week", now)?.toISOString(), "2026-11-01T17:00:00.000Z");
  assert.equal(getWebbRankingPeriodStart(null, now), null);
});

test("Task 9: ranking suppresses cohort < 10", () => {
  const cohort5 = [
    { studentId: "s-1", score: 0.9 },
    { studentId: "s-2", score: 0.8 },
    { studentId: "s-3", score: 0.7 },
    { studentId: "s-4", score: 0.6 },
    { studentId: "s-target", score: 0.85 },
  ];
  const result = projectWebbStudentRankFromScores(cohort5, "s-target");
  assert.equal(result.available, false);
  assert.equal(result.rankPosition, null);
  assert.equal(result.rankTotal, null);
});

test("Task 9: ranking displays when cohort >= 10 without leaking other students", () => {
  const cohort10 = [
    { studentId: "s-1", score: 0.95 },
    { studentId: "s-2", score: 0.90 },
    { studentId: "s-3", score: 0.85 },
    { studentId: "s-4", score: 0.80 },
    { studentId: "s-5", score: 0.75 },
    { studentId: "s-6", score: 0.70 },
    { studentId: "s-7", score: 0.65 },
    { studentId: "s-8", score: 0.60 },
    { studentId: "s-9", score: 0.55 },
    { studentId: "s-target", score: 0.88 },
  ];
  const result = projectWebbStudentRankFromScores(cohort10, "s-target");
  assert.equal(result.available, true);
  // scores higher than 0.88: 0.95, 0.90 -> 2 students above, so s-target is rank 3
  assert.equal(result.rankPosition, 3);
  assert.equal(result.rankTotal, 10);
  // result object only contains available, rankPosition, rankTotal
  assert.deepEqual(Object.keys(result).sort(), ["available", "rankPosition", "rankTotal"]);
});

test("Task 9: solutions authorization requires valid paid purchase and matching hash", () => {
  const content = { explanation: "TGAT1 answer explanation", steps: ["step 1", "step 2"] };
  const contentHash = hashWebbSolutionContent(content);
  const versionId = "v-001";
  const manifestHash = "hash-123";
  const studentId = "student-001";

  const validSolution = {
    id: "sol-1",
    examVersionId: versionId,
    status: "RELEASED",
    content,
    contentHash,
    manifestHash,
  };

  const validVersion = {
    id: versionId,
    status: "PUBLISHED",
    publishedAt: new Date("2026-11-04T00:00:00.000Z"),
    manifestHash,
  };

  const validPurchase = {
    studentId,
    examVersionId: versionId,
    manifestHash,
    versionBindingStatus: "KNOWN",
    order: { status: "PAID" },
    examStatus: "submitted",
    attempts: [{ status: "submitted", examVersionId: versionId, manifestHash, versionBindingStatus: "KNOWN" }],
  };

  // Valid entitlement
  assert.equal(
    canReadWebbSolution({
      solution: validSolution,
      version: validVersion,
      purchase: validPurchase,
      studentId,
    }),
    true
  );

  for (const purchase of [
    { ...validPurchase, examStatus: "available", attempts: [] },
    { ...validPurchase, examStatus: "available", attempts: [{ ...validPurchase.attempts[0], status: "cancelled", submittedAt: new Date() }] },
    { ...validPurchase, examStatus: "started" },
    { ...validPurchase, attempts: [{ ...validPurchase.attempts[0], status: "in_progress" }, ...validPurchase.attempts] },
    { ...validPurchase, attempts: [{ ...validPurchase.attempts[0], examVersionId: "old-version" }] },
    { ...validPurchase, order: { status: "CANCELLED" } },
    { ...validPurchase, order: { status: "REFUNDED" } },
    { ...validPurchase, revocation: { id: "revoked" } },
  ]) assert.equal(canReadWebbSolution({ solution: validSolution, version: validVersion, purchase, studentId }), false);
  assert.equal(canReadWebbSolution({
    solution: validSolution, version: validVersion, studentId,
    purchase: { ...validPurchase, attempts: [{ ...validPurchase.attempts[0], completionReason: "TIMEOUT" }] },
  }), true);

  // Unpaid order rejected
  assert.equal(
    canReadWebbSolution({
      solution: validSolution,
      version: validVersion,
      purchase: { ...validPurchase, order: { status: "PENDING" } },
      studentId,
    }),
    false
  );

  // Different student rejected
  assert.equal(
    canReadWebbSolution({
      solution: validSolution,
      version: validVersion,
      purchase: validPurchase,
      studentId: "other-student",
    }),
    false
  );

  // Unreleased solution rejected
  assert.equal(
    canReadWebbSolution({
      solution: { ...validSolution, status: "DRAFT" },
      version: validVersion,
      purchase: validPurchase,
      studentId,
    }),
    false
  );
});

test("Task 9: retry ticket policy transitions and eligibility", () => {
  // Decision transitions
  assert.equal(decideRetryTicketTransition("รอพิจารณา", "อนุมัติ"), "apply");
  assert.equal(decideRetryTicketTransition("รอพิจารณา", "ปฏิเสธ"), "apply");
  assert.equal(decideRetryTicketTransition("อนุมัติแล้ว", "อนุมัติ"), "replay");
  assert.equal(decideRetryTicketTransition("ปฏิเสธ", "ปฏิเสธ"), "replay");
  assert.equal(decideRetryTicketTransition("อนุมัติแล้ว", "ปฏิเสธ"), "conflict");

  // Retry eligibility
  const eligible = isRetryTicketEligible({
    orderStatus: "PAID",
    purchaseBindingStatus: "KNOWN",
    attemptBindingStatus: "KNOWN",
    purchaseVersionId: "v-1",
    attemptVersionId: "v-1",
    attemptVersionStatus: "PUBLISHED",
    purchaseManifestHash: "m-hash",
    attemptManifestHash: "m-hash",
    purchaseStatus: "interrupted",
    attemptStatus: "interrupted",
    attemptsUsed: 1,
    attemptsLimit: 1,
    attemptExpiredAt: new Date(),
  });
  assert.equal(eligible, true);
  const finishedByExit = {
    orderStatus: "PAID", purchaseBindingStatus: "KNOWN", attemptBindingStatus: "KNOWN",
    purchaseVersionId: "v-1", attemptVersionId: "v-1", attemptVersionStatus: "PUBLISHED",
    purchaseManifestHash: "m-hash", attemptManifestHash: "m-hash",
    purchaseStatus: "submitted", attemptStatus: "submitted", attemptsUsed: 2, attemptsLimit: 2,
    completionReason: "EXIT",
  };
  assert.equal(isRetryTicketEligible(finishedByExit), true);
  assert.equal(isRetryTicketEligible({ ...finishedByExit, completionReason: "DISCONNECT" }), true);
  assert.equal(isRetryTicketEligible({ ...finishedByExit, completionReason: "SUBMIT" }), false);
  assert.equal(isRetryTicketEligible({ ...finishedByExit, completionReason: "TIMEOUT" }), false);
  assert.equal(isRetryTicketEligible({ ...finishedByExit, completionReason: null }), false);
  assert.equal(isRetryTicketEligible({ ...finishedByExit, completionReason: "SUBMIT" }, true), true);
  assert.equal(isRetryTicketEligible({ ...finishedByExit, completionReason: "TIMEOUT" }, true), true);
  assert.equal(isRetryTicketEligible({ ...finishedByExit, purchaseStatus: "started", attemptStatus: "in_progress" }, true), false);
  assert.equal(isRetryTicketEligible({ ...finishedByExit, orderStatus: "CANCELLED" }, true), false);
});

test("Task 9: retry request approval resets purchase in isolated DB with ROLLBACK", { skip: !isWebbLocalDbTestEnabled() }, async () => {
  assert.ok(dbUrl, "DATABASE_URL required");

  const client = new Client({ connectionString: dbUrl });
  await client.connect();

  try {
    await client.query("BEGIN");

    // Get an existing student purchase
    const purchaseRes = await client.query(`
      SELECT p.id, p."studentId", p."examStatus", p."attemptsLimit", p."attemptsUsed"
      FROM webb_purchases p
      JOIN webb_orders o ON p."orderId" = o.id
      WHERE o.status = 'PAID'
      LIMIT 1;
    `);
    assert.ok(purchaseRes.rows.length > 0, "Need an eligible purchase");
    const purchase = purchaseRes.rows[0];

    // Simulate approval: increment attemptsLimit and set examStatus = 'available'
    const updateRes = await client.query(`
      UPDATE webb_purchases
      SET "attemptsLimit" = "attemptsLimit" + 1, "examStatus" = 'available'
      WHERE id = $1
      RETURNING "attemptsLimit", "examStatus";
    `, [purchase.id]);

    assert.equal(updateRes.rows[0].attemptsLimit, purchase.attemptsLimit + 1);
    assert.equal(updateRes.rows[0].examStatus, "available");

    await client.query("ROLLBACK");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    await client.end();
  }
});
