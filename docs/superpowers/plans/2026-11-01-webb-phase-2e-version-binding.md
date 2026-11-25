# WebB Phase 2E — Version Binding Implementation Plan

> **Execution gate (updated 2026-11-01):** CS2 Live Admin access/authentication and the Mock Admin Browser flows pass. D1 Technical Gate is complete. CS2 Live Content Publication remains **BLOCKED** because approved source exam content is absent. D2 Dynamic Domain Contract and additive Prisma migration are prepared, but D2 remains **PARTIAL** until Live Admin exam authoring no longer uses mock-backed exam/set/content state. The migration has not been applied. Use the Main Agent only. Migrations may target only a positively identified Development DB and WebB-prefixed objects; never alter WebA data/schema objects or Production/Staging.

**Goal:** Bind each new purchase, exam attempt, and result to an immutable Exam Version, its paper artifacts, Answer Key, scoring contract, and review evidence while preserving legacy history and WebB behavior.

**Architecture:** Add an immutable published Exam Version contract with version-scoped content, Answer Key, scoring, review, and artifact identities. Purchase/Entitlement pin the exact release; Attempt/Retry retain that release and its scoring revision. Keep legacy records readable as `legacy-unknown` until evidence explicitly maps them; do not infer that a missing version means the latest version. Preserve Catalog Readiness V1 and keep learner solution publication independent.

**Tech Stack:** Existing TypeScript/React WebB domain, browser Mock Adapter/localStorage, current WebB test runner, Prisma and the application's existing shared backend login. Prisma/API work is authorized by the updated execution directive below, subject to the CS2 gate and database safety rules.

**Spec:** `docs/sdlc/03-development/WEBB_VERSION_BINDING_AUDIT.md` and approved Version Contract V1.

## Global Constraints

- WebB only; do not modify WebA.
- Preserve every Student/Admin feature, route, action, permission, filter, modal, validation, and existing purchase/exam behavior.
- Keep every legacy Order, Entitlement, Attempt, Result, score, and snapshot; do not guess a version for missing/ambiguous records.
- Do not change approved Catalog/Offer Readiness V1 rules; versioned-data requirements may add a fail-closed readiness reason only after rollout behavior is approved.
- Change Set 1 may add Domain Types, additive compatibility helpers, targeted tests, and only the consumer changes required for TypeScript compatibility. It must not change runtime behavior, Legacy permissions/retry/start behavior, Checkout/Payment/Entitlement operations, Publication rules, or scoring.
- Change Set 1 must not alter the TGAT3 formula, score calculation, or historical results.
- Do not connect a production/staging database, run destructive migration operations, deploy, or enable a Payment Gateway. Development Prisma/API work is authorized only after the relevant verification gate; a migration may run only after the target is confirmed to be isolated Development and the exact DDL is reviewed.
- WebA's completed database work is out of scope. WebB shares the same PostgreSQL database/login system, but every WebB-owned table, index, and constraint must use the `webb_` naming prefix. Do not rename, modify, or migrate WebA tables or shared authentication tables.
- Reuse the existing backend login/session identity. Do not create a second WebB login system or rename the shared `User`/authentication tables. Store WebB-specific roles/permissions in WebB-owned `webb_` tables or existing WebB configuration, and enforce authorization server-side.
- If existing WebB tables use unprefixed names, inspect current schema/data first and preserve them through a WebB-only, reversible compatibility migration; do not assume they are empty or rename them without data-preserving DDL.
- Never expose Answer Keys or scoring secrets through a future Student API response.
- Use one Main Agent; no automatic subagent or parallel workflow.

## Proposed Contract V1

```ts
type VersionBindingStatus = "bound" | "legacy-unknown" | "mismatch";

type ExamArtifactRef = {
  id: string;
  partId: string;
  objectKey: string;
  objectVersion: string;
  sha256: string;
};

type ExamVersionManifest = {
  schemaVersion: 1;
  examVersionId: string;
  examSetId: string;
  versionLabel: string;
  status: "draft" | "review" | "published" | "retired";
  artifacts: ExamArtifactRef[];
  questionMap: Array<{ partId: string; questionId: string; ordinal: number }>;
  answerKeyRevisionId: string;
  scoringRevisionId: string;
  reviewManifestId: string;
  manifestHash: string;
  publishedAt?: string;
};

type ExamVersionSnapshot = {
  schemaVersion: 2;
  snapshotId: string;
  examVersionId: string;
  productId: string;
  offerId: string;
  examSetId: string;
  catalogSetId: string;
  manifestHash: string;
  answerKeyRevisionId: string;
  scoringRevisionId: string;
  reviewManifestId: string;
  capturedAt: string;
};

type LegacyVersionUnknownReason = "missing-version-id" | "missing-exam-set-id" | "missing-manifest-hash" | "missing-revision-reference" | "legacy-label-only" | "legacy-snapshot-v1" | "invalid-binding";

type VersionBinding =
  | { status: "bound"; examVersionId: string; examSetId: string; manifestHash: string; answerKeyRevisionId: string; scoringRevisionId: string; reviewManifestId: string }
  | { status: "legacy-unknown"; reason: LegacyVersionUnknownReason; legacyVersionLabel?: string }
  | { status: "mismatch"; fields: Array<"examVersionId" | "examSetId" | "manifestHash" | "answerKeyRevisionId" | "scoringRevisionId" | "reviewManifestId"> };

type VersionBindingComparison =
  | { status: "match"; binding: VersionBinding & { status: "bound" } }
  | { status: "mismatch"; fields: Array<"examVersionId" | "examSetId" | "manifestHash" | "answerKeyRevisionId" | "scoringRevisionId" | "reviewManifestId"> }
  | { status: "legacy-unknown"; reason: VersionBinding & { status: "legacy-unknown" }["reason"] };
```

