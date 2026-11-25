# WebB Save and Apply Exam Content Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An authorized Admin's existing Save action applies a validated immutable exam revision to new purchases and unfinished paid exams immediately, while submitted/closed results remain on their original revision.

**Architecture:** Reuse the Version snapshot, artifact integrity, and Offer binding model. A single server save command validates the complete Exam Set and commits authoring changes, a successor Version, exact matching Offer bindings, and eligible purchase/attempt rollover together. PDF bytes are staged immutably before the database transaction. No new Admin button or separate Reviewer/Publish action is used in this flow.

**Tech Stack:** Next.js Route Handlers, TypeScript, Prisma 7/PostgreSQL, existing WebB Version contracts, `node:test` via `tsx`.

**Spec:** `docs/superpowers/specs/2026-11-11-webb-save-and-activate-exam-set-design.md`

## Global Constraints

- Preserve existing Preview layout and Admin/Student UI except copy or error states needed for the existing Save actions; do not edit `WebBAdminDemo.tsx`.
- Use real Server API, Prisma, PostgreSQL, and PDF bytes; no mock/demo fallback in live exam paths.
- Only an Admin with the existing `exam.publish` permission may save changes that activate an already-live Exam Set.
- Do not select TGAT2's competing stored PDFs by recency. Admin reselects/uploads the intended file through the existing input and clicks Save after implementation.
- Preserve submitted/closed historical attempts and results. Do not change canceled/revoked/unpaid orders.
- No migration, deploy, Production access, Git reset/clean, or direct manual edit of order/attempt/result rows.

## Review Focus

- A Save with one missing Part, answer, category, or PDF must fail without moving an Offer or changing live authoring data; Task 2 tests this.
- A stale Save or two simultaneous Saves must leave exactly one consistent active Version and must not double-return attempt slots; Tasks 2 and 3 test this.
- A PDF attached to the wrong Part or an ambiguous TGAT2 source must fail with a Part-specific error; Task 2 tests this.
- A paid purchase with no attempt must receive the new Version, while submitted/closed purchases keep the old one; Task 3 tests this.
- An editor without `exam.publish` must receive an authorization failure before changing a live Exam Set; Task 2 tests this.

---

### Task 1: Define one complete save snapshot

**Files:**
- Create: `src/server/webb/exam-save-snapshot.ts`
- Modify: `src/server/webb/version-part-settings.ts`
- Test: `tests/webb/exam-save-snapshot.test.ts`

**Interfaces:**
- Produce `buildExamSaveSnapshot(input: { requiredPartIds: string[]; partSettings: Array<{ partId: string; contentMode: "PDF" | "STRUCTURED"; settings: unknown; slots: Array<{ slotKey: string; ordinal: number; responseType: string }> }>; artifacts: Array<{ partId: string; artifactId: string; verified: boolean }>; structuredQuestions: Array<{ partId: string; ordinal: number }> }): { ready: true; parts: Array<{ partId: string; contentMode: "PDF" | "STRUCTURED"; questionCount: number; artifactId?: string }> } | { ready: false; issues: Array<{ partId: string; code: string }> }`.
- The function reuses existing PDF Part/Answer Slot validation, requires every Product Part exactly once, one verified artifact per PDF Part, and no inferred cross-Part PDF. Keep the existing structured Question validation.

- [x] Add failing tests for complete TGAT A 9/2/3, missing TGAT2 answer, invalid category, missing/wrong-Part/ambiguous PDF, and structured Part coverage.
- [x] Run `npx --no-install tsx --test tests/webb/exam-save-snapshot.test.ts` and confirm the new cases fail.
- [x] Implement the pure snapshot/issue contract without database or UI access.
- [x] Run the focused test and confirm all cases pass.

### Task 2: Save and activate through one server command

**Files:**
- Create: `src/server/webb/exam-save-and-activate.ts`
- Create: `src/app/api/webb/admin/exam-sets/[id]/content-save/route.ts`
- Modify: `src/app/api/webb/admin/exam-versions/route.ts`
- Modify: `src/app/api/webb/admin/exam-versions/[id]/publish/route.ts`
- Modify: `src/server/webb/artifact-storage.ts`
- Test: `tests/webb/exam-save-and-activate.test.ts`

