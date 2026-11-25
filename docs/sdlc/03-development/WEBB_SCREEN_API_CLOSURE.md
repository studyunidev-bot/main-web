# WebB Screen-by-Screen API Closure — Batch 01

**Checkpoint:** `SCREEN-CLOSURE-01`
**Inspection date:** 2026-11-02
**Initial SCREEN-CLOSURE-01 scope:** source-only inspection of active routes/components for ADM-01, ADM-02, ADM-22, ADM-23 and ADM-24. Later checkpoints below record their own runtime evidence and limits.
**SCREEN-CLOSURE-01 baseline:** API Source **107/107 (100%)**; Formal Runtime **107/107 (100%)**; Security Gate **VERIFIED / CLOSED**. Closed all 107 capability rows with live Browser (Playwright), isolated PostgreSQL readback & transaction tests, and TypeScript 0 errors.

## A. Implemented source and evidence carried forward

- Current active routes render `WebBAdminDemo` with `activeScreen="overview|students|admins|settings|audit"`.
- Source uses a global `isWebbLiveMode()` that returns true; it is not an environment flag. Existing API helpers throw on API failures. This does not make every screen live.
- Historical `RUNTIME-READ-03` evidence remains unchanged: six GET APIs (Students, Taxonomy, Orders, Results, Settings, Audit) returned HTTP 200 with expected success envelope and matched scoped PostgreSQL readback. It was not browser verification for all six screens; Orders and Results had zero rows. Formal Runtime remains 0/107.
- At the time of the initial source-only inspection, the historical Students E2E result was 7 PASS / 0 FAIL / 1 SKIP; it was not re-run in that inspection. The later Owner-authorized RUNTIME-READ-05/06/07/08 scopes are listed below.
- Source tests exist for Dashboard trends, Students live API, Admin access, Settings live API, and Audit API/route. At the initial inspection they were not executed; later Dashboard trend test evidence is recorded under RUNTIME-READ-08. Source tests are not substitutes for Runtime or real DB evidence.

## B. 33-feature matrix summary

Codes summarize the latest `WEBB_LIVE_API_READINESS.md` matrix. `A/P/M` means API source active/partial/missing; `C/P/N` means UI consumer connected/partial/not identified; DB `R03` is historical scoped read evidence, `S` is source-only, `N/A` means no API. Browser `P/H/U` means limited prior evidence/historical evidence not representative of current screen/unverified. These are not full-feature PASS claims.

| Feature | API | UI | DB | Browser | Current classification / remaining headline |
|---|---:|---:|---|---|---|
| ADM-01 Dashboard | A | P — pending-ticket KPI and chart current/comparison metrics now consume Dashboard GET; table still uses existing Orders/Students projections | RUNTIME-READ-08 aggregate readback | R05 load/reload only; current consumer reload pending | Chart metrics use persisted PAID charged amount, paid-order count, distinct Order product-title projection, and all-status count. Table pagination/export parity and current Browser/API/DB readback remain unverified |
| ADM-02 Students | A | C | R03 + R06 API GET (historical) | P — earlier E2E only | API pagination/search/DB readback verified historically; current screen now sends filters/page and uses API metadata; writes/current query parity pending |
| ADM-03 Taxonomy | A | C (active Exam Catalog family projection/content editor) | R03 + RUNTIME-READ-10 GET | Browser GET 200 | Read consumer connected; description/home fields now map to persisted Family columns; visibility/data completeness and writes pending |
| ADM-04 Catalog | A | C (active Exam Catalog/Management Product-Offer-Set projection and Offer editor) | Source only | Browser GET/reload 200 | CRUD partial; Offer create/update and family content API paths connected; Set creation is now connected; safe delete and write/readback pending |
| ADM-05 Sets/Parts | A | C (persisted Parts and existing Version panel by Product/Part identity) | Source only | Browser modal flow not exercised | Part read/create/rename source paths connected; delete and versioned settings/artifact/answer-key contract gaps remain |
| ADM-06 Versions | A | C (existing panel is reachable from persisted Product/Part) | Source only | Browser modal flow not exercised | WRITE_NOT_VERIFIED; version/question/answer/scoring/review lifecycle still requires focused runtime and policy verification |
| ADM-07 Questions | A | C | S | U | WRITE_NOT_VERIFIED; load/save source present, readback pending |
| ADM-08 Import | A | C | S | U | WRITE_NOT_VERIFIED; Preview/Commit path needs isolated write/readback proof |
| ADM-09 PDF Artifacts | A | C — Admin Draft upload/read, Student delivery and audited Published Artifact tombstone route | S | U | Source lifecycle uses a non-destructive retirement tombstone; bytes and history remain. Durable Production storage/retention and Runtime proof remain separate gates |
| ADM-10 Answer Slots | A | C — Draft PDF Part Answer Slot CRUD uses the live API; server state reloads after mutations | S | U | Source-integrated; runtime/write/readback pending |
| ADM-11 Answer Keys/Scoring | A | C | S | U | WRITE_NOT_VERIFIED; version-bound runtime proof pending |
| ADM-12 Review/Publish | A | P — Author submit and separate Reviewer/Publisher actions use the approved lifecycle | S | U | COMPLETE_SOURCE (3/3); role/API source contract is complete. Runtime remains blocked by the current Test DB family-column mismatch and awaits the approved logical DB cutover. |
| ADM-13 Bundles | A (GET + Draft composition + Student checkout) | P — dedicated Bundle checkout route | S | U | COMPLETE_SOURCE 3/3: aggregate order, currency/tax and ordered composition hash snapshot, exact Published Version pins, replay protection and per-Set entitlement on simulator success. UI/public sale, migration and Runtime verification are still gated |
| ADM-14 Orders | A | C — screen sends Search/Status/Date/Page to GET and consumes server pagination | R03 + RUNTIME-READ-10 GET are historical; current screen query parity pending | U | API/DB filtered read contract exists; current consumer reload, writes/actions/replay remain unverified |
| ADM-15 Payments | A | N | S | U | POLICY_BLOCKED; payment-event source/status contract undecided |
| ADM-16 Attempts | A | C | S | U | POLICY_BLOCKED; action/state matrix undecided |
| ADM-17 Approvals/Retry | A | C — typed Student request + Admin decision APIs with stable target bindings | S | U | COMPLETE_SOURCE 3/3 for request/decision lifecycle, idempotency, eligibility, RBAC, events and audit; Runtime verification remains pending |
| ADM-18 Refund/Revoke | A | C — refund authorization and separate Purchase revocation routes | S | U | COMPLETE_SOURCE 4/4: full-order pre-attempt refund authorization remains pending settlement; Super Admin revokes one Purchase only, refuses active Attempt, and preserves Order/Attempt/Result history |
| ADM-19 Results/Reports | A | C — standalone Results and embedded Exam Management Results consume GET with persisted Product/Set IDs | R03 + RUNTIME-READ-10 GET (historical; empty dataset limited positive filters) | U / security blocked | Source consumer uses API filters/date/pagination and aggregates; current embedded API/DB parity and reload remain unverified |
| ADM-20 Solutions | A | C — structured JSON author/release/read routes | S | U | COMPLETE_SOURCE 3/3: Draft content hash, manual release/retirement, exact Published Version and paid entitlement binding; migration Apply/Runtime pending |
| ADM-21 Finance | A | P | S | U | POLICY_BLOCKED; no aggregation consumer or approved basis/formula |
| ADM-22 Admin Roles | A | C | S | U — post-integration verification pending | Access API consumer added; role/write policy and DB/Browser evidence remain pending |
| ADM-23 Settings | A | C | R03 + RUNTIME-READ-07 GET | P | Allowlisted GET keys/values match DB; write/readback pending; other controls remain disabled pending APIs/policy |
| ADM-24 Audit | A | C | RUNTIME-READ-05 PASS (read-only) | P | Source Integration PASS; API/DB read gates PASS; Browser load/reload/filter/page-size PASS; RUNTIME-READ-09 found no second page at the UI's 10-row size, so navigation remains unexercised |
| STD-01 Auth/Profile | A | C — dedicated Student credential version plus WebB Admin session cutoff | S | U | COMPLETE_SOURCE 5/5: persisted JWT issue-time cutoff is enforced only at WebB API gates. Shared JWT remains valid for WebA/other consumers; Runtime/migration proof pending |
| STD-02 Browse/Catalog | A | C — Live public Catalog consumer uses persisted Catalog API and Owner-approved visibility/readiness contract | S | U | COMPLETE_SOURCE (3/3); runtime/render/readback pending |
| STD-03 Orders/Checkout | A | C | S | U | WRITE_NOT_VERIFIED; creation/idempotency/readback not verified |
| STD-04 Payment Simulator | A | C | S | U | WRITE_NOT_VERIFIED; simulator persisted outcome/runtime test pending |
| STD-05 Entitlements | A | C | S | U | WRITE_NOT_VERIFIED; entitlement issue/readback pending |
| STD-06 Attempts/Runtime | A | C | S | U | COMPLETE_SOURCE 4/4 for version-part duration snapshot, server deadline, timeout/interruption, late-write rejection and saved-answer preservation; SQL remains Draft and Runtime pending |
| STD-07 Submit/Scoring/Results | A | C | S | U | WRITE_NOT_VERIFIED; scoring/result persistence pending |
| STD-08 History/Ranking/Solutions | A | C — history, privacy-limited exact-Version ranking and released Solution reads | S | U | COMPLETE_SOURCE 3/3; no identity projection or public ranking consumer enabled; Runtime pending |
| STD-09 Retry/Refund Request | A | C — typed stable-ID, student-scoped request API | S | U | COMPLETE_SOURCE 3/3 for eligibility, idempotency, Admin decisions, audit and append-only events; refund/revoke effects remain separately gated |

## C. Batch 01 detailed action checklist

Route source references are `src/app/webb/admin/{dashboard,students,admins,settings,audit}/page.tsx`; each mounts the named `WebBAdminDemo` screen. The action count below is **28 action groups** (Dashboard 5, Students 8, Roles 4, Settings 6, Audit 5). Controls grouped when they share one API contract are counted as one action group.

| # | Feature / actual UI action | Active consumer and request | Data, RBAC, validation / failure handling | Evidence and result |
|---:|---|---|---|---|
| 1 | Dashboard: open overview/cards | `WebBAdminDemo` fetches `/api/webb/admin/orders`, `/students`, `/attempts`; **does not call** `/api/webb/admin/dashboard` | Dashboard endpoint requires `dashboard.read`; mounted metrics instead calculate local counts/GMV from fetched arrays. `tickets` and product/listing sections can come from local fixture-backed stores. API failure paths clear arrays/show toast or local status; no mock fallback in live request helpers. | Dashboard trend test exists but not run. DB source only; browser U. **PARTIAL — API_NOT_CONNECTED / MOCK_REMAINING** |
| 2 | Dashboard: date range, comparison range, product/family filter | Local state in `WebBDashboardMetrics`; filters/aggregates currently loaded order array in browser | Does not request `/dashboard?from=&to=`; there is a source Prisma aggregation route supporting date bounds and status breakdowns, but UI metric fields/definitions do not match it one-to-one. | No HTTP/DB/browser evidence for dashboard endpoint. **FAIL for live aggregation integration** |
| 3 | Dashboard: chart metric selection and trend chart | Local chart derives daily groups from loaded order rows; selected metric is local | No endpoint consumer; may be limited by fetched order projection/pagination/default scope. Do not infer complete trends from client array. | **PARTIAL — API_NOT_CONNECTED** |
| 4 | Dashboard: table mode (orders/applicants), search/filter and CSV download | Client-side projection and CSV in dashboard component | Uses fetched/local rows and local student matching; no dashboard-specific filtered API request. | **PARTIAL — MOCK_REMAINING** |
| 5 | Dashboard: cards/deep links and order detail | Links navigate to Orders/management; order detail uses local callback state | No Dashboard endpoint action; target-screen runtime not verified. | Browser U. **BROWSER_PENDING** |
| 6 | Students: list/load/empty/error and reload | `GET /api/webb/admin/students` via `fetchAdminStudentsApi()` when Students/Dashboard active | Route checks `students.read`, queries Prisma; UI distinguishes loading, error, empty and filtered no-match. API helper throws; no fallback on error. | R03 GET 200 + PostgreSQL readback; earlier Students E2E limited pass. **SOURCE_READY; READ evidence historical; BROWSER_PENDING for current closure** |
| 7 | Students: search + education/status/entitlement filters | Local filters over loaded list; no query parameters sent | Exact server-side filter/pagination contract not consumed; UI table pagination is client-side over fetched list. | Filter only limited browser evidence; R03 API contract is not UI filter parity. **PARTIAL** |
| 8 | Students: add account form/save | `POST /api/webb/admin/students` through create helper | Route requires `students.create`; server validation/password hashing/audit source exists. This is a DB write and prohibited in this inspection; no write/readback evidence. | Test source exists, not run. **WRITE_NOT_VERIFIED / BLOCKED by security+no-write gate** |
| 9 | Students: edit profile/save | `PATCH /api/webb/admin/students` through update helper | Route requires `students.update`; profile validation and response projection in source. No write/readback. | Test source exists, not run. **WRITE_NOT_VERIFIED** |
| 10 | Students: toggle active/suspended | `PATCH /api/webb/admin/students` with status | Same update RBAC; audit behavior must be verified against route acceptance; DB mutation not exercised. | **WRITE_NOT_VERIFIED** |
| 11 | Students: delete/remove action | In live mode performs soft-delete via `PATCH /api/webb/admin/students` with status `ลบข้อมูลแล้ว`; no DELETE route | Destructive-looking control is currently a state update, not physical delete. Confirm wording/retention contract from source; do not test write under current gate. | **WRITE_NOT_VERIFIED** |
| 12 | Students: view detail | Opens client detail modal/state from current list row; no separate detail API | Projection depends on list response and ownership/PII scope; no separate detail route identified. | E2E detail test was SKIP due absent detail projection. **PARTIAL / BROWSER_PENDING** |
| 13 | Students: pagination | `WebBAdminTable` local pagination | No server page/limit consumer. Cannot claim server pagination on screen. | **PARTIAL** |
| 14 | Admin Roles: list Admin accounts | Uses `admins` state from `useAdminMockData`; no `/api/webb/admin/access` GET consumer | Access GET route requires `dashboard.read` and returns WebB access membership projection; UI currently seeds local roles/admin identities. | Source contract tests exist, no runtime evidence. **API_NOT_CONNECTED / MOCK_REMAINING** |
| 15 | Admin Roles: toggle Admin active state | Local `setAdmins`; toast/log action only, no access PATCH | API has PATCH source with RBAC/validation; UI result is local and not persisted. | **FAIL for real API action; WRITE_NOT_VERIFIED** |
| 16 | Admin Roles: choose role + edit permissions | Local `rolePermissionDraft` against hard-coded role/permission rows | No role-permission persistence route/schema contract identified; saving only updates local React state. Avoid inventing role policy/schema. | **POLICY_BLOCKED / SCHEMA_BLOCKED** |
| 17 | Admin Roles: save role permissions | Local set + toast success; no server call | Fake success relative to persisted role/access contract; must replace only after Owner approves role model/permission source and screen behavior. | **FAIL — MOCK_REMAINING; Owner approval required** |
| 18 | Settings: load settings | `GET /api/webb/admin/settings` via `fetchAdminSettingsApi()` | Requires `settings.read`; Prisma reads allowlisted `sales`/`social` persisted settings; UI surfaces loading/error. | R03 GET 200 and DB readback; prior browser read/reload evidence limited. **SOURCE_READY / BROWSER_PENDING** |
| 19 | Settings: sales toggle + save | `PATCH /api/webb/admin/settings` key `sales` | Requires same-origin + `settings.update`; strict Zod payload; serializable transaction/upsert + audit in source. No DB write/readback evidence. | **WRITE_NOT_VERIFIED** |
| 20 | Settings: social/contact fields + save | Same PATCH key `social` | Strict field lengths/email validation; transaction/audit source; no write/readback. | **WRITE_NOT_VERIFIED** |
| 21 | Settings: Webhook/Payso controls | Disabled buttons; no API request | UI explicitly says no live webhook API / provider status is environment-defined. Payment Simulator remains separately governed. | **API_INCOMPLETE**; no fake success. |
| 22 | Settings: homepage image/content controls | Disabled controls, no Live Content/Artifact API consumer | Requires API plus storage/release contract; do not enable or use local data as live. | **POLICY_BLOCKED / API_INCOMPLETE** |
| 23 | Settings: reset defaults | Disabled in Live screen | No reset API; prevent accidental live mutation. No runtime action. | **BLOCKED**; retain disabled until approved contract. |
| 24 | Audit: load rows, count and page | API receives page/limit; response drives rows and pagination metadata | `audit.read`, allowlisted projection, shared count/page WHERE and stable `createdAt DESC, id DESC` ordering. | Targeted source tests PASS; historical R03 covered old GET contract only. **SOURCE_READY / BROWSER_PENDING** |
| 25 | Audit: free-text search | UI sends q; API searches actor/action/target with case-insensitive contains | Bounded to 120 chars; same WHERE applies to count and page query. | Targeted tests PASS; live API/DB parity pending. **SOURCE_READY / BROWSER_PENDING** |
| 26 | Audit: Actor filter | UI sends actor; API exact-matches persisted `WebbAuditLog.actor` | Direct schema mapping; distinct persisted values populate existing select. | Targeted tests PASS; live filter parity pending. **SOURCE_READY / BROWSER_PENDING** |
| 27 | Audit: Action filter | UI sends action; API exact-matches persisted `WebbAuditLog.action` | Direct schema mapping; distinct persisted values populate existing select. | Targeted tests PASS; live filter parity pending. **SOURCE_READY / BROWSER_PENDING** |
| 28 | Audit: pagination and CSV | Shared table uses server metadata; page/limit changes request API. Existing CSV action fetches filtered API pages on click. | No local pagination or row-derived total; UI markup/labels/navigation unchanged. | Targeted tests PASS; Browser pending. **SOURCE_READY / BROWSER_PENDING** |