Required relationships:

- `ExamSet` has many immutable `ExamVersion`s; only a published version can be selected for a new Order Item.
- `ExamVersion` owns its ordered Part/question map, immutable exam artifact references, and exact Answer Key, scoring, and review manifest revisions. Stable `examVersionId` plus SHA-256 `manifestHash` identifies the release; published manifests cannot be overwritten.
- `OrderItem.examVersionId` pins the exact version sold; `Purchase.examVersionId` and `Purchase.versionSnapshotId` carry the entitlement forward. Add explicit OrderItem identity rather than relying on array position for new records.
- `Attempt.purchaseId` and `Attempt.examVersionId` must agree. At start, capture immutable manifest/key/scoring revision IDs; retry uses the same Purchase version and Scoring Revision unless an explicitly approved new transaction changes them.
- `Result.attemptId` is unique; result records the exact version, key/rubric revision IDs, algorithm version and score breakdown. Existing result rows remain unchanged; a regrade is a new linked revision.
- `LearnerSolutionPublication` references the same Exam Version independently from Answer Key readiness and scoring.
- Parent deletion must be restrictive/soft-delete for Order, Purchase, Attempt, Result, and version history. Anonymization preserves lineage.

For the Mock Adapter, maintain private grading data in the mock boundary and pin revision IDs/hashes in the attempt snapshot. A future API must resolve those references server-side and must not return the Answer Key to Student clients.

## Review Focus

1. **A missing version on legacy purchase/result:** preserve as `legacy-unknown` with a reason; never choose the currently published release or change Legacy start/retry behavior in Change Set 1.
2. **A retry after a newer version publishes:** later runtime binding resolves paper and grading revisions from the existing Purchase, not current Catalog state; Change Set 1 tests the comparison helper only.
3. **An asset replaced at the same URL:** later publication rejects hash/object-version mismatch; Change Set 1 validates manifest shape and hash format only.
4. **Answer Key or Scoring Revision mismatch:** return mismatch with field names; never substitute a same-version or latest revision.
5. **Offer Readiness V1 consuming legacy versionless Admin data:** preserve the approved predicate and do not reinterpret old rows as version-bound.

---

## Change Set 0 — Contract Review (completed)

**Files:** This plan only. No source or schema file.

- [x] Record the proposed Contract V1, source conflicts, regression coverage, staged changes, and rollback plan.
- [x] Receive approval in principle for Contract V1 and authorization limited to Change Set 1.

**Rollback:** No code or data is changed. Reject or revise this plan without touching existing work.

## Change Set 1 — Additive Domain Types and Legacy Resolver

**Files:**

- Create: `src/components/webb/student/exam-version-contract.ts`
- Test: `tests/webb/exam-version-contract.test.mjs`

**Interfaces:**

- `parseExamVersionManifest(value: unknown): ExamVersionManifest | null` validates stable IDs, unique question IDs/Part ordinals, status metadata, revision refs and SHA-256 shape; it returns a detached, frozen value and does not resolve database existence or recompute hashes.
- `resolveVersionBinding(record: unknown): VersionBinding` accepts complete explicit references or a complete schemaVersion 2 snapshot. `bound` means the supplied IDs/revisions/hash are structurally complete; it does not claim repository existence or publication was verified. It returns `legacy-unknown` with a reason for legacy labels/snapshots, missing fields, or malformed values. It never reads current Product Version or performs I/O.
- `compareVersionBinding(expected: BoundVersionBinding, record: unknown): VersionBindingComparison` compares Version, Set, manifest hash, Answer Key, Scoring and Review revision identities; any difference returns `mismatch` with field names.
- Leave `exam-version-snapshot.ts` and its schemaVersion 1 validator unchanged. A v1 snapshot remains readable by the existing validator but resolves as `legacy-unknown` through the new helper.
- Do not add a runtime consumer call site. No Order, Entitlement, Attempt, Retry, Result, or Readiness operation may call the resolver in Change Set 1.

- [x] Add targeted tests for complete known binding; version-label-only and v1-snapshot unknown reasons; missing Version/Set/hash/revision reasons; Version ID/Set/hash mismatch; and Answer Key/Scoring/Review revision mismatch.
- [x] Run the new test before implementation and confirm the missing module causes the expected RED.
- [x] Implement only the types, pure parsers/resolver/comparison helpers; preserve all v1 readers/writers and runtime call paths.
- [x] Re-run targeted contract and existing exam command/state tests: **17/17 PASS**. Existing exam command/state tests passed before implementation: **9/9 PASS**.
- [x] TypeScript: `rtk npx tsc --noEmit --incremental false --pretty false` PASS; `rtk git diff --check` PASS.
- [x] Confirm tests do not invoke Checkout, mutate Mock storage, change scores, or require edits to Prisma/consumers.

