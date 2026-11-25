# Webb API readiness: ownership and transition contract

## Current Readiness Snapshot — API-CLOSEOUT-37 — 2026-11-02

Focused ADM-13 contract review found no `WebbBundle` model or Bundle API. Existing `WebbOfferSet` can bind one Offer to multiple Exam Sets, but Student Checkout accepts explicit `{offerId, examSetId}` items, calculates amounts by summing each selected Offer row, and creates order/purchase pins per selected Set. Reusing multi-Set Offer links as a Bundle would not establish whether one price covers all Sets, whether each Set receives its own entitlement, or how versions are pinned. **Owner decision required:** confirm Bundle scope; define composition cardinality, price source/charge semantics, per-Set entitlement and version-binding rules; separately approve schema if the current per-Offer/Set model cannot represent the decision. No API/schema/DB/UI changes or tests. Source at that checkpoint **84/107 (78.5%)**; Formal Runtime **0/107**. **Next:** continue another independent exact-contract gap; ADM-13 remains blocked until this contract is defined.

## Current Readiness Snapshot — API-CLOSEOUT-38 — 2026-11-02

Closed the remaining STD-03 source criterion using the current schema: `POST /api/webb/orders` requires a bounded idempotency key, maps it to a deterministic student-scoped value in the existing unique `WebbOrder.orderRef`, replays the persisted Order/current status for the same normalized Offer/Set items, and returns 409 for a payload mismatch. Checkout reuses the in-memory key on retry for the same item and creates a new key when the selection changes. No new field, migration, or DB operation was needed.

- **Verification:** focused idempotency tests **5 PASS / 0 FAIL / 0 SKIP**; Full WebB runner `WEBB_RUN_LOCAL_DB_TESTS=0 bash scripts/test-webb.sh` exited **0**: contract suite **314 PASS / 0 FAIL / 4 SKIP**, compiled core suite **8 PASS / 0 FAIL**, domain integration **43 PASS / 0 FAIL**; `npx tsc --noEmit --pretty false` PASS; `git diff --check` PASS. The second-model source review found no additional remaining slice that can be completed without policy/schema decisions.
- **Gates:** Source **85/107 (79.4%)**; Formal Runtime **0/107**. No HTTP, Browser, PostgreSQL readback/write, or mutation was run. Browser access to `localhost:3003` remains blocked by the current policy verification failure; Student protected flow lacks an authorized session; DB write/readback remains unapproved.
- **Remaining decisions:** artifact storage/release (ADM-09); review lifecycle (ADM-12); Bundle schema/policy (ADM-13); approval decisions (ADM-17); refund/revocation (ADM-18); Solutions model/release (ADM-20); Dashboard/Payments/Finance semantics; public catalog eligibility (STD-02); timer/expiry (STD-06); ranking/privacy/solution access (STD-08); retry/refund requests (STD-09). Exam Catalog additive SQL approval and named disposable Development database target remain separate gates.

## Current Readiness Snapshot — API-CLOSEOUT-36 — 2026-11-02

Focused ADM-09 review confirmed `/api/webb/admin/exam-artifacts` exposes Admin-authorized Draft-only GET and Draft PDF upload; no Student artifact delivery or lifecycle/delete endpoint exists. `FileSystemExamArtifactStorage` writes immutable content-addressed files under `WEBB_DEVELOPMENT_ARTIFACTS_DIR`, but `createDevelopmentExamArtifactStorage()` explicitly refuses Production and requires an immutable object-store adapter there. **Owner decisions required:** select provider and durability/backup/retention/deletion behavior; define which Student role/entitlement may read which Version/Part and the release trigger. Do not infer that Published means student-accessible. No code/tests/HTTP/DB/Browser/session/schema changes. Source **84/107 (78.5%)**; Formal Runtime **0/107**. **Next:** continue another independent exact-contract gap; ADM-09 remains blocked pending policy/provider.

## Current Readiness Snapshot — API-CLOSEOUT-35 — 2026-11-02

Focused STD-02 inspection confirmed `GET /api/webb/catalog` delegates to `readWebbCatalog()`, whose Prisma query excludes Trial Products but otherwise includes Offers without filtering Product `isActive`/`isPublished`/`isOnSale`, Offer status, Exam Set active state, or Family/Subject/Group visibility. Those states contribute to the returned readiness flags; `WEBB_GLOBAL_SALES_OPEN` gates the `purchasable` result. Taxonomy visibility is not included in this browse query. **Owner decision required:** choose whether unavailable/inactive/unpublished/hidden/future/legacy items should remain listed with readiness reasons or be excluded, specify each state and category visibility rule, and confirm the same inclusion behavior for product/family/subject pages. Until then preserve current API behavior; do not infer public visibility. No code/tests/runtime/DB changes. Source **84/107 (78.5%)**; Formal Runtime **0/107**. **Next:** continue another independent exact-contract gap; STD-02 remains policy-blocked.

## Current Readiness Snapshot — API-CLOSEOUT-34 — 2026-11-02

Focused STD-06 inspection of the persisted Attempt model and Student attempt runtime routes found `WebbAttempt.startedAt` but no Attempt `expiresAt` or persisted Version-bound duration. The start/read/submit handlers do not enforce a timed expiry. Adding this capability needs the Owner to define duration basis (Version, Part, or another source), deadline calculation/time-zone behavior, and whether expiry submits, interrupts, or rejects an Attempt; the current model also needs separately approved persistence/schema work for durable enforcement. No rule was inferred and no source/schema/DB/UI changes or tests were made. Source **84/107 (78.5%)**; Formal Runtime **0/107**. **Next:** continue an independent exact-contract gap; STD-06 remains blocked pending policy and schema approval.

## BROWSER-FIRST-03 — Exam Management consumer recheck — 2026-11-02

Playwright confirmed the active `/webb/admin/exam-management` route renders `WebBExamCatalog` directly, bypassing `WebBAdminDemo`; the prior attempted `WebBAdminDemo` wiring was ineffective and reverted. Read-only Browser observation showed session GET **200**, no Catalog GET; a focused assertion failed. This is **FAIL — API consumer missing**. `exam-catalog`/`exam-management` remain blocked on missing persisted family display/flow/Part-settings fields and the contract for existing local edit actions. No Runtime, DB, write or capability score promotion. See `WEBB_SCREEN_API_CLOSURE.md#browser-first-03` for evidence and Owner decisions. API Source **84/107 (78.5%)**; Formal Runtime **0/107**; Production **NOT READY**.

## Current Readiness Snapshot — API-CLOSEOUT-33 — 2026-11-02

Focused ADM-12 route/model review confirmed there is no independent Review lifecycle API. `PATCH /api/webb/admin/exam-versions` with `save-content` accepts review evidence, writes a `WebbReviewRecord` with decision `APPROVED` and the same authenticated editor as reviewer, and publication requires an `APPROVED` record by that same user for the current manifest/content hash and all questions. `WebbReviewRecord.decision` is an unconstrained String; no reject/request-changes state or reviewer-role separation is defined. Do not add lifecycle transitions or change the current approval path by inference. **Exact Owner decisions:** (1) may the content author review their own version, or must reviewer differ; (2) allowed decision values and whether decisions are terminal/revisable; (3) which roles may review and publish; (4) required evidence and behavior after content hash changes. No code/tests/runtime/DB changes. Source **84/107 (78.5%)**; Formal Runtime **0/107**. **Next:** continue another independent exact-contract gap; ADM-12 remains policy-blocked.

## Current Readiness Snapshot — API-CLOSEOUT-32 — 2026-11-02

Focused Prisma/API contract check for ADM-04 confirmed the persisted models include `WebbExamFamily` (code/name/description/position/visibility), `WebbSubjectGroup`, `WebbSubject`, `WebbExamSet`, `WebbProduct`, `WebbOffer`, and `WebbOfferSet` relationships. The restored `/webb/admin/exam-catalog` still consumes `homeSubtitle`, `homeCoverImage`, `detailDescription`, and `flow`, none of which exist on these persisted models. The current API cannot provide those page values from PostgreSQL without a schema/data change; synthesizing them from seed or names would fabricate business data. **Exact decision required:** either approve a schema/data contract for those display fields, or explicitly approve changing the restored screen's live behavior to omit them (UI approval is separately required); also specify which existing edits must persist through current APIs. No code/schema/UI/DB changes and no tests/runtime activity. Source remains **84/107 (78.5%)**; Formal Runtime **0/107**. **Next:** continue an independent contract gap; ADM-04 stays blocked until this contract is decided.

## Current Readiness Snapshot — API-CLOSEOUT-31 — 2026-11-02

Reconciled the remaining incomplete capability rows against the current Tracker and accepted scope after ADM-04's restored-screen contract review. No independently implementable Source capability was found without inventing policy, changing schema, changing protected UI, or claiming runtime evidence. ADM-09 Student artifact access/retention, ADM-12 review lifecycle, ADM-13 bundles, ADM-17 approval transitions, ADM-18 refund/revocation, ADM-20 solutions, STD-01 shared-session invalidation, STD-02 public visibility, STD-03 persisted idempotency, STD-06 expiry, STD-08 ranking/solution access, and STD-09 retry/refund remain policy/schema gated. ADM-04 needs the authoritative source and persistence/display contract for the restored nested Catalog screen. ADM-01/15/21 consumer semantics remain as recorded in API-CLOSEOUT-22/API-CLOSEOUT-19. No source or tests changed; Source **84/107 (78.5%)**, Formal Runtime **0/107**. Security Gate remains closed; no session, HTTP, DB, Browser, or mutation activity. **Next:** resume implementation only for an exact existing-contract gap or after the relevant Owner decisions/approvals are supplied; keep Runtime gates separate.

## Current Readiness Snapshot — EXECUTION-CONTINUATION-01 — 2026-11-02

Updated only the stale `admin-catalog-screen-boundary` test expectation to include `exam-management`; no production code changed. WebB regression **306 PASS / 0 FAIL / 4 SKIP**, core **8 PASS**, domain integration **43 PASS**; TypeScript and diff-check PASS with local DB mutation tests disabled. Browser access to `localhost:3003` was denied because the browser security policy could not be verified; no alternate path, session, API request, or DB action was used. Source remains **84/107 (78.5%)** and Formal Runtime **0/107**. Existing policy/schema and catalog SQL/target approvals remain unresolved; no gate promoted.

## Current Readiness Snapshot — ADM-04-SOURCE-SET-01 — 2026-11-02

