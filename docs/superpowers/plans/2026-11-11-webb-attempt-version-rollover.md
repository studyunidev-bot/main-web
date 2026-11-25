# WebB Attempt Version Rollover Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When a complete new exam version is published, move each paid student's active unfinished attempt to that version through the same purchase entitlement, while preserving submitted results and the old attempt history.

**Architecture:** Perform the rollover in the existing serializable publication transaction. Mark the active old attempt interrupted, rebind its purchase to the new published version, and restore only the attempt slot consumed by the forced interruption. On the student's next save or page load, identify the rollover and return them to the existing purchase entry flow.

**Tech Stack:** Next.js Route Handlers, Prisma 7/PostgreSQL, React/TypeScript, `node:test` through `scripts/test-webb.sh`.

**Spec:** `docs/superpowers/specs/2026-11-11-webb-unfinished-attempt-version-rollover-design.md`

**Current TGAT A state:** The saved Admin settings are 9–2–3, but `Full TGAT` still points to published revision 10 (9–39–10). Revision 11 is a Draft containing only TGAT3. The existing order API correctly snapshots the Offer's published Version, so code rollover alone will not change new purchases until a complete successor is published through the Admin lifecycle. Never bind the incomplete Draft directly.

## Global Constraints

- Keep existing publication review, answer-key, scoring, artifact, and manifest validation intact.
- Only affect paid, non-revoked purchases with an `in_progress` attempt on an older version of the same exam set.
- Keep submitted attempts/results, historical orders, and non-active purchases unchanged.
- Do not transfer answers between versions; preserve them on the interrupted attempt.
- Do not create an extra purchase or permanently consume an attempt slot for the forced restart.
- Preserve the current UI layout and use the existing student purchase-entry flow.
- Do not edit database records manually, run migrations, deploy, reset, or clean Git.

## Review Focus

- Publication racing with submission: exactly one transaction wins; a submitted result remains on the old version, otherwise the attempt is interrupted.
- Multiple active attempts on one purchase: interrupt each and return only those consumed slots.
- Revoked, non-paid, legacy-bound, or different-exam-set purchases: leave them untouched.
- Purchases with no active attempt: keep their existing binding, honoring the previously selected new-purchase/in-progress scope.
- Re-entry after rollover: the old attempt cannot save/submit, and the same purchase starts the new version once.

---

### Task 1: Rollover state transition

**Files:**
- Create: `src/server/webb/exam-version-rollover.ts`
- Create: `tests/webb/exam-version-rollover.test.ts`

**Interfaces:**
- Consumes: Prisma transaction client, target exam-set/version IDs and manifest hash, publication timestamp.
- Produces: a transaction-scoped operation that returns the number of purchases and attempts rolled over; it must not start or commit its own transaction.

- [ ] **Step 1: Add focused tests** for one active attempt (rebind, mark interrupted, restore one consumed slot), multiple active attempts, and no eligible purchase (no state change).
- [ ] **Step 2: Run the focused test** with `scripts/test-webb.sh tests/webb/exam-version-rollover.test.ts`; confirm the expected failures before implementation.
- [ ] **Step 3: Implement the transaction-scoped rollover operation**. Filter to paid, non-revoked purchases for the same exam set with `KNOWN` old-version bindings and `in_progress` attempts on an older revision. Preserve attempt snapshots and answer JSON. Rebind eligible purchases, set `examStatus` to `available`, and decrement `attemptsUsed` by only the count of attempts interrupted, bounded at zero.
- [ ] **Step 4: Re-run the focused test** and confirm all rollover state assertions pass.

### Task 2: Apply rollover atomically during publication

**Files:**
- Modify: `src/app/api/webb/admin/exam-versions/[id]/publish/route.ts`
- Modify: `tests/webb/exam-version-rollover.test.ts`

**Interfaces:**
- Consumes: Task 1 transaction-scoped operation.
- Produces: publication atomically updates the published Version, matching Offer bindings, and only eligible active purchases.

- [ ] **Step 1: Add a publication integration assertion** using the local DB test gate and a transaction that always rolls back; assert a qualifying active purchase rolls over while submitted results and inactive purchases do not change.
- [ ] **Step 2: Run the focused test** and confirm it fails before route integration.
- [ ] **Step 3: Invoke rollover inside the existing serializable publication transaction**, after the Version's published state is written and before returning, without weakening any existing publish validation or changing Offer matching rules.
- [ ] **Step 4: Re-run the focused test**; verify transaction rollback leaves the test database unchanged.

### Task 3: Send the student to the updated purchase flow

**Files:**
- Modify: `src/app/api/webb/exam/attempts/[id]/route.ts`
- Modify: `src/app/api/webb/exam/attempts/[id]/submit/route.ts`
- Modify: `src/components/webb/WebBExam.tsx`
- Modify: `tests/webb/exam-version-rollover.test.ts`

**Interfaces:**
- Consumes: persisted rollover state from Task 2.
- Produces: a distinct `ATTEMPT_VERSION_REPLACED` response when an interrupted attempt's purchase now points at a newer published version; the student UI redirects to the existing purchase entry flow and does not allow save or submit against the old attempt.

- [ ] **Step 1: Add focused API/UI contract assertions** for old-attempt GET, autosave, and submit after rollover; confirm submitted old attempts still load their results.
- [ ] **Step 2: Run the focused test** and confirm the expected failures.
- [ ] **Step 3: Return a distinct rollover signal** from GET/save/submit only when the attempt is interrupted and its current purchase binding is newer. In `WebBExam`, recognize that signal and use the existing purchase flow with a clear version-update notice; do not change the page layout or silently copy answers.
- [ ] **Step 4: Re-run the focused test** and confirm the old attempt cannot mutate or submit while the same purchase can start the new published version.

### Task 4: Activate the current 9–2–3 settings through the Admin lifecycle

**Files:**
- No source file changes; use the existing authenticated Admin Version workflow and local WebB APIs.

**Interfaces:**
- Consumes: A complete successor Version with validated question structure, answer key, scoring, required artifacts, and review evidence.
- Produces: `Full TGAT` bound to the successor for future purchases; eligible active attempts roll over through Tasks 1–3.

- [ ] Inspect the existing revision 11 Draft and current Admin values through the Admin workflow; do not edit database rows directly.
- [ ] Create/complete a successor containing all three TGAT parts with question counts 9–2–3, then complete the existing answer-key, scoring, artifact, and review requirements.
- [ ] Publish only if the existing server validation accepts the complete Version; otherwise stop and report the exact blocker without changing the Offer binding.
- [ ] Read back the Full TGAT Offer binding and student exam plan from the local API; verify the published successor exposes counts 9–2–3.

### Task 5: Final focused verification

**Files:**
- Review only the files listed in Tasks 1–3.

- [ ] Run `scripts/test-webb.sh tests/webb/exam-version-rollover.test.ts` with the local DB test gate enabled only if `.env.e2e.local` passes the repository's local-isolation guard.
- [ ] Run `npx tsc --noEmit --pretty false` to catch type errors in the route and UI changes.
- [ ] Verify a new local purchase snapshots the successor Version and the active older attempt transitions to the same purchase's new Version; previously submitted results stay on their original version.
- [ ] Inspect the diff for scope: no global config, application business flows outside version publication/attempt restart, migrations, or unrelated files.