**Verification note:** Node emitted its existing Experimental Type Stripping and typeless-package ESM warnings; all targeted assertions passed. The schemaVersion 1 snapshot source/validator was not modified. No Browser flow was required because there are no runtime consumer changes.

**Rollback:** Remove only the additive Domain Contract exports and targeted tests. No stored data is read/written/migrated; schemaVersion 1 remains readable and runtime behavior remains unchanged.

## Change Set 2 — Version-Scoped Mock Authoring and Publication

**Initial status (2026-11-01, historical):** partially implemented; publication wiring was then blocked. The later source and runtime checkpoints below supersede this state.

- Extended the existing `exam-version-contract.ts` with a pure publication preflight that checks Required Part artifacts/questions, Answer Key/Scoring/Review revision IDs and question coverage, published-version immutability, and SHA-256 of supplied artifact source bytes. It reuses `parseExamVersionManifest`; no second contract was created.
- Tightened manifest parsing to project only contract fields into detached, frozen artifact/question rows. Unknown nested input properties are not retained.
- Added focused tests for complete and incomplete references, revision mismatches, source-file hash mismatch/missing source, immutable published status, and detached nested data.
- Existing Admin upload records contain filename/size/status only; current Answer Key, Scoring, Review and TGAT3 storage keys are not bound to an explicit `examVersionId`. They cannot safely author a complete version manifest without migration/reconciliation or a new version-scoped Admin authoring path.
- Existing Admin publication toggle remains unchanged. It does not call the new preflight, so legacy publication states, permissions, offers, scoring and learner behavior remain unchanged.
- **Blocking evidence:** the contract currently checks `manifestHash` shape only and defines no canonical manifest serialization/hash procedure. The Admin mock does not retain the original PDF bytes or immutable object key/version. The new validator therefore returns `manifest-hash-unverified` and cannot mark a manifest publishable; a well-shaped SHA-256 string is never treated as proof.
- Change Set 2 remains incomplete until the manifest hash contract and immutable artifact source/identity lifecycle are approved and the Admin flow can supply version-scoped key/scoring/review records. No approver or publication permission was changed.
- Verification: focused contract + publication preflight tests **15/15 PASS**; TypeScript **PASS**; `git diff --check` **PASS**. Browser/Build **NOT TESTED** because no runtime UI was wired or changed.

**CS2 Mock Runtime checkpoint (2026-11-01):** The following Draft/Review/Publish and artifact flows passed in the Mock Admin Browser. This does not verify the database-backed Live Admin Runtime described in later checkpoints; CS2 remains open until that gate passes.

- `exam-version-store.ts` now persists stable Draft IDs, edits, history and revisions; published records reject in-place edits. Draft identity and malformed persisted rows fail closed. Version-scoped Answer Key, Scoring, TGAT3 dynamic rules and explicit Review Evidence are stored with revision references and a Content Hash bound into the Manifest Hash.
- `AdminExamVersionPanel.tsx` is connected to the existing Admin content screen. It provides Draft creation/opening by `version` URL query, reload, label/content edits, history, review and revision controls while retaining the prior forms. The existing file Publish buttons now call the Version publication path; missing or legacy-only evidence is rejected with a visible reason.
- Publication reads each artifact through `IndexedDbExamArtifactStorage.read`, checks SHA-256 and the existing validator, verifies current Required Parts, and only then stores the Published Manifest. It does not change Checkout, scoring or existing Orders/Attempts/Results.
- `WEBB-CJSON-1` has an independently fixed canonical byte/hash vector. PDF upload checks `%PDF-` bytes before storing. A failed metadata write leaves only an unreferenced content-addressed Blob and reports failure; it does not publish the item.
- Verification: `scripts/test-webb.sh` **PASS** (including 43/43 domain-integration cases), TypeScript **PASS**, production build **PASS**, `git diff --check` **PASS** at the source checkpoint. A later focused Playwright/Chrome run passed Draft→Review→Publish, IndexedDB PDF readback/reload/SHA-256, and Published immutability/revision; see `WEBB_CS2_BROWSER_RUNTIME_EVIDENCE.md`. The earlier missing in-app Browser was bypassed using the user-provided Local Playwright environment; no project dependency or Browser config changed. Version Store writes use the existing Web Lock boundary; a concurrent Draft creation regression proves both records persist.
- Remaining Live boundary: Admin Version API and Publish require the shared Staff session plus an active WebB Admin membership with the relevant permission. Reviewer identity is persisted from the authenticated server actor. Do not interpret the isolated Mock Browser flow as proof of Live authorization.
- Remaining CS2 risk: Live Admin Browser persistence, permission interaction, and compatibility with existing data need runtime proof before CS2 can be called COMPLETE.
- A targeted adapter test now exercises Put → Read through a new adapter instance, duplicate content identity, and tamper rejection with an in-memory IDBFactory simulation. It verifies adapter logic; it is **not** Browser IndexedDB evidence.

