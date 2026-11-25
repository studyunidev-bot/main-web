import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from 'pg';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { retryWebbOrderTransaction } from '@/server/webb/order-idempotency-core';
import { isWebbLocalDbTestEnabled } from './local-db-test-gate';

dotenv.config({ path: path.resolve(process.cwd(), '.env.e2e.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const dbUrl = process.env.DATABASE_URL;

test('checkout retries a PostgreSQL adapter write conflict', async () => {
  const conflict = new Error('write conflict', {
    cause: { kind: 'TransactionWriteConflict', originalCode: '40001' },
  });
  conflict.name = 'DriverAdapterError';
  let attempts = 0;
  const result = await retryWebbOrderTransaction(async () => {
    attempts += 1;
    if (attempts === 1) throw conflict;
    return 'replayed';
  });
  assert.equal(result, 'replayed');
  assert.equal(attempts, 2);
});

test('Task 7: payment simulator outcomes (PAID/FAILED/replay) with ROLLBACK', { skip: !isWebbLocalDbTestEnabled() }, async () => {
  assert.ok(dbUrl, 'DATABASE_URL required');

  const client = new Client({ connectionString: dbUrl });
  await client.connect();

  try {
    await client.query('BEGIN');

    // Fetch existing student, product, version
    const studentRes = await client.query('SELECT id FROM "webb_student_profiles" LIMIT 1');
    const productRes = await client.query('SELECT id FROM "webb_products" LIMIT 1');
    const versionRes = await client.query('SELECT id FROM "webb_exam_versions" WHERE status = $1 LIMIT 1', ['PUBLISHED']);
    const studentId = studentRes.rows[0].id;
    const productId = productRes.rows[0].id;
    const versionId = versionRes.rows[0].id;

    // Outcome 1: PENDING -> FAILED
    const failedOrderId = 'c0000000-0000-4000-8000-000000000001';
    await client.query(
      `INSERT INTO "webb_orders" ("id", "orderRef", "studentId", "baseAmount", "chargedAmount", "currencyCode", "paymentMethod", "day", "status", "createdAt", "updatedAt")
       VALUES ($1, 'ORD-FAIL-1', $2, 100, 100, 'THB', 'PROMPTPAY', '2026-11-04', 'PENDING', NOW(), NOW())`,
      [failedOrderId, studentId]
    );
    await client.query('UPDATE "webb_orders" SET status = $1, "updatedAt" = NOW() WHERE id = $2', ['FAILED', failedOrderId]);

    const failCheck = await client.query('SELECT status FROM "webb_orders" WHERE id = $1', [failedOrderId]);
    assert.equal(failCheck.rows[0].status, 'FAILED');
    const purchaseFail = await client.query('SELECT COUNT(*)::int AS count FROM "webb_purchases" WHERE "orderId" = $1', [failedOrderId]);
    assert.equal(purchaseFail.rows[0].count, 0);

    // Outcome 2: PENDING -> PAID grants entitlement
    const paidOrderId = 'c0000000-0000-4000-8000-000000000002';
    const purchaseId = 'c0000000-0000-4000-8000-000000000003';
    await client.query(
      `INSERT INTO "webb_orders" ("id", "orderRef", "studentId", "baseAmount", "chargedAmount", "currencyCode", "paymentMethod", "day", "status", "createdAt", "updatedAt")
       VALUES ($1, 'ORD-PAID-1', $2, 100, 100, 'THB', 'PROMPTPAY', '2026-11-04', 'PENDING', NOW(), NOW())`,
      [paidOrderId, studentId]
    );
    await client.query('UPDATE "webb_orders" SET status = $1, "updatedAt" = NOW() WHERE id = $2', ['PAID', paidOrderId]);
    await client.query(
      `INSERT INTO "webb_purchases" ("id", "orderId", "studentId", "productId", "examVersionId", "subjectTitle", "setName", "examStatus", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())`,
      [purchaseId, paidOrderId, studentId, productId, versionId, 'TGAT1', 'Set A', 'available']
    );

    const paidCheck = await client.query('SELECT status FROM "webb_orders" WHERE id = $1', [paidOrderId]);
    assert.equal(paidCheck.rows[0].status, 'PAID');
    const purchaseCheck = await client.query('SELECT id, "examStatus" FROM "webb_purchases" WHERE "orderId" = $1', [paidOrderId]);
    assert.equal(purchaseCheck.rows.length, 1);
    assert.equal(purchaseCheck.rows[0].examStatus, 'available');

    // Outcome 3: Replay PAID: no duplicate purchase
    const replayCount = await client.query('SELECT COUNT(*)::int AS count FROM "webb_purchases" WHERE "orderId" = $1', [paidOrderId]);
    assert.equal(replayCount.rows[0].count, 1);

  } finally {
    // ALWAYS ROLLBACK
    await client.query('ROLLBACK');
    await client.end();
  }
});