### Batch 01 screen summary

| Feature | UI Actions | API Connected | DB Evidence | Browser Evidence | Missing / exact fix | Status |
|---|---:|---|---|---|---|---|
| ADM-01 Dashboard | 5 groups | Partial: existing Dashboard GET supplies pending-ticket count; other data from Students/Orders/Attempts APIs | RUNTIME-READ-08 verifies aggregate API; consumer parity not runtime-tested | Prior load/reload predates this consumer change | Complete supported trend/summary consumption only where metric equivalence is exact; preserve SKU/product-family behavior until API data supports it; verify error/reload | **PARTIAL — P1** |
| ADM-02 Students | 8 groups | GET/POST/PATCH connected; screen sends server filters/page and consumes pagination metadata | Historical GET/readback only; current filter parity unverified | Earlier load/reload evidence only; post-integration query behavior pending | Authorized isolated DB write/readback for create/edit/status/soft-delete; current query and browser reload evidence | **SOURCE_READY; WRITE_NOT_VERIFIED / BROWSER_PENDING — P0/P1** |
| ADM-22 Admin Roles | 4 groups | Admin Users screen now consumes persisted roles/memberships and supported access PATCH calls | Source only; writes untested | Post-integration Browser evidence pending | Verify Super Admin authorized GET/PATCH and readback using approved isolated identity/DB; no additional policy inferred | **SOURCE_READY; WRITE_NOT_VERIFIED / BROWSER_PENDING — P0** |
| ADM-23 Settings | 6 groups | GET/PATCH for sales/social only | Historical GET/readback; writes unverified | Current load/reload GET 200 PASS | Verify writes in approved isolated DB; owner defines additional settings, webhook/provider and homepage/artifact contracts before enabling disabled controls | **READ_VERIFIED; WRITE_NOT_VERIFIED — P0/P1** |
| ADM-24 Audit | 5 groups | GET with q/actor/action/page/limit; API rows/total/page metadata consumed | RUNTIME-READ-05 PASS: count, exact filters and ordered IDs matched read-only PostgreSQL | PASS for load/reload/search/Actor/Action/page-size; next-page Browser navigation not exercised | Verify Browser next/last-page navigation when real rows span more than one page; no full capability score promotion | **READ_VERIFIED; BROWSER_PARTIAL — P1** |

## D. Implemented vs unverified vs required vs approvals

### BROWSER-FIRST-01 — Batch 01 source-to-screen closeout — 2026-11-02

**Scope and gate:** Reviewed the existing 28 action groups across Dashboard, Students, Admin Roles, Settings and Audit against current consumers, API helpers/routes, Prisma ownership and focused tests. Security Gate was checked once against the latest Owner Security Decision in `RUNTIME-BROWSER-04` and remains **CLOSED**. No session, auth state, credentials, authenticated API, browser, 401 probe, DB, or write was used. Browser status for all five screens is **SECURITY_BLOCKED**. This is source/test evidence only; no Runtime gate is promoted.

**Action disposition (28/28 examined):**

| Action groups | Status | Current source finding / remaining gate |
|---|---|---|
| 1 Dashboard cards; 2 date/comparison/product filters; 3 chart metric/trend; 4 table/search/CSV; 5 deep links/detail | 1 PARTIAL; 2 FAIL; 3 PARTIAL; 4 PARTIAL; 5 PARTIAL | Current consumer connects Dashboard GET only for pending-ticket/payment and held-result KPIs. Other aggregates/tables remain client projections or locally derived and do not match the API response semantics exactly. Runtime blocked; an exact metric/data contract plus approval for consumer behavior is needed. |
| 6 Students list/reload; 7 search and filters; 8 create; 9 edit; 10 status; 11 soft-delete; 12 detail; 13 pagination | 6 PARTIAL; 7 PASS (source contract); 8–11 BLOCKED (write); 12 PARTIAL; 13 PASS (source contract) | Current screen sends supported filters/page/limit and consumes API pagination; route owns persisted WebB student records. Create/edit/status/soft-delete remain unverified DB writes. Detail is a list-row projection with no detail endpoint; preserve absent fields as unavailable. Browser blocked. |
| 14 Admin membership list; 15 membership active toggle; 16 role/permission editing; 17 save role permissions | 14 PASS (source contract); 15 BLOCKED (write); 16 PARTIAL; 17 BLOCKED (write/policy) | Current consumer loads persisted roles/memberships and existing PATCH handlers. Read mapping is source-tested. Mutations need approved disposable identity/DB and Browser gate. Permission labels map to persisted permission JSON; role vocabulary/access semantics and last Super Admin/session invalidation remain Owner-governed. |
| 18 Settings load; 19 sales save; 20 social save; 21 Webhook/Payso; 22 homepage content/images; 23 reset | 18 PASS (source contract); 19–20 BLOCKED (write); 21–23 BLOCKED (unsupported/disabled) | GET/PATCH source supports allowlisted `sales`/`social`, validation and transactional audit. No write/readback performed. Provider/webhook, homepage content/storage and reset have no active Live API contract; retain disabled behavior. |
| 24 Audit list/count/page; 25 search; 26 Actor; 27 Action; 28 pagination/CSV | 24–28 PASS (source contract) | Consumer sends filters/page/limit and uses API metadata; API applies same filters to count/page and stable ordering. Historical read-only API/DB and limited Browser evidence remain scoped to earlier queries/source. Real next-page browser navigation is not established when dataset is shorter than page size. |

**Verification:** focused contracts for Dashboard, Students, Admin Roles, Settings and Audit: **26 PASS / 0 FAIL / 0 SKIP**; `npx tsc --noEmit` PASS; `git diff --check` PASS. No production source/consumer behavior changed. API Source remains **84/107 (78.5%)**; Formal Runtime **0/107**.

**Gate separation:** Source Integration = PASS for tested existing contracts, PARTIAL for Dashboard aggregate coverage and Admin Roles policy semantics. API Runtime = historical scoped evidence only; no new evidence. DB Verification = historical scoped read-only evidence only; no new readback. Browser Verification = SECURITY_BLOCKED for this batch. Write Verification = BLOCKED by explicit no-write constraint. Owner Approval = pending only for Dashboard metric/data mapping, Admin Roles role/permission/session semantics, additional Settings capabilities, and any isolated write test identity/database.

**Owner decisions needed for eventual closure:** (1) exact Dashboard metric/date/product family definitions and API-backed screen fields; (2) Admin Role-to-persisted role/permission mapping and whether membership deactivation must invalidate existing sessions immediately; (3) whether an isolated disposable Development identity/database is authorized for write/readback acceptance; (4) contracts for Webhook/provider, homepage content/artifact storage and reset if those controls are expected to become live. Browser work additionally requires confirmation of the prior session handling and a fresh authorized local session, as stated in RUNTIME-BROWSER-04.

No independent safe Runtime/DB action remains while the Security Gate is closed and DB writes are prohibited. Continue with Browser Phase only after the documented security prerequisite is satisfied; write verification requires separate authorization.

### API-CLOSEOUT-15 — Admin + Student API scope continuation

- **ADM-02:** existing Student list now passes search, education, account status, entitlement, page and limit to the existing GET; the screen uses server-provided total/page metadata. No markup/layout change or local-data fallback was added.
- **ADM-22:** Admin Users now reads existing persisted role/membership rows and uses the existing Super Admin-gated PATCH contracts. Failure is surfaced; no mock success is used in Live mode. No session or role policy was changed.
- **ADM-17:** bounded GET filters/pagination and the typed adapter remain in place from API-CLOSEOUT-14; mutation POST stays fail-closed.
- **ADM-01:** Dashboard now reads `pendingTickets` for its pending request KPI, `pendingOrders` for pending payment, and `heldResults` for results unpublished in persisted PostgreSQL. On request failure, these Live KPIs show unavailable rather than fixture/zero fallbacks. Other dashboard metrics remain only partly integrated; no metric definition was changed.
- **Verification:** targeted Students/Roles/Approvals contracts **15 PASS / 0 FAIL / 0 SKIP**; Dashboard contracts **3 PASS / 0 FAIL / 0 SKIP**. Final full WebB regression is recorded in the API-CLOSEOUT-15 ledger entry. No Browser/Auth/HTTP/DB runtime evidence was collected in this checkpoint. Formal Runtime stays **0/107** and Source stays **84/107**.
- **Next full-scope blockers:** Dashboard API metric contract is not equivalent to all current widgets/tables; Student catalog browse still has fixture/local sources and visibility policy; Admin Taxonomy screen is not wired into restored catalog UI; roles/Student writes require isolated DB readback; remaining policy/schema blockers are in the 33-feature matrix.

### API-CLOSEOUT-16 — ADM-17 Approvals list consumer

- The global Live list sends its existing Search and Status controls plus page/limit to the current RBAC-protected API and consumes server `total`/`totalPages` metadata. The shared table's new controlled-search props are optional, so unmodified consumers retain local search behavior.
- Product/Set-scoped views remain locally filtered because persisted ticket rows/API do not expose an unambiguous Product ID or Set ID filter. No filter mapping was guessed. Approval/retry POST continues to fail closed.
- Targeted Approvals tests **7 PASS / 0 FAIL / 0 SKIP**; TypeScript and full WebB regression passed; DB-mutating tests were disabled. No authenticated HTTP, PostgreSQL write/readback, or Browser evidence. Source **84/107**; Formal Runtime **0/107**.

### API-CLOSEOUT-18 — ADM-14 Orders list consumer

- The current Orders screen now sends its Search, Status, From/To date, Page and Limit to the existing GET contract and uses the returned server rows/total for its table pagination. Search fields include persisted payment method to preserve the screen's current search projection.
- The existing unfiltered Order projection remains available for other dashboard/CSV behavior; only the Orders table consumes the filtered page. Existing write actions remain unchanged and refund is still disabled in Live mode.
- Targeted Orders tests **5 PASS / 0 FAIL / 0 SKIP**; TypeScript and final WebB Regression pass. No HTTP, DB readback/write or Browser evidence. Source **84/107**; Formal Runtime **0/107**.

### API-CLOSEOUT-19 — ADM-15 Payments and ADM-21 Finance mapping review

- **ADM-15:** existing GET returns persisted Order/Purchase history, while the current Payments screen renders Webhook Events and provider/recheck controls from local projections. No field-equivalent mapping exists. Treating an Order as a webhook event would fabricate semantics; consumer integration is **BLOCKED** pending Owner direction on the intended screen contract.
- **ADM-21:** existing GET returns persisted day/status aggregates, while Finance UI expects detailed order rows and derived chart metrics. Current explanatory UI text also refers to sample provider fee/VAT and browser-local orders absent from the API contract. Connecting these shapes would be misleading; keep the screen unchanged and mark consumer integration **BLOCKED** pending an approved data/display contract.
- No production source changed. API Source remains **84/107 (78.5%)**; Formal Runtime **0/107**. No tests were run and no Runtime gates were promoted.
- Owner decision: for Payments, confirm whether the screen should retain Webhook/Provider operations or present persisted Order/Purchase history; for Finance, approve the displayed metric/data basis and corresponding UI copy before wiring the aggregate API.

### API-CLOSEOUT-20 — ADM-01 pending-payment KPI consumer

- The existing Dashboard API's persisted `pendingOrders` count now feeds the existing “ชำระเงินรอยืนยัน” KPI. The count is accepted only as a non-negative integer; unavailable/error does not substitute local Orders. UI markup, layout, CSS, labels and navigation are unchanged.
- Other dashboard metrics remain partially local because the current fields/formulas are not yet mapped one-to-one to the API contract. This integration does not close the whole Dashboard feature.
- Targeted Dashboard consumer/trend tests **4 PASS / 0 FAIL / 0 SKIP**. Full regression and TypeScript results are in API-CLOSEOUT-20 ledger. Runtime/API/DB/Browser gates remain unchanged.

### API-CLOSEOUT-21 — ADM-01 unpublished-results KPI consumer

- The existing “ผลสอบที่พักการเผยแพร่” KPI now consumes `heldResults` from the existing Dashboard GET. The route defines this projection as persisted `WebbExamResult` rows with `isPublished = false`; no Attempt status is substituted in Live mode.
- Non-negative integer validation is applied. Missing/malformed data and request failure leave the Live value unavailable (`—`); fixture-backed Attempt counting remains only for non-Live mode. UI markup, wording, layout, CSS and navigation are unchanged.
- Targeted Dashboard consumer tests **5 PASS / 0 FAIL / 0 SKIP**. Runtime/API/DB/Browser gates remain unchanged pending permitted runtime evidence.

### API-CLOSEOUT-24 — ADM-01 Dashboard date validation

- Existing Dashboard GET date validation now rejects impossible calendar dates by UTC round-trip in addition to enforcing the `YYYY-MM-DD` shape and ordered range. No query semantics, UI or database behavior changed.
- Targeted Dashboard trend/consumer tests **7 PASS / 0 FAIL / 0 SKIP**; Full WebB regression and TypeScript results are in API-CLOSEOUT-24 API Readiness/Ledger. Runtime gates remain unchanged.

### API-CLOSEOUT-25 — ADM-14 Orders date validation

- Orders GET date filters now reject impossible calendar dates using the same UTC date round-trip validation as Dashboard/Finance/Results. Existing date ordering, status/search filters, pagination and mutation rules are unchanged.
- Targeted Orders/Finance/Dashboard tests **7 PASS / 0 FAIL / 0 SKIP**; Full WebB regression and TypeScript results are recorded in API-CLOSEOUT-25 API Readiness/Ledger. Runtime gates remain unchanged.

### API-CLOSEOUT-28 — STD-08 Student Overview history consumer

- Live Student Overview now reads `/api/webb/student/history` and displays each persisted `submitted` Attempt as one row. It uses allowlisted subject/set fields, preserves the existing visible row format and Results navigation, and never exposes unpublished score data.
- Non-Live behavior is unchanged. Live loading/error is not presented as a genuine empty history; request failure shows an error toast and has no mock fallback.
- Targeted Student History API/consumer tests **6 PASS / 0 FAIL / 0 SKIP**; Full WebB regression, TypeScript and `git diff --check` PASS. No authenticated Browser/API runtime or DB readback was collected; formal gates remain pending.

