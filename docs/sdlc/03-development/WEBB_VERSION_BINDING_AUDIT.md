# WebB Phase 2D — Exam Version Binding & Data Integrity Audit

**Status:** Source audit and design only · **Date:** 2026-11-01 · **Scope:** WebB

No production source, Prisma schema, stored mock data, API, or database was changed. No test, Browser, or build was run for this audit. Graphify was used to locate candidate files; findings below were checked against the current source and schema, including the existing uncommitted working tree.

## Executive finding

The mock purchase path has a useful but partial version pin: a newly created order item captures Product/Offer/Set identifiers, a version string, and an embedded `ExamVersionSnapshot`; the paid purchase copies those fields, and attempts can persist that snapshot. This protects the captured answer key and exam-plan metadata for records that actually have a valid snapshot.

This is not yet a complete immutable version contract. Admin answer keys, per-question scoring rules, and review flags are keyed by Product and Set (TGAT3 dynamic rules by Set only), not by version. The snapshot does not include scoring rules, review evidence, a content digest, or immutable question/PDF bytes. The current purchased-exam scoring function uses the pinned answer key when available, then stores the numeric score; it does not apply the Admin per-question scoring rules. Legacy purchases/attempts/results can omit version and snapshot, and there is no reliable evidence to assign them to a release automatically.

The current Prisma models are not yet version-ready: `WebbOrderItem` has Product and Set but no Offer/version/snapshot fields; `WebbPurchase`, `WebbAttempt`, and `WebbExamResult` have no Exam Version or rubric/key snapshot reference. Relevant relations are ID-based between Order, Purchase, Attempt, and Result, but the catalog/content entities and their foreign keys are absent. Cascading deletes from Student to Order/Purchase, Purchase to Attempt, and Attempt to Result also conflict with the preservation requirement if used as a history-retention model.

## 1. Data relationships observed in source

| Entity / data | Current identity and relationship | Version binding observed |
|---|---|---|
| Catalog family, set, Offer | `CatalogFamily.id` (e.g. `tgat`), `CatalogSet.id` (e.g. `tgat-a`), `CatalogOffer.id` (e.g. `tgat-a-full`) and optional `productId`; catalog sync uses `offer.productId || offer.id` as Product identity. These are mock-data relationships, not database FKs. See `webb-exam-catalog-data.ts` and `admin/catalog-store.ts`. | No version reference on the Offer contract. |
| Product | `DemoProduct.id` is the stable mock key (e.g. `tgat-full`); Product has a mutable `version` string and status/content fields. | Version is a label on the Product projection, not a FK to a published immutable version. |
| Exam Set | `DemoExamSet.id` is constructed as `${productId}:A`; `productId`, set `name`, `version`, content status and question count are stored on the same row. | Version string exists, but there is no separate `ExamVersion.id`, immutable release record, or version-specific child relation. |
| Parts / questions | Parts use section IDs `tgat1`, `tgat2`, `tgat3`; Product Offers derive section coverage. The supplied purchased exam is a static PDF reference (`/exams/tgat/*-set-04.pdf`) with ordinal question ranges and a fixed `sourceSet: "04"`. No persisted question entity/primary key is present in this path. | Question identity is effectively section + ordinal in the key arrays; the PDF path and question content have no version FK or content hash. Admin section settings are keyed by section ID, not Exam Version. |
| Answer Key | Admin mock key `answer-key:${productId}:${encodedSet}` (with legacy product-only/global fallback); value is an ordered `string[]`. | No Version, Question ID, revision ID, author/reviewer, or immutable publication ID. Index position is the implicit question identity. |
| Scoring Rules | Admin mock key `answer-scoring:${productId}:${encodedSet}`; ordered `DemoAnswerScoringRule[]`. TGAT3 dynamic rules use `tgat3-dynamic-rules:${encodedSet}` (no Product or Version in that key). | No Version binding. Current purchased scoring in `calculateDemoScore` compares each answer to the pinned key and calculates equal-weight percent; it does not consume these Admin scoring rows. |
| Review Records | `reviewed-answers:${productId}:${encodedSet}` is a `Record<string, boolean>` indexed by question position. | It records a boolean only; no Version, answer/content revision, reviewer identity, review time, or immutable approval event. |
| Order / item | Mock `ClientOrder.id` and `ref`; each item has Product ID, optional Offer ID, display set, Admin Exam Set ID, catalog set ID, version string, amount, and optional snapshot. The item is an array element, without an explicit item ID. | Newly created items are validated against current readiness and capture a snapshot before the order is stored. Idempotent retries return the stored order. |
| Purchase / entitlement | `DemoPurchase.id` is derived from Order ID + item array index (`purchaseIdentity`); it also carries `orderId`, `studentId`, Product/Offer/Set IDs, optional version and snapshot, payment/refund state, and attempt counters. | New purchases copy the order version/snapshot. These fields remain optional for legacy records. Retry authorization reuses the same purchase ID rather than creating a new entitlement. |
| Attempt | Browser mock attempt is stored under a result key scoped by Purchase ID for canonical purchases. `attemptId` is generated and the attempt may include `version`, `examSnapshot`, answers, status, and score. Admin attempt rows are a separate display projection without typed version/snapshot fields. | New canonical attempts copy the purchase version/snapshot at start. Legacy result keys can be Product/user/Set scoped and old attempts may lack both. |
| Result / ranking | Mock result has `id` (normally `result:${attemptId}`), `attemptId`, `studentId`, Product ID, Set, version string, numeric score, and submitted time. It does not store the key/rubric snapshot or Purchase ID. | Version can be passed from the attempt, but it is only a string; a missing value can fall back to the current Product version when recording ranking. Prisma result rows have Purchase and Attempt IDs but no version/snapshot columns. |
| Solution / publication | `DemoSolution` has optional Product ID, Set and version. Publication is separately keyed by `(kind, productId, examSet, version)` for content/result/solution. | Solution visibility is version-scoped when fields exist. This is correctly separable from grading readiness; legacy solution rows may omit version. |

