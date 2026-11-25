# WebB Completion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the WebB admin-to-student journey work on persisted data, with no sample data in Live and with verified permission, demo payment, exam, result, and support flows. Real payment waits for Paysoo API access.

**Architecture:** Keep the existing Next.js route handlers, Prisma models, and shared WebB components. Fix data and API contracts first, then connect existing screens to them one domain at a time. Verify each boundary with a dedicated test database and fresh admin/student identities before claiming runtime completion.

**Tech Stack:** Next.js 16, React 19, TypeScript, Prisma/PostgreSQL, Zod, Node test runner, Playwright.

**Spec:** [WebB current-state audit](../../sdlc/03-development/WEBB_CURRENT_AUDIT.md).

## Global Constraints

- WebB only. Preserve WebA behavior and data.
- `AGENTS.md` prohibits WebB UI changes without written owner approval for the named screen. Obtain that approval before changing visible content, controls, layout, or interactions; API/schema/test work must preserve the existing UI.
- Keep mock/fixture data out of Live public pages, admin tables, exports, and financial totals.
- Use a dedicated disposable test database and fresh authorized identities for mutation/browser verification. Do not seed arbitrary exam content into the shared database.
- Before editing Next.js code, read the relevant local `node_modules/next/dist/docs/` guide. After code edits, run `graphify update .`.

## Review Focus

- Existing `ปกติ` student, suspended student, and reactivated student must agree across admin filters, account access, and both Ranking APIs (Task 1).
- Multi-role admin must see the same effective access in menus and API authorization (Task 1).
- CSV must not combine fixture data with real orders, omit later pages silently, or label estimated fees as settled money (Task 2).
- Refreshing a trial must not grant extra exam time; an expired paid attempt must follow the approved submit/interruption rule (Task 5).
- A duplicate demo payment confirmation or result publication request must not create duplicate entitlement/result effects, and both must leave audit evidence (Tasks 6 and 8).

---

### Task 0: Establish reproducible runtime evidence

**Files:** `docs/sdlc/03-development/WEBB_E2E_LOCAL_RUN.md`, `playwright.webb.config.ts`, `tests/e2e/`, `scripts/test-webb.sh`.

- [x] Record migration state and aggregate counts on the local database, then create an isolated database with all migrations for mutation tests. See [closeout evidence](../../sdlc/03-development/WEBB_CLOSEOUT_EVIDENCE_2026-11-04.md).
- [ ] Provide fresh Super Admin, limited admin, student, and anonymous test contexts without committing credentials or browser state.
- [ ] Run source tests, TypeScript, anonymous authorization probes, and browser smoke tests. Label each result pass/fail/skipped/unavailable separately.

### Task 1: Correct status and role contracts

**Files:** `src/app/api/webb/admin/students/route.ts`, `src/app/api/webb/admin/session/route.ts`, `src/server/webb/permissions.ts`, `src/app/api/webb/{student,admin}/ranking/route.ts`, focused tests in `tests/webb/`.

- [x] Define one persisted student status mapping; the API writes `ปกติ` and reads legacy `ใช้งาน` as active in filters and Ranking. Source tests pass; authenticated DB state transitions remain in Task 9.
- [x] Make session role/menu projection deterministic and consistent with the authorization union; unit tests cover two active memberships and Super Admin precedence.
- [ ] Verify Super Admin-only member administration and last-Super-Admin protection through authenticated API tests.

### Task 2: Remove synthetic admin reporting and unsafe exports

**Files:** `src/components/webb/WebBAdminDemo.tsx`, `src/components/webb/WebBDashboardMetrics.tsx`, `src/components/webb/admin/AdminFinanceScreen.tsx`, `src/app/api/webb/admin/{orders,finance,dashboard}/route.ts`.

- [ ] Define export scope (all filtered rows or current page), monetary field definitions, and provider-fee provenance; approve the contract before finance UI labels change.
- [ ] A read-only server CSV export now reads persisted orders in 500-row batches, applies the Orders status/date/search filters, omits mock provider fees, and escapes spreadsheet formulas. Isolated DB query readback covered 55 filtered rows. Wire the existing Orders export action after screen-specific UI approval and verify the authenticated HTTP file.
- [ ] Reconcile dashboard chart, table, and CSV against the same persisted dataset and totals.

### Task 3: Make public discovery and settings truthful

**Files:** `src/components/webb/WebBHome.tsx`, `src/components/webb/WebBSubjectDetails.tsx`, `src/components/webb/student/LivePublicCatalog.tsx`, `src/components/webb/admin/AdminSettingsLiveScreen.tsx`, `src/components/webb/webb-social-settings-contract.ts`, `src/app/api/webb/{catalog,home-settings,social-settings}/route.ts`.

