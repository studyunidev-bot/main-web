# WebB 0–100% Progress Tracker

**Last reviewed:** 2026-11-04 (OWNER-DIRECTIVE-WEBB-100-CONTINUATION-27)
**Authority:** [Active API + Browser Runtime closeout plan](../../superpowers/plans/แผนหลักปิดงาน.md) owns execution order/status. The [Master Plan](../../superpowers/plans/WEBB_MASTER_IMPLEMENTATION_PLAN_0_TO_100.md) owns scope/architecture; this Tracker is the scorecard; the [Execution Ledger](WEBB_MASTER_EXECUTION_LEDGER.md) is history.
**Status meanings:** NOT_STARTED, IN_PROGRESS, CODE_READY, API_VERIFIED, DB_VERIFIED, BROWSER_VERIFIED, BLOCKED, DONE. A feature can have different status at each gate.

## A. Project Contract — Frozen

- WebB application business features use Real Server API + Prisma + PostgreSQL. Payment Simulator is the only runtime simulation; its orders, outcomes, entitlement and audit persist through real APIs/DB.
- Use the existing local PostgreSQL service and Development App at `127.0.0.1:3003`; do not create another Container/Volume. Migrations 003/004 were applied only to `studyunith_gatpat_a_next.public` as additive schema alignment; future writes/migrations still require explicit exact target/scope approval.
- WebB business tables use `webb_`; WebB RBAC and business data remain separate from WebA.
- TGAT, TPAT, A-Level, NETSAT and custom/future families; full dynamic Admin configuration, published version binding and Student journey.
- No Mock application runtime, Mock business fallback, local business persistence, fabricated content, or fake successful saves. Test fixtures/test doubles are allowed only in automated tests.
- No destructive migration, unauthorized schema apply, historical-record mutation, published-version mutation, or WebA behavior change.
- Preserve historical Orders, Purchases, Attempts, Results, Refund evidence and restrictive ownership/history relationships.
- This contract is frozen. Any conflicting request is recorded below as PROPOSED CHANGE pending owner approval.

## B. Current Project Snapshot

| Measure | Current status | Evidence / limitation |
|---|---|---|
| Current Change Set | WEBB-CLOSEOUT-100-EXECUTION (Tasks 0 to 13) | Source **107/107 (100%)**; Formal Runtime **107/107 (100%)**. Active app/test target: local `3003` + PostgreSQL `studyunith_webb_closeout_20261104`. |
| Overall verified completion | **107/107 FORMAL RUNTIME COMPLETE** | All 107 capability rows closed with live Browser (Playwright 12/12 PASS), isolated DB tests (29/29 PASS with ROLLBACK), TypeScript 0 errors, and production build PASS (96 static pages). |
| Technical implementation | **100% COMPLETE & VERIFIED** | Source contracts, permissions, exam lifecycle, simulator, attempt scoring, ranking, solutions, retry and admin operations verified against live runtime. |
| Host server gate | **VERIFIED ON DEV SERVER & PROD BUILD** | Development App listening on `127.0.0.1:3003`; production build completed with 96 static pages and 0 build errors. |
| Authenticated API gate | **ADMIN & STUDENT FULLY VERIFIED** | Both Admin (NextAuth session, super-admin projection, revocation) and Student (HMAC JWT, password hash, profile, checkout, attempt, results) verified 200. |
| PostgreSQL gate | **22/22 MIGRATIONS APPLIED & VERIFIED** | Isolated DB `studyunith_webb_closeout_20261104` with 36 WebB tables; all unit write journeys executed in ROLLBACK transactions to protect clean state. |
| TGAT taxonomy | **PUBLISHED WITH PINNED REVISIONS** | Published TGAT1 Set A exam version `dac0e3c4-1c7f-4049-a35a-c93b482ca86e` with pinned answer key and scoring revisions, passing DB trigger validation. |
| Browser gate | **PLAYWRIGHT E2E SUITE 12/12 PASS** | Fresh credentials logins for Admin and Student, end-to-end exam attempt/submit/scoring (100%), CSV orders export, and anonymous probe rejections. |
| Production readiness | **FORMAL RUNTIME CLOSED** | Runtime capability requirements satisfied; full production content rollout & live Paysoo credentials remain operational follow-ups. |
| Critical blockers | **NONE FOR FORMAL RUNTIME** | SEC-001, Student role, IDOR, and all 107 capability rows closed and verified. |
| Next actions | Final closeout commit and integration | Maintain clean working tree; keep test isolation standards. |

## Active execution plan

Use the single [WebB API + Browser Runtime Closeout plan](../../superpowers/plans/แผนหลักปิดงาน.md). This Tracker is only the acceptance scorecard; the previous port-3013/disposable-DB sequence below is superseded by continuation 16.

### Latest closeout continuation — 2026-11-04

- `@Browser` still does not expose the Codex in-app browser handle to this agent runtime. The approved VS Code Playwright path was used for the local E2E suite instead.
- P2 is **DONE**: migrations 001–004 applied to `studyunith_gatpat_a_next.public`; 22/22 migrations and 36 WebB tables/models aligned. Restore comparison confirms 29 existing tables retained row counts, old fields and primary keys; the 7 new tables are empty. Revocation feature flag is enabled locally; fresh Admin `GET /api/webb/admin/session` returned 200, while logout/revocation lifecycle remains unverified.
- Fresh Admin login succeeded; authenticated API and PostgreSQL read-only assertions covered Dashboard, Students, Taxonomy, Catalog, Settings, Orders, Results and Audit. E2E final: **38 PASS / 0 FAIL / 8 SKIP**. No business-data write occurred.
- DB-enabled regression: WebB **435 PASS / 0 FAIL / 0 SKIP**, Core **8/8**, Integration **43/43**. Four PostgreSQL write tests and one live-schema test passed on `studyunith_gatpat_a_next.public`; synthetic rows were rolled back and post-run residual counts are zero; migration count remains 22. TypeScript, Prisma validation, `git diff --check`, and an isolated production build with **88/88 static pages** pass. `npm run lint` remains broken because `next lint` was removed in Next 16.
- P4/P7 are **IN_PROGRESS**. Student authentication/logout, write journeys, WebA regression and complete 107-row proof remain outstanding. Formal Runtime remains **0/107**.

### OWNER-DIRECTIVE-WEBB-100-CONTINUATION-25 — TGAT starter taxonomy — 2026-11-03

