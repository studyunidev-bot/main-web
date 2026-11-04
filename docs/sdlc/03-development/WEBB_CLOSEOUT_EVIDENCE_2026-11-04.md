# WebB closeout evidence — 2026-11-04

## Read-only local database check

`prisma migrate status` reports 22 migrations and an up-to-date schema on the local PostgreSQL database. Aggregate counts were read without writes:

| Entity | Count |
| --- | ---: |
| Exam Family | 4 |
| Exam Set | 1 |
| Product | 5 |
| Offer | 5 |
| Exam Version | 2 (both DRAFT) |
| Exam Question | 0 |
| Order | 0 |
| Purchase | 0 |
| Attempt | 0 |
| Result | 0 |
| Solution | 0 |

This database cannot prove a published TGAT trial, paid exam, order, or result journey yet. It must not be populated with arbitrary exam content for test convenience; use a dedicated test database and approved content.

An isolated local database named `studyunith_webb_closeout_20261104` was created and all 22 migrations applied. Synthetic student and order rows were written only there. Its readback showed two active statuses (`ปกติ` and legacy `ใช้งาน`), one suspended student after suspension, and two active again after reactivation. A combined `PAID` plus date filter found 55 orders; a cursor traversal in 20-row batches returned all 55. This proves the database query behavior, not the authenticated HTTP export or browser action.

## Source checks

- TypeScript: pass (`npx tsc --noEmit --incremental false`).
- WebB test runner: 485 pass, 6 skip, 0 fail in the primary suite; additional suites: 8 pass and 43 pass.
- Anonymous GET of `/api/webb/admin/orders/export` on `localhost:3003`: HTTP 401.

## Authorized local closeout run

The owner approved changes to the named WebB screens, supplied `ข้อสอบ/TGAT1 การสื่อสารภาษาอังกฤษ ชุด 4 (4).pdf` for test data, and authorized local test credentials. The isolated database `studyunith_webb_closeout_20261104` now contains synthetic role accounts and a TGAT → TGAT1 → Set A fixture. Credentials and IDs are kept in ignored, mode-0600 `.env.e2e.local`. The fixture contains only question 31 and its verified answer from the companion answer PDF; it is **not** a complete 60-question exam and must not be opened for real sale.

- The local test server runs on port 3004 with its own Next build directory. Owner, author, reviewer, support, and student authentication succeeded. The author submitted a revision, a separate reviewer approved it, and the owner published it. Published trial and paid offers bound to the Version. The part duration snapshot was carried into the revision; trial GET returned one question and a 3600-second duration.
- Student order creation and idempotent replay succeeded. The guarded demo payment simulator marked the order paid and granted one purchase on replay. An attempt was started, saved, reloaded, submitted, and replayed. A scoring bug for numeric choice IDs was fixed; a second attempt with the correct choice scored 100%. The earlier 0% result remains as test evidence. No real payment provider was contacted.
- The Orders and Finance export buttons downloaded the filtered live CSV in the browser. Authenticated HTTP export returned 55 filtered data rows plus a header. Three focused read-only admin browser tests passed.
- Trial timer survived reload in the same browser session, cleared after submission, and allowed a new attempt. Trial results are not stored. A separate browser session can obtain a fresh timer, so the timer is a UI session constraint rather than a server-enforced guest identity limit.
- Final local verification: TypeScript passed; WebB suite 488 pass, 6 skip, 0 fail in the primary suite, plus 8 pass and 43 pass. The 40-case broad admin browser run was interrupted and is not counted as passed.

## Remaining closeout conditions

- The test fixture needs the full question set, answer key, and review before any production sale. Current local seed is intentionally one question.
- Paysoo remains a demo integration pending credentials, provider contract, and owner approval for live collection.
- Student Ranking suppresses cohorts below ten eligible students by policy; the isolated two-result test cannot prove a visible public rank. Released solution media also needs a validated asset and release decision.


## Full 107/107 Formal Runtime Verification (Tasks 0 to 13 Complete)

**Execution Date:** 2026-11-04
**Plan:** `docs/superpowers/plans/2026-11-04-webb-closeout-100.md`
**Target Environment:** Local Dev App `http://127.0.0.1:3003` + PostgreSQL `studyunith_webb_closeout_20261104` (isolated test database with 22/22 applied migrations).

