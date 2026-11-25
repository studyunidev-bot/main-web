# WebB Handoff — Feature Preservation / API Readiness

Updated: 2026-11-01

> **SUPERSEDED — historical record only.** This file's scope, API status, and next-task instructions are outdated. Do not use it to decide current Webb work. Start with [`แผนหลักปิดงาน.md`](../../superpowers/plans/แผนหลักปิดงาน.md), then read [`WEBB_0_TO_100_TRACKER.md`](WEBB_0_TO_100_TRACKER.md), [`WEBB_MASTER_EXECUTION_LEDGER.md`](WEBB_MASTER_EXECUTION_LEDGER.md), and [`WEBB_CLOSEOUT_EVIDENCE_2026-11-04.md`](WEBB_CLOSEOUT_EVIDENCE_2026-11-04.md). API source completion does not mean the overall system is complete; use the Tracker's runtime and release gates. Test code was removed at the owner's request; the recorded test results remain historical evidence only.

## Current goal and scope

Preserve all existing WebB Student and Admin features while moving toward a data-driven architecture that can use a real API later. Continue with WebB only. The current UI uses browser-backed mock data; no live API, PostgreSQL, or payment gateway is connected. Do not begin Phase 3/API work without the user's separate approval.

## Phase status

- **Phase 1 — Feature Parity Audit:** source comparison against Git HEAD, Working Tree, and untracked WebB files is recorded in `WEBB_FEATURE_PARITY_AUDIT.md`. Historical matrix: 39 rows (25 Admin, 14 Student/Public), 24 Moved, 3 Broken, 12 Unverified; no confirmed Missing/Hidden at audit time. These counts are historical and do not certify runtime parity.
- **Phase 2A — Business rules and routes:** the three catalog/readiness Broken entries were addressed with shared readiness logic. Seven route contexts were refactored to retain page/query context. Targeted tests (24) and TypeScript passed per the phase handoff; see `WEBB_ROUTE_AUDIT.md`. Do not repeat route work without evidence.
- **Phase 2B — Runtime verification:** 52 Browser checks passed with zero console errors; Mock Payment outcomes 4/4 passed in isolated contexts; 25 targeted tests, TypeScript, and Production Build passed. The non-success payment result UI was fixed. Evidence and remaining limits are in both audit documents.
- **Phase 2C Batch 1 — Admin catalog CRUD:** Offer create/edit/delete, required-name validation, reload persistence, ID projections, Product search/edit and role visibility were checked in isolated Browser contexts. A Product pricing detail action was fixed to restore detail state by URL/refresh. Eight targeted tests and TypeScript passed. Product/Exam Set create/delete controls were not found in HEAD or current source; treat as pre-existing requirement gaps, not proven regressions.
- **Phase 2C Batch 2 — Catalog state/publication/permissions:** six scoped Browser checkpoints passed with zero console errors. Admin Product `tgat-full` close/open changed Student Set A availability consistently after reload; the original status was restored in the disposable context. Set A selection worked. Finance lacked Product controls via direct route; Super Admin Product action worked; Content/Support evidence is from Batch 1. Empty-state text promising a nonexistent “เพิ่มชุดสอบ” button was corrected and covered by a test. Nine targeted tests, TypeScript, and `git diff --check` passed. No build was run in Batch 2.

## Verified facts and evidence

- The current purchasable Student path is Full TGAT Set A: Product ID `tgat-full`, Offer ID `tgat-a-full`, set `A`. Batch 1 checked the corresponding Admin projections by stable ID; Batch 2 verified the actual close/open Student behavior through UI clicks and reload.
- Admin Set A lists five offers: `tgat1`, `tgat2`, `tgat3`, `tgat23`, and `tgat-full`. Individual component offers were not exposed as separate Student selections in the tested UI; do not assume they can be sold to Students.
- Batch 2 observed Full TGAT Product content `เผยแพร่` and an open Offer while its three Admin parts displayed Draft/0% completion. Current Student readiness gates Product publication/status, matching Offer/family state, global sales, and supplied exam. Whether every component Part must be published first is unresolved; preserve this question for Batch 3 rather than changing rules by assumption.
- Finance direct Product route rendered no main content or sale/create controls. The role selector and demo sign-in are presentation/mock controls, not server authorization.
- Detailed PASS evidence, route caveats, and unverified cases are recorded at the end of `WEBB_FEATURE_PARITY_AUDIT.md` and `WEBB_ROUTE_AUDIT.md`.