**Canonicalization V1:** `WEBB-CJSON-1` recursively sorts object keys by JavaScript UTF-16 string order, preserves array order, serializes JSON primitives with `JSON.stringify`, rejects non-finite numbers and unsupported values, and encodes the resulting string as UTF-8. The manifest's own `manifestHash` field is excluded. SHA-256 is computed over those bytes. The fixed vector `{ b: 1, manifestHash: "excluded", a: "x" }` yields `{"a":"x","b":1}` and `cdab067e9f3beb32d1252cfd63e492592fecbf591b0d08cadb24bb17f3864246`. This is a WebB algorithm, not an RFC 8785 claim.

**Files:**

- Modify: `src/components/webb/admin/useAdminExamContent.ts`
- Modify: `src/components/webb/admin/catalog-store.ts`
- Modify: `src/components/webb/admin/admin-mutations.ts`
- Modify: `src/components/webb/mock-publication.ts`
- Modify: `src/components/webb/webb-admin-mock-store.ts`
- Focused tests: `tests/webb/exam-version-contract.test.mjs`, `tests/webb/admin-exam-version-authoring.test.mjs`

**Interfaces:**

- Read/write draft Answer Key, scoring, review, and TGAT3 rule records under explicit `examVersionId` keys.
- `publishExamVersion(examSetId, draftVersionId)` validates that every Part, artifact, key, scoring row, and review revision has matching IDs and hashes before creating an immutable published manifest.

Admin Scoring Rules must become immutable, version-scoped revision data used by the approved scoring contract in this later Change Set. Do not change the current purchased scoring engine or TGAT3 formula in Change Set 1.

- [x] Test incomplete/mismatched Required Parts, review, key, scoring, and artifact hash conditions with traceable reasons (the manifest hash remains explicitly blocked).
- [x] Preserve existing Forms, actions, permissions, validation, v1 Product/Set readers, and the existing publication toggle; no runtime wiring changed.
- [x] Test that published manifests are rejected by the new preflight and that parsing detaches nested input.
- [x] Run focused tests and TypeScript; no Browser/Build run because no runtime consumer changed.
- [ ] Test Admin create/edit/reopen flows with two versions of the same Product/Set; blocked until version-scoped Admin records and authoring UI exist.
- [ ] Verify a canonical manifest hash and immutable PDF object identity; blocked until contract and source artifact lifecycle are defined.
- [ ] Wire a new versioned Admin publication flow only after the above gates and approver/permission rules are confirmed.

**Rollback:** Disable the new publishing path and return Admin reads to v1 projections; keep additive versioned rows untouched. No published row is rewritten or deleted.

## Change Set 3 — Immutable Exam Artifact Manifest

**Files:**

- Modify: `src/components/webb/exam-documents.ts`
- Modify: versioned Admin content/publication modules from Change Set 2
- Test: focused artifact/version contract tests

- [ ] Test that every required Part resolves to an immutable artifact identity and non-empty SHA-256; a URL alone is rejected.
- [ ] Test that replacing bytes at the same path creates a distinct artifact identity and cannot change a published manifest.
- [ ] Record per-Part artifact identity, object version, hash, question count/order, timing and section config in the immutable manifest.
- [ ] Preserve current PDF viewer URLs as locators while resolving the exact pinned artifact for old/new attempts.
- [ ] Run focused tests and TypeScript; verify all existing exam and solution routes remain represented.

**Rollback:** Keep old static plan behavior behind the compatibility reader; retain immutable artifact records and never overwrite an existing published artifact.

## Change Set 4 — Order, Entitlement, and Central Readiness Binding

**Files:**

- Modify: `src/components/webb/student/catalog-readiness.ts`
- Modify: `src/components/webb/demo-store.ts`
- Modify: `src/components/webb/WebBSubjectPurchaseFlow.tsx`
- Modify: `src/components/webb/WebBCheckout.tsx`
- Test: `tests/webb/catalog-readiness.test.mjs`, `tests/webb/domain-integration.cjs`

**Interfaces:**

- Extend new Order Items/Purchases additively with `orderItemId`, `examVersionId`, and `versionSnapshotId` while retaining the display `version` string and optional legacy fields.
- `resolvePurchasableExamVersion(productId, offerId, examSetId)` returns the exact published version or a reasoned not-ready result; it does not map a versionless legacy row.

- [ ] Keep the existing Readiness V1 sale rules intact and test all current Offer/Required Part cases before adding version binding.
- [ ] Test that new checkout pins only an explicitly selected published version and rejects stale or mismatched Product/Offer/Set/version IDs before persistence.
- [ ] Test an already-paid version-A entitlement remains version A when B is published; new purchases select B only when Admin publishes it.
- [ ] Test versionless existing purchases remain `legacy-unknown`, retain identity/history and are not rewritten.
- [ ] Test that a V1 legacy Admin key/rubric does not silently become V2-ready; document the explicit Admin confirmation path and user-facing not-ready reason.
- [ ] Run targeted Catalog, Checkout, order-idempotency, payment-state, and entitlement regression suites plus TypeScript.

**Behavior gate:** A strict V2 readiness cutover can make an Offer unavailable until current Admin content is explicitly bound to a version. Do not enable that cutover until current Offers and existing buyers are reconciled and the user approves the visible behavior. Do not change Product/Offer business rules themselves.