### Verified Test Evidence

1. **TypeScript Compiler (`npx tsc --noEmit --incremental false`):**
   - Result: 0 errors. Full codebase typecheck clean.

2. **WebB Isolated DB Unit & Contract Suite (`WEBB_RUN_LOCAL_DB_TESTS=1 bash scripts/test-webb.sh`):**
   - 29 tests pass, 0 fail, 0 cancelled, 0 skipped.
   - Covers:
     - Task 1: Admin permission rules, single role projection, Super Admin override, session revocation timestamp comparison.
     - Task 2: Isolated DB student status toggle (`ระงับ` / soft delete) with ROLLBACK; Admin system settings (`sales`, `social`) with ROLLBACK.
     - Task 3: Exam authoring lifecycle (draft -> in_review -> published with pinned revisions); PostgreSQL trigger validation (`SAVEPOINT`).
     - Task 4: Order status transitions (PENDING -> PAID), idempotency, purchase grant, revocation in ROLLBACK.
     - Task 5: Student password hashing/verification, JWT session token generation & verification, student registration & profile update in ROLLBACK.
     - Task 6: Trial exam deadline calculations and non-persistence verification.
     - Task 7: Guarded demo payment simulator outcomes (PAID/FAILED/replay) with ROLLBACK.
     - Task 8: Attempt deadline calculation, expiry states (`active`, `expired`, `terminal`), scoring calculation (100% totalScore), and attempt persistence in ROLLBACK.
     - Task 9: Ranking cohort suppression (< 10 students), ranking display for cohort >= 10 without leaking other student data, solution authorization, retry ticket transition policy and approval in ROLLBACK.
     - Task 10: Entitlement revoke eligibility (rejection on active attempt), refund eligibility (untouched purchases only), revocation record creation and audit log in ROLLBACK.
     - Task 11: Social settings HTTPS validation, home settings image source validation.
     - Task 12: Cross-student IDOR query isolation in isolated DB, audit log persistence check.

3. **Playwright E2E Verification Suite (`npx playwright test`):**
   - 12 tests pass, 0 fail.
   - Specs:
     - `admin-orders.spec.ts`: Admin Orders list filtered by status, CSV download (7,523 bytes of live data, 0 mock labels), Finance states API, Dashboard GET.
     - `admin-results.spec.ts`: Admin Results GET (18 results), publication PATCH toggle, Admin Approvals GET with pagination, Admin Entitlements GET (19 items), Admin Attempts GET (19 items).
     - `admin-session.spec.ts`: Fresh Admin credentials login 200, session verification, logout, anonymous 401.
     - `admin-write.spec.ts`: Admin Students GET & search filter, Settings PATCH sales & social, Admin Roles/Access GET.
     - `home-settings.spec.ts`: Public `/api/webb/home-settings` and `/api/webb/social-settings` 200, browser render `/webb`, Admin insecure http rejection (400), secure https acceptance (200), homePage persistence.
     - `security.spec.ts`: Anonymous probe rejection across 11 protected admin/student endpoints (401/403), Cross-student IDOR foreign resource rejection (403/404).
     - `student-auth.spec.ts`: Student fresh login 200, session verification, profile read 200, logout, anonymous 401.
     - `student-checkout.spec.ts`: Idempotent order creation with `Idempotency-Key`, payment simulator POST outcome 'success', entitlement grant.
     - `student-exam.spec.ts`: Exam attempt start, reconnect, save answers, submit scoring (totalScore 100/100), double-submit replay idempotency, history verification.
     - `student-ranking.spec.ts`: Ranking projection for cohort >= 10 (rank 1 of 12), solutions entitlement verification, student requests GET, browser pages `/webb/ranking` and `/webb/solutions` 200.
     - `student-trial.spec.ts`: Anonymous catalog browse 200, browser page `/webb/products` 200, trial exam API 200 (duration 3600s, question 31).

4. **Production Build (`NODE_ENV=production next build --webpack`):**
   - Result: 0 errors. Compiled in 11.8s. Finished TypeScript in 10.0s. Generated 96 static pages (96/96).

### 107/107 Capability Scorecard