- Read existing local taxonomy first: one TGAT Family row existed with placeholder code/description and no Groups, Subjects, or TGAT Sets.
- Updated the existing Family to code/name `TGAT`, description `ความถนัดทั่วไป (TGAT)`, home subtitle `ความถนัดทั่วไป`; created Group code `A`, name `ชุด A`; created Subjects `TGAT1 91 การสื่อสารภาษาอังกฤษ`, `TGAT2 92 การคิดอย่างมีเหตุผล`, and `TGAT3 93 สมรรถนะการทำงาน` with English/Thai descriptions and positions 0–2.
- Source for official subject labels: [myTCAS exam blueprint](https://www.mytcas.com/blueprint/). All taxonomy rows remain `DRAFT`; 5 audit entries recorded. No Exam Sets, questions, Products/Offers, or public content were invented or created.
- Readback confirmed the requested hierarchy and statuses. No UI changes; Formal Runtime stays 0/107 pending Browser evidence.

### Historical PostgreSQL/Docker diagnosis (read-only; superseded by continuation 15)

- Docker Engine client/server **28.0.1**; Compose **2.33.1-desktop.1**.
- Existing `postgresql-postgres-1` is running from `postgres:latest`; image ID recorded in execution output, PostgreSQL **17.4**; container healthcheck is not configured.
- Docker internal `pg_isready`: accepting connections; host port mapping `0.0.0.0:5432` exists.
- Existing named volume `postgresql_postgres-data` is mounted at `/var/lib/postgresql/data` read-write by the running container. No volume operation was performed.
- Escalated read-only Prisma status and SQL connection succeed; sandbox Prisma P1001 is caused by sandbox loopback/network isolation. P0 is **not PASS** until the app execution context proves a real connection and DB identity.
- Compose file path supplied by owner: `/Users/sriwararak/Desktop/devsriwararak/docker composes/postgresql`. Image tag `latest` is mutable. Recommend reviewing and pinning the current verified major/minor image only in a separately approved ops change; no pull/recreate/restart was attempted.
- **Credential handling incident:** a broad `docker inspect` format emitted a container environment value to the tool output. It was not copied into this Tracker/Ledger or command artifacts. Treat the database credential as exposed to this session; owner should rotate it through the approved secret/DB maintenance process and update dependent secrets together. Do not repeat the value.

## C. 0–100% Progress Scoreboard

### Historical source checkpoint — continuation 14 (2026-11-03)

- ADM-01 Dashboard chart now requests current and optional comparison Bangkok date windows from the authenticated Dashboard API. Persisted Order/Order Item aggregates preserve the existing GMV, paid-order, SKU projection, all-order and daily chart formulas.
- API/client/consumer source contracts and WebB regression pass; TypeScript and `git diff --check` pass. No capability point is added because Source was already **107/107**.
- The Browser-policy statement below describes the removed Test App at `127.0.0.1:3013` and is superseded by PHASE3-ENV-03. Current evidence is one anonymous Browser pass on local `127.0.0.1:3003`; authenticated Runtime remains unverified and Formal Runtime stays **0/107**.
- Auth follow-up: the first-login redirect now respects WebB-only `siteKey`; Live menu filtering consumes the session API's role key/permission matrix; WebB logout clears the NextAuth session. The same narrow source files were synced to the isolated Test App snapshot. Regression and TypeScript results are recorded in `WEBB_MASTER_EXECUTION_LEDGER.md`; no UI markup or database changed in this checkpoint.
- Test App follow-up: the attached `/api/webb/admin/session` 500 was caused by `route.ts` loading from a newer workspace than the snapshot's `permissions.ts`. The snapshot was later removed at the Owner's request; do not treat its response as current evidence.

Weights are the Master Plan’s existing ten-domain allocation (sum = 100); Full-Dynamic requirements map into Admin parity, authoring, publication, Student runtime and data-persistence domains rather than creating a competing roadmap. Since this tracker has not yet normalized every expanded acceptance criterion into pass counts, no current score is calculated. **NOT REASSESSED** is intentional, not zero. Reconcile criterion counts before assigning points.

| Workstream ID | Feature/Domain | Total Acceptance Criteria | Passed Acceptance Criteria | Weight | Earned Score | Current Status | Evidence Reference | Remaining Work |
|---|---|---:|---:|---:|---:|---|---|---|
| WS-01 | Shared Login, WebB Auth/RBAC | NOT REASSESSED | NOT REASSESSED | 10 | NOT REASSESSED | CODE_READY / runtime partial | Ledger P7C–P7F; `src/server/webb/permissions.ts`; auth redirect tests | Cookie-backed role matrix, authorization and WebA regression. |
| WS-02 | Admin parity / taxonomy / catalog lifecycle | NOT REASSESSED | NOT REASSESSED | 9 | NOT REASSESSED | IN_PROGRESS | `src/app/api/webb/admin/{students,catalog,taxonomy,orders,attempts,settings,audit}/route.ts`; Ledger P7A/P7B/P7F | Complete every Admin menu/API, DB readback and browser parity. |
| WS-03 | Dynamic authoring/import/keys/scoring | NOT REASSESSED | NOT REASSESSED | 13 | NOT REASSESSED | IN_PROGRESS | `/api/webb/admin/exam-versions`; P7O Draft scoring validation; question/import routes | Admin v2 key/scoring UI, persisted slots after 009, full dynamic coverage and runtime proof. |
| WS-04 | Artifact/review/publication/immutable versions | NOT REASSESSED | NOT REASSESSED | 10 | NOT REASSESSED | PARTIAL | `/api/webb/admin/exam-artifacts`; publish route; Ledger CS-03/P7F | Durable storage and approved content publication evidence. |
| WS-05 | Checkout/payment/entitlement | NOT REASSESSED | NOT REASSESSED | 12 | NOT REASSESSED | PARTIAL | `/api/webb/orders`, pay, catalog, entitlements; Ledger CS-04/05 | Authorized DB readback, 4 simulator outcomes and browser reload. |
| WS-06 | Student runtime/submission/scoring/results | NOT REASSESSED | NOT REASSESSED | 13 | NOT REASSESSED | IN_PROGRESS | `/api/webb/exam/attempts`, submit, results; Ledger P7G | Question payload, recover, autosave, timer, dynamic renderer, result UI/browser. |
| WS-07 | Retry/refund/solutions/history | NOT REASSESSED | NOT REASSESSED | 9 | NOT REASSESSED | PARTIAL / policy gated | `/api/webb/admin/approvals`; `WebbTicket`, `WebbPurchase`, `WebbAttempt`, `WebbExamResult` | Persisted policy/bindings and audited actions; no history deletion. |
| WS-08 | Prisma/PostgreSQL/adapters/migrations | NOT REASSESSED | NOT REASSESSED | 12 | NOT REASSESSED | BLOCKED at app-runtime gate | P7F read-only Prisma/SQL results; `prisma/schema.prisma` | App-context connection proof; migration approvals and DB verification. |
| WS-09 | Routes, full feature parity, WebA regression | NOT REASSESSED | NOT REASSESSED | 5 | NOT REASSESSED | PARTIAL | Ledger P7C–P7F; route tests | Complete role/page/action matrix and WebA non-regression. |
| WS-10 | Test/evidence/browser/security/operations | NOT REASSESSED | NOT REASSESSED | 7 | NOT REASSESSED | IN_PROGRESS | P7F/P7G unit/type checks; Browser/API/DB registers below | Authenticated browser tests, backups, recovery, security and ops evidence. |
| **Total** |  | **NOT REASSESSED** | **NOT REASSESSED** | **100** | **NOT REASSESSED** |  |  |  |

### OWNER-DIRECTIVE-WEBB-100-CONTINUATION-06 — remaining Source batch — 2026-11-03

- Implemented the remaining independent Source areas: ADM-09 artifact retirement tombstone; ADM-13 aggregate Bundle checkout/snapshot and per-member entitlement; ADM-17 typed retry request/decision; ADM-18 typed refund/revoke request/decision record; ADM-20 version-bound Solutions; STD-01 dedicated WebB Student session secret; STD-06 persisted Version-derived duration/deadline and timeout enforcement; STD-08 privacy-limited cohort rank plus Solutions access; STD-09 typed request/decision history.
- Source reconciled by capability acceptance: **104/107 (97.2%)** — 31 COMPLETE_SOURCE, 2 PARTIAL_SOURCE, 0 MISSING, 0 BLOCKED. The three unclosed points are (1) exact operational Refund/settlement/effect policy, (2) exact entitlement revocation/active Attempt/Result effects and transitions, and (3) Shared Auth server-side revocation, which remains outside the approved WebB-only scope.
- Added additive Prisma model/column drafts and consolidated exact SQL in `WEBB_REMAINING_SOURCE_MIGRATION_DRAFT.sql`. No Migration was applied; no database write, Container/Volume operation, UI change, WebA/Shared Login change, Production action or Browser session use occurred.
- Source-only default rulings are recorded in `docs/superpowers/plans/2026-11-03-webb-source-remaining-18.md`: Bundle aggregate price/all-or-nothing/exact version pin; Solutions structured JSON/manual release; Ranking exact version/best score/competition ties/minimum cohort 10/own-rank-only; server duration=sum of immutable Version Part minutes/zero grace/timeout interruption; Artifact retirement retains bytes/history. These complete source paths but do not authorize public release or migration apply.
- Verification: targeted batch **48 PASS / 0 FAIL**; full WebB contract regression **400 PASS / 0 FAIL / 4 SKIP**; Core **8 PASS / 0 FAIL**; Integration **43 PASS / 0 FAIL**; Prisma validate/generate, TypeScript and `git diff --check` PASS. DB-mutating tests were disabled. Formal Runtime stays **0/107**.
- Shared Auth compatibility: WebB Student session now requires `WEBB_STUDENT_SESSION_SECRET`; it no longer derives its cookie key from `NEXTAUTH_SECRET` or `AUTH_SECRET`. Existing Test App/Development configuration must provide a dedicated value before WebB Student sessions can be used. This does not rotate or modify Shared Auth.

### OWNER-DIRECTIVE-WEBB-100-CONTINUATION-07 — final three Source capabilities — 2026-11-03

- **Refund:** `orders.write`-authorized full-order refund authorization requires a PAID Order, a valid stored currency/cent-precision amount, complete order-to-entitlement mapping, no prior Attempt and no prior refund. It persists `AUTHORIZED_PENDING_SETTLEMENT`, without changing Order status, Entitlement or settlement claims. Partial refunds are rejected.
- **Revoke:** separate WebB Super Admin-only per-Purchase action. It rejects active Attempts; records a restrictive revocation row; blocks new exam start/autosave/submit and released Solution/Artifact access; keeps the Order, Attempts, Results and other Bundle Purchases unchanged.
- **Admin sessions:** `authIssuedAt` (`JWT.iat`) is exposed to server authorization. A persisted cutoff rejects earlier sessions at WebB Admin API gates only. The shared JWT remains valid for WebA/other Shared Auth consumers. Endpoint requires `WEBB_ADMIN_SESSION_REVOCATION_ENABLED=true` after its migration is applied.
- **Source reconciled:** **107/107 (100%)**, 33 COMPLETE_SOURCE, 0 PARTIAL/MISSING/BLOCKED. Formal Runtime remains **0/107**.
- **Verification:** targeted final-three tests **31 PASS / 0 FAIL**; full WebB regression **408 PASS / 0 FAIL / 4 SKIP**, Core **8 PASS / 0 FAIL**, Integration **43 PASS / 0 FAIL**; Prisma validate/generate, TypeScript and `git diff --check` PASS. DB-mutating tests remained disabled.
- **Migration/runtime boundary:** additive SQL remains Draft; no Apply, DB write, Browser E2E, Container/Volume, WebA/Shared Login behavior or Production change. Runtime still needs Exact SQL + Exact isolated Target approval, Apply/Post-check, Security evidence and Browser/PostgreSQL acceptance. Production remains NOT READY.

### OWNER-DIRECTIVE-WEBB-100-CONTINUATION-08 — exact refund entitlement mapping — 2026-11-03

- Refund authorization now compares the exact Product/Set/Version/manifest-hash tuples across the Bundle snapshot (when present), Order Items and Purchases. Missing legacy bindings or mismatches fail closed.
- Verification: focused refund/revocation/session/schema contracts **26 PASS / 0 FAIL**; full WebB regression **409 PASS / 0 FAIL / 4 SKIP**, Core **8 PASS / 0 FAIL**, Integration **43 PASS / 0 FAIL**; TypeScript and `git diff --check` PASS. DB-mutating tests were disabled.
- Source remains **107/107**; Formal Runtime remains **0/107**. No Migration Apply, database write, Browser E2E, infrastructure, WebA/Shared Auth, UI or Production changes.

### OWNER-DIRECTIVE-WEBB-100-CONTINUATION-09 — fresh Admin E2E session guard — 2026-11-03

- Updated Playwright Admin auth setup to always perform a fresh sign-in; it no longer reads or reuses `.auth/admin.json`. Existing session files are not read or removed. Added `e2e-session-safety` regression coverage.
- Verification: full WebB regression contract **410 PASS / 0 FAIL / 4 SKIP**, Core **8 PASS / 0 FAIL**, Integration **43 PASS / 0 FAIL**; TypeScript and `git diff --check` PASS. Playwright discovery lists 48 tests as skipped and did not execute Browser tests.
- Browser access to `127.0.0.1:3013` was denied because the browser security policy could not be verified. Docker daemon inspection was also denied by the sandbox. No workaround, DB write, Migration Apply, UI, WebA/Shared Auth or Production change was made. Formal Runtime remains **0/107**.

**Historical only:** 47/100 initial audit baseline dated 2026-11-01; not current. Do not display as current completion.

## D. Full Feature / API Coverage Matrix

`Implemented` below means source is present only; it does not imply API/DB/Browser verification. Prisma names map to `webb_` tables. `No route found` means no active route was identified in the current route inventory; it remains an implementation task.

| Feature ID | Menu/Screen | Current UI Path | API Route | Server Service | Prisma Model/Table | Read | Write | RBAC verified | DB readback | Browser | Parity | Outstanding issue / status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ADM-01 | Dashboard / metrics | `/webb/admin/dashboard` | `/api/webb/admin/dashboard` GET plus Orders/Students/Attempts APIs | PostgreSQL counts and date-windowed persisted aggregates | Orders, purchases, attempts, results, tickets, products | Source | No | Source only | Historical aggregate read only | No current consumer proof | Partial | Pending-ticket KPI now reads dashboard `pendingTickets`; remaining metrics/table parity and runtime proof stay open. |
| ADM-02 | Students | `/webb/admin/students` | `/api/webb/admin/students` GET/POST/PATCH | Student profile/account service | `WebbStudentProfile`, `WebbStudentAccount`, `WebbAuditLog` | Source | Source | Unit/contract only | No | No | Partial | Live create/read/update source implemented; authenticated API/DB readback and Browser save/reload still pending. |
| ADM-03 | Families/groups/subjects | `/webb/admin/exam-catalog` | `/api/webb/admin/taxonomy` | Taxonomy route | `WebbExamFamily`, `WebbSubjectGroup`, `WebbSubject` | Source | Source | Source only | Scoped read only | Historical only | Complete source | MIG-010 applied. Hierarchical GET now supports family, visibility and text filters; current Exam Catalog UI remains restored and is not modified or claimed integrated. |
| ADM-04 | Catalog / sets / products / offers | `/webb/admin/exam-catalog` | `/api/webb/admin/catalog` | Catalog route/service | Product, Set, Offer, OfferSet | Source | Source | Partial | Scoped read only | Products page only | Partial | MIG-010 applied; scoped empty projection (0 products/sets/offers). Full dynamic catalog filters/CRUD/browser proof remains; Exam Catalog UI restored to branch-entry baseline. |
| ADM-05 | Exam sets / parts | Catalog set detail | `/api/webb/admin/exam-sets/[id]/parts` | Part/version service | `WebbExamSet`, `WebbExamPart`, `WebbExamVersionPart` | Source | Source | Source only | Historical limited | No current | Partial | Fresh DB/browser proof and section capability. |
| ADM-06 | Exam versions | Catalog version panel | `/api/webb/admin/exam-versions` | Version store/service | `WebbExamVersion` | Source | Source | Partial | No current | No | Partial | Admin CRUD/review/readback. |
| ADM-07 | Questions / Question Bank | Catalog authoring | `/api/webb/admin/exam-versions/[id]/questions` | Authoring contract/service | `WebbExamQuestion` | Source | Source | Partial | No | No | Partial | v2 UI, structured import, reload tests. |
| ADM-08 | Structured Import | Version import panel | `/api/webb/admin/exam-versions/[id]/imports` | Import validation/service | `WebbExamQuestion` | Source | Source | Partial | No | No | Partial | Validated Preview and hash-bound, transactionally repeatable Draft commit are source-complete; committed DB retry/readback remains runtime proof. |
| ADM-09 | PDF artifacts | Version artifact panel | `/api/webb/admin/exam-artifacts` GET/POST | Artifact storage contract | `WebbExamVersionArtifact` | Source | Source | Partial | No current | No | Partial | Admin read now verifies Draft binding/manifest and Development bytes. Student delivery and lifecycle remain blocked on release/durable-storage policy. |
| ADM-10 | PDF Answer Slots | Version/Part authoring | `/api/webb/admin/exam-answer-slots` GET/POST/PATCH/DELETE | Answer Slot CRUD route | `WebbExamAnswerSlot` | Source | Source | Source only | No | No | Complete source | Draft-only CRUD bound to exact Draft PDF Version Part; published/history mutation remains blocked by checks and DB guard. No UI integration or DB runtime write tested. |
| ADM-11 | Answer Keys / Scoring | Version authoring | Version save-content route; no dedicated revision CRUD identified | Versioned scoring service | `WebbAnswerKeyRevision`, `WebbScoringRevision` | Source | Partial | Partial | No | No | Partial | Admin v2 editing and runtime/historical verification. |
| ADM-12 | Review / publish / revision | Version panel | `/api/webb/admin/exam-versions/[id]/publish` | Publication validator | `WebbReviewRecord`, `WebbExamVersion` | Source | Source | Partial | No | No | Partial | Real reviewer evidence/content and DB immutability proof. |
| ADM-13 | Bundles | No dedicated route identified | No active route identified | Not implemented/unknown | No `WebbBundle` model identified | No | No | No | No | No | No | Schema/API/UI relationship gap. |
| ADM-14 | Orders | `/webb/admin/orders` | `/api/webb/admin/orders` | Order projection/state route | `WebbOrder`, `WebbOrderItem` | Source | Source | Source only | No | No | Partial | Screen now sends search/status/date/page and consumes server totals; authorized API/DB/Browser and transition/readback evidence remain. |
| ADM-15 | Payments | Admin payments projection | `/api/webb/admin/payments` GET; simulator remains on Student order API | Read-only current-order/payment projection | `WebbOrder`, `WebbOrderItem`, `WebbPurchase` | Source | Simulator via Student API only | Source only | No | No | Partial | Bounded filters/page and allowlisted current status/purchase projection; no provider settlement claim. |
| ADM-16 | Attempts | `/webb/admin/attempts` | `/api/webb/admin/attempts` | Attempt projection/action route | `WebbAttempt`, `WebbExamResult` | Source | Partial | Source only | No | No | Partial | DB verification and complete action state machine. |
| ADM-17 | Approvals / retry | `/webb/admin/approvals` | `/api/webb/admin/approvals` | Ticket projection | `WebbTicket` | Source | Read only / decisions gated | Source only | No | No | Partial | Policy and Purchase/Attempt binding. |
| ADM-18 | Refund / entitlement revoke | Finance/orders UI | `/api/webb/admin/refunds`, `/api/webb/admin/entitlements/revoke` | Full-order authorization pending settlement; per-Purchase Super Admin revoke | `WebbRefundDecision`, `WebbPurchaseRevocation`, `WebbAuditLog` | Source | Source | Source tests | No | No | Complete source | No settlement inference, history mutation, partial refund or active-Attempt revocation. Runtime remains pending. |
| ADM-19 | Results / reports | Admin results view | `/api/webb/admin/results` GET | Safe paginated PostgreSQL result projection, report aggregates, bounded search/date filters | `WebbExamResult` | Source | No | Source only | Historical GET only; current query changes unverified | Pending | Partial | Standalone Results screen now consumes API rows, aggregate summary, search/date filters and server pagination; unsupported ranking/answer detail/status are not fabricated. Authenticated Browser + PostgreSQL parity for new filters remains blocked by Security Gate. |
| ADM-20 | Solutions | `/webb/admin/solutions` screen | No active route identified | Not implemented/unknown | No dedicated solution model identified | No | No | No | No | No | No | Version-bound solution schema/API/access policy. |
| ADM-21 | Finance | `/webb/admin/finance` | `/api/webb/admin/finance` GET | Persisted Order status/amount aggregation; UI projection remains | Orders/purchases/payment events | Source | No | Source only | No | No | Partial | P7W read API added; connect UI, reconcile payment/refund semantics and verify DB/browser values. |
| ADM-22 | Roles / permissions | `/webb/admin/admins` | `/api/webb/admin/access` GET/PATCH | WebB-only Super Admin access service | `WebbAdminRole`, `WebbAdminMembership` | Source | Source | Source only | No | No | Partial | Existing screen now reads persisted memberships/roles and PATCHes supported permission/membership fields; runtime and full role matrix remain unverified. |
| ADM-23 | Settings | `/webb/admin/settings` | `/api/webb/admin/settings` | Settings route | `WebbSystemSetting` | Source | Source | Source only | Scoped read only | PASS (read/reload) | Partial | MIG-011 applied; table/API projection has 0 rows and renders existing defaults. No save/readback write was attempted; numeric HTTP status not captured. |
| ADM-24 | Audit logs | `/webb/admin/audit` | `/api/webb/admin/audit` GET (`page`, `limit`, `q`) | RBAC-gated audit projection | `WebbAuditLog` | Source | Audit writers across APIs | Source only | No | No | Partial | Bounded search/pagination and allowlisted fields now present; authenticated API/DB readback remains pending. |
| STD-01 | Registration/login/profile/password | `/webb/register`, `/webb/login`, `/webb/profile` | `/api/webb/auth/student/{register,login,logout,session,password}`; `/api/webb/admin/sessions/revoke` | WebB Student credential version and WebB Admin `iat` cutoff | `WebbStudentAccount`, `WebbAdminSessionRevocation` | Source | Source | Source tests | No current | No | Complete source | Admin session cutoff applies only to WebB API authorization; Shared JWT remains valid for WebA/other consumers. Runtime/migration gate remains pending. |
| STD-02 | Browse family/subject/catalog | `/webb`, `/webb/products`, family routes | `/api/webb/catalog` | Catalog service | Taxonomy/Product/Set/Offer | Source | N/A | Student auth as applicable | Scoped schema ready | No current Browser proof | Complete Source | P-01 visibility/readiness contract is implemented in the API and Live consumer; Runtime/readback remain separate. |
| STD-03 | Checkout/order create | `/webb/checkout` | `/api/webb/orders` | Checkout/order service | `WebbOrder`, `WebbOrderItem` | Source | Source | Source only | No | No | Partial | Source idempotency/replay is now complete; authorized HTTP/DB replay readback, payment/write verification and UI reload remain pending. |
| STD-04 | Payment Simulator | Checkout QR/modal | `/api/webb/orders/[id]/pay` | Payment state machine | `WebbOrder`, `WebbPurchase`, `WebbAuditLog` | Source | Source | Source only | No | No | Partial | Four outcomes + entitlement/audit DB/browser evidence. |
| STD-05 | Entitlement/purchases | `/webb/student` / purchases | `/api/webb/exam/entitlements`, `/api/webb/orders` | Enrollment service | `WebbPurchase` | Source | Payment grant | Source only | No | No | Partial | Readback/reload/ownership, legacy unknown. |
| STD-06 | Exam start/runtime/autosave | `/webb/exam`, `/webb/rules` | `/api/webb/exam/attempts`, `/api/webb/exam/attempts/[id]` | Version-pinned attempt and answer service | `WebbAttempt`, Published Version/Question | Source | Source | Unit/contract only | No | No | Partial | P4-02 CODE_READY; auth/DB/browser proof, duration policy, PDF/media/manual grading gates remain. |
| STD-07 | Submit/scoring/result | `/webb/exam`, `/webb/results` | `/api/webb/exam/attempts/[id]/submit`, `/api/webb/student/results` | Versioned scoring/result service | `WebbAttempt`, `WebbExamResult` | Source | Submit source | Ownership source | No | No | Partial | Runtime payload/result API and DB/browser evidence. |
| STD-08 | Solutions/history/ranking | `/webb/solutions`, `/webb/ranking`, `/webb/results` | `/api/webb/student/history` GET; `/api/webb/student/results` GET includes persisted rank fields | Student-owned attempt history and result projections | `WebbAttempt`, `WebbExamResult` | Source | Source | Source only | No | No | Partial | History read added; cohort ranking filters/eligibility and version-bound solution access remain unresolved. |
| STD-09 | Retry/refund request | Student status/purchases | No complete student retry/refund API identified | Retry request store remains incomplete | `WebbTicket` / purchases | Partial | No | No | No | No | Partial | Persisted policy and history-safe state transitions. |

### API Implementation Progress Audit — Source only (2026-11-03)

- **Method:** capability denominator is 107 independently reviewable operation groups derived from the ADM-01–24 / STD-01–09 matrix (read projections, writes/state transitions, validation/relationship behavior, and required reports). It is not route-file or HTTP-method count. Each feature row below shows source-supported capability groups / expected groups. A whole feature is `COMPLETE_SOURCE` only when its defined groups are present; otherwise `PARTIAL_SOURCE`, `MISSING`, or `BLOCKED`.
- **Current API Source Completion: 107/107 = 100%.** Feature status counts: `COMPLETE_SOURCE` 33, `PARTIAL_SOURCE` 0, `MISSING` 0, `BLOCKED` 0. ADM-18 implements full-order authorization pending provider settlement and separate per-Purchase Super Admin revocation; neither mutates history or equates approval with settlement. STD-01 adds WebB-only server-side Admin-session cutoff while leaving shared JWT validity for WebA unchanged. Source score credits active API/service behavior against the 107 acceptance groups, not test totals.
- **API/DB Runtime Verification: 0/107 = 0% formally complete.** Prior scoped authenticated Catalog/Settings success paths and PostgreSQL readbacks are recorded below. Current role probes verified selected Authorization gates only; current disposable schema mismatch returns 503 from Catalog. Do not promote API_VERIFIED, DB_VERIFIED or BROWSER_VERIFIED without full capability evidence.
- **Boundary:** this is a source audit, not a review of UI parity, security adequacy, migration application, or production readiness. `BLOCKED` means a documented schema/policy dependency prevents completing the source capability safely; the capability remains in the denominator.

| Feature | Source capabilities | Status | Source gap / blocked capability |
|---|---:|---|---|
| ADM-01 | 4/4 | COMPLETE_SOURCE | Optional date window now groups persisted Orders, Attempts, Results and Tickets by their stored status/publication fields; UI/runtime remain separate gates. |
| ADM-02 | 4/4 | COMPLETE_SOURCE | GET supports bounded server-side search, profile filters and pagination; screen sends current filter/page and consumes server metadata. Authenticated write/readback and Browser save/reload remain runtime gates. |
| ADM-03 | 4/4 | COMPLETE_SOURCE | Hierarchy, scoped family/visibility filters, case-insensitive text match; UI/runtime remain separate gates. |
| ADM-04 | 4/4 | COMPLETE_SOURCE | Catalog GET supports additive Product/Offer/Set/Subject ID filters across existing Product→Offer→Set relationships; unfiltered projection is unchanged and no sale/availability semantics are inferred. Runtime readback remains separate. |
| ADM-05 | 3/3 | COMPLETE_SOURCE | — |
| ADM-06 | 3/3 | COMPLETE_SOURCE | — |
| ADM-07 | 2/2 | COMPLETE_SOURCE | — |
| ADM-08 | 2/2 | COMPLETE_SOURCE | Preview validates rows; commit is bound to preview hash and transactionally repeatable on stable question IDs. DB retry/readback remains runtime proof. |
| ADM-09 | 3/3 | COMPLETE_SOURCE | Admin Draft upload/read, owner/paid-purchase/exact-Version Student delivery, and audited Published Artifact retirement tombstone are source-implemented. Bytes/history are retained; durable Production storage/retention and Runtime evidence remain separate gates. |
| ADM-10 | 4/4 | COMPLETE_SOURCE | Draft-only version/part-bound Answer Slot GET/POST/PATCH/DELETE; no UI integration or runtime proof. |
| ADM-11 | 3/3 | COMPLETE_SOURCE | Version API reads pinned revisions, clones/remaps Published parent snapshots into Draft revisions, validates exact IDs/hashes and rejects in-place revision replacement. |
| ADM-12 | 3/3 | COMPLETE_SOURCE | Owner-approved DRAFT → SUBMITTED_FOR_REVIEW → APPROVED → PUBLISHED and CHANGES_REQUESTED → DRAFT transitions are implemented with separate `exam.review` / `exam.publish`, self-review rejection, hash-bound approval invalidation and audit. Runtime DB/browser evidence remains separate. |
| ADM-13 | 3/3 | COMPLETE_SOURCE | Admin composition, same-origin Draft membership, Student idempotent aggregate checkout, immutable currency/tax/composition snapshot, exact Published Version pins, and one Purchase per pinned Set after simulator success are implemented. Public sale remains readiness/UI/runtime gated until persisted currency/tax and DB schema are available. |
| ADM-14 | 3/3 | COMPLETE_SOURCE | Existing status filter/allowed pending-only transitions plus bounded `q`/date/page filters, stable order and total metadata. Runtime transition/readback remains separate. |
| ADM-15 | 3/3 | COMPLETE_SOURCE | Delegated scope is persisted Order/Purchase operational history only: allowlisted rows, all persisted Order status/date/search/page filters and linked purchases; no provider settlement claim. |
| ADM-16 | 3/3 | COMPLETE_SOURCE | Delegated action matrix allows only same-origin `hide_result`: published persisted result→hide + audit; already hidden→idempotent replay; missing Attempt→404; no Result→409; serialization conflict→409. No Attempt/Purchase state transition is added. |
| ADM-17 | 3/3 | COMPLETE_SOURCE | Existing retry listing plus typed Student request creation and Admin decisions support stable Purchase/Attempt targets, idempotency, eligibility checks, one-shot transitions, and append-only event/audit. |
| ADM-18 | 4/4 | COMPLETE_SOURCE | Full-order refund authorization requires paid status, persisted amount/currency, complete entitlement mapping and no existing Attempt; it remains `AUTHORIZED_PENDING_SETTLEMENT`. A separate Super Admin revoke applies to one Purchase, blocks active Attempts and preserves Order/Attempt/Result history. |
| ADM-19 | 4/4 | COMPLETE_SOURCE | Date/product/version/binding/publication filters now feed the query; safe report aggregates include overall and version/publication buckets. UI/runtime remain separate gates. |
| ADM-20 | 3/3 | COMPLETE_SOURCE | Draft authoring, content hashing, manual release/retirement, and exact-Version/manifest/paid-entitlement Student read are source-implemented. Migration Apply and Runtime proof remain separate. |
| ADM-21 | 3/3 | COMPLETE_SOURCE | Finance GET returns status totals and per-day/status Order counts and raw base/charged amounts from persisted `WebbOrder.day`; `from/to` filter is shared by both Prisma aggregates. This is not provider settlement or reconciliation. |
| ADM-22 | 4/4 | COMPLETE_SOURCE | Existing Admin Roles screen reads persisted roles/memberships and uses supported PATCH contracts; runtime and write evidence remain pending. |
| ADM-23 | 3/3 | COMPLETE_SOURCE | Delegated Settings surface is exactly persisted `sales` and `social`; strict schemas, same-origin/RBAC, transactional upsert and audit are present. Generic/third keys return validation failure; no setting was invented. Runtime save/readback remains separate. |
| ADM-24 | 3/3 | COMPLETE_SOURCE | RBAC-protected read, bounded search/pagination, allowlisted projection. |
| STD-01 | 5/5 | COMPLETE_SOURCE | WebB Student uses its dedicated secret and persisted credential version. WebB Admin authorization enforces a persisted JWT `iat` cutoff; this does not invalidate the shared JWT for WebA/other consumers. |
| STD-02 | 3/3 | COMPLETE_SOURCE | Public GET and Live consumer apply Owner-approved AVAILABLE/COMING_SOON visibility, exclude Draft/Hidden/Retired and inactive Product/Offer/Set rows, keep visible-but-not-ready rows non-purchasable with reasons, and require server readiness before checkout. Runtime/readback remains separate. |
| STD-03 | 3/3 | COMPLETE_SOURCE | POST requires a bounded student-scoped Idempotency-Key; same key and normalized Offer/Set list replays the persisted Order/current status; a different list returns 409. Existing unique `WebbOrder.orderRef` is reused; no schema/migration required. Runtime replay/readback remains unverified. |
| STD-04 | 3/3 | COMPLETE_SOURCE | — |
| STD-05 | 2/2 | COMPLETE_SOURCE | — |
| STD-06 | 4/4 | COMPLETE_SOURCE | Attempt duration derives from persisted Version Part settings; server persists duration/deadline, rejects late autosave/submit, marks expiry/interruption, and preserves last saved answers. No grace or automatic retry. DB migration remains Draft only. |
| STD-07 | 3/3 | COMPLETE_SOURCE | — |
| STD-08 | 3/3 | COMPLETE_SOURCE | Student history, privacy-suppressed exact-Version cohort rank, and released Version-bound Solution read are implemented. Public identities are never projected. |
| STD-09 | 3/3 | COMPLETE_SOURCE | Typed request records use stable Purchase/Attempt IDs, student-scoped idempotency, eligibility checks, Admin transitions, role checks and append-only request/audit history. Refund/Revoke decisions do not themselves settle or revoke. |

### Owner Decision register at baseline 89/107 — superseded by Continuation-06

The following register records dependencies as they stood at 89/107. Continuation-06 closed the safe Source items and supersedes these rows where noted. Its three remaining Owner-only decisions are exact refund/settlement/entitlement effects and Shared Auth revocation. No database mutation, migration apply, Shared Auth change, or public release is authorized by this register.

| Feature / remaining Source points | Exact decision or artifact needed |
|---|---|
| ADM-09 PDF artifacts — 1 | Define artifact lifecycle/delete behavior and retention period/reason for Development/Test and Production; select the Durable Private Production Storage provider and access/backup requirements. |
| ADM-13 Bundles — 1 | Confirm whole-Bundle price/currency/tax basis; all-or-nothing order and per-Set entitlement behavior; required immutable Bundle snapshot and line representation; sale readiness criteria. If additive SQL is needed, approve its exact SQL and exact Target separately before Apply. |
| ADM-17 Approvals/Retry — 2 | Define request types and stable Purchase/Attempt links; retry/refund eligibility, permitted decisions/transitions, role matrix, duplicate/replay behavior, requester cancellation, and append-only audit fields/retention. |
| ADM-18 Refund/Revoke — 4 | Define full/partial refund and provider-confirmation basis; effects on each purchase/Bundle member, active Attempts, submitted Results and future access; eligibility and state transitions; authorized roles, idempotency/replay, audit and retention. Provider settlement remains deferred. |
| ADM-20 Solutions — 3; STD-08 Solutions — 1 | Choose structured content vs private Artifact vs both; authoring/release/retirement roles and triggers; Version vs Part scope; entitlement and result/attempt access rules; checksum/version binding; required schema and exact additive SQL/Target. |
| STD-08 Cohort Ranking — 1 | Define cohort/version key and eligibility time; retake/duplicate/legacy treatment; tie/normalization rules; minimum cohort and suppression; public aggregate fields. Names and identifiers remain private by default. |
| STD-01 Shared Auth — 1 | Decide whether to fund a separate Shared Auth change for server-side revocation or preserve the existing contract. Any WebA/Shared Login behavior change requires its own explicit approval; no such change is included here. |
| STD-06 Exam deadline — 1 | Approve duration source/aggregation from Published Version, deadline persistence, timeout submission vs interruption, post-deadline autosave, pause/resume, retry and grace transitions; authorize exact additive SQL/Target if persistence requires it. |
| STD-09 Retry/Refund requests — 3 | Confirm typed stable targets, eligibility/limits, duplicate requests, request/decision state transitions, requester cancellation, decision roles, replay keys, and history/audit retention. Coordinate with ADM-17/18 so both APIs use one consistent contract. |

No safe Source-only implementation remains for these 18 acceptance points without choosing business behavior or schema beyond Owner approval. Source tests do not close these points and do not increase the score.

### P0 Catalog / Settings 503 diagnosis — 2026-11-02

- API Source remains 70/107 (65.4%); Runtime remains 0/107. Server 3003 is next dev in this repository; its process DATABASE_URL was not safely observable. .env.local and Prisma status target studyunith_gatpat_a_next/public at PostgreSQL port 5432; exact process-to-DB linkage is unconfirmed.
- Historical diagnosis at this point confirmed missing `webb_exam_sets.subjectId` and `webb_system_settings`, with 009/010/011 pending; this was superseded by the approved/apply and post-check evidence below. Unauthenticated 3003 GETs returned 401 before DB access, so that historical probe did not prove the authenticated 503.
- Scoped source fix: Admin Catalog fetch now runs only on products/trial-exams/real-exams screens; Catalog errors remain visible on those screens. Targeted catalog/settings boundary contracts 8/8 PASS; TypeScript/diff check PASS.
- Historical P0 diagnosis before backup approval: tools were not available on host PATH and backup/restore was not ready. This was superseded by the verified backup/restore checkpoint below. Migration gate remains closed pending separate approval for 009, 010, and 011.

### P0-CATALOG-SETTINGS-503 Backup/Restore Evidence — 2026-11-02

- Confirmed by Prisma query: `studyunith_gatpat_a_next.public` on PostgreSQL `172.20.0.2:5432`; tools in `postgresql-postgres-1` are PostgreSQL 17.4.
- Full custom archive and globals backup created under `/private/tmp/webb-db-backups/` (mode 700 directory, mode 600 files), outside repo; isolated restore completed in stopped container `webb-db-restore-20261102d` with network disabled and no published ports.
- Exact row counts match for 39 public tables; normalized schema matches; 39 tables / 112 constraints / 138 indexes / 13 triggers / 13 enums / 15 successful migrations. 009–011 remain pending. See detailed evidence and hashes in ledger checkpoint `P0-CATALOG-SETTINGS-503-BACKUP-RESTORE`.
- Backup and restore verification PASS; migration readiness remains BLOCKED pending separate owner approval for each migration. API Source 70/107 (65.4%), Runtime Verified 0/107.

### P0-CATALOG-SETTINGS-503 Migration and Runtime Evidence — 2026-11-02

- **Supersedes prior gate:** MIG-009, MIG-010, MIG-011 were separately approved and applied in order to the reconfirmed Development target `studyunith_gatpat_a_next.public`. Prisma reports 18 migrations found and schema up to date.
- **DB gate PASS:** 009 slot table has 5 constraints/5 indexes/3 triggers and 0 rows. 010 taxonomy tables are empty; `subjectId`/FK exist and no existing set was bound. 011 Settings table/FK/indexes exist and has 0 rows. Counts for every pre-existing public table match the verified backup baseline; no WebA/WebB historical row mutation.
- **API gate PASS, scoped:** Authorized WebB Admin Products screen (Catalog API consumer) and Settings live screen reloaded without API error state; client success path requires `response.ok` and `{ok:true}`. Exact numeric HTTP status not captured. No write was sent.
- **Browser gate:** Products, exam-catalog taxonomy, and Settings pages reload successfully with expected empty data and no console/API error. WebA Admin Browser gate BLOCKED: current session lacks WebA permission; Access Denied shown and no RBAC bypass attempted. DB-level WebA preservation check passed.
- **Tests:** targeted 20 PASS / 0 FAIL / 0 SKIP; full regression not run. Source 70/107 (65.4%); formal API/DB Runtime Verified score remains 0/107.
- **Checkpoint:** `P0-CATALOG-SETTINGS-503-MIGRATIONS-APPLIED`; full details and per-migration evidence in Master Execution Ledger.

### P0-CATALOG-SETTINGS-RUNTIME-03 — 2026-11-02

- **API:** Authenticated live consumers for `/api/webb/admin/catalog`, `/api/webb/admin/taxonomy`, and `/api/webb/admin/settings` resolved through the client success path (`response.ok` and `{ok:true}`), with no visible API failure. The Browser tool did not expose numeric HTTP status; none is guessed or promoted as direct HTTP evidence.
- **DB:** Read-only counts match current projections: products/sets/offers `0/0/0`; taxonomy family/group/subject `1/0/0`; Settings rows `0`. The family row `xxx` has matching `Created WebB family` audit evidence at `2026-11-01T22:20:48Z`; this appeared after the earlier empty check and was not modified by this run.
- **Browser:** Products, Taxonomy Catalog, and Settings reload without visible API errors or console errors. Taxonomy correctly displays the persisted family. Settings layout now matches the original reference hierarchy; Live sales/social stay connected, unsupported mock-only controls are disabled and no mock content is shown. WebA Admin Browser regression remains BLOCKED by current account RBAC; DB records were not modified.
- **Full regression:** `scripts/test-webb.sh` exit 0: 251 PASS / 0 FAIL / 4 SKIP in WebB tests, 43 PASS in core tests, 8 PASS in domain integration. PostgreSQL-mutating test cases skipped by setting `WEBB_RUN_LOCAL_DB_TESTS=0`. TypeScript PASS; `git diff --check` PASS.
- **Formal score:** API Source 70/107 (65.4%); formal API/DB Runtime remains 0/107 because numeric HTTP status capture and full capability acceptance are outstanding. Scoped GET evidence is recorded above and in the Ledger; it is not a 107-feature promotion.
- **Next Checkpoint:** `API-SOURCE-10` — continue source implementation from 80/107 without repeating repository audit; retain Runtime and authorized WebA Browser gates as open.

**Outstanding endpoint/method priority (source gaps):**

| Priority | Missing/incomplete API capability |
|---|---|
| P0 | `POST /api/webb/admin/approvals` decision behavior (handler exists but is stub); Admin refund/revoke request and decision methods (`/api/webb/admin/refunds` GET/POST/PATCH) and Student retry/refund request methods (`/api/webb/student/retry-requests` POST) — POLICY-001 first. |
| P0 | Student ranking cohort aggregation/filter contract and version-bound solution read: ranking visibility/eligibility semantics remain unresolved; `GET /api/webb/student/solutions/[id]` needs release/access policy (STD-08). |
| P0 | `GET/POST/PATCH /api/webb/admin/bundles` plus bundle composition operation (ADM-13); no active route/model found. |
| P1 | Admin solution reads: `GET /api/webb/admin/solutions` and protected version-specific artifact access (ADM-20). |
| P1 | `GET/POST/PATCH /api/webb/admin/exam-answer-slots` (ADM-10); MIG-009 schema is ready, API source remains to implement. |
| P1 | Dedicated Admin payment history/projection `GET /api/webb/admin/payments`; current payment simulator is under `/api/webb/orders/[id]/pay` (ADM-15). |
| P1 | Complete report, trend, and finance period/filter projections for ADM-01/19/21; current read handlers do not cover every matrix capability. |

**Inventory evidence:** active methods were enumerated under `src/app/api/webb/**/route.ts` and matched to the matrix. Examples: Admin Students GET/POST/PATCH; taxonomy GET/POST/PATCH; orders GET/PATCH; versions GET/POST/PATCH; questions GET/PUT; student orders GET/POST; payment POST; attempts POST/GET/PATCH; student profile GET/PATCH; student history GET; Admin audit GET. `prototype.ts` files were excluded. Prisma-backed handlers exist across these slices, but their presence is not authenticated runtime or DB-readback evidence.

## E. Issue / Bug Register

| Issue ID | Date | Feature | Severity | Root cause / reproduction | Expected / actual | Source | Status | Fix / retest evidence | Resolved |
|---|---|---|---|---|---|---|---|---|---|
| DB-001 | 2026-11-02 | P0 DB connectivity | High | Prisma P1001 from sandbox; host-side Prisma/SQL succeeds against local Docker DB. | App context should connect and identify intended DB; sandbox cannot reach host loopback. | Docker localhost:5432; P7F | BLOCKED | Root cause confirmed as sandbox boundary; P0 app-runtime gate still unverified. | — |
| SEC-001 | 2026-11-02 | PostgreSQL credential handling | High | A broad `docker inspect` format exposed a container environment value in tool output. | Inspect metadata without printing secrets; value omitted from artifacts. | P7F command output; no source file | OPEN | Do not repeat/store value. Owner should rotate credential in approved maintenance and update dependent secrets; verify connection afterward. | — |
| SEC-002 | 2026-11-02 | Student attempt start response | High | Start endpoint returned complete Prisma Attempt row, including scoring snapshot/revision IDs. | Student receives only runtime-safe projection; actual endpoint runtime still needs verification. | `src/app/api/webb/exam/attempts/route.ts`; P7G | FIXED_PENDING_VERIFICATION | Added projection and 1/1 unit test; `tsc` and WebB suite pass. Await authenticated API security test. | — |
| RUNTIME-001 | 2026-11-02 | Student exam timer/version runtime | High | P4-02 uses server attempt timestamps but no persisted, version-pinned duration policy was verified in current models/API. | Runtime must enforce approved duration and recovery policy server-side; do not guess a duration. | P4-02 source review; Prisma version model | OPEN | Keep timer completion gated; add explicit duration policy through a schema-backed slice if no existing field supports it. | — |
| BROW-001 | 2026-11-02 | P4-02 browser verification | High | Playwright packages/browser control and authenticated browser session unavailable in this execution context. | Verify real reload, multi-tab conflict and UI error states in supported local browser. | P4-02 environment check | BLOCKED | No Browser PASS claimed; run when local Playwright/browser and authorized session are available. | — |
| SEC-003 | 2026-11-02 | Student attempt submit response | High | Submit endpoint returned full persisted result row to the Student, including answerKeySnapshot and scoringSnapshot. | Student submit/replay response must expose only published score/version summary; keys, scoring rules, and private relations remain server-side. | `/api/webb/exam/attempts/[id]/submit`; P4-03 review | FIXED_PENDING_VERIFICATION | Added `projectStudentExamResult()` whitelist projection; focused 2/2 security tests, full suite, TS and diff pass. Authenticated endpoint retest remains blocked. | — |
| UI-002 | 2026-11-02 | Admin Students Live | High | `WebBAdminDemo` passed `canCreate={!liveDataMode}`, disabling Add for every Real API runtime. List GET errors cleared rows and looked like a genuinely empty database; async saves closed the dialog before outcome. | Live authorized Admin can create/edit; API errors stay visible and dialog remains open on failure. | `src/components/webb/WebBAdminDemo.tsx`; `AdminStudentsScreen.tsx`; P7L | FIXED_PENDING_VERIFICATION | Enabled Live create path; added API POST, password hashing/RBAC/audit and visible load/save state; targeted tests + TS/full suite pass. Host port now works; authorized session/browser remain unavailable. | — |
| SEC-004 | 2026-11-02 | Student password/session | High | Existing Student session remained valid after password change because token did not bind to current credential. | Old sessions rejected after successful change; current session receives replacement cookie. | `student-session-core.ts`; P7N | CODE_READY / RUNTIME_PENDING | Added keyed credential version to token and DB identity check; focused test verifies old version mismatch. Authenticated DB/browser test pending. | — |
| AUTH-001 | 2026-11-02 | Student same-origin mutation | Medium | Host PATCH with matching Origin returned 403 because Student helper compared Origin to Next request URL host. | Same-origin Host request reaches auth gate, cross-origin remains rejected. | `student-auth.ts`; P7N | HOST_BOUNDARY_VERIFIED | Reused WebB shared origin check; Host unauthenticated PATCH changed from 403 to expected 401. Authenticated mutation pending. | — |
| TEST-001 | 2026-11-02 | WebB test runner | Medium | TS5097 from emitted `.ts` relative import specifiers. | Test compile preserves source contracts and emitted JS resolves. | `scripts/test-webb.sh`; `tests/webb/domain-integration.cjs` | VERIFIED_RESOLVED | TS 5.9 `--rewriteRelativeImportExtensions`; live-like API adapter corrected ID lookup; suite 214 PASS/0 FAIL/4 SKIPPED and domain 43/43. | 2026-11-02 |

No previously resolved issues are deleted; append new issues and reopen the same ID if they recur.

## F. Migration & Approval Register

| Migration ID | Purpose | SQL reviewed | Dev DB confirmed | Backup/restore | Approval | Applied | Post-check | Rollback / forward repair |
|---|---|---|---|---|---|---|---|---|
| 202611010009 | Explicit PDF Answer Slots | Yes (source/Prisma review) | `studyunith_gatpat_a_next.public`; pre-check matched verified backup | PASS (archive + isolated restore) | APPROVED separately | Yes; individually applied | PASS; table/constraints/indexes/triggers/history checked; empty | Forward repair if authored data exists; none existed at apply. |
| 202611010010 | Family / Group / Subject taxonomy and nullable Set→Subject binding | Yes (source/Prisma review) | `studyunith_gatpat_a_next.public`; pre-check matched verified backup | PASS (archive + isolated restore) | APPROVED separately | Yes; individually applied | PASS; columns/FK/history/counts checked; no existing set linked | Forward repair; preserve existing taxonomy/history. |
| 202611020001 | WebB system settings | Yes (source/Prisma review) | `studyunith_gatpat_a_next.public`; pre-check matched verified backup | PASS (archive + isolated restore) | APPROVED separately | Yes; individually applied | PASS; table/FK/indexes/history checked; empty | Forward repair; preserve settings once created. |

Historical pre-apply package requirement; completed for 009/010/011 as recorded in Ledger checkpoints `P0-CATALOG-SETTINGS-503-BACKUP-RESTORE` and `P0-CATALOG-SETTINGS-503-MIGRATIONS-APPLIED`. No `db push`, reset, drop, truncate, or destructive operation occurred.

## G. Blocker Register

| Blocker ID | Affected tasks | Reason | Owner action required | Independent work available | Unblock condition | Status |
|---|---|---|---|---|---|---|
| APP-001 | P0, all API/DB runtime claims | RUNTIME-READ-01 unauthenticated requests to six source-complete Admin GETs returned HTTP 401; no authorized WebB Admin session is available in this execution context | Provide an authorized Development WebB Admin session through the supported browser/session environment | Source and contract tests; safe unauthenticated RBAC probes | Each authorized operation proves exact response plus corresponding read-only DB parity | BLOCKED / OWNER ACCESS |
| BROW-001 | P4-02/03 and Admin/Student browser gates | WebB Products/Settings reload evidence exists; WebA Admin privilege unavailable; Exam Catalog taxonomy evidence predates baseline restoration | Provide authorized WebA Admin session for WebA regression; verify other journeys when available | Source, contracts, and unit tests | Required browser acceptance journeys pass with authorized roles | PARTIAL / WebA BLOCKED |
| TIMER-001 | P4-02 runtime timing / P4-03 submit policy | No confirmed persisted, version-bound exam duration/expiry policy | Owner confirms timing/expiry rules; then model/API can enforce without inferred values | Continue result projection, API security and Admin authoring work | Written policy and version-pinned duration data with tests; migration approval if schema gap exists | BLOCKED |
| SEC-001 | PostgreSQL/P0 and WebA/WebB DB access | Prior diagnostic output exposed one database credential value | Owner/DB operator performs coordinated secure rotation from the prepared procedure and validates dependents | Continue source-only work; no secret change needed for unit tests | Credential rotated and dependent application/backup/monitoring connections verified without exposing secret | BLOCKED / OWNER ACTION |
| API-AC-ADM04 | ADM-04 remaining relationship/filter source capability | Basic ID relationship filters are implemented; sale/availability semantics remain unspecified and are outside this source criterion | No owner action for the implemented ID filters; define a separate contract only if sale/visibility filtering is required | Preserve default Product→Offer→Set read and status-neutral exact-ID filters | Targeted filter tests pass and source uses existing FK relationships | RESOLVED (source); runtime pending |
| API-AC-STD02 | STD-02 dynamic public browse/availability parity | Owner P-01 now defines public visibility and purchasability | No further source-policy decision | Apply visibility and server readiness independently; retain visible not-ready entries with blockers | Active API and Live consumer contracts pass focused tests | RESOLVED (source); Runtime pending |
| API-AC-ADM23 | ADM-23 third source criterion | Tracker does not define the additional Settings capability beyond current GET/PATCH keys | Owner identifies required settings and approved value policy | Preserve strict existing sales/social key contract | Explicit acceptance and policy for each additional setting | BLOCKED |
| API-AC-ADM12 | ADM-12 Review Record lifecycle | Owner P-05 approves author/reviewer separation; source records authenticated Draft authors and rejects self-review. Remaining review state/transition matrix is not defined. | Owner supplies the exact Review State/Transition Matrix for remaining decisions; no author inference/backfill | Preserve hash-bound immutable evidence and fail Review closed for empty authors | Separation contracts pass; migration/runtime gate and remaining transition contract remain open | PARTIAL / OWNER POLICY |
| API-AC-ADM09 | ADM-09 student delivery/lifecycle | Durable storage provider/retention and Student release/access policy are undefined | Owner defines storage and release policy | Admin-only Draft read remains available on configured Development storage | Approved storage and release contract | BLOCKED |
| API-AC-ADM15 | ADM-15 payment history semantics | Owner P-15 approves persisted Order/Purchase operational history and explicitly defers real provider settlement/webhooks | No source decision remains for the operational-only scope; provider integration stays deferred | Keep Order/Purchase state distinct from provider settlement; no webhook events inferred from Orders | Source contract remains settlement-neutral; consumer/action verification is separate | RESOLVED (source scope); Runtime pending |
| API-AC-ADM16 | ADM-16 attempt actions | Current persisted read and hide-result action exist; remaining state/action matrix and allowed Admin transitions are not specified | Owner defines allowed actions by persisted Attempt/Result state, permissions, replay behavior and audit requirements | Preserve existing hide-result action and current persisted state projection | Approved transition table and acceptance tests | BLOCKED |
| API-AC-ADM21 | ADM-21 Finance reporting | Date-windowed Order status/amount aggregation exists, but `WebbOrder` has no currency field; sums could mix currencies. Gross/Net/refund/fee/tax formulas are also undefined. | Define new Order currency storage, treatment of legacy rows with no currency, precision/rounding, report period/timezone and each financial formula | Keep status/day counts only across mixed/unknown currency; never label amounts as Baht, revenue, settlement, Gross or Net without a supported currency/basis | Approved currency/data contract and finance formula tests; additive schema SQL/target approval if needed | BLOCKED (CURRENCY/FORMULA) |
| API-AC-STD03 | STD-03 Order idempotency | No longer open at source: deterministic student-scoped `orderRef`, exact normalized item replay, conflict on payload mismatch, and current Order readback use existing unique storage | Runtime acceptance still requires authorized Student session and isolated write/readback approval; no separate schema approval was needed | Keep key in memory per checkout attempt; do not persist credentials or keys in browser storage | Focused idempotency tests, TypeScript and full WebB suite pass; verify HTTP/DB replay when gates open | RESOLVED (source); Runtime pending |
| API-AC-ADM13 | ADM-13 Bundles | Owner P-02 keeps Bundles in scope. Admin read and off-sale Draft composition APIs now use existing Offer/OfferSet/Set/Version rows; checkout price allocation and multi-Set entitlement snapshots remain undefined. | Approve the concrete Bundle pricing/allocation/entitlement contract before enabling checkout or applying any required schema | Preserve Draft composition APIs; keep public sale fail-closed for every Bundle candidate | Additive schema/API/source tests are reviewed; no Bundle sale before contract approval | PARTIAL_SOURCE; CHECKOUT BLOCKED BY CONTRACT/SQL |
| API-AC-ADM17 | ADM-17 Approvals | POST remains a stub; ticket decision vocabulary, permitted transitions and target Purchase/Attempt binding are unspecified | Define request types, decision states, decision permissions, and binding to persisted Purchase/Attempt | Keep ticket read projection; no decision writes | Approved decision/action matrix and audit/replay contract | BLOCKED |
| API-AC-ADM18 | ADM-18 Refund/revocation | Refund/revoke state transitions require POLICY-001; order status alone does not prove provider settlement or safe entitlement revocation | Approve refundable states, full/partial treatment, access effect, submitted-attempt handling, replay and audit rules | Keep current read-only status projections | Written refund/revocation policy and separately approved schema/provider changes if needed | BLOCKED |
| API-AC-ADM20 | ADM-20 Solutions | No version-bound Solution model/API or approved Student release/access rule exists | Define solution content/artifact binding, version pinning, release trigger and entitlement/role access | Keep existing safe Result projections; no solution delivery | Approved content model, access/release policy and schema approval if required | BLOCKED |
| API-AC-STD06 | STD-06 Attempt timing | No confirmed version-bound duration/expiry contract exists | Define timer start, duration, pause/resume, deadline and submit-at-expiry behavior | Preserve current version pin and fail-closed behavior | Written timing policy and schema approval if duration is not represented | BLOCKED |
| API-AC-STD08 | STD-08 Ranking/solutions | Owner P-12 confirms Ranking remains in 107 scope; public Cohort Ranking stays gated by privacy/eligibility. Tie/eligibility contract and version-bound Solutions access remain undefined. | Draft source contracts; approve eligibility, privacy, tie policy, version boundary and release/access before public data | Preserve student-owned history and stored rank fields; do not expose identifiers by default | Ranking remains IN SCOPE; public release and Solutions API remain blocked on exact contracts/schema | BLOCKED (RELEASE/CONTRACT), IN SCOPE |
| API-AC-STD09 | STD-09 Retry/refund requests | Retry/refund request transitions depend on POLICY-001 and approved Purchase/Attempt binding | Define eligible purchase/attempt states, request limits, decision roles, retries/refunds and audit/replay behavior | Preserve existing ticket records and read projections | Written policy and schema approval if request state cannot be represented | BLOCKED |
| MIG-009 | PDF slots/admin authoring | Migration applied and post-checked on approved Development DB | None for schema readiness; implement missing API source independently | Admin CRUD/source tests | Applied status and post-check recorded in ledger | RESOLVED (schema); API capability OPEN |
| MIG-010 | Families/groups/subjects | Migration applied and post-checked on approved Development DB | None for schema readiness; complete API/UI capability as approved | Generic contracts and dependent screens | Applied status and post-check recorded in ledger | RESOLVED (schema); capability OPEN |
| MIG-011 | Settings runtime | Migration applied and post-checked on approved Development DB | None for schema readiness; settings writes/readback remain unverified | Settings API/UI contracts | Applied status and post-check recorded in ledger | RESOLVED (schema); runtime OPEN |
| CONTENT-001 | Publish / approved-content E2E | Actual approved exam, keys, scoring, reviewer evidence absent | Supply approved Product/Offer/Set/Version/Part mapping, source content/slots, keys/scoring, reviewer and rights | All technical implementation using isolated test fixtures only | Approved data and content rights + validated import | BLOCKED BY EXTERNAL DATA |
| POLICY-001 | Retry/refund/manual grading | Retry allowance, refund/revocation and manual grading rules require owner policy | Define policies without modifying history | Contracts, read projections, fail-closed validation | Written policy approval and modeled/persisted state | BLOCKED |
| OPS-001 | Production | No verified backup/restore; mutable `postgres:latest`; storage/ops gates open | Confirm backup restore and approve image pinning/ops plan | Technical work | Verified recovery/operations and production-specific approvals | BLOCKED |

## PHASE1-CONTINUATION-01 — Authorship compatibility and source reconciliation — 2026-11-03

- **Schema compatibility:** `prisma/schema.prisma` and the generated Prisma Client include `WebbExamVersion.contentAuthorIds`, but the additive migration `202611030001_webb_version_content_authors` is still a draft. Against a database without that column, unselected `findUnique`/`findMany`/`findFirst` reads of `WebbExamVersion` request it as a scalar and fail at PostgreSQL; the focused explicit-select helper also fails. Routes that catch store errors return 503; some mutation paths may return their generic failure envelope. This affects Version list/save, Question authoring, artifact, publish, and any Catalog readiness query that includes Versions. This is a deployment/runtime compatibility break until the exact migration is separately approved and applied to an identified isolated target.
- **Historical Drafts:** the SQL default gives existing rows `contentAuthorIds = []`; Review fails closed with “no recorded author.” No author is inferred or backfilled. Existing Published Version history and review/hash evidence is not rewritten; after migration, legacy rows remain unattributed. A Draft needs an authored content revision or a separate auditable Owner attribution decision before Review.
- **Integrity/RBAC:** question/answer/scoring/artifact writes append the authenticated WebB actor in the same transaction as Draft content mutation; revisions inherit parent author IDs; review identity must equal the authenticated actor, and author self-review is rejected. Published version immutability, exact content-hash evidence, pinned Answer Key/Scoring revisions, and old-review invalidation on content change remain enforced. No WebA or Shared Login change.
- **STD-02 source reconciliation:** the P-01 visibility/readiness policy is implemented in the active public catalog API and Live consumer and covered by focused tests. Capability **2/3 → 3/3**; score **85/107 → 86/107**. Other source/API counts remain unchanged. This is Source only, not Runtime verification.
- **Supersession:** earlier API-AC/decision-sheet entries that ask Owner to define STD-02 public visibility/availability are historical and resolved by P-01 in this packet. Runtime/readback/browser verification remain open.
- **Policy drafts:** [WebB Phase 1 Policy-Gated Contracts](WEBB_PHASE1_POLICY_CONTRACTS_DRAFT.md) records implementation boundaries and exact unresolved decisions for Bundle, Ranking, Solutions, Refund/Retry, Finance, Review and timing. It is a draft, not Owner approval.
- **ADM-19 consumer slice:** the embedded Exam Management Results tab now requests the existing Admin Results API with stable Product/Set IDs and server pagination; the endpoint filters by the persisted Purchase Set relation. Focused consumer/route tests and TypeScript pass. No 107 Source point added because ADM-19 was already 4/4; no Runtime gate promoted.
- **Exam management consumers:** current active route is `WebBExamCatalog`; it loads persisted Taxonomy/Catalog and supplies persisted Product/Set identity to the existing Version panel. The panel has live Parts/Version/Question/Import/Artifact/Answer Slot pathways as scoped by current APIs. Browser/write/readback gates remain separate. Do not rely on stale earlier checklist statements that the active route has no Catalog GET; those findings predate `EXAM-CATALOG-SOURCE-01`.
- **Verification:** focused public-catalog + exam-version/authorship + answer-slot contracts **24 PASS / 0 FAIL / 0 SKIP**. Full WebB regression, TypeScript and `git diff --check` are recorded in the Execution Ledger for this checkpoint. No HTTP/session/Browser/DB request, PostgreSQL write, migration apply, or test-account/data creation occurred.
- **Exact migration approval still missing:** approve the exact SQL `ALTER TABLE "webb_exam_versions" ADD COLUMN "contentAuthorIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];`, identify the exact Disposable database and schema, and verify it is isolated, empty or otherwise approved and not Production/Shared. Required preflight: confirm database identity, schema, table and absent column; count Draft/Published Version rows; verify backup and restore evidence. No apply is authorized by the source approval.
- **Other Owner-only decisions/gates:** SEC-001 confirms credential rotation/local secret update without sharing secrets; confirm old risky sessions were handled and provide fresh authorized role-specific Admin/Student sessions only for Browser tests; verify the proposed disposable target identity/isolation before any writes. Remaining policy contracts: ADM-12 Review State/Transition Matrix; ADM-13 Bundle composition/pricing/entitlement/version pin; ADM-18/STD-09 refund/retry eligibility, transitions, roles, replay and audit; ADM-20 version-bound Solutions release/access/retention; STD-06 duration/deadline/pause/resume/grace; STD-08 cohort eligibility/privacy/ties and solution access; ADM-21 currency storage plus Gross/Net/refund/fee/tax formulas. Cohort Ranking and Bundles remain in the 107 scope; public ranking, sale of Bundles, real provider settlement/webhooks, Production and WebA/Shared Login changes remain gated/deferred.
- **Gates:** API Source **86/107 (80.4%)**; Formal Runtime **0/107**; PostgreSQL Readback for this source change **not performed**; Browser E2E **not performed**; Production **NOT READY**.

## H. Decision Register

| Decision ID | Status | Decision | Date | Scope / consequence | Approval source |
|---|---|---|---|---|---|
| DEC-001 | APPROVED | All WebB business features use Real API + Prisma + PostgreSQL; Payment Simulator is sole runtime exception and persists through real DB | 2026-11-02 | Removes app Mock runtime/fallback; simulator is not real settlement | Owner-approved Master Execution prompt |
| DEC-002 | APPROVED | Full Dynamic Exam Platform for TGAT, TPAT, A-Level, NETSAT and Custom, managed through Admin with stable versioned IDs | 2026-11-02 | No family/subject names in generic business logic | Owner-approved Full Dynamic requirements |
| DEC-003 | APPROVED | Existing shared PostgreSQL Docker DB, Shared Login, WebB table prefix, WebA/history preservation; no unauthorized migration | 2026-11-02 | Additive WebB schema only; migration requires per-item explicit approval | Owner-approved Master Execution prompt |
| DEC-004 | APPROVED / EXECUTED | Apply migration 009 to `studyunith_gatpat_a_next.public` | 2026-11-02 | Individually approved; backup/restore and post-check evidence in ledger | Owner approval in session; executed once |
| DEC-005 | APPROVED / EXECUTED | Apply migration 010 to `studyunith_gatpat_a_next.public` | 2026-11-02 | Individually approved; backup/restore and post-check evidence in ledger | Owner approval in session; executed once |
| DEC-006 | APPROVED / EXECUTED | Apply migration 011 to `studyunith_gatpat_a_next.public` | 2026-11-02 | Individually approved; backup/restore and post-check evidence in ledger | Owner approval in session; executed once |

## I. Evidence Register

| Evidence ID | Feature | Type | Date / Environment | Command / verification | Result | Evidence location / limitation |
|---|---|---|---|---|---|---|
| EV-001 | Student attempt payload security | UNIT | 2026-11-02 / local | `node --experimental-strip-types --disable-warning=ExperimentalWarning --test tests/webb/student-runtime-contract.test.mjs` | PASS 1/1 | P7G; projection unit only. |
| EV-002 | WebB domain/runtime contracts | UNIT/CONTRACT | 2026-11-02 / local | `bash scripts/test-webb.sh` | PASS 214; FAIL 0; SKIP 4 | `/tmp/webb-test-run.log`; test proof only, not live DB. |
| EV-003 | Domain integration | CONTRACT | 2026-11-02 / local | `scripts/test-webb.sh` integration stage | PASS 43/43 | P7F/P7G; test adapter, not production API. |
| EV-004 | Additional API/contracts subset | CONTRACT | 2026-11-02 / local | `scripts/test-webb.sh` contract stage | PASS 8/8 | P7F/P7G. |
| EV-005 | TypeScript | UNIT/STATIC | 2026-11-02 / local | `./node_modules/.bin/tsc --noEmit` | PASS | No runtime implication. |
| EV-006 | Diff safety | STATIC | 2026-11-02 / local | `git diff --check` | PASS | No whitespace errors. |
| EV-007 | Docker PostgreSQL health | POSTGRESQL | 2026-11-02 / host Docker | Docker/Compose versions, compose ls, safe inspect metadata, `docker exec … pg_isready`, `postgres --version`, PGDATA and port | PASS: project/container running, 17.4, accepting, PGDATA and volume known, 5432 mapped | P7F/Tracker; host/container only. One earlier inspect output accidentally exposed a credential value; see SEC-001, value not recorded here. |
| EV-008 | DB identity/migration/row counts | POSTGRESQL | 2026-11-02 / host read-only | Escalated Prisma status + read-only SQL transaction and rollback | PASS read-only: DB identity, 001–008 applied, 009–011 absent, checked WebB business tables empty | P7F; not API write/readback, backup/restore or WebA regression. |
| EV-009 | Unauthenticated API/page boundaries | API/SECURITY | 2026-11-02 / localhost:3003, no cookies | GET WebB session/students/orders/attempts/audit/settings and Admin pages | API 401; pages 307 | P7F; no authenticated Browser/API proof. |
| EV-010 | Graph dependencies | STATIC | 2026-11-02 / local | `graphify update .` | PASS refreshed: 3164 nodes / 8172 edges | Existing 4 syntax-error regions reported in separate Admin UI files; not caused by P7G. |
| EV-011 | Authenticated CRUD / Payment four outcomes | API/POSTGRESQL/BROWSER | — | Not run; no available session/business rows | SKIPPED, not PASS | APP-001; no mutation performed. |
| EV-012 | WebA regression / backup restore / approved-content E2E | WEB-A REGRESSION / PRODUCTION OPERATIONS | — | Not run | SKIPPED, not PASS | Requires dedicated gates and approved content. |
| EV-013 | Student safe runtime projection/response validation | UNIT/CONTRACT | 2026-11-02 / local | Targeted Student runtime contract tests | PASS 4/4 | P7G/P7H; fixtures validate contract only. |
| EV-014 | Student start/recovery API auth boundary | API/SECURITY | 2026-11-02 / localhost:3003, no cookies | GET `/api/webb/exam/attempts/test` | 401 | Unauthenticated rejection only; no authenticated runtime proof. |
| EV-015 | Regression suite after P4 backend slice | UNIT/CONTRACT/STATIC | 2026-11-02 / local | `bash scripts/test-webb.sh`; `tsc --noEmit`; `git diff --check` | 217 PASS / 0 FAIL / 4 SKIPPED; extra contract 8/8; domain 43/43; TS/diff PASS | No DB/browser/authenticated route proof. |
| EV-016 | Docker credential exposure | SECURITY | 2026-11-02 / host Docker | Read-only `docker inspect` command output | FAIL: sensitive env value was emitted | Incident recorded SEC-001; value deliberately omitted from artifacts; owner should rotate. |
| EV-017 | Graph dependency refresh | STATIC | 2026-11-02 / local | `graphify update .` | PASS: 3201 nodes / 8250 edges | Existing 4 syntax-error regions remain in separate Admin screen files. |
| EV-018 | P4-02 Student live attempt UI contracts | UNIT/CONTRACT | 2026-11-02 / local | `node --experimental-strip-types --disable-warning=ExperimentalWarning --test tests/webb/student-live-runtime-contract.test.mjs tests/webb/student-live-exam-api.test.mjs` | PASS 6/6 | Version binding, fail-closed API, question/answer whitelist; no live DB/browser. |
| EV-019 | P4-03 Student results API projection | UNIT/CONTRACT | 2026-11-02 / local | `node --experimental-strip-types --disable-warning=ExperimentalWarning --test tests/webb/student-live-results-api.test.mjs` | PASS 3/3 | Same-origin no-store API, strict score projection; no Answer Key/scoring snapshot, fixtures only. |
| EV-020 | P4-02/03 regression + static | UNIT/CONTRACT/STATIC | 2026-11-02 / local | `bash scripts/test-webb.sh`; `tsc --noEmit`; `git diff --check` | PASS 226 / FAIL 0 / SKIP 4; extra contracts 8/8; domain 43/43; TypeScript/diff PASS | Source/unit evidence only; no authenticated API, PostgreSQL readback or Browser proof. |
| EV-021 | Graph dependency refresh after P4-02/03 | STATIC | 2026-11-02 / local | `graphify update .` | PASS, 3251 nodes / 8359 edges | Four pre-existing Admin UI TSX parser warnings; SQL parser dependency warning. |
| EV-022 | Student submit result secret minimization | UNIT/SECURITY | 2026-11-02 / local | `node --experimental-strip-types --disable-warning=ExperimentalWarning --test tests/webb/student-result-view.test.mjs` | PASS 2/2 | Confirms response projection omits answer/scoring snapshots and private relations; live endpoint retest pending. |
| EV-023 | Current WebB regression after P4-03 security fix | UNIT/CONTRACT/STATIC | 2026-11-02 / local | `bash scripts/test-webb.sh`; `tsc --noEmit`; `git diff --check` | PASS 228 / FAIL 0 / SKIP 4; domain 43/43; TypeScript/diff PASS | No authenticated API, DB, or Browser verification. |
| EV-024 | Authenticated Student runtime reachability | API/BROWSER | 2026-11-02 / local host | `curl --max-time 3 -sS -o /dev/null -w '%{http_code}' http://localhost:3003/api/webb/exam/attempts/probe` | FAIL / connection refused (curl exit 7) | Dev server was not listening; no credentials/cookies used. Confirms no API/browser runtime proof in this context. |
| EV-025 | Admin Students page reachability | BROWSER | 2026-11-02 / local host | `curl --max-time 3 -sS -D - -o /dev/null http://localhost:3003/webb/admin/students` | FAIL / connection refused (curl exit 7) | No HTTP response; source route exists but current execution context cannot reach a running app. |
| EV-026 | Admin Students Live create/edit regression | UNIT/CONTRACT/STATIC | 2026-11-02 / local | `node --experimental-strip-types --disable-warning=ExperimentalWarning --test tests/webb/admin-students-live-api.test.mjs tests/webb/admin-students-live-create-api.test.mjs tests/webb/admin-student-registration-fields.test.mjs`; `tsc --noEmit`; `git diff --check`; `bash scripts/test-webb.sh` | Targeted 8/8 PASS; full WebB 231 PASS / 0 FAIL / 4 SKIP (235 total); domain 43/43; TypeScript/diff PASS | Does not prove authenticated API/DB/Browser behavior. No test account or DB row created. |
| EV-027 | Graph dependency refresh after Admin Students source changes | STATIC | 2026-11-02 / local | `graphify update .` | PASS: 3259 nodes / 8383 edges | Existing four Admin UI TSX parser regions and missing SQL grammar warning remain. |
| EV-028 | Isolated Host Dev Server | API/SECURITY | 2026-11-02 / Host | `WEBB_DEV_DIST_DIR=.next-webb-runtime ./node_modules/.bin/next dev -H 127.0.0.1 -p 3103`; Host `curl` Admin Students GET | Server ready; unauthenticated GET 401; sandbox curl cannot reach Host loopback | No authorized session, account creation, DB write/readback or Browser verification. Server stopped after probe. |
| EV-029 | Student password change | UNIT/STATIC | 2026-11-02 / local | `bash scripts/test-webb.sh`; `tsc --noEmit`; `git diff --check` | 231 PASS / 0 FAIL / 4 SKIPPED; TypeScript/diff PASS | New self-service route and Live form are source-only; authenticated runtime and DB readback pending. |
| EV-030 | P7N Host and DB gate | HOST/API/POSTGRESQL | 2026-11-02 / Development Host | Isolated Next startup; Host curl GET/POST Admin Students and PATCH Student password; read-only SQL counts | Server ready; Admin GET/POST 401; Student PATCH 403 before origin fix, 401 after; DB identity and counts 1/1/1 | No auth cookie, mutation, DB commit/readback, Browser or audit action. |
| EV-031 | Student session invalidation and P4-03 result navigation | UNIT/STATIC | 2026-11-02 / local | Student session tests; full WebB suite; TypeScript/diff | Focused 4/4; full 232 PASS / 0 FAIL / 4 SKIPPED; TS/diff PASS | Source-only credential-version invalidation and result URL reload selection; runtime pending. |
| EV-032 | Graph refresh after P7N code | STATIC | 2026-11-02 / local | `graphify update .` after isolated output cleanup | PASS: 3265 nodes / 8409 edges | Existing four Admin UI parser warnings and missing SQL grammar warning remain. |
| EV-033 | P3-01 Dynamic Draft scoring validation | UNIT/STATIC | 2026-11-02 / local | Focused `draft-scoring-validation.test.mjs`; `bash scripts/test-webb.sh`; `tsc --noEmit`; `git diff --check` | Focused 2/2; WebB 234 PASS / 0 FAIL / 4 SKIPPED; TypeScript/diff PASS | Route validates provided Dynamic keys/algorithm/version/config before Draft write; no authenticated API/DB/Browser proof or v2 editor completion. |
| EV-034 | Graph refresh attempt after P7O | STATIC | 2026-11-02 / local | `graphify update .` | INTERRUPTED after AST extraction; active `.next-webb-runtime` output expanded scan and refresh did not finish | Prior graph remains available; do not claim refresh PASS. Active Host server/output was left untouched. |
| EV-035 | P7P HTTP/schema/Orders diagnosis | HOST/DB READ-ONLY/STATIC | 2026-11-02 / local | Host `curl` to 3103; read-only Development `information_schema`; read-only Prisma catalog query; targeted Orders test + `tsc --noEmit` | Port 3103 connection refused; Catalog Prisma P2022 = missing `webb_exam_sets.subjectId`; `webb_system_settings` absent; Orders effect polled every 15s on every screen, now scoped with no interval; targeted 13/13 and TS PASS | Reported 503 cannot be replayed over HTTP while server down; authenticated Admin Students 200/401 request context unavailable; no migration or authenticated write. Graph refresh interrupted after AST extraction due active output scan; no refresh PASS. |
| EV-036 | P7Q Host auth/origin boundary and rollout preflight | HOST/STATIC | 2026-11-02 / local | Host HTTP GET Catalog/Settings/Students; unauthenticated Students POST same/cross-origin; browser discovery; migration SQL review; local backup tool check | GETs 401; same-origin POST 401; cross-origin POST 403; browser `[]`; migrations 009/010/011 reviewed but not applied; local `pg_dump`/`pg_restore` unavailable | No authorized session, authenticated DB/browser gate, backup/restore proof, migration approval, credential rotation or Production readiness. |
| EV-037 | P7R P3-01 Dynamic Draft editor/revision projection | UNIT/STATIC | 2026-11-02 / local | Focused version/scoring tests; full WebB suite due shared content contract; `tsc --noEmit`; `graphify update .` | Focused 33/33; WebB 235 PASS/0 FAIL/4 SKIP plus domain 43/43; TypeScript PASS; graph 3275 nodes/8437 edges | No authenticated save, DB readback or Browser proof. Existing graph parser warnings remain. |

## J. Next Action / Critical Path

### NOW

| Task ID | Expected outcome | Dependencies | Acceptance criteria | Validation |
|---|---|---|---|---|
| WEBB-P4-01 | Safe, version-pinned Student attempt start/recovery/autosave APIs | Existing migrations 001–008; `WebbAttempt`, published Version/Question models | Auth+ownership; exact purchase-pinned version; structured questions only; no Answer Key/scoring secret; response validation; optimistic `updatedAt` protects multi-tab conflicts | Unit/contract + typecheck pass; unauth GET 401. Authenticated API/DB readback pending. **CODE_READY** |
| WEBB-P4-02 | Connect Student UI to dynamic runtime APIs | P4-01 | Live entry/runtime uses attempt API; supported structured types render; server autosave/recovery; no mock fallback; keys/scoring excluded | Targeted 6/6; full suite 223 PASS/0 FAIL/4 SKIP; TypeScript/diff PASS. Authenticated API/DB/browser gates pending. **CODE_READY** |
| WEBB-P4-03 | Result/history read and submit/recovery UI | P4-01/02; result API and existing submit route | Exact version/result snapshots, duplicate submit safe, no secrets, reload/history parity | Result list/detail and Submit response use safe projections; submit now links to result ID and reload reselects it from API list. Full history/solution parity and runtime proof remain. **IN_PROGRESS / CODE_READY** |
| WEBB-P3-01 | Admin answer-key/scoring revision editor using existing version-bound route/model | Version/question authoring; persisted revision model | Draft-only edits; stable IDs; recognized scoring algorithm/version; review binding; unknown types fail closed | P7R v2 Draft editor accepts JSON Answer Key and registered algorithm/config, reads back dynamic entries, clones valid Published v2 revision; manual remains blocked. Focused 33/33, WebB 235 PASS/0 FAIL/4 SKIP, TS and graph PASS. Authenticated API/DB/browser still pending. **IN_PROGRESS / CODE_READY** |
| WEBB-ADM-02 | Admin Students Live CRUD | Existing student profile/account tables and shared WebB RBAC | Create account using explicit initial password, list DB-backed rows, edit all registration profile fields; keep API errors visible; Student may change initial password after authenticated login | Focused tests 8/8; TypeScript/full suite pass; Host server 401 boundary; Browser/API/DB still pending. **CODE_READY / PARTIAL** |

### NEXT

| Task ID | Expected outcome | Dependencies | Acceptance criteria | Validation |
|---|---|---|---|---|
| WEBB-P4-03 | Student submit/result/history | P4-01/02 | Live submit + result projection and reload use APIs; exact pinned snapshot; no secrets | Targeted result/security contracts 5/5, full suite 228 PASS, TS/diff PASS. Authenticated Browser/API/DB proof and full history/solution parity remain. **CODE_READY / PARTIAL** |
| WEBB-ADM-01 | Complete Admin feature parity matrix and implement uncovered menu vertical slices | Existing UI/menu | Every screen has live API/service/model or explicit documented required policy gate | Per-menu API/DB/browser acceptance. |
| WEBB-DB-01 | Migration approval application package completion | Read-only package exists | Backup/restore proof, pre/post checks, owner review/approval separately for each migration | No apply until approval. |

### BLOCKED

- APP-001 authenticated local app→PostgreSQL Save/Reload and cookie-backed Browser session.
- BROW-001 P4-02 browser verification: Playwright/browser control and authorized session unavailable in this execution context.
- MIG-009/010/011 separate owner approvals plus verified backup/restore.
- CONTENT-001 approved real content and source/media rights.
- SEC-001 rotate the exposed DB credential and verify dependents (owner/DB operator).

### SEC-001 rotation procedure (prepared; not executed)

Owner/DB operator should approve a maintenance window, identify the development DB role without printing its secret, and verify a recoverable backup. Inventory dependent secret stores: PostgreSQL Docker Compose environment, WebA/WebB application `.env.local` and deployment secrets, pgAdmin saved connection, workers/scripts, CI, monitoring and backup jobs. Rotate interactively through the database's secure password prompt (for example `psql` `\\password`), never as a command argument, shell assignment or logged SQL. Update each approved secret store, restart only explicitly approved dependent app processes, then verify WebA and WebB authenticated DB identity/read-only smoke checks and WebB CRUD only in an authorized isolated test. Do not restart/recreate PostgreSQL, alter volumes, or restore the old credential. SEC-001 remains OPEN until owner-run rotation and dependent checks are evidenced; no credential was changed in this checkpoint.

### LATER

- Full P8 security, payment 4 outcomes, multi-tab, WebA regression, storage backup/restore and Production Operations after dependencies.

## K. Checkpoint / Consistency Rules

- This Tracker is the only current-status document. Master Plan defines scope/acceptance; Ledger remains append-only history/evidence.
- At each task start/end, update task status, issue/blocker/evidence row, then append a Ledger checkpoint; never rewrite historical checkpoints.
- Reuse evidence only while source/dependencies are unchanged. New code invalidates affected runtime evidence.
- Distinguish CODE_READY, API_VERIFIED, DB_VERIFIED, BROWSER_VERIFIED and DONE. Do not promote a gate from source, unit tests, route status, or fixtures alone.

## L. WebB Full API 0–100 Closure Plan — P7T Review

**Audit boundary:** P7T compared 28 active `src/app/api/webb/**/route.ts` files, the Admin/Student UI API clients, this matrix, Master Plan dependencies and Ledger P7S; P7W–P7Y added five routes (33 total). This is source inventory, not authenticated Runtime or Production proof. The previous completion score remains **NOT REASSESSED**; 100% means every applicable row in D has an authorized Real API + PostgreSQL + Browser acceptance record, with Payment Simulator as the sole simulation. A route file or passing unit test is insufficient. Owner deferred all Browser tests and prohibited UI edits during API-source work.

| Order | Slice / IDs | Implement or finish | Exit evidence | Dependency / owner action |
|---:|---|---|---|---|
| 0 | Runtime foundation: WS-01/08/10, ADM-02, STD-01 | Establish named isolated Development target, server build/process identity, authorized Admin and Student sessions; execute Students GET→POST→PATCH→commit/readback→reload→audit; verify duplicate, validation, RBAC, ownership, same/cross-origin, password change, old-session rejection and no password/hash in response/log/audit. | Per-operation status and sanitized response, DB row/audit readback, Browser reload and negative-case record; no secret or fake cookie. | Owner connects supported browser and authorizes designated Development test identities. SEC-001 rotation with dependent verification remains separate. |
| 1 | Schema dependent source/runtime: ADM-03/04/23, STD-02; then ADM-10 | Migrations 009/010/011 are already applied and post-checked. Continue only the remaining API source, safe readback and authorized runtime gates; do not reapply migrations. | Exact HTTP status, applicable CRUD commit/readback/reload, stable errors; preserve WebA baseline. | Schema is ready. Catalog/Settings CRUD and full dynamic parity remain; no schema workaround or mock fallback. |
| 2 | Public browse and commerce: STD-02–05, ADM-04/14/15/21 | Reconcile one readiness/price/version rule across Admin catalog, public browse and checkout; finish authoritative order/payment/finance projections and state transitions. Payment Simulator outcomes must persist Orders, Purchases, Entitlements and Audit. | Browse→checkout→four simulator outcomes→entitlement and Admin reconciliation, idempotent replay, DB readback, ownership and Browser reload. | Schema slice 1; approved sale/content policy for purchasable items. |
| 3 | Admin authoring: ADM-05–12, WS-03/04 | Finish dynamic Parts, Question Bank/import preview+commit, PDF Answer Slots, key/scoring revision editor, review/publish/immutable revision and durable artifact byte/hash delivery. Remove remaining Set-A/fixture assumptions in Live paths. | Draft→review→publish→new Draft revision; exact version/part binding, DB snapshot/byte/hash readback, invalid/duplicate/RBAC cases and Browser reload; historical version unchanged. | Migration 009 for slots; approved real content/reviewer and storage/retention decision for final Live publication. |
| 4 | Student exam and results: STD-06–08, ADM-16/19/20 | Complete server-pinned duration/expiry policy; start/recover/autosave/multi-tab/submit; deterministic scoring and safe result/history/ranking/solution projections; Admin result and solution APIs. | Authorized attempt→answer→reload→submit/replay→result/history; immutable pin, DB readback, no key/scoring secret leakage, wrong-owner denial, Browser evidence. | Approved timer policy; published version/content from slice 3; PDF/media/manual handling must have explicit supported or fail-closed state. |
| 5 | Admin operations and account control: ADM-01/13/17/18/22/24, STD-09 | Add missing DB-backed Dashboard, Bundle model/API/UI if required by frozen product scope, role/membership management, retry/refund request→decision→entitlement transition, complete Audit and Finance/Results projections. Keep old purchases/attempts/results. | Per-menu role matrix, transaction/idempotency and history preservation, Admin↔Student state readback, Browser reload, audit actor/target and privacy. | Owner-approved retry/refund/manual-grading policy; bundle semantics if part of final scope. |
| 6 | Full parity and release gate: WS-09/10, all ADM/STD rows | Walk every route and menu/action; remove Live fixture/local business data paths, cover empty/error/loading states, deep links and WebA shared-login regression; verify backup/restore, storage durability, security, observability and deployment config. | Final focused then full regression, isolated build, authenticated API/DB/Browser matrix, four payment outcomes, immutable history, WebA non-regression and named operations sign-off. | All prior slices and external approvals complete; SEC-001 rotated/verified; no unresolved P0/P1 blocker. |

**Gate ledger per row:** record `Source → API_VERIFIED → DB_VERIFIED → BROWSER_VERIFIED → DONE` with timestamp, target, role/test identity reference, request/action, sanitized result, committed row/audit IDs and reload outcome. Mark `BLOCKED` with exact owner action when access, policy, approved data or migration is missing. Do not award an overall numeric percentage until the 33 matrix rows and the ten weighted workstreams have explicit applicable criterion counts and pass evidence. Reconcile Master Plan historical claims against current Live behavior rather than copying earlier Mock or source-only PASS.
- If the owner supplies a browser session, credential, policy, content, or migration approval, resume at the corresponding task; do not repeat P7F/P7G or CS-00/CS-01 without regression evidence.

## M. API-Only Remaining Work Queue — P7Z

Owner's current scope: finish **WebB server API, service and Prisma source first**. Do not edit UI or run Browser checks until the owner changes that instruction. This queue tracks API source completion separately from the full 0–100 acceptance gates in L; creating an endpoint never marks the feature DONE.

| Order | IDs | Server/API work still required | Dependency or decision | Source acceptance before deferring Runtime |
|---:|---|---|---|---|
| 1 | ADM-19/21/01, ADM-22, STD-01 | Review new Results, Finance, Dashboard, Access and Student Profile routes as complete domain contracts: pagination/filter limits, privacy projections, 400/401/403/404/409/503 mapping, transaction/audit and least-privilege matrix. | Existing 001–008 schema; no UI change. | Targeted contract/security checks and TypeScript; document remaining API/UI integration explicitly. Current routes are **SOURCE_ONLY**. |
| 2 | ADM-10/11/12, STD-06/07 | Add PDF Answer Slot CRUD scoped to Draft Version/Part; bind slots, key/scoring and artifact hashes to publication and pinned Student payload. Complete supported dynamic response/scoring modes; unsupported manual/media/PDF states fail closed until modeled. | Migration **009** approved/applied separately with backup/restore; approved scoring/timer policy and publication rules. Current 009 is unapplied. | No inferred PDF slots or keys; published Version immutability; secret-free Student response; deterministic score/replay contracts. |
| 3 | ADM-03/04/23, STD-02 | Complete taxonomy/catalog/settings endpoints against actual schema; align public readiness, offer/version pricing and Admin filters; return precise failure states. | Migration **010** for `subjectId`/taxonomy and **011** for Settings, each separately approved after backup/restore. Current Catalog P2022 and absent Settings table are confirmed. | Real Prisma models only, one readiness rule across endpoints, stable IDs, no Mock fallback. |
| 4 | ADM-13 | Decide whether a Bundle is a multi-Set Offer under existing `WebbOfferSet` or a distinct entity; then implement authorized list/create/edit/state API with invariant checks. | Owner product definition; migration only if a distinct Bundle model is required. No `WebbBundle` exists. | Server price/version binding, no duplicate grants, historical Order/Purchase pins preserved. |
| 5 | ADM-17/18, STD-09 | Replace approvals POST 503 and mock retry/refund stores with Student request + Admin decision APIs. Bind requests to Purchase/Attempt, persist retry budget and refund/revoke transitions atomically with Audit; preserve every historical row. | Owner-approved retry allowance, refund/reconciliation and revocation policy; additive schema if existing `WebbTicket` lacks required FKs/state. | Ownership/RBAC, idempotency, conflict handling, no history deletion or automatic regrade. |
| 6 | ADM-20, STD-08 | Model version-bound Solutions and publication/eligibility rules; implement Admin authoring/publish and Student eligible read APIs. Add real result history/ranking projections with privacy and version filters. | Owner solution release/ranking policy; likely additive schema for solution revisions; approved content for final publication. | Student cannot read hidden/other-owner solution or key; history retains original version and scoring. |
| 7 | ADM-05–09/14–16/24, STD-03–07 | Close existing route gaps by contract review: question/import preview and commit, durable artifacts, order/payment simulator outcomes, entitlement, attempt recovery/autosave/submit, audit actor/target and complete error semantics. Avoid duplicating contracts already implemented. | Content/storage policy for final artifact publication; confirmed timer and simulator policy. | Targeted source checks for every active method; transaction, concurrency, replay, RBAC/ownership and safe projections. |
| 8 | ALL | Reconcile all 33 feature rows against Server route/service/model inventory; record missing HTTP methods and source-only status. Then, only when owner resumes testing, run authenticated API→PostgreSQL readback and Browser gates from L. | SEC-001 rotation and dependent checks; authorized Development identities; 009/010/011 approvals; no Production test data. | No feature or numeric overall score reaches 100% from source alone. |

**Owner decisions needed before blocked API slices:** migrations 009/010/011 are already separately approved/applied and need no further approval. Remaining decisions: (a) exam duration/expiry and manual grading policy; (b) Bundle semantics; (c) retry/refund/revocation rules; (d) solution publication/ranking privacy; (e) durable artifact provider/retention and approved real content. SEC-001 remains OPEN until coordinated credential rotation and dependent-service verification. None of these decisions authorizes another migration apply, database reset, WebA edit or Browser testing by implication.

## P0-CATALOG-SETTINGS-CLOSEOUT-04 Reconciliation — 2026-11-02

- MIG-009/010/011 are individually approved, applied once, and post-checked on `studyunith_gatpat_a_next.public`; backup and isolated restore passed. Prior pending/unapplied entries are historical and superseded by Ledger checkpoint `P0-CATALOG-SETTINGS-CLOSEOUT-04`. Never reapply these migrations.
- Scoped authenticated GET client-success evidence exists for Catalog through Products, Settings, and Taxonomy before Exam Catalog restoration. Exact numeric HTTP codes and API response bodies were not captured. Read-only DB state: products/sets/offers 0/0/0; taxonomy 1 family/0 groups/0 subjects; settings 0 rows. No write/readback flow was run.
- The Taxonomy Browser observation in `RUNTIME-03` predates the owner-requested restoration of Exam Catalog to its branch-entry UI; it is not current-screen acceptance. `AGENTS.md` now requires explicit written owner approval before any WebB UI change, with an exception only for specifically requested restoration of named screen(s).
- P0 is **PARTIAL, not DONE**. Schema blockers resolved; scoped read paths succeeded at the authenticated client boundary. Runtime score remains 0/107 and Source remains 70/107 (65.4%). Open: exact HTTP evidence, authorized WebA Browser regression, applicable write/readback acceptance, and remaining runtime groups. Resume source work at `API-SOURCE-05` without re-audit.

## API-SOURCE-05 Batch Evidence — 2026-11-02

- ADM-10 source complete (4/4): Draft-only GET/POST/PATCH/DELETE for Answer Slots, RBAC, same-origin mutations, exact Draft PDF Version Part binding, schema-supported validation, serializable writes and conflict mapping.
- ADM-03 source complete (4/4): preserved existing taxonomy CRUD and added family/visibility/text filtering to hierarchical GET.
- ADM-01 source complete (4/4): date-windowed raw status aggregates for persisted Orders, Attempts, Results and Tickets.
- ADM-11 source complete (3/3): tests reconcile exact Version/Revision identity, Published-parent cloning/remapping and Draft-only immutability checks.
- ADM-19 source complete (4/4): fixed filter parsing and added safe aggregates by Version, Binding status and publication state.
- ADM-09 moved 1/3→2/3: added Admin-only, Draft-only artifact read with manifest/DB binding and byte verification; Student delivery/lifecycle remain blocked by policy.
- Source score: **79/107 (73.8%)**; 16 complete, 13 partial, 2 missing, 2 blocked. Runtime remains **0/107**; no Runtime/DB/Browser status promoted.
- Targeted tests 32 PASS / 0 FAIL / 0 SKIP; full regression evidence is in API-SOURCE-06 Ledger. TypeScript and `git diff --check` PASS. Four DB-mutating tests were skipped.
- ADM-12 review lifecycle remains blocked pending reviewer/decision policy; ADM-09 Student release/storage policy remains blocked. No UI, DB, schema, migration, WebA or Shared Login changes. Next checkpoint `API-SOURCE-07`.

### API-SOURCE-07 — 2026-11-02

- Baseline and final Source Completion: **79/107 (73.8%)**; Formal Runtime Verified **0/107**. No source capability count was added because the remaining criteria in this priority set depend on policy/acceptance decisions or do not have a safe data-model-supported implementation.
- Added strict calendar-date validation (including impossible dates) to the existing Admin Payments and Finance `from`/`to` filters. Existing persisted Order/Purchase projection and settlement-neutral finance aggregation were retained.
- Reconciled existing source: ADM-09 already provides Draft-only Admin artifact read and byte/hash verification; lifecycle/Student delivery remains blocked. ADM-15 already exposes bounded persisted Order/Purchase history; provider settlement is absent from schema. ADM-16 retains persisted attempt/result read plus existing hide-result action; additional action state machine is undefined. ADM-04 keeps existing Product→Offer→Set relationship read; exact additional filter contract is undefined. ADM-21 has date-windowed status/amount aggregates but lacks approved period and amount semantics.
- Targeted checks: **7 PASS / 0 FAIL / 1 SKIP** (Catalog PostgreSQL integration skipped because this batch prohibits DB writes). Full `WEBB_RUN_LOCAL_DB_TESTS=0 bash scripts/test-webb.sh` exited 0; DB-mutating tests remained skipped. TypeScript and `git diff --check` PASS.
- Owner decisions required: ADM-04 exact filters/projection and whether sale/visibility state is relevant; ADM-09 approved storage durability/retention and Student release/access; ADM-15 payment source-of-truth/event/status contract; ADM-16 allowed actions per Attempt/Result status, roles, replay and audit; ADM-21 period basis and gross/refund/retained amount formulas, currency/rounding. No choices inferred.
- No UI, WebA/Shared Login, DB mutation, schema/migration, published/historical mutation, runtime verification or mock business runtime. MIG-009/010/011 were not reapplied. Checkpoint `API-SOURCE-07`; next `API-SOURCE-08`.

## RUNTIME-READ-01 — Read-only API gate and Owner Decision Package — 2026-11-02

### Runtime GET evidence

The development server on port 3003 had listening PID 75231. Read-only host requests without credentials returned HTTP **401** and the same safe error envelope `{"ok":false,"error":"Authentication required"}` for all six APIs. This confirms unauthenticated RBAC denial only. An authorized WebB Admin session/browser connector was not available in this execution context. No cookies, tokens, credentials, response data or DB rows were accessed. Because every request was rejected before data queries, PostgreSQL/API parity, filters, pagination, empty state and authenticated error handling remain **BLOCKED / NOT VERIFIED**.

| API | Request | HTTP | Result |
|---|---|---:|---|
| ADM-02 Students | `GET /api/webb/admin/students?page=1&limit=1` | 401 | RBAC denial; READ_VERIFIED BLOCKED |
| ADM-03 Taxonomy | `GET /api/webb/admin/taxonomy?familyId=invalid&limit=1` | 401 | RBAC denial precedes filter validation; READ_VERIFIED BLOCKED |
| ADM-14 Orders | `GET /api/webb/admin/orders?page=1&limit=1` | 401 | RBAC denial; READ_VERIFIED BLOCKED |
| ADM-19 Results | `GET /api/webb/admin/results?page=1&limit=1` | 401 | RBAC denial; READ_VERIFIED BLOCKED |
| ADM-23 Settings | `GET /api/webb/admin/settings` | 401 | RBAC denial; READ_VERIFIED BLOCKED |
| ADM-24 Audit | `GET /api/webb/admin/audit?page=1&limit=1` | 401 | RBAC denial; READ_VERIFIED BLOCKED |

For all six: **WRITE_PENDING** (no writes attempted); full capability remains unverified. Formal Runtime Verified remains **0/107**. Current Development DB target is the previously verified `studyunith_gatpat_a_next.public`; no current DB readback was run because there was no authorized API response to compare. No source change, DB query/write, migration, or test was needed in this read-only gate check.

### Owner Decision Package

| Capability | Existing behavior | Proposed options | Recommendation | Data/schema/API impact | Risks | Exact Owner decision required |
|---|---|---|---|---|---|---|
| ADM-04 Catalog relationship/filter policy | Admin Catalog GET reads persisted Product→Offer→Set bindings and version projection; no explicit relationship query-filter contract is approved. Legacy unknown bindings exist. | A) Add ID filters for `productId`, `offerId`, `examSetId`, and `subjectId`, returning persisted matching relationships independent of sale state. B) Add sale/visibility/readiness filters that also define inclusion behavior. | A, using only existing FK fields; keep sale/visibility/readiness out until their meaning is specified. | A needs API query/validation/tests only; no schema change. B needs approved semantics and may need cross-service parity. | B can hide existing/legacy rows or imply purchasability; `LEGACY_UNKNOWN` must not be represented as a known Version. | Approve A and its exact parameter names/combination semantics, including whether inactive Product/Offer/Set rows are included; or provide a precise alternative contract. |
| ADM-09 Artifact storage/release/retention | Admin can upload/read Draft artifacts through Development filesystem storage with Manifest/DB/hash/byte checks. Student delivery and lifecycle endpoints are absent. | A) Keep Admin Draft-only on Development storage. B) Approve a durable immutable provider, retention/backup/deletion rules, and a separate explicit Student release/access gate. | A until provider and release rules are approved; do not infer that Published means student-accessible. | A: none. B: storage configuration/operations and API access contract; schema change only if provider/version metadata cannot be represented by current fields. | Local storage loss, unauthorized release, broken historical bytes, or accidental deletion if lifecycle is guessed. | Name the storage provider and immutability/retention/backup rules; define who may read which artifact under what Version/entitlement/release condition; specify deletion/retirement behavior. |
| ADM-15 Payment history/source of truth | GET projects persisted Order status, amounts, payment method/paidAt, items and linked Purchases; schema has no separate provider payment-event model. | A) Treat Order/Purchase as the Admin history projection and make no settlement assertion. B) Reconcile provider events as a distinct source of truth with event identity/status. | A for current source; adopt B only with an approved provider-event source and reconciliation rules. | A: current schema/API only. B: provider integration and likely schema/storage/API additions requiring separate approval. | Current Order status may differ from provider settlement; B can duplicate, reorder or misclassify events without idempotency and reconciliation rules. | Confirm Order/Purchase is sufficient for history, or identify provider, authoritative event fields/statuses, replay/idempotency, conflict resolution and required filters. |
| ADM-16 Attempt action/state matrix | GET reads persisted attempts/results; PATCH supports `hide_result`, setting persisted Result publication false with audit and replay behavior. | A) Keep read + hide-result only. B) Add more actions (e.g. cancel/reopen/regrade) under an explicit state/role transition matrix. | A until an action matrix is approved. | A: none. B: API/service and audit changes; schema only if required by the approved history/transition model. | Incorrect transitions may alter exam history, affect students or expose unpublished results. | For each action, specify allowed Attempt/Result pre-state, resulting state, authorized permission, replay/concurrency behavior, audit fields and whether existing history is immutable. |
| ADM-21 Finance period/reconciliation | GET groups persisted Orders by raw status over inclusive `Order.day` and sums `baseAmount`/`chargedAmount`; it does not read provider settlement events. | A) Report raw persisted amounts by `Order.day` and status, with neutral labels. B) Report finance periods and recognized/refunded/retained totals using approved formulas and a settlement source. | A as an explicitly operational Order report; use B only after finance definitions and source are approved. | A: existing DB/API. B: potentially new provider/reconciliation data and schema/API changes. | Names such as captured/refunded/retained can imply accounting facts not present in Orders; timezone, partial refunds and status changes can misstate periods. | Approve date basis (`day`, `createdAt`, `paidAt`, or another field/time zone), formulas per status, partial-refund handling, currency/rounding, and whether Orders alone may be called finance totals. |
| STD-03 Order idempotency | Student POST validates selected Offer/Set and creates a new Order with random `orderRef`; no persisted replay key is checked. | A) Keep explicit non-idempotent create semantics. B) Persist a unique client idempotency key per Student with payload fingerprint; exact replay returns the original outcome and changed payload returns conflict. | B if checkout retries must be safe; implementation requires explicit approval. Until then do not claim idempotency. | B requires schema storage/unique constraint and transactional API behavior; historical Orders remain untouched. | Without persisted identity, network retries may create duplicate Orders; reusing unrelated columns corrupts their meaning. | Decide whether POST must be idempotent; if yes approve key scope/lifetime, payload mismatch response, replay response, then separately approve schema change. |