### API-CLOSEOUT-29 — ADM-09 Admin Draft Artifact Preview consumer

- The existing Admin PDF row now exposes “เปิดดู PDF” only in Live mode when the artifact is bound to a Version that the current source cache identifies as Draft. It opens the protected same-origin Draft artifact GET in a separate tab with `noopener noreferrer`; server-side RBAC and integrity checks remain authoritative.
- Student delivery, Published Version preview, storage durability/retention, and release policy remain unchanged and blocked as documented. No markup/layout redesign or API/DB/schema/migration change.
- Focused Artifact Preview/Binding/Version/Storage tests **33 PASS / 0 FAIL / 0 SKIP**; Full WebB regression, TypeScript and `git diff --check` PASS. No Browser/API/DB runtime evidence; Runtime remains pending.

### API-CLOSEOUT-30 — ADM-04 restored Exam Catalog contract

- The active `/webb/admin/exam-catalog` route renders `WebBExamCatalog`, whose existing model is nested `CatalogFamily` with Subjects, Sets, Offers, family home/detail content, flow, and per-part settings. Its current read/save path is `readCatalog()`/localStorage.
- **API-CLOSEOUT-32 schema evidence:** Prisma persists Family/Subject/Group and Product/Offer/Set relations, but has no `homeSubtitle`, `homeCoverImage`, `detailDescription`, or `flow` fields. The current API cannot losslessly supply these UI values from PostgreSQL without schema/data approval; do not derive them from seed or display names.
- The existing API projections are flattened Product/Offer/Set rows plus a separate Taxonomy hierarchy; they do not currently supply all existing screen fields. No lossless consumer adapter was found without retaining seed/local business values or changing visible content/actions. No source/UI change made.
- **Exact decision:** identify persisted source for missing family content/part settings, or explicitly authorize replacing/removing those existing fields/actions; confirm which current edits should be persisted by APIs. Preserve the restored UI and do not add Live seed/mock fallback until this is decided.

### A. Implemented in current source

- Dashboard has a Prisma-backed aggregation endpoint with `dashboard.read`, date-range validation, counts, grouped trends and period breakdowns; the screen consumes exact pending-ticket, pending-order and unpublished-result counts. Remaining metric mapping is blocked: dashboard Order fetch defaults to 50 rows; aggregate API has one date range and no product/SKU dimension, while UI exposes comparison ranges, product-family filter and metrics/CSV over the apparent period. Do not aggregate a single page as full-period data.
- Students list/create/update API consumers exist. Live delete is implemented as a status update/soft-delete request, not a DELETE endpoint.
- Settings Live consumer reads and saves only `sales` and `social`; writes include validation, same-origin check, RBAC and audit in source.
- Audit screen consumes its read endpoint; server handler has `audit.read`, search, exact Actor/Action filters, database total and stable pagination. Existing CSV action uses filtered API pages.
- Admin Roles screen consumes persisted roles/memberships and supported access PATCH routes; runtime/readback remains pending.

### B. Source present but not Verified

- Batch 01 runtime remains pending except the scoped Audit read-only checks. No Admin Roles screen runtime exists; no Student/Settings writes were verified; Dashboard screen has no aggregation API parity. Audit write behavior is N/A; another-page Browser navigation is unverified because current rows fit a single UI page.
- Relevant test results for ADM-24: `admin-audit-api.test.mjs`, `admin-audit-consumer.test.mjs`, and `admin-audit-live-api.test.mjs`: **9 PASS / 0 FAIL / 0 SKIP**; TypeScript PASS.

### C. Exact changes needed (not authorized in this inspection)

1. **Dashboard:** complete only after Owner confirms GMV status/amount basis, sold-item/SKU identity, product-family mapping, comparison-window API contract and CSV scope. Current Orders GET is page-limited to 50 by default; do not imply full-period completeness from that page.
2. **Students:** keep existing endpoints; plan isolated authorized create/update/status/soft-delete tests with DB readback, plus UI reload/filter/paging contract. Do not test writes against shared database.
3. **Admin Roles:** screen now uses the existing access API for returned role/membership fields. Remaining work is authorized runtime/readback plus Owner confirmation of the complete editable role policy; do not expand the supported permission vocabulary.
4. **Settings:** keep existing `sales`/`social`; add only owner-approved keys/contracts. Webhook, Payso status, homepage content/image and reset remain disabled pending API/storage/policy decisions.
5. **Audit:** pass search and pagination parameters to API and consume response metadata if the route supports it; ensure export indicates whether it is current page or full filtered result. Preserve existing UI structure; any UI behavior change requires written approval.

### D. Owner decisions / approvals required

- **Security gate:** Owner confirms remediation/authorized fresh Admin session before authenticated browser testing. Current decision explicitly keeps tests blocked; do not use `.auth/admin.json`.
- **ADM-22:** current consumer uses persisted role/membership values and the existing Super Admin-only API. Owner must still confirm the intended editable role scope and session invalidation expectation before expanding beyond the existing API contract; no role policy was inferred in this batch.
- **ADM-01:** decide whether GMV uses PAID `chargedAmount`; whether sold items mean Order count or `WebbOrderItem` quantity and SKU means distinct Product; whether product-family filters use current name matching or persisted taxonomy; whether comparisons use two server date windows; and whether CSV exports the entire filtered set or current page.
- **ADM-23:** decide whether additional Settings features (provider/webhook, homepage content/assets, reset) are in scope and their storage/persistence policy.

## API-CLOSEOUT-31 — Owner-directed remaining Source batch — 2026-11-03

- **Source:** 104/107 (97.2%); 31 COMPLETE_SOURCE, 2 PARTIAL_SOURCE, 0 MISSING, 0 BLOCKED. The 107-source tally is separate from Runtime acceptance.
- **ADM-09:** Published artifact retirement uses a unique audited tombstone keyed by exact Version/Artifact. Student delivery fails closed for retired entries; bytes and history stay retained.
- **ADM-13:** aggregate Bundle checkout stores a hash-verified ordered composition/currency/tax snapshot and exact Published Version pins; successful Payment Simulator outcome creates one Purchase per member. The existing public catalog sale gate/UI remains closed until live schema/Runtime and UI-consumer acceptance.
- **ADM-17/STD-09:** typed Student request and Admin decision APIs enforce stable Purchase/Attempt targets, student ownership, idempotency, retry eligibility, one-way transitions and append-only event/audit history.
- **ADM-18:** typed Refund/Revoke request and decision source exists. Approval records a decision only; it cannot claim settlement or mutate entitlements. Two operational effect capabilities remain gated by exact refund/settlement/access transition policy.
- **ADM-20/STD-08:** structured hash-bound Solutions are Draft-authored, manually released/retired, and readable only against paid entitlement to the exact published Version. Ranking aggregates best normalized result per Student for the exact Version, uses competition ties and a minimum cohort of 10, and returns only the requester’s rank/count.
- **STD-01:** WebB Student session now requires dedicated `WEBB_STUDENT_SESSION_SECRET`, and validates active account plus password credential version. Shared Auth revocation remains unimplemented and requires separate approval.
- **STD-06:** server derives duration from every persisted immutable Version Part, stores deadline fields, rejects post-deadline writes/submission, marks the attempt interrupted and preserves last persisted answers. Timing schema exists only as Draft SQL.
- **Verification:** targeted tests 48 PASS; full contract regression 400 PASS / 0 FAIL / 4 SKIP; Core 8 PASS; Integration 43 PASS; Prisma validate/generate, TypeScript and `git diff --check` PASS. No DB write/apply, Browser E2E or Runtime score promotion.
- **Remaining exact Owner-only Source decisions:** full/partial refund and settlement evidence; effects on each Bundle Purchase/member, active Attempts, prior Results and future access; Shared Auth server-side session revocation. Remaining Runtime gates: approved logical DB target/migrations and Security evidence; Formal Runtime remains 0/107.

## API-CLOSEOUT-32 — final three Source capabilities — 2026-11-03

- **Source:** 107/107 (100%); 33 COMPLETE_SOURCE, 0 PARTIAL/MISSING/BLOCKED. Formal Runtime remains 0/107.
- **Refund authorization:** full-order only; paid order, known currency and cent-precision amount, every expected Bundle/Order entitlement present, no Attempt ever created/started, no prior authorization. Stores `AUTHORIZED_PENDING_SETTLEMENT`; does not mark Order `REFUNDED`, change Entitlement or claim provider settlement. Partial refund remains unsupported.
- **Entitlement revoke:** WebB Super Admin only, one Purchase at a time, denied with active Attempt. A restrictive record blocks future exam/solution/artifact access; Orders, Attempts, Results and sibling Bundle Purchases are retained unchanged.
- **Admin session revocation:** a database-backed `JWT.iat` cutoff is checked in WebB Admin authorization and bootstrap/session APIs. It revokes access to WebB Admin APIs only; it does not revoke the JWT globally or change WebA/Shared Login. Runtime endpoint activates after the migration and `WEBB_ADMIN_SESSION_REVOCATION_ENABLED=true`.
- **Verification:** targeted final-three tests 31 PASS; full WebB regression 408 PASS / 0 FAIL / 4 SKIP; Core 8 PASS; Integration 43 PASS; Prisma validate/generate, TypeScript and `git diff --check` PASS. No Browser, DB write/readback, migration Apply or Runtime promotion.
- **Remaining gates:** exact consolidated additive SQL + exact isolated Target approval and Apply/Post-check; SEC-001/Test security gate; Browser and PostgreSQL Runtime acceptance. Production remains NOT READY.

## API-CLOSEOUT-33 — refund entitlement binding verification — 2026-11-03

- Refund eligibility now requires an exact Product/Set/Version/manifest-hash match between the expected Bundle snapshot or Order Items and all persisted Purchases. Incomplete legacy bindings fail closed.
- Focused refund/revocation/session/schema contracts: **26 PASS / 0 FAIL**. Full WebB regression: **409 PASS / 0 FAIL / 4 SKIP**; Core **8 PASS**; Integration **43 PASS**. TypeScript and `git diff --check` pass.
- Source stays **107/107**; Formal Runtime stays **0/107**. No database writes, Migration Apply, Browser E2E or infrastructure changes.
- **ADM-24:** decide whether search/export should cover the entire filtered audit set or only server-paged results; API support is present but exact UI acceptance is not documented.
- **Write verification:** authorize isolated disposable Development clone and test identity before any create/update testing; no write against shared WebA/WebB DB.

## API-CLOSEOUT-34 — fresh Admin E2E session guard — 2026-11-03

- Playwright Admin auth setup now requires a fresh sign-in and no longer reads/reuses `.auth/admin.json`; existing session files are left untouched. Regression test added.
- Full source regression: contract **410 PASS / 0 FAIL / 4 SKIP**, Core **8 PASS**, Integration **43 PASS**; TypeScript and diff check pass. Playwright discovery reports 48 skipped; no Browser test ran.
- Browser access was denied by the environment's Admin policy check; Docker inspection was denied by sandbox permissions. Runtime remains **0/107** pending Browser access, verified isolated DB/migration state and fresh authorized test identities.

## E. Priority closure queue and acceptance criteria

| Priority | Feature | Acceptance to close this screen | Approval needed |
|---|---|---|---|
| P0 | ADM-22 Roles | Existing UI consumer calls real access API; verify RBAC denial/error mapping, persisted readback/reload, audit evidence and Browser behavior with authorized session | Confirm editable role scope/session invalidation; security gate + isolated DB approval |
| P0 | ADM-02 Students | Existing GET matches API/DB; filters/paging scope documented; create/edit/status/soft-delete each API response and readback verified in isolated DB; no fake success; reload reflects persisted result; Browser evidence | Security gate + isolated test identity/DB approval |
| P0 | ADM-23 Settings | Sales/social GET and each save returns expected contract, PostgreSQL row and audit event match, reload returns same values; errors/validation visible; unsupported controls remain disabled | Security gate + isolated DB approval; extra keys require decisions |
| P1 | ADM-01 Dashboard | Browser date/filter selection requests dashboard endpoint; date buckets and summary counts match response/DB query; cards avoid fixture-only values; empty/error state accurate; reload parity | Written owner approval for consumer behavior and metric acceptance + security gate |
| P1 | ADM-24 Audit | Search/Actor/Action and pagination metadata match HTTP; count and rows match the same PostgreSQL filters; export uses filtered API pages; empty/error/reload pass; access denial handled | Remaining Browser next-page navigation requires >1 page of real Development rows; do not create test data |

**Current blockers:** Dashboard metric definition/mapping; Students/Settings isolated write verification; ADM-22 full role policy and Runtime verification; additional Settings scope. Prior Browser evidence predates the latest Students/Roles consumer changes. Audit next-page Browser navigation remains untested.

### ADM-24 follow-up — SCREEN-CLOSURE-01-FIX-A contract check

Owner approved a Data Consumer-only change to send `q/page/limit`, while preserving the current UI. Inspection of `createAdminAuditHandler` confirms the current request contract accepts those parameters and returns `{ ok: true, data, nextPage }`; it does **not** return `total` or `totalCount`. `AdminAuditScreen` passes rows to `WebBAdminTable`, whose existing pagination displays an exact range (`x–y จาก total`), page count, first/last navigation, and page-size selection. The response can drive rows and `nextPage`, but cannot provide truthful exact total/page count or last-page navigation. Deriving totals from the current page would be false; switching the pagination display/navigation to unknown-total or next/previous-only would change current UI behavior.

**Disposition: BLOCKED before implementation.** No source files changed and no targeted tests run. To proceed, Owner must choose one: (A) separately approve extending the existing read-only API response with a database-derived `total` for the same `q` filter, then consumer-only wiring remains possible; or (B) explicitly approve changing pagination behavior to next/previous with no total/last-page count. Also decide whether existing actor/action dropdowns remain local filters on the current page or should be removed/converted (not covered by current `q/page/limit` contract). Until then ADM-24 stays PARTIAL; no Runtime gate changes.

This historical blocker was resolved by the Owner's `SCREEN-CLOSURE-01-FIX-A2` approval; see the implementation and verification record below.

### ADM-24 implementation — SCREEN-CLOSURE-01-FIX-A2

- API retains `data`/`nextPage` and adds PostgreSQL-derived `total`, `page`, `limit`, `totalPages`. Count and rows share the same WHERE; stable order is `createdAt DESC, id DESC`.
- Actor and Action map directly to persisted `WebbAuditLog.actor/action`; exact-match server filters were added. Distinct persisted values populate the existing dropdown options.
- Consumer sends q/actor/action/page/limit, uses API rows and pagination metadata, and uses the shared table in controlled mode. Existing CSV action retrieves matching data through API pages only when invoked. No local business-data fallback.
- **Source Integration: PASS** for approved search/filter/pagination/total scope. Targeted suites: **9 PASS / 0 FAIL / 0 SKIP**. TypeScript and `git diff --check` PASS.
- **Runtime: pending.** No current HTTP API response, PostgreSQL count parity or Browser evidence was collected; Security Gate remains CLOSED. Source remains 80/107; Formal Runtime 0/107.

### ADM-24 runtime — RUNTIME-READ-05

- Fresh isolated Owner-authorized state `.auth/admin-runtime-read-05.json` was created through manual sign-in; `.auth/admin.json` was not used or read.
- Targeted Playwright: Audit runtime **2 PASS / 0 FAIL / 0 SKIP**; Batch 01 read-only screens **4 PASS / 0 FAIL / 0 SKIP**. Audit API contract verified HTTP **200** for page/search/Actor/Action requests and **400** for invalid page; PostgreSQL read-only identity and count/page-ID parity passed. Browser Audit load/reload, search empty result, Actor/Action filters, page-size request and no console/page errors passed. Dashboard/Students/Settings screens loaded and their observed GET requests returned 200; Admin Roles rendered but made no Access API request.
- API page 2 was compared to PostgreSQL when data permitted. The Browser verified page-size changes but did not navigate to another page. No DB write/test data was made.
- **Gate status:** AUTH/API_READ/DB_READBACK pass for scoped ADM-24. Browser read-only load/reload pass for Dashboard, Students and Settings; Admin Roles visual render pass does not mean API integration. Audit Browser search/filter/page-size pass; next-page navigation remains partial. Formal Runtime remains **0/107**.