**Rollback:** Feature-flag the V2 resolver for new orders. On rollback, keep V2 IDs/snapshots on stored records and return new-order decisions to the approved V1 resolver only if doing so does not allow a version mismatch. Existing V2 orders/entitlements remain pinned and readable.

## Change Set 5 — Attempt, Scoring, Result, Retry, and Solution References

**Files:**

- Modify: `src/components/webb/student/exam-commands.ts`
- Modify: `src/components/webb/student/mock-exam-state.ts`
- Modify: `src/components/webb/WebBExam.tsx`
- Modify: `src/components/webb/demo-store.ts`
- Modify: `src/components/webb/student/StudentResults.tsx`, `Ranking.tsx`, and `StudentSolutions.tsx` only where their current projections need the new references
- Test: focused WebB exam lifecycle/domain tests

- [ ] Test Attempt start/resume/submit reads only the Purchase's exact manifest, Answer Key revision, scoring revision, and algorithm version.
- [ ] Test retry after publication of B still creates an attempt against the existing Purchase's version A.
- [ ] Test changing key/rubric after submission cannot mutate the old numeric score, score breakdown, or result snapshot.
- [ ] Test any approved regrade creates a linked Result revision and leaves the original Result untouched.
- [ ] Test legacy attempts without version/snapshot keep their saved answers and scores and are never auto-regraded.
- [ ] Test solution publication remains separately version-scoped and does not gate answer-key readiness unless an existing Offer explicitly requires immediate solution access.
- [ ] Run targeted exam/retry/result/refund/solution regression suites and TypeScript; inspect existing Student/Admin actions and permissions for parity.

**Rollback:** Preserve original result/attempt records. Roll back only version resolution for newly started attempts behind the feature flag; do not remove references already written.

## Change Set 6 — Prisma/API Persistence (authorized Development scope; after CS2 gate)

**Files:**

- `prisma/schema.prisma`, repository interfaces/adapters, and additive migration files. WebB tables/indexes/constraints use the `webb_` prefix; shared login tables remain owned by the existing application.

- [ ] Add version/artifact/key/rubric/review entities and nullable version FKs; add unique constraints and indexes without rewriting old IDs.
- [ ] Change history relations to Restrict/soft-delete/anonymize semantics; do not cascade-delete Order, Purchase, Attempt, Result, or snapshots.
- [ ] Produce a read-only legacy reconciliation and migration dry run; leave uncertain records `legacy-unknown`.
- [ ] Verify rollback uses additive-only schema (retain new columns/tables and roll back application routing; no destructive down migration).
- [ ] Before any migration, verify the connection target is an isolated Development database, review generated DDL, confirm all changed objects are WebB-prefixed, and establish backup/rollback. Do not apply to Production/Staging or alter WebA/shared-auth tables.
- [ ] Reuse the existing backend session/login and enforce WebB resource/role permissions on the server without changing WebA login behavior.

**Execution status:** Authorized by the user's updated directive. CS2 passed its gate on 2026-11-01. Do not run a database migration until the Development target is explicitly identified as safe.

## Regression Coverage / Acceptance

- Version A and B of one Product/Set have isolated manifests, artifacts, key, scoring, and review records.
- Version B publication never mutates A purchases, entitlements, attempts, results, scores, artifacts, retries, or snapshots.
- New order captures exact Offer/Set/Version identities; stale or mismatched values fail before persistence.
- Missing or ambiguous legacy version stays unknown; no fallback to latest and no forced regrade.
- Admin edits to published content create a new draft; published content remains immutable and auditable.
- Readiness V1 rules and all Offer/Part cases remain stable; strict version-binding readiness requires an approved cutover and reasoned UI state.
- Student/Admin projections agree on stable IDs; all existing routes, permissions, actions, and Mock Payment states remain available.
- Student API never receives Answer Key/scoring secret fields.
- Student anonymization and Offer/Product closure preserve paid history and all version references.
- Required verification per code change: focused regression tests, `./scripts/test-webb.sh`, TypeScript, and Production Build if affected. Browser verification covers only touched Student/Admin flows. Do not repeat unrelated repository audits.

## Decisions Required Before Change Set 2+

1. Decide how a Legacy buyer without a Version may start another attempt/retry; preserve existing behavior and do not assign a Version until this policy is approved.
2. Choose the immutable PDF strategy (versioned object storage, content-addressed artifacts, or normalized question rows) and retention period.
3. Confirm whether Admin Scoring Rules are the intended purchased grading contract and specify partial/TGAT3 scoring plus algorithm version; Change Set 1 leaves the current scoring engine unchanged.
4. Define reviewer identity/approval roles and whether Version publication requires one or multiple reviewers.
5. Approve the V2 readiness cutover behavior for currently purchasable Offers that have only legacy Product/Set-scoped content.
6. Approve non-cascading history retention and privacy/anonymization policy for schema/API phase.

## Execution checkpoint — 2026-11-01