### Source evidence

- Catalog keys and the product-specific set projection: [`webb-exam-catalog-data.ts`](../../../src/components/webb/webb-exam-catalog-data.ts:5), [`catalog-store.ts`](../../../src/components/webb/admin/catalog-store.ts:80), [`admin-domain-types.ts`](../../../src/components/webb/admin/admin-domain-types.ts:3).
- Admin answer/scoring/review keys and TGAT3 key scope: [`useAdminExamContent.ts`](../../../src/components/webb/admin/useAdminExamContent.ts:147).
- Static source PDF and section/question ranges: [`exam-documents.ts`](../../../src/components/webb/exam-documents.ts:15).
- Snapshot fields and `snapshotId = productId + set + version`: [`exam-version-snapshot.ts`](../../../src/components/webb/student/exam-version-snapshot.ts:3).
- Order validation and snapshot creation; Purchase projection: [`demo-store.ts`](../../../src/components/webb/demo-store.ts:494), [`demo-store.ts`](../../../src/components/webb/demo-store.ts:511), [`demo-store.ts`](../../../src/components/webb/demo-store.ts:616).
- Attempt start/finish uses the existing/purchase snapshot and persists the calculated score: [`exam-commands.ts`](../../../src/components/webb/student/exam-commands.ts:25), [`mock-exam-state.ts`](../../../src/components/webb/student/mock-exam-state.ts:17).
- Purchased score calculation and legacy Answer Key fallback: [`demo-store.ts`](../../../src/components/webb/demo-store.ts:1138), [`demo-store.ts`](../../../src/components/webb/demo-store.ts:1160).
- Version-scoped solution/result publication: [`mock-publication.ts`](../../../src/components/webb/mock-publication.ts:3); optional solution version: [`admin-domain-types.ts`](../../../src/components/webb/admin/admin-domain-types.ts:87).
- Prisma relations and absent version fields: [`schema.prisma`](../../../prisma/schema.prisma:442).

## 2. Version integrity assessment

| Question | Source-based answer | Risk / qualification |
|---|---|---|
| Can Version A's key be used to grade Version B? | For a new purchase with its embedded snapshot, the attempt command supplies the snapshot's key to grading; finishing an already completed attempt reuses the stored score. This is evidence against ordinary post-purchase key edits silently changing that attempt. | Yes for legacy/malformed records without a valid snapshot: finish falls back to the current key resolver, which is Product/Set scoped and includes legacy/default fallbacks. The key resolver has no Version argument. A Product/Set reuse across releases therefore cannot prove the key matches the attempted paper. |
| Can later Answer Key edits change already calculated scores? | A completed mock attempt stores a numeric score and completion reuses it; ranking records are also stored separately. | No automatic recompute is visible in this flow. However, there is no immutable key/rubric reference or audit revision in the Result, so a score cannot be independently reproduced or audited later. |
| Can later Scoring Rule edits change historical scores? | The current purchased scoring function does not read Admin `answer-scoring` or TGAT3 dynamic rule rows; it awards equal weight by answer-key position. Stored completed scores are reused. | The main risk is not retroactive recalculation in this mock path; it is a mismatch between Admin-authored rules and the actual purchased scoring path, plus no rubric snapshot for future rule-aware grading. |
| Can Questions change after publish and affect old Attempts? | Attempt snapshots store PDF paths/section metadata, not PDF bytes, object versions, hashes, or question rows. The exam renderer reads the static path from the current plan. | Replacing a file at the same path can change the paper shown to an old entitlement/attempt while its key snapshot remains unchanged. A Product/version label alone does not make an asset immutable. |
| Do Review Records identify the right Version? | No. Their key scopes by Product + Set and each value is a boolean indexed by answer position. | A review flag can remain after the paper/key changes and cannot prove which content/key revision was approved. |
| What does a pre-change buyer use? | New purchases pin their purchase-time version/snapshot; canonical retry reuses the same purchase record. | The source suggests version-at-purchase for new data, but it does not define an explicit entitlement policy for future versions. Legacy records with no version/snapshot must not be assumed to mean the current version. Their exact old-paper mapping is unresolved. |

