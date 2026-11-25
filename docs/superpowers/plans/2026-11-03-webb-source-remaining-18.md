# WebB Remaining 18 Source Capabilities — Implementation Plan

> **Historical/source phase only:** the 89/107 starting score in this plan is stale relative to the latest 107/107 Source checkpoint. Do not run these tasks as the active closeout sequence; use [WebB API + Browser Runtime Closeout](แผนหลักปิดงาน.md) for remaining authenticated Browser, API, and DB work.

> **For agentic workers:** Use the approved inline execution method and continue through all tasks without asking after each task. Each task uses TDD and a source-only verification gate.

**Goal:** Raise the WebB API Source score from 89/107 to 107/107 while preserving all Owner boundaries and leaving Runtime/DB gates separate.

**Architecture:** Reuse current Prisma relations and WebB APIs where possible. Additive Prisma models/columns and exact SQL drafts may support source contracts, but no migration is applied and no DB write is performed. New student-facing access is authenticated and owner-scoped; admin mutations are WebB-RBAC protected and audited.

**Spec:** `docs/sdlc/03-development/WEBB_MASTER_OWNER_APPROVAL_PACKET.md`, `docs/sdlc/03-development/WEBB_PHASE1_POLICY_CONTRACTS_DRAFT.md`, Owner direction P-01 through P-18, `WEBB_SCREEN_API_CLOSURE.md`.

## Global Constraints

- No WebA or Shared Login behavior change; expose only JWT `iat` to WebB server authorization for the separately approved WebB API cutoff. No Production change or deploy.
- No PostgreSQL writes, Migration Apply, Container/Volume operations, or Development DATABASE_URL changes.
- Preserve WebB UI, workflows, labels, layout, markup and CSS.
- Use real API/Prisma source; no mock persistence or fake success.
- Keep Bundle sale, public cohort ranking, real-provider settlement, Production storage delivery and retention deletion fail-closed until their runtime-specific approvals exist.
- Preserve Orders, Purchases, Attempts, Results, Answer/Scoring snapshots, Published Versions, and audit history.

## Conservative Source Contracts Adopted for This Execution

- Bundle: Offer price is the aggregate amount; all-or-nothing checkout; pin every member to its exact Published Version; persist aggregate Bundle snapshot once; no child price allocation; sale remains gated on currency/tax and exact DB schema approval.
- Refund: authorize full order amount only, before any Attempt exists/starts, with stored exact currency and amount; persist `AUTHORIZED_PENDING_SETTLEMENT`. Do not change Order status, claim provider settlement, or revoke entitlement. Partial refund stays unsupported.
- Revoke: Super Admin only; explicit request bound to one Purchase; deny while an Attempt is active; revoke that Purchase's future access only. Do not alter Order, Attempt, Result or other Bundle-member history.
- Retry: one request per Purchase/Attempt pair while an equivalent request is open; no automatic retry, limit increase, or Attempt mutation without an approved decision.
- Solutions: structured JSON, immutable Version binding and content hash; manual release by a WebB privilege, exact Purchase/Version ownership; no automatic release and no public URL.
- Ranking: exact Published Version only, one best published Result per Student, competition ranking, minimum cohort size 10; response contains no identity fields; own-result rank may be returned only to its owner.
- Exam deadline: duration must be explicit in the immutable Published Version manifest and is the sum of valid Part durations; deadline is derived from server `startedAt`; zero grace; late answer mutations fail; timeout submits saved answers using the pinned scoring snapshot; no pause or automatic retry.
- Artifact lifecycle: immutable references are retired through an audited tombstone; bytes and history are retained. Physical deletion/Production retention remains blocked.
- Session containment: WebB Student uses its own cookie/credential version. WebB Admin session revocation stores an `iat` cutoff and is enforced only by WebB API authorization. The shared NextAuth JWT remains valid for WebA/other Shared Auth consumers and is never reported as globally revoked.

## Owner authorization — remaining three Source points

The Owner directed implementation of the remaining three Source points. The source defaults above now define the narrow operational contract: full-order pre-attempt refund authorization pending settlement; explicit per-Purchase revocation by WebB Super Admin; and WebB-only server-side Admin-session cutoff. Additive schema/SQL is required and remains a Draft. Rollback is operational: disable the new decision endpoints and keep additive records; do not delete audit, request, refund, revocation or session-cutoff history.

## Review Focus

- Empty/malformed policy fields must fail closed and never create success-shaped records.
- Concurrent/replayed decisions must preserve one valid transition and one audit event.
- Every read must enforce student ownership and exact Version/manifest binding.
- Schema additions must be additive and existing historical rows remain valid with nullable/legacy status.
- Runtime-only gates remain visibly separate from Source completion.

---

### Task 1: Version-bound Solutions — ADM-20 and STD-08 (4 points)

**Files:** Prisma schema; new Solution API routes/services; `tests/webb/solutions.test.mjs`; additive SQL Draft. Add Draft authoring, manual release/retire, and Student entitlement-bound read; use strict validation, RBAC, immutable Version hash, and audit.

### Task 2: Typed request/decision lifecycle — ADM-17, ADM-18, STD-09 (9 points)

**Files:** Prisma schema; Admin approvals and Student request routes; transition service; focused route/transition tests; additive SQL Draft. Introduce typed stable Purchase/Attempt targets, idempotent request creation, explicit request/decision events, role checks, eligibility gates and append-only audit. Never equate approval with provider settlement or mutate historical records.

### Task 3: Bundle checkout and immutable snapshot — ADM-13 (1 point)

**Files:** checkout API/service; Prisma schema if required; tests for exact member pins, aggregate amount, replay and all-or-nothing writes; additive SQL Draft. Keep sale disabled unless persisted currency/tax contract is present; retain source support without pretending an incomplete Offer is purchasable.

### Task 4: Version-bound duration/deadline — STD-06 (1 point)

**Files:** attempt start/save/submit routes and shared attempt policy; tests for missing/invalid duration, deadline enforcement, exact-version binding, timeout and replay; additive SQL only if a stable snapshot cannot be derived from the immutable manifest.

### Task 5: Cohort Ranking — STD-08 (1 point)

**Files:** student ranking route/service and tests for exact Version, published/known binding, unique Student, best score, tie rank, minimum cohort suppression and identity exclusion.

### Task 6: Artifact lifecycle — ADM-09 (1 point)

**Files:** lifecycle service and Admin route; tests for authorized retire, idempotent replay, Published/history preservation, and denied physical deletion; additive SQL Draft if tombstone requires schema.

### Task 7: WebB session containment reconciliation — STD-01 (1 point)

**Files:** WebB-only student-session tests/services only. Prove password-credential rotation invalidates prior WebB sessions, inactive memberships/accounts fail closed, and no Shared JWT revocation claim is made. Do not modify `src/server/auth-options.ts` or WebA/Shared Auth.

### Task 8: Reconcile score and verification

Run focused tests after each task, TypeScript and `git diff --check`, then full `WEBB_RUN_LOCAL_DB_TESTS=0 bash scripts/test-webb.sh`. Reconcile all 107 capabilities against behavior, not test count. Update Closure, Tracker, Ledger, and Migration Draft register. Do not promote Formal Runtime without real HTTP, PostgreSQL readback/write, reload and Browser acceptance.