Added the existing-screen Set creation action and `POST /api/webb/admin/exam-sets` with same-origin/RBAC checks, persisted Family/Subject ownership, next sibling position, and serializable Prisma write; Catalog GET now includes Sets without Offers. Targeted tests **10 PASS**; full WebB **309 PASS / 0 FAIL / 4 SKIP**, core **8 PASS**, domain integration **43 PASS**; TypeScript PASS. Browser policy could not verify access to `localhost:3003`; no HTTP, DB, Browser or write evidence. Existing-schema Source integration is ready; API Source remains **84/107**, Formal Runtime **0/107**. No migration or gate promotion.

## Current Readiness Snapshot — API-CLOSEOUT-21 — 2026-11-02

ADM-01's existing “ชำระเงินรอยืนยัน” KPI consumes `pendingOrders` from persisted PENDING Orders, and “ผลสอบที่พักการเผยแพร่” now consumes the API's `heldResults` projection (`WebbExamResult.isPublished = false`). Both values are accepted only as non-negative integers; API failure/malformed values remain unavailable and do not fall back to local Live data. Existing markup and labels are unchanged. Targeted Dashboard consumer tests **5 PASS / 0 FAIL / 0 SKIP**. Full regression, TypeScript and diff-check are recorded in the Ledger. API Source remains **84/107 (78.5%)**; Formal Runtime **0/107**. No HTTP/DB/Browser evidence or Runtime gate promotion. ADM-15 and ADM-21 remain blocked on screen/data contract decisions (API-CLOSEOUT-19). **Next: API-CLOSEOUT-22.**

## Current Readiness Snapshot — API-CLOSEOUT-22 — 2026-11-02

Focused ADM-01 source reconciliation found no further safe metric mapping without a data/display decision. `GET /api/webb/admin/orders` defaults to `page=1&limit=50`; Dashboard passes no query and computes its chart/table/CSV from the returned page. `GET /api/webb/admin/dashboard` supports one `from/to` window and groups daily Orders by status with amount sums, but does not provide product/SKU dimensions or a second comparison window. The current screen exposes current and comparison date ranges, product-family filtering, GMV, sold items, distinct SKU, order counts, and filtered table/export. Do not treat a 50-row page as a complete period or ignore filters in Live mode.

- **Already connected:** pending-ticket, pending-order, and unpublished-result KPI counts from exact persisted API fields.
- **Decision required before completing remaining Dashboard consumer:** confirm (1) whether GMV counts only persisted `PAID` Orders and uses `chargedAmount`; (2) what constitutes a sold item and SKU (Order count versus OrderItem quantity and distinct Product identity); (3) whether product family means the existing UI's name substring grouping or a persisted taxonomy relation; (4) whether CSV covers the entire filtered result or just the page; (5) whether the API should accept paired current/comparison date windows.
- **Verification:** source inspection only; no tests, HTTP, DB, Browser, or session use. No source/runtime score changed. Checkpoint **API-CLOSEOUT-22**; next independent source work remains limited to contracts with exact existing semantics. ADM-15/21 retain their own Owner decisions.

## Current Readiness Snapshot — API-CLOSEOUT-23 — 2026-11-02

Remaining Capability Audit entries were screened against the existing Owner-decision register; no code was changed because each incomplete capability depends on policy, schema approval, or a missing acceptance contract. Concrete decisions: ADM-09 Student artifact access/retention; ADM-12 reviewer/decision/lifecycle; ADM-13 Bundle scope/composition/price/version/entitlement plus schema; ADM-17 decision vocabulary and Purchase/Attempt binding/history; ADM-18 refund/revocation policy; ADM-20 solution version/access/release plus schema; STD-01 whether shared-session invalidation is in scope (Shared Login remains protected); STD-02 public browse inclusion/availability; STD-03 idempotency scope/lifetime/replay/mismatch plus schema; STD-06 attempt duration/expiry; STD-08 ranking eligibility/tie/privacy and solution release; STD-09 retry/refund eligibility/limits/roles/history. See the capability rows and prior evidence in the Tracker/Ledger; no source re-audit was performed.

ADM-01 still needs the specific metric/filter/export decisions recorded in API-CLOSEOUT-22. ADM-15 and ADM-21 still need their Payments/Finance screen data contracts from API-CLOSEOUT-19. API Source remains **84/107 (78.5%)**; Formal Runtime remains **0/107**. No tests were run because no code changed. **Next: API-CLOSEOUT-24**, after Owner decisions or a newly identified acceptance-backed source gap.

## Current Readiness Snapshot — API-CLOSEOUT-24 — 2026-11-02

Hardened the existing ADM-01 Dashboard date parser to reject impossible calendar dates as well as malformed date strings. Validation now round-trips the parsed UTC date to the original `YYYY-MM-DD`; query bounds and DB behavior are otherwise unchanged. Targeted Dashboard tests **7 PASS / 0 FAIL / 0 SKIP**; Full WebB regression exited **0** (one TAP suite **289 PASS / 0 FAIL / 4 SKIP**, final domain suite **43 PASS / 0 FAIL / 0 SKIP**); TypeScript and `git diff --check` PASS. API Source remains **84/107 (78.5%)**; Formal Runtime **0/107**. No HTTP/DB/Browser/session or migration activity. Remaining policy/schema blockers from API-CLOSEOUT-23 persist. **Next: API-CLOSEOUT-25.**

## Current Readiness Snapshot — API-CLOSEOUT-25 — 2026-11-02

Hardened ADM-14 Orders `from`/`to` validation to reject impossible calendar dates using the same UTC round-trip check as Dashboard/Finance/Results. Existing range ordering, filters, pagination, and state transition rules are unchanged. Targeted Orders/Finance/Dashboard tests **7 PASS / 0 FAIL / 0 SKIP**; Full WebB regression exited **0** (final domain suite **43 PASS / 0 FAIL / 0 SKIP**; runner emits multiple TAP summaries); TypeScript and `git diff --check` PASS. API Source remains **84/107 (78.5%)**; Formal Runtime **0/107**. No HTTP/DB/Browser/session or migration activity. Remaining policy/schema blockers from API-CLOSEOUT-23 persist. **Next: API-CLOSEOUT-26.**

## Current Readiness Snapshot — API-CLOSEOUT-26 — 2026-11-02

Reconciled calendar-date validation for the focused date-filter endpoints: Admin Orders, Finance, Results and Dashboard all reject impossible `YYYY-MM-DD` values. Orders was the only gap and was fixed in API-CLOSEOUT-25; this checkpoint records the cross-route source check, not a further code change. Relevant targeted tests, Full WebB Regression, TypeScript and diff-check passed at API-CLOSEOUT-25. API Source remains **84/107 (78.5%)**; Formal Runtime **0/107**. Other incomplete capabilities remain policy/schema gated per API-CLOSEOUT-23. **Next: API-CLOSEOUT-27**, only for a newly identified acceptance-backed gap or after Owner decisions.

## Current Readiness Snapshot — API-CLOSEOUT-27 — 2026-11-02

Focused STD-08 consumer inspection: `/api/webb/student/history` returns one row per persisted Attempt, ordered newest-first, scoped to the authenticated student, and includes a published-result summary or `null`. The existing Student Overview history card is built from `useEnrolledExams()` and displays one row per enrollment/purchase, not per Attempt. Connecting the API as-is would change row cardinality; collapsing multiple Attempts to a purchase, choosing which Attempt/result to show, and the destination/result behavior are not defined. Do not aggregate or select a “latest” Attempt without acceptance. The endpoint's hidden unpublished result behavior remains safe and unchanged.

- **Owner decision needed:** choose whether the Overview history represents (A) each Attempt, matching the API; or (B) each enrollment/purchase, requiring an explicit grouping and result-selection rule. Also confirm whether selecting an Attempt should open its published result when present or only the general Results screen. No UI/consumer/API change was made.
- **Verification:** focused source inspection only; no session, HTTP, DB, Browser or tests. API Source remains **84/107 (78.5%)**; Formal Runtime **0/107**. **Next: API-CLOSEOUT-28** after this decision or another exact-contract gap is identified.

## Current Readiness Snapshot — API-CLOSEOUT-28 — 2026-11-02

Connected the existing Student Overview “ประวัติการเข้าสอบ” data consumer to `/api/webb/student/history` in Live mode. It displays one row per persisted `submitted` Attempt, matching the API's row granularity; the existing button still navigates to the Results view. The API projection now also returns allowlisted `subjectTitle` and `setName` fields (already included in its combined `title`) so the consumer preserves the existing row wording without parsing combined text. Unpublished results remain `null` and are not rendered as scores. Non-Live behavior remains unchanged; Live API failure does not fall back to local data or display the genuine-empty message, and reports a toast error.

- **Tests:** focused Student history API/consumer **6 PASS / 0 FAIL / 0 SKIP**; Full WebB Regression `WEBB_RUN_LOCAL_DB_TESTS=0 rtk bash scripts/test-webb.sh` exited **0** (final integration suite **43 PASS / 0 FAIL / 0 SKIP**; runner emits multiple TAP summaries); TypeScript and `git diff --check` PASS.
- **Gates/score:** API Source remains **84/107 (78.5%)** because the existing history API capability was already counted; Formal Runtime **0/107**. No authenticated Browser, HTTP, DB, test data, or write verification was performed. **Next: API-CLOSEOUT-29.**

## Current Readiness Snapshot — API-CLOSEOUT-29 — 2026-11-02

Connected the existing Admin Draft Artifact GET to the current PDF document row: in Live mode, only an artifact with a reference bound to a Version still cached as `draft` shows the existing-area “เปิดดู PDF” action. It opens the same-origin `/api/webb/admin/exam-artifacts` endpoint in a new tab with `noopener noreferrer`; the server remains authoritative and rechecks RBAC, Draft status, manifest/hash, Version/Part binding and stored bytes. No Published or Student delivery path, storage provider, release rule, or persistence behavior was added. API Source remains **84/107 (78.5%)**; no capability point added because the Admin Draft GET capability was already counted. Formal Runtime **0/107**.

- **Tests:** focused Artifact Preview/Binding/Version/Storage tests **33 PASS / 0 FAIL / 0 SKIP**; Full WebB Regression exited **0** (first TAP suite **295 PASS / 0 FAIL / 4 SKIP**, final integration suite **43 PASS / 0 FAIL / 0 SKIP**); TypeScript and `git diff --check` PASS.
- **Runtime:** no authenticated Browser/API request or PostgreSQL readback performed. Security Gate remains closed. **Next: API-CLOSEOUT-30.**