## Remaining / Unverified

- Separate Student visibility and purchase mapping for TGAT1/2/3 and TGAT2+TGAT3 offers.
- Intended publication rule across Product, Exam Set, Offer/Package, and individual Parts; test combinations only in disposable Browser contexts and do not change ambiguous business rules without approval.
- Empty-state visual runtime (seeded catalog did not provide an empty set); broader role/action matrix, direct-route denial UX, other Admin CRUD/tables/forms, and Product/Set create/delete requirements.
- Broader Feature Parity rows outside Catalog: answer-key/scoring/version snapshots; exam submit/recovery/results/solutions/retry/refund; legacy session and multi-tab consistency. See audit documents before selecting a later batch.
- `WEBB_API_READINESS.md` documents incomplete data-source boundaries, prototype endpoints held at 503, no Prisma migration, and required acceptance checks. No live integration is ready to enable by assumption.

## Next task: Phase 2C Batch 3 — Offer Visibility & Publication Rules

1. Start from the Batch 2 evidence and inspect only Student catalog/readiness, Admin catalog/Product projections, relevant fixtures, and existing tests.
2. Map each Product/Set/Offer/Package ID to the Student UI path. Verify which component offers are intentionally hidden versus incorrectly unavailable.
3. Exercise targeted publication/sale combinations using the existing Browser harness in an isolated context; record PASS/FAIL/NOT TESTED and restore/dispose test state.
4. Resolve the Part Draft vs Full TGAT published ambiguity from existing documented behavior. If evidence does not determine policy, report the decision needed; do not invent a rule.
5. Fix only proven WebB regressions, add focused tests, update `WEBB_FEATURE_PARITY_AUDIT.md`, and stop after Batch 3. No Exam, Refund, or Phase 3 work unless separately requested.

## Relevant documents and source

- Audits: `WEBB_FEATURE_PARITY_AUDIT.md`, `WEBB_ROUTE_AUDIT.md`, `WEBB_API_READINESS.md`, `WEBB_MOCKUP_STRUCTURE_AUDIT.md`.
- Catalog/runtime source: `src/components/webb/WebBSubjectPurchaseFlow.tsx`, `student/catalog-readiness.ts`, `webb-exam-catalog-data.ts`, `WebBExamCatalog.tsx`, `admin/CatalogFamilyBrowser.tsx`, `admin/CatalogSetManagement.tsx`, `admin/catalog-store.ts`, `admin/catalog-actions.ts`, `WebBAdminProductsScreen.tsx`, `WebBAdminDemo.tsx`, `admin/AdminSection.tsx`.
- Verification: existing `scripts/webb-payment-browser.mjs` (modes for route, CRUD, and catalog state checks), `tests/webb/catalog-readiness.test.mjs`, `tests/webb/catalog-empty-state.test.mjs`, and `scripts/test-webb.sh`.

## Guardrails for the next session

- WebB only. Do not alter WebA or shared UI with WebA impact.
- Preserve all existing features, IDs, mock records, Orders, Entitlements, Attempts, Results, and every uncommitted change. Never reset, clean, restore, or overwrite working-tree data.
- No live API, PostgreSQL, production migration, or payment gateway before explicit approval. Keep prototype routes disabled.
- Use the Main Agent only; read only the relevant files; use RTK for supported terminal commands; prefer targeted tests and do not repeat Browser flows/builds that already have evidence.
- Do not treat hidden mock UI controls as server-side authorization. Record browser evidence and limits explicitly; stop on a blocker rather than widening scope.