- [ ] Bind home subjects and TGAT/A-Level details to published catalog data; remove fixed `tgat1` trial targeting when no matching published trial exists. Test empty, draft-only, and published catalog states.
- [ ] Make the admin homepage editor show an explicit unconfigured state rather than demo media/content when the DB row is absent or invalid; verify save and public reload with real images.
- [ ] Social settings now validate HTTPS links in the shared API contract. Existing invalid persisted values, contact fields, unconfigured links/claims, and public sample claims still need review. Apply only owner-approved visible changes on named screens.

### Task 4: Finish TGAT authoring to published product

**Files:** `src/components/webb/WebBExamCatalog.tsx`, `src/components/webb/admin/AdminExamVersionPanel.tsx`, `src/app/api/webb/admin/exam-{sets,versions,artifacts,answer-slots}/`, `src/app/api/webb/admin/catalog/route.ts`.

- [ ] Prepare an approved TGAT → Group A → TGAT1 fixture with Product, Set, Offer, Draft/Published Version, questions, answer/scoring revisions, and solution metadata in the isolated DB.
- [ ] Connect Part settings/files/answers through Draft Version APIs; test save/reload, preview manifest, and validation failures.
- [ ] Separate author submit, reviewer approve/request changes, and publisher action to match server permissions; test independent identities and Published immutability.
- [ ] Verify public catalog and trial/paid eligibility use only the approved Published binding.

### Task 5: Align trial and purchased exam timing

**Files:** `src/app/api/webb/exam/trial/route.ts`, `src/components/webb/student/LiveExamRuntime.tsx`, `src/app/api/webb/exam/attempts/[id]/`, `src/components/webb/student/ExamRoom.tsx`.

- [ ] Choose and document the paid expiry outcome (automatic submit of saved answers or interruption) and make student-facing rules match it.
- [ ] Give trial attempts a refresh-stable deadline without storing a result; test guest entry, repeat after completion, reload, and expiry.
- [ ] Test paid start/save/reconnect/expiry/submit/retry approval with a pinned Published Version, including double-tab conflicts and cross-student ID access.

### Task 6: Complete demo payment and entitlement settlement

**Files:** `src/components/webb/student/{LiveCheckout,LivePublicCatalog}.tsx`, `src/app/api/webb/orders/`, `src/app/api/webb/admin/payments/route.ts`, `src/server/webb/` payment services.

- [ ] Keep demo payment explicitly identified as a simulation, gated to the demo environment, with no real charge or Paysoo API call.
- [ ] Verify the existing demo order→purchase entitlement path is idempotent and audited; test replay, unauthorized access, and order ownership.
- [x] Prepare a [Paysoo integration handoff](../../sdlc/03-development/WEBB_PAYSOO_DEMO_HANDOFF.md) describing required API credentials, callback/signature specification, transaction states, refund contract, and test environment. Do not implement live settlement until these are supplied.

### Task 7: Complete orders, refunds, finance, and support actions

**Files:** `src/app/api/webb/admin/{orders,payments,refunds,finance,requests}/route.ts`, `src/components/webb/WebBExamApprovals.tsx`, `src/components/webb/WebBAdminDemo.tsx`, student request consumers.

- [ ] Paginate/filter set-specific requests on the server rather than filtering only the first 50 rows; test a request beyond page one.
- [ ] Reconcile demo payment/refund events with orders and finance; label simulation values accurately and keep real settlement out of scope until Paysoo integration.
- [ ] Connect student request creation/status, profile PATCH, and available-exam shortcuts to existing APIs after exact screen approval; verify ownership and replay rules.

### Task 8: Complete results, Ranking, and solutions release

**Files:** `src/app/api/webb/admin/results/route.ts`, `src/app/api/webb/admin/results/ranking/route.ts`, `src/app/api/webb/admin/solutions/`, `src/components/webb/WebBAdminResultsScreen.tsx`, `src/components/webb/student/{Ranking,StudentSolutions}.tsx`.

- [ ] Define publication authority, result visibility, Ranking cohort/privacy, ties, and solution release rules; test version/hash mismatches and cohorts below ten.
- [ ] Publication API now updates only changed rows and audits the transition in one transaction; verify against a dedicated DB, then connect admin publication/Ranking/solutions views and student Ranking/solutions views after named UI approval.
- [ ] Verify scored result → publication → student result/Ranking/solution access, including unpublish and revoked entitlement.

### Task 9: Prove the whole journey and release gate

**Files:** `tests/e2e/`, `playwright.webb.config.ts`, `docs/sdlc/04-testing/SECURITY_GATE.md`, this audit and plan.

- [ ] Run authenticated browser journeys for TGAT authoring→review→publish→trial, and student register→order→demo payment→entitlement→exam→result→Ranking/solution/request.
- [ ] Run role/IDOR, mutation-origin, upload, and demo payment replay checks; complete the security gate for new privileged/payment APIs. Add webhook-signature checks only with the later Paysoo integration.
- [ ] Record browser and DB readback evidence per journey. Mark WebB complete only when all P0/P1 acceptance checks pass and skipped cases are explicitly resolved.
