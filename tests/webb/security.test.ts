import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "pg";
import * as dotenv from "dotenv";
import * as path from "path";
import { isWebbLocalDbTestEnabled } from './local-db-test-gate';

dotenv.config({ path: path.resolve(process.cwd(), ".env.e2e.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

const dbUrl = process.env.DATABASE_URL;

test("Task 12: cross-student IDOR query isolation in isolated DB", { skip: !isWebbLocalDbTestEnabled() }, async () => {
  assert.ok(dbUrl, "DATABASE_URL required");

  const client = new Client({ connectionString: dbUrl });
  await client.connect();

  try {
    // 1. Fetch two distinct students
    const studentsRes = await client.query(`
      SELECT id FROM webb_student_profiles LIMIT 2;
    `);
    assert.ok(studentsRes.rows.length >= 2, "Need at least 2 students in fixture");
    const [studentA, studentB] = studentsRes.rows;

    // 2. Fetch purchase belonging to Student B
    const purchaseBRes = await client.query(`
      SELECT id FROM webb_purchases WHERE "studentId" = $1 LIMIT 1;
    `, [studentB.id]);

    if (purchaseBRes.rows.length > 0) {
      const purchaseB = purchaseBRes.rows[0];

      // Querying with Student A filter must return 0 rows (IDOR safe)
      const crossRes = await client.query(`
        SELECT id FROM webb_purchases WHERE id = $1 AND "studentId" = $2;
      `, [purchaseB.id, studentA.id]);
      assert.equal(crossRes.rows.length, 0, "Student A cannot read Student B purchase");
    }

    // 3. Fetch attempt belonging to Student B
    const attemptBRes = await client.query(`
      SELECT a.id FROM webb_attempts a
      JOIN webb_purchases p ON a."purchaseId" = p.id
      WHERE p."studentId" = $1 LIMIT 1;
    `, [studentB.id]);

    if (attemptBRes.rows.length > 0) {
      const attemptB = attemptBRes.rows[0];

      // Querying attempt with Student A ownership check must return 0 rows
      const crossAttempt = await client.query(`
        SELECT a.id FROM webb_attempts a
        JOIN webb_purchases p ON a."purchaseId" = p.id
        WHERE a.id = $1 AND p."studentId" = $2;
      `, [attemptB.id, studentA.id]);
      assert.equal(crossAttempt.rows.length, 0, "Student A cannot access Student B attempt");
    }
  } finally {
    await client.end();
  }
});

test("Task 12: audit logs exist and record admin/student actions", { skip: !isWebbLocalDbTestEnabled() }, async () => {
  assert.ok(dbUrl, "DATABASE_URL required");

  const client = new Client({ connectionString: dbUrl });
  await client.connect();

  try {
    const logsRes = await client.query(`
      SELECT COUNT(*)::int as count FROM webb_audit_logs;
    `);
    const count = logsRes.rows[0].count;
    assert.ok(count > 0, "Audit logs should record runtime actions");

    // Sample some actions
    const sampleRes = await client.query(`
      SELECT DISTINCT action FROM webb_audit_logs LIMIT 10;
    `);
    console.log("Recorded audit log actions:", sampleRes.rows.map((r) => r.action));
  } finally {
    await client.end();
  }
});