- Implemented WebB student account persistence in `WebbStudentAccount`, separate from shared staff `User`; applied migration `202611010004_webb_student_accounts` to the local Development database. Migration status is up to date.
- Added Live Student register/login/session/logout API, signed WebB HttpOnly cookie sessions, password hashing, sanitized session profile, and same-origin mutation checks. Mock mode stays enabled by default and retains the existing browser session behavior.
- Added shared staff session status and first-admin bootstrap. Bootstrap requires shared `SUPERADMIN`, an empty active WebB membership set, and a transaction advisory lock. Server permission checks now accept the existing role permission matrix while preserving exact-string grants.
- Evidence: `scripts/test-webb.sh` (103 pass, 1 skipped); TypeScript, Prisma validate, Production Build with WebB Live flag; PostgreSQL guard + StudentAccount insert/read tests pass in rollback transactions; Playwright register/session/logout/login/session/logout pass at `/tmp/webb-browser-e2e/live-student-auth.json`.
- WebB Student API identity foundation is verified. Catalog, orders/payment, entitlements, attempts/scoring/results/solutions/retry/refund, Admin Version Authoring persistence, and full Student/Admin data-source integration remain pending. Next: implement server-side Catalog Readiness over pinned versions, then transaction-safe Checkout/Payment/Entitlement; keep legacy unknown bindings unchanged.
- The shared `DATABASE_URL` target was verified as local `studyunith_gatpat_a_next`; no WebA table changes were made by migration `004`. The DB was reached only with approved elevated local Development access.

## Execution checkpoint — Live Catalog / Checkout / Exam API

- Applied additive migration `202611010005_webb_offer_pay_price` (`webb_offers.payPrice` nullable) to `studyunith_gatpat_a_next`.
- Implemented DB-backed Catalog readiness using Product/Offer/Set/pinned Version, canonical manifest verification, bound key/scoring/review references, and PDF byte readback. Global sale control fails closed when `WEBB_GLOBAL_SALES_OPEN` is absent/false. Current DB has no WebB catalog rows, so no Offer is purchasable yet.
- Implemented Student-owned orders, server-priced checkout with readiness recheck in a serializable transaction, four-state Development payment simulator with idempotent version-pinned Entitlement creation, Entitlement reads, known-Version Attempt start, pinned revision scoring with existing TGAT3 engine, immutable Result snapshots, and Student Result reads.
- Live API helper throws on server errors instead of converting them to mock success; Mock mode continues existing behavior.
- Evidence: WebB test script 106 pass / 2 skip, TypeScript PASS, Live Production Build PASS, PostgreSQL tests PASS in rollback transactions, Browser API smoke PASS at `/tmp/webb-browser-e2e/live-webb-api-smoke.json`, migration status up to date after deployment.
- Remaining work: persist and connect Admin Product/Offer/Set and Version Authoring, implement remaining admin/student APIs (approvals, users, attempts, refund, solutions), connect Student/Admin screens to repository adapters, and run a populated-version end-to-end purchase-to-result journey. Keep CS2/Phase 3 status PARTIAL until that path passes.

## Execution checkpoint — WebB Admin Catalog Persistence (2026-11-01)

- Added Live Admin Product/Offer/Set API and wired the existing Admin Product screen for database-backed load, create of supported WebB offer types, and update. Server authorization uses the existing `exams.view/add/edit` permission matrix; writes are same-origin and Serializable.
- Added `WebbProduct.isTrial` and `WebbExamSet.legacyVersionLabel`; additive migration `202611010006_webb_catalog_admin_fields` applied to local `studyunith_gatpat_a_next`, changing only `webb_products` and `webb_exam_sets`.
- New catalog rows start unpublished and `legacy-unknown`; no labels or latest Version are auto-bound. Trial items are kept out of paid Catalog. Existing Mock catalog handling remains active only in Mock mode.
- Verification: 36/36 targeted tests, local Postgres rollback integration 1/1, TypeScript, Prisma validation/generation, Live Production Build, and `git diff --check` PASS. Browser Admin CRUD NOT TESTED.
- Next dependency: persist and bind Version Authoring/Publication to these database IDs, then verify populated Catalog/Checkout through Student runtime. Overall status remains PARTIAL.

## Execution checkpoint — WebB Admin Exam Version Persistence (2026-11-01)

