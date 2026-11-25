# WebB PDF Version Publication Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prepare a complete, verifiable Full TGAT PDF Version with the saved 9/2/3 Part settings so that a separate Reviewer can review it and a later authorized Publish can bind future purchases to it.

**Architecture:** Treat PDF Part settings, answer entries, score categories, answer slots, and per-Part PDF artifacts as immutable Version content. Keep structured Questions in the existing Question Map; represent PDF questions through saved settings and answer slots, not fabricated Question text. Preserve reviewer separation and require publishing to be the only operation that changes Offer bindings.

**Tech Stack:** Next.js Route Handlers, TypeScript, Prisma, PostgreSQL, WebB Version Manifest/content contracts, Node test runner with `tsx`.

**Spec:** `docs/superpowers/specs/2026-11-11-webb-pdf-version-publication-design.md`

## Global Constraints

- Backend/API and server contract changes only; no React components, page markup, styles, or visible UI changes.
- No direct database writes, schema migrations, deploys, production access, order cancellation, or student answer submission.
- A new Full TGAT PDF Draft must use the current bound Published Version as its parent, snapshot saved Part settings, and start with no inherited PDF artifacts.
- PDF Part answer count, category assignment, Answer Slots, and artifact binding must match the selected Version before review or publication.
- Preserve backward verification of previously published content hashes that do not contain Part settings.
- Reviewer approval remains independent; stop before review decision and publication.

## Review Focus

- A Part setting or category changes after Draft creation: the Version content and stale review evidence must no longer validate.
- PDF-only Version with zero structured Question Map rows: it must still have a complete review scope from answer slots and remain usable by student runtime after a future publication.
- Mixed structured/PDF Parts: structured rows keep their existing validation while PDF slots use their own validation.
- Missing, duplicate, or wrong-Part PDF artifacts: review/publication must reject the Version.
- Legacy Published Versions without the new optional settings hash field: existing integrity checks must continue to pass.

---

### Task 1: Define PDF Part snapshot validation and backward-compatible content hashing

**Files:**
- Modify: `src/components/webb/student/exam-version-contract.ts`
- Modify: `src/server/webb/version-part-settings.ts`
- Create: `tests/webb/version-part-settings.test.ts`

**Interfaces:**
- `computeExamVersionContentHash` accepts optional immutable Part snapshots; omitting them preserves the existing `WEBB-CONTENT-1` hash shape.
- Add a pure PDF Part validator that receives a Part snapshot and its persisted Answer Slots and returns stable issue codes; it validates settings, answer count/content/score/category, and exact slot ordinal/response-type coverage.
- Add a pure helper that returns review item IDs from structured Question refs plus PDF Part slots, using stable IDs `pdf:<partId>:<ordinal>`.

- [x] **Step 1: Add failing unit tests** for unchanged legacy hashes, changed Part settings changing the hash, a complete 9/2/3 settings-and-slot set, missing answers, invalid category IDs, duplicate/gapped slots, and wrong response types.
- [x] **Step 2: Run the focused test** with `npx tsx --test tests/webb/version-part-settings.test.ts`; confirm new behavior fails before implementation.
- [x] **Step 3: Implement the optional hash input and pure validators** in the two listed source files. Hash only canonical Part ID, content mode, validated settings, and slot key/ordinal/response type; do not hash storage-only random IDs.
- [x] **Step 4: Run the focused test** and confirm all cases pass, including the old hash fixture.

### Task 2: Seed a complete Full TGAT PDF Draft from its current Published binding

**Files:**
- Modify: `src/app/api/webb/admin/exam-versions/route.ts`
- Modify: `src/components/webb/student/exam-version-contract.ts`
- Test: `tests/webb/version-part-settings.test.ts`

**Interfaces:**
- For an API request without `sourceVersionId`, auto-seed only when its supplied Part set exactly matches the Product's required Parts and every required Part is PDF-backed.
- Resolve the parent from the current `webbOfferSet` binding for that Product and Exam Set; require it to be a verified Published Version. Do not select an unrelated “latest” Version.
- Mark Part-aware content hashes as `contentHashVersion: 2`; unmarked existing manifests keep their legacy hash interpretation.
- Keep explicit `sourceVersionId` behavior intact for other authoring flows.

- [x] **Step 1: Add pure regression tests** for complete/incomplete/structured Part sets and verified/legacy/ambiguous current binding selection. A persistent API create test is deferred because the existing route has no transactional test seam and would leave a Draft in the shared E2E database.
- [x] **Step 2: Add rejection tests** for incomplete required Parts and a missing/unverified current Published binding; invalid saved settings are covered by Task 1's Part validator and enforced by the route.
- [x] **Step 3: Implement the narrow auto-seed path** in the existing POST handler. Preserve current behavior for requests that are not a complete all-PDF Part set. Keep the existing transaction and integrity checks.
- [x] **Step 4: Verify** with the focused helper tests and inspect the route to confirm Draft creation does not update Offer bindings.