**Additional schema retention risk:** the current Prisma draft has `onDelete: Cascade` from Student to Order/Purchase and from Purchase/Attempt to Attempt/Result. If those relations become the persistence model, deleting a parent can erase purchase/exam history. That conflicts with the requirement to retain legacy purchases, results, attempts and snapshots; the retention/delete policy must be approved before any migration uses these cascades.

## 3. Recommended Version Contract (design only)

1. **Immutable `ExamVersion` identity:** introduce a stable `ExamVersion.id` and unique natural key `(examSetId, versionLabel)`; Product and Set remain stable catalog identities. Published versions are immutable. Corrections create a new version; never edit published child content in place.
2. **Content manifest:** each version binds ordered Part/Question identities, question type/choice schema, timing/section config and immutable exam asset identifiers. Store object version IDs and/or SHA-256 content digests. A URL/path is only a locator and cannot serve as immutable identity.
3. **Version-scoped key and rubric:** Answer Key rows reference `(examVersionId, questionId)`; scoring rows/rubric reference the same version and question. Capture response type, max/partial score, rubric algorithm/version, and canonicalized content hash. TGAT3 dynamic rules must be scoped to Product/Set/Version rather than Set alone.
4. **Review evidence:** represent review as an append-only event/revision referencing the exact exam version, question, answer/rubric revision, reviewer ID, time, and decision. Publication requires a complete approved manifest. A boolean readiness projection may be derived from these records, not used as the sole audit record.
5. **Purchase-time version pin:** each new Order Item and Purchase references the exact `examVersionId` sold, plus price/offer snapshot and entitlement policy. The current mock behavior suggests that an existing buyer keeps the purchased version, including retry attempts; make this an explicit rule. A newer publication must neither silently upgrade nor revoke old entitlements.
6. **Attempt/result pin:** when an attempt starts, store the exact `examVersionId`/content manifest and immutable key + rubric revision IDs (or content-addressed snapshots). Result stores the Attempt ID, version, scoring algorithm/rubric ID, key revision ID, answer payload reference, and final score breakdown. Regrading must be an explicit, auditable new result revision, never an overwrite.
7. **Separate learner solution publication:** solution/video/PDF publication remains a distinct `(examVersionId, solutionId, publicationState)` contract. It does not gate ability to grade unless an existing Offer explicitly promises immediate learner solution access. Answer-key readiness and learner-facing solution visibility remain separate states.
8. **Relational safety:** preserve stable IDs and use restrictive/soft-delete retention for Orders, Purchases, Attempts, Results, and version snapshots. Do not cascade a student/account deletion into paid history; anonymization should remove personal fields while retaining the purchase/exam lineage, according to an approved retention policy.

### Legacy-data contract

- Keep legacy rows and storage keys readable; do not backfill the latest/current version by assumption.
- Treat missing or ambiguous version mapping as `LEGACY_UNVERSIONED` (or equivalent unresolved state). Preserve original score, answers, ownership, entitlement, timestamps, and raw payload.
- Do not re-grade or replace a legacy score using current keys/rules. Existing paid entitlement should remain available under the currently supported legacy behavior while exact version is unresolved; define a safe policy for new attempts/retries before rollout.
- Produce a read-only reconciliation report that proposes mappings only when corroborated by immutable source artifacts, published document IDs/hashes, timestamps, and matching Product/Set. Require explicit Admin approval for every ambiguous mapping; retain the original payload and record the mapping decision.
- New writes use only explicit `ExamVersion.id` and snapshot/revision IDs. Dual-read old records during migration, but never silently rewrite their identity.

## 4. Student/Admin/Checkout/Results impact