## Current Readiness Snapshot — API-CLOSEOUT-30 — 2026-11-02

Focused ADM-04 read-only reconciliation of the restored `/webb/admin/exam-catalog` route and its active consumer. The page renders `WebBExamCatalog`, whose model is nested `CatalogFamily → Subject/Set → Offer`, with family/subject navigation, home/detail copy and images, `flow`, per-part settings, and local save/edit behavior in `readCatalog()`/`localStorage`. The existing Admin Catalog GET returns flattened Product/Offer/Set projections; Taxonomy GET is a separate projection and neither alone supplies every existing page field. Direct replacement would lose fields or preserve stale seed/local business values. No consumer change was made. **Decision needed:** define the authoritative source for omitted content fields (or authorize their removal from Live behavior) and confirm whether this restored screen should be read-only or which existing edit actions must persist through the current API. Do not use seed/mock fallback in Live mode. No code/tests/runtime activity; Source **84/107 (78.5%)**, Formal Runtime **0/107**. **Next: API-CLOSEOUT-31** after the data/display contract is settled or another exact mapping is available.

## Current Readiness Snapshot — API-CLOSEOUT-19 — 2026-11-02

Reviewed the remaining ADM-15 Payments and ADM-21 Finance consumers against their existing API contracts. No source capability was added: Source remains **84/107 (78.5%)** and Formal Runtime remains **0/107**.

- **ADM-15 Payments:** the Prisma GET is an Order/Purchase operational-history projection. The current screen instead presents Webhook Event rows, provider connection status, and a recheck action backed by local provider/webhook projections. There is no lossless field mapping; converting Orders into Webhook Events would fabricate data. Keep the consumer gap blocked until the Owner defines the screen/API contract or approves a distinct persisted Order-history presentation.
- **ADM-21 Finance:** the API returns aggregate counts and raw base/charged amounts grouped by persisted Order day/status. The current screen expects detailed order rows and chart metrics from local data, and its visible explanatory text describes sample provider fees/VAT and browser-local records that the API does not supply. Do not wire the aggregate into those rows or claim settlement/revenue. Consumer work requires an approved screen meaning/data contract; keep existing UI unchanged meanwhile.
- **Verification:** no production source changed and no tests were run. No HTTP, DB, or Browser evidence was collected. Security Gate remains CLOSED; no Runtime gate or score was promoted.
- **Next:** continue only with a source/API consumer whose existing field contract maps to the current screen without changing its meaning. The current ADM-15/21 consumer gaps need Owner direction; the remaining policy/schema blockers are listed in the Tracker.

WebB currently has mixed data sources: some flows use server APIs while other screens still read browser fixtures or local projections. This document records the boundary for completing API consumption without changing the approved mockup screens.

**API gate:** Keep the approved Mockup behavior while completing the Admin and Client data boundary and browser verification. Development routes and Prisma models are active source and six Admin GETs have historical authenticated/readback evidence, but the overall integration remains incomplete and is not Production-ready. No screen should treat source presence alone as proof that data was saved.

## Current Readiness Snapshot — API-CLOSEOUT-14 — 2026-11-02

API Source is **84/107 (78.5%)**; Formal Runtime is **0/107**. Historical authenticated API/DB evidence remains scoped to its original source. Browser retesting remains paused pending Owner confirmation of session remediation. API-CLOSEOUT-14 added bounded read filters/pagination to ADM-17 Approvals GET; write decisions remain disabled. The remaining gaps still need policy/schema approval or Security Gate reopening. Production readiness remains NOT READY.

## Current Readiness Snapshot — API-CLOSEOUT-15 — 2026-11-02

Owner clarified scope as the full WebB Admin + Student API surface. Existing ADM-02 Students consumer now sends search/education/status/entitlement/page/limit and renders API pagination; ADM-22 Admin Roles reads persisted roles/memberships and uses the existing WebB access PATCH contracts; ADM-01 Dashboard's pending-ticket KPI consumes its existing aggregate endpoint and fails closed to an unavailable marker. ADM-17 approval GET query support remains included. Source stays **84/107 (78.5%)** because these changes integrate already-counted capabilities; Formal Runtime stays **0/107**. Targeted contracts: Students/Roles/Approvals **15 PASS**, Dashboard **3 PASS**, with 0 failures/skips; final full WebB regression exited **0** with local DB-mutating tests disabled; TypeScript and `git diff --check` passed. No authenticated Browser tests, HTTP tests, DB writes or Runtime gate promotions. Other Dashboard metric mapping and whole-WebB API/UI gaps remain; policy/schema-dependent work stays blocked. **Next checkpoint: API-CLOSEOUT-16** — continue API consumers whose field mapping is already defined; keep security/browser, write/readback, and policy/schema gates separate.

## Current Readiness Snapshot — API-CLOSEOUT-17 — 2026-11-02

ADM-21 Finance now returns persisted Order totals by status and an ascending per-day/status projection using the same validated `from`/`to` date window for both aggregates. Amounts are labeled as operational Order data; the response makes no settlement or reconciliation claim. Focused Finance tests **3 PASS / 0 FAIL / 0 SKIP**; TypeScript and `git diff --check` pass. Full WebB regression `WEBB_RUN_LOCAL_DB_TESTS=0 rtk bash scripts/test-webb.sh` exited **0** (the runner does not emit one aggregate TAP count). Source remains **84/107**; Formal Runtime remains **0/107**. No authenticated HTTP/Browser/DB readback or write evidence was collected. The Browser Security Gate remains CLOSED. **Next: API-CLOSEOUT-18**, which connects the existing Orders screen query controls to its server API.

## Current Readiness Snapshot — API-CLOSEOUT-16 — 2026-11-02

ADM-17's global Live Approvals table now passes Search/Status/Page/Limit to the existing GET contract and consumes server pagination metadata. Product/Set-scoped views remain locally scoped because the current persisted ticket model exposes no exact mapping for those filters. The POST decision path remains fail-closed. Targeted Approvals tests **7 PASS / 0 FAIL / 0 SKIP**; TypeScript and full WebB regression pass; DB-mutating tests were disabled. Source remains **84/107**; Formal Runtime remains **0/107**. No authenticated HTTP/Browser/DB write evidence was collected. The Browser Security Gate remains CLOSED. **Next: API-CLOSEOUT-17.**

## Current Readiness Snapshot — API-CLOSEOUT-18 — 2026-11-02

ADM-14's Orders table now sends Search/Status/Date/Page/Limit controls to the existing Prisma-backed GET and consumes the response page and total. The unfiltered projection remains for existing Dashboard/CSV behavior. API search includes persisted payment method to preserve the screen's searchable fields. Targeted tests **5 PASS / 0 FAIL / 0 SKIP**; TypeScript passed. Full regression exited **0** and `git diff --check` passed. Source remains **84/107**; Formal Runtime remains **0/107**. No HTTP, DB readback/write or Browser evidence was collected. **Next: API-CLOSEOUT-19.**

## LIVE-API-READINESS-01 — Source inspection only — 2026-11-02

The runtime-mode helper is hard-coded Live (`true`) rather than environment-selected, but many UI features still consume fixture/local projections or do not call their active API route. API/UI/DB/Browser status for all ADM-01–24 and STD-01–09 features, actual source environment-variable names, dependency batches, acceptance, test-data and rollback plans are recorded in [WEBB_LIVE_API_READINESS.md](WEBB_LIVE_API_READINESS.md). No session, runtime or database was accessed and no tests were run. Security Gate remains CLOSED; Source **80/107**, Formal Runtime **0/107**.

## Data ownership

| Data | Server owner when API is added | Current mock source | Stable identity and rule |
| --- | --- | --- | --- |
| Student | Webb account service | Admin `students`; Client account key | Server ID; email and display name are attributes, not join keys |
| Order | Checkout/payment service | Admin `orders`; Client `webb-demo-orders` | Order ID and immutable amount/currency snapshot; payment status changes only from verified payment events or authorized refund actions |
| Purchase / entitlement | Access service | Admin `purchases`; Client `webb-demo-purchases` | Purchase ID refers to one order item; entitlement is derived from paid, non-refunded purchase plus exam policy |
| Exam set/version | Exam catalog | Admin catalog/product/set keys; Client catalog fixtures | Set ID and immutable published version; an attempt keeps the version it started with |
| Attempt / answer / result | Exam service | Admin `attempts`/results; Client exam keys/ranking | Attempt ID; submission is idempotent and scoring records the answer-key version |
| Retry request | Support/exam service | Admin `tickets`; Client request state | Request ID refers to student, purchase, set, and interrupted attempt; one decision per request |
| Publication | Content/result service | Admin and Client browser publication keys | Explicit publication status per resource/version; public reads use server status |

## Current mock projection boundary

The Client mock store owns newly created orders and purchases, which carry canonical IDs independently of their visible reference. Admin projects those identified orders alongside existing Admin fixture rows; status and refund actions for the new rows target their canonical IDs. Client and Admin-created retry requests may reference a canonical paid purchase ID. New canonical purchases use purchase-scoped exam result, answer, and timer keys, while legacy purchases keep their existing keys; ambiguous legacy records are not automatically merged. Client payment events project into Admin webhook history, retaining legacy webhook keys. Exam activity also projects Admin attempt and audit examples.

The transition remains incomplete. Existing browser storage is non-transactional, so interrupted multi-key changes can leave partial state. Canonical payment, refund, retry and submission commands repair their projections on replay, and submitted attempts are reconciled when their exam is loaded. The shared Web Lock serializes the covered commands across supporting tabs, but does not make multiple storage writes atomic. Retry decisions record the prior attempt to prevent delayed recovery from overwriting a later attempt; ambiguous older decision markers are handled conservatively. Admin fixture commands remain mock-only, and older Client and Admin records have not been reconciled. Full browser workflow and business-command concurrency verification remain outstanding. Do not treat matching fixture references as evidence that records share an owner.

The catalog read projection retains added families, subjects, sets, and offers. It matches IDs first and supports legacy subject names and nonempty offer product IDs only when the match is unique on both sides; ambiguous records remain separate. This projection does not establish shared ownership for checkout or publication, which remain incomplete.

## Command boundaries

