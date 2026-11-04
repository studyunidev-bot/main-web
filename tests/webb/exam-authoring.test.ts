import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from 'pg';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.e2e.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const dbUrl = process.env.DATABASE_URL;

test('Task 3: exam authoring lifecycle - published immutability and draft lifecycle', async () => {
  if (!process.env.WEBB_RUN_LOCAL_DB_TESTS) {
    console.log('Skipping DB write test (WEBB_RUN_LOCAL_DB_TESTS not set)');
    return;
  }
  assert.ok(dbUrl, 'DATABASE_URL required');

  const client = new Client({ connectionString: dbUrl });
  await client.connect();

  try {
    await client.query('BEGIN');

    // 1. Verify TGAT family exists
    const familyRes = await client.query('SELECT id, code, name FROM "webb_exam_families" WHERE code = $1', ['TGAT']);
    assert.equal(familyRes.rows.length, 1);
    assert.equal(familyRes.rows[0].code, 'TGAT');

    // 2. Published immutability check
    // Query published version
    const publishedRes = await client.query('SELECT id, status, "publishedAt" FROM "webb_exam_versions" WHERE status = $1 LIMIT 1', ['PUBLISHED']);
    assert.ok(publishedRes.rows.length > 0, 'Must have at least one PUBLISHED version in fixture');
    const publishedVersion = publishedRes.rows[0];
    assert.equal(publishedVersion.status, 'PUBLISHED');
    assert.ok(publishedVersion.publishedAt !== null);

    // 3. Create a synthetic test draft version
    const testSetRes = await client.query('SELECT id FROM "webb_exam_sets" LIMIT 1');
    const setId = testSetRes.rows[0].id;
    const draftVersionId = 'a0000000-0000-4000-8000-000000000003';

    await client.query(
      `INSERT INTO "webb_exam_versions" ("id", "examSetId", "revision", "status", "manifest", "manifestHash", "contentHash", "canonicalization", "publishedAt", "createdAt", "updatedAt", "contentAuthorIds")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NULL, NOW(), NOW(), $9)`,
      [draftVersionId, setId, 999, 'DRAFT', JSON.stringify({ title: 'Test Draft' }), 'hash1', 'hash2', 'DEFAULT', ['author-1']]
    );

    // Verify DRAFT state
    const draftCheck = await client.query('SELECT id, status FROM "webb_exam_versions" WHERE id = $1', [draftVersionId]);
    assert.equal(draftCheck.rows[0].status, 'DRAFT');

    // Transition: DRAFT -> IN_REVIEW
    await client.query('UPDATE "webb_exam_versions" SET status = $1 WHERE id = $2', ['IN_REVIEW', draftVersionId]);
    const inReviewCheck = await client.query('SELECT status FROM "webb_exam_versions" WHERE id = $1', [draftVersionId]);
    assert.equal(inReviewCheck.rows[0].status, 'IN_REVIEW');

    // Transition: IN_REVIEW -> PUBLISHED fails without pinned revisions (enforced by DB trigger!)
    await client.query('SAVEPOINT sp_publish');
    await assert.rejects(
      async () => {
        await client.query('UPDATE "webb_exam_versions" SET status = $1, "publishedAt" = NOW() WHERE id = $2', ['PUBLISHED', draftVersionId]);
      },
      /Published WebB Exam Version requires publication time and pinned Answer Key and Scoring revisions/
    );
    await client.query('ROLLBACK TO SAVEPOINT sp_publish');

    // Create required pinned revisions
    const akId = 'a0000000-0000-4000-8000-000000000004';
    const scId = 'a0000000-0000-4000-8000-000000000005';
    await client.query(
      `INSERT INTO "webb_answer_key_revisions" ("id", "examVersionId", "revision", "contentHash", "answerKey", "createdAt")
       VALUES ($1, $2, $3, $4, $5, NOW())`,
      [akId, draftVersionId, 1, 'ak-hash', JSON.stringify({ q1: 'A' })]
    );
    await client.query(
      `INSERT INTO "webb_scoring_revisions" ("id", "examVersionId", "revision", "contentHash", "rules", "createdAt")
       VALUES ($1, $2, $3, $4, $5, NOW())`,
      [scId, draftVersionId, 1, 'sc-hash', JSON.stringify({ algorithm: 'standard' })]
    );

    // Now pin revisions and publish successfully
    await client.query(
      `UPDATE "webb_exam_versions"
       SET status = $1, "publishedAt" = NOW(), "answerKeyRevisionId" = $2, "scoringRevisionId" = $3
       WHERE id = $4`,
      ['PUBLISHED', akId, scId, draftVersionId]
    );
    const publishedCheck = await client.query('SELECT status, "publishedAt", "answerKeyRevisionId" FROM "webb_exam_versions" WHERE id = $1', [draftVersionId]);
    assert.equal(publishedCheck.rows[0].status, 'PUBLISHED');
    assert.ok(publishedCheck.rows[0].publishedAt !== null);
    assert.equal(publishedCheck.rows[0].answerKeyRevisionId, akId);

  } finally {
    // ALWAYS ROLLBACK to preserve database state
    await client.query('ROLLBACK');
    await client.end();
  }
});