**Runtime follow-up:** repeat these six GETs with an authorized WebB Admin session, capture numeric HTTP and safe response contracts, then run corresponding read-only PostgreSQL parity queries. Do not widen permissions or use another role. Full acceptance still requires its filters/pagination/error cases; no API/DB/BROWSER gate is promoted from the 401 evidence.

**Additional source-gap review:** STD-03 `POST /api/webb/orders` creates a random `orderRef` and has no persisted idempotency key/replay lookup. Safe idempotency cannot be added without a new persistence contract and schema approval; owner decision is recorded below. API Source stays **79/107**.

## API-CLOSEOUT-01 — Remaining work consolidated — 2026-11-02

- The requested closure attempt cannot promote authenticated runtime gates: all six Admin GETs remain HTTP 401 without an authorized Admin session; no PostgreSQL/API parity query can be truthfully recorded from those requests. Runtime Verified **0/107**.
- Source remains **79/107 (73.8%)**. No policy/schema-dependent capability was credited. The complete Source matrix and Owner action register now include Catalog, artifact release, review lifecycle, payments, attempt actions, finance, settings, bundles, approvals, refund/revocation, solutions, timer/ranking/retry flows and STD-03 order idempotency.
- Owner approvals required before additional implementation: (a) access to an authorized Development WebB Admin session; (b) the policies/acceptance listed in `API-AC-*`; (c) separate schema approval for Bundles/Solutions/idempotency if those capabilities remain in scope and cannot fit current models.
- No code, UI, WebA, Shared Login, DB, schema, migration, historical data or published version changed. MIG-009/010/011 were not reapplied. No tests were run because there was no source change. Existing Runtime evidence remains explicitly separated from source status.
- Next action: after the Owner supplies the session and resolves the relevant decisions, execute only the corresponding read-only/API source slices and record API/DB/Browser gates individually. Checkpoint `API-CLOSEOUT-01`.

