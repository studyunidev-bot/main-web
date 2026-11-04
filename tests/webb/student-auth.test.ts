import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from 'pg';
import * as dotenv from 'dotenv';
import * as path from 'path';
import {
  hashStudentPassword,
  verifyStudentPassword,
  setStudentSessionCookie,
  clearStudentSessionCookie,
  isWebbStudentSessionConfigured,
} from '@/server/webb/student-auth';
import {
  createWebbStudentSessionToken,
  verifyWebbStudentSessionToken,
  getWebbStudentSessionSecret,
} from '@/server/webb/student-session-core';

dotenv.config({ path: path.resolve(process.cwd(), '.env.e2e.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const dbUrl = process.env.DATABASE_URL;

test('Task 5: student password hashing and session token verification', async () => {
  assert.ok(isWebbStudentSessionConfigured(), 'Session secret must be configured');

  // 1. Password hashing & verification
  const password = 'studentPassword123!';
  const hash = await hashStudentPassword(password);
  assert.ok(hash.length > 20);
  assert.equal(await verifyStudentPassword(password, hash), true);
  assert.equal(await verifyStudentPassword('wrongPassword', hash), false);

  // 2. JWT session token create & verify
  const accountId = 'b0000000-0000-4000-8000-000000000001';
  const studentId = 'b0000000-0000-4000-8000-000000000002';
  const secret = getWebbStudentSessionSecret(process.env);
  assert.ok(secret);
  const token = createWebbStudentSessionToken({ accountId, studentId, passwordHash: hash }, secret);
  assert.ok(token);

  const payload = verifyWebbStudentSessionToken(token, secret);
  assert.ok(payload);
  assert.equal(payload.accountId, accountId);
  assert.equal(payload.studentId, studentId);

  // Wrong secret invalidates token
  const invalidPayload = verifyWebbStudentSessionToken(token, 'wrong-secret');
  assert.equal(invalidPayload, null);

  // 3. Cookies
  const cookie = setStudentSessionCookie(accountId, studentId, hash);
  assert.ok(cookie.includes('webb_student_session='));
  assert.ok(cookie.includes('HttpOnly'));

  const cleared = clearStudentSessionCookie();
  assert.ok(cleared.includes('Max-Age=0'));
});

test('Task 5: student registration and profile update with ROLLBACK', async () => {
  if (!process.env.WEBB_RUN_LOCAL_DB_TESTS) {
    console.log('Skipping DB write test (WEBB_RUN_LOCAL_DB_TESTS not set)');
    return;
  }
  assert.ok(dbUrl, 'DATABASE_URL required');

  const client = new Client({ connectionString: dbUrl });
  await client.connect();

  try {
    await client.query('BEGIN');

    const profileId = 'b0000000-0000-4000-8000-000000000003';
    const accountId = 'b0000000-0000-4000-8000-000000000004';
    const email = 'synthetic-registered-student@example.invalid';
    const username = 'synthetic_student_1';
    const hash = await hashStudentPassword('secret1234');

    // Register student profile & account
    await client.query(
      `INSERT INTO "webb_student_profiles" ("id", "citizenId", "firstName", "lastName", "displayName", "email", "status", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())`,
      [profileId, '1111111111111', 'กานต์', 'รักเรียน', 'กานต์ รักเรียน', email, 'ปกติ']
    );

    await client.query(
      `INSERT INTO "webb_student_accounts" ("id", "studentId", "username", "emailNormalized", "passwordHash", "isActive", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())`,
      [accountId, profileId, username, email, hash, true]
    );

    // Profile PATCH: update phone and school
    await client.query(
      `UPDATE "webb_student_profiles"
       SET "phone" = $1, "school" = $2, "updatedAt" = NOW()
       WHERE id = $3`,
      ['0812345678', 'โรงเรียนทดสอบ', profileId]
    );

    const check = await client.query('SELECT phone, school FROM "webb_student_profiles" WHERE id = $1', [profileId]);
    assert.equal(check.rows[0].phone, '0812345678');
    assert.equal(check.rows[0].school, 'โรงเรียนทดสอบ');

  } finally {
    // ALWAYS ROLLBACK
    await client.query('ROLLBACK');
    await client.end();
  }
});