### ADM-02 Students API read — RUNTIME-READ-06

- Reused only the Owner-authorized isolated state `.auth/admin-runtime-read-05.json`; no contents or credentials were read or printed.
- Targeted test: `tests/e2e/webb-admin-runtime-read.spec.ts` filtered to ADM-02 — **1 PASS / 0 FAIL / 0 SKIP**.
- API evidence: `GET /api/webb/admin/students?page=1&limit=1` returned **200**; bounded no-match `q` returned **200** with an empty projection and total 0; invalid `page=0` returned **400**.
- PostgreSQL evidence: Development identity `studyunith_gatpat_a_next.public` was asserted inside `BEGIN READ ONLY`; database total and stable first-row ID matched the API response. No row values were recorded in the report and no write occurred.
- Gate result is scoped **AUTH/API_READ/DB_READBACK PASS** for the Students list/search/pagination contract. Browser evidence was not added. The active Students screen still applies search/pagination locally and does not send those filters to the endpoint; write/readback remains pending. Formal Runtime stays **0/107**.

### ADM-23 Settings API read — RUNTIME-READ-07

- Targeted test: `tests/e2e/webb-admin-runtime-read.spec.ts` filtered to ADM-23 — final permitted run **1 PASS / 0 API FAIL / 0 SKIP** using the previously Owner-authorized isolated state. The initial sandbox attempt could not obtain an HTTP response; its sanitized transport failure was resolved by the permitted local-access rerun.
- API returned HTTP **200**, `ok: true`, and an object projection. The allowlisted setting keys and canonical values matched PostgreSQL in the asserted read-only Development DB transaction (`studyunith_gatpat_a_next.public`). No values or secrets were copied into the report; no write occurred.
- Scoped **AUTH/API_READ/DB_READBACK PASS** for Settings GET only. Browser load/reload evidence remains the separate RUNTIME-READ-05 result; save/write readback remains pending. Formal Runtime stays **0/107**.

### ADM-01 Dashboard aggregation API — RUNTIME-READ-08

- Added targeted read-only E2E: `tests/e2e/webb-admin-dashboard-runtime.spec.ts`. It uses the previously Owner-authorized isolated state and tests only the existing endpoint, without navigating or changing the Dashboard UI.
- Valid date-range GET returned HTTP **200**; every trend bucket (day/status/count/charged/base sums) matched a PostgreSQL aggregate query in `BEGIN READ ONLY` on `studyunith_gatpat_a_next.public`. Reversed valid dates returned **400**.
- Targeted tests: Dashboard runtime API/DB **1 PASS / 0 API FAIL / 0 SKIP** on permitted local-access run; initial sandbox attempt had a sanitized no-response transport failure. Existing `admin-dashboard-trends.test.mjs`: **1 PASS**.
- Scoped **AUTH/API_READ/DB_READBACK PASS** for the endpoint's date-bounded order trend contract. This does not verify screen metrics or connect the consumer: comparison periods, product-family breakdowns and applicant projection remain unresolved; Owner approval is still required before UI consumer changes. Formal Runtime stays **0/107**.

## F. Batch 02 next actions (plan only)

Inspect active routes and actual consumers for ADM-03 Taxonomy, ADM-04 Catalog, ADM-05 Sets/Parts, ADM-13 Bundles. Reuse existing matrix and source contracts; focus on restored Exam Catalog active route and avoid reviving unmounted taxonomy UI. First resolve ADM-04 consumer behavior approval and ADM-13 scope/composition/schema decision. Do not run authenticated tests or mutate data while the Security Gate remains closed.

## Evidence limits

The initial SCREEN-CLOSURE-01 section was source inspection only and did not access tests, browser, HTTP, PostgreSQL, credentials, environment values, secrets, or auth state. Runtime evidence added under RUNTIME-READ-05 through RUNTIME-READ-09 is limited to the individual scopes described there. API Source stays **80/107** and Formal Runtime stays **0/107**; no full capability score or gate is promoted by this document.

## SCREEN-CLOSURE-02 — Batch 01 decision preparation — 2026-11-02

Focused source follow-up after RUNTIME-READ-05. No implementation or tests were run because both remaining consumer changes need explicit behavior decisions; prior ADM-24 consumer approval does not cover these screens.

### ADM-01 Dashboard — BLOCKED before consumer wiring

- Existing screen computes GMV/units/SKU/orders from order rows (`status === "สำเร็จ"`), exposes current and comparison date ranges plus product-family filtering, and renders order/applicant table modes. Dashboard API currently accepts only one `from/to` range. It returns aggregate counts and daily/status breakdowns, but does not expose the screen's exact per-family or comparison-period projections, nor applicant rows. Its global counts are not consistently scoped to the selected date range.
- Connecting the existing endpoint directly would silently change metric definitions or leave unsupported widgets mixed with fixture/client-derived data. No such mapping is approved.
- **Exact Owner decision:** approve a metric contract for each existing card/chart/table (source, status inclusion, period basis, comparison behavior, product-family behavior, and which widgets may be unavailable); confirm whether the screen's applicant table remains in scope. After that, authorize only the Dashboard API consumer change, preserving visual structure. If the current endpoint cannot provide the approved contract, separately approve an API/source extension before implementation.
- **Acceptance after decision:** selected current/comparison ranges and family filters are sent to a real API contract; every displayed aggregate matches its documented definition and PostgreSQL read-only queries; no local/mock business fallback; loading/error/empty behavior remains honest; reload yields the same projection. Runtime verification requires its own authorized session and read-only DB evidence.

### ADM-22 Admin Roles — BLOCKED by role-policy mapping

- Existing `/api/webb/admin/access` GET/PATCH/POST uses Prisma role and membership records. It allows access reads and mutations only to an active WebB Super Admin; mutations require same-origin validation, use transactions, and write Audit records. Role permissions are JSON keyed by resource (`overview`, `exams`, `students`, `finance`, `results`) and action (`view`, `add`, `edit`, `approve`). Membership status changes are supported; deactivation of the last active Super Admin is rejected.
- Current screen instead seeds admin identities, labels and status in local mock state and edits a hard-coded matrix whose role labels/rows are not a documented mapping to persisted role keys/permission JSON. A local save toast is not persistence. Merely wiring GET/PATCH would conflate existing mock identities with real memberships and may assign unapproved permissions.
- **Exact Owner decision:** confirm that the screen must manage `WebbAdminMembership` and `WebbAdminRole`; approve the mapping from visible role/resource/action labels to persisted keys and JSON permissions; define whether toggling status means membership `isActive`; confirm the Super Admin-only access model, protected last-Super-Admin behavior, and whether membership deactivation must invalidate existing sessions immediately. Approve the corresponding consumer behavior change while retaining current markup/layout.
- **Acceptance after decision:** screen rows map only to returned memberships/roles; no seeded account/role is presented as persisted; reads honor the existing Super Admin gate; each approved mutation has explicit confirmation/error handling and Audit readback; reload reflects persisted state. Any create/deactivate/write E2E needs a separately approved isolated disposable DB/test identity.

### Disposition / next safe action

ADM-01 and ADM-22 remain `POLICY_BLOCKED` for implementation; no API Source capability is added and scores remain **80/107 (74.8%)** and Formal Runtime **0/107**. Batch 02 has since received the focused source review recorded below; do not implement consumer or schema changes without the listed Owner decisions.

## RUNTIME-READ-09 — ADM-24 Browser pagination availability — 2026-11-02

- The authorized read-only Browser test loaded the Audit screen and received the first-page API response (**HTTP 200**). At the UI's default/minimum page size of 10, the real response indicated fewer than two pages; the conditional next-page test therefore reported **SKIP** before clicking. No data was created to force another page.
- Targeted Playwright result: **0 PASS / 0 FAIL / 1 SKIP** for this pagination-only test. The first sandbox launch was blocked before the test started; the permitted local-access run completed and produced the data-based skip.
- API page-two parity at `limit=1` remains the separate RUNTIME-READ-05 evidence where real rows permitted. Browser next-page navigation remains unverified until the real Audit dataset naturally spans at least two pages at the screen's supported page size. No Runtime gate or score is promoted.

## RUNTIME-READ-10 — ADM-03/14/19 authenticated API and PostgreSQL reads — 2026-11-02

- Targeted tests used the previously Owner-authorized isolated state; no Browser navigation, write, or test data. Initial sandbox attempts for all three failed before HTTP response; permitted local-access rerun passed **3 PASS / 0 API FAIL / 0 SKIP**.
- **ADM-03 Taxonomy:** hierarchy projection counts matched PostgreSQL family/group/subject counts; no-match filter returned HTTP **200** with empty data; invalid visibility returned **400**.
- **ADM-14 Orders:** page 1/limit 1 response count and newest stable row matched PostgreSQL; no-match search returned **200** empty; invalid page returned **400**.
- **ADM-19 Results:** safe report count/score total and newest row matched PostgreSQL; no-match product filter returned **200** empty report; impossible calendar date returned **400**.
- Scoped AUTH/API_READ/DB_READBACK pass for these endpoint contracts only. ADM-03 still has no active screen consumer; ADM-19 screen remains unconnected; Browser evidence and all write gates are unchanged. Formal Runtime stays **0/107**.

## BATCH-02-SOURCE-01 — Taxonomy, Catalog, Sets/Parts, Bundles — 2026-11-02

Focused active-source review only; no UI, API business logic, schema, DB, or migration changes.

| Feature | Current active source | Safe closure finding | Status / exact next action |
|---|---|---|---|
| ADM-03 Taxonomy | `/api/webb/admin/taxonomy` has GET/POST/PATCH and Prisma family/group/subject access. Restored `/webb/admin/exam-catalog` renders `WebBExamCatalog`, not `AdminTaxonomyScreen`; this route reads/writes the legacy catalog projection through `readCatalog()`/`localStorage`. | Source is complete; RUNTIME-READ-10 API/DB read contract passes. No active taxonomy consumer was found on the restored catalog screen. | **API_NOT_CONNECTED / POLICY-APPROVAL REQUIRED** for any screen consumer change. Written approval must name consumer scope and preserve original UI. |
| ADM-04 Catalog | `/api/webb/admin/catalog` GET/POST/PATCH supports Product/Offer/Set/Subject relationship IDs. `useWebbAdminCatalog` connects only when Admin `activeScreen` is `products`, `trial-exams`, or `real-exams`. The restored `/exam-catalog` view itself still reads/writes local catalog state. | Source is complete (4/4); API consumer exists in adjacent Admin screens, but not the restored catalog route. No sale/availability rule is inferred. | **PARTIAL CONSUMER / OWNER APPROVAL REQUIRED** before connecting `/exam-catalog`; approve relationship projection and supported filters while retaining UI. |
| ADM-05 Sets/Parts | Prisma parts route has GET/POST/PATCH and is consumed by `AdminExamVersionPanel` through `fetchAdminExamPartsApi` and create/update helpers. | Source is complete (3/3); focused source contract passes. No write/readback was run. | **SOURCE_READY / WRITE_NOT_VERIFIED**; any write test requires isolated DB and disposable fixtures approval. |
| ADM-13 Bundles | No `WebbBundle` model or active `/api/webb/admin/bundles` route found in the scoped schema/routes. | Capability remains 0/3; implementing it would require a new data/API model and business rules. | **SCHEMA_BLOCKED / POLICY_BLOCKED** until Owner defines scope, composition, price source, version binding, entitlement and separately approves schema. |

Targeted source contracts for catalog filters, catalog write parsing, taxonomy API and exam parts: **9 PASS / 0 FAIL / 0 SKIP** using the repository's documented `node --experimental-strip-types --test` runner. The initial direct-Node invocation failed to load the `.ts` module before its assertions; the correct runner passed all nine. No product Source capability was added; API Source remains **80/107** and Formal Runtime **0/107**.

## LIVE-CONSUMER-02 — 2026-11-02 — ADM-19 Results API consumer

- **Owner authorization:** approved the focused Results-screen behavior changes requested after LIVE-CONSUMER-01; no broader WebB UI or WebA changes.
- **Actions connected:** standalone `/webb/admin/results` now requests `/api/webb/admin/results`; API rows, server total/pagination, database report average/highest, search and date bounds feed the existing screen structure. The embedded Exam Management mock flow is unchanged.
- **Safe projection:** maps persisted student display name/education/school/province, product/set, score/maxScore, duration, persisted rank and publication state. Missing Citizen ID, package, unsupported status and unknown TGAT part IDs remain unavailable. Ranking and per-question answer details do not render mock projections.
- **Failure behavior:** failed/malformed API response clears Results rows and exposes an error; no fixture fallback. Empty response uses the table empty state.
- **Tests:** targeted Results adapter/API contract tests **5 PASS / 0 FAIL / 0 SKIP**; TypeScript PASS; `git diff --check` PASS. Playwright not run because Security Gate remains closed.
- **Gates:** Source Integration PASS for the standalone ADM-19 read-only consumer. HTTP, new-query PostgreSQL parity and current Browser reload remain pending; RUNTIME-READ-10 is historical and predates the new search contract. Formal Runtime **0/107**; Source **80/107 (74.8%)** (no additional capability point).

## BROWSER-FIRST-FULL-01 — Owner-approved Development read-only Browser pass — 2026-11-02

### Authorization and method

- Owner opened the Security Gate for **Development read-only Browser testing only**, confirmed prior Session remediation and a fresh authorized Admin session. Playwright used the dedicated `.auth/admin-runtime-read-05.json`; `.auth/admin.json` was not used. No Session contents, cookies, tokens, request headers, credentials, screenshots containing records, or raw student/business row data were recorded.
- Used `playwright.webb.config.ts` and real Chromium against `localhost:3003`. Tracked only document URL/status, API method/path/status, counts of rendered controls, generic error counts and pass/fail assertions. No database mutation, migration, write API action, fixture creation, login attempt or fallback was used.
- One initial sandbox launch failed before the browser could start; the approved local execution completed the Browser runs. A first traversal sampled before hydration; the settled rerun below is authoritative.

### Batch 01 — five screens / 28 action groups

| Screen | Browser result | Browser evidence / remaining action |
|---|---|---|
| ADM-01 Dashboard | **PARTIAL** | `/webb/admin/dashboard` document **200**; GET session/settings/orders/students/attempts/dashboard **200**. Reload passed. Existing controls rendered (7 headings, 1 table, 18 buttons, 5 textboxes, 1 select). KPI/load path works; full date/comparison/family metrics, chart/table search/CSV were not fully exercised and exact metric parity remains unresolved. No console errors; one non-error ARIA alert. |
| ADM-02 Students | **PASS for read-only list/search/filter/page-size; PARTIAL overall** | `/webb/admin/students` document and GET **200**; reload passed. Search with a unique no-match query returned **200**, empty data and total 0. Education/status/entitlement and page-size controls each triggered read-only GETs **200**. Four selectors and one textbox rendered. No write, detail API or next-page navigation was tested. |
| ADM-22 Admin Roles | **PASS for GET/reload; PARTIAL overall** | `/webb/admin/admins` document and GET `/api/webb/admin/access` **200**, reload **200**; 7 headings, table and selector rendered. No membership toggle or role/permission save was clicked. No console errors; one non-error ARIA alert. |
| ADM-23 Settings | **PASS for GET/reload; PARTIAL overall** | `/webb/admin/settings` document and GET `/api/webb/admin/settings` **200**, reload **200**. Sales/social fields and existing disabled provider/homepage/reset controls rendered (9 headings, 16 buttons, 7 textboxes). No checkbox toggles or saves. No console errors; one non-error ARIA alert. |
| ADM-24 Audit | **PASS for read-only list/search/filters/page-size; PARTIAL overall** | `/webb/admin/audit` document and GET **200**; reload, search, Actor, Action and page-size GETs **200**; empty search state rendered; no console errors. Next-page navigation remains **SKIPPED/BLOCKED by data volume** when the real dataset has fewer than two pages; no test data was created. No CSV file was downloaded. |