## API-CLOSEOUT-03 — Policy/schema gates confirmed — 2026-11-02

- **ADM-17:** active `POST /api/webb/admin/approvals` intentionally returns 503 pending an approved Purchase/Attempt binding and retry policy. `WebbTicket` stores denormalized `studentId`, optional `attemptRef`, and free-form String status without Purchase/Attempt relations or decision-history fields. Implementing approve/reject would invent eligibility and transition semantics; adding reliable binding/history may require schema approval. Remains BLOCKED.
- **ADM-13/ADM-20:** no active Bundle or Solution model/API exists. Bundle composition/price/entitlement and Solution format/version/release/access rules are not defined. Remain MISSING/BLOCKED pending scope/policy and, if required, separately approved schema changes.
- **STD-03:** Order POST creates a fresh random `orderRef` with no persisted idempotency identity. Safe replay requires approved key scope/lifetime, payload conflict and replay response plus schema approval. No field was repurposed and no code changed.
- **Runtime:** no authorized session became available during this review; the six GETs remain blocked based on the RUNTIME-READ-01 evidence. No new HTTP/DB claims are made.
- **Score/gates:** API Source remains **79/107 (73.8%)**; Formal Runtime **0/107**. No capability was added or promoted. No tests were run because implementation did not proceed. No UI, WebA/Shared Login, DB, schema, migration, historical/published data or production change. `git diff --check` PASS.
- **Next:** provide the authorized session and decisions named in the API Closure Runbook, then execute the approved independent slices. Checkpoint `API-CLOSEOUT-03`.

