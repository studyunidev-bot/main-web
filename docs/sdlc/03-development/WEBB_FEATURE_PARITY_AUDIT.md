# WebB Feature Parity Audit (Phase 1)

**Scope:** Read-only comparison of Git `HEAD`, the current Working Tree, untracked WebB files, and the existing `WEBB_MOCKUP_STRUCTURE_AUDIT.md`. No application source was changed for this audit. WebA is excluded.

**Evidence rule:** `Moved` means the current tree contains a corresponding destination/source owner, not that browser behavior is proven. Any action requiring interaction, persistence, or permissions remains `Unverified` until runtime evidence exists. Git `HEAD` is the baseline requested for this audit; the earlier structure-audit document contains pre-refactor route and behavior notes, but not a complete screenshot/action capture for every screen.

## Executive result

- Current route inventory: 25 `/webb` page files, including 20 Admin route aliases/screens documented in the earlier audit. Route inventory is source evidence only; this audit did not run routes or Browser E2E.
- Matrix rows: 39 (Admin: 25; Student/Public: 14).
- Status counts: Preserved 0; Moved 24; Missing 0 confirmed; Hidden 0 confirmed; Broken 3; Unverified 12.
- “0 confirmed missing” does not mean parity is complete. Twenty rows need runtime or deeper action-by-action comparison. No action is marked PASS based on component existence alone.

## Admin feature parity matrix

