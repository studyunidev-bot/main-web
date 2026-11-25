import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "pg";
import * as dotenv from "dotenv";
import * as path from "path";
import { isWebbLocalDbTestEnabled } from './local-db-test-gate';
import { evaluateWebbRevokeEligibility, evaluateWebbRefundEligibility } from "@/server/webb/refund-revoke-policy";

dotenv.config({ path: path.resolve(process.cwd(), ".env.e2e.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

const dbUrl = process.env.DATABASE_URL;

test("Task 10: evaluateWebbRevokeEligibility rejects active attempts", () => {
  // Active attempt in progress
  const active = evaluateWebbRevokeEligibility({
    paid: true,
    alreadyRevoked: false,
    attempts: [{ status: "in_progress" }],
  });
  assert.equal(active.allowed, false);
  assert.equal(active.activeAttempt, true);

  // Completed attempt
  const completed = evaluateWebbRevokeEligibility({
    paid: true,
    alreadyRevoked: false,
    attempts: [{ status: "submitted" }],
  });
  assert.equal(completed.allowed, true);
  assert.equal(completed.activeAttempt, false);

  // Unpaid rejected
  const unpaid = evaluateWebbRevokeEligibility({
    paid: false,
    alreadyRevoked: false,
    attempts: [],
  });
  assert.equal(unpaid.allowed, false);

  // Already revoked rejected
  const alreadyRevoked = evaluateWebbRevokeEligibility({
    paid: true,
    alreadyRevoked: true,
    attempts: [],
  });
  assert.equal(alreadyRevoked.allowed, false);
});

test("Task 10: evaluateWebbRefundEligibility rejects touched purchases", () => {
  const validOrder = { status: "PAID", chargedAmount: 100, currencyCode: "THB" };

  // Touched purchase
  const touched = evaluateWebbRefundEligibility({
    order: validOrder,
    purchases: [{ attemptsUsed: 1, attempts: [{ status: "submitted" }] }],
    alreadyAuthorized: false,
    entitlementMappingValid: true,
  });
  assert.equal(touched.allowed, false);

  // Untouched purchase
  const untouched = evaluateWebbRefundEligibility({
    order: validOrder,
    purchases: [{ attemptsUsed: 0, attempts: [] }],
    alreadyAuthorized: false,
    entitlementMappingValid: true,
  });
  assert.equal(untouched.allowed, true);
});

test("refund eligibility accepts satang amounts with up to two decimal places", () => {
  const request = { purchases: [{ attemptsUsed: 0, attempts: [] }], alreadyAuthorized: false, entitlementMappingValid: true };
  for (const chargedAmount of [0.29, 315.35]) {
    assert.deepEqual(evaluateWebbRefundEligibility({
      ...request, order: { status: "PAID", chargedAmount, currencyCode: "THB" },
    }), { allowed: true, amount: chargedAmount, currencyCode: "THB" });
  }
  assert.deepEqual(evaluateWebbRefundEligibility({
    ...request, order: { status: "PAID", chargedAmount: 315.351, currencyCode: "THB" },
  }), { allowed: false });
  assert.deepEqual(evaluateWebbRefundEligibility({
    ...request, order: { status: "PAID", chargedAmount: 315.35, currencyCode: null },
  }), { allowed: false });
});

test("Task 10: entitlement revocation validation and audit log in isolated DB with ROLLBACK", { skip: !isWebbLocalDbTestEnabled() }, async () => {
  assert.ok(dbUrl, "DATABASE_URL required");

  const client = new Client({ connectionString: dbUrl });
  await client.connect();

  try {
    await client.query("BEGIN");

    // Query an active purchase
    const purchaseRes = await client.query(`
      SELECT p.id, p."studentId", o.status AS "orderStatus"
      FROM webb_purchases p
      JOIN webb_orders o ON p."orderId" = o.id
      WHERE o.status = 'PAID'
      LIMIT 1;
    `);
    assert.ok(purchaseRes.rows.length > 0, "Need a paid purchase");
    const purchase = purchaseRes.rows[0];

    // Check attempts on this purchase
    const attemptsRes = await client.query(`
      SELECT status FROM webb_attempts WHERE "purchaseId" = $1;
    `, [purchase.id]);
    const attempts = attemptsRes.rows;

    const eligibility = evaluateWebbRevokeEligibility({
      paid: purchase.orderStatus === "PAID",
      alreadyRevoked: false,
      attempts,
    });

    if (!eligibility.activeAttempt) {
      // Create revocation record
      await client.query(`
        INSERT INTO webb_purchase_revocations (
          id, "purchaseId", "revokedById", reason, "revokedAt"
        ) VALUES (
          gen_random_uuid(), $1, 'test-admin', 'Test revocation', NOW()
        );
      `, [purchase.id]);

      // Create audit log entry
      await client.query(`
        INSERT INTO webb_audit_logs (
          id, time, actor, action, target, "createdAt"
        ) VALUES (
          gen_random_uuid(), NOW()::text, 'test-admin', 'REVOKE_ENTITLEMENT', $1, NOW()
        );
      `, [purchase.id]);

      // Confirm revocation exists
      const revCheck = await client.query(`
        SELECT id FROM webb_purchase_revocations WHERE "purchaseId" = $1;
      `, [purchase.id]);
      assert.equal(revCheck.rows.length, 1);
    }

    await client.query("ROLLBACK");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    await client.end();
  }
});