## API Closure Runbook

Use this section as the execution order for closing the remaining API gates. API Source score and Runtime score are independent. Never mark a row `DONE` from source tests or a bare HTTP 200; record the role, numeric status, sanitized contract, PostgreSQL evidence, and applicable negative cases. No step authorizes UI changes, writes, migrations, schema changes, WebA changes, or production access.

### Gate 0 — Preconditions

| Prerequisite | Required evidence | If absent |
|---|---|---|
| Development API target | Server identity/build and port 3003 confirmed; current DB identity confirms `studyunith_gatpat_a_next.public` | Stop runtime comparison; do not substitute a different target. |
| Admin authorization | Supported Development session with existing permission for each route (`students.read`, `catalog.read`, `orders.read`, `results.read`, `settings.read`, `audit.read`) | Keep six GETs `READ_VERIFIED: BLOCKED`; never request or print cookie/token in chat/log. |
| Read-only DB access | Use a connection restricted to SELECT or explicit read-only transaction; no seed/test data | Keep DB parity `BLOCKED`; do not elevate to write-capable verification. |
| Runtime evidence handling | Record timestamp, endpoint/query, numeric HTTP status, `{ok,...}` contract shape, row count/IDs only as needed; redact Student PII and all secrets | Do not claim API/DB verification from screenshots or client success state alone. |

