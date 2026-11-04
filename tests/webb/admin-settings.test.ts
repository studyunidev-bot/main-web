import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from 'pg';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.e2e.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const dbUrl = process.env.DATABASE_URL;

test('Task 2: isolated DB settings and membership write test with ROLLBACK', async () => {
  if (!process.env.WEBB_RUN_LOCAL_DB_TESTS) {
    console.log('Skipping DB write test (WEBB_RUN_LOCAL_DB_TESTS not set)');
    return;
  }
  assert.ok(dbUrl, 'DATABASE_URL required');

  const client = new Client({ connectionString: dbUrl });
  await client.connect();

  try {
    await client.query('BEGIN');

    // 1. Settings write & read
    const userRes = await client.query('SELECT id FROM "User" LIMIT 1');
    const updaterId = userRes.rows[0].id;
    const settingKey = 'test_sales_toggle';
    await client.query(
      `INSERT INTO "webb_system_settings" ("id", "settingKey", "value", "updatedById", "updatedAt")
       VALUES (gen_random_uuid(), $1, $2, $3, NOW())`,
      [settingKey, JSON.stringify({ openSales: false }), updaterId]
    );

    const settingRes = await client.query('SELECT value FROM "webb_system_settings" WHERE "settingKey" = $1', [settingKey]);
    assert.equal(settingRes.rows.length, 1);
    assert.equal(settingRes.rows[0].value.openSales, false);

    // Update setting
    await client.query(
      `UPDATE "webb_system_settings" SET "value" = $1, "updatedAt" = NOW() WHERE "settingKey" = $2`,
      [JSON.stringify({ openSales: true }), settingKey]
    );
    const updatedSettingRes = await client.query('SELECT value FROM "webb_system_settings" WHERE "settingKey" = $1', [settingKey]);
    assert.equal(updatedSettingRes.rows[0].value.openSales, true);

    // 2. Membership status toggle
    const memberships = await client.query('SELECT id, "isActive" FROM "webb_admin_memberships" LIMIT 1');
    if (memberships.rows.length > 0) {
      const target = memberships.rows[0];
      const newStatus = !target.isActive;
      await client.query('UPDATE "webb_admin_memberships" SET "isActive" = $1 WHERE id = $2', [newStatus, target.id]);
      const verifyRes = await client.query('SELECT "isActive" FROM "webb_admin_memberships" WHERE id = $1', [target.id]);
      assert.equal(verifyRes.rows[0].isActive, newStatus);
    }
  } finally {
    // ALWAYS ROLLBACK
    await client.query('ROLLBACK');
    await client.end();
  }
});