### Task 3: Bind saved Part edits to Draft integrity and review lifecycle

**Files:**
- Modify: `src/app/api/webb/admin/exam-part-settings/route.ts`
- Modify: `src/app/api/webb/admin/exam-versions/route.ts`
- Modify: `src/app/api/webb/admin/exam-versions/[id]/review/route.ts`
- Modify: `src/server/webb/version-part-settings.ts`
- Test: `tests/webb/version-part-settings.test.ts` and focused API coverage

**Interfaces:**
- Draft content hashing includes the current Version Part snapshots and PDF Answer Slots wherever content hashes are created or recomputed.
- Saving Part settings updates only DRAFT Version snapshots and their slots, records the editor as an author, and refreshes manifest/content hashes in the same transaction.
- Review item IDs are the union of persisted structured Question IDs and validated PDF slot IDs. Empty Question Maps are accepted only when at least one required PDF Part has a complete review scope.

- [x] **Step 1: Add failing tests** proving a Part/category/answer change changes the Draft hash and invalidates prior review evidence; prove complete PDF-only review scope is accepted and incomplete scope is rejected.
- [x] **Step 2: Update hash construction** in Draft read/save/review paths to include the same canonical Part/slot snapshot, while leaving legacy versions on the old hash shape.
- [x] **Step 3: Update the Part settings transaction** to refresh Draft metadata, PDF slots, author attribution, content hash, and manifest hash atomically; do not edit `IN_REVIEW` or `PUBLISHED` versions.
- [x] **Step 4: Update Review submission validation** to require complete PDF slot coverage in addition to existing structured Question coverage; keep the separate Reviewer identity check and decision flow unchanged.
- [x] **Step 5: Run focused contract tests** for settings/category changes, stale evidence, and mixed/PDF-only review coverage. API/database mutation tests remain deferred because the authorized shared E2E DB has no rollback seam.

### Task 4: Enforce PDF readiness at publication and project slots through the existing student API

**Files:**
- Modify: `src/app/api/webb/admin/exam-versions/[id]/publish/route.ts`
- Modify: `src/components/webb/student/exam-version-contract.ts`
- Modify: `src/server/webb/catalog-service.ts`
- Modify: `src/server/webb/student-runtime-contract.ts`
- Modify: `src/app/api/webb/exam/attempts/[id]/route.ts`
- Modify: `src/app/api/webb/exam/attempts/route.ts`
- Modify: `src/components/webb/student/live-exam-runtime-contract.ts` (API payload parser only; no component/UI change)
- Test: focused publication/catalog/runtime tests under `tests/webb/`

**Interfaces:**
- Publication validates structured Question rows only for structured Parts and validates PDF answer/slot/settings/artifact coverage for PDF Parts.
- The review evidence must cover structured Question IDs and stable PDF slot IDs; answer-key/scoring revision membership remains bound to structured Questions, while PDF scoring stays in the Version's validated Part snapshot.
- Student runtime returns the same existing question response shape, projecting PDF answer slots from that Version's saved settings and Part rows; no mutable global setting is consulted for a bound published Version.

- [ ] **Step 1: Add failing tests** for a complete 9/2/3 PDF publication contract, missing/wrong-Part/duplicate artifacts, mixed structured/PDF parts, and runtime projection from Version snapshots instead of mutable settings.
- [ ] **Step 2: Update publication validation** to use the Task 1 validator, require exactly one correct stored PDF artifact per required PDF Part, and preserve all existing manifest, storage hash, scoring, review separation, and transactional binding checks.
- [ ] **Step 3: Update catalog readiness** so a valid PDF-only or mixed Published Version can be recognized from its Part settings, slots, scoring snapshot, and artifact rows without requiring fabricated Question rows.
- [ ] **Step 4: Update the paid Student API runtime projection** to return PDF answer slots from the already-published Version snapshot using the existing API shape; do not change UI code or submitted historical attempts.
- [ ] **Step 5: Run focused tests and type checking** for the changed server contracts/routes.

### Task 5: Verify scope and preserve the current binding

**Files:**
- No additional files.

- [ ] **Step 1: Inspect the exact diff** and confirm every changed source/test file is a server route or contract; confirm no React/UI, CSS, Prisma schema/migration, global config, or unrelated file was edited in this task.
- [ ] **Step 2: Run only the focused tests and type check** listed above; do not run migration, deploy, full repository audit, or DB-mutating E2E.
- [ ] **Step 3: Use read-only Local E2E queries** to verify the active Full TGAT Offer remains bound to Revision 10 and no order, purchase, attempt, answer, or result row changed.
- [ ] **Step 4: Report the Draft readiness and stop** before Reviewer approval or publication. State that future purchases remain on Revision 10 until an independent Reviewer approves and an authorized Admin publishes the new Version.