- **Payment succeeded:** verify provider event, deduplicate by provider event ID, update order, create purchase/entitlement, and append audit record in one transaction. Repeated events return the existing outcome.
- **Refund:** authorize Finance action, transition order and purchase, revoke future access according to policy, and append audit record in one transaction. Define the policy for an already submitted attempt before implementing this command.
- **Submit attempt:** require the owning student and active entitlement, persist answers and submission once, score against the pinned key version, then publish only according to result policy.
- **Approve retry:** require Support approval permission, a pending request, and a paid linked purchase. Decide the request, create the retry attempt or allowance, update entitlement, and append audit record in one transaction. Concurrent decisions must produce one outcome.
- **Delete student data:** use stable IDs to anonymize every dependent record consistently; retain only audit data allowed by the retention policy.

## Access boundary

The current `webb-admin-demo-auth` and role selector are presentation controls. A future Webb API must read a server session, verify Webb membership and resource/action permission on every request, and scope every query to the Webb site. The existing `gatpat-a` session membership is not Webb authorization. Client requests must authorize by the server account ID rather than a browser account flag. `401` means no session; `403` means a session without permission.

## Migration sequence

1. Refactor Admin and Client mock workflows one at a time while preserving routes, visible data, defaults, and actions.
2. Verify each affected workflow in the browser, then complete a full Webb interaction pass.
3. Only after the refactor is complete, plan the server schema, authenticated endpoints, transactions, and migration from browser storage.

## Current readiness (2026-11-01)

- Mock persistence is being centralized in `src/components/webb/mock-storage.ts`; the Client `demo-store`, Admin state hook, Admin purchase/ranking/attempt store, and Admin catalog projection use that boundary. Existing storage keys and browser events remain unchanged.
- The previous fire-and-forget API calls in mock checkout, payment, exam submission, and Admin order actions have been disconnected. The Mockup is the active data source until a complete server adapter can own those commands and their failures.
- Registration, student session/profile, exam state and commands, checkout summaries, and Admin session use mock operations with existing browser keys. New registered students, orders, purchases, attempts, and results carry identifiers, and Admin composes their projections alongside isolated fixtures. Browser state remains distributed across domain stores; a data-source switch is not safe yet.
- Prototype API route handlers now return HTTP 503 with `ok: false`; their inactive implementations are retained in adjacent `prototype.ts` files. They still lack server session authorization, trusted payment verification, server-owned answer keys, and consistent errors, and must not be re-enabled for real users.
- Webb Prisma models have no corresponding migration in `prisma/migrations`. Schema validation alone does not create tables.

## Required acceptance checks before API integration

1. Client registration, login, profile, catalog, checkout, purchase, exam, result, ranking, solution, and retry request screens use domain operations instead of direct browser storage.
2. Admin student, catalog, product, order, payment, entitlement, attempt, result, solution, approval, role, and audit screens use domain operations. Admin and Client views of the same business record have one owner.
3. Mock adapter retains the same routes, initial data, Thai labels, validation, permissions, and action results. Verify each flow in the browser in a clean session and with saved legacy data.
4. API adapter returns explicit success or failure; mutations await the server result before updating UI. It must not silently substitute a mock success on network or database failure.
5. Server contracts use stable IDs, authenticated membership, immutable price and exam-version snapshots, idempotent payment/submission commands, server scoring, and transactional entitlement changes.
6. Add a Webb migration and test with PostgreSQL running, stopped, and with an empty database. A stopped database must produce a visible failure for live writes.

**Gate: FAIL.** The structure is partially prepared. The acceptance checks above are not all complete; Webb is not ready to switch to a real API yet.

## Verification and remaining work

Run `bash scripts/test-webb.sh` with Node 22 and installed dependencies. It runs the mock and disabled-route tests with Node's TypeScript stripping, then compiles and runs the core and domain integration tests in a temporary directory. On 2026-11-01, all 82 tests passed (44 mock tests, 8 core tests, and 30 domain integration tests); `npm run build` also passed. These automated checks do not replace browser interaction or prove atomicity across multiple storage keys.

- [x] Prototype routes reject access; automated route tests cover each exposed method.
- [x] Exercise canonical student ownership, checkout, payment, refund, retry, legacy-key isolation, and interrupted-write replay in domain tests.
- [x] Serialize canonical student registry and business commands with a shared Web Lock; test queued writes, duplicate submissions, and recovery.
- [ ] Verify clean-session Client and Admin flows and saved legacy data in a browser, including visible results after reload.
- [ ] Complete shared ownership for catalog and publication records and remaining fixture actions; reconcile legacy data only when identity is unambiguous.
- [ ] Review retry and attempt identity across concurrent tabs and decide how transactional server commands will prevent conflicting decisions.
- [ ] Design and implement the authenticated server adapter, migration, transaction boundaries, and database failure behavior after approval to begin real API integration.

Chrome checks covered clean registration, login, Student and Admin screens, reloading results and Admin detail, legacy trial answer/result migration, and a synthetic two-tab Web Lock test. Catalog checkout was blocked because there were no selectable sets or supplied exam content; purchase, payment, submission, refund and retry were therefore not exercised through the actual UI. The synthetic lock check does not establish concurrent business-command correctness in the browser. These partial checks do not satisfy the browser acceptance gate.

## Canonical mock command serialization

Canonical order creation, payment/refund, entitlement reconciliation, retry request creation/decision, and exam start/submission now acquire the origin-wide `webb-mock-business-v1` Web Lock before reading persisted state. Client and Admin callers await command completion. The direct exam reset and deadline initialization paths use the same lock. Legacy ticket edits merge the latest canonical rows rather than overwriting them from a React snapshot.

The mock fails closed when Web Locks are unavailable. An in-memory queue protects only one tab, and a localStorage lease cannot safely exclude a suspended tab; neither is presented as a cross-tab fallback. This is serialization, not an atomic multi-key database transaction: existing replay/reconciliation repairs interrupted payment/refund/retry projections. The added tests exercise two queued callers, lock release after rejection, real order/payment/refund transitions, interrupted writes, and duplicate/stale exam submissions. Chrome's two-tab check exercised the lock synthetically; concurrent business workflows remain unverified in the browser.

Canonical Admin student/result projections coexist with legacy fixtures; fixture-only actions do not manage canonical student records. The authenticated server adapter remains incomplete. Answer autosave is still local per-attempt state; this change does not provide collaborative editing or conflict resolution for two tabs editing answers to one attempt.

Result publication can be set by product, set and version for canonical rankings; the all-results control also applies to canonical rows currently recorded, and provides the fallback for resources without an override. Canonical results display the recorded score rather than the historical example analysis. New orders snapshot the product version, which flows to purchases, attempts, results and solution visibility; new solution rows carry product, set and version identifiers, while legacy solution names use exact known labels. This mock does not snapshot the actual exam content or scoring key. Beyond the legacy trial migration and partial clean-session checks above, saved-data and end-to-end browser flows remain to be verified.

## Checkpoint — 2026-11-01 WebB Live Identity Foundation

This additive checkpoint supersedes the earlier statement that no WebB migrations exist. It does not mark the API readiness gate as passed.

- The existing Development `DATABASE_URL` and shared staff authentication session are retained. WebB student credentials live in `webb_student_accounts`; staff identity remains in shared `User`, with WebB authorization in `webb_admin_roles` / `webb_admin_memberships`.
- Applied additive migration `202611010004_webb_student_accounts` to local Development database `studyunith_gatpat_a_next`. `prisma migrate status` reports schema up to date. This migration creates only a `webb_` table and a `RESTRICT` FK to `webb_student_profiles`.
- Added Student register/login/session/logout handlers. Live mode uses salted scrypt password hashes, a WebB-specific signed HttpOnly cookie, server-side account revalidation, same-origin mutation checks, and sanitized profile responses. Mock mode keeps its existing session. Live registration does not store the password or use mock auth as authority.
- Added shared-staff-session Admin status/bootstrap endpoint. Only a logged-in shared `SUPERADMIN` can initialize the first active WebB membership. Existing role-permission matrices are interpreted by server API checks without granting absent permissions.
- Browser evidence: `/tmp/webb-browser-e2e/live-student-auth.json` — register, session, logout, rejected session, login, session, logout, rejected session passed. The unique test student was removed after confirming no order or purchase history.
- Verification: `scripts/test-webb.sh` — 103 passed, 1 skipped; TypeScript passed; Prisma validate passed; Live-mode Production Build passed; local PostgreSQL published-version guard and student-account persistence tests passed in rolled-back transactions; migration status is up to date.
- Still incomplete: Catalog, checkout/order creation, simulated payment, entitlement, attempt/scoring/results/retry/refund, and Admin Version Authoring are not yet end-to-end connected to API/DB. Existing API placeholders remain. Student purchase/history data remains mock-owned; Live mode is not production-ready until those journeys are implemented and verified.

## Checkpoint — 2026-11-01 Live Catalog and Exam API Foundation

- Added migration `202611010005_webb_offer_pay_price` with nullable `webb_offers.payPrice`, preserving old rows; deployed to the same local Development database.
- `GET /api/webb/catalog` reads Product/Offer/Set/Version rows, verifies canonical Manifest Hash, version-bound answer/scoring/review identities, and reads actual immutable artifact bytes back before reporting readiness. Global sales fail closed unless `WEBB_GLOBAL_SALES_OPEN=true`; no catalog rows currently exist in the DB, so the verified response is an empty catalog and new purchases are correctly rejected.
- `POST /api/webb/orders` requires the signed student session, accepts only Offer/Set IDs, rechecks shared readiness in a Serializable transaction, and computes base/pay price from DB-owned fields. It ignores client price/profile values. `WebbOffer.payPrice` retains the current mock checkout fallback formula for legacy null rows.
- Development Payment Simulator accepts only Success/Failed/Cancelled/Expired; production refuses the simulator. Successful payment transactionally creates version-pinned purchases and refuses duplicate/revision-mismatched entitlements.
- Added student-owned order/entitlement/result reads, known-version attempt creation, version-pinned server scoring (including existing TGAT3 dynamic engine), immutable answer/scoring snapshots, idempotent result submission, and Live API helpers that surface failures instead of falling back to mock success.
- Browser evidence: `/tmp/webb-browser-e2e/live-webb-api-smoke.json` — register/login/session/logout, empty Catalog/Orders/Entitlements/Results, invalid Offer rejection, and production Payment Simulator rejection passed; the temporary student record was cleaned up after verifying no order/purchase history.
- Verification at this checkpoint: WebB test script 106 passed / 2 skipped; TypeScript passed; Live-mode Production Build passed; targeted local PostgreSQL transaction tests passed; `git diff --check` passed.
- Remaining before API readiness: Admin Version Authoring/Publication persistence, role/approval/student/attempt/refund APIs, Solution publication/data, complete live Student/Admin UI repository adapters, real populated-version purchase-to-result browser journey, and verification with Exam Version rows authored through Admin. The API readiness gate remains FAIL/PARTIAL; no production readiness claim.