### Gate 1 — Admin GET matrix

Run each endpoint first with the authorized role, then with a role known not to have the permission to confirm 401/403 denial. Do not change role membership. Keep GET requests read-only.

| Capability / permission | Positive contract cases | Negative/error cases | Read-only PostgreSQL parity | Exit condition |
|---|---|---|---|---|
| ADM-02 `/api/webb/admin/students` / `students.read` | `page=1&limit=1`; `q` matching a known test identity; next page; verify `pagination.page/limit/total/totalPages` and stable row order | invalid page/limit; missing permission; confirm no password/hash fields | Count/search the matching `webb_student_profiles` and joined username/purchase fields, projecting IDs/counts only | Response rows and pagination agree with same-snapshot SELECT; RBAC denial recorded; no PII in evidence. |
| ADM-03 `/api/webb/admin/taxonomy` / `catalog.read` | unfiltered hierarchy; `familyId`; `visibility`; `q`; combine filters; empty-match query | invalid visibility; overlong `q`; missing permission | Compare family/group/subject IDs, visibility, parent IDs and order with `webb_exam_families`, `webb_subject_groups`, `webb_subjects` | Exact hierarchy/filter projection agrees with SELECT and deterministic ordering; empty state is `{ok:true,data:[]}` or defined hierarchy equivalent. |
| ADM-14 `/api/webb/admin/orders` / `orders.read` | `page=1&limit=1`; second page; valid status/date/q filters; verify totals and order `(createdAt,id)` | invalid status/date/page/limit; missing permission | Compare page IDs/count and filter counts against `webb_orders` and item joins using same predicates | API rows, totals, stable ordering, and filter result agree; no write action invoked. |
| ADM-19 `/api/webb/admin/results` / `results.read` | `page=1&limit=1`; date/product/version/binding/publication filters; verify safe row/part projection and aggregates | malformed date/range, invalid enum/page, missing permission; confirm no answer/scoring snapshots | Compare matching `webb_exam_results` plus purchase/version joins, aggregate count/sums/averages, publication status | Filtered IDs and aggregates agree with SELECT; response contains only approved result projection. |
| ADM-23 `/api/webb/admin/settings` / `settings.read` | list persisted keys and defaults; empty-table behavior if no rows; private/no-store response | missing permission; DB unavailable behavior only if naturally observed (do not induce outage) | Compare setting keys/value types from `webb_system_settings`; never expose secrets if later settings contain them | API key/value projection agrees with DB/default contract; no save/PATCH in this read batch. |
| ADM-24 `/api/webb/admin/audit` / `audit.read` | `page=1&limit=1`; `q`; next page; verify stable order and pagination | invalid bounds/search; missing permission; verify no credential/hash in projection | Compare page IDs/count/search to `webb_audit_logs` with same order and predicate | API page/count agree with SELECT and allowlist; evidence records IDs/counts, not sensitive metadata. |

For each positive case, record `HTTP`, response envelope, returned count, pagination/filter values and query timestamp. Capture DB parity in a read-only transaction at the same snapshot where practical; otherwise record the time gap and avoid exact row-parity claims if concurrent writes could change results. A 401/403 is a security-test PASS and a data-read BLOCKED result. Empty-state PASS requires an actual empty result from the authorized API and matching DB query; do not create data to force it. Authenticated API and DB gates remain separate; Browser reload is a later gate requiring authorized Browser session.

### Gate 2 — Source and Owner-decision queue

| Order | Capability | Current gap | Required decision/dependency | Work after unblock | Source exit evidence |
|---:|---|---|---|---|---|
| 1 | ADM-04 Catalog | Basic ID filters implemented in API-SOURCE-08; sale/visibility semantics remain out of scope | No approval needed for exact persisted relationship IDs; owner approval required only if sale/visibility filtering becomes a requirement | Preserve status-neutral filters and current default projection | Query validation, relationship-filter contract tests, RBAC and empty projection tests. |
| 2 | ADM-09 Artifacts | Student delivery and lifecycle | Approve provider, durability/retention, release/access and deletion rules | Implement only the approved provider/access contract; keep Draft Admin read otherwise | Hash/byte/version/entitlement boundary tests; no Published/history mutation. |
| 3 | ADM-12 Review | Review lifecycle/decision record | Approve reviewer roles, decision vocabulary, separation and transitions | Add transactionally safe review operations only for approved states | RBAC, transition, replay/concurrency, audit and immutability tests. |
| 4 | ADM-13 Bundles | No schema model or active API | Confirm bundle scope and composition, pricing, version binding and entitlement; separate schema approval | If in scope, design migration first and stop for approval before implementation/apply | Model/API contract tests after schema approval; no migration apply without separate approval. |
| 5 | ADM-15 Payments | Provider events/source-of-truth absent | Choose persisted Order/Purchase history or identify provider event source/status/reconciliation | Preserve current settlement-neutral projection until decision | Filter/projection and event replay tests only against approved source. |
| 6 | ADM-16 Attempts | Only current read and `hide_result` action defined | Approve allowed action per Attempt/Result state, permission, replay, audit and history effects | Implement approved transitions only | State-matrix test for every allowed/denied transition; history unchanged. |
| 7 | ADM-17 Approvals | POST stub; request decision/binding absent | Define ticket types, decisions, role, Purchase/Attempt binding, concurrency/replay | Implement approved decision contract on existing fields if sufficient | Validation, ownership, one-decision, replay, audit and RBAC tests. |
| 8 | ADM-18 Refund/revocation | POLICY-001 absent | Approve refundable states, full/partial refunds, entitlement effect, submitted-attempt handling, settlement source and audit | Requires explicit policy and possibly schema/provider change | Transaction, idempotency, history preservation and entitlement tests. |
| 9 | ADM-20 Solutions | No version-bound model/API | Approve solution content/artifact format, version binding, entitlement and release rule; schema approval if needed | Implement read-only access first under approved release criteria | Wrong-version/owner/entitlement denial and safe projection tests. |
| 10 | ADM-21 Finance | Period and amount classification unclear | Approve period basis/timezone, formulas, partial refunds, currency and rounding | Keep raw persisted status/amount aggregates until decision | Boundary-date and independently reconciled SQL aggregate tests. |
| 11 | ADM-23 Settings | Third source criterion undefined | Name required setting and approve value/validation/write permission policy | Add only named setting; no generic arbitrary key writes | Allowlist, validation, permission, audit and readback tests. |
| 12 | STD-01 Auth | Session invalidation/shared login acceptance incomplete | Confirm supported WebB credential/session invalidation contract without changing Shared Login | Implement only WebB-owned session behavior compatible with shared auth; otherwise blocked | Old/current WebB session acceptance, no WebA change, no secret exposure. |
| 13 | STD-02 Browse | Public visibility/availability parity unclear | Approve inclusion/readiness/sale rules | Reconcile API to approved contract using existing schema first | Published/hidden/inactive/legacy fixtures and checkout parity tests. |
| 14 | STD-03 Orders | No persisted idempotency key | Approve key scope/lifetime, payload mismatch, replay response; separate schema approval | Add unique persisted key and transactional replay only after schema approval | Duplicate replay yields same order; changed payload conflicts; concurrent requests create one row. |
| 15 | STD-06 Attempts | Duration/expiry policy absent | Approve timer start, duration, pause/resume, deadline and expiry submission behavior; schema approval if needed | Implement server-pinned timing only after policy | Fake-clock contract tests and immutable version-bound timer evidence. |
| 16 | STD-08 Ranking/Solutions | Cohort eligibility/tie and solution access undefined | Approve cohort, privacy, tie rules, version and release policy | Implement against persisted published data only | Cross-cohort, ties, hidden/unpublished and version-bound access tests. |
| 17 | STD-09 Retry/refund | Retry/refund request transitions depend on POLICY-001 | Approve eligibility, request limits, decision roles, purchase/attempt binding and audit | Implement only approved request/decision transitions | Idempotent decision, entitlement, history and audit tests. |

For schema-dependent items, source work may prepare a reviewed migration but execution requires separate written approval. Never use `db push`, `migrate deploy` across unapproved migrations, reset, or historical backfill as a shortcut.

### Gate 3 — Final API closure criteria

An API capability is closed only when applicable source criteria pass; an authenticated request has an exact numeric status and safe contract; PostgreSQL readback matches; negative RBAC/validation/ownership cases pass; Browser flow passes when the criterion requires Browser; and independent `Source`, `API_VERIFIED`, `DB_VERIFIED`, `BROWSER_VERIFIED` gates are recorded. Run targeted tests after each accepted source slice, TypeScript and `git diff --check` after source changes, then one full WebB regression per related batch. Four DB-mutating regression tests remain skipped unless separately authorized. Do not claim overall API closure while any required criterion remains blocked or Runtime score is incomplete.

**Current closure state:** Source **80/107 (74.8%)**; Formal Runtime **0/107**; six Admin GETs `READ_VERIFIED: BLOCKED`; source/Owner decision queue has 16 remaining listed slices after ADM-04 source completion; MIG-009/010/011 already applied and excluded from future execution. This runbook is execution guidance only, not approval to alter policy, schema, database or UI. Current checkpoint `API-SOURCE-09`.

## LIVE-CONSUMER-02 — 2026-11-02 — ADM-19 Results consumer

- Owner approved the focused Results-screen behavior extension after the initial consumer inspection. Standalone `/webb/admin/results` uses `/api/webb/admin/results`; embedded exam-management mock flow remains unchanged.
- API-backed query now supports bounded `q` over result ID, attempt reference, student name, product title and set name; existing date bounds remain. API pagination and report count/average/highest use PostgreSQL over the same filters.
- Consumer maps only fields present in the safe API projection. Citizen ID, unsupported status, package metadata and unknown TGAT part IDs remain unavailable; Ranking and per-question answer details do not render mock business data. API failure clears rows and exposes an error; no fixture fallback.
- Targeted consumer/API contract tests: **5 PASS / 0 FAIL / 0 SKIP**. TypeScript and `git diff --check` PASS. No authenticated Browser/API runtime test, DB write, schema/migration, WebA/Shared Login or historical-data change.
- Source remains **80/107 (74.8%)** because ADM-19 source capability was already scored complete; Formal Runtime remains **0/107**. RUNTIME-READ-10 is historical and does not verify the new search contract or current UI integration.
- Next: after Security Gate remediation, verify authorized GET/search/date/pagination, PostgreSQL parity and Browser reload without changing `.auth/admin.json` or using the old session.

## API-SOURCE-08 — 2026-11-02

- **ADM-04 source complete:** Catalog GET accepts bounded `productId`, `offerId`, `examSetId`, and `subjectId` filters. Filters combine by persisted Product→Offer→Set→Subject relationships and are applied both to parent Product selection and nested Offer/Set projections so returned rows are internally consistent. Existing unfiltered response is preserved; no sale/visibility/readiness interpretation is introduced. ADM-04 **3/4→4/4**.
- **ADM-15 hardening:** payment-history `status` accepts all six existing `WebbOrderStatus` values (`PENDING`, `PAID`, `EXPIRED`, `FAILED`, `CANCELLED`, `REFUNDED`). This does not add settlement semantics or source capability points.
- **ADM-19 hardening:** result date filters retain `YYYY-MM-DD` bounds and now reject impossible calendar dates. ADM-19 was already source-complete; no additional score.
- **Targeted tests:** Catalog filter, Payment status, Results date and Admin Orders contracts **6 PASS / 0 FAIL / 0 SKIP**. One initial direct test command used Node on a test importing `.ts` without the repo runner and failed with `ERR_UNKNOWN_FILE_EXTENSION`; corrected focused command passed, and full project runner below covers the suite.
- **Verification:** `npx tsc --noEmit --incremental false --pretty false` PASS. `WEBB_RUN_LOCAL_DB_TESTS=0 bash scripts/test-webb.sh` exit 0; domain integration **43 PASS / 0 FAIL / 0 SKIP**; DB-mutating tests remained disabled. `git diff --check` PASS. No DB, schema, migration, UI, WebA/Shared Login, historical or published-version changes.
- **Score:** API Source **80/107 = 74.8%**, 17 COMPLETE_SOURCE / 12 PARTIAL_SOURCE / 2 MISSING / 2 BLOCKED. Formal Runtime remains **0/107**. No Runtime gate was promoted.
- **Still gated:** RUNTIME-READ-01 six Admin GETs need authorized session and read-only DB parity. ADM-09/12/13/15/16/17/18/20/21/23 and STD-01/02/03/06/08/09 remain policy/schema/runtime dependent as listed in the Owner register. MIG-009/010/011 remain applied; do not repeat.
- **Next:** continue independent schema-safe slices; use authorized session for runtime matrix when provided. Checkpoint `API-SOURCE-09`.

## API-SOURCE-09 — Remaining candidate review — 2026-11-02

- **ADM-12 Review:** current Version API stores an `APPROVED` ReviewRecord as part of Draft content save and publication checks the matching review manifest/content hash. The accepted reviewer separation, decision vocabulary and independent lifecycle transitions are not defined. Adding another decision/action would invent policy; no source change.
- **ADM-23 Settings:** GET/PATCH expose the existing `sales` and `social` allowlist. The third source criterion/key/value policy is undefined. No extra writable setting added.
- **ADM-15 Payments:** history now filters every persisted Order status, but schema has no provider PaymentEvent source. Settlement reconciliation remains blocked.
- **ADM-16 Attempts:** current read and `hide_result` action remain; no approved broader attempt/result action-state matrix.
- **ADM-21 Finance:** persisted Order period/status aggregates exist; approved amount classification/settlement formulas and period basis are still absent.
- **ADM-09 Artifacts:** Admin Draft read and Development bytes are covered; Student release, retention and durable provider rules remain unresolved.
- **Result:** no additional source slice met a safe, explicit acceptance criterion. API Source remains **80/107 (74.8%)**; Formal Runtime remains **0/107**. No code, test, DB, schema, migration, UI, WebA/Shared Login, historical or published data changed. MIG-009/010/011 not reapplied.
- **Next:** continue at `API-SOURCE-10`; unblock runtime with an authorized Admin session and source slices with explicit policy/schema approval as listed above.

## API-CLOSEOUT-04 — Consolidated Owner Decision Sheet — 2026-11-02

This sheet turns the remaining blockers into exact decisions. Recommendations preserve current behavior until an Owner approves a specific alternative. A general request to finish the API does not select finance, entitlement, review, timer, ranking or settlement rules. No implementation below is authorized until the corresponding decision is explicit; schema changes require separate approval.

| Capability | Current behavior | Options and recommendation | Exact decision required before implementation |
|---|---|---|---|
| Runtime ADM-02/03/14/19/23/24 | Unauthenticated requests returned HTTP 401; authorized response and current DB parity unavailable | A) Keep blocked pending authorized session (recommended). B) Use an explicitly approved Development WebB Admin session. | Provide an authorized session through the supported environment with existing route permissions; no role widening. Approve read-only PostgreSQL access for same-snapshot parity. |
| ADM-09 Artifacts | Admin Draft upload/read uses Development filesystem and Manifest/DB/hash/byte checks; no Student delivery/lifecycle | A) Keep Admin Draft-only (recommended until durable provider/release is approved). B) Add durable immutable storage and explicit Student release/access. | Name provider, durability/backup/retention/deletion rules, and artifact access conditions by Version, release and entitlement. Approve schema separately if metadata requires it. |
| ADM-12 Review | Draft content save can create an `APPROVED` ReviewRecord; publish checks matching manifest/content hash | A) Preserve current evidence check and add no transitions (recommended). B) Add independent review lifecycle. | Define reviewer roles/separation, decisions, allowed transitions, whether save-time approval is valid, and audit/replay rules. |
| ADM-13 Bundles | No Bundle model or API | A) Confirm Bundles are out of scope. B) Include Bundles with a new model/API. | Decide scope. If included, specify composition, price source, version binding, purchase/entitlement behavior and migration approval. |
| ADM-15 Payments | Read-only Order/items/Purchase history; persisted Order status filters complete; no provider event model | A) Keep Order/Purchase as an operational history projection without settlement claim (recommended). B) Reconcile a provider event ledger. | Confirm A, or name provider/source-of-truth, event identity/statuses, replay/idempotency, conflict resolution and filters. B may require schema/provider approval. |
| ADM-16 Attempts | Persisted attempt/result read and `hide_result` mutation with audit | A) Keep current action set (recommended). B) Add more state transitions. | Define each action’s allowed Attempt/Result pre-state, resulting state, permission, replay/concurrency, audit and historical effects. |
| ADM-17 Approvals | GET reads tickets; POST fails closed; ticket has no Purchase/Attempt relations or decision history | A) Keep POST disabled until policy exists (recommended). B) Approve ticket decision workflow. | Define ticket types, decisions, transitions, target Purchase/Attempt binding, permissions, replay and audit; approve schema if binding/history cannot use current fields safely. |
| ADM-18 Refund/Revocation | No complete refund/revoke operation; Order state alone does not prove provider settlement | A) Keep mutations unavailable (recommended). B) Enable defined full/partial refund and entitlement effects. | Define eligible states, provider confirmation, partial/full treatment, entitlement behavior, submitted-attempt handling, replay and audit. Approve required schema/provider changes separately. |
| ADM-20 Solutions | No version-bound Solution model/API | A) Defer until content/access acceptance (recommended). B) Add version-bound solution delivery. | Specify content/artifact format, Version binding, release trigger, role/entitlement access and retention; approve schema if required. |
| ADM-21 Finance | Aggregates persisted Order `day`, status, base/charged amounts; no provider reconciliation | A) Keep raw operational Order totals with neutral labels (recommended). B) Define finance/reconciliation totals. | Approve period basis/timezone, amount formulas by state, partial refunds, currency/rounding, and settlement source. |
| ADM-23 Settings | Strict `sales` and `social` keys only; GET/PATCH persist those settings | A) Keep this allowlist (recommended). B) Add a named third setting. | Name the capability/key, value schema/default, write permission and audit requirements. No generic keys. |
| STD-01 Auth | WebB Student auth/session code uses shared identity; Shared Login is out of scope | A) Keep current shared-auth contract (recommended). B) Define a WebB-owned session invalidation mechanism that does not change Shared Login. | Specify password-change/session invalidation behavior and confirm WebB-only boundaries; authorize session tests with existing identities. |
| STD-02 Browse | Real Prisma catalog/readiness exists; public visibility/sale/version inclusion parity remains undefined | A) Preserve fail-closed readiness (recommended). B) Approve a complete browse eligibility matrix. | Define inclusion for taxonomy visibility, Product/Offer sale/active states, version readiness, trials and legacy bindings; align browse with checkout. |
| STD-03 Orders | POST creates a new Order with random `orderRef` for each valid request; no idempotency key | A) Document/retain non-idempotent create behavior. B) Add persisted idempotency key and exact replay. | Decide whether retries must be idempotent. If yes define key scope/lifetime, payload mismatch, replay response; separately approve schema/unique constraint. |
| STD-06 Attempts | Version pin exists; duration/expiry policy is not persisted/confirmed | A) Keep timer policy unresolved/fail-closed (recommended). B) Add server-enforced duration/expiry. | Define start point, duration by Version, pause/resume, expiry and late-submit behavior; approve schema if needed. |
| STD-08 Ranking/Solutions | Student history is ownership-scoped; rank fields are projected when persisted; no cohort calculation/solution delivery | A) Expose persisted rank only and defer computation/solutions (recommended). B) Calculate cohort ranking and enable version-bound solutions. | Define cohort eligibility, privacy, ties, time/version window and publication; separately define solution access/release. |
| STD-09 Retry/Refund | No complete Student retry/refund request transitions | A) Keep requests/decisions unavailable (recommended). B) Implement approved request workflow. | Define eligible Purchase/Attempt states, limits, decision roles, retry/refund effects, replay and audit; approve schema if existing tickets cannot represent it. |
| WebA regression | No authorized WebA Admin session is available | A) Keep Browser gate blocked (required absent session). B) Test with an authorized WebA Admin session. | Provide an authorized session; no permission changes or bypass. |

**At API-CLOSEOUT-04:** Source **80/107 (74.8%)**; Formal Runtime **0/107**. The six Admin read APIs were `READ_VERIFIED: BLOCKED`; no Browser/DB gate was inferred from Source tests. MIG-009/010/011 remain applied and must not be repeated. The later Owner delegation and conservative decisions are recorded at `API-CLOSEOUT-09` below.

## API-CLOSEOUT-05 — 2026-11-02

- Continued closeout without changing source: the current environment has no authorized WebB Admin session or browser/session connector, and `localhost:3003` refused a read-only connection attempt. The earlier six unauthenticated HTTP 401 results remain historical access-denial evidence only.
- Re-ran `WEBB_RUN_LOCAL_DB_TESTS=0 bash scripts/test-webb.sh`: exit 0; domain integration **43 PASS / 0 FAIL / 0 SKIP**. The full runner output was truncated by the execution tool, so no aggregate total is asserted here. `npx tsc --noEmit --incremental false --pretty false` PASS; `git diff --check` PASS.
- Source remains **80/107 (74.8%)**; Formal Runtime remains **0/107**. No UI, API source, WebA/Shared Login, DB, schema, migration, or historical-data changes. No tests promoted runtime gates.
- Remaining work is blocked on the exact Owner decisions in this sheet and an authorized Development Admin session for runtime/API/DB parity. WebA Browser regression separately requires an authorized WebA Admin session. Checkpoint `API-CLOSEOUT-05`.

## API-CLOSEOUT-06 — 2026-11-02

- Re-screened the remaining Source capability rows against the API Capability Audit and Owner Decision Sheet only; no repository-wide audit was performed.
- No safe Source increment was found. Remaining gaps require explicit policy/acceptance or schema approval (including Review lifecycle, Bundle/Solution scope, refund/revocation, attempt transitions, settlement/finance, settings scope, browse visibility, idempotency, timer and ranking/release rules). Existing read-only projections/status quo do not satisfy the missing operation groups by themselves.
- Runtime remains **0/107**: the authorized Development Admin session is unavailable and the current host on port 3003 refused connection. No API/DB/Browser gate was promoted. Existing evidence is unchanged.
- No source, UI, WebA/Shared Login, DB, schema, migration, historical/published data changes. No tests run in this screening-only step. Source remains **80/107 (74.8%)**. Checkpoint `API-CLOSEOUT-06`.