- **Admin Catalog/Product:** maintain Product/Offer sales and price behavior; published Exam Versions become a distinct release record. Existing Forms/actions remain and gain a version selector/authoring context without removing current fields.
- **Admin Content/Answer Key/Scoring/Review:** all editors need an explicit version context; save/reopen and review/publish operate against a draft version. Published version rows become read-only; editing creates a new draft. Keep the existing workflow and permissions.
- **Student Catalog/Checkout:** display only versions/Offers currently approved by the existing central readiness rule. Checkout pins the selected version in every item. This is an additive identity change, not a change to Offer business rules.
- **Entitlement/Exam/Retry:** resolve paper, key and rubric exclusively through the Purchase's pinned version. Retry policy for existing purchases follows the same pinned release unless a separately approved entitlement policy says otherwise.
- **Results/Ranking:** preserve Result/Attempt/Purchase IDs and existing numeric scores. Display/filter by exact version; no result should be reconstructed from current catalog state. Any authorized regrade is a new auditable revision.
- **Solutions:** retain separate per-version learner publication and access timing; do not couple video publication to scoring readiness.
- **Deletion/privacy:** preserve lineage and anonymize personal details; current schema cascade behavior must be revised or explicitly superseded before migrations.

## 5. Suggested implementation batches for Phase 3 (not started)

1. **Contract and compatibility layer:** approve version-at-purchase policy; define repository interfaces and immutable version/content/key/rubric/review types. Add dual-read adapters for current mock rows without changing UI or existing data.
2. **Admin authoring and publication:** version-scoped draft editing, validation, review events, immutable publish manifest; preserve all existing Admin actions and permissions.
3. **Order and entitlement pinning:** store stable Offer/Set/Version IDs and price snapshot for new orders/purchases; retain old optional fields and legacy data; enforce the same approved readiness rule at order creation.
4. **Attempt and scoring pinning:** bind attempts to the entitlement's exact version; persist the exact key/rubric revision and content hashes; have scoring consume that pinned contract; preserve old scores and add explicit result-revision semantics for any regrade.
5. **Results, retry, refund, solutions:** carry stable references through retries/results/refunds; keep old entitlements/history; separately resolve legacy retry and solution access behavior.
6. **Legacy reconciliation and rollout:** produce read-only mapping/dry-run reports, reconcile counts and orphan references, require human approval for ambiguous mappings, then use staged/rollback-safe migrations. No production migration until contract and legacy exceptions are signed off.

## 6. Regression coverage required before/with Phase 3

- Two versions of the same Product/Set have isolated Question manifests, Answer Keys, scoring rubrics and review events.
- Publishing Version B leaves Version A's content, score, result, entitlement and attempt snapshots unchanged.
- Attempt A uses only Version A's paper/key/rubric even when Version B becomes current before submission/reload/retry.
- Mutating a draft or creating a new version does not mutate a published asset/hash or old result; reject writes to published versions.
- Missing key/rubric/review or content hash blocks publication/readiness; learner Solution publication remains an independent gate.
- Checkout captures exact selected Version ID, stable IDs and price; stale/mismatched IDs fail without order persistence.
- Legacy records lacking version/snapshot remain unchanged and are never assigned latest automatically; ambiguous mappings remain flagged and existing entitlement/history is preserved.
- Results are reproducible from the stored attempt answers plus exact key/rubric/algorithm revision; any regrade creates a linked revision without overwriting the original.
- Student/Admin projections agree on Order, Purchase, Entitlement, Attempt, Result and Version IDs; retries/refunds preserve lineage and use the approved legacy policy.
- Account anonymization retains Orders, Purchases, Attempts, Results and snapshots; deleting or closing a catalog Product/Offer does not cascade into buyer history.

## 7. Decisions required before implementation

1. Confirm that a paid entitlement permanently pins the version purchased, including retries, or select another explicit policy. Source currently supports pin-at-purchase for newly created mock records but does not define the forward policy.
2. Decide how a legacy unversioned buyer may start a **new** attempt/retry while preserving access and avoiding an invented version mapping. Existing records/scores must remain untouched.
3. Confirm immutable source strategy for exam PDFs/questions (versioned object storage, content-addressed files, or normalized question rows) and retention of old assets.
4. Define scoring contract for existing Admin rules: whether they are intended grading behavior, how partial/TGAT3 scoring works, and the algorithm/revision to pin. Current purchased grading does not consume Admin scoring-rule rows.
5. Define reviewer identity, approval evidence and who may publish a version; current review booleans do not retain those facts.
6. Approve history/privacy retention and replace/supersede cascade-delete semantics before Prisma/API migration.

**Disposition:** proceed only with approved contract and legacy policy. No source implementation, schema migration, live integration, test, build, or Phase 3 work was started in this audit.