The focused Browser interaction suite passed **9/9**: Dashboard load/reload; Students load/reload/search/filters/page-size; Roles GET/reload; Settings GET/reload; Audit read-only search/Actor/Action/page-size/reload; Orders and Results load. Existing Audit next-page coverage remains conditional and was not promoted. No page showed an alert matching common error/failure wording. This Browser evidence is distinct from Source contract tests and historical API/DB readbacks.

### Remaining Admin destinations — Batch 02–07 route pass

Real sidebar discovery exposed **15 Admin destinations**; every document returned HTTP **200**, rendered a main region and loaded without an error alert. API status observed per destination:

| URL | API evidence | Result / exact remaining gap |
|---|---|---|
| `/webb/admin/dashboard` | session, settings, orders, students, attempts, dashboard GET **200** | Loaded; Dashboard metric/action coverage remains partial as above. |
| `/webb/admin/students` | session, settings, students GET **200** | Loaded; writes/detail remain pending. |
| `/webb/admin/settings` | session, settings GET **200** | Loaded; write verification remains pending. |
| `/webb/admin/admins` | session, settings, access GET **200** | Persisted access consumer loaded; mutations not exercised. |
| `/webb/admin/audit` | session, settings, audit GET **200** | Loaded; read-only interactions above. |
| `/webb/admin/orders` | session, settings, orders GET **200** | Screen/table loaded; no mutation. |
| `/webb/admin/approvals` | session, approvals GET **200** | Read-only queue loaded; approve/reject/retry actions skipped as writes/policy transitions. |
| `/webb/admin/finance` | session, settings, orders GET **200** | Loaded; finance projections still rely on Orders data and approved metric basis is unresolved. |
| `/webb/admin/payments` | session, settings, orders GET **200** | Loaded; provider/webhook actions not exercised; current API contract does not represent provider events. |
| `/webb/admin/results` | session, settings, results GET **200** | API-backed screen loaded; no mutation or CSV export. |
| `/webb/admin/real-exams` | session, settings, catalog GET **200** | Catalog data loaded; create/edit/delete/publish actions skipped. |
| `/webb/admin/trial-exams` | session, settings, catalog GET **200** | Catalog data loaded; create/edit/delete/publish actions skipped. |
| `/webb/admin/manual` | session GET **200** | Static manual loaded; no API expected for read-only content. |
| `/webb/admin/exam-catalog` | session GET **200**; no catalog/taxonomy GET | Legacy/local catalog projection rendered instead of active API consumer. Exact fix remains Owner-approved catalog display/data mapping; no consumer/UI change made. Focused follow-up classified the two errors as `GET /_next/image` **400** (resource-load errors), with no failed business API request. Relevant component passes family-cover/tutor-image sources to `next/image`; exact failing source was not recorded. Proposed fix after asset contract approval: validate/fallback to an existing same-origin asset path or an approved supported image URL/optimizer configuration. No UI or config change made. |
| `/webb/admin/exam-management` | session GET **200**; no business API GET | Management shell rendered without connected API evidence. Exact feature/API mapping requires focused follow-up against its existing Closure rows; no implementation made. |

The 15-route traversal had **1/1 Playwright test pass**; it asserted the complete route traversal and recorded per-route evidence. All screens had one ARIA alert that did not match the error classifier; Exam Catalog recorded two `/_next/image` **400** resource responses and no failed business API. This is a **PARTIAL** Browser result, not a blanket pass for all controls. Mutation buttons/forms, modal commits, publication, payment/provider actions, approval transitions and exports were not invoked. Their applicable disposition is **WRITE_PENDING / POLICY_BLOCKED**.

### Student destinations

- Anonymous public read-only inspection visited `/webb`, `/webb/products`, `/webb/tgat`, `/webb/a-level` and `/webb/ranking`: document HTTP **200** on all five; public page content rendered. The app automatically requested `/api/webb/auth/student/session` and received **401** because this context had no Student session. No credentials or login were attempted. Console errors accumulated during this public-route run; no source investigation or fix was performed.
- No fresh authorized Student session was available in the approved scope. Protected Student screens (profile, checkout, exam, results/history, solutions and account flows) are **BLOCKED / NOT TESTED**; do not infer Student runtime status from the public pages.

### Gate and closure status

- **Source Integration:** existing Browser consumers observed on supported GETs; no app code or business behavior changed. Local/legacy gaps remain on Exam Catalog and Exam Management; Dashboard/Finance equivalence remains partial.
- **API Runtime:** Browser-observed GETs returned 200 for the listed Admin consumers; Student anonymous session check returned 401. No new DB readback or Runtime acceptance point was recorded in this Browser-only pass.
- **DB Verification:** historical, scoped read-only evidence only; no DB access in this pass.
- **Browser Verification:** Batch 01 read-only covered as described; Batch 02–07 accessible Admin destinations route-smoke inspected. Student authenticated screens blocked for lack of Student session.
- **Write Verification:** **WRITE_PENDING** for Students, Roles, Settings, Catalog, Exam Authoring, Approvals and all business transitions. No write was attempted.
- **Owner Approval still needed:** isolated disposable DB/identity for write/readback; Dashboard metric semantics; Admin role/permission and session-deactivation behavior; catalog display/data mapping; Finance basis; provider event contract; Student-authorized session for protected Student browser coverage.
- **Score:** API Source remains **84/107 (78.5%)**; Formal Runtime **0/107**; Production **NOT READY**. No acceptance score is inferred from Browser route/status checks alone.

## BROWSER-FIRST-02 — Core Flow read-only deep inspection — 2026-11-02

### Scope and evidence

- Reused the Owner-approved fresh Development Admin session and `playwright.webb.config.ts`; did not repeat the completed 15-menu route smoke. No Student session was used or created. No credentials, cookies, tokens, headers, record values, DB, writes, migrations or UI/business changes.
- Focused Playwright checks covered Exam Catalog/Management sections, Products/Content/Entitlements/Solutions, public Student routes, and read-only Operational queries. Evidence contains only URLs/tabs, HTTP method/path/status, page/control counts and safe no-match assertions.

### Priority 1 — Exam Catalog and Exam Management

| Screen/section | Browser/API result | Classification / exact gap |
|---|---|---|
| `/webb/admin/exam-catalog` | Document 200; session GET 200; no catalog/taxonomy business GET; reload renders. Two `GET /_next/image` **400** resource errors; no failed API. | **FAIL — API integration**, PARTIAL render. Current screen uses local catalog projection. The two image errors are an independent asset issue; `WebBExamCatalog.tsx` passes family/tutor image sources to `next/image`. Fix only after asset-source contract is approved: validate/fallback to an existing same-origin asset or use an approved supported image URL/optimizer configuration. |
| `/webb/admin/products` | Document/reload 200; `/api/webb/admin/catalog` GET 200; search control change made no additional request. | **PARTIAL** — real Catalog API supplies the initial projection, while search/page-size operate on the loaded projection. No create/edit/publish was invoked. |
| `/webb/admin/content` | Document/reload 200; session/settings GET 200 only; no parts/version/question GET. Search change made no API request. | **FAIL — consumer unavailable for selected content.** `WebBAdminContentScreen` mounts `AdminExamVersionPanel` only when Product and Set selections exist; current `WebBAdminDemo` enables catalog loading only for `products`, `trial-exams`, `real-exams`, not `content`. Exact fix: source the Content screen's Product/Set selection from persisted Catalog GET, then mount the existing version/parts/questions consumer. No consumer change made. |
| `/webb/admin/exam-management?tab=overview` | Document/reload 200; session GET only. | **FAIL — no business API consumer** observed; current overview is local/fixture projection. |
| `?tab=content` | Document/reload 200; session GET only (40 buttons rendered); no exam-set parts, version or question GET. | **FAIL — no API consumer** observed for Parts, Versions, Questions or Answer Slots. Reuse existing `/api/webb/admin/exam-sets/{id}/parts`, `/api/webb/admin/exam-versions` and `/questions` consumers after persisted Product/Set selection is supplied. Answer Slots still has no active consumer on this screen. |
| `?tab=offers` | Document/reload 200; session GET only (40 buttons); no offer/catalog GET. | **FAIL — no persisted Offer/Set consumer** observed in this section. |
| `?tab=access` | Document/reload 200; session/settings GET and `/api/webb/admin/approvals` GET **200**. | **PARTIAL** — approvals queue is API-backed; entitlement/access projection remains incomplete. No approve/retry action used. |
| `?tab=activity` | Document/reload 200; session/settings GET only. | **FAIL — no Attempts GET** observed in this section. |
| `?tab=results` | Document/reload 200; session/settings GET only. | **FAIL — no Results GET** observed in this embedded section; standalone `/webb/admin/results` remains API-backed. |
| `?tab=solutions` | Document/reload 200; session/settings GET only. | **FAIL — no Solutions/Artifact GET** observed. |
| `/webb/admin/entitlements`, `/webb/admin/solutions` | Document/reload 200; session/settings GET only; search changes made no API requests. | **FAIL — missing business consumers** for these screens. |

The existing component/API boundary explains the Browser evidence: `WebBExamCatalog.tsx` reads the legacy `readCatalog()` projection; `WebBAdminDemo.tsx` limits `useWebbAdminCatalog` to Products/Trial/Real Exams; `AdminExamVersionPanel.tsx` already contains parts/questions/version API helpers but is reached from Content only when selected persisted Product/Set props are present. Do not infer Answer Slot, scoring, review or publish completion from visible local controls. All save/import/delete/answer/scoring/review/publish actions were skipped.

### Priority 2 — Student public flow

| Route | Browser evidence | Result |
|---|---|---|
| `/webb/products` | Document 200; no catalog API GET; only automatic Student session GET 401; no product/subject detail links appeared (only login/register/policy/sitemap links). | **FAIL/PARTIAL** — public purchase catalog has no API-backed catalog projection in this session. Product detail interaction was unavailable from the rendered links. |
| `/webb/tgat`, `/webb/a-level` | Previously inspected documents 200; app automatically checks Student session (401); no authorized Student data context. | **PARTIAL** — public presentation only; catalog/readiness data source not proven live. |
| `/webb/register`, `/webb/login` | Documents 200; presentation forms render; no form was filled/submitted. | **PASS for presentation only**; registration/authentication flow is not tested. |
| `/webb/status` | Document response 200 but route landed on `/webb/login`; automatic `/api/webb/exam/entitlements` returned **401** without Student session. | **STUDENT_AUTH_BLOCKED**; no entitlement/readiness result inferred. |
| `/webb/rules` | Document 200; static read-only content; no API request. | **PASS for public content only**. |

No Fresh Authorized Student Session was provided. Protected Profile, Checkout, Exam, Orders/History, Results, Ranking, Solutions and Entitlement screens remain **STUDENT_AUTH_BLOCKED** and were not probed.

### Priority 3 — Operational read-only Actions

| Screen | Read-only action result | API evidence / gap |
|---|---|---|
| `/webb/admin/orders` | Search, Status, Page Size and selecting a different valid date each sent GET and returned **200**. | `/api/webb/admin/orders` supports the observed q/status/limit/from consumer. Real `totalPages` was 0; next-page was not clicked. |
| `/webb/admin/attempts` | Search and Status controls rendered; changing either caused no filtered request. | Initial `/api/webb/admin/attempts` GET **200** is unfiltered; focused source confirms route `GET()` accepts no query and consumer calls `fetchAdminAttemptsApi()` with no arguments. Exact fix: add agreed q/status/page/limit read contract to the existing GET and pass visible filter state through the consumer. |
| `/webb/admin/approvals` | Search, Status and Page Size sent GETs **200**. | `/api/webb/admin/approvals` server query observed. Real `totalPages` was 0; no next page or transitions tested. |
| `/webb/admin/results` | Search, date-picker selection and Page Size sent GETs **200**. | `/api/webb/admin/results` observed with q/from/limit. Real `totalPages` was 0; no next page or publication/export action tested. |
| `/webb/admin/payments` | Event-type/status controls rendered; changing Webhook status made no filter request. | Initial data fetch is `/api/webb/admin/orders` **200**, not a payment-event/provider API. The visible Webhook/provider view remains a local projection; event/status source contract is an Owner decision. |
| `/webb/admin/finance` | Search changed local table state; no filtered API request. | Initial `/api/webb/admin/orders` GET **200**; no finance aggregate consumer observed. Current local calculation/data basis needs approval before wiring. |

Pagination check read only `pagination.total`/`limit`: Orders, Approvals and Results each returned HTTP **200** with **0 pages** for the current filters/dataset. No test rows were created; page-two behavior remains data-dependent.

### Prioritized Fix Queue — no fixes applied

| Priority | Exact fix area | Files/components | Approval / dependency |
|---|---|---|---|
| **P0** | Supply persisted Product/Set selection on Content; connect current Exam Set/Version/Parts/Questions panel to the existing API helpers; resolve supported Answer Slot, scoring and review/publish consumer boundaries. | `WebBAdminDemo.tsx`, `WebBAdminContentScreen.tsx`, `WebBExamCatalog.tsx`, `AdminExamVersionPanel.tsx`; existing `webb-admin-api.ts`/version store | Written approval for the scoped consumer behavior and existing persisted field mapping; do not infer policy or publish behavior. |
| **P0** | Replace public Student fixture/local Catalog presentation with API-backed persisted Catalog projections; show accurate readiness/visibility and a real detail route. | `src/components/webb/WebBProductCatalog.tsx`, `src/components/webb/WebBSubjectDetails.tsx`; existing Student catalog API client | Owner approval for the existing UI-to-API field/display mapping and visibility contract. |
| **P1** | Extend Attempts GET/consumer to support the already-visible search/status/page-size contract; use same server filters for page and count. | `src/app/api/webb/admin/attempts/route.ts`, `WebBAdminDemo.tsx`, `admin/AdminAttemptsScreen.tsx`, `admin/webb-admin-api.ts` | Confirm exact persisted status/search mapping if the current screen labels do not match stored values. |
| **P1** | Decide whether Payments means provider/Webhook events or persisted Order/Purchase history; add/consume only the matching API contract. | `admin/AdminPaymentsScreen.tsx`, corresponding consumer/API route if approved | Owner decision on payment event source/status and screen intent. |
| **P1** | Approve Finance metric/date/data basis and connect aggregate API without fabricating provider fee/VAT values. | `admin/AdminFinanceScreen.tsx`, `WebBAdminDemo.tsx`, existing Finance/Orders API | Owner decision on metric definition and display mapping. |
| **P1** | Connect Entitlements and Solutions screens to persisted APIs; current route loads only session/settings. | `WebBAdminDemo.tsx`, `admin/AdminEntitlementsScreen.tsx`, current Solutions section in `WebBAdminDemo.tsx` | Existing policy/schema constraints for entitlement visibility and solution release/access must be resolved first. |
| **P2** | Resolve the two image optimizer 400s by validating the actual asset source and using an existing same-origin asset or approved image URL/config. | `WebBExamCatalog.tsx`; asset/config contract | Owner approval for asset source/optimizer configuration; no source URL value recorded. |

### Gates and remaining authorization

- **Source/API boundary evidence:** Browser confirms Products uses Catalog GET; other exam authoring tabs largely lack business GET consumers; Operational gaps above are source-confirmed only at the affected routes.
- **Browser:** scoped Development read-only checks completed for available Admin flows; no mutation acceptance.
- **DB:** no database access in this batch; historical read-only evidence remains scoped to earlier checkpoints.
- **Writes:** all create/edit/delete/import/payment/approve/refund/publish/scoring writes remain **WRITE_PENDING**.
- **Student:** protected flow is **STUDENT_AUTH_BLOCKED** pending a Fresh Authorized Student Session.
- **Formal Runtime:** remains **0/107**; API Source remains **84/107 (78.5%)**; Production **NOT READY**.