| Module / screen / feature / action | Git HEAD evidence | Current evidence | Status | Limitation / impact | Follow-up |
|---|---|---|---|---|---|
| Admin route aliases and screen selection | `src/app/webb/admin/**/page.tsx`; `WebBAdminDemo.tsx` screen conditions | Same route files plus `WebBAdminDemo.tsx`, `admin/AdminSection.tsx` | Moved | 20 aliases/routes documented in structure audit; route targets and query defaults not re-exercised in this phase. Medium | Browser smoke each route and compare selected tab/query defaults. |
| Dashboard metrics and overview | `WebBAdminDemo.tsx` overview/metrics section | `admin/AdminOverviewScreen.tsx`, `WebBDashboardMetrics.tsx`, `admin/admin-results-model.ts` | Moved | Source owner exists; metric values, filters, and links not runtime compared. High | Compare fixture totals, date filters, navigation, and empty states. |
| Orders table, search, filters, detail, export | `WebBAdminDemo.tsx` order table and `orderTabs` | `admin/AdminOrdersScreen.tsx`; order projections/actions in `admin/order-projection.ts`, `admin/mock-order-actions.ts` | Moved | Table/action parity and canonical-vs-fixture separation need interaction checks. High | Test search/status/date/pagination/detail/export and each row action. |
| Payment table, provider check, webhook filters/actions | `WebBAdminDemo.tsx` payment section, webhook filters and buttons | `admin/AdminPaymentsScreen.tsx`, `payment-projection.ts` | Moved | Provider display is still mock; filter, webhook, and error behavior not compared. High | Verify filters, simulation labels, and persisted event projection. |
| Finance summary, charts, fee calculations | `WebBAdminDemo.tsx`, `order-model.ts` in HEAD | `admin/AdminFinanceScreen.tsx`, `admin/order-model.ts` | Moved | Formulas extracted; no visual/fixture total comparison in this audit. High | Compare each aggregate and date range against HEAD fixtures. |
| Product list and product actions | `WebBAdminDemo.tsx` products section and product handlers | `WebBAdminProductsScreen.tsx`, `admin/CatalogSetManagement.tsx`, `admin/catalog-actions.ts` | Moved | Current state has multiple product/catalog data sources; edit/delete/persist parity unverified. High | Exercise create/edit/close-sale and reload against the same IDs. |
| Exam catalog family/set navigation | `WebBExamCatalog.tsx` in HEAD; `/webb/admin/exam-catalog/**` routes | Current `WebBExamCatalog.tsx`, `CatalogFamilyBrowser.tsx`, `CatalogSetManagement.tsx` | Moved | File split is evident, but family/set selection and return navigation not compared. High | Exercise all family/set routes, browser back, selection defaults. |
| Catalog packages/offers CRUD, pricing, sale state | `WebBExamCatalog.tsx` and `webb-exam-catalog-data.ts` | `WebBOfferModal.tsx`, `WebBPartModal.tsx`, `WebBFamilyContentModal.tsx`, `admin/catalog-store.ts`, `admin/catalog-actions.ts` | Moved | Offer-level status is separate from global product availability used by Student (see special audit below). High | Test offer CRUD, persistence, and derived Student readiness. |
| Exam sets and package/part management | `WebBExamCatalog.tsx`; set and part handlers in HEAD | `CatalogSetManagement.tsx`, `WebBPartModal.tsx`, `admin/catalog-store.ts` | Moved | CRUD, validation, stable ID joins, and consequences for existing purchases not runtime proven. High | Test add/edit/remove set/part and preserve purchased references. |
| Publication and content readiness | `WebBExamCatalog.tsx`, Admin product/content status fields | `mock-publication.ts`, `admin/catalog-store.ts`, `admin/client-readiness-model.ts`, `WebBAdminContentScreen.tsx` | Broken | Product/offer/set publication contracts are not unified; Student checks global flags while Admin catalog edits offers/set state. High | Define one derived readiness rule and test all status combinations before changing behavior. |
| Real exam management and tabs | `WebBAdminDemo.tsx` real-exams / exam-management sections and tab state | `admin/AdminExamManagementHeader.tsx`, `WebBAdminContentScreen.tsx`, `WebBAdminSolutionsScreen.tsx`, `admin/useAdminExamContent.ts` | Moved | Tabs are mapped in `AdminSection.tsx`; rendering/action parity not confirmed. High | Check overview/content/offers/access/activity/results/solutions per role. |
| Trial exam management | `WebBAdminDemo.tsx` trial-exams state and section conditions | `WebBAdminDemo.tsx`, `AdminSection.tsx`, `useAdminExamContent.ts` | Moved | Trial/real storage separation and uploads require runtime validation. High | Verify separate trial keys, upload, save, and publication. |
| Exam document upload/edit/delete | `WebBAdminDemo.tsx` save/document handlers | `admin/admin-mutations.ts`, `AdminModals.tsx`, `WebBImagePreviewModal.tsx` | Moved | File persistence, validation, and action results are not equivalent to durable server storage; browser behavior unverified. High | Test accepted/rejected files, replace/delete, reload. |
| Exam section settings and question counts | `WebBAdminDemo.tsx` `saveSectionSettings` and settings draft | `admin/useAdminExamContent.ts` | Moved | Extracted hook includes equivalent named operations, but bounds and resulting plans not compared to HEAD for every product. High | Compare question/duration/choice validation and calculated plan. |
| Answer keys, scoring rules, TGAT3 rules | `WebBAdminDemo.tsx`, `WebBTGAT3AnswerKeyManager.tsx`, `tgat3-scoring.ts` | `admin/useAdminExamContent.ts`, `admin/admin-mutations.ts`, `student/exam-version-snapshot.ts` | Unverified | Snapshot/version work exists, but editor state, validation, scoring and published versions not interaction-tested. Critical | Verify save/reopen per version and score using pinned answer key. |
| Solutions and media management | `WebBAdminDemo.tsx` solution list/editor | `WebBAdminSolutionsScreen.tsx`, `admin/AdminModals.tsx`, `admin-mutations.ts`, `mock-publication.ts` | Moved | Filtering/publication by product/set/version changed structurally; CRUD and access timing not browser-tested. High | Test create/edit/delete, scoped visibility, and legacy labels. |
| Results and ranking reports | `WebBAdminDemo.tsx` results/ranking/detail report | `WebBAdminResultsScreen.tsx`, `admin/admin-results-model.ts`, `admin/owner-projection.ts` | Moved | Fixture and canonical projections now compose; totals and report detail parity not runtime compared. High | Compare fixed fixture rows plus canonical rows; verify filters/export/details. |
| Student/member table, search, detail, edit/delete | `WebBAdminDemo.tsx` students section and delete handler | `admin/AdminStudentsScreen.tsx`, `admin/owner-projection.ts`, `admin/admin-mutations.ts` | Moved | Anonymization/legacy joins introduced; exact modal validation and deletion effects need comparison. Critical | Test each action with fixture and canonical student, preserve linked history. |
| Entitlements/manual grants | `WebBAdminDemo.tsx` entitlement section and modal | `admin/AdminEntitlementsScreen.tsx`, `admin/mock-order-actions.ts` | Moved | Canonical purchase identity and fixture grants differ; permissions and persistence not runtime verified. Critical | Verify grant/revoke and student visibility by stable purchase ID. |
| Attempts, pause/recalculate/detail actions | `WebBAdminDemo.tsx` attempts table and handlers | `admin/AdminAttemptsScreen.tsx`, `demo-store.ts` fixture operations | Moved | Canonical attempts are protected from fixture-only mutations by source guards; complete action parity not proven. High | Test each action against fixture and canonical attempts. |
| Retry approvals: approve/reject/create case | `WebBExamApprovals.tsx` and retry handling in HEAD | `WebBExamApprovals.tsx`, `admin/fixture-approval-operations.ts`, `student/retry-command.ts` | Moved | Canonical and legacy branches now differ; no full runtime parity proof. Critical | Test pending/approved/rejected, legacy ticket, canonical ticket, duplicate decisions. |
| Admin users and role/permission editor | `WebBAdminDemo.tsx` admins section and `defaultRolePermissions` | `admin/AdminUsersScreen.tsx`, `admin/AdminSection.tsx`, `admin/mock-access.ts` | Moved | Role mapping and disabled fieldsets are in source; every role × action combination remains unverified. Critical | Permission matrix test for all roles and routes/actions. |
| Admin audit log, search/filter/CSV | `WebBAdminDemo.tsx` audit query/filter/export | `admin/AdminAuditScreen.tsx`, `AdminAuditTable.tsx` | Moved | Search/filter/export state now resides in destination. Prior audit reports focused checks, but HEAD comparison and current runtime not repeated here. Medium | Compare CSV headings/order and actor/action filter behavior. |
| Settings, social/home, sales toggle, reset | `WebBAdminDemo.tsx` settings and reset controls | `admin/AdminSettingsScreen.tsx`, `demo-store.ts` | Unverified | Settings moved; reset has destructive breadth and must preserve intended WebB-only scope. High | Test each setting persistence; inspect reset target list without executing reset. |
| Shared Admin menu/submenu and route visibility | `WebBAdminAccess.tsx`, `WebBAdminDemo.tsx` navigation in HEAD | `WebBAdminAccess.tsx`, `AdminSection.tsx`, routes in `src/app/webb/admin/` | Unverified | Role-aware sections exist; menu visibility, deep links and direct-route denial need runtime comparison. Critical | Test menus and direct route access by role. |
| Table primitives, pagination, select, forms/modals | `WebBAdminTable.tsx`, `AdminSelect`, inline form/modal markup in HEAD | Same primitives plus `AdminModals.tsx` and extracted screens | Unverified | Component presence does not prove same defaults, validation, keyboard behavior, action labels or pagination. Medium | Per-screen control inventory and interaction regression. |

