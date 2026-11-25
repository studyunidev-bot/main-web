# WebB API Closeout — Conservative Decisions and Safe Source Plan

> **Superseded as the active execution plan on 2026-11-03:** follow [WebB API + Browser Runtime Closeout](แผนหลักปิดงาน.md). Keep policy decisions in this document as constraints where they have not been explicitly changed; do not execute its older source-only task order.

**Goal:** Close only API capabilities supported by the current Prisma schema and existing behavior, while recording policy and runtime blockers without inventing rules.

## Superseding Owner Direction — Screen Consumer Closure

The later Owner direction to complete WebB's 107 capabilities with Real API + Prisma + PostgreSQL supersedes the earlier source-only/defer-first decisions below wherever they conflict. This file is an execution-plan addendum; the existing `WEBB_SCREEN_API_CLOSURE.md` remains the screen/action master checklist, `WEBB_0_TO_100_TRACKER.md` remains the capability scorecard, and the Execution Ledger remains historical evidence. Do not create another matrix or repeat Browser/source checks already evidenced there.

Execute from the active screen outward: resolve the actual route and rendered component; connect existing screen controls to the corresponding authenticated API; implement the missing API/Prisma contract when the approved conservative behavior is sufficient; preserve current visible UI and labels; cover request, response, loading, error, empty and reload behavior with focused tests; verify TypeScript and regression. Record source, HTTP/runtime, DB, Browser and write evidence as separate gates. A source test alone never closes Runtime or DB acceptance. Use exact field/status mappings already represented by the UI and schema; when an unresolved choice changes business policy or requires a schema contract, prepare the decision/migration draft and continue with independent screens.

### Consumer-first execution order (reuses existing Closure rows)

1. **Exam Content / Exam Management:** persisted Catalog selection → existing Version/Parts/Questions consumers; then close the remaining Answer Slot, scoring and review/publish consumer gaps under the approved immutable-Version rules.
2. **Admin operational screens:** connect visible search/filter/pagination controls to their existing API contract; begin with Attempts, then close other checklist rows that have a source-safe persisted contract.
3. **Student public catalog and protected flows:** connect public persisted projections; protected flows require the appropriate authorized role session for Browser/Runtime verification.
4. **Remaining feature rows:** implement each independent API/Prisma slice, preserve the checklist's exact scope, and label policy/schema-dependent rows rather than claiming completion.

Initial slice in this execution: `WebBAdminDemo` now enables its existing Admin Catalog GET consumer on `activeScreen === "content"`, so the current Content screen can receive persisted Product/Set selections. The existing `AdminExamVersionPanel` remains the UI owner. Focused source test and TypeScript pass; Browser/API Runtime/DB readback are not yet verified.

**Architecture:** Use current Server API/Prisma projections. Finance periods use persisted `WebbOrder.day` and current `WebbOrder.status`; outputs describe operational order amounts only. Keep existing mutations and authentication boundaries unchanged.

**Tech Stack:** Next.js route handlers, Prisma, TypeScript, Node test runner.

## Decisions delegated by Owner

- Payments remain an Order/Purchase history projection; no settlement claim.
- Finance reports current stored Order status and amount by persisted `day`; no reconciliation or refund formula is inferred.
- Attempts keep the existing `hide_result` action only.
- Review records remain immutable evidence; no independent reviewer lifecycle is invented.
- Bundles and version-bound Solutions remain deferred because no current model/contract exists.
- Refund/revocation, retry/approval transitions, session invalidation, catalog visibility and attempt timers remain unavailable/fail-closed where their rules are undefined.
- Existing settings allowlist remains unchanged.

## Global constraints

- No WebB UI, WebA, Shared Login, Production, database write, migration, schema change, test data, or historical-data change.
- No authenticated browser tests while the Security Gate is closed.
- Do not promote runtime verification from source tests.
- Preserve all pre-existing working-tree changes.

## Tasks

### 1. Finance period projection

Files: `src/server/webb/finance-projection.ts` (new), `src/app/api/webb/admin/finance/route.ts`, `tests/webb/admin-finance-api.test.mjs` (new), `tests/webb/admin-finance-projection.test.mjs` (new).

Add a pure projection for persisted `{day,status,count,chargedAmount,baseAmount}` groups, preserving zero-valued sums and sorting days ascending. Query Prisma by `day,status` using the same date `where` as existing status totals. Return `byDay` alongside neutral status totals; remove inferred `capturedAmount`, `refundedAmount`, and `retainedAmount` fields. Test projection ordering, grouping, zero sums, and route query/RBAC/validation/no-write contract.

### 2. Verification and records

Run focused Finance tests, then WebB regression, TypeScript and `git diff --check`. Update Tracker and API Readiness only with source evidence; append an execution checkpoint and list remaining blockers. Formal Runtime remains unchanged.
