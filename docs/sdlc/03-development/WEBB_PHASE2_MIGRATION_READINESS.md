# WebB Phase 2 — Authorship Migration Readiness

**Checkpoint:** `PHASE2-READINESS-01`
**Status:** Preparation only. No database connection, target provisioning, migration apply, or data write was performed.
**Migration:** `202611030001_webb_version_content_authors`

## Compatibility decision

The Prisma field `WebbExamVersion.contentAuthorIds String[] @default([])` maps to PostgreSQL `TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[]`. This matches the migration's exact statement:

```sql
ALTER TABLE "webb_exam_versions"
  ADD COLUMN "contentAuthorIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
```

Prisma Client generated from the new schema is not compatible with a target missing this column. Prisma scalar fields are selected by default, so Version reads and nested Version reads can fail before route business logic runs. The known impact paths are Version list/save, question authoring, Artifact read/bind, Review/Publish, and public Catalog readiness that traverses Versions. Route-level errors vary by catch boundary (commonly 503 or its generic failure envelope); the expected database failure is an undefined-column error. This compatibility finding is source-derived; the current target's column presence was not probed.

## Existing data and invariants

- Existing Draft and Published Version rows receive the empty array default. A legacy Draft with no recorded author remains ineligible for Review; do not infer or backfill an author.
- Published Version content, review evidence, answer/scoring snapshots, attempts, results and version pins must remain unchanged.
- Review requires a recorded author and a different authenticated WebB reviewer. A changed content hash invalidates prior review evidence. Published Versions remain immutable.
- Author IDs are captured on Draft content mutations and inherited when a new Draft is cloned. This depends on the new column being present before those writes run.
- No WebA membership, Shared Login, or Shared/Production database change is in scope.

## Required approvals before apply

1. Owner approval of the exact SQL above for one exact database and schema.
2. Owner confirmation that the target is the verified Disposable PostgreSQL instance, isolated from Shared Development and Production. `studyunith_webb_e2e_disposable` is only a proposed database name and must first be checked for pre-existing data.
3. Security gate: SEC-001 credential rotation/local-secret update confirmed without sharing credentials; any browser phase separately requires confirmation that risky old sessions were handled and fresh authorized sessions are available.
4. Successful target identity, preflight, backup, and restore evidence below. A prior backup of another database does not satisfy this target-specific gate.

Source approval, SQL review, and disposable-target provisioning approval do not authorize migration apply or a database write.

## Target isolation and verification procedure

Provision the proposed target only as a separate PostgreSQL container/instance with a dedicated database and credentials, no shared WebA/WebB volume, and no route to Production. Do not reuse the Shared Development container, database, role, volume, or connection string. Do not put credentials in command arguments, chat, logs, or evidence; use an access-controlled secret file/secret manager. Keep the instance disposable and private (no public port).

Before any SQL write, capture and review these read-only identity values from the exact connection that would be used for the migration:

```sql
SELECT current_database() AS database_name,
       current_schema() AS schema_name,
       inet_server_addr() AS server_address,
       inet_server_port() AS server_port,
       version() AS server_version;

SELECT to_regclass('public.webb_exam_versions') AS version_table,
       to_regclass('public._prisma_migrations') AS migration_history;

SELECT EXISTS (
  SELECT 1 FROM pg_attribute
  WHERE attrelid = to_regclass('public.webb_exam_versions')
    AND attname = 'contentAuthorIds'
    AND NOT attisdropped
) AS authorship_column_exists;

SELECT "status", count(*) AS version_count
FROM public."webb_exam_versions"
GROUP BY "status"
ORDER BY "status";

SELECT "id", "examSetId", "revision", "status"
FROM public."webb_exam_versions"
ORDER BY "examSetId", "revision", "id";

SELECT "migration_name", "finished_at", "rolled_back_at", "logs"
FROM public."_prisma_migrations"
WHERE "migration_name" = '202611030001_webb_version_content_authors';
```

The grouped Version query above is for exact row/status evidence; preserve the output securely. Expected disposable preflight: database/schema/server match the approved identity, required table/history exist, the column is absent, and the migration is not already marked applied. Also run Prisma migration status against this exact target and confirm this migration is the only pending migration. `prisma migrate deploy` applies every pending migration, not only the named one; any other pending migration stops this procedure until separately reviewed and approved. Any mismatch, existing column, or prior history row stops this procedure; do not retry the `ALTER` or run `db push`.

Create a target-specific full backup and prove restore into a separate stopped/offline instance with no published port before requesting Apply approval. Record archive hash, backup time, database/schema identity, table/row counts, and restore result. Do not include connection secrets in the record. The prior Shared Development backup evidence is not a substitute for a backup of this disposable target.

## Post-checks after separate approval and apply

After separate exact SQL + target approval, apply through Prisma migration history only when the target preflight proves `202611030001_webb_version_content_authors` is the sole pending migration. Use `prisma migrate deploy` with the approved target's protected secret configuration; this command applies all pending migrations, so stop if the pending set differs. Do not run the raw `ALTER` outside migration history, apply any other draft, or run `db push`. Then verify:

```sql
SELECT data_type, udt_name, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'webb_exam_versions'
  AND column_name = 'contentAuthorIds';

SELECT count(*) AS total_versions,
       count(*) FILTER (WHERE cardinality("contentAuthorIds") = 0) AS unattributed_versions,
       count(*) FILTER (WHERE "status" = 'DRAFT') AS draft_versions,
       count(*) FILTER (WHERE "status" = 'PUBLISHED') AS published_versions
FROM public."webb_exam_versions";

SELECT "migration_name", "finished_at", "rolled_back_at"
FROM public."_prisma_migrations"
WHERE "migration_name" = '202611030001_webb_version_content_authors';
```

Expected type is `ARRAY` / `_text`, non-null, with an empty text-array default; pre/post Version counts and stable IDs must match. The count of empty author arrays is evidence only, not authorization to backfill. Compare pre/post IDs and counts for Versions, Questions, Version Parts, Artifacts, Answer Key revisions, Scoring revisions, Review records, Purchases, Attempts and Results. Confirm no Published manifest/hash, review evidence, attempt/result history, or pin changed. Only after those checks, run Prisma validation and authorized API smoke/readback on the disposable target; Browser E2E still requires the separate fresh-session gate.

## Rollback and forward repair

Preferred recovery is forward-only. If the post-check fails, stop writers, preserve the target snapshot and evidence, and prepare a separately reviewed additive repair SQL for the exact discrepancy. Never rerun the migration blindly or rewrite author attribution/history.

Dropping `contentAuthorIds` is acceptable only for the disposable target, with separate exact rollback approval, after confirming no source using the new field is running and no author IDs have been written. Take another verified backup first. On any shared/non-disposable target, or once authored content exists, do not drop the column; repair forward. This document does not authorize either apply or rollback SQL execution.

## Source work / blockers

No independent source change was made in this readiness checkpoint. The remaining non-complete source capabilities require exact Review transitions, Bundle composition/pricing/entitlement/version-pin decisions, refund/retry transitions, solution release/storage terms, attempt timing policy, ranking eligibility/privacy, or currency/finance formulas. Implementing these as live behavior would invent business policy or require unapproved schema. Continue source work only where an existing approved contract already determines the behavior; retain fail-closed behavior for the blocked slices.