## Student and public feature parity matrix

| Module / screen / feature / action | Git HEAD evidence | Current evidence | Status | Limitation / impact | Follow-up |
|---|---|---|---|---|---|
| Public home, subject details, navigation | `WebBHome.tsx`, `WebBSubjectDetails.tsx`, route pages | Same files plus `PublicShell.tsx` | Unverified | Mostly retained in place; shell/session edits affect shared WebB navigation. No route or visual comparison performed. Medium | Smoke current routes and compare HEAD navigation/labels. |
| Registration, step 3 subject selection | `WebBRegistrationFlow.tsx`, `WebBSubjectPurchaseFlow.tsx` | Same files, `student/mock-registration.ts`, `enrollment-model.ts` | Broken | Student readiness can disagree with Admin offer readiness (details below). Registration draft/validation/runtime parity unverified. Critical | Test draft restore, validation, selected-set and intended-subject behavior. |
| Login, account, session, logout | `WebBAccount.tsx`, `WebBRootSessionGuard.tsx`, `WebBAdminAccess.tsx` | Same plus `student/mock-session.ts`, `admin/mock-access.ts` | Unverified | Legacy flags intentionally remain; current route/permission behavior needs browser verification. Critical | Test legacy account/session and direct protected routes. |
| Profile and avatar | `WebBStudentArea.tsx`/`WebBRegistrationFlow.tsx` in HEAD | `student/StudentProfile.tsx`, `StudentAvatar.tsx`, `mock-profile.ts` | Moved | Component and persistence adapters exist; validation/save/reload parity is not proven in this audit. Medium | Compare profile fields, avatar, legacy account keys and reload. |
| Catalog, product/set selection | `WebBSubjectPurchaseFlow.tsx`, catalog fixtures | `WebBSubjectPurchaseFlow.tsx`, `student/enrollment-model.ts`, `webb-exam-catalog-data.ts` | Broken | Readiness rule differs from Admin offer status; TGAT may appear unavailable when offer is open. Critical | Exercise each Product/Set/Offer status combination. |
| Checkout, order creation, profile snapshot | `WebBCheckout.tsx`, `mock-checkout` path | `WebBCheckout.tsx`, `student/checkout-profile.ts`, `demo-store.ts` | Unverified | Stable order/purchase IDs and order snapshot exist; direct checkout vs subject-purchase behavior and duplicate protection not fully compared. Critical | Test both checkout entry paths, amount, owner ID, order snapshot. |
| Mock payment and QR modal | `WebBPaymentQrModal.tsx`, Checkout and SubjectPurchase handlers | Same with four test outcomes and central order status operations | Unverified | Browser test did not reach modal in earlier runs; later harness passed Login/TGAT selection only. No payment outcome browser proof. Critical | Test Pending→Paid/Failed/Cancelled/Expired and entitlement side effects. |
| Purchase list and entitlement access | `WebBMyPurchases.tsx`, `demo-store.ts` | Same plus canonical purchase projection/identity | Unverified | ID-based ownership, refunds and legacy fallback exist in source; student/admin persistence parity unproven. Critical | Verify same canonical order/purchase appears in Student and Admin. |
| Exam rules/room, answers/timer/submit | `WebBExam.tsx`, Student area | `WebBExam.tsx`, `student/ExamRoom.tsx`, `exam-commands.ts`, state adapters | Moved | Version snapshot and command boundary exist, but question rendering, timer, interruption/recovery and submit not re-run. Critical | Browser test authorized start, save/reload, timeout, submit. |
| Results, ranking, reports | `WebBStudentArea.tsx`, `WebBFullAnalysisPdfReport.tsx` | `student/StudentResults.tsx`, `Ranking.tsx`, `result-model.ts`, report file | Moved | Results projection and fixture/canonical distinction exist; score/detail/ranking parity not end-to-end verified. High | Compare score by version, filters, ranking and report output. |
| Solutions/video/PDF access | `WebBStudentArea.tsx`, static/current solution data | `student/StudentSolutions.tsx`, `mock-admin-content.ts`, `mock-publication.ts` | Unverified | Client bridge validates Admin-authored content; publication timing/version parity needs browser test. High | Test access before/after submit and publication by version. |
| Retry request and reattempt | `WebBExamApprovals.tsx` and Client request flow in HEAD | `student/retry-request-store.ts`, `retry-command.ts`, approvals operations | Unverified | Canonical retry uses purchase ID; legacy path remains separate. No full Student→Admin→Student cycle verified. Critical | Test request, approval/reject, one reattempt, old attempt preservation. |
| Refund and access revocation | `WebBAdminDemo.tsx`/orders refund action and Student purchase checks | `admin/mock-order-actions.ts`, `demo-store.ts`, purchase entitlement filter | Unverified | Source blocks refunded entitlements; no browser proof that Student loses access while history remains. Critical | Test refund on isolated order and preserve result/history. |
| Legacy browser data migration/session compatibility | Legacy reads in `demo-store.ts`, `WebBFlow.tsx`, Student/Admin stores in HEAD | `mock-storage.ts`, `canonical-identity.ts`, migration helpers and guarded reads | Moved | Prior audit has focused legacy session/result migration checks, but full order/profile/retry compatibility is incomplete. High | Validate known legacy shapes read-only, then migration tests on copies. |