## Checkpoint — Admin Catalog Persistence Foundation (2026-11-01)

- Added a permission-guarded WebB Admin catalog API for Product/Offer/Exam Set listing, creation, and updates. Writes use a Serializable transaction, validate IDs, price, required parts, and same-origin requests, and do not delete related records.
- Admin Product screen now reads WebB rows in Live mode, saves changed catalog values to the API, and can add the supported WebB offer types using the existing canonical product definitions. Mock mode remains on its existing browser-backed store.
- Added WebB-owned `isTrial` and `legacyVersionLabel` fields with additive migration `202611010006_webb_catalog_admin_fields`; applied to local Development DB `studyunith_gatpat_a_next`. Migration altered only `webb_products` and `webb_exam_sets`. Trial records are excluded from paid Student Catalog results.
- Newly created Product/Offer/Set records start with `isPublished=false`, no Exam Version pin, and `legacy-unknown`; a legacy display label cannot imply publication or readiness. Existing Version pins are preserved on update.
- Verification: targeted Admin contract/permission/route/schema tests 36/36 PASS; local PostgreSQL relation round-trip 1/1 PASS inside a rollback transaction; TypeScript, Live Production Build, Prisma validation/generation, and `git diff --check` PASS.
- At this Catalog checkpoint, Browser Admin CRUD and Version persistence were NOT TESTED. See the newer Admin Exam Version checkpoint below for current Version API status; Student purchase-to-result E2E remains unverified.

## Checkpoint — Admin Exam Version API and Publication (2026-11-01)

- Added Live database-backed Version listing, Draft creation/edit, Published-parent revisions, Questions, Answer Key/Scoring revisions, Review records, and artifact metadata persistence.
- Revision creation clones the Published parent's version-bound Questions, artifacts, Answer Key, Scoring and TGAT3 dynamic rules, remaps Question IDs, and creates new Revision/content hashes.
- Added server-side Publish validation over the saved Manifest, exact revision bindings, Review content hash, required Offer parts, Scoring/TGAT3 rules, and verified PDF bytes; Publication is compare-and-set and leaves Product/Offer sale state unchanged.
- Applied additive migration `202611010007_webb_exam_version_history` only to `webb_exam_versions` and `webb_scoring_revisions` on local Development database `studyunith_gatpat_a_next`.
- Verification: full WebB runner 120 contract/API/schema tests (117 pass / 3 skipped), core 8/8, domain integration 43/43; TypeScript and Live-mode Production Build PASS; migration status up to date. Mock Admin critical Browser flows PASS.
- Latest Live Auth checkpoint: the requested shared Development identity signs in through NextAuth with base role `USER` and `siteKey=webb`; its WebB Super Admin membership is stored only in `webb_admin_roles`/`webb_admin_memberships`, with no WebA `SiteMembership`. Authenticated Admin Session/Catalog APIs return 200; guests receive 401. Loopback same-origin mutation checks pass on both localhost and 127.0.0.1.
- Live Draft/Review/Publish, Revision, and Artifact persistence remain NOT TESTED: Development DB `studyunith_gatpat_a_next` has zero rows in `webb_products`, `webb_exam_sets`, `webb_exam_versions`, `webb_exam_questions`, Answer Key/Scoring/Review, and artifact tables. No sample catalog/content was inserted; CS2 remains PARTIAL pending real exam content.

## P0 Catalog / Settings closeout reconciliation — 2026-11-02

MIG-009, MIG-010, and MIG-011 were individually approved, applied once, and post-checked on Development database `studyunith_gatpat_a_next.public`; Prisma history is up to date. Backup and isolated restore verification passed. Earlier statements in this document that these migrations were pending are historical and superseded by Ledger checkpoint `P0-CATALOG-SETTINGS-CLOSEOUT-04`.

Authenticated WebB Admin GET client success paths were observed for Catalog through Products, Settings, and Taxonomy before the Exam Catalog screen was restored to its branch-entry UI. Numeric HTTP codes and response bodies were not captured. PostgreSQL read-only state showed 0 products/sets/offers, 1 taxonomy family with 0 groups/subjects, and 0 settings rows. No write/readback flow was run. The old Taxonomy Browser evidence is not current-screen acceptance. WebA Browser regression remains blocked because the available session lacks WebA Admin permission.

**Disposition: PARTIAL, not DONE.** The identified schema blockers are resolved, but formal Runtime remains 0/107 and API Source remains 70/107 (65.4%). Do not claim API_VERIFIED/DB_VERIFIED or overall API completion from these scoped reads. See Tracker and Ledger closeout reconciliation. `AGENTS.md` now requires explicit written owner approval for any WebB UI change; only a specifically requested restoration for named screen(s) is exempt.

## API-CLOSEOUT-05 — 2026-11-02

- Current baseline: API Source **80/107 (74.8%)**; Formal Runtime **0/107**. No source capability was added in this closeout pass.
- Read-only probe of `localhost:3003` failed to connect; no numeric HTTP status was obtained. Prior unauthenticated 401s remain access-denial evidence, not positive runtime verification.
- `WEBB_RUN_LOCAL_DB_TESTS=0 bash scripts/test-webb.sh` exited 0; domain integration 43/43 passed. Aggregate full-suite count was not captured because tool output was truncated. TypeScript and `git diff --check` passed.
- No source/UI/DB/schema/migration/WebA/Shared Login changes. Exact policy decisions and session prerequisites remain in Tracker `API-CLOSEOUT-04`; formal gates unchanged.

## API-CLOSEOUT-06 — 2026-11-02

The focused Capability Audit review found no source-only implementation that can safely close a remaining criterion under current acceptance and schema. Policy-dependent gaps remain unimplemented; runtime remains **0/107** because port 3003 is unavailable and no authorized Admin session is available. Source remains **80/107 (74.8%)**. No tests were needed for this documentation-only screening; no gates were promoted. See Tracker `API-CLOSEOUT-04` decision sheet and `API-CLOSEOUT-06` checkpoint.

## API-CLOSEOUT-07 — 2026-11-02

Port 3003 has a Node listener (PID 75231). Fresh unauthenticated GET probes returned HTTP **401** for Students, Taxonomy, Orders, Results, Settings and Audit. This confirms only authentication denial. No positive API response, DB parity, or Browser gate is verified; Formal Runtime stays **0/107** and Source stays **80/107 (74.8%)**. No session/credential was accessed, and no source, UI, database or schema change was made.

## WEBB-ADMIN-PLAYWRIGHT-READ-01 — 2026-11-02

Existing anonymous Students E2E case passed against port 3003 (**1 PASS / 0 FAIL**): the Admin Students GET was asserted as 401 and the page redirected to sign-in. This does not verify an authorized Admin screen or DB parity. Formal Runtime remains **0/107**. Temporary test config was removed; no source/UI/DB/schema or credential/session changes.

## WEBB-PLAYWRIGHT-SETUP-01 — 2026-11-02

Added a dedicated VS Code-compatible Playwright config for WebB at `playwright.webb.config.ts`, separating Admin page tests and manual Admin session setup while retaining the general Playwright config. WebB discovery lists 15 Students tests and one auth setup test. Anonymous read-only case **1 PASS**; TypeScript and `git diff --check` PASS. No authorized session was used; Runtime remains **0/107** and Source **80/107 (74.8%)**.

## WEBB-ADMIN-STUDENTS-E2E-READ-02 — 2026-11-02

After owner-provided manual login, targeted Students read-only E2E results: **7 PASS / 0 FAIL / 1 SKIP** (TC-006/007/008/009/010/126/133/134). TC-007 asserted HTTP 200 and response contract `ok=true`, `data` array; TC-008 asserted anonymous 401 and redirect; TC-010 asserted reload GET 200; TC-134 verified no credential fields. Browser page/list/reload/search checks passed. TC-133 is intentionally skipped because the screen has no detail projection. TC-009 was corrected to target the Students load-error message; it had been over-counting an empty global alert container. No API/DB parity evidence was collected; Formal Runtime stays **0/107**, Source **80/107 (74.8%)**. TypeScript and diff check PASS; test-only change.

## API-SOURCE-05 source checkpoint — 2026-11-02

Added Draft-only Admin Answer Slot CRUD at `/api/webb/admin/exam-answer-slots`, bound to the exact Draft PDF Version Part and protected by existing WebB RBAC, same-origin checks, transactional revalidation, allowlisted payload/projection, and the applied database immutability triggers. Added scoped family/visibility/text filters to the existing Admin Taxonomy hierarchy GET. No UI, schema, or database changes were made.

API Source is **75/107 (70.1%)**; ADM-10 is 4/4 and ADM-03 is 4/4 at source. Runtime remains **0/107**. Full WebB regression: 255 PASS / 0 FAIL / 4 SKIP, core 43 PASS, domain integration 8 PASS; TypeScript and diff check PASS. ADM-04 filter semantics, STD-02 availability parity and any additional Settings policy remain open pending precise acceptance; no policy was inferred. See Tracker and `API-SOURCE-05` Ledger checkpoint.

## API-SOURCE-06 source checkpoint — 2026-11-02

API Source is now **79/107 (73.8%)**: 16 COMPLETE_SOURCE, 13 PARTIAL_SOURCE, 2 MISSING, 2 BLOCKED. ADM-01 gained windowed status/score breakdowns from persisted Order/Attempt/Result/Ticket records; ADM-19 now parses all declared date/product/publication filters and supports Version/binding filters plus safe grouped reporting; ADM-11’s existing version-bound revision contract was reconciled and covered explicitly; ADM-09 gained Admin-only Draft artifact read with Manifest/DB/byte verification. ADM-12 review lifecycle remains blocked pending owner-defined reviewer/decision rules. Student artifact release remains blocked pending storage and access policy.

Targeted tests: 32 PASS / 0 FAIL / 0 SKIP. Full WebB regression: 257 PASS / 0 FAIL / 4 SKIP, core 43 PASS, domain integration 8 PASS; TypeScript and `git diff --check` PASS. Four DB-mutating integration tests were skipped. No UI, DB, schema, migration, WebA, Shared Login, Published Version or historical-data changes. Formal Runtime remains **0/107**; source evidence does not promote runtime gates. See Ledger checkpoint `API-SOURCE-06`.

