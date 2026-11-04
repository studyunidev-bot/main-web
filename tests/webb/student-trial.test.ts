import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from 'pg';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { buildWebbAttemptDeadline } from '@/server/webb/exam-attempt-deadline';

dotenv.config({ path: path.resolve(process.cwd(), '.env.e2e.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const dbUrl = process.env.DATABASE_URL;

test('Task 6: trial exam timer calculations and non-persistence verification', async () => {
  // 1. Timer calculations
  const now = new Date('2026-11-04T12:00:00.000Z');
  const duration = 3600; // 1 hour
  const deadline = buildWebbAttemptDeadline(now, duration);
  assert.equal(deadline.toISOString(), '2026-11-04T13:00:00.000Z');

  // Verify non-positive duration handling
  assert.throws(() => buildWebbAttemptDeadline(now, 0));
  assert.throws(() => buildWebbAttemptDeadline(now, -10));

  // 2. Database check: Verify no trial attempt or result is stored in DB
  if (!process.env.WEBB_RUN_LOCAL_DB_TESTS) {
    return;
  }
  assert.ok(dbUrl);
  const client = new Client({ connectionString: dbUrl });
  await client.connect();

  try {
    // Check if any attempt has id = 'trial'
    const trialAttempt = await client.query('SELECT COUNT(*)::int AS count FROM "webb_attempts" WHERE id = $1', ['trial']);
    assert.equal(trialAttempt.rows[0].count, 0);

    // Check if any result has id = 'trial'
    const trialResult = await client.query('SELECT COUNT(*)::int AS count FROM "webb_exam_results" WHERE id = $1', ['trial']);
    assert.equal(trialResult.rows[0].count, 0);

  } finally {
    await client.end();
  }
});