## Catalog / Offer / Publication: source-level finding

These checks come from different stored contracts:

1. Admin Catalog persists family/set/package/offer state under `webb-admin-mock:exam-catalog-v2` (`webb-exam-catalog-data.ts`, `admin/catalog-store.ts`). Offer and family state are explicit (`open` / `draft`).
2. Catalog projection synchronizes offer status into `webb-admin-mock:products`; `catalog-store.ts` only maps a product to `เปิดขาย` when both family and offer state are `open` (around lines 80–109).
3. Student purchase visibility does not query the selected set/offer. `WebBSubjectPurchaseFlow.tsx` derives `tgatAvailable` from global sales, `productAvailability().get("tgat-full")`, and `isDemoContentPublished("tgat-full")` (around line 111); Set A additionally requires a supplied exam plan (around lines 343–359).
4. Publication state is also stored separately through the version-scoped `mock-publication.ts` contract.

**Finding:** source contains a cross-level readiness dependency. A set/offer can be open in Catalog while Student remains hidden if the aggregate product status/content flag or global sales flag is closed/stale. The reverse risk also exists if the aggregate product is open while a particular offer is draft. This is a **Broken source contract** in the current tree. Whether it is a regression introduced after HEAD or existed in HEAD cannot be conclusively established from the source comparison performed so far; the older structure audit documents the discrepancy between subject-purchase price/availability and Admin examples, but not exact status transitions. No stored user data was read or changed during this audit.

**Existing buyer risk:** purchase/entitlement records pin product, set and version; current purchase filtering rejects refunded entitlements. The source suggests status changes should not mutate old attempt snapshots, but no runtime test was run to prove a set/offer closure leaves existing attempts/results/solutions intact.

## Architecture and data risks found by source review

- The current operational data path remains browser storage. `mock-storage.ts`, `admin/useAdminMockData.ts`, `student/mock-exam-state.ts`, and `demo-store.ts` remain persistence owners; no production repository/API adapter is selected by the UI.
- `src/app/api/webb/**` is prototype-disabled per existing route tests/docs; its presence is not a live API. `webb-client-api.ts` / `admin/webb-admin-api.ts` are scaffolding only until wired and authorized.
- There are parallel fixture and canonical projections for Admin students/orders/results. `owner-projection.ts` and `order-projection.ts` join those views; mistaken matching by display name/reference remains a risk, hence stable IDs must remain authoritative.
- Legacy client retry tickets and Admin fixture tickets are separate storage paths; canonical retry has stronger purchase-ID linkage. Do not merge by label/name without migration evidence.
- Exam version snapshot captures document section metadata/references and answer key. The supplied exam content is PDF-backed; snapshot does not copy the PDF bytes into immutable storage. Long-term API/database design must pin content object/version identifiers or hashes, not assume a file path is immutable.
- `prisma/schema.prisma`, shared login/header/sidebar and API route files are outside this phase’s modification scope; they were not changed in this audit.

## Counts and confidence

Counts use the 39 matrix rows above, each row representing one coherent screen/feature cluster rather than every button/cell.

| Status | Count | Interpretation |
|---|---:|---|
| Preserved | 0 | No full feature row has source + runtime evidence sufficient to certify unchanged behavior. |
| Moved | 24 | A current destination owner is identified; this does not certify its actions. |
| Missing | 0 confirmed | No feature was proven absent from all current source locations. |
| Hidden | 0 confirmed | No feature was proven hidden in all routes/roles; role-specific visibility still requires runtime checks. |
| Broken | 3 | Catalog/Offer/Product/Publication readiness can hide a purchasable offer; Student Registration and Catalog both inherit this broken readiness rule. |
| Unverified | 12 | Interaction, permission, persistence, or exact before/after parity still lacks evidence. |

**Limit:** “Missing 0” is not a clean bill of health; this audit has not exhaustively executed every historical action. Counts must be updated if later per-action comparison proves a hidden or missing feature.

## Browser/runtime verification still required

This statement records the Phase 1 audit state. Phase 2B runtime evidence and updated pending items are documented at the end of this file.

Priority Browser checks after approval to enter Phase 2:

1. Admin route and role matrix: each route, menu visibility, direct URL, add/edit/approve gates.
2. Catalog CRUD/publication: family→set→offer→product projections, refresh/reload, Student availability.
3. Admin tables and modals: filters/search/pagination, create/edit/delete/detail/export and validation.
4. Student purchase/payment: both checkout entry paths, pending order, four mock outcomes, one entitlement only on success.
5. Student/Admin consistency: same Order/Purchase IDs, owner, version, refund status and audit row.
6. Exam lifecycle: version snapshot, reload/recovery, submit/result/solution/retry; refund access while preserving history.
7. Legacy account/session and old stored records on isolated browser profiles/copies.

## Phase 2–5 plan, ordered