**Interfaces:**
- Produce `saveAndActivateExamSet(input: { examSetId: string; productId: string; partId: string; change: "settings" | "answers" | "categories" | "pdf" | "duration"; payload: unknown; selectedArtifactIds?: Record<string, string>; expectedActiveVersionId: string }, actorId: string): Promise<{ versionId: string; revision: number; counts: Record<string, number> }>`.
- The route checks same origin, uses `exam.publish` for an already-live set and the existing edit permission for an unsold set, parses JSON or multipart for the existing Save action, and returns success only after the command commits. The command stages/verifies PDF bytes, validates Task 1's full snapshot, creates the successor Version, and reuses publication integrity checks with an explicit `admin-save` policy rather than fabricated Reviewer evidence. Preserve the existing reviewed publication path for compatibility.
- The serialized transaction performs authoring write, Version publication, exact matching active Offer rebinding, active-attempt rollover (extended in Task 3), and audit together. Compare `expectedActiveVersionId` inside the transaction to reject stale or duplicated submissions. If validation fails, no authoring or live binding write commits.

- [ ] Add failing contract tests for complete Save, missing content, wrong PDF, permission denial, stale version, duplicate click, and exact Offer matching.
- [ ] Run `npx --no-install tsx --test tests/webb/exam-save-and-activate.test.ts` and confirm failures.
- [ ] Extract only the publication checks needed by both reviewed and Admin Save paths; implement the new command/route and transaction.
- [ ] Run the focused test and `npx tsc --noEmit --pretty false`; confirm both pass.

### Task 3: Extend rollover to unfinished purchases

**Files:**
- Modify: `src/server/webb/exam-version-rollover.ts`
- Test: `tests/webb/exam-version-rollover.test.ts`

**Interfaces:**
- Extend `rolloverActiveExamAttempts` so the same activation transaction also rebinds paid, non-revoked purchases with no submitted or closed attempt and no active attempt. Keep the current active-attempt interruption and slot restoration. Never rewrite submitted/closed attempt rows or results.

- [x] Add failing tests for paid/not-started purchase, active unfinished purchase, submitted/closed purchase, revoked/unpaid purchase, and concurrent attempt change.
- [x] Run `npx --no-install tsx --test tests/webb/exam-version-rollover.test.ts` and confirm new cases fail.
- [x] Implement the narrow eligibility/update extension inside the existing transaction helper.
- [x] Run focused tests and confirm existing rollover cases still pass.

### Task 4: Connect existing Save controls and verify TGAT A

**Files:**
- Modify: `src/components/webb/WebBAdminContentScreen.tsx`
- Modify: `src/components/webb/WebBExamCatalog.tsx`
- Modify: `src/components/webb/admin/webb-admin-api.ts`
- Test: `tests/webb/exam-save-and-activate.test.ts`, `tests/webb/exam-version-rollover.test.ts`, relevant existing Student runtime tests

**Interfaces:**
- Each existing content Save action submits the complete change to Task 2's endpoint. Where one click currently calls settings then PDF upload, send one multipart command; do not show success before activation. A category, answer, or total-duration Save sends its change through the same command. Preserve Preview and existing file input. Display Part-specific validation and permission failures with one Toast.

- [ ] Add focused client/API contract proof that a settings+PDF click makes one activation request and that failed responses do not show success.
- [ ] Wire the existing Save handlers to the new endpoint without adding a new button or touching `WebBAdminDemo.tsx`.
- [ ] Run `npx --no-install tsx --test tests/webb/exam-save-and-activate.test.ts tests/webb/exam-version-rollover.test.ts tests/webb/version-part-settings.test.ts tests/webb/student-runtime-contract.test.ts` and `npx tsc --noEmit --pretty false`.
- [ ] On localhost, before any mutation, verify the selected TGAT2 PDF belongs to the intended Part; then use the existing Admin file input and Save. Read back the active Full TGAT Offer(s), the current paid unfinished purchase, and historical results. Verify Student purchase/exam/result flows in Browser when the Browser connection is available. If PDF or permission is unavailable, leave Revision 10 bound and report the precise blocker.
- [ ] Inspect only the changed-file diff, check no unintended UI/source paths changed, and report counts, PDF bindings, timer, and historical outcome.