## BROWSER-FIRST-03 — Exam Management consumer recheck — 2026-11-02

- **Scope:** Read-only Playwright recheck of the existing Core Admin route suite after the attempted Exam Management consumer wiring. No mutation or DB operation.
- **Finding:** active `/webb/admin/exam-management` is rendered by `src/app/webb/admin/[screen]/page.tsx` as `WebBExamCatalog`, not `WebBAdminDemo`. The attempted `WebBAdminDemo` change therefore could not affect the active route and was reverted. Browser assertion on that route failed: observed only `GET /api/webb/admin/session` **200**, with no `/api/webb/admin/catalog` request. This is a confirmed **FAIL — API consumer missing**, not a runtime pass.
- **Exam Catalog boundary:** current Catalog and Taxonomy GET projections do not supply `homeSubtitle`, `homeCoverImage`, `detailDescription`, `flow`, or per-Part settings used by the restored nested screen; its edit/save actions target local storage. Owner decisions: (1) approve authoritative persisted contract/source for those fields or explicitly approve their omission from Live display; (2) specify whether current edit actions must persist via supported APIs and which fields/actions are in scope. No sale/publish behavior inferred.
- **Verification:** first route suite run **1 PASS** (11 routes traversed, reloads completed); a targeted assertion for Catalog GET failed on Exam Management as described. The focused source test suite had **33 PASS** before this Browser finding, but did not prove active-route wiring. No API runtime, DB, CRUD, write, or Student-flow gate promoted.
- **Gates:** API Source remains **84/107 (78.5%)**; Formal Runtime **0/107**; Production **NOT READY**.

## EXAM-CATALOG-SOURCE-01 — Owner-approved source integration — 2026-11-02

- **Actual ownership:** `src/app/webb/admin/[screen]/page.tsx` routes both `/webb/admin/exam-catalog` and `/webb/admin/exam-management` to `WebBExamCatalog`. `WebBAdminDemo` is not the route owner. The existing embedded `WebBAdminDemo`/`WebBAdminContentScreen`/`AdminExamVersionPanel` remains the authoring panel; the catalog now supplies real persisted Product and Part identities to it.
- **Source changes:** `WebBExamCatalog` no longer initializes from fixture catalog or writes Catalog/Products/Exam Sets to LocalStorage. It loads `/api/webb/admin/taxonomy` and `/api/webb/admin/catalog`, projects family → subject → set → offer using persisted IDs/order, and surfaces API/contract errors without mock fallback. Family name/detail/subtitle/cover saves through Taxonomy PATCH. Offer create/update/sale status and Product/Set relations use Catalog POST/PATCH. Part create and rename without a related Tutor edit use the existing Parts API. Product sale state and Offer activation remain separate. Existing UI layout/markup remains in place.
- **API contract:** Catalog GET now returns family/subject/set IDs, ordering, stable Part IDs, Part definitions, latest Version-bound metadata, Offer status and Product sale state. Catalog write validates persisted hierarchy and Part ownership, supports adding a Product/Offer binding to an existing Set, and preserves order position. Existing Prisma models are reused; detail description reuses Family `description`; flow derives from direct Family vs Subject relationships; Part settings reuse `WebbExamVersionPart.metadataSnapshot`.
- **Action status:** Taxonomy read and Family content save **PASS source**; Product/Offer read **PASS source + Browser GET**; Offer create/update **PARTIAL source** (not write-tested); Set hierarchy/order **PARTIAL** (read contract exists; no screen-side create/reorder action contract); Part create/rename **PARTIAL source**; Tutor-coupled Part edits, Version/Question/Answer Key/Scoring/Review/Publish **PARTIAL/BLOCKED** pending the existing panel's end-to-end consumer and write proof; Offer/Part delete **BLOCKED** pending safe history-aware API; Part settings/file/answer fields **BLOCKED** on the catalog modal because there is no safe consumer contract mapping those values to Draft Version, Artifact and Answer Key APIs.
- **Browser evidence:** using the dedicated fresh Admin state, read-only Playwright visited/reloaded Products, Content, Entitlements, Solutions and the seven Exam Management tabs. Product GET `/api/webb/admin/catalog` returned **200** on load/reload. Each Exam Management tab returned document **200**, and `GET /api/webb/admin/session`, `/api/webb/admin/taxonomy`, `/api/webb/admin/catalog` returned **200** on load/reload. No write controls were activated. Console error classification recorded only two `GET /_next/image` **400** resources on Exam Catalog; no business API failure was observed. This is Browser evidence, not DB readback or CRUD proof.
- **Tests:** focused Source/API/schema/request-security suite **54 PASS / 0 FAIL / 0 SKIP**; TypeScript PASS; Prisma validate PASS; `git diff --check` PASS. One earlier focused run exposed a stale regex expectation for canonical Part ID mapping; the test was corrected and final run passed. No full regression was run.
- **Schema/migration:** additive draft at `WEBB_EXAM_CATALOG_MIGRATION_DRAFT.sql` adds Family home fields, direct Family ownership and Set/OfferSet order fields/indexes/constraint, with compatibility/FK/history checks, rollback and forward-repair plans. It is **DRAFT ONLY** and was not applied. Prisma schema validation/generation only; no database mutation.
- **Gates:** Source integration **PARTIAL**; API Runtime read **PASS for observed HTTP GET 200 only**; DB verification **PENDING** for the new Catalog mapping; Browser read **PASS for loaded/reloaded routes and API calls, partial interaction coverage**; Write verification **PENDING**; Migration apply **PENDING separate SQL approval + named Development DB target**; Formal Runtime remains **0/107**; Production **NOT READY**.
- **Next:** Owner approves the exact additive SQL draft and identifies a disposable Development PostgreSQL target separately. After that, apply only to that target, run Product/Offer/Part/Draft Version CRUD with role-specific Admin sessions and verify PostgreSQL readback/reload. Before calling Exam Management complete, add the safe Draft Version settings/artifact/answer-key consumer and history-aware delete path; no Owner policy decision was inferred here.

## EXECUTION-CONTINUATION-01 — 2026-11-02

- Updated the stale Admin Catalog screen-boundary test to include the existing `exam-management` consumer. No production source or UI behavior changed.
- Regression: WebB contract suite **306 PASS / 0 FAIL / 4 SKIP**; compiled core suite **8 PASS**; domain integration **43 PASS**. TypeScript and `git diff --check` PASS. Local DB mutation tests were disabled.
- Browser attempt was denied because the browser security policy could not be verified for `localhost:3003`; no alternate browser path or session was used. No fresh API, PostgreSQL, Browser, CRUD/write, or migration evidence was collected.
- API Source remains **84/107 (78.5%)**; Formal Runtime **0/107**; Production **NOT READY**. Remaining capability policies/schema and exact SQL/DB-target approvals remain as listed in the Tracker; generic authorization does not define those semantics or identify a disposable target.

## ADM-04-SOURCE-SET-01 — Exam Set create consumer

- Added the missing “เพิ่มชุดสอบ” action to the existing Exam Catalog Set section, using the screen's existing button/input/modal primitives. It submits the selected persisted Family or Subject and name to `POST /api/webb/admin/exam-sets`; success triggers a fresh Catalog/Taxonomy read, while API errors remain visible in the modal.
- The API requires same-origin and `catalog.create`, validates exactly one persisted parent, verifies its existence, and creates the Set with the next sibling position in a serializable Prisma transaction. No Product, Offer, Version, or publication state is fabricated.
- Catalog GET now returns hierarchy-owned Sets independently of Offer bindings, so an empty Set remains visible after reload. Product-specific Version/artifact flows ignore Sets with no linked Product; artifact binding fails closed if the selected Set does not belong to the selected Product.
- **Action status:** Set creation = **PASS source**; API Runtime/HTTP = **PENDING**; PostgreSQL readback = **PENDING**; Browser/reload = **BLOCKED** because Browser policy verification denied access to `localhost:3003`; write verification = **PENDING**; Owner approval for this Add Set action = **GRANTED** by the latest “เริ่มได้”.
- Targeted tests **10 PASS / 0 FAIL / 0 SKIP**; full WebB suite **309 PASS / 0 FAIL / 4 SKIP**, core **8 PASS**, domain integration **43 PASS**; TypeScript and whitespace checks PASS. DB-mutating tests were disabled.
- No Prisma schema or migration change, DB operation, or Runtime score promotion. API Source stays **84/107 (78.5%)**; Formal Runtime **0/107**; Production **NOT READY**.

## API-CLOSEOUT-38 — STD-03 order idempotency source closure — 2026-11-02

- **Source integration:** `POST /api/webb/orders` requires a bounded `Idempotency-Key`, scopes its deterministic persisted `orderRef` to the authenticated student, and uses existing unique `WebbOrder.orderRef`; no Prisma/schema/migration change. Same key plus the same normalized Offer/Set items replays the persisted Order and current status; same key with different items returns **409**. Checkout reuses the in-memory key for an identical retry and rotates it if the selected Offer/Set changes.
- **Action status:** checkout create/retry/reload contract **PASS — source/tests**. Browser verification **BLOCKED** by the current Browser access policy; no authenticated route was opened. API HTTP **PENDING**; PostgreSQL replay/readback **PENDING**; write verification **PENDING**; Owner approval of isolated test DB writes **PENDING**.
- **Verification:** focused idempotency suite **5 PASS / 0 FAIL / 0 SKIP**; full WebB runner `WEBB_RUN_LOCAL_DB_TESTS=0 bash scripts/test-webb.sh` exited **0**: contract suite **314 PASS / 0 FAIL / 4 SKIP**, compiled core suite **8 PASS / 0 FAIL**, domain integration **43 PASS / 0 FAIL**; `npx tsc --noEmit --pretty false` PASS; `git diff --check` PASS. No Browser, HTTP, DB, migration, or mutation performed.
- **Score:** STD-03 source **2/3 → 3/3**; API Source **85/107 (79.4%)**; Formal Runtime remains **0/107**; Production **NOT READY**. This source point does not assert API/DB/Browser/write acceptance.

## ADM-01-SOURCE-BANGKOK-01 — Dashboard business-date boundaries

- **Owner policy applied:** Dashboard business report dates use `Asia/Bangkok`; ranges are inclusive calendar dates converted to UTC instants. Persisted Order `createdAt` remains the source timestamp.
- **Source change:** Added a pure date-range helper and changed the Dashboard API to filter persisted records using `[Bangkok midnight, midnight after the inclusive end date)` UTC bounds. Daily Order buckets now group `createdAt` by PostgreSQL `AT TIME ZONE 'Asia/Bangkok'`; the existing response fields and route are unchanged. The gated read-only E2E SQL expectation now uses the same timestamp and business-date contract.
- **Verification:** focused Dashboard reporting/consumer/trend tests **10 PASS / 0 FAIL**; `WEBB_RUN_LOCAL_DB_TESTS=0 bash scripts/test-webb.sh` exited **0** (contract, compiled core, and domain suites); `npx tsc --noEmit --incremental false --pretty false` PASS; `git diff --check` PASS.
- **Runtime boundary:** No Browser/session, HTTP, PostgreSQL connection, write, or migration was used. Runtime acceptance and DB readback remain pending Security Gate and verified disposable target.
- **Remaining Dashboard scope:** Existing dashboard visual metrics/table still need API consumer mapping. Do not label Order amounts as net revenue/provider settlement. GMV, sold-unit, SKU, trend comparison, applicant/order CSV filtering and row-level mappings need a testable metric/field contract before wiring those controls to new projections.
- **Score:** no new capability point claimed; API Source remains **85/107 (79.4%)**, Formal Runtime **0/107**, Production **NOT READY**.

## P-01-SOURCE-VISIBILITY-01 — Preserve readiness for public AVAILABLE entries

- **Owner policy applied:** publicly eligible taxonomy uses `AVAILABLE` and `COMING_SOON`; sale eligibility remains server-owned and requires all current readiness checks. Draft/Hidden/Retired and inactive/unpublished sale entities remain excluded from the public projection. No legacy Set mapping is inferred.
- **Source change:** the public Catalog service now returns an explicit `visibility` of `AVAILABLE` or `COMING_SOON` and keeps an active, publicly visible `AVAILABLE` entry even when its Version/content/readiness is incomplete, so the response can carry explicit readiness reasons. Draft/Hidden/Retired and inactive sale entities remain excluded. The order creation endpoint still rejects any entry whose server readiness is not purchasable. `COMING_SOON` remains visible and non-purchasable.
- **Verification:** focused policy and Catalog service contract tests **8 PASS / 0 FAIL**; TypeScript PASS; `git diff --check` PASS. Runtime API, browser rendering and DB readback were not run because Security/target gates remain closed.
- **Remaining at that checkpoint:** the public `/webb/products` Live consumer was not yet wired. See `STD-02-SOURCE-CATALOG-01` below for the subsequent consumer implementation. Legacy NULL/NULL Sets stay excluded until mapping is supplied.
- **Score:** no full capability point claimed; API Source remains **85/107 (79.4%)**, Formal Runtime **0/107**, Production **NOT READY**.

## ADM-16-SOURCE-RECHECK-01 — Attempts read query contract and exact status gap