## API-SOURCE-07 source checkpoint — 2026-11-02

Source Completion remains **79/107 (73.8%)**; no capability point was awarded from validation tests alone. Admin Payments and Finance now reject impossible calendar dates in their existing persisted-data date filters. ADM-09/15/16/21/04 were reconciled against active handlers and current schema: Draft artifact read and persisted order/payment projection exist; attempt read/hide-result exists; Finance groups persisted current order status/amount; Catalog reads Product→Offer→Set. Remaining lifecycle, settlement, finance formulas, state transitions and exact relationship filters require owner-defined acceptance/policy. Targeted tests: 7 PASS / 0 FAIL / 1 SKIP (DB integration intentionally skipped). Full WebB regression exited 0; TypeScript and `git diff --check` PASS. No UI, DB, schema, migration, WebA, Shared Login, historical-data or published-version changes; MIG-009/010/011 were not reapplied. Formal Runtime remains **0/107**. See `API-SOURCE-07` in the Execution Ledger and Tracker for the owner decision list.

## RUNTIME-READ-01 — 2026-11-02

Read-only requests reached Development port 3003 (listener PID 75231). All six requested Admin GETs were called without credentials and returned numeric HTTP 401 with `{"ok":false,"error":"Authentication required"}`. This is RBAC denial evidence only; no authorized Admin session/browser connector was available. Therefore authenticated response contracts, filters/pagination/empty/error behavior and PostgreSQL row parity were not verified; no DB query was used as a substitute for an API comparison. All six remain `READ_VERIFIED: BLOCKED`, `WRITE_PENDING`; Full Capability PASS is not claimed. Formal Runtime Verified remains **0/107** and Source remains **79/107**. No source or UI change, database query/write, migration or test was performed. See Tracker decision package and Ledger checkpoint `RUNTIME-READ-01`.

Focused source-gap review during follow-up also found STD-03 order creation has no persisted idempotency key: valid POST retries create a new random `orderRef`. This remains BLOCKED pending owner approval of replay/key semantics and a separate schema approval. No current order behavior was changed.

## API-CLOSEOUT-01 — 2026-11-02

Closure review consolidated the remaining source and runtime blockers without changing code or data. Source remains **79/107**; Formal Runtime Verified remains **0/107**. The six Admin GETs are still blocked at authenticated read/RBAC because the available requests were unauthenticated HTTP 401; no PostgreSQL parity claim is available. The Tracker blocker register now records Owner actions for the remaining ADM/STD partial and missing slices, including Bundles, Approvals, Refund/Revocation, Solutions, Review, payment/finance policy, Attempt actions, catalog semantics, timer/ranking/retry and idempotency. No tests were run because no source changed; no UI, DB, schema, migration, WebA/Shared Login or historical data changed. MIG-009/010/011 remain applied and untouched.

## API-CLOSEOUT-03 — 2026-11-02

Focused source review confirms ADM-17 approval POST remains intentionally fail-closed: the existing ticket schema has no Purchase/Attempt relation or decision history, and approval eligibility/transitions require Owner policy. ADM-13 Bundles and ADM-20 Solutions lack models/routes and defined product/access rules. STD-03 Order POST has no persisted idempotency key; safe retry semantics need explicit approval and schema support. None were implemented. Source remains **79/107**, Formal Runtime **0/107**. No authenticated session or new runtime evidence was available. No tests were run because source did not change; no UI, DB, schema, migration, WebA or historical-data changes. Details and exact unblock conditions are in Tracker `API-CLOSEOUT-03` and its API Closure Runbook.

## API-SOURCE-08 — 2026-11-02

API Source is **80/107 (74.8%)**: ADM-04 Catalog relationship filtering moved 3/4→4/4. Catalog GET now accepts `productId`, `offerId`, `examSetId`, and `subjectId`, applying exact persisted relationship filters consistently to returned parent and nested rows while leaving the default projection unchanged. Payment history filter validation now covers all six persisted Order statuses. Results date filters reject impossible calendar dates. Targeted source contracts: **6 PASS / 0 FAIL / 0 SKIP**; TypeScript PASS; full `WEBB_RUN_LOCAL_DB_TESTS=0 bash scripts/test-webb.sh` exit 0, domain integration 43 PASS, DB-mutating tests disabled. No UI, DB, schema, migration, WebA, Shared Login, historical or Published Version changes. Formal Runtime remains **0/107**; prior six GETs remain blocked pending an authorized Admin session and read-only DB parity. See Tracker and Ledger checkpoint `API-SOURCE-08`.

## API-SOURCE-09 — 2026-11-02

Reviewed remaining safe-source candidates against current acceptance and schema. ADM-12’s Draft save stores an `APPROVED` ReviewRecord and publication validates its manifest/content hash, but reviewer separation, decisions and independent lifecycle transitions lack approved rules. ADM-23 has only the existing `sales`/`social` key contract; its third source criterion is undefined. ADM-15 lacks a provider payment-event source; ADM-16 lacks an approved action-state matrix; ADM-21 lacks finance period/formula definitions; ADM-09 Student release/storage lifecycle remains policy gated. No additional behavior was implemented. Source remains **80/107 (74.8%)**; Formal Runtime remains **0/107**. No source tests were needed; no UI, DB, schema, migration, WebA/Shared Login, historical or published data changes. See Tracker and Ledger checkpoint `API-SOURCE-09`.

## API-CLOSEOUT-04 — 2026-11-02

Consolidated the remaining runtime and source decisions into one Tracker decision sheet for all listed ADM/STD capabilities. It includes current behavior, safe options/recommendations, and exact Owner decisions needed before implementation. Source remains **80/107 (74.8%)**; Formal Runtime remains **0/107**. Runtime GETs still require an authorized Admin session and read-only PostgreSQL parity. No business rule was inferred; no source, UI, DB, schema, migration, WebA/Shared Login, historical or published data changed. MIG-009/010/011 remain applied and were not reapplied. No tests required because no code changed.

## RUNTIME-READ-03 — 2026-11-02

Authenticated read-only GET verification passed for Students, Taxonomy, Orders, Results, Settings and Audit (HTTP **200** each; body `ok:true`). Targeted Playwright: **6 PASS / 0 FAIL / 0 SKIP**, including invalid-query **400**, no-match empty projections, pagination and PostgreSQL readback. Database identity was `studyunith_gatpat_a_next.public` with `transaction_read_only=on`; counts were Students 1, taxonomy family/group/subject 1/0/0, Orders 0, Results 0, Settings 1, Audit 3. Settings values, hierarchy counts, Orders/Results totals and ordered IDs, and Audit page IDs matched SQL. Orders and Results are empty, limiting positive filter and non-empty pagination coverage. Browser reload checks for all six screens were not part of this run (Students Browser evidence remains in `WEBB-ADMIN-STUDENTS-E2E-READ-02`). Auth/API-read/DB-readback gates pass for these GETs; Browser is partial; writes pending. Formal Runtime remains **0/107** and Source **80/107 (74.8%)**. TypeScript and `git diff --check` PASS. No UI/API implementation, DB write, schema, migration, WebA/Shared Login or auth-state file changes.

## RUNTIME-BROWSER-04 security gate — 2026-11-02

Authenticated Browser verification is paused. The focused Auth review found JWT session strategy (`maxAge` eight hours) with no per-session revocation endpoint/denylist or token-version check. Local sign-out, deleting storage state, or fresh login does not establish revocation of a copied JWT. Owner can disable the affected WebB membership through the existing authorized WebB admin process; the per-request membership check then blocks WebB Admin APIs, but does not revoke the shared JWT or touch WebA membership. Global secret rotation can invalidate shared JWTs but can affect every WebA/WebB session and needs coordinated Owner approval. No auth or Shared Login changes were made. Await Owner confirmation of containment and an authorized fresh test identity/session before resuming; do not provide credentials/tokens in chat. Formal Runtime remains **0/107**; Source remains **80/107 (74.8%)**.

### Owner Security Decision — RUNTIME-BROWSER-04

Owner decision: **Not completed; keep Browser tests blocked.** Do not use `.auth/admin.json`, repeat 401 probes, or run Full Regression. No changes to Shared Login, WebA, membership, JWT secrets, or database are authorized. Preserve RUNTIME-READ-03 evidence unchanged. Authenticated testing remains paused until the Owner confirms session handling. API Source remains **80/107**; Formal Runtime remains **0/107**.

## SCREEN-CLOSURE-01 — 2026-11-02 — Batch 01 source inspection

Inspected active routes and current consumers for ADM-01 Dashboard, ADM-02 Students, ADM-22 Admin Roles, ADM-23 Settings and ADM-24 Audit. Dashboard has a Prisma aggregation endpoint but its screen calculates much of the view from other fetched arrays/local projections; Admin Roles uses local mock state although access APIs exist; Students GET/POST/PATCH, Settings GET/PATCH for `sales`/`social`, and Audit GET have consumers. Dashboard is not connected to its aggregation endpoint; Students and Settings writes have no runtime readback; Audit filters/paging/export remain client-side on the loaded projection. Source test files were identified but not run. Detailed action checklist and 33-feature matrix are in [WEBB_SCREEN_API_CLOSURE.md](WEBB_SCREEN_API_CLOSURE.md).

No code, UI, browser, HTTP, DB, auth/session, schema, migration or production changes; no credentials or environment values read. Security Gate remains CLOSED. API Source remains **80/107 (74.8%)**; Formal Runtime remains **0/107**. Owner decisions: ADM-22 role/permission and membership policy; Dashboard metric/consumer acceptance; Settings additional-key scope; Audit export scope; security remediation and isolated DB write-test authorization. Batch 02 source inspection is next; no runtime gate promoted.

## SCREEN-CLOSURE-01-FIX-A — 2026-11-02 — ADM-24 consumer blocked on total contract

Owner approved only the Audit data consumer wiring while preserving existing UI. Source inspection confirms the Audit endpoint accepts `q/page/limit` but responds with `data` and `nextPage`, no total count. The current shared table pagination requires an exact total/page count and last-page control. Consumer-only implementation cannot satisfy both the response contract and current UI without fabricating totals or changing pagination behavior. No source implementation/tests were made. This blocker was superseded by the Owner approval and completion recorded in `SCREEN-CLOSURE-01-FIX-A2` below. Source remains **80/107**; Formal Runtime **0/107**; Security Gate CLOSED.

### Owner Approval and Completion — SCREEN-CLOSURE-01-FIX-A2