1. **Restore parity first:** for every Unverified/Broken matrix row, establish the HEAD interaction contract and current route/handler. Fix only proven Missing/Hidden/Broken behavior; add focused regressions. Do not remove fixture/example screens until their replacement is accepted.
2. **Unify readiness rules:** define a pure, testable rule taking family, set, offer, product, file/content publication and sales state. Separate “available for new sale” from “owned access”; never revoke previously purchased entitlements by changing catalog state. Approve any ambiguous business rule before changing it.
3. **Data-driven domain:** define stable domain IDs/relations and validated models for Student, Product, Set, Offer, Version, Order, Purchase/Entitlement, Payment, Attempt, Result, Solution publication and Refund. Keep UI labels/presentation out of domain status transitions.
4. **Separate fixtures:** move fixtures to explicit development/test seeds and define Mock Repository adapters. Keep mock payment simulator development/test-only and guard against production use.
5. **Repository/API boundary:** UI calls application use cases; use cases depend on repository interfaces; add API adapter behind configuration/feature gate. Keep the disabled prototype endpoints disabled until contract/authentication/transaction behavior is approved.
6. **PostgreSQL/Prisma preparation:** map relations, uniqueness, ownership, version snapshots and legacy migration with dry-run reconciliation tests; do not run production migration.
7. **Regression gate:** run focused route/action tests, Student/Admin consistency tests, multi-tab/legacy tests, then TypeScript/build and Browser flows. API connection requires a separate explicit approval after this gate.

## Phase 2A source update — 2026-11-01

- The three Broken matrix entries (Catalog/Offer/Publication, Student Registration, Student Catalog) shared one readiness-contract issue. A common predicate now checks family and matching offer status, global sales, product override, content publication, and supplied exam. Student selection, Checkout, and Admin Catalog readiness use that predicate. Phase 2B provides runtime evidence for TGAT Set A availability and mock purchase; exact persisted status projection by ID remains pending.
- Student in-page view/part navigation and Registration steps now write history entries and restore URL state on `popstate`. Admin exam tabs, products/sets, and table/detail context are represented in query parameters; Admin Catalog set detail reads its tab/product query. Admin auth redirects preserve the requested WebB Admin URL.
- Targeted regression coverage and TypeScript results are recorded in `WEBB_ROUTE_AUDIT.md`. The Phase 1 status counts above remain historical source-audit counts and are not runtime recertification.

## Phase 2B Runtime Supplement — 2026-11-01

The counts above remain the historical Phase 1 source-audit counts. Runtime checks below add evidence for specific interactions only; they do not certify every feature in a row.

| Area | Phase 2B evidence | Status after this check |
|---|---|---|
| WebB routes and auth callback | Existing Chrome CDP + dev server; 52 route/auth/history/permission checks passed, 0 Browser console errors. See `WEBB_ROUTE_AUDIT.md` for paths and limits. | Partially verified; detail/ranking and some query refresh contexts remain pending |
| Admin role navigation | Support hides Finance and shows Students; Finance shows Finance and hides Students. Direct Finance URL under Support renders no Finance main content. | Menu visibility verified; server-side enforcement and denial UX pending |
| Catalog readiness | Student Registration shows TGAT Set A enabled; Admin catalog detail renders `Full TGAT`; a mock order can be created from the offer. | Sale path verified; exact Product/Set/Offer/Publication projection by stable IDs across Student/Admin remains pending |
| Mock Payment Success | Browser click produced Order `รอชำระ` → `สำเร็จ`, exactly one linked entitlement, and the same state after reload. | Verified in isolated mock BrowserContext |
| Mock Payment Failed | Browser click produced Order `รอชำระ` → `ไม่สำเร็จ`, zero linked entitlements, and the same state after reload. | Verified in isolated mock BrowserContext |
| Mock Payment Cancelled | Browser click produced Order `รอชำระ` → `ยกเลิก`, zero linked entitlements, and the same state after reload. | Verified in isolated mock BrowserContext |
| Mock Payment Expired | Browser click produced Order `รอชำระ` → `หมดอายุ`, zero linked entitlements, and the same state after reload. | Verified in isolated mock BrowserContext |
| Non-success payment result UI | Browser testing found that non-success outcomes changed state to step 6 without a completed order, causing the purchase screen to render blank. `WebBSubjectPurchaseFlow.tsx` now renders the outcome, Order reference, and return actions; QR and countdown state are cleared. Failed/Cancelled/Expired Browser flows passed after the fix. | Broken UI restored and Browser-verified |

### Phase 2B verification results

- Targeted WebB tests: **25 passed, 0 failed** (`checkout-mock`, `catalog-readiness`, `page-routing`, prototype API guards, Admin access, canonical projection, and Admin projection), using `node --experimental-strip-types --test` as defined by the repository's test runner.
- TypeScript: `npx tsc --noEmit --incremental false --pretty false` passed.
- Production Build: `npm run build` passed. This compiled the application but did not enable or call the prototype API, PostgreSQL, or a payment gateway.
- Browser runs used existing Chrome and dev server with disposable isolated BrowserContexts. No existing LocalStorage/profile data was reset or accessed.
- The first targeted test invocation omitted Node's TypeScript stripping flag and failed to load `.ts` modules (`ERR_UNKNOWN_FILE_EXTENSION`); rerunning the same tests with the repository-supported flag passed. This was a test invocation issue, not a failed test assertion.

### Still Unverified before Phase 3