- Added database-backed Exam Version GET/POST/PATCH for stable Drafts, Draft edits, revision ancestry, version-scoped Questions, Answer Key and Scoring revisions, Review Evidence, and Artifact references. Live client calls use the existing Version Store and Admin panel; Mock mode remains unchanged.
- Revision creation now copies the Published parent's Question snapshots, immutable Artifact references, Answer Key, Scoring and TGAT3 dynamic rules into new Version-scoped rows, remaps Question IDs, computes new content hashes, and leaves the parent unchanged.
- Added Publish API that checks WebB `exam.publish` authorization, Manifest SHA-256, exact Version/Revision references, required parts from persisted Offer bindings, Question snapshots, complete Answer Key/Scoring rows, current Review evidence, TGAT3 dynamic rules, stored Artifact references, PDF bytes and SHA-256. It uses a compare-and-set Serializable transaction and only changes the Draft Version; it does not bind offers or change sale status.
- Fixed Catalog readiness to recognize version-bound Review evidence by its manifest/content hash rather than assuming the Review row ID equals the manifest ID.
- Applied additive migration `202611010007_webb_exam_version_history` to Development DB `studyunith_gatpat_a_next`; it adds only the WebB self-revision FK/index and `dynamicRules` column.
- Verification: `scripts/test-webb.sh` **PASS** (120 contract/API/schema tests: 117 pass / 3 skipped; core 8/8; domain integration 43/43); TypeScript **PASS**; Live-mode Production Build **PASS** in isolated `/tmp` build directory; Prisma schema/generation **PASS**; migration applied and status confirmed; `git diff --check` **PASS**.
- Browser: three Mock Admin flows **PASS** on the current run. Live Admin CRUD/Publish is **NOT TESTED**: read-only DB check found 0 active WebB Admin memberships, and available Staff Demo credentials remained on sign-in. Unauthenticated Live Admin Session/Version API requests both returned **401**. No bootstrap or permission grant was performed. Evidence: `docs/sdlc/03-development/WEBB_CS2_BROWSER_RUNTIME_EVIDENCE.md` and `/tmp/webb-browser-e2e/cs2-live-admin-access.json`.
- **Gate: PARTIAL.** Live Admin CRUD/Publication through Browser remains the CS2 runtime gate. Do not start CS3 until an authorized shared Staff Super Admin session is available to complete that flow.

## Execution checkpoint — Live Shared Login and API Browser Gate (2026-11-01)

- Provisioned the requested Development identity in shared `User` with base role `USER`; WebB Super Admin permission is confined to `webb_admin_roles` and `webb_admin_memberships`. No WebA `SiteMembership` or WebA business row was created.
- Extended Shared Auth to accept active WebB-only memberships without granting GATPAT roles. Live WebB Demo credentials use NextAuth in Live mode, and successful WebB callbacks remain in WebB. WebA callback routing is unchanged.
- Fixed WebB same-origin validation to compare the browser Origin with the incoming Host and request protocol. Live Browser mutation validation now passes at both `localhost:3013` and `127.0.0.1:3013`; nonexistent Product/Set IDs are rejected with 409. Guests receive 401.
- Live Auth/Session/Catalog APIs **PASS**. Targeted Auth/Origin tests **8/8 PASS**, TypeScript **PASS**, Live-mode Production Build **PASS**, `git diff --check` **PASS**. Evidence: `docs/sdlc/03-development/WEBB_CS2_BROWSER_RUNTIME_EVIDENCE.md` and `/tmp/webb-browser-e2e/live-auth-api-evidence.json`.
- Live Version Authoring/Publication remains **BLOCKED** by absent source content: all 21 WebB tables exist, but Product, Exam Set, Version, Question, Answer Key, Scoring, Review, and Artifact tables contain zero rows. No sample content was added. **CS2 remains PARTIAL; do not start CS3** until real catalog and exam content exist and the Live Draft → Review → Publish, Revision, and artifact flows pass.

## Execution checkpoint — Dynamic Exam D1: Set / Part / PDF Binding Safety (2026-11-01)

- **Implemented:** selected Exam Set is passed by its actual name, stable Set ID, Product ID, selected Draft Version ID, and explicit Part mapping before PDF storage. Unknown sets, mismatched Product/Set/Version IDs, Published Versions, and unmapped Parts fail with a Thai validation reason before the storage adapter is called. Mock IndexedDB and Live upload share this validation boundary.
- **Legacy:** the confirmed Product `:A` mapping continues to use its existing TGAT Parts and source set `04`. New mapped Sets can select an existing supported Part, but receive no Set A PDF alias, question count, duration, or generated question references. Counts/Answer slots require authored records; PDF upload does not create them.
- **Files:** `src/components/webb/exam-documents.ts`, `src/components/webb/admin/admin-domain-types.ts`, `src/components/webb/admin/useAdminExamContent.ts`, `src/components/webb/admin/admin-mutations.ts`, `src/components/webb/WebBAdminDemo.tsx`, `src/components/webb/WebBAdminContentScreen.tsx`, `src/components/webb/admin/AdminExamVersionPanel.tsx`, and `tests/webb/exam-document-binding.test.mjs`.
- **Verification:** binding tests **9/9 PASS**; WebB test runner **134 PASS / 3 SKIP** plus core tests **8/8** and domain integration **43/43**; full TypeScript `tsc --noEmit --incremental false` **PASS**; Graphify refreshed. Browser Admin upload is **NOT TESTED**; Development DB currently has no catalog/content rows. No Prisma/schema/migration or DB writes were made.
- **D1 Gate: PARTIAL.** Automated binding and no-partial-write conditions pass; Browser runtime against a populated Admin Set is not verified. Do not start D2 in this checkpoint.

## Execution checkpoint — D1 Technical Gate and D2 Dynamic Contract (2026-11-01)

