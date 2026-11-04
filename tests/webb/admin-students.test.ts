import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from 'pg';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.e2e.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const dbUrl = process.env.DATABASE_URL;

test('Task 2: isolated DB student write journey with ROLLBACK', async () => {
  if (!process.env.WEBB_RUN_LOCAL_DB_TESTS) {
    console.log('Skipping DB write test (WEBB_RUN_LOCAL_DB_TESTS not set)');
    return;
  }
  assert.ok(dbUrl, 'DATABASE_URL required');

  const client = new Client({ connectionString: dbUrl });
  await client.connect();

  try {
    await client.query('BEGIN');

    // 1. Create student profile & account
    const syntheticId = 'a0000000-0000-4000-8000-000000000001';
    const accountId = 'a0000000-0000-4000-8000-000000000002';
    const email = 'synthetic-test-student@example.invalid';
    const citizenId = '9999999999999';

    await client.query(
      `INSERT INTO "webb_student_profiles" ("id", "citizenId", "firstName", "lastName", "displayName", "email", "status", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())`,
      [syntheticId, citizenId, 'สมชาย', 'ใจดี', 'สมชาย ใจดี', email, 'ปกติ']
    );

    await client.query(
      `INSERT INTO "webb_student_accounts" ("id", "studentId", "username", "emailNormalized", "passwordHash", "isActive", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())`,
      [accountId, syntheticId, 'somchai_test', email, 'hash123', true]
    );

    // Verify created
    const profileRes = await client.query('SELECT * FROM "webb_student_profiles" WHERE id = $1', [syntheticId]);
    assert.equal(profileRes.rows.length, 1);
    assert.equal(profileRes.rows[0].firstName, 'สมชาย');
    assert.equal(profileRes.rows[0].status, 'ปกติ');

    // 2. Update profile
    await client.query(
      `UPDATE "webb_student_profiles" SET "firstName" = $1, "updatedAt" = NOW() WHERE id = $2`,
      ['สมศักดิ์', syntheticId]
    );
    const updatedRes = await client.query('SELECT "firstName" FROM "webb_student_profiles" WHERE id = $1', [syntheticId]);
    assert.equal(updatedRes.rows[0].firstName, 'สมศักดิ์');

    // 3. Status toggle: 'ระงับ'
    await client.query(
      `UPDATE "webb_student_profiles" SET "status" = $1, "updatedAt" = NOW() WHERE id = $2`,
      ['ระงับ', syntheticId]
    );
    await client.query(
      `UPDATE "webb_student_accounts" SET "isActive" = $1, "updatedAt" = NOW() WHERE id = $2`,
      [false, accountId]
    );
    const suspendedRes = await client.query('SELECT "status" FROM "webb_student_profiles" WHERE id = $1', [syntheticId]);
    assert.equal(suspendedRes.rows[0].status, 'ระงับ');

    // 4. Soft-delete / 'ลบข้อมูลแล้ว'
    await client.query(
      `UPDATE "webb_student_profiles" SET "status" = $1, "updatedAt" = NOW() WHERE id = $2`,
      ['ลบข้อมูลแล้ว', syntheticId]
    );
    const deletedRes = await client.query('SELECT "status" FROM "webb_student_profiles" WHERE id = $1', [syntheticId]);
    assert.equal(deletedRes.rows[0].status, 'ลบข้อมูลแล้ว');

  } finally {
    // ALWAYS ROLLBACK to leave the database clean
    await client.query('ROLLBACK');
    await client.end();
  }
});