Owner approved the read-only Audit API contract extension and consumer integration. API returns database-derived `total` plus `page/limit/totalPages`, retaining `data/nextPage`; count and page rows use the same `q/actor/action` filters and stable ordering. Actor/Action map directly to persisted fields and distinct DB values populate existing dropdowns. Consumer uses server rows/pagination metadata; no mock fallback or visual markup/layout/style changes. Existing CSV action fetches matching API pages only on explicit download. Targeted tests **9 PASS / 0 FAIL / 0 SKIP**; TypeScript and `git diff --check` PASS. Source integration PASS; no Runtime promotion: current HTTP, PostgreSQL parity and Browser evidence remain pending with Security Gate CLOSED. Source **80/107**; Formal Runtime **0/107**.

## RUNTIME-READ-05 — 2026-11-02 — ADM-24 scoped read verification

Owner approved remediation and a fresh session path. A separate manual setup generated `.auth/admin-runtime-read-05.json`; no existing `.auth/admin.json` was used/read. Targeted Playwright: Audit **2 PASS / 0 FAIL / 0 SKIP**; Dashboard/Students/Roles/Settings **4 PASS / 0 FAIL / 0 SKIP**. Audit API returned HTTP **200** for list, search, Actor/Action filter and pagination queries; malformed page returned **400**. Read-only PostgreSQL identity, filtered counts and ordered page IDs matched the API. Browser Audit load/reload, no-match empty state, search, Actor/Action selection and page-size request passed; Dashboard/Students/Settings screens and observed GETs passed load/reload; Roles page rendered without an Access API request. No console/page errors or DB writes/test data. API page 2 parity was checked when data permitted, but Browser next-page navigation was not exercised. Scoped AUTH/API_READ/DB_READBACK gates pass for Audit; Browser gate is partial. Source **80/107 (74.8%)**; Formal Runtime **0/107**; no formal capability promotion.

## SCREEN-CLOSURE-02 — 2026-11-02 — Batch 01 decision preparation

Focused source inspection only; no implementation or tests. ADM-01 Dashboard remains `API_NOT_CONNECTED`: current UI metrics and filters are not fully represented by the existing aggregate API, so Owner must approve the exact metric/filter/table contract before consumer wiring. ADM-22 remains `MOCK_REMAINING / POLICY_BLOCKED`: the screen's mock role matrix has no approved mapping to persisted role keys/permissions and memberships. The access API is already Prisma-backed and Super Admin-gated; do not invent a mapping or change session semantics. Exact decisions and acceptance are recorded in `WEBB_SCREEN_API_CLOSURE.md`. Source remains **80/107**; Formal Runtime remains **0/107**.

## RUNTIME-READ-06 — 2026-11-02 — ADM-02 Students API/DB read

One targeted authenticated read-only test passed on the permitted local-access run: valid Students list and no-match search returned HTTP **200**, invalid page returned **400**, and response count/first ordered row matched PostgreSQL in `BEGIN READ ONLY` on `studyunith_gatpat_a_next.public`. The initial sandbox attempt could not obtain an HTTP response (sanitized transport limitation). No browser, write, or data creation was part of this test. ADM-02 scoped AUTH/API_READ/DB_READBACK is verified for list/search/pagination; screen filters remain local, writes remain unverified, Source remains **80/107**, and Formal Runtime remains **0/107**.

## RUNTIME-READ-07 — 2026-11-02 — ADM-23 Settings API/DB read

One targeted authenticated read-only test passed on the permitted local-access run. Settings GET returned HTTP **200**, `ok: true`, and an object; allowlisted keys and values matched PostgreSQL in `BEGIN READ ONLY` on `studyunith_gatpat_a_next.public`. The initial sandbox attempt could not obtain an HTTP response (sanitized transport limitation). No write or data creation. ADM-23 scoped AUTH/API_READ/DB_READBACK is verified for GET only; Browser evidence remains RUNTIME-READ-05 and write/readback remains pending. Source **80/107**; Formal Runtime **0/107**.

## RUNTIME-READ-08 — 2026-11-02 — ADM-01 Dashboard aggregation API/DB read

The existing Dashboard date-range endpoint returned HTTP **200** for a valid range and its day/status/count/charged/base trend buckets matched a PostgreSQL aggregate query in `BEGIN READ ONLY` on `studyunith_gatpat_a_next.public`; reversed date bounds returned **400**. Targeted E2E API/DB **1 PASS** on the permitted local-access run; the initial sandbox attempt had a sanitized no-response transport failure. Existing Dashboard source contract test **1 PASS**. This verifies only the API aggregate contract; the screen consumer remains disconnected and metric decisions remain Owner-blocked. No writes. Source **80/107**; Formal Runtime **0/107**.

## RUNTIME-READ-09 — 2026-11-02 — ADM-24 Browser pagination availability

Read-only Audit Browser navigation test received HTTP **200** for the first page. At the live dataset size and UI minimum of 10 rows per page, API metadata indicated fewer than two pages; conditional page-two test **SKIP** (0 PASS / 0 FAIL / 1 SKIP), with no data creation. The initial sandbox browser launch failed before test execution; permitted local-access retry completed the data-based skip. API-level page 2 at `limit=1` remains RUNTIME-READ-05 evidence; UI next-page navigation remains unverified. No gate/score promotion; Source **80/107**, Formal Runtime **0/107**.

## RUNTIME-READ-10 — 2026-11-02 — ADM-03/14/19 API/DB read verification

Three targeted authenticated read-only tests passed on the permitted local-access run (**3 PASS / 0 API FAIL / 0 SKIP**); initial sandbox attempts had no HTTP response. Taxonomy hierarchy counts matched PostgreSQL; no-match filter returned **200** empty and invalid visibility **400**. Orders page/count/newest row matched PostgreSQL; no-match query **200** empty and invalid page **400**. Results report count/score and newest row matched PostgreSQL; no-match filter **200** empty and invalid calendar date **400**. No Browser or write verification. ADM-03/14/19 scoped AUTH/API_READ/DB_READBACK pass; screen consumers and writes remain pending. Source **80/107**; Formal Runtime **0/107**.

## BATCH-02-SOURCE-01 — 2026-11-02 — focused source review

ADM-03 Taxonomy and ADM-04 Catalog APIs are source-complete, but restored `/webb/admin/exam-catalog` still uses `WebBExamCatalog` local catalog storage. The catalog hook is active for product/trial/real-exam Admin screens only. ADM-05 Parts has an existing Prisma API consumer in `AdminExamVersionPanel`; writes remain unverified. ADM-13 has no active Bundle model/route and requires Owner policy plus separate schema approval. Targeted source suites run with `node --experimental-strip-types --test`: **9 PASS / 0 FAIL / 0 SKIP**. No UI/product source or DB changes; API Source **80/107**, Formal Runtime **0/107**. Exact decisions are in `WEBB_SCREEN_API_CLOSURE.md`.

## LIVE-CONSUMER-02 — 2026-11-02 — ADM-19 Results

The owner-approved standalone Results consumer now reads `/api/webb/admin/results` with server-side `q`, date bounds and pagination. The API applies one Prisma filter to rows, count and score aggregates; stable ordering is unchanged. The screen uses API rows/aggregates without a Mock fallback. Unsupported Citizen ID, package/status semantics and unknown part IDs remain unavailable; Ranking and answer-detail mock projections are excluded for this route. Embedded Exam Management behavior is unchanged.

Targeted consumer/API contract tests: **5 PASS / 0 FAIL / 0 SKIP**; TypeScript and `git diff --check` PASS. Authenticated Browser/runtime and PostgreSQL parity were not run because the Security Gate remains closed. RUNTIME-READ-10 is historical and had no populated Results rows; it does not verify the new query or consumer. Source remains **80/107 (74.8%)**; Formal Runtime remains **0/107**.

## API-CLOSEOUT-08 — 2026-11-02 — ADM-09 artifact source recheck

Focused inspection confirmed the existing Admin artifact contract is Draft-only and Version/Part-bound with manifest/hash/byte verification; uploads are same-origin and Draft-bound. Targeted artifact binding and client/server storage tests: **10 PASS / 0 FAIL / 0 SKIP**. No source change, DB write, schema/migration, UI, WebA/Shared Login or historical/published-data change. Student delivery/lifecycle remains Owner-policy blocked on durable provider/backup, retention/deletion and release/access rules. API Source remains **80/107 (74.8%)** and Formal Runtime **0/107**; no Runtime gates were inferred from tests. See Tracker and Ledger `API-CLOSEOUT-08`.

## API-CLOSEOUT-09 — 2026-11-02 — Owner-delegated conservative closeout

- **Decisions:** Keep Admin PDF artifacts Draft-only until provider durability, retention and Student release are defined; preserve current immutable ReviewRecord evidence without adding lifecycle transitions; defer Bundles and Solutions because no current model/contract exists; keep Payments as persisted Order/Purchase history without settlement claims; retain only the existing `hide_result` Attempt action; keep approval/refund/revoke/retry writes unavailable; retain the strict `sales`/`social` Settings allowlist; preserve Shared Login boundaries; retain fail-closed catalog readiness; do not add Order idempotency, attempt expiry, cohort ranking or solution delivery without exact contracts/schema approval. Existing WebB password-hash credential versioning invalidates old WebB student sessions; Shared Login is unchanged and live session/DB proof remains pending.
- **Finance basis:** use persisted `WebbOrder.day` and current Order status; expose counts plus raw base/charged amounts per day/status and the existing bounded date window. These are operational projections, not provider settlement, retained revenue, refund formulas or reconciliation.
- **Implementation:** `GET /api/webb/admin/finance` now uses a read-only Prisma transaction for status and day/status aggregates with the same date filter, and returns ascending `byDay` projections. Inferred financial totals and hard-coded currency were removed. The Admin API adapter’s local TypeScript imports now include `.ts` extensions so the Node ESM regression runner resolves the already-approved Audit/Results contract modules; this changes no UI or API behavior. ADM-21 source criterion credited **2/3→3/3**; API Source **81/107 (75.7%)**.
- **Tests:** focused Finance projection/API/Payments tests **4 PASS / 0 FAIL / 0 SKIP**; consumer regression after the import fix **17 PASS / 0 FAIL / 0 SKIP**. Full WebB regression `WEBB_RUN_LOCAL_DB_TESTS=0 bash scripts/test-webb.sh` exited **0** after the fix; TypeScript PASS; `git diff --check` PASS. The earlier pre-fix full run had 3 failures; those no longer reproduce after resolving the import paths.
- **Gates/safety:** no DB read/write in this change, no migration/schema/UI/WebA/Shared Login/auth/session/history changes; no authenticated Browser test because Security Gate remains closed. Runtime stays **0/107**; Source tests do not promote API/DB/Browser gates.
- **Remaining:** ADM-09 Student delivery; ADM-12 independent review; ADM-13 Bundle; ADM-15 provider settlement (deferred); ADM-16 additional transitions (deferred); ADM-17 decision workflow; ADM-18 refund/revoke; ADM-20 Solutions; ADM-23 third setting undefined; STD-01 Shared Login integration and live DB/session-flow proof; STD-02 public browse matrix; STD-03 idempotency; STD-06 expiry; STD-08 cohort ranking/solutions; STD-09 retry/refund. Some need separate schema approval. Runtime still needs Security Gate reopening and authorized Browser/API evidence; WebA regression needs an authorized WebA session.