- Admin CRUD and actions: add/edit/delete/approve, validation, search/filter/sort/pagination, export, settings persistence, and reset scope.
- Admin Answer Key/scoring/version snapshots and the effect of version changes on existing Attempts/Results.
- Student/Admin projection equality for the same Order/Purchase/Entitlement IDs, including owner and version snapshot.
- Exam start, answer persistence, reload/recovery, submit, scoring, Results, and Solution access/publication.
- Retry request → Admin approval/rejection → reattempt while preserving the original Attempt/Result.
- Refund processing, Student access revocation, and retained historical Result/Attempt.
- Actual legacy sign-in/session/logout behavior and multiple-tab consistency.
- Catalog CRUD/publication controls and exact Product, Set, Package, Offer, and publication state projection across Admin and Student by stable IDs. The runtime check proved that TGAT Set A was purchasable, but did not compare each stored status field or exercise catalog mutations.

Phase 3 remains gated on closing or explicitly accepting these items and on separate user approval to begin API integration. No live API, database, or payment integration was started in Phase 2B.

## Phase 2C Batch 1 — Admin Catalog CRUD Supplement (2026-11-01)

Scope is limited to Products, Exam Sets, Packages/Offers, their Student projection, and relevant role actions. Browser interactions used the existing CDP Chrome instance with a disposable BrowserContext; no existing profile or mock data was reset. This supplement does not certify unrelated Admin modules.

| Feature / action | Baseline and current evidence | Result | Impact / remaining verification |
|---|---|---|---|
| Offer/Package list and create form | HEAD `WebBExamCatalog.tsx` offer handlers; current `admin/CatalogSetManagement.tsx`, `WebBOfferModal.tsx`, `admin/catalog-actions.ts` | PASS: list and create control rendered; required-name validation blocked an empty save in the prior isolated Browser run | Browser harness now also checks sale-status mutation, but the latest run output was not retained; that added check is Unverified |
| Offer create and linked IDs | Current `catalog-actions.ts` projects the created offer into Admin Product and Exam Set collections; Browser harness reads those projections by ID | PASS in prior Browser evidence: new offer, Product, and Exam Set shared the generated `productId`; disposable record was subsequently deleted | Does not prove arbitrary custom Product IDs are registered in the Student catalog |
| Offer edit and delete | HEAD offer handlers compared with current `WebBOfferModal.tsx` and catalog actions | PASS in prior Browser evidence: name/prices edited, persisted across reload, delete confirmation removed the Offer and its linked projections | Cross-reference integrity for pre-existing Purchases/Entitlements after deleting a live catalog offer remains unverified; this audit used only disposable data |
| Product search, edit, persistence, and direct URL | HEAD `WebBAdminDemo.tsx` product action; current `WebBAdminProductsScreen.tsx`, `WebBAdminDemo.tsx`, and `src/app/webb/admin/[screen]/page.tsx` | FIXED and Browser-verified: the product pricing action previously wrote `view=detail&tab=offers` without rendering the detail screen. It now carries Product/Set/view/tab context into the screen and restores the detail on refresh/direct URL | Product price editing is verified for the existing shared Product ID; pagination/sort were not runtime exercised |
| Product sale state → Student availability | Current Product status editor and Student `catalog-readiness.ts` use the shared Product ID | Unverified in the most recent Browser run: the harness was extended to check close/reopen propagation, but its output was truncated/not retained. Do not count this assertion as PASS | Re-run this targeted assertion only when authorized/needed; do not repeat all CRUD interactions |
| Existing Product / Set / Offer joins | Current catalog records and Product/Exam Set projections; Browser evidence for `tgat-full` | PASS in prior Browser evidence: Offer `productId`, Admin Product ID, and Admin Exam Set `productId` all matched `tgat-full`; Student showed Full TGAT price and Set A availability for that ID | Does not verify every family, set, package, or publication combination |
| Product and catalog permissions | Current `WebBAdminAccess.tsx` permission mapping and catalog controls | PASS in prior Browser evidence: Content role saw catalog create action; Support did not | Other roles/actions and direct-route permission denial remain unverified |
| Exam Set create/delete controls | HEAD `WebBExamCatalog.tsx` and current `CatalogSetManagement.tsx` compared; no create/delete handler/action was found in either baseline or current source. Current empty-state text says “กด ‘เพิ่มชุดสอบ’” although no such action is rendered | PRE-EXISTING GAP, not proven lost in refactor | Do not invent set lifecycle/business rules in this batch. Confirm intended set creation/deletion behavior before implementing |
| Product create/delete controls | HEAD product section/handlers compared with current `WebBAdminProductsScreen.tsx`; no independent Product create/delete action was found in either | PRE-EXISTING GAP, not proven lost in refactor | Current Product screen is list/edit/status management; new create/delete semantics require product requirements |
| Search/filter/select/modal/validation coverage | Product search and Offer required-name validation were exercised; Offer price fields/edit and delete confirmation were exercised. Exam Set row selection, independent Offer filters, pagination, invalid price boundaries, keyboard/focus behavior were not all exercised | PARTIAL / UNVERIFIED | No evidence of a refactor regression for the untested controls; preserve as pending runtime checks |

### Batch 1 code and verification

- Fixed the Product pricing detail action and direct URL/refresh context in `WebBAdminProductsScreen.tsx`, `WebBAdminDemo.tsx`, and `src/app/webb/admin/[screen]/page.tsx`.
- Extended the existing `scripts/webb-payment-browser.mjs` harness with a catalog CRUD mode and checkpoints. The harness's latest sale-state extension did not yield retained output, so only previously evidenced assertions are counted as Browser-verified.
- Targeted regression tests: **8 passed, 0 failed** (`catalog-readiness`, `admin-access`, `admin-projection`, `canonical-projection`).
- TypeScript: **PASS** (`npx tsc --noEmit --incremental false --pretty false`).
- No production build was run in this batch. No API, PostgreSQL, or payment gateway was connected.