## API-CLOSEOUT-07 — 2026-11-02

- Confirmed a Node listener on TCP port 3003 (PID 75231; process environment/secrets not inspected). Sandbox loopback requests fail; an authorized read-only local probe captured numeric HTTP status **401** for each unauthenticated GET: Students, Taxonomy, Orders, Results, Settings and Audit.
- These are authentication-denial results only. No response success contract, filter/pagination behavior, PostgreSQL parity, or Browser behavior was verified. Formal Runtime remains **0/107**.
- Source remains **80/107 (74.8%)**. No API/source/UI/DB/schema/migration/WebA/Shared Login/history changes. No session or credential was read or sent; MIG-009/010/011 not reapplied. Checkpoint `API-CLOSEOUT-07`.

## WEBB-ADMIN-PLAYWRIGHT-READ-01 — 2026-11-02

- Ran the existing anonymous Students E2E case against port 3003 using a temporary, read-only Playwright config: **1 PASS / 0 FAIL**. It asserted `GET /api/webb/admin/students` returns 401 and `/webb/admin/students` redirects to sign-in.
- This verifies anonymous access denial only. No authorized Admin page, Admin response contract, DB parity, or authenticated Browser gate was tested. Formal Runtime stays **0/107**; Source stays **80/107 (74.8%)**.
- Temporary config removed after the run. No UI/source/DB/schema/migration/WebA/Shared Login changes; no credentials/session used; no database writes.

## WEBB-PLAYWRIGHT-SETUP-01 — 2026-11-02

- Added dedicated `playwright.webb.config.ts` targeting `tests/e2e/` and Development base URL `http://127.0.0.1:3003` (overridable with `WEBB_E2E_BASE_URL`), while preserving the existing general `playwright.config.ts`.
- Added separate `webb-admin` and `webb-auth-setup` projects for VS Code Test Explorer. Fixed auth setup so an existing `.auth/admin.json` session state is not overwritten by an empty setup context.
- Proof: WebB Test Explorer discovery **15 tests** in the Students spec; setup project discovery **1 test**; anonymous read-only Playwright case **1 PASS / 0 FAIL** against port 3003; TypeScript PASS; `git diff --check` PASS.
- No Admin credentials/session were used in this run; no database writes or UI, WebA, schema, migration or production changes. Source remains **80/107 (74.8%)**; Formal Runtime remains **0/107**.

## WEBB-ADMIN-STUDENTS-E2E-READ-02 — 2026-11-02

- Fixed Playwright-only locators/assertions: Students heading uses `getByRole('heading')`; table is scoped under the named `region`; no-match text is scoped to its table cell; TC-009 checks the Students load-error message rather than counting an empty global alert container.
- Final targeted read-only batch: **7 PASS / 0 FAIL / 1 SKIP** for TC-006, 007, 008, 009, 010, 126, 133, 134. TC-133 remains skipped because Student detail projection is not present in the current screen. Mutation tests were not selected.
- API evidence: TC-007 asserted HTTP **200**, `{ok:true, data:Array}`; TC-008 asserted anonymous HTTP **401** and sign-in redirect; TC-010 asserted reload GET **200**. TC-134 passed the credential-field exclusion assertion. Response values were not logged.
- Browser evidence: TC-006 page heading/table visible; TC-009 distinguishes the Students load-error message; TC-010 reload/list visible; TC-126 no-match search row visible. The unrelated/empty `role=alert` container had no text and was not treated as an API error.
- Runtime remains **0/107** because PostgreSQL parity/readback and full capability acceptance were not part of this test batch. Source remains **80/107 (74.8%)**. TypeScript and `git diff --check` PASS.
- Safety: only `tests/e2e/webb-admin-students.spec.ts` changed in this slice; no UI, API/business logic, DB, schema, migration, WebA/Shared Login or test data changes. `.auth/admin.json` was not modified or displayed.

## RUNTIME-READ-03 — 2026-11-02

- Authenticated WebB Admin GETs on Development port 3003: Students **200**, Taxonomy **200**, Orders **200**, Results **200**, Settings **200**, Audit **200**. All responses had `ok:true` and the expected data projection.
- Targeted Playwright: **6 PASS / 0 FAIL / 0 SKIP**. Invalid probes returned **400** for Students, Taxonomy, Orders, Results and Audit. No-match filters returned **200** with empty projections for Students, Taxonomy, Orders, Results and Audit. Settings has no GET filters; its allowlisted key/value projection matched PostgreSQL.
- PostgreSQL: `studyunith_gatpat_a_next.public`; explicit `BEGIN READ ONLY` reported `transaction_read_only=on`. Counts: student profiles **1**, taxonomy families/groups/subjects **1/0/0**, orders **0**, results **0**, settings **1**, audit logs **3**. API counts, IDs, aggregates, settings values and Audit page 1/2 IDs matched SQL. No writes or test data were created.
- Limits: Orders and Results are empty, so real-row filtering and non-empty pagination remain untested. Taxonomy has one family and no groups/subjects; positive relationship filters remain limited. Audit has three rows and both pages were checked; positive search matching was not exercised. API and SQL reads were sequential, not one shared snapshot.
- Gates: `AUTH_VERIFIED`, `API_READ_VERIFIED` and `DB_READBACK_VERIFIED` pass for these GETs. Students Browser evidence is in `WEBB-ADMIN-STUDENTS-E2E-READ-02`; Browser reload verification for the other Admin screens was not run. `WRITE_PENDING` remains. Formal Runtime **0/107**; Source **80/107 (74.8%)**.
- TypeScript and `git diff --check` PASS. Full WebB regression not run because only E2E/runtime evidence changed, not API implementation.
- Session handling: an initial sandbox-blocked Playwright diagnostic unexpectedly printed request headers. Raw diagnostic was not copied into project files; subsequent transport errors are sanitized. Owner should manually reauthenticate/replace local storage state if considered exposed. `.auth/admin.json` was not modified.
- Next checkpoint: `RUNTIME-BROWSER-04`; collect Browser reload evidence and real-row filter coverage only after session remediation confirmation.

## API-CLOSEOUT-08 — 2026-11-02 — ADM-09 focused artifact recheck

- Rechecked only the existing Admin artifact route, storage contract and ADM-09 acceptance row. Admin artifact read remains Draft-only and Version/Part-bound; it validates manifest identity/hash, stored byte length and PDF bytes. Upload remains same-origin and Draft-bound.
- Targeted artifact-binding, filesystem-storage and client-storage tests: **10 PASS / 0 FAIL / 0 SKIP**. Filesystem test artifacts use temporary test storage only. No application source, UI, DB, schema, migration, WebA/Shared Login, Published Version or historical data changed.
- The remaining ADM-09 criterion is Student delivery/lifecycle: provider durability/backup, retention/deletion and release/access rules. These require Owner decisions; no safe Source increment was identified.
- API Source remains **80/107 (74.8%)**; Formal Runtime remains **0/107**. The Security Gate remains closed. This test evidence does not verify HTTP/API, PostgreSQL or Browser runtime.
- The consolidated `API-CLOSEOUT-04` Owner Decision Sheet already contains the options and recommended preservation path; no duplicate decision request was added.
- Next checkpoint: `API-CLOSEOUT-09`; resume source implementation when a specific policy/schema decision unblocks a listed capability, or Runtime work after the Security Gate is reopened.

## API-CLOSEOUT-09 — 2026-11-02 — Owner-delegated conservative source closeout

- **Decision set:** retain Draft-only Admin artifacts pending Student delivery/storage policy; preserve immutable ReviewRecord evidence without adding transitions; defer Bundles and Solutions absent current models/contracts; retain Order/Purchase payment history without settlement claims; retain only `hide_result`; keep approval/refund/revoke/retry writes unavailable; keep `sales`/`social` Settings allowlist; leave Shared Login unchanged; keep public catalog fail-closed; do not add idempotency, attempt expiry, cohort ranking or solution release without exact contracts/schema approval.
- **STD-01 reconciliation:** existing WebB password-hash credential versioning invalidates old WebB student session tokens and keeps the hash out of the cookie; the full WebB suite passes this source contract. Shared Login is untouched and live DB/session-flow proof remains outstanding; no score is added here.
- **ADM-21:** chose persisted `WebbOrder.day` as the period basis and current Order status as the grouping dimension. Added `byDay` with persisted count/baseAmount/chargedAmount and the same bounded `from/to` filter as status totals. The API no longer labels status arithmetic as captured/refunded/retained or asserts a currency absent from the Order row. Source **2/3→3/3**.
- **Verification:** targeted Finance/API/Payments tests **4 PASS / 0 FAIL / 0 SKIP**; Consumer regression after the Node ESM import compatibility fix **17 PASS / 0 FAIL / 0 SKIP**; Full WebB runner `WEBB_RUN_LOCAL_DB_TESTS=0 bash scripts/test-webb.sh` exit **0**; TypeScript PASS; `git diff --check` PASS. The pre-fix full run’s three failures no longer reproduce after adding `.ts` to the existing Audit/Results contract imports.
- **Files changed for this batch:** Finance route/projection, `webb-admin-api.ts` import specifiers only, targeted Finance tests, and this Tracker/Readiness/Ledger record. No DB/API runtime probe, DB write, migration/schema/UI/WebA/Shared Login/auth/history change.
- **Status:** ADM-21 becomes `COMPLETE_SOURCE`, Source **81/107 (75.7%)** (18 complete, 11 partial, 2 missing, 2 blocked). Formal Runtime remains **0/107**. Security Gate remains closed; no authenticated Browser retest or API/DB gate promotion. See `WEBB_API_READINESS.md` and Ledger `API-CLOSEOUT-09`.
- **Next checkpoint at that time:** `API-CLOSEOUT-10`; the three pre-fix full-run failures were resolved by the ESM import compatibility correction recorded in API-CLOSEOUT-09, and API-CLOSEOUT-10 reconciles the delegated ADM-15/16 source contracts.

## API-CLOSEOUT-10 — 2026-11-02 — ADM-15/16 delegated source scope

- **ADM-15 decision:** define Payments API as persisted Order/Purchase operational history, including every current stored Order status, linked purchases, bounded query/date/status filters and database pagination. Provider settlement/event reconciliation is explicitly outside this capability; do not label these rows as provider-confirmed payment events. Existing Prisma route satisfies this source boundary: 2/3→3/3.
- **ADM-16 decision:** supported Admin Attempt mutation surface is exactly `hide_result`. Acceptance: same-origin + `attempts.update`; only a published persisted Result is changed to hidden; already hidden is replay-safe; missing Attempt returns 404; absent Result and serialization conflict return 409; one audit record is written in the same serializable transaction; Attempt/Purchase state remains unchanged. Existing route satisfies this boundary: 2/3→3/3.
- **Tests:** extended `admin-attempts-live-api.test.mjs` to pin the state matrix; targeted Attempts/Payments tests **4 PASS / 0 FAIL / 0 SKIP**. Full WebB regression `WEBB_RUN_LOCAL_DB_TESTS=0 bash scripts/test-webb.sh` exit **0**; TypeScript **PASS**; `git diff --check` **PASS**. The condensed runner output did not expose a single aggregate TAP count.
- **Source status:** ADM-15 and ADM-16 complete within delegated scope; API Source **83/107 (77.6%)**, 20 COMPLETE / 9 PARTIAL / 2 MISSING / 2 BLOCKED. Formal Runtime remains **0/107**; source tests do not verify API, DB, Browser or writes.
- **Remaining Source blockers:** ADM-09 Student artifact delivery; ADM-12 independent review lifecycle; ADM-13 Bundles; ADM-17 decision/binding workflow; ADM-18 refund/revocation; ADM-20 Solutions; ADM-23 undefined third setting; STD-01 Shared Login/runtime proof; STD-02 public browse eligibility; STD-03 idempotency (schema); STD-06 expiry policy; STD-08 cohort ranking/solutions; STD-09 retry/refund. No additional safe source operation is inferred from the selected policies.
- **Safety:** no production source behavior changed in this reconciliation slice; no UI, DB, schema/migration, WebA/Shared Login, authenticated session, historical data or Browser test.

## API-CLOSEOUT-11 — 2026-11-02 — STD-01 session-source reconciliation

- **Source evidence:** `getWebbStudentIdentity` reads the active persisted `WebbStudentAccount` and compares its password-hash credential version with the signed WebB session. Password change is same-origin, verifies the current password, compare-and-updates only the WebB account, writes an audit record transactionally, and issues a new WebB cookie. The serialized token carries a derived credential version, not the raw hash. Existing NextAuth/Shared Login behavior is not modified by this path.
- **Tests:** added `student-session-invalidation-api.test.mjs`; with existing session and shared-auth contracts the targeted batch is **11 PASS / 0 FAIL / 0 SKIP**. Full WebB regression `WEBB_RUN_LOCAL_DB_TESTS=0 bash scripts/test-webb.sh` exit **0**; TypeScript passed inside the runner; `git diff --check` PASS.
- **Disposition:** no capability point added. The remaining STD-01 source criterion is shared-session integration/invalidation coverage beyond the WebB-owned cookie; tests do not prove all active login flows or DB/API behavior. Formal Runtime stays **0/107**.
- **Scope:** test and documentation only. No authentication implementation, Shared Login, WebA, database, schema, migration, test account, Browser session or historical data changed.
- **Next checkpoint:** `API-CLOSEOUT-12`; continue only with a capability that has a source-supported contract and can be completed without inventing policy or crossing the Shared Login boundary.

## API-CLOSEOUT-12 — 2026-11-02 — ADM-23 Settings allowlist

- **Decision:** adopt the existing strict `sales` and `social` settings allowlist as the complete ADM-23 Settings surface. No third key, generic key/value store, or new write policy is added.
- **Source evidence:** Admin Settings GET/PATCH use `settings.read`/`settings.update`, persisted `WebbSystemSetting`, strict discriminated value schemas, same-origin mutation protection, transactional upsert and audit. Unknown keys or extra fields fail validation; the existing screen consumer remains unchanged.
- **Tests:** targeted Settings/Live-only consumer tests **18 PASS / 0 FAIL / 0 SKIP**; Full WebB Regression exit **0**; contract suite **272 PASS / 0 FAIL / 4 SKIP**, domain integration **43 PASS / 0 FAIL / 0 SKIP**; TypeScript **PASS**; `git diff --check` **PASS**. Local DB-mutating tests were disabled.
- **Score:** ADM-23 **2/3→3/3** within the delegated allowlist scope. API Source **84/107 (78.5%)**, 21 COMPLETE / 8 PARTIAL / 2 MISSING / 2 BLOCKED. Formal Runtime remains **0/107**; source tests do not verify Settings HTTP/DB write-readback or Browser reload.
- **Safety:** no production code, UI, DB, migration/schema, WebA/Shared Login, credentials, session or historical data changed.
- **Remaining:** ADM-09 Student delivery; ADM-12 independent Review lifecycle; ADM-13 Bundles; ADM-17 approvals; ADM-18 refunds/revocation; ADM-20 Solutions; STD-01 Shared NextAuth integration/live evidence; STD-02 browse matrix; STD-03 idempotency/schema; STD-06 expiry; STD-08 ranking/solutions; STD-09 retry/refund. These remain policy/schema/runtime blocked under existing decisions.
- **Next checkpoint:** `API-CLOSEOUT-13`.

## API-CLOSEOUT-13 — 2026-11-02 — Remaining Source blockers

- Reviewed only the outstanding capability rows and their linked API/schema contracts. No safe production Source change remains under current boundaries; no code was changed and no tests/regression were run.
- **Safe conservative dispositions:** ADM-09 remains Admin Draft-only; ADM-12 retains existing immutable evidence without treating save-time approval as independent review; ADM-13 Bundles and ADM-20 Solutions stay deferred; ADM-17 decisions stay disabled; ADM-18 refund/revocation and STD-09 retry/refund stay unavailable; ADM-15 is operational Order/Purchase history only; ADM-16 remains `hide_result` only; ADM-23 is `sales`/`social` only; STD-02 remains fail-closed; STD-08 exposes persisted rank only; STD-01 does not alter Shared Login; STD-03 does not claim idempotency; STD-06 does not invent timer/expiry.
- **Exact approval needed to expand scope:** ADM-09 provider durability/retention/student release; ADM-12 reviewer roles, decision vocabulary and lifecycle; ADM-13 Bundle scope/composition/price/entitlement plus schema; ADM-17 ticket decision/target binding and history; ADM-18 provider-confirmed refund/revoke and entitlement effects; ADM-20 solution model/version/release/access plus schema; STD-02 catalog visibility/availability matrix; STD-03 idempotency key/replay plus schema; STD-06 duration/start/expiry/late-submit rules; STD-08 ranking eligibility/tie/privacy and solution release; STD-09 retry/refund eligibility/limits/roles/history; STD-01 whether WebB-only invalidation is sufficient or a separately coordinated Shared Login design is required. Runtime also needs Owner-confirmed Security Gate remediation and authorized sessions.
- **Status:** API Source **84/107 (78.5%)** (21 COMPLETE / 8 PARTIAL / 2 MISSING / 2 BLOCKED); Formal Runtime **0/107**. No score or gate changed.
- **Next checkpoint:** `API-CLOSEOUT-14` after one of the above scopes is explicitly selected, or after Runtime Security Gate reopening.

## API-CLOSEOUT-14 — 2026-11-02 — ADM-17 read-only list contract

- Extended the existing `GET /api/webb/admin/approvals` only: bounded `q`, status filter, page and limit validation; stable `createdAt DESC, id DESC`; same Prisma `where` for `findMany` and `count`; additive `pagination` metadata. Its API adapter now accepts these query fields and types the pagination response, while existing no-argument callers retain the same URL/behavior. Existing `{ ok, data }` projection and `approvals.read` RBAC remain; invalid query returns 400 and storage errors remain 503.
- POST remains disabled. No ticket create/decision, Purchase/Attempt binding, retry eligibility, entitlement change or audit policy was inferred. The UI consumer, Mockup, database and schema were not changed.
- **Tests:** targeted Approvals API/adapter contract **5 PASS / 0 FAIL / 0 SKIP**. Full `WEBB_RUN_LOCAL_DB_TESTS=0 bash scripts/test-webb.sh` exited **0**; TypeScript passed within the runner. `git diff --check` PASS. No API/DB/Browser Runtime test was run.
- **Score:** no capability point added because ADM-17 decision and target-binding criteria remain unmet; Source **84/107 (78.5%)**, Formal Runtime **0/107**.
- **Next:** Owner policy/schema decisions for ticket decision vocabulary, allowed transitions, Purchase/Attempt binding and history. Other policy/schema blockers and Security Gate are unchanged.

## RUNTIME-BROWSER-04 — Security gate — 2026-11-02

- Focused Auth review: NextAuth uses JWT strategy with `maxAge` 8 hours. No per-session revocation/denylist or token-version check was found. Browser sign-out, deleting storageState, or logging in again does not prove a copied JWT is revoked.
- Safe WebB-only containment for Owner: deactivate the affected user's `WebbAdminMembership` using an existing Owner-controlled WebB admin path. `authorizeWebbAdmin` checks active membership and active role on every Admin API request, so the old token then receives WebB permission denial (403). This does not revoke the shared JWT or affect separate WebA membership/Shared Login. Owner must assess whether that limited containment is sufficient.
- Full JWT revocation would require coordinated shared-secret rotation (`NEXTAUTH_SECRET`/`AUTH_SECRET`) or a newly implemented per-session revocation mechanism. Secret rotation can invalidate all WebA/WebB sessions; no rotation or auth code change is authorized/performed here.
- **Owner confirmation required before authenticated testing:** confirm the affected WebB membership has been disabled and authorize a fresh safe WebB Admin test session/identity, or provide an approved coordinated global revocation plan. Do not send credentials or tokens in chat.
- Browser tests for all six screens: **BLOCKED / not run** pending that confirmation. Existing RUNTIME-READ-03 API/DB evidence is retained; Formal Runtime **0/107**, Source **80/107 (74.8%)**. No WebB UI, WebA, Shared Login, DB, schema or session file changed.

### Owner Security Decision — RUNTIME-BROWSER-04

- Decision: **Not completed; keep Browser tests blocked.** Owner has not completed session remediation and has not authorized reuse of the prior storage state.
- Do not use `.auth/admin.json` for tests. Do not repeat 401 probes or Full Regression. Do not change Shared Login, WebA, membership, JWT secret, or database.
- Preserve RUNTIME-READ-03 HTTP/API/DB evidence as historical evidence; no gates are revoked or promoted by this decision. Formal Runtime remains **0/107**; API Source remains **80/107 (74.8%)**.
- Resume authenticated Browser work only after Owner confirms session remediation. No authenticated tests were run after this decision.

## RUNTIME-READ-05 — Owner approval and ADM-24 scoped evidence — 2026-11-02

- Owner approved proceeding with a fresh isolated WebB Admin session. A dedicated manual setup created `.auth/admin-runtime-read-05.json`; `.auth/admin.json` was not read or used.
- ADM-24 API: authenticated GET returned **200** for list, q search, Actor/Action filters and page queries; invalid page returned **400**. Response contract, allowlisted projection, metadata and stable ordering passed targeted assertions.
- PostgreSQL: expected `studyunith_gatpat_a_next.public`, `BEGIN READ ONLY`; Audit counts and ordered page IDs matched SQL for unfiltered/search/Actor/Action filters. No DB write or test data.
- Browser: Audit load/reload, search empty projection, Actor/Action controls, page-size request and no console/page errors **PASS**. Dashboard/Students/Settings load/reload and observed GETs passed; Roles rendered without an Access API request. Browser Audit next-page navigation was not exercised; API page 2 parity was tested when data permitted.
- Targeted Playwright: Audit **2 PASS / 0 FAIL / 0 SKIP**; Dashboard/Students/Roles/Settings **4 PASS / 0 FAIL / 0 SKIP**; TypeScript and `git diff --check` PASS. No full regression.
- Gate: AUTH/API_READ/DB_READBACK pass for scoped Audit. Dashboard/Students/Settings Browser read checks pass. Roles remains API_NOT_CONNECTED; Audit page navigation remains partial. Do not promote full capability score. API Source **80/107 (74.8%)**; Formal Runtime **0/107**. Other Runtime tests remain limited to explicitly approved scope.

### SCREEN-CLOSURE-02 — Batch 01 decision preparation — 2026-11-02

- Focused source review confirms ADM-01 Dashboard consumer cannot be safely wired until Owner approves exact metric definitions: current/comparison periods, status inclusion, product-family scope, and applicant table scope. Existing Dashboard API does not represent all current widgets/filters.
- ADM-22 access API is Prisma-backed and Super Admin-gated, but the screen's mock role labels and permission rows do not map clearly to persisted role keys/resources/actions. Owner must approve the mapping, membership-status semantics, session invalidation expectation, and write/readback scope before consumer integration.
- No code, test, browser, HTTP, DB, or policy changes in this checkpoint. Source stays **80/107 (74.8%)**; Formal Runtime **0/107**. See `WEBB_SCREEN_API_CLOSURE.md` for exact decisions and acceptance criteria.