## API-CLOSEOUT-10 — 2026-11-02 — Payments/Attempts scope reconciliation

- ADM-15’s accepted API contract is persisted Order/Purchase operational history: existing endpoint returns allowlisted Order rows, linked Purchases, all persisted statuses and bounded filters/pagination. Provider settlement/events are explicitly not represented. Source criterion: **3/3**.
- ADM-16’s accepted Admin action surface is only `hide_result`. The route enforces same-origin and `attempts.update`; a published Result is hidden and audited in one serializable transaction, repeated hide is idempotent, absent Attempt is 404, missing Result and serialization conflict are 409. It does not change Attempt/Purchase state. Source criterion: **3/3**.
- Targeted Attempt/Payment tests: **4 PASS / 0 FAIL / 0 SKIP**. Full regression `WEBB_RUN_LOCAL_DB_TESTS=0 bash scripts/test-webb.sh` exit **0**; TypeScript **PASS**; `git diff --check` **PASS**. The condensed runner output did not expose a single aggregate TAP count. Source **83/107 (77.6%)**; Formal Runtime **0/107**. No UI, DB, schema, migration, WebA/Shared Login or authenticated Browser changes.
- Remaining source needs: Student artifact release policy; independent review lifecycle; Bundle model/contract; approval/retry/refund rules; Solutions model/release; Settings third capability; Student public catalog matrix; order idempotency/schema; attempt duration/expiry; cohort ranking/privacy; and Shared Login/session runtime evidence. Runtime remains blocked on Security Gate remediation.

## API-CLOSEOUT-11 — 2026-11-02 — STD-01 session-source reconciliation

- WebB student session lookup compares the signed credential version with the active persisted account hash. Password change verifies the old password, compare-and-updates the WebB account, audits the change and issues a new WebB cookie; Shared Login is not changed.
- Added targeted source contract tests. Student session/shared-auth targeted batch **11 PASS / 0 FAIL / 0 SKIP**. Full WebB regression `WEBB_RUN_LOCAL_DB_TESTS=0 bash scripts/test-webb.sh` exit **0**; TypeScript and `git diff --check` PASS.
- No capability point added: Shared NextAuth/session invalidation coverage and live DB/API evidence are still missing. Source **83/107 (77.6%)**; Formal Runtime **0/107**. No DB, schema, migration, UI, WebA, Shared Login or Browser change.
- Next checkpoint: `API-CLOSEOUT-12`; continue only with explicit, source-supported acceptance that does not require policy invention or crossing the Shared Login boundary.

## API-CLOSEOUT-12 — 2026-11-02 — ADM-23 Settings allowlist

- Adopted the current two-key Settings surface (`sales`, `social`) as complete; unspecified third/generic keys are intentionally rejected. This adds no setting or business behavior.
- Existing API has WebB RBAC, strict payload validation, same-origin mutation check, Prisma persistence, transactional audit and a current screen consumer. Targeted Settings/Live-only tests: **18 PASS / 0 FAIL / 0 SKIP**. Full WebB Regression exited **0**: contract suite **272 PASS / 0 FAIL / 4 SKIP**, domain integration **43 PASS / 0 FAIL / 0 SKIP**; TypeScript and `git diff --check` PASS. Local DB-mutating tests were disabled.
- ADM-23 Source **3/3**; total Source **84/107 (78.5%)**. Formal Runtime remains **0/107** because no current authenticated HTTP, DB write/readback, or Browser reload evidence was collected.
- No production code, UI, DB, schema/migration, WebA/Shared Login, credentials/session, or historical data change.
- Next checkpoint: `API-CLOSEOUT-13`.

## API-CLOSEOUT-13 — 2026-11-02 — Remaining Source blockers

- No production code changed: outstanding gaps require policy/schema or session authority not present in current source contracts. No Source/Runtime score changed; Source **84/107 (78.5%)**, Formal Runtime **0/107**.
- Conservative current behavior remains: Draft-only Student artifact delivery; no independent Review lifecycle; no Bundles/Solutions model; approval/refund/retry writes disabled; operational Order/Purchase payment history; single `hide_result` action; strict two-key Settings; fail-closed browse; no idempotency/expiry/ranking/solution rules beyond persisted projections.
- Exact decisions are listed in Tracker `API-CLOSEOUT-13`: artifact provider/release; reviewer/approval workflows; Bundle/Solution schema; refund/revocation; catalog eligibility; idempotency; exam duration/expiry; ranking/privacy; retry rules; and whether WebB-owned session invalidation is sufficient. Runtime testing requires Owner-confirmed Security Gate reopening.
- No tests/regression were run because no source changed. No DB, migration/schema, UI, WebA/Shared Login, credential, session or historical-data changes.
- Next checkpoint: `API-CLOSEOUT-14` after a scope decision or Security Gate reopening.

## API-CLOSEOUT-14 — 2026-11-02 — ADM-17 Approvals GET read contract

- Added optional `q`, `status`, `page`, and `limit` query handling to the existing RBAC-protected GET. Search covers persisted ticket reference, student name, product, attempt reference and reason. Status filters map the UI's existing labels to persisted status values; pending maps to persisted values other than the existing approved/rejected labels.
- Page rows and PostgreSQL total use the same filter; ordering is stable (`createdAt DESC, id DESC`), page size is capped at 100, invalid filters return 400, and response retains `{ ok, data }` with additive pagination metadata. The API adapter accepts optional query fields and types pagination; existing callers may continue omitting all query parameters.
- Targeted API/adapter contract tests: **5 PASS / 0 FAIL / 0 SKIP**. Full WebB regression `WEBB_RUN_LOCAL_DB_TESTS=0 bash scripts/test-webb.sh` exit **0**, including TypeScript; `git diff --check` PASS. No HTTP, DB readback or Browser Runtime evidence was collected.
- No Source score was added: ADM-17 decision/target-binding behavior remains blocked. Current Source **84/107 (78.5%)**; Formal Runtime **0/107**. No UI, DB, schema/migration, Shared Login, WebA or Mock decision behavior changed.
- Next checkpoint: `API-CLOSEOUT-15`; continue with another schema/policy-independent read Source slice only if its Acceptance Criteria are already explicit.

## BROWSER-FIRST-01 — Batch 01 source-to-screen closeout — 2026-11-02

- Examined all **28/28** action groups in the existing Screen Closure checklist: Dashboard 5, Students 8, Admin Roles 4, Settings 6 and Audit 5. No new matrix or repository-wide audit was created.
- Current consumer reconciliation: Dashboard connects the aggregate API for three supported KPIs; remaining dashboard summaries/trends/tables still depend on client-side projections and lack exact API equivalence. Students now sends supported server filters and page/limit and consumes pagination metadata. Admin Roles reads persisted access data and has supported PATCH consumers. Settings reads/writes only the established `sales`/`social` keys; provider/homepage/reset controls remain disabled. Audit sends search/Actor/Action/page/limit and uses server metadata.
- Focused contracts: **26 PASS / 0 FAIL / 0 SKIP** across Dashboard, Students, Admin Roles, Settings and Audit. `npx tsc --noEmit` PASS; `git diff --check` PASS. No source behavior changed.
- Security Gate was checked once against RUNTIME-BROWSER-04 and remains **CLOSED**. No session/auth state/credentials, authenticated Browser/API, 401 probe, DB access, writes, migration or test data were used. Browser status is **SECURITY_BLOCKED** for all five screens. Historical API/DB evidence remains scoped to its original checkpoint and is not promoted by source tests.
- Source remains **84/107 (78.5%)**; Formal Runtime **0/107**; Production **NOT READY**.
- Remaining Owner decisions: Dashboard metric/date/product-family contract; Admin Roles persisted role/permission mapping and deactivation/session semantics; whether a disposable Development identity/database is authorized for write/readback; any desired live Webhook/provider, homepage content/artifact and reset contracts. Browser requires prior-session remediation confirmation and a fresh authorized local session per RUNTIME-BROWSER-04.

## EXAM-CATALOG-SOURCE-01 — 2026-11-02 — Catalog/Management Source status

- The active catalog/management route is `WebBExamCatalog`. It reads `/api/webb/admin/taxonomy` and `/api/webb/admin/catalog`; persisted hierarchy and Product/Offer/Set/Part identities are projected into the existing UI.
- Family content updates use Taxonomy PATCH. Offer/Product create/update/status use Catalog POST/PATCH. Part create and non-Tutor-coupled rename use the existing Parts API. The embedded Exam Management panel reloads persisted Product/Set data. Product `isOnSale` and Offer `status` are distinct in the consumer and API contract.
- The API reuses `WebbExamFamily.description` for detail content and `WebbExamVersionPart.metadataSnapshot` for version-bound Part settings; flow is derived from direct-family vs subject-linked Set ownership. No duplicate schema fields were added for those concepts.
- Remaining contract gaps: no safe Offer/Part delete, no screen-side Set create/reorder, and the catalog Part modal has no API mapping for actual Version duration/settings, artifact uploads, or Answer Key data. Those fields must not be reported as persisted.
- Browser-only read evidence: Catalog/Taxonomy GETs returned 200 on active Exam Management routes and reloads; Products route Catalog GET/reload returned 200. Two separate `_next/image` GETs returned 400. No write or PostgreSQL readback was performed.
- Additive SQL is drafted in `WEBB_EXAM_CATALOG_MIGRATION_DRAFT.sql`; **not applied**. SQL approval and a separately named disposable Development DB target are pending. Source **84/107 (78.5%)**; Formal Runtime **0/107**; Production **NOT READY**.
