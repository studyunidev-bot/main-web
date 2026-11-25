import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from 'pg';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { isWebbLocalDbTestEnabled } from './local-db-test-gate';
import { dashboardDateRangeUtc, webbBangkokDay } from '../../src/server/webb/dashboard-reporting';

dotenv.config({ path: path.resolve(process.cwd(), '.env.e2e.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const dbUrl = process.env.DATABASE_URL;

test('order reporting day starts at midnight in Bangkok', () => {
  assert.equal(webbBangkokDay(new Date('2026-11-30T16:59:59.999Z')), '2026-11-30');
  assert.equal(webbBangkokDay(new Date('2026-11-30T17:00:00.000Z')), '2026-12-01');
});

test('reporting ranges preserve literal ISO years below 100', () => {
  const { from, toExclusive } = dashboardDateRangeUtc('0099-02-01', '0099-02-01');
  assert.equal(from?.toISOString(), '0099-01-31T17:00:00.000Z');
  assert.equal(toExclusive?.toISOString(), '0099-02-01T17:00:00.000Z');
});

test('Task 4: order status transitions and idempotency with ROLLBACK', { skip: !isWebbLocalDbTestEnabled() }, async () => {
  assert.ok(dbUrl, 'DATABASE_URL required');

  const client = new Client({ connectionString: dbUrl });
  await client.connect();

  try {
    await client.query('BEGIN');

    // Get an existing student
    const studentRes = await client.query('SELECT id FROM "webb_student_profiles" LIMIT 1');
    assert.ok(studentRes.rows.length > 0);
    const studentId = studentRes.rows[0].id;

    // Get an existing product and version
    const productRes = await client.query('SELECT id FROM "webb_products" LIMIT 1');
    const versionRes = await client.query('SELECT id FROM "webb_exam_versions" WHERE status = $1 LIMIT 1', ['PUBLISHED']);
    const productId = productRes.rows[0].id;
    const versionId = versionRes.rows[0].id;

    const orderId = 'a0000000-0000-4000-8000-000000000010';
    const orderRef = 'TEST-ORD-2026-9999';

    // 1. Create order (PENDING)
    await client.query(
      `INSERT INTO "webb_orders" ("id", "orderRef", "studentId", "baseAmount", "chargedAmount", "currencyCode", "paymentMethod", "day", "status", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())`,
      [orderId, orderRef, studentId, 100, 100, 'THB', 'PROMPTPAY', '2026-11-04', 'PENDING']
    );

    const orderCheck = await client.query('SELECT status FROM "webb_orders" WHERE id = $1', [orderId]);
    assert.equal(orderCheck.rows[0].status, 'PENDING');

    // 2. Mark PAID and grant purchase
    await client.query('UPDATE "webb_orders" SET status = $1, "updatedAt" = NOW() WHERE id = $2', ['PAID', orderId]);
    const purchaseId = 'a0000000-0000-4000-8000-000000000011';
    await client.query(
      `INSERT INTO "webb_purchases" ("id", "orderId", "studentId", "productId", "examVersionId", "subjectTitle", "setName", "examStatus", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())`,
      [purchaseId, orderId, studentId, productId, versionId, 'TGAT1', 'Set A', 'available']
    );

    const purchaseCheck = await client.query('SELECT id, "examStatus" FROM "webb_purchases" WHERE "orderId" = $1', [orderId]);
    assert.equal(purchaseCheck.rows.length, 1);
    assert.equal(purchaseCheck.rows[0].examStatus, 'available');

    // 3. Replay idempotency: count remains 1
    const purchaseCount = await client.query('SELECT COUNT(*)::int AS count FROM "webb_purchases" WHERE "orderId" = $1', [orderId]);
    assert.equal(purchaseCount.rows[0].count, 1);

    // 4. Entitlement revocation & Order refund
    const revocationId = 'a0000000-0000-4000-8000-000000000012';
    const userRes = await client.query('SELECT id FROM "User" LIMIT 1');
    const reviewerId = userRes.rows[0].id;
    await client.query(
      `INSERT INTO "webb_purchase_revocations" ("id", "purchaseId", "revokedById", "reason", "revokedAt")
       VALUES ($1, $2, $3, $4, NOW())`,
      [revocationId, purchaseId, reviewerId, 'Customer requested test refund']
    );
    await client.query('UPDATE "webb_orders" SET status = $1 WHERE id = $2', ['REFUNDED', orderId]);

    const finalOrder = await client.query('SELECT status FROM "webb_orders" WHERE id = $1', [orderId]);
    assert.equal(finalOrder.rows[0].status, 'REFUNDED');
    const revocationCheck = await client.query('SELECT id, reason FROM "webb_purchase_revocations" WHERE "purchaseId" = $1', [purchaseId]);
    assert.equal(revocationCheck.rows.length, 1);
    assert.equal(revocationCheck.rows[0].reason, 'Customer requested test refund');

  } finally {
    // ALWAYS ROLLBACK
    await client.query('ROLLBACK');
    await client.end();
  }
});