- **D1 Browser Safety:** PASS in isolated Mock Development Runtime using `/tmp/webb-browser-e2e/d1-browser-safety.json`. Assertions passed for legacy TGAT Set A PDF mapping, rejection of new PDF binding to Published Version, unknown Set rejection without Metadata/Artifact writes, and Thai Admin validation error. The Unknown Set is a synthetic isolated test case only; no Live Catalog or database was seeded. Combined with the existing mismatch/no-write unit coverage, D1 Technical Gate is **COMPLETE**. CS2 Live Content Gate remains **BLOCKED/PENDING APPROVED CONTENT**.
- **D2 Contract:** Added generic stable Part definitions and immutable Version Part snapshots with `pdf` and `structured` modes. Required Part, Set ownership, ordinal, artifact and question references are validated centrally. PDF mode can have no generated Questions; structured Parts require authored Question references. Legacy manifests without Part snapshots retain their existing parsing/hash shape.
- **D2 persistence preparation:** Added WebB-only `WebbExamPart` and `WebbExamVersionPart` models, nullable Question/Artifact Part bindings, and additive migration `202611010008_webb_dynamic_exam_parts`. Existing TGAT Set A data remains untouched; no backfill, fixture seed, or migration apply was performed.
- **D2 boundary finding:** Live Admin still initializes some exam/set/content state through `useAdminMockData` in `WebBAdminDemo.tsx` and `useAdminExamContent.ts`. Dynamic types/schema do not make this runtime Live-safe. Replacing it safely depends on Live repositories/API for those entities; do not silently return empty/mocked data or alter visible Admin workflows as a shortcut.
- **Verification:** Contract tests **11/11 PASS**, Prisma namespace/schema tests **17/17 PASS**, Prisma schema validate **PASS**, TypeScript **PASS**, `scripts/test-webb.sh` **PASS**. Browser evidence was not used to claim Live Publication. D2 is **PARTIAL** until Live exam authoring has a real data adapter or an explicit fail-closed state that preserves Admin actions.
- **Next:** Continue D2 Live data-boundary integration using existing Live Admin APIs/repositories; review the additive migration and verify Development DB target before any apply. Keep CS2 Live Content Gate separate and blocked until approved source package exists.

### Remaining work — dependency order

1. **D1 Technical Gate: COMPLETE.** Local Browser verified legacy Set A, Published Version rejection, Unknown Set rejection/no-write, and Admin error feedback. Live Content remains a separate blocked gate until approved material exists.
2. **D2 Dynamic domain/persistence: PARTIAL.** Generic Part IDs, ordered immutable Version Part snapshots, Content Mode, binding validation, and additive WebB migration preparation are complete. Live Admin still has mock-backed exam/set/content state; resolve this before considering D2 complete. Migration is not applied; preserve `legacy-unknown`.
3. **D3 Admin authoring/import/publication:** CRUD dynamic Parts and real Questions; bind Answer Key, Scoring Revision, Review, and immutable PDF artifacts to a Version; import only approved source content; validate Manifest and publication.
4. **D4 Student runtime:** load the published Version/Parts/Questions, pin Offer/Entitlement/Attempt/Result snapshots, and preserve Mock Payment statuses plus solution visibility rules.
5. **D5 verification:** targeted regressions, safe Development migration/readback, Admin and Student Browser journeys, route/history checks, and Feature Parity review. Only then close Dynamic Exam work and proceed with remaining Phase 3 API/database gaps.

## D2 Live Persistence checkpoint — 2026-11-01 (supersedes earlier D2 status above)

- **D2 Technical: PARTIAL.** Live Admin now reads/writes Product/Offer/Exam Set through the catalog API, and Dynamic Part CRUD/order plus Exam Version Part snapshots persist through WebB APIs/Prisma. Migration `202611010008_webb_dynamic_exam_parts` was applied only after confirming the isolated Development target; PostgreSQL persistence/readback ran in a transaction and rolled back its test rows. No exam questions or other fixture content was retained.
- **Mock boundary:** Live Admin Exam Set/Section Settings, Answer Key, Scoring, Review and TGAT3 rule hooks now start empty and do not read/write Mock Storage. Pending uploaded-document metadata is ephemeral in Live mode; bytes remain in artifact storage. The Live content screen explicitly states that Question/Key/Scoring/Review APIs are not ready. TGAT preset plans are not used in Live mode. Reviewers are not drawn from mock Admin fixtures, so Live Review cannot be fabricated.
- **Verification:** focused Live no-mock, Admin Part API and Version API tests **8/8 PASS**; TypeScript **PASS**; `git diff --check` previously ran in the same verification command but command stopped at a TypeScript failure. After correcting the missing `sourceSet` field, TypeScript and `git diff --check` **PASS**. DB rollback integration was **1/1 PASS** earlier in this checkpoint. Direct Node invocation of tests importing `.ts` failed because Node 22.14 does not load TypeScript directly; those were not counted as failures of the code. Current Browser verification of the changed empty Live content screen is **NOT TESTED**: the reachable 3003 runtime could not be safely established as Live mode, and 3013 was unavailable.
- **Remaining D2 gap:** Answer Key, Scoring and Review Live API persistence, authored Questions/import, and reliable Admin identity/reviewer source are not implemented. Do not treat in-memory artifact metadata as persisted authoring data. Empty state is fail-closed, not feature completion.
- **CS2 Live Content:** remains **BLOCKED** pending real approved Product/Offer/Set/versioned exam content and successful Live Publication evidence. Do not seed fixtures or close CS2.
- **Next:** implement the WebB-only Live Question/Answer Key/Scoring/Review persistence and authoring APIs as the next dependent D2/D3 work. Keep all historical and legacy records unchanged.