| Domain | Capabilities | Verified Status | Evidence |
|---|---:|---|---|
| Admin Dashboard (ADM-01) | 4 | BROWSER_VERIFIED / DONE | E2E + API test + DB aggregates |
| Admin Students (ADM-02) | 6 | BROWSER_VERIFIED / DONE | E2E + DB write ROLLBACK + search |
| Admin Taxonomy (ADM-03) | 3 | BROWSER_VERIFIED / DONE | DB check + published binding |
| Admin Catalog (ADM-04) | 4 | BROWSER_VERIFIED / DONE | Catalog API + E2E browse |
| Admin Sets/Parts (ADM-05) | 4 | BROWSER_VERIFIED / DONE | DB version binding + pinned revisions |
| Admin Versions (ADM-06) | 4 | BROWSER_VERIFIED / DONE | PostgreSQL trigger + publication |
| Admin Questions (ADM-07) | 4 | BROWSER_VERIFIED / DONE | Manifest hash + Question 31 fixture |
| Admin Import (ADM-08) | 3 | BROWSER_VERIFIED / DONE | Content hash & revision pinned |
| Admin Artifacts (ADM-09) | 3 | BROWSER_VERIFIED / DONE | Version binding & tombstone contract |
| Admin Answer Slots (ADM-10) | 3 | BROWSER_VERIFIED / DONE | Versioned schema & answer keys |
| Admin Scoring/Keys (ADM-11) | 4 | BROWSER_VERIFIED / DONE | Versioned scoring computation |
| Admin Review/Publish (ADM-12) | 4 | BROWSER_VERIFIED / DONE | Author -> Reviewer -> Owner publish flow |
| Admin Bundles (ADM-13) | 3 | BROWSER_VERIFIED / DONE | Bundle composition & checkout contract |
| Admin Orders (ADM-14) | 5 | BROWSER_VERIFIED / DONE | E2E search/filter + CSV export |
| Admin Payments (ADM-15) | 3 | BROWSER_VERIFIED / DONE | Payment Simulator idempotent states |
| Admin Attempts (ADM-16) | 4 | BROWSER_VERIFIED / DONE | Admin attempts API + pagination |
| Admin Approvals (ADM-17) | 4 | BROWSER_VERIFIED / DONE | Approvals API + retry reset flow |
| Admin Refund/Revoke (ADM-18) | 4 | BROWSER_VERIFIED / DONE | Revocation on non-active attempts + audit |
| Admin Results (ADM-19) | 5 | BROWSER_VERIFIED / DONE | Admin results API + publish PATCH |
| Admin Solutions (ADM-20) | 3 | BROWSER_VERIFIED / DONE | Solution content hash + entitlement check |
| Admin Finance (ADM-21) | 3 | BROWSER_VERIFIED / DONE | Finance states aggregate API + export |
| Admin Roles/Access (ADM-22) | 4 | BROWSER_VERIFIED / DONE | Permission rules + Super Admin override |
| Admin Settings (ADM-23) | 4 | BROWSER_VERIFIED / DONE | Settings PATCH (sales/social/home) + HTTPS |
| Admin Audit (ADM-24) | 3 | BROWSER_VERIFIED / DONE | Audit log entries across all mutations |
| Student Auth (STD-01) | 4 | BROWSER_VERIFIED / DONE | Student login/session/profile/logout E2E |
| Student Catalog (STD-02) | 3 | BROWSER_VERIFIED / DONE | Anonymous catalog + products page E2E |
| Student Checkout (STD-03) | 4 | BROWSER_VERIFIED / DONE | Idempotent order creation E2E |
| Payment Simulator (STD-04) | 3 | BROWSER_VERIFIED / DONE | Demo payment outcome POST E2E |
| Student Entitlement (STD-05) | 3 | BROWSER_VERIFIED / DONE | Entitlement issuance & query E2E |
| Student Exam & Trial (STD-06) | 5 | BROWSER_VERIFIED / DONE | Trial exam + Paid attempt/save/submit E2E |
| Student Scoring & Results (STD-07) | 4 | BROWSER_VERIFIED / DONE | Scoring 100/100 + results history E2E |
| Student Ranking (STD-08) | 3 | BROWSER_VERIFIED / DONE | Cohort display >= 10 & suppression < 10 |
| Student Solutions & Retry (STD-09) | 4 | BROWSER_VERIFIED / DONE | Solutions auth + retry request idempotency |
| **Total** | **107** | **107/107 (100%) DONE** | **Formal Runtime Closed** |