### Remaining Phase 2C work

- Reconfirm Product close/reopen → Student readiness using the existing targeted harness check and retain its output.
- Verify Exam Set selection/actions, package/offer status and publication combinations, and role matrix beyond Content/Support.
- Decide desired Product and Exam Set create/delete behavior; those controls were absent from both HEAD and current source, so they are not classified as regression losses.
- Continue with other Admin modules only in a separately scoped batch; exam management, answer keys/scoring, members, orders, approvals, reports, settings, and reset actions are outside Batch 1.

## Phase 2C Batch 2 — Catalog State, Publication & Permission (2026-11-01)

Browser checks used the existing Chrome 156 instance through CDP and a disposable BrowserContext. Admin sign-in used the built-in WebB demo credentials through the sign-in form; no auth or role storage was injected. Product status was changed only through the visible Admin Product switch and restored before the context was disposed. No payment, API, database, or user-profile data was touched.

| Case | Evidence | Result |
|---|---|---|
| Product sale status close → Student | Admin Product row showed Full TGAT / `tgat-full` open and “พร้อมซื้อและสอบใน Client”. A real CDP mouse click hit the visible `สถานะสินค้า Full TGAT` button; `webb-admin-mock:products` then recorded the same ID as `ปิดขาย`. Student displayed `ariaDisabled=true` and “ยังไม่เปิดให้บริการ”, including after reload. | PASS |
| Product sale status reopen → Student | The same Admin switch restored `tgat-full` to `เปิดขาย`; Student showed `ariaDisabled=false` and `179 บาท/ชุด`. | PASS |
| Student Set selection | Student displayed only Set A as purchasable. Clicking it selected the button. The source checkout mapping and previous Batch 1 ID check identify this as Product `tgat-full`, Offer `tgat-a-full`, Exam Set `A`. | PASS for the available Full TGAT Set A path; individual TGAT1/2/3 selection is not rendered in current Student UI |
| TGAT Product/Offer/package matrix | Admin Set A showed five offers: TGAT1 (`tgat1`), TGAT2 (`tgat2`), TGAT3 (`tgat3`), TGAT2+TGAT3 (`tgat23`), and Full TGAT (`tgat-full`). The individual offers showed the “เปิดขาย” action (not currently open); Full TGAT showed “ปิดการขาย” (currently open). | PASS for visible offer inventory/status; independent Student purchase mapping for the four component offers remains NOT TESTED because Student exposes only the Full TGAT selection |
| Product/Set/Offer publication | Browser showed Full TGAT Product content as `เผยแพร่`, Full TGAT Offer open, and Student purchasable when Product sale status was open. Admin's three individual part rows showed 0% content completion (Draft); the Full TGAT Product remains sellable because current readiness gates use Product content status and supplied exam, not each part's `contentStatus`. | PARTIAL: runtime state observed; intended rule for whether all parts must be published before selling a combined package is not specified by existing rules. No business-rule change made |
| Super Admin permission | Fresh isolated WebB demo login defaulted to Super Admin; Product status control rendered and accepted the status change. | PASS for this Product action |
| Finance permission | Changed role through the visible role selector to Finance (a downgrade), then opened the Product route directly. Main content was empty; sale control and Catalog create actions were absent. | PASS for denial of Product/Catalog controls; denial UX is blank rather than an explanatory message |
| Content / Support roles | Batch 1 Browser evidence remains: Content could see catalog create action; Support could not. No repeated CRUD checks in this batch. | PASS (prior Batch 1 evidence) |
| Exam Set empty state | Git HEAD `WebBExamCatalog.tsx` did not contain the instruction to click “เพิ่มชุดสอบ”; current split component had no corresponding button/handler. Replaced only the misleading copy with “ยังไม่มีชุดสอบในหมวดนี้”. | FIXED; targeted copy regression test PASS. Runtime empty state was not exercised because seeded TGAT sets exist |

### Batch 2 verification and remaining limits

- Browser: **6 scoped checkpoints passed, 0 console errors**. This does not represent a full CRUD or full permission-matrix run.
- Targeted tests: **9 passed, 0 failed** (`catalog-empty-state`, `catalog-readiness`, `admin-access`, `admin-projection`, `canonical-projection`). The first invocation omitted Node's required TypeScript stripping flag and failed to load `.ts` tests; the supported invocation passed.
- Product/Set/Offer identity is covered by the prior Batch 1 Browser check and the current runtime/source mapping; this batch did not mutate any Offer or Exam Set.
- Unverified: independently selling TGAT1/2/3 and TGAT2+TGAT3 to Students; publication combinations beyond the current seed; per-part Draft versus Full TGAT publication intent; empty-state visual runtime; Super Admin actions beyond Product; and role-level permissions outside the tested Catalog controls.
- No Phase 3 or live integration work was started.

## Phase 2C Batch 3 — Offer Visibility & Publication Rules (2026-11-01)

Implemented Catalog, Offer, and Exam Publication Business Rules V1 for WebB only. The rules read current Admin Product, Exam Set, Offer, and Part state from the existing mock persistence boundary. No API, PostgreSQL, migration, or payment gateway was added.