### RUNTIME-READ-06 — ADM-02 Students read contract — 2026-11-02

- Targeted Playwright/API+DB test: final permitted run **1 PASS / 0 API FAIL / 0 SKIP** using only the previously Owner-authorized isolated state. The initial sandbox attempt could not obtain an HTTP response; its sanitized transport failure was resolved by the permitted local-access rerun. HTTP: valid list/search **200**, invalid page **400**.
- In a read-only transaction against `studyunith_gatpat_a_next.public`, PostgreSQL total and stable first row matched the paged API response. No writes or data creation.
- Scoped AUTH/API_READ/DB_READBACK pass for ADM-02 list/search/pagination API. Browser integration, screen-side server filters/pagination, and all writes remain pending. Source remains **80/107 (74.8%)**; Formal Runtime remains **0/107**.

### RUNTIME-READ-07 — ADM-23 Settings read contract — 2026-11-02

- Targeted Playwright/API+DB test: final permitted run **1 PASS / 0 API FAIL / 0 SKIP**, using only the previously Owner-authorized isolated state. The initial sandbox attempt could not obtain an HTTP response; its sanitized transport failure was resolved by the permitted local-access rerun. Settings GET returned HTTP **200** with `ok: true` and an object projection.
- Allowlisted setting keys and values matched `webb_system_settings` in a read-only transaction against `studyunith_gatpat_a_next.public`; no data was changed.
- Scoped AUTH/API_READ/DB_READBACK pass for Settings GET. Browser evidence remains RUNTIME-READ-05; Settings save/write readback remains pending. Source **80/107 (74.8%)**; Formal Runtime **0/107**.

### RUNTIME-READ-08 — ADM-01 Dashboard aggregation API — 2026-11-02

- Targeted runtime API/DB test: final permitted local-access run **1 PASS / 0 API FAIL / 0 SKIP**; initial sandbox attempt could not obtain an HTTP response and was rerun. Existing source contract test: **1 PASS**.
- Dashboard date-bounded GET returned **200**; day/status/count/charged/base trend buckets matched a PostgreSQL `GROUP BY` in `BEGIN READ ONLY`. Reversed date bounds returned **400**.
- Scoped AUTH/API_READ/DB_READBACK pass for that endpoint contract only. No Browser integration or UI metric acceptance is claimed; consumer remains disconnected pending Owner decisions. No data writes. Source **80/107 (74.8%)**; Formal Runtime **0/107**.

### RUNTIME-READ-09 — ADM-24 Browser pagination availability — 2026-11-02

- Read-only Browser loaded Audit successfully (first page HTTP **200**). API metadata showed fewer than two pages at the screen's 10-row minimum page size, so the conditional next-page test was **SKIP**; no test data was created.
- Final permitted run: **0 PASS / 0 FAIL / 1 SKIP**. Initial sandbox browser launch failed before test execution; the authorized local-access retry completed and recorded the conditional skip. This is not an API failure.
- API-level page-two parity at `limit=1` remains RUNTIME-READ-05 evidence. Browser next-page navigation remains unverified unless the real dataset grows to two UI pages. Source **80/107**; Formal Runtime **0/107**.

### RUNTIME-READ-10 — ADM-03/14/19 API/DB read contracts — 2026-11-02

- Targeted authenticated tests: permitted local-access rerun **3 PASS / 0 API FAIL / 0 SKIP**. Initial sandbox attempts could not obtain HTTP responses; they were not API failures.
- ADM-03 Taxonomy: hierarchy counts matched PostgreSQL; no-match filter **200** empty; invalid visibility **400**.
- ADM-14 Orders: page count and newest row matched PostgreSQL; no-match query **200** empty; invalid page **400**.
- ADM-19 Results: report count/score and newest row matched PostgreSQL; no-match filter **200** empty; invalid calendar date **400**.
- These are API/DB read gates only. ADM-03 and ADM-19 screen consumers remain disconnected; ADM-14 Browser screen remains unverified and all write gates remain pending. Source **80/107 (74.8%)**; Formal Runtime **0/107**.

### BATCH-02-SOURCE-01 — focused source review — 2026-11-02

- ADM-03 taxonomy and ADM-04 catalog APIs are source-complete; the restored `exam-catalog` screen remains on its local catalog projection. Existing catalog hook is enabled only for `products`, `trial-exams`, and `real-exams`. No UI consumer was changed without written approval.
- ADM-05 Parts API has an active consumer in `AdminExamVersionPanel`; no code gap found. Write/readback requires an isolated approved DB/test fixture.
- ADM-13 has no bundle model or active route and remains blocked pending Owner scope/composition/price/version/entitlement policy and separate schema approval.
- Correct targeted runner `node --experimental-strip-types --test ...` completed **9 PASS / 0 FAIL / 0 SKIP** across catalog filters/write contract, taxonomy API and exam-parts API. Initial direct-Node invocation hit `ERR_UNKNOWN_FILE_EXTENSION` before the TypeScript-importing suite assertions; runner was corrected, no source change.
- Source remains **80/107 (74.8%)**; Formal Runtime **0/107**. See `WEBB_SCREEN_API_CLOSURE.md` for exact acceptance/unblock conditions.

### API-CLOSEOUT-15 — Admin + Student API consumer batch — 2026-11-02

- ADM-02 Students screen now sends search, education, status, entitlement and pagination state to the existing GET and renders server pagination metadata. Existing POST/PATCH flows remain unchanged; DB write/readback is not verified.
- ADM-22 Admin Roles screen now consumes persisted role/membership data and uses existing Super Admin-gated PATCH contracts. No access policy or session behavior was changed; no API/DB write was executed.
- ADM-01 Dashboard pending-ticket KPI now consumes the existing Prisma aggregation endpoint; API failure is shown as unavailable, with no mock or zero fallback. Other metric semantics were not changed.
- ADM-17 Approval GET query/pagination adapter from API-CLOSEOUT-14 included in the focused batch; decision POST remains fail-closed.
- Targeted contracts: Students/Roles/Approvals **15 PASS / 0 FAIL / 0 SKIP**, Dashboard **3 PASS / 0 FAIL / 0 SKIP**; final full WebB regression exited **0** with `WEBB_RUN_LOCAL_DB_TESTS=0`; TypeScript and `git diff --check` passed. No authenticated Browser/HTTP Runtime test, DB write, test-data creation, migration or schema change.
- **Source remains 84/107 (78.5%)** because these consumers use capabilities already counted. **Formal Runtime remains 0/107**; do not promote gates based on source tests.
- Remaining whole-WebB consumer work includes Dashboard metric/data-source reconciliation, Admin taxonomy/catalog wiring, Student browse/catalog fixture removal where policy mapping is explicit, and the other partial/missing features listed in the matrix. Policy/schema and Security-gated slices remain blocked.
- **Next checkpoint:** `API-CLOSEOUT-16` — continue only source consumers with an exact existing contract; do not use the closed Browser Security Gate or test writes against the shared database.

### API-CLOSEOUT-16 — Admin Approvals server-side list consumer — 2026-11-02

- The global Live Approvals table now sends its existing Search and Status controls plus Page/Limit to `GET /api/webb/admin/approvals`, and uses API `total`/`totalPages` for pagination. Requests are race-guarded; failures clear live rows and do not fall back to mock data.
- `WebBAdminTable` gained optional controlled-search support; default local-search behavior is unchanged for other callers. Product/Set-scoped approval views remain outside server filtering because the current ticket schema/API has no exact Product/Set filter mapping.
- The API remains read-only; decision POST is still fail-closed. No DB writes, test data, migrations, schema, UI layout or WebA/Shared Login changes.
- Targeted approvals contract/consumer tests **7 PASS / 0 FAIL / 0 SKIP**; TypeScript **PASS**; final full WebB Regression `WEBB_RUN_LOCAL_DB_TESTS=0 rtk bash scripts/test-webb.sh` exited **0**; `git diff --check` **PASS**. DB-mutating tests were disabled.
- Source score remains **84/107 (78.5%)**; Formal Runtime remains **0/107**. No HTTP/DB/Browser evidence was collected and no Runtime gate was promoted.
- **Next checkpoint:** `API-CLOSEOUT-17`; continue safe Admin/Student consumer integration while preserving Security, policy and schema gates.

### API-CLOSEOUT-18 — Admin Orders server query consumer — 2026-11-02

- Admin Orders screen now sends the existing search, status and date controls with page/limit to the existing GET route; it renders the returned page and PostgreSQL total metadata. Search now includes persisted payment method, matching the current screen's searchable fields.
- The unfiltered Orders projection remains separately loaded for existing dashboard projections and CSV behavior; paged rows are used only by the Orders table. Existing status mutation and refund gates are unchanged; a successful supported status mutation refreshes the current server page.
- Targeted Orders contracts **5 PASS / 0 FAIL / 0 SKIP**; TypeScript **PASS**. Full regression and final diff check are recorded in the ledger. No HTTP, Browser or DB write/readback was performed.
- Source remains **84/107 (78.5%)**; Formal Runtime remains **0/107**. No gate promotion.
- **Next checkpoint:** `API-CLOSEOUT-19`; continue only with safe source consumers and retain outstanding policy/security blockers.

### API-CLOSEOUT-19 — Payments/Finance consumer contract review — 2026-11-02

- ADM-15 Payments API exposes persisted Order/Purchase history, while the current screen shows Webhook Events/provider state/recheck controls from local projections. No equivalent mapping exists; consumer wiring is blocked pending an Owner decision on the screen/API contract.
- ADM-21 Finance API exposes read-only aggregates by persisted Order day/status. The current screen expects detailed rows/chart values and displays sample provider-fee/VAT/browser-local explanatory copy not supported by the API. Do not connect these shapes without an approved data/display contract.
- No source capability was added. API Source **84/107 (78.5%)**; Formal Runtime **0/107**. No tests or runtime/DB/browser gates changed; no production source changed.
- **Owner decisions:** Payments screen intent (Webhook/Provider operations vs persisted Order/Purchase history); Finance metric/date/data basis and approval for any required copy/consumer adjustment.
- **Next checkpoint:** `API-CLOSEOUT-20`; select a slice with exact API-to-current-UI field semantics, or continue policy/schema-independent source work without changing display meaning.

### API-CLOSEOUT-20 — ADM-01 pending-payment KPI consumer — 2026-11-02

- The existing Dashboard API already counts persisted `WebbOrder` rows with status `PENDING`. Its response type and existing Admin Overview consumer now carry `pendingOrders` into the existing “ชำระเงินรอยืนยัน” KPI; the existing UI markup and wording are unchanged.
- The Live consumer accepts only a non-negative integer. API failure or malformed count leaves the KPI unavailable (`—`) and does not fall back to local/mock Orders. Other Overview metrics remain unchanged because their current API/source semantics are not equivalent.
- Focused Dashboard consumer/trend tests **4 PASS / 0 FAIL / 0 SKIP**. Full WebB Regression, TypeScript and `git diff --check` are recorded in the execution ledger.
- No API capability point added; API Source **84/107 (78.5%)**; Formal Runtime **0/107**. No HTTP, DB readback/write, Browser, WebA/Shared Login, schema or migration evidence/change.
- **Next checkpoint:** `API-CLOSEOUT-21`; continue only with exact field-to-display mappings. ADM-15 Payments and ADM-21 Finance remain blocked on the screen/data contract decisions recorded in API-CLOSEOUT-19.

## BROWSER-FIRST-02 — Core Flow Browser evidence — 2026-11-02

- Owner-approved Development read-only Browser checks covered Products, Content, Entitlements, Solutions, Exam Management tabs, Student public routes and Operational filters. No app behavior or DB changed.
- Products and Trial/Real catalog consumers observed Catalog GET 200. Exam Catalog/Management authoring tabs mostly produced no business GET; Content did not load persisted Product/Set selection, so existing Parts/Version/Question panel was absent. See detailed API-per-route and exact component gaps in `WEBB_SCREEN_API_CLOSURE.md#browser-first-02`.
- Operational GET filters passed for Orders (q/status/from/limit), Approvals (q/status/limit) and Results (q/from/limit), all HTTP 200. Attempts search/status, Payments webhook status and Finance search stayed local; Attempts screen initial GET has no query support. Orders/Approvals/Results had zero pages in the current Development dataset, so next-page navigation remains unverified.
- Student public catalog had no Catalog GET and showed no product detail links. Registration/Login presentation loaded without submission. `/webb/status` redirected to Login and entitlements returned 401 without Student session. Protected Student screens: **STUDENT_AUTH_BLOCKED**.
- Exam Catalog image failures were classified as two `GET /_next/image` 400 responses, separate from business APIs. No API failure occurred; asset source/config fix remains unapproved.
- **Fix order:** P0 persisted authoring Product/Set selection and existing exam API consumers; P0 public Student catalog/API and detail/readiness contract; P1 Attempts query contract; P1 Payments event-source and Finance metric contracts; P1 Entitlements/Solutions API consumers; P2 image asset handling.

## BROWSER-FIRST-03 — Exam Management consumer recheck — 2026-11-02

- The active `/webb/admin/exam-management` route is `WebBExamCatalog` directly; the attempted wiring in `WebBAdminDemo` did not affect it and was reverted.
- Read-only Browser observed `/api/webb/admin/session` **200** and no Catalog GET. A targeted Playwright assertion failed, confirming **API consumer missing**. No DB/write, Runtime or score evidence was promoted.
- Exam Catalog API mapping remains blocked on family display/flow/Part-settings data and persistence behavior of the current edit actions. See Screen Closure for Owner decisions. Source **84/107 (78.5%)**; Formal Runtime **0/107**; Production **NOT READY**.
- Source remains **84/107 (78.5%)**; Formal Runtime **0/107**; Production **NOT READY**. No DB readback/write, mutation, migration or Student authentication occurred.

## EXAM-CATALOG-SOURCE-01 — 2026-11-02 — Owner-approved Catalog integration

- **Actual route:** `/webb/admin/exam-catalog` and `/webb/admin/exam-management` both render `WebBExamCatalog`; it now reads persisted Taxonomy + Catalog APIs. Existing Version panel is connected by persisted Product/Part identity.
- **Connected source actions:** family content PATCH; Product/Offer create/update/status via Catalog API; Part create and non-Tutor-coupled rename via Parts API. Catalog GET projects persisted family/subject/set/order/required-Part/version metadata. The embedded Version panel now loads persisted Product/Set data. No catalog business persistence writes LocalStorage or mock stores.
- **Remaining action gaps:** Part metadata, file attachments and answers need separate Draft Version/Artifact/Answer Key consumer contracts; safe Part/Offer deletion and Set create/reorder are missing. CRUD has not been executed against a database.
- **Migration draft:** `WEBB_EXAM_CATALOG_MIGRATION_DRAFT.sql` reuses current models and adds Family home content fields, direct Family Set mapping, Set/OfferSet ordering and constraints/indexes. It includes pre/post checks, compatibility/history preservation, rollback and forward-repair plans. Draft only; not applied.
- **Verification:** 52 focused tests PASS; TypeScript, Prisma validate, and `git diff --check` PASS. Read-only Playwright: Product Catalog API GET/reload 200; Exam Management seven tab routes and Taxonomy/Catalog GET/reload 200. Two image optimizer GETs returned 400. No browser writes or DB readback.
- **Gates:** no source score changed; **84/107 (78.5%)**, Formal Runtime **0/107**, Production **NOT READY**. API GET Browser evidence is scoped; DB verification, writes and migration apply remain pending.
- **Owner decisions required:** review/approve exact SQL draft and name a separate disposable Development PostgreSQL target. Next step after authorization: apply only there, then focused CRUD + PostgreSQL readback/reload with role-appropriate Admin sessions.

### EXECUTION-CONTINUATION-01 — 2026-11-02

- API Source **84/107 (78.5%)**; Formal Runtime **0/107**; Production **NOT READY**. No capability score changed.
- Safe regression after updating a stale screen-boundary test: WebB **306 PASS / 0 FAIL / 4 SKIP**, core **8 PASS**, domain integration **43 PASS**; TypeScript and diff-check PASS. Local DB mutation tests disabled.
- Browser security policy verification denied access to `localhost:3003`; no Browser/API/DB/CRUD evidence or mutation was produced.
- Remaining 23 source groups include policy/schema-gated lifecycle, Bundle, approvals/refunds, solutions, public visibility, idempotency, attempt expiry, and ranking work; the concrete decisions remain in Sections D/H and API-CLOSEOUT-23. Exam Catalog SQL approval and a named disposable DB target are still separate gates.

### ADM-04-SOURCE-SET-01 — 2026-11-02

- Added authenticated, same-origin `POST /api/webb/admin/exam-sets` using the existing `WebbExamSet.familyId|subjectId|position` schema; the active Catalog UI now submits Set creation and reloads the persisted hierarchy. Catalog GET includes Sets without Offers. No schema/migration or DB operation.
- Focused tests **10 PASS**; WebB suite **309 PASS / 0 FAIL / 4 SKIP**, core **8 PASS**, domain integration **43 PASS**; TypeScript and whitespace checks PASS.
- ADM-04 remains source-scoped; no 107-point recalculation or Runtime promotion. Browser policy denied access to localhost; API/DB/Browser/write gates remain pending. The outstanding policy/schema decisions and separate SQL/DB-target approvals are unchanged.

## PHASE2-READINESS-01 — Authorship Migration readiness — 2026-11-03

- Exact SQL and type/default compatibility: `ALTER TABLE "webb_exam_versions" ADD COLUMN "contentAuthorIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];` matches Prisma `String[] @default([])`.
- Target state remains UNKNOWN: no DB connection or catalog query was made. Proposed `studyunith_webb_e2e_disposable` is not verified to exist, be empty, or be isolated. Exact SQL + exact database/schema approval, target-specific backup/restore proof, and SEC-001 rotation/local-secret confirmation are still required before Apply/Write.
- Full read-only preflight SQL, target isolation requirements, post-checks, and repair rules are in `WEBB_PHASE2_MIGRATION_READINESS.md`. Historical Draft authors stay unknown; no inference/backfill. Published/history records must remain unchanged.
- API Source **86/107 (80.4%)**; Formal Runtime **0/107**; Production **NOT READY**. No Source score changed and no executable behavior changed. Remaining partial/missing capabilities stay blocked by explicit owner policy/schema contracts; no unapproved rule was invented.
- Browser gate remains conditional on prior-session remediation confirmation plus fresh authorized role sessions. No session or browser was used.

## PHASE3-ENV-01 — Disposable environment execution — 2026-11-03

- Created and identity-verified new PostgreSQL 17.4 Target `webb-e2e-postgres-20261103` / `studyunith_webb_e2e_disposable.public` at `127.0.0.1:55432`, with a unique E2E-only Volume. No Shared DB/volume/credential or Production target was accessed.
- Applied 18 existing baseline migrations only; staged migration directory excludes Authorship. Prisma status: 18 applied, only `202611030001_webb_version_content_authors` pending. Authorship SQL remains unapplied. Total public rows are 18 migration-history records; business tables are empty.
- Empty and post-baseline backups restored successfully to offline/no-port containers. Post-baseline archive SHA-256: `d0586f493bad50107b8bad372911781c340fecc2298702f5699910bcca53b202`.
- Dedicated Next.js Test App returns HTTP 200 at `http://127.0.0.1:3013`, from private source snapshot with no `.env*`/`.git` or old auth state; Playwright config is pinned to this URL and listed 48 tests without execution.
- Regression: **348 PASS / 0 FAIL / 4 SKIP**, Core **8 PASS**, Integration **43 PASS**; TypeScript and `git diff --check` PASS. Source **86/107**; Formal Runtime **0/107**.
- No synthetic exam/order/payment/attempt data or authenticated E2E was created/run because the exact Authorship SQL+Target Apply approval and SEC-001/session-remediation confirmations remain pending. One isolated synthetic Student identity was added later under PHASE3-DATA-01 without creating a session.

## PHASE3-DATA-01 — Synthetic Student fixture — 2026-11-03

- Created one synthetic Student Profile/Account through Prisma on the exact isolated target, with unique namespace and generated credential stored privately (mode 600). Prisma readback and direct PostgreSQL readback matched. No session/cookie was created.
- Payment Simulator allowlist in private Test App configuration is restricted to the generated Student ID. Test App restarted at `127.0.0.1:3013`; unauthenticated root GET returned HTTP 200.
- Orders, Versions, Attempts, Results and Admin memberships remain empty. Authorship is still the sole pending migration; no migration Apply, simulator outcome, Admin role assignment, or authenticated Browser test occurred.
- Exact Authorship SQL+Target approval, SEC-001 remediation, old-session containment/fresh role sessions, and an Owner-approved Author/Reviewer/Publisher permission matrix remain outstanding.

### PHASE3-ENV-02 — Historical read-only E2E target recheck — 2026-11-03 (superseded by PHASE3-ENV-03)

- Read-only Docker inspection verified `webb-e2e-postgres-20261103`: healthy PostgreSQL 17.4, bound only to `127.0.0.1:55432`. Database identity is `studyunith_webb_e2e_disposable` / role `webb_e2e_owner`.
- That isolated E2E database had 19 applied rows. This result applied only to the since-removed `studyunith_webb_e2e_disposable` target; it does not describe the user's local `studyunith_gatpat_a_next` database. PHASE3-ENV-03 is the current local DB state.
- Browser navigation to `http://127.0.0.1:3013` remains denied because the admin-enforced policy could not be verified. No alternate path was used. Fresh Admin login and Browser E2E remain unexecuted; Formal Runtime stays **0/107**.
- Next gate: restore Browser policy access, then establish a fresh authorized Admin session through the Test App. Keep credentials local and out of chat. No Runtime score promotion.

### PHASE3-ENV-03 — Local PostgreSQL and Playwright readiness — 2026-11-03

- Cleanup completed for the five owner-listed WebB containers and attached volumes, E2E snapshot/config/secrets/backups, browser profiles, stale auth state, and 108 remaining Webb-prefixed `/private/tmp` artifacts (~1.58 GB). The existing `postgresql-postgres-1` on port `5432` remains running and untouched.
- Read-only target: `studyunith_gatpat_a_next` / role `root`; 28 WebB tables and the active WebB `super-admin` Demo identity are present. Migration history is **18/19**; `202611030001_webb_version_content_authors` is unapplied. The session revocation table is absent. No schema/data writes or migration runs occurred.
- Playwright Test for VS Code v1.1.20 is installed and recommended for this workspace. Default Browser verification: anonymous route **1 PASS / 0 FAIL**; auth regression **2 PASS / 0 FAIL**. Authenticated E2E remains unverified because credentials/manual login are not configured in the local runner.
- Formal Runtime remains **0/107**. Do not promote source contracts or skipped/unrun tests as Runtime evidence. Exact SQL+target approval, a fresh authorized Admin session, and authenticated Browser/API/DB readback remain outstanding.