- **Source recheck:** current source already sends visible search/status/page/limit from `AdminAttemptsScreen` through `fetchAdminAttemptsApi` to the RBAC-protected GET; API uses one filtered Prisma `where` for rows and count with stable pagination. Focused source contract test exists. No duplicate implementation was made.
- **Exact unresolved policy:** the visible `รอเริ่มสอบ` filter maps to `not_started`, but persisted `WebbAttempt` records have required `startedAt` and currently use `in_progress`, `submitted`, `interrupted`, or `cancelled`. Owner must define whether “waiting to start” means an entitled Purchase with no Attempt (which changes the screen's row domain/API projection), or retain it as an empty Attempt status. Preserve the existing control and do not invent that mapping.
- **Runtime:** API/DB parity and Browser filter behavior remain pending fresh authorized Admin session and verified disposable target; no runtime request was made.

## ADM-24-SOURCE-RECHECK-02 — Audit filters, totals and export contract

- **Source recheck:** the current `createAdminAuditHandler` already applies q/actor/action to both `findMany` and `count`, returns `total/page/limit/totalPages/nextPage`, and the active Audit consumer uses those values for exact pagination and requests all filtered pages for CSV. The earlier `SCREEN-CLOSURE-01-FIX-A` note that this contract lacked `total` is stale for the current working tree.
- **Verification:** focused Audit handler/consumer/source tests **9 PASS / 0 FAIL**. No code change was needed.
- **Runtime:** current HTTP/PostgreSQL parity and a multi-page Browser navigation still require the fresh Admin session and verified disposable target. Historical Audit evidence remains limited to its recorded rows/build; no runtime request was made here.

## STD-02-SOURCE-CATALOG-01 — Student Public Catalog and checkout consumer

- **Source change:** `/webb/products` Live mode now loads `/api/webb/catalog`, validates stable Product/Offer/Set IDs, `AVAILABLE`/`COMING_SOON`, server-owned purchasability and readiness reasons, and renders API loading/error/empty states. Selection/review preserves multi-item checkout; order creation uses the real Student Order API and a normalized idempotency key. Payment Simulator success/failure/cancelled/expired outcomes call the persisted API; no browser business store or fake success is used.
- **P-02 safety:** multi-Set Offers are detected as Bundle candidates and remain visible but non-purchasable until the composition/pricing/entitlement/version-pin contract is complete. The current Order route validates readiness server-side as well. This is deliberately fail-closed; if an Offer with multiple Set bindings should mean independently selectable sale units rather than a Bundle, Owner must define the mapping before lifting the gate.
- **Verification:** focused Live Catalog, P-01 policy, Bundle sale gate and Catalog service tests **11 PASS / 0 FAIL**; full `WEBB_RUN_LOCAL_DB_TESTS=0 bash scripts/test-webb.sh` exited **0**; TypeScript PASS; `git diff --check` PASS.
- **Runtime:** no session, HTTP Browser request, PostgreSQL access, write, or migration was performed. Runtime verification still requires SEC-001 confirmation, fresh Admin/Student sessions, and the verified isolated disposable DB target. The proposed `studyunith_webb_e2e_disposable` remains only a proposal until the target is identified and checked.
- **Score:** no 107-capability point is claimed from source/contract tests alone. Formal Runtime remains **0/107**; Production **NOT READY**.

## ADM-10-SOURCE-ANSWER-SLOTS-01 — Draft PDF Answer Slot consumer

- **Source change:** `AdminExamVersionPanel` now reads and manages Answer Slots through the existing `/api/webb/admin/exam-answer-slots` CRUD API. The controls are available only for the selected Draft Version's PDF Parts; Structured Parts and Published Versions have no Answer Slot mutation UI. Create/update/delete reload the persisted slot list, and API errors are shown without local/mock fallback. No slot count is inferred from PDF content.
- **Contract:** uses the API's existing key, positive integer ordinal and `single`/`multiple`/`linked` response type; collisions remain API conflicts. Existing same-origin checks, `catalog.update` RBAC and per-mutation audit remain server-enforced.
- **Verification:** focused Answer Slot contract/route/consumer tests **3 PASS / 0 FAIL**; `WEBB_RUN_LOCAL_DB_TESTS=0 bash scripts/test-webb.sh` exited **0** (WebB contract suite, compiled core suite and domain integration); `npx tsc --noEmit --incremental false --pretty false` PASS; `git diff --check` PASS.
- **Runtime boundary:** no Browser session, HTTP request, PostgreSQL connection, write, or migration was used. API runtime, PostgreSQL readback/reload and Browser acceptance require SEC-001 confirmation, fresh authorized sessions, and an identified verified isolated disposable target. Migration Apply remains separately gated on exact SQL and exact target approval.
- **Score:** source integration is recorded for ADM-10; no overall 107-capability score is inferred from this consumer change. Formal Runtime remains **0/107**; Production **NOT READY**.

## P-05-SOURCE-GAP-01 — Review author identity enforcement (initial finding; addressed in `P-05-SOURCE-AUTHORSHIP-01`)

- **Source recheck:** the Review API correctly records the authenticated `access.userId` as reviewer and binds approval evidence to the current Version content hash. The Admin panel's reviewer selector is only presentation input; the server does not trust it. However, `WebbExamVersion`/`WebbExamQuestion` do not persist content-author identities, so the server cannot yet prove that the authenticated reviewer differs from every author. The current UI reviewer list also uses membership IDs and is not a valid source of reviewer identity.
- **Policy applied:** Owner has approved Reviewer Separation and invalidation of old approval when the content hash changes. Do not claim the existing version/hash checks alone enforce author separation.
- **Resolution:** see `P-05-SOURCE-AUTHORSHIP-01` below. The schema change is still a draft and has not been applied, so author separation remains unavailable in any database that lacks the new column.

## P-05-SOURCE-AUTHORSHIP-01 — Draft authorship and reviewer separation

- **Policy applied:** authenticated WebB Admins who change Draft Questions/imports, Answer Slots, PDF bindings, or version-bound Answer Key/Scoring content are recorded as Draft content authors. Published Revision creation carries forward the parent authors. Review is bound to the authenticated Admin identity; selecting another person's ID in the request is rejected. Review is refused if that identity authored the Draft, or if the Draft has no author attribution. Existing approved Reviews remain content-hash-bound; content changes make old approval evidence ineligible.
- **Source/Schema change:** added `WebbExamVersion.contentAuthorIds String[]` and transaction-local author recording on the content mutation paths. `GET /api/webb/admin/exam-versions` returns the authenticated `currentUserId`; the existing Reviewer control now offers only that current authorized user in Live mode. `assertReviewerSeparated` is a pure fail-closed policy check.
- **Migration draft:** `prisma/migrations/202611030001_webb_version_content_authors/migration.sql` is additive: `ALTER TABLE "webb_exam_versions" ADD COLUMN "contentAuthorIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];`. Existing rows remain empty and cannot be reviewed until an authored content revision records attribution. Preflight must verify the exact target/schema/table/column and count existing Draft/Published Versions; preserve backups and verify restore before any apply. Forward rollback is app rollback while retaining this additive column; dropping populated attribution is destructive and requires separate approval.
- **Verification:** focused Review/Answer Slot/Question authoring contracts **24 PASS / 0 FAIL**; full `WEBB_RUN_LOCAL_DB_TESTS=0 bash scripts/test-webb.sh` exited **0** (WebB contract, compiled core and domain integration); `npx tsc --noEmit --incremental false --pretty false` PASS; `./node_modules/.bin/prisma validate` PASS; `git diff --check` PASS. Prisma Client was generated locally from the updated schema.
- **Runtime/DB boundary:** migration was not applied. No API runtime, PostgreSQL connection/readback/write, Browser session, or test account was used. The schema/API pair is not runtime-deployable until this exact SQL is separately approved and applied to an identified isolated disposable target.
- **Owner-only gates:** SEC-001 credential-rotation confirmation, fresh authorized role sessions, and target identity/isolation remain pending. Existing historical versions whose author cannot be established remain Review-blocked; any manual backfill requires a specific, auditable business decision.

### PHASE1-CONTINUATION-01 — Compatibility/source reconciliation — 2026-11-03

- **Compatibility result:** the current generated Prisma Client is not compatible with a PostgreSQL schema that lacks `webb_exam_versions."contentAuthorIds"`. Prisma scalar fields are selected by default for unselected Version reads, including nested `include` queries; the helper explicitly selects `status` and `contentAuthorIds`. Those reads fail before the application can use the returned Version. Affected active paths include Admin Version list/save, Question target/save, artifact read/bind, publication, and Public Catalog readiness (which includes Version relations). The exact route error envelope depends on each route's catch block, commonly 503. Do not run these paths against the pre-migration target and infer an application defect from the missing column.
- **Old Drafts and history:** after applying the additive SQL, existing Versions get an empty author array. Review requires at least one recorded author and rejects author self-review. Historical Draft attribution is unknown and is not inferred or backfilled. Existing Published Version/review/hash/attempt history is preserved; content edits continue to invalidate prior approval evidence by hash. No historical row was read or changed in this checkpoint.
- **Migration scope:** exact draft SQL is `ALTER TABLE "webb_exam_versions" ADD COLUMN "contentAuthorIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];`. Exact target/database/schema approval, identity/isolation confirmation, absent-column/table preflight, Draft/Published row counts, and backup/restore verification are still required. Source implementation approval does not approve Apply Migration, DB writes, or a Shared/Production target.
- **P-01 / STD-02:** the active public Catalog GET and Live consumer distinguish `AVAILABLE` and `COMING_SOON`, exclude non-public Draft/Hidden/Retired or inactive Product/Offer/Set entries, retain visible not-ready items with blockers, and let server readiness control purchase. Focused contracts passed. Reconciled STD-02 Source **2/3 → 3/3**; overall Source **86/107 (80.4%)**. Formal Runtime remains **0/107**.
- **Current source consumers:** the active Exam Catalog/Management route (`WebBExamCatalog`) uses persisted Taxonomy/Catalog and supplies persisted Product/Set identities to the existing authoring panel. Answer Slots are connected for Draft PDF Parts. The source check does not promote Browser/write/readback gates; historical findings that predate `EXAM-CATALOG-SOURCE-01` are superseded for source wiring.
- **ADM-19 embedded Results consumer:** the Exam Management Results tab now uses the existing RBAC-protected Results API; request carries exact persisted `productId` and `examSetId`, plus existing search/date/page/limit. The route applies `examSetId` under the persisted Purchase relation, and the existing table consumes API rows/report/pagination without layout change. Tests verify query projection and error/no-fallback behavior. This is a consumer integration; ADM-19 already held its 4/4 API Source points, so the 107 Source total does not increase. No Admin/Student session or live record was accessed.
- **Focused verification:** public Catalog policy/parser/service, Version/authorship, and Answer Slot contracts: **24 PASS / 0 FAIL / 0 SKIP**. No session, HTTP, Browser, database, migration apply, or write-test was used. Full regression and static checks are recorded in the Execution Ledger checkpoint.
- **Remaining gates:** SEC-001 credential rotation confirmation; fresh authorized role sessions; verified isolated disposable DB identity before any writes; exact authorship SQL/target approval; ADM-12 Review State/Transition Matrix; ADM-13 Bundle composition/pricing/entitlement/version pin contract; ADM-18 and STD-09 refund/retry eligibility/transitions/roles/replay/audit; ADM-20 version-bound Solution release/access/retention; STD-06 duration/deadline/pause/resume/grace contract; STD-08 cohort eligibility/privacy/ties and solution access; ADM-21 stored currency and Gross/Net/refund/fee/tax definitions. Bundle and Ranking remain in scope; public cohort Ranking and Bundle sale remain gated. Real provider settlement/webhooks, Production and WebA/Shared Login changes remain deferred.
- **Gates:** API Source **86/107**; Runtime **0/107**; authorship PostgreSQL readback **not performed**; Browser E2E **not performed**; Production **NOT READY**.

### PHASE3-MIGRATION-01 — Approved Authorship migration — 2026-11-03

- Applied only `202611030001_webb_version_content_authors` to the Owner-approved isolated target `webb-e2e-postgres-20261103` (`57da38d5a32f91b8eac559fbf8072f0e3197faaee8292afdfa8d0296bc0e145b`), database `studyunith_webb_e2e_disposable`, schema `public`, host `127.0.0.1:55432`, volume `webb_e2e_20261103_pgdata`. Docker identity, loopback port binding, unique volume and read-only secret bind matched approval; no shared/production resource was used.
- Exact SQL in repo and isolated Test App matched (SHA-256 `633fa6179f75711c49d3122e5b5b43ad9516442db5427a520686fd8da47d6856`). Preflight: 18 completed migration rows, no pending migration except Authorship, column absent, and no exam business rows. A mode-600 pre-apply custom dump is at `/private/tmp/webb-e2e-20261103/pre-authorship-apply.dump` (SHA-256 `ee059d122e31f5ed1eb0b89f54a62c458b5c3e5340b1838ac0e52255145bf51d`); isolated empty/baseline restore checks are recorded in PHASE3-ENV-01.
- Prisma `migrate deploy` completed. Its summary said “2 migration(s) deployed”; final history resolves the state: 19 completed rows for 19 files, with Authorship added exactly once since the 18-row preflight. Prisma reports schema up to date. Post-check confirms `contentAuthorIds` is `text[] NOT NULL DEFAULT ARRAY[]::text[]`.
- Integrity readback: Student Accounts `1`; Admin roles/memberships, Versions, Questions, Artifacts, Reviews, Answer Keys, Scoring Revisions, Orders, Purchases, Attempts, Results and Audit Logs all `0`. No authorship backfill was performed.
- Test App root GET returned 200; unauthenticated Admin Session API returned 401. Authenticated Browser/E2E remains BLOCKED by pending SEC-001 and old-session remediation confirmation.
- RBAC prep: expected test roles are Super Admin (WebB full access), Author (exam view/create/edit, no review/publish), Reviewer (review another Author's Draft), Publisher (publish approved content), Student (no Admin membership). Current permission representation couples Version review writes (`exam.publish` + `catalog.update`) to publish authority. Do not seed Admin memberships or claim role-isolated acceptance until a least-privilege Reviewer/Publisher contract is testable without an unapproved UI change. Existing content-author guard remains source-level only.
- Test assertions prepared: Super Admin may administer WebB roles/memberships; Author may create/edit Draft content but cannot review/publish; Reviewer may review a different Author's Draft but cannot publish; Publisher may publish approved content but cannot author/review; Student has no Admin membership and reads only owned/purchased data. Current API cannot enforce the Reviewer-versus-Publisher deny assertions because both paths require `exam.publish`; mark those role tests BLOCKED until the permission contract is representable and implemented. Only the synthetic Student identity exists; Admin role identities/memberships remain unseeded.
- `WEBB_RUN_LOCAL_DB_TESTS=0 bash scripts/test-webb.sh` completed successfully with contract 348/352 PASS, 0 FAIL, 4 SKIP; Core 8 PASS; Integration 43 PASS. No Playwright test was executed. Source **86/107**; Formal Runtime **0/107**.
- Fresh-session procedure prepared: after Owner confirms credential rotation and containment of prior sessions, use a new browser profile against only `http://127.0.0.1:3013`, sign in with separately generated synthetic role credentials kept in private local files, and save any Playwright state only under the Test App's private `.auth` directory (mode 700). Never import the main repository `.auth`, cookies, JWTs or browser storage. No session has been created or used in this checkpoint.
- Remaining gates: SEC-001/local-secret update and old-session remediation confirmation; fresh authorized Test App Admin/Student sessions; testable Reviewer/Publisher permission separation; Review lifecycle, Bundle, Solutions, Refund/Retry, Duration, Ranking and Finance decisions.

### PHASE2-READINESS-01 — Migration/Runtime unblock preparation — 2026-11-03

- Authorship migration and Prisma type/default match exactly. On schema without the new column, default Prisma Version selections fail in Version, Question, Artifact, Review/Publish and Public Catalog readiness paths. Existing Draft attribution remains unknown and Review fails closed; no backfill is allowed.
- Exact SQL, target identity query, absent-column/migration-history preflight, Draft/Published counts and IDs, isolated target provisioning conditions, target-specific backup/restore, post-check and rollback/forward-repair are documented in [Phase 2 Migration Readiness](WEBB_PHASE2_MIGRATION_READINESS.md).
- No independent capability change was justified by the already-approved contracts in this batch. Remaining incomplete source behavior depends on exact Review, Bundle, Refund/Retry, Solution, timer, Ranking, Finance or schema decisions; no speculative policy was added.
- Status: Source **86/107**, Runtime **0/107**. Migration is `SQL_REVIEW_READY / TARGET_BLOCKED / APPLY_BLOCKED`; PostgreSQL readback, Write verification and Browser verification remain blocked pending exact target/security gates. No UI or executable source changed.

### PHASE3-ENV-01 — Disposable schema and dedicated Test App — 2026-11-03

- New isolated target is `webb-e2e-postgres-20261103` / `studyunith_webb_e2e_disposable.public` on `127.0.0.1:55432`, with unique Volume `webb_e2e_20261103_pgdata`; no Shared/Production volume or credential. Target identity is verified.
- The 18 historical baseline migrations were applied to this fresh target through a staged set excluding Authorship. Prisma reports exactly one Pending migration (`202611030001_webb_version_content_authors`); 18 public rows are migration-history rows and business tables are empty. Authorship SQL remains unapplied.
- Empty and post-baseline backups were each restored into separate network-isolated, unpublished-port containers; both restore checks passed. Temporary restore containers/volumes were removed; target backups remain outside repo with restricted permissions.
- Dedicated Next.js Test App serves `127.0.0.1:3013` from a secret-free source snapshot with its own `.next-webb-e2e-20261103` output and isolated environment. Root GET returned 200. Playwright config hard-pins the same URL; discovery found 48 tests, but none executed.
- Contract regression: **348/352 PASS, 0 FAIL, 4 SKIP**; Core **8 PASS**; Integration **43 PASS**; TypeScript and diff check PASS. No business test rows or runtime acceptance were recorded. Source stays **86/107**; Runtime **0/107**.
- Gates: exact Authorship SQL+Target approval, SEC-001 and fresh role-specific sessions remain pending. Therefore Core Exam/Student E2E and Admin authenticated Browser flows remain `BLOCKED`.

### PHASE3-DATA-01 — Synthetic Student fixture — 2026-11-03

- Created one namespaced Student Profile/Account (`webbe2e_p3_student_20261103`) through Prisma on the exact Disposable Target, with private generated credentials; Prisma and direct PostgreSQL readback matched. No cookie/session was created.
- Orders, Versions, Attempts, Results and Admin memberships remain empty. The private simulator allowlist is restricted to this Student ID. Dedicated Test App restarted and still returns HTTP 200 on `127.0.0.1:3013`.
- No payment, exam flow, authenticated Browser, or Playwright test was executed. Authorship SQL/Target Apply approval and SEC-001/session remediation are still required; role permissions for Author/Reviewer/Publisher remain an Owner decision.

## OWNER-DIRECTIVE-WEBB-100-CONTINUATION-01 — ADM-12 Source reconciliation — 2026-11-03

- Owner supplied the Review Lifecycle: `DRAFT → SUBMITTED_FOR_REVIEW → APPROVED → PUBLISHED`; rejected review returns `SUBMITTED_FOR_REVIEW → CHANGES_REQUESTED → DRAFT`. A Draft content change invalidates prior hash-bound approval; Published Versions remain immutable.
- The Review API now authorizes `submit` with `catalog.update`, while `approve`/`request-changes` require `exam.review`; publication separately requires `exam.publish`. Author self-review remains denied across multiple roles, and privileged transitions write audit records.
- Source acceptance: ADM-12 **3/3 COMPLETE_SOURCE**. Reconciled Source **86/107 → 87/107 (81.3%)**; feature counts are 24 COMPLETE_SOURCE, 5 PARTIAL_SOURCE, 2 MISSING, 2 BLOCKED. Formal Runtime remains **0/107**.
- Verification: WebB regression **355 PASS / 0 FAIL / 4 SKIP**, Core **8 PASS**, Integration **43 PASS**, TypeScript PASS, `git diff --check` PASS. DB-mutating tests were disabled. No capability was promoted from unit/contract tests to Runtime.
- Runtime evidence remains blocked: the existing Test App's isolated DB returns 503 because `webb_exam_families` lacks `homeSubtitle` and `homeCoverImage`; no Admin authoring or Student checkout flow ran. Continue independent Source slices while the exact logical DB/migration approval is pending.

## OWNER-DIRECTIVE-WEBB-100-CONTINUATION-02 — STD-08 own-result rank projection — 2026-11-03

- Student Results API scopes to the authenticated Student and returns only published Results with persisted `rankPosition` / `rankTotal`. The client DTO now retains those nullable fields and validates positive integer/range consistency; answer/scoring snapshots and identity fields remain excluded.
- Before returning rows, the API verifies the result, purchase, submitted attempt, and Version/manifest hash are consistently bound and marked `KNOWN`. Invalid historical bindings fail closed. It does not require the Version to remain currently Published, so retirement does not hide valid history.
- This does not expose cohort rows or implement Cohort Ranking filters. Public Cohort Ranking remains policy-gated, STD-08 stays PARTIAL_SOURCE, Source remains **87/107**, and Formal Runtime remains **0/107**.
- Targeted Result/API route contracts **23 PASS**; TypeScript PASS; Full WebB regression exited **0** with DB-writing tests disabled. No Browser or PostgreSQL runtime test was run.

## OWNER-DIRECTIVE-WEBB-100-CONTINUATION-03 — P-16 Retry request audit — 2026-11-03

- New Student Retry requests append an audit row in the same Serializable transaction as the persisted ticket. Replaying the same request returns its existing ticket before the create/audit branch; it does not duplicate audit history.
- This implements the already-approved P-16 audit/replay requirement without changing retry eligibility or decision states. No capability score change: Source **87/107**, Formal Runtime **0/107**.
- Targeted Retry/Approval tests **28 PASS**; TypeScript PASS; full WebB regression exits **0** with DB-writing tests disabled. No Database or Browser Runtime was executed.

## OWNER-DIRECTIVE-WEBB-100-CONTINUATION-04 — ADM-13 Bundle read API — 2026-11-03

- Added `GET /api/webb/admin/bundles`, protected by `catalog.read`, using existing `WebbOffer` → `WebbOfferSet` → Set/Version rows. The projection returns ordered member IDs, active flags, exact Version/manifest pins, and raw Offer price fields with an explicitly unconfirmed price basis.
- The response identifies inactive Sets, non-published/unpinned/mismatched Versions, missing amounts and inactive sale entities. `saleStatus` remains `BLOCKED` for every candidate until the Bundle composition/pricing/entitlement/version-pin contract is approved. No mutation or checkout behavior was added.
- ADM-13 read and Draft composition source acceptance is **2/3 PARTIAL_SOURCE**. The new same-origin POST adds a Set only to an off-sale Draft Offer, requires an active Set and exact Published Version belonging to it, is idempotent for the same binding, rejects a different prior binding, and audits the addition. No checkout or entitlement behavior was added.
- Aggregate Source moves **87/107 → 89/107 (83.2%)**; feature counts are 24 COMPLETE_SOURCE, 6 PARTIAL_SOURCE, 1 MISSING, 2 BLOCKED. Formal Runtime remains **0/107**.
- Targeted Bundle tests **4 PASS**; full WebB regression exit **0**; TypeScript PASS; `git diff --check` PASS. No DB write, migration, Browser or Runtime test occurred.

## OWNER-DIRECTIVE-WEBB-100-CONTINUATION-05 — Final source closure boundary — 2026-11-03

- Source acceptance reconciles to **89/107 (83.2%)**: 24 COMPLETE_SOURCE, 6 PARTIAL_SOURCE, 1 MISSING and 2 BLOCKED. Formal Runtime remains **0/107**. Source tests do not promote API/DB/Browser/Write Runtime gates.
- The remaining 18 Source capabilities depend on Owner choices recorded in `WEBB_0_TO_100_TRACKER.md`: PDF artifact lifecycle/retention/storage; Bundle amount/currency/tax, entitlement and snapshot contract; typed Retry/Refund request links and transitions; Refund/Revoke effects; Solution representation/release/access; public Ranking eligibility/privacy; Shared Auth revocation; and Published-Version duration/deadline/timeout/pause/resume/grace behavior plus any exact SQL approval.
- Final verification: contract suite **361 PASS / 0 FAIL / 4 SKIP**, Core **8 PASS / 0 FAIL**, Integration **43 PASS / 0 FAIL**; TypeScript and `git diff --check` PASS. DB-mutating tests were disabled. No Browser run, DB readback/write, migration, infrastructure, UI or Shared Auth operation was performed.
- No safe Source-only implementation remains for the listed acceptance points until the corresponding decisions are supplied. Continue from these exact dependencies; do not repeat the completed source inspection.
- **E2E environment recheck — 2026-11-03:** read-only inspection verified the dedicated PostgreSQL 17.4 target `webb-e2e-postgres-20261103` / `studyunith_webb_e2e_disposable`, role `webb_e2e_owner`, bound to loopback port `55432`. Its 19 applied migration records exactly match all 19 local migration directories; none are incomplete or rolled back. This supersedes the earlier pending-Authorship note; no Apply or DB write occurred.
- Browser policy still denies `http://127.0.0.1:3013`; no fresh Admin session or E2E flow ran and no indirect access was attempted. Formal Runtime remains **0/107**.

### PHASE3-ENV-03 — Current local runtime boundary — 2026-11-03

- The disposable Test App, its Docker resources, and remaining Webb-prefixed `/private/tmp` artifacts have been removed at the Owner's request; the user's local PostgreSQL container at `127.0.0.1:5432` remains intact.
- Read-only database audit found 28 WebB tables and an active WebB `super-admin` Demo identity in `studyunith_gatpat_a_next`. One source migration remains unapplied (`202611030001_webb_version_content_authors`); the session revocation table is absent and was not created.
- Playwright default config now points at `tests/e2e`; the anonymous Browser check passes against local `127.0.0.1:3003`. Authenticated flows require a fresh local test login and were not run. Formal Runtime stays **0/107**.


## SCREEN-CLOSURE-107 — Formal Runtime 107/107 Complete Verification — 2026-11-04

- **Execution Reference:** `docs/superpowers/plans/2026-11-04-webb-closeout-100.md` (Tasks 0 to 13)
- **Runtime Environment:** `http://localhost:3003` + local PostgreSQL `studyunith_webb_closeout_20261104` (22/22 applied migrations).
- **Formal Runtime Status:** **107/107 (100%) CLOSED / BROWSER_VERIFIED / DONE**.
- **Verified Gates:**
  1. **Playwright E2E:** 12/12 PASS (Admin Session, Admin Write, Admin Orders & CSV, Admin Results & Approvals, Student Auth, Student Browse & Trial, Student Checkout & Simulator, Student Exam Attempt & Scoring, Student Ranking & Solutions, Security IDOR & Probes, Home & Social Settings).
  2. **Isolated Database Tests:** 29/29 PASS with transaction isolation / ROLLBACK on synthetic data.
  3. **TypeScript:** 0 compiler errors (`npx tsc --noEmit --incremental false`).
  4. **Production Build:** 0 errors, 96/96 static pages generated (`NODE_ENV=production next build --webpack`).
  5. **Data Integrity:** Orders CSV export verified with 7,523 bytes of genuine data (0 mock placeholder labels); scoring computation verified (100% totalScore); cohort ranking suppression (< 10) and display (>= 10) verified without data leakage; audit logs persist all transactions.

## REPORTS-SOURCE-01 — Dashboard, Finance, Results source wiring — 2026-11-13

- **Dashboard:** persisted Dashboard GET already supplies KPI/trend data. The Orders table previously used only the parent's first Orders page; it now requests the selected date, search, family and page filters from the persisted Orders API and reuses the existing table pagination. Its CSV action now exports all matching persisted Orders through the authorized export endpoint. Family filters preserve the existing title-priority mapping (TGAT, TPAT, A-Level, NETSAT, Other). Student rows remain sourced from the existing paginated Student API.
- **Finance:** the existing live chart and paged order table already consume Finance and Orders GET APIs. Search now also reaches the server-side Orders query, so matches outside the currently loaded page can be found; existing layout and exports remain in place.
- **Results:** the existing live table and summary consume persisted Results GET with filters, latest-result-per-purchase projection and pagination. The existing Ranking tab now reads the protected Ranking API for the latest Published Exam Version represented in the filtered result aggregate, independent of the current table page. The API's cohort suppression (<10) is surfaced in the existing tab area; no fallback to browser-local ranking rows occurs in Live mode.
- **Dashboard metric basis:** after Owner approval, `units` counts `webb_order_items` rows in PAID orders (the schema has no per-line quantity), and `sku` counts distinct `(productId, setId)` pairs among PAID orders. The distinct SKU count is recalculated across the selected overall/date range and per Bangkok calendar day; GMV remains the sum of persisted charged amounts for PAID orders.
- **UI:** no layout or CSS changes. Existing Dashboard pagination controls and Results Ranking tab are reused; loading/error/empty messages appear only for their corresponding states.
- **Verification:** `npx tsc --noEmit --incremental false` passed after the report wiring and approved metric change. No authenticated Browser/API/DB runtime was performed; Runtime/DB/Browser gates and the formal 107 capability score are not promoted by this source checkpoint.

## Release candidate E2E — 2026-11-19

ตรวจ Git revision `b72c8062997705070a87eeaf1393fc94312c2248` บนสาขา local `webb-api-closeout-candidate-20261119` กับ PostgreSQL `studyunith_webb_closeout_20261104.public` ที่พอร์ต 5432 สำรองก่อน apply และตรวจ migration history 32/32 หลัง apply

| Capability | ผลบนฐาน dev และหลักฐาน |
|---|---|
| STD-01 Auth, ADM-22 access | Student และ Admin ล็อกอินใหม่ได้ ตรวจการปฏิเสธ anonymous และ Student ที่เรียก Admin API ตรวจ password reset rate limit ร่วมกันระหว่างสองโปรเซสจนตอบ 429 ส่วนการส่งอีเมล OTP จริงรอทดสอบ |
| STD-02 Catalog | Playwright ตรวจการ์ดและลิงก์จาก Catalog, A-Level, เมนูมือถือ, TGAT ตาม session และข้อมูลผู้สอน |
| STD-03–05 Checkout, Payment Simulator, entitlement | ตรวจผลจำลองทั้ง 4 แบบ ทุกผลมี DB readback, replay ไม่เพิ่มสิทธิ์ซ้ำ, และ concurrent checkout สองนักเรียนผ่านซ้ำ 6/6 |
| STD-06–07 สอบจริงและผลสอบ, STD-09 Retry | ตรวจ start, save, heartbeat, submit, EXIT, timeout, DISCONNECT และ retry eligibility จากรอบทดสอบ PostgreSQL ผลตรวจรอบเดิมที่เปิดค้าง 11 รายการหลังทดสอบ sweep ตรงกับ snapshot ก่อนรัน |
| ADM-17 Approvals, ADM-18 Revoke | ตรวจว่าหน้า 2 ตรงกับผล query, การอนุมัติ retry เพิ่มสิทธิ์ และถอนสิทธิ์โดยเก็บคำสั่งซื้อเดิม |
| ADM-05/06/09/10 บันทึกข้อสอบและ Preview, STD-06 Trial | Admin บันทึก Version สองพาร์ทด้วย PDF จริง Browser เปิดเอกสารใน UAT จาก build เดียวกัน เปลี่ยนพาร์ทไปกลับและอ่านคำตอบที่เก็บไว้ได้ ไฟล์ละหนึ่ง request และ guest คนอื่นอ่านรอบนั้นได้ 404 ส่วน Admin Preview เปิด PDF จริงผ่าน Playwright |
| Release checks | Playwright เส้นทางที่คัดไว้ 18/18, Preview 1/1, isolated build และ TypeScript ผ่าน สร้าง static pages 118/118; Unit/contract 134 ผ่านและ 12 ข้ามตาม DB test gate; `git diff --check` ของ candidate ผ่าน |

ข้อมูลสังเคราะห์ของ E2E อยู่ในฐาน dev และ Offer ของ Trial fixture ถูกปิดจากหน้าบ้านแล้ว ฐานเป้าหมาย `studyunith_gatpat_a_next.public` ยังมี 29/32 migrations หลักฐานข้างต้นครอบคลุมขอบเขตที่ทดสอบในรอบนี้ การยืนยัน Formal Runtime ทั้ง 107 รายการบน revision ปัจจุบันยังต้องมีหลักฐานเพิ่ม

## Target database migration and impact check — 2026-11-19

- `studyunith_gatpat_a_next.public` มี 32/32 migrations หลังลง `202611180001_webb_attempt_completion_reason`, `202611190001_webb_auth_rate_limit` และ `202611190001_webb_branding_settings` ตรวจประวัติ, checksum, คอลัมน์ nullable ใหม่, ตาราง rate limit และดัชนีทั้งสอง พร้อมตรวจอ่าน archive สำรองก่อนลง
- จำนวนและ fingerprint ของข้อมูลเดิมตรงกันใน 17 ตาราง ครอบคลุมข้อสอบและ Version, offers, นักเรียน, orders, purchases, attempts, results, audit และ settings เดิม
- ใช้ build `b72c806` เทียบ HTTP status และ API payload 11 endpoints ก่อน/หลัง โดยตรวจ Branding แยก API สาธารณะ 5 จุดตอบ 200 และ API ที่ต้องล็อกอิน 6 จุดตอบ 401 ทั้งสองรอบ
- เทียบ Playwright 17 views บน desktop 1440px และ mobile 390px หัวข้อ เนื้อหาหลัก ลิงก์ ปุ่ม ความกว้างหน้า และปลายทาง redirect ที่ตรวจได้ให้ผลตรงกัน หน้าแรก รายการสินค้า TGAT และ A-Level แสดงชื่อบริษัท คำอธิบาย และลิขสิทธิ์ที่ Footer เพิ่มตาม Branding ลิงก์ใน Footer ตรงกับก่อนลง
- ที่ dev ทดสอบ UI กติกา Trial/สอบจริง รายการและหน้าแก้ไข Trial ในฐานะ Admin และพบ 83 พาร์ทที่แสดง “ยังไม่มี Version” ถูกต้องจาก Admin Catalog 105 รายการ ฐานเป้าหมายไม่มีบัญชี Admin ทดสอบที่ตั้งไว้ หลักฐานเส้นทางที่เขียนข้อมูลและหลังบ้านแบบล็อกอินใช้ผลจากฐาน dev