| Case | Evidence | Result |
|---|---|---|
| Shared readiness domain | `student/catalog-readiness.ts` resolves Product → Offer → Exam Set → required Parts by catalog relationships. It independently reports Product/Offer/global sale status, exam content, answer-key readiness, scoring readiness, learner solution publication, and existing entitlement. Current Admin answer-key, answer-scoring, and reviewed-answer records are checked for each question; missing, invalid, unreviewed or incomplete rows block sale. Reasons identify missing publication, content, answer, scoring, version, set, price, or relationship data. Solution publication and existing entitlement do not block new sales. | PASS: targeted regression tests |
| Publication and data validity | A new sale requires open Product, open Offer and family, global sales open, Product and Exam Set published, matching non-empty Product/Set Version, supplied exam, every Offer Part published with question count matching its exam section, complete non-empty Answer Keys and valid positive scoring weights, matching Product/Offer prices, and a valid Product/Offer/Set relationship. | PASS: targeted rules tests |
| Admin / Student / Checkout / Order consistency | Admin catalog readiness, Student cards, Product checkout and `createDemoOrder` use the same `getCatalogOfferState` domain projection. Order creation rechecks each new item under the existing lock, validates IDs/prices, stores Offer ID with Product/Set/Version and exam snapshot, and rejects incomplete content before writing. Existing Order retry and paid-entitlement handling remains identity-based. | PASS: integration tests and TypeScript |
| Student Offer visibility | Student reads every Offer and Set from the TGAT Admin catalog, showing Offer name, Admin price, covered Parts and disabled readiness reasons. Ready cards can be selected by Offer and Set; Full TGAT still uses Product `tgat-full`, Offer `tgat-a-full`, Set `A`. Existing route and URL context are unchanged. | PASS: source and regression tests; Browser NOT TESTED |
| Current seed availability | Set A has TGAT1 (`tgat1`), TGAT2 (`tgat2`), TGAT3 (`tgat3`), TGAT2+TGAT3 (`tgat23`) and Full TGAT (`tgat-full`). All three Parts remain `Draft`; therefore none of these five Offers is purchasable. The first four also have draft sale status in the seed. Full TGAT's Product/Offer are open and Product/Set publication is present, but it is blocked by all three Draft Parts. The Student UI displays each with its reason and no active buy control. | PASS: source/seed evidence; no seed publication was changed |
| B–D catalog offers | Student also projects the B–D offers present in Admin catalog data. Their offer/product/set/version/exam readiness is not complete in the current source data, so they are shown unavailable. | PASS: source projection |
| Targeted regression suite | `./scripts/test-webb.sh` covers the updated readiness/checkout tests and the existing WebB tests, including existing identity, snapshot, refund, retry, and payment behavior. | PASS: 58 unit tests and 36 domain integration tests |
| TypeScript | `npx tsc --noEmit --incremental false --pretty false` | PASS |
| Browser purchase flow, route, refresh, back/forward | Browser runtime reported no connected browsers (`browsers.list()` returned empty). No profile or mock storage was changed. | NOT TESTED; run in an available isolated BrowserContext |

### Batch 3 disposition

- Student now displays every catalog Offer, including component and package Offers, but only allows selection when the central readiness rule passes.
- Current TGAT seed data intentionally leaves every offer not purchasable because required Parts are Draft. Publish the actual Admin-authored Part content, Answer Keys, scoring rules, Product and Exam Set before expecting a sale to open.
- New Order creation fails closed and records Offer ID, Product ID, Set, Version and answer snapshot. No existing purchase, result, attempt, entitlement or snapshot was removed or rewritten by this batch.
- Current Admin answer-key/scoring/review records are keyed by Product and Set, without an explicit Version field. Orders pin the active Product/Set Version and snapshot the validated key, but a future version change needs an explicit rule or version-scoped Admin records to prove the stored key was authored for that exact version. Resolve this before Phase 3.
- Feature preservation evidence: Admin Offer management and Product projections remain in place; the Student Full TGAT mapping remains; the four Mock Payment outcomes and existing route/deep-link source are unchanged. Browser verification is still required to certify rendered route/history interactions.
- No Phase 3 or Live API work is included. Browser check is the only batch verification blocker.

## Phase 2D — Exam Version Binding & Data Integrity Audit (2026-11-01)

Source-only audit; no production source, Prisma schema, stored data, API, tests, Browser, build, or migration was changed/run. See [WEBB_VERSION_BINDING_AUDIT.md](WEBB_VERSION_BINDING_AUDIT.md) for entity mappings, evidence, and proposed contract.

- Confirmed that new mock Orders/Purchases carry Product/Offer/Set identifiers, a version label and an embedded exam snapshot; canonical Attempts can reuse the purchase snapshot and persisted score. This is partial pinning, not proof that the referenced PDF is immutable.
- Admin Answer Key, per-question scoring and review records are Product/Set scoped; TGAT3 dynamic scoring rules are Set scoped. They have no explicit Exam Version or revision reference. The attempt snapshot captures the answer key and exam-plan metadata, but not scoring rules, review evidence, or a content digest.
- Current purchased score calculation consumes the pinned Answer Key when present and stores a numeric score, but does not consume the Admin scoring-rule rows. Legacy attempts without a snapshot can fall back to the current Product/Set key; legacy versions must not be mapped to current automatically.
- `prisma/schema.prisma` has Order → Item/Purchase → Attempt/Result IDs but no Offer, Exam Version, Answer Key/rubric snapshot or version references. Its cascade delete relations require a retention-policy decision before migration because they can delete purchase/exam history.
- Proposed implementation batches and required decisions are recorded in the dedicated audit. No Phase 3 work started.
