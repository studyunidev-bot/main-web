# STUDYUNITH WebB Master Implementation Plan 0–100%

> **Active execution plan moved:** use [WebB API + Browser Runtime Closeout](แผนหลักปิดงาน.md) as the only active work sequence. This file remains the architecture/acceptance reference; its dated source scores, E2E target, and port-3013 steps are historical and superseded.

**Audit basis:** Source and current Git working tree inspected 2026-11-01 (Asia/Bangkok).  
**Mode:** Master execution plan and index. Execution authorized 2026-11-01; see the [Execution Ledger](../../sdlc/03-development/WEBB_MASTER_EXECUTION_LEDGER.md) for current checkpoints.  
**Current status:** See the single [WebB 0–100% Progress Tracker](../../sdlc/03-development/WEBB_0_TO_100_TRACKER.md); this plan remains the scope/acceptance authority and the Ledger remains historical evidence.  
**Status rule:** Historical checkpoint evidence is reported as historical evidence and is not silently upgraded to a current PASS. The uncommitted working tree is preserved; the source being audited includes modified and untracked files.

> **Owner architecture decision (2026-11-02):** ALL WEBB FEATURES = REAL API + POSTGRESQL; the sole application-runtime mock exception is the Payment Simulator, whose outcomes and audit trail must still persist through real Server APIs/Prisma/PostgreSQL. No LocalStorage/IndexedDB business persistence, Mock fallback, or disabled controls as a substitute for implementation. Preserve Shared Login, WebB table prefix, WebA isolation, legacy history and published-version immutability. See latest implementation checkpoints in the Execution Ledger.
>
> **Execution status (2026-11-02):** CS-00 **PASS**. CS-01 technical fail-closed acceptance **PASS**; Browser evidence pending. CS-02/03/04/05 remain **PARTIAL**. Source includes schema-v2 authoring, versioned scoring/publication validation, artifact binding, checkout/payment simulator, selected student/admin projections and settings/audit APIs; see the latest Ledger checkpoint for exact source-vs-runtime status. Candidate migrations 009/010/011 are prepared and unapplied. PostgreSQL is running in local Docker and mapped to `localhost:5432`; escalated read-only Prisma/SQL access succeeds, while sandbox-local P1001 is due to network isolation. Authenticated Browser/API DB readback is still pending. CS-07 approved-real-content remains BLOCKED.

> **Latest execution reconciliation (2026-11-02):** The 47/100 score below is the **Historical Baseline from 2026-11-01**, not a current score. Current Assessed Completion is **not recalculated**; do not carry forward or increase any score without fresh evidence. The 28/100 Live-data and 19/100 Production-readiness figures are also dated historical indicators only. Current environment diagnosis: PostgreSQL is running in local Docker and mapped to `localhost:5432`; P1001 occurs from the sandbox network boundary, while escalated read-only Prisma/SQL access succeeds against `studyunith_gatpat_a_next` (PostgreSQL 17.4). Migrations 001–008 are applied; 009/010/011 are pending. This confirms connectivity/status only, not authorized API persistence or Browser Save/Reload. WebB Admin business tables have zero rows except one role and one membership. Mock Mode/Dual Runtime is retired from the application; retain test fixtures only for automated tests. The Payment Simulator is the sole approved runtime simulation and still writes through real API/PostgreSQL. Settings and Audit are **Source/API Implemented**, not runtime-persisted PASS, until authorized DB readback is captured.

> **Owner execution amendment (2026-11-03):** Finish WebB against the 107-capability acceptance scope using the Owner-prepared PostgreSQL Container; do not create another Container or Volume. Continue Source/API/Consumer/Test work from `WEBB_SCREEN_API_CLOSURE.md` immediately. Keep the Development App's `DATABASE_URL` and `studyunith_gatpat_a_next` unchanged. Browser E2E writes will use a disposable logical database and least-privilege role inside the existing PostgreSQL Container after one exact Owner approval for the target and migrations. Cut over only the dedicated Test App on port 3013. Run Admin authoring/review/publish, Student purchase/payment/exam/results, and Admin operational flows through the existing UI with real API/Prisma/PostgreSQL; fix narrow failures and rerun. Preserve UI, WebA, Shared Login, Production and historical data. SEC-001 remains a separate Shared Development incident and does not gate verified isolated E2E. Cleanup requires a later explicit Owner instruction. Current Source is **89/107 (83.2%)** after ADM-12 lifecycle closure and ADM-13 Bundle read/composition APIs; Formal Runtime remains **0/107**.

## A. Executive Summary

WebB source includes shared-login integration, WebB membership/permissions, catalog and Exam Version APIs, dynamic Part/Version-Part persistence, PDF artifact upload, checkout/payment simulation, entitlement, attempt/scoring/result APIs, and selected Admin projections. Source presence is not runtime persistence evidence. The latest read-only database check found no catalog/content business rows; authenticated API and Browser Save/Reload readback have not been captured. The application runtime has no Mock mode; fixtures are for automated tests only, with Payment Simulator as the sole runtime simulation.

**Historical baseline only (2026-11-01): 47/100.** This score is retained to explain the original audit; it is not the current completion score. Current Assessed Completion is **NOT REASSESSED**. Three separate readiness views are:

| Measure | Current assessment | Meaning |
|---|---:|---|
| Technical implementation | **Not recalculated** | Reassess only after current source and relevant runtime evidence; no score increase is inferred from source presence or unit tests. |
| Live data verification | **Not established for this checkpoint** | Database connectivity/status was confirmed through escalated read-only access; authenticated API writes/readback and Browser Save/Reload have not been verified. |
| Production readiness | **NOT READY; not rescored** | Approved content, durable production storage, complete flows, backup/restore and operational gates remain outstanding. |

Do not average these measures into one readiness claim. The CS2 Live Content Publication gate is **BLOCKED BY EXTERNAL DATA / APPROVAL**. It must not block independent safe technical work such as the missing authoring APIs, adapters, regression tests, migration review, and empty-state behavior. The Development database content inventory reported zero Product, Offer, Set, Version, Question, key, scoring, and review records at the latest documented check; candidate repository PDFs and fixtures do not constitute approval or a valid import package.

The target architecture remains one Next.js project and one PostgreSQL database, shared identity/login, WebB-only `webb_` data and RBAC, immutable published versions, no Mock application runtime or Live-to-Mock fallback, preservation of WebA and legacy history, and no destructive cascade deletion. The Payment Simulator is the sole runtime exception. Latest read-only access confirmed migration history through 008 in `studyunith_gatpat_a_next`, with 009/010/011 pending. Backup/restore evidence is absent; each migration remains gated by SQL review, target confirmation, backup/restore verification, and explicit per-migration approval.

## B. Actual Current State

### Evidence discipline and working tree

The initial Git status showed many modified tracked files and untracked WebB source, API, migration, scripts, and audit documents. This is an active, dirty working tree and is not assumed to be one coherent committed release. This audit did not reset, clean, restore, stage, or overwrite it. Source is treated as the current tree; documented checkpoints are used only as dated evidence with their stated limitations. A future execution agent must inspect the tree and this plan before acting, and must not redo work that is already present.

The required current documents were read: `AGENTS.md` and its RTK/graphify instructions; `WEBB_ARCHITECTURE_AUDIT.md`; `WEBB_FEATURE_PARITY_AUDIT.md`; `WEBB_ROUTE_AUDIT.md`; `WEBB_VERSION_BINDING_AUDIT.md`; `WEBB_CS2_BROWSER_RUNTIME_EVIDENCE.md`; and `2026-11-01-webb-phase-2e-version-binding.md`. Reports contain older statements superseded by later sections. Where they conflict, the dated latest checkpoint plus current source wins. In particular, the handoff document's “no live API/Prisma” summary is older than later 2E checkpoints and current route handlers.

### Status inventory

| Domain | Status | Current-source finding and evidence boundary |
|---|---|---|
| Shared Authentication / WebB authorization | **IMPLEMENTED + VERIFIED (scoped)** | Shared NextAuth identity, WebB-only membership/role lookup, server permission helper, student session APIs, same-origin checks exist. Latest recorded Browser/API gate logged authenticated WebB Admin session/catalog success and unauthenticated 401. Full route/action matrix and production operations remain unverified. See [permissions.ts](../../../src/server/webb/permissions.ts#L10), [student-auth.ts](../../../src/server/webb/student-auth.ts#L60), [CS2 evidence](../../sdlc/03-development/WEBB_CS2_BROWSER_RUNTIME_EVIDENCE.md#L36). |
| Admin dashboard, roles, orders/payments, students, attempts, approvals, solutions, finance, audit | **PARTIAL** | Screen modules and mock projections exist. Some current active API routes remain 503 (approvals, attempts, students, Admin order PATCH); appearance of a screen or `.prototype.ts` does not count as live functionality. [approvals route](../../../src/app/api/webb/admin/approvals/route.ts#L1), [attempts route](../../../src/app/api/webb/admin/attempts/route.ts#L1), [students route](../../../src/app/api/webb/admin/students/route.ts#L1), [orders route](../../../src/app/api/webb/admin/orders/route.ts#L1). |
| Product / Offer / Exam Set catalog | **IMPLEMENTED + VERIFIED (API subset); PARTIAL (full parity)** | Active Admin catalog GET/POST/PATCH and catalog service exist; Admin UI has a live catalog hook. Offer policy/readiness is centralized in `evaluateOfferReadiness`. Browser checks in prior phases verified mock CRUD/sale state, and recorded live API checks were scoped; full Admin catalog Browser CRUD and every Student offer combination are not proven. [catalog API](../../../src/app/api/webb/admin/catalog/route.ts#L81), [readiness](../../../src/components/webb/student/catalog-readiness.ts#L46), [feature parity](../../sdlc/03-development/WEBB_FEATURE_PARITY_AUDIT.md#L64). |
| Dynamic Parts and Version Part snapshots (D1/D2) | **IMPLEMENTED + VERIFIED (API/schema/rollback evidence); PARTIAL (full Browser parity)** | Dynamic set Parts CRUD/reorder and immutable Version Part snapshots exist; migration 008 and DB rollback/readback are recorded. D1 binding safety and Mock Browser safety are recorded PASS. Current Live Browser on the updated content screen was not tested. [parts API](../../../src/app/api/webb/admin/exam-sets/%5Bid%5D/parts/route.ts#L1), [schema](../../../prisma/schema.prisma#L628), [checkpoint](../../sdlc/03-development/WEBB_CS2_BROWSER_RUNTIME_EVIDENCE.md#L120). |
| Dynamic Question authoring / structured import | **PARTIAL / NOT IMPLEMENTED for Live** | Question schema and mock authoring contracts exist, but the latest checkpoint explicitly says Live Question API, import/preview/error report, and authoring persistence are outstanding. Do not infer completion from test fixtures or JSON `content`. |
| PDF upload, SHA-256, artifact references | **IMPLEMENTED + VERIFIED (technical scoped); PARTIAL (durable production operation)** | D1 validates selected Product/Set/Draft Version/Part before upload; Mock Browser readback/reload/hash passed with a real repository PDF. Active artifact API and storage adapter exist. Latest live content has no approved mapping and no live artifact readback/publication. Development artifact storage is not by itself production object storage. [binding evidence](../../sdlc/03-development/WEBB_CS2_BROWSER_RUNTIME_EVIDENCE.md#L103), [artifact API](../../../src/app/api/webb/admin/exam-artifacts/route.ts#L1), [storage](../../../src/server/webb/artifact-storage.ts#L60). |
| Answer Keys / Scoring / TGAT3 | **PARTIAL** | Version-scoped persistence fields, scoring engine and publication checks exist; Live authoring APIs and verified approved key/rubric data are missing. Mock authoring and historical scoring test evidence do not certify Live content. [scoring service](../../../src/server/webb/versioned-scoring.ts#L1), [publish route](../../../src/app/api/webb/admin/exam-versions/%5Bid%5D/publish/route.ts#L50). |
| Draft / Review / Publish / Revision / immutable versions | **IMPLEMENTED + VERIFIED (Mock Browser and scoped Live API gates); PARTIAL overall** | Contract, manifest hash, draft persistence, revision ancestry, publish validation and DB guards exist. The CS2 three-flow Browser PASS is Mock only; live Draft/Review/Publish against real approved content remains blocked/not tested. [version contract](../../../src/components/webb/student/exam-version-contract.ts#L137), [version API](../../../src/app/api/webb/admin/exam-versions/route.ts#L116), [latest CS2 disposition](../../sdlc/03-development/WEBB_CS2_BROWSER_RUNTIME_EVIDENCE.md#L120). |
| Student registration/login/session | **IMPLEMENTED + VERIFIED (scoped)** | WebB student account and cookie/session APIs are present; targeted Browser/API evidence is documented. Full shared-auth parity, account recovery and production session operations are separate requirements. [student account schema](../../../prisma/schema.prisma#L743), [student register](../../../src/app/api/webb/auth/student/register/route.ts#L20). |
| Checkout / payment states / Entitlement | **IMPLEMENTED + VERIFIED (API contract and selected rollback/API evidence); PARTIAL (UI journey)** | Checkout, server price/readiness recheck, four-state development payment simulator and entitlement creation/read exist. The historical script has mock-payment 4/4; it is not a Live end-to-end checkout proof. Payment is a simulator and production gateway integration is absent. [orders route](../../../src/app/api/webb/orders/route.ts#L1), [payment route](../../../src/app/api/webb/orders/%5Bid%5D/pay/route.ts#L11), [entitlements](../../../src/app/api/webb/exam/entitlements/route.ts#L1). |
| Student exam runtime / submit / scoring / result | **PARTIAL** | Live APIs exist for attempt start, submission transaction, scoring snapshots and student result read. Student runtime UI still includes mock/local state and has not been verified end-to-end against a populated Live Version. [attempt start](../../../src/app/api/webb/exam/attempts/route.ts#L12), [submit](../../../src/app/api/webb/exam/attempts/%5Bid%5D/submit/route.ts#L14), [results](../../../src/app/api/webb/student/results/route.ts#L1). |
| Retry / Refund / solutions and visibility | **PARTIAL (Mock/business rules); NOT IMPLEMENTED in complete Live lifecycle** | Mock retry/refund/solution features exist. Active approval route and relevant Admin operations remain unavailable; there is no complete Live Student→Admin→Student retry cycle or refund-and-revoke flow with history proof. |
| Legacy history / non-destructive deletion | **PARTIAL** | Version-binding fields and `LEGACY_UNKNOWN` status preserve unknown old bindings; current Webb orders, purchases, attempts and results mostly use Restrict relations. No source-level `onDelete: Cascade` appears on current Webb history relations in the inspected models. Migration reconciliation, legacy readback and retention/anonymization policy still need verification. [schema purchase/attempt/result](../../../prisma/schema.prisma#L801), [version audit](../../sdlc/03-development/WEBB_VERSION_BINDING_AUDIT.md#L68). |
| Routing / deep links / reload | **IMPLEMENTED + VERIFIED (selected route contexts); PARTIAL overall** | Route inventory and Phase 2A/2B scoped checks exist. Every role × route, all aliases and full reload behavior have not been freshly run. [route audit](../../sdlc/03-development/WEBB_ROUTE_AUDIT.md#L7). |
| Persistence/repository boundary and Live no-fallback | **PARTIAL** | Several APIs and adapters exist; Live Admin exam-content hook now fails closed/empty and avoids Mock content. Many Student/Admin screens still source mock storage; API clients also contain nullable mock fallback helpers for some domains. [admin content hook](../../../src/components/webb/admin/useAdminExamContent.ts#L45), [API client](../../../src/components/webb/admin/webb-admin-api.ts#L68), [mock hook](../../../src/components/webb/admin/useAdminMockData.ts#L79). |
| Prisma and migration history | **IMPLEMENTED + VERIFIED (migration work through 008 per dated checkpoint); PARTIAL (current target state not rechecked)** | Eight additive WebB migration directories are present. The plan/evidence says migration 008 was applied to isolated Development DB; no DB connection/status was checked in this audit. No migration beyond 008 is identified as required before the API/authoring scope is closed; later gaps may justify additive migrations after contract review. [migration list](../../../prisma/migrations/202611010008_webb_dynamic_exam_parts/migration.sql#L1), [schema WebB models](../../../prisma/schema.prisma#L458). |
| Automated tests / Browser / production checks | **PARTIAL** | Many focused tests exist and dated test runs include passes, but this audit did not rerun anything. Current broad flows, full Live Browser journeys, DB readback, production build and WebA regression are incomplete. `tests/webb/` enumerates current tests; presence alone is not a pass. |

### Phase and checkpoint consolidation

| Existing workstream | Consolidated status | Plan treatment |
|---|---|---|
| Phase 2A business rules/routes | **IMPLEMENTED + VERIFIED (selected)** | Preserve. Reuse centralized readiness and route context; only fix demonstrable gaps surfaced by execution. |
| Phase 2B Mock Browser/runtime and payment 4 states | **IMPLEMENTED + VERIFIED (historical scoped)** | Keep as Mock evidence; do not rerun unrelated flows absent changed behavior. Never substitute for Live PASS. |
| Phase 2C catalog parity batches | **PARTIAL** | Preserve existing CRUD/readiness work; close unverified role/action/status combinations in parity gates. |
| Phase 2D version-binding audit | **IMPLEMENTED (design/source audit)** | Retain legacy-unknown and immutable snapshot requirements; do not reimplement. |
| Phase 2E | **PARTIAL / technical base implemented** | Version contract, history schema, APIs and pins exist. Historical plan's original “CS2 passed/start CS3” checkpoint was superseded by later evidence that Live content is empty and CS2 stays blocked. |
| CS1 / CS2 / CS3+ | **CS1 foundation mostly implemented; CS2 Live content blocked; CS3 not fully complete** | Proceed with independent technical work. Do not call CS2 Live complete or gate all technical work on it. |
| Dynamic D1 | **COMPLETE technical gate (Mock Browser + tests)** | No reimplementation. Live mapped-set operational verification remains within final D5 gate, not a reason to redo D1. |
| Dynamic D2 | **PARTIAL** | Dynamic Part contract, Prisma model/API and persistence exist; Live Questions/Key/Scoring/Review and authoring UI persistence are remaining. |
| Dynamic D3/D4/D5 | **NOT COMPLETE** | Use consolidated Change Sets CS-02 through CS-06 below. |
| Phase 3 API/PostgreSQL | **PARTIAL and underway in source** | Continue from existing endpoints and migrations. Avoid “start Phase 3 from zero.” |

## C. Architecture & Database Boundary

Keep the project boundary as follows:

```text
Next.js project (shared WebA + WebB)
├─ Existing shared User / NextAuth login, unchanged for WebA
├─ WebB route, component, service and API namespaces
├─ WebB RBAC: webb_admin_roles / webb_admin_memberships
└─ Shared PostgreSQL database
   ├─ Existing WebA tables and behavior: owned by WebA, unchanged
   └─ WebB business/data tables: `webb_` prefix; additive changes only
```

`User` is shared for staff identity/review attribution. Student account persistence is separate in `webb_student_accounts`/`webb_student_profiles`; it must not grant WebA membership. WebB permissions are checked server-side by `authorizeWebbAdmin`; client role visibility remains presentation only. Preserve this boundary and explicitly test WebA sign-in, navigation, permissions and existing Prisma models when changing shared auth/layout code.

### Current WebB data graph

Source models include WebB Admin role/membership; Product, Offer, OfferSet, ExamSet; ExamPart, ExamVersion, VersionPart, Question, Artifact, AnswerKeyRevision, ScoringRevision, ReviewRecord; StudentProfile/Account; Order/OrderItem; Purchase; Attempt; ExamResult; and Ticket. The intended domain is `Product/Offer → ExamSet → ExamVersion → immutable VersionParts → Questions and/or Artifacts → AnswerKey/Scoring/Review`; Order/Entitlement pins a version at checkout, then Attempt/Result pins the same version and revision snapshots.

The current source already provides `LEGACY_UNKNOWN` and nullable bindings for historic rows. Never infer a legacy version by selecting “latest”; do not silently regrade. Do not delete or cascade through orders, purchases, attempts, results, revisions, artifacts, or review evidence. The current inspected history relations use Restrict; preserve and add database constraints as needed. Deletion should use close/retire/soft delete or anonymization under an approved retention policy.

### Required repository and adapter boundary

Define typed domain repositories/services for Catalog/Offer/Version, Authoring/Artifact, Checkout/Payment/Entitlement, Attempt/Scoring/Result, Retry/Refund/Solutions, and Admin projections. All application runtime business reads/writes use real APIs and PostgreSQL; API failure returns a visible error and never falls back to fixture data. Keep test fixtures isolated to automated tests. The Payment Simulator is the sole runtime exception and persists its outcome through real APIs/DB. Do not introduce another generic store or migrate all UI at once.

## D. Complete Feature Inventory

Status meanings: **IMPLEMENTED + VERIFIED** means a dated focused test/runtime/source set demonstrates the stated scope, not whole-domain completion; **IMPLEMENTED + NOT VERIFIED** means source path exists without adequate current evidence; **PARTIAL** means materially incomplete; **NOT IMPLEMENTED** means no active production-suitable implementation is present; **BLOCKED BY EXTERNAL DATA** means safe verification/publication requires approved real content; **NOT APPLICABLE** means explicitly outside the product target.

| Feature family | Status | Required final parity behavior |
|---|---|---|
| Shared login, WebB Student session, WebB-only Admin membership/RBAC | IMPLEMENTED + VERIFIED (scoped) | Shared login remains unchanged for WebA; server authorizes each mutation/read; direct unauthorized routes return 401/403; student cannot access other student's data. |
| Admin Dashboard / metrics / audit / role matrix | PARTIAL | Preserve labels/defaults/filters/permissions and reconcile all live rows to authoritative DB; no fixture blending in Live. |
| Product, Offer, Set CRUD and sale/readiness | PARTIAL | Stable IDs, server price, offer-set join, one readiness rule used by Admin/catalog/checkout; full status matrix and reload evidence. |
| Dynamic Parts / ordering / snapshots | IMPLEMENTED + VERIFIED (API/schema/DB rollback); runtime partial | Arbitrary number and IDs; no Set A assumptions outside explicit legacy preset; version snapshots immutable. |
| PDF artifact upload/hash/binding | IMPLEMENTED + VERIFIED (D1 and Mock Browser); Live/prod partial | Explicit selected Product/Set/Version/Part; hash recomputed from bytes; versioned durable object reference; no inferred questions/slots. |
| Structured Question authoring/import | NOT IMPLEMENTED for Live | JSON/schema version, validation, preview, per-row errors, idempotent import, exact target version/part; no implicit answer slots. |
| Answer Key, Scoring, TGAT3 rules and reviewer evidence | PARTIAL | Version-bound revisions, complete slot coverage authored by admin, algorithm version, reviewer identity and audit record; no defaults fabricated in Live. |
| Draft/Review/Publish/Revision/immutability | IMPLEMENTED + VERIFIED (Mock Browser; selected Live API) | End-to-end Live Browser + DB readback with approved data; published rows immutable in DB and service; draft revision leaves parent byte-for-byte unchanged. |
| Catalog readiness and public Student browse | PARTIAL | Product+Offer+Set+Version+required Parts+artifact/questions+key+scoring+review and global sale gate agree everywhere. |
| Checkout/order/pay states | IMPLEMENTED + VERIFIED (selected API; Mock 4/4 historical) | Server chooses price/version; idempotent state transition and entitlement; UI 4 states; no duplicate grants on retries. Production provider is separate. |
| Entitlement/access | IMPLEMENTED + VERIFIED (selected API) | Ownership/resource check on every API; refund revokes active access without deleting history; legacy stays unknown. |
| Student exam runtime, timer, recovery, multi-tab/reload | PARTIAL | Server-pinned version payload, safe answer persistence, conflict/duplicate-submit handling, no secrets sent to client. |
| Submission/scoring/results/ranking/report | PARTIAL | Atomic submission/result, pinned key/scoring/manifest snapshots, deterministic scoring and student/admin parity. |
| Retry request/approval/re-attempt | PARTIAL (Mock only) | Idempotent state machine, authorization, retry budget, preserved prior attempts/results; complete Student→Admin→Student cycle. |
| Refund | PARTIAL (Mock only) | Authorized transition, idempotency, payment reconciliation, access revocation, audit/history retained. |
| Solutions | PARTIAL | Version-bound publication and access policy, hidden until eligible, no mock data in Live. |
| Legacy records | PARTIAL | Read old snapshots with `legacy-unknown`; report unresolved counts; no automatic binding/regrade/deletion. |
| Routes, deep links, refresh, back/forward | IMPLEMENTED + VERIFIED (selected) | Full role/page matrix plus refresh/query/hash and direct denial. |
| API validation/errors, transactions/idempotency | PARTIAL | Zod/contract validation, stable error mapping, ownership, optimistic/serializable concurrency and replay tests across all endpoints. |
| PostgreSQL persistence/migrations | PARTIAL | Existing additive history preserved; live API/Browser readback and reviewed DDL on confirmed Development target; no WebA table changes. |
| WebA non-regression | IMPLEMENTED + NOT VERIFIED for this WebB plan | Build/type and focused shared-auth/navigation regression; no WebA data or behavior mutation. |

## E. Historical Completion Baseline (0–100; 2026-11-01)

This score is an evidence-weighted **implementation backlog completion index**, not architecture quality, business-content readiness, or Production Readiness. Each domain receives a fixed weight. Earned points reflect source capability plus the strongest available dated evidence; a UI, interface, mock fixture, prototype handler, or test file alone earns no “verified” credit. Scope-spanning domains remain partial even where subflows pass. Since no new tests were run, historic PASS is only scoped evidence and caps the corresponding award.

| Domain | Weight | Earned | Evidence/status basis |
|---|---:|---:|---|
| Shared boundary, authentication and authorization | 10 | 6 | WebB membership/session/server permission APIs and scoped 401/200 Browser evidence; complete action matrix/prod operations pending. |
| Admin parity and catalog lifecycle | 9 | 4 | Catalog APIs and CRUD source exist; numerous Admin domains are 503/mock; full parity remains unverified. |
| Dynamic exam authoring/import (D1–D3) | 13 | 5 | D1 technical gate and D2 Parts/version persistence; Questions/import/Key/Scoring/Review live authoring missing. |
| Artifact, review, publication and immutable version | 10 | 5 | Contract/publish APIs, DB guards and Mock Browser evidence; real Live content gate blocked and storage is not production-proven. |
| Checkout, payment and entitlement | 12 | 6 | Live transaction/API paths and historical rollback/API evidence; Mock 4 states exist; Live Browser purchase journey/provider incomplete. |
| Student runtime, submission, scoring and results | 13 | 7 | Live API pieces and versioned scoring exist; student UI/DB complete journey and multi-tab/recovery are unverified. |
| Retry, refund, solutions and historical workflows | 9 | 2 | Mock domain behavior exists; active Live endpoints and lifecycle integration incomplete; history policy not fully verified. |
| Repository/API/PostgreSQL and persistence safety | 12 | 6 | Eight WebB migrations/models and multiple live APIs exist; broad adapter coverage, no-fallback proof, target verification, operational readiness remain. |
| Routes and feature parity/regression | 5 | 3 | Selected route contexts and historical Mock checks; complete current matrix not exercised. |
| Test/evidence, browser and production operations | 7 | 3 | Substantial tests/checkpoints exist; no current rerun, full Live E2E, WebA regression, backups/monitoring/recovery gate missing. |
| **Historical total** | **100** | **47** | **47/100 at initial audit only; current completion is not recalculated.** |

No score is awarded for fabricated or unapproved exam content. Content approval is reported as an independent blocker rather than lowering the technical score to zero or falsely passing it.

## F. Remaining Work / Gap Matrix

| Gap | Current impact | Can proceed without real exam content? | Gate |
|---|---|---:|---|
| Live Question CRUD and safe structured import | D2/D3 incomplete; no real authored content | Yes, implement schema/API/validation using synthetic contract-only fixtures in isolated tests (never persisted as production content) | Contract tests + Live no-fallback API tests |
| Answer Key / Scoring / Review API persistence and reviewer source | Cannot author a complete Live Version | Yes for APIs/contracts; realistic publish assertions require approved content and actual reviewer | Security/API integration then CS2 external gate |
| Student screens to Live APIs | Dynamic renderer/save/submit/result flows remain incomplete or lack Browser/DB evidence | Yes for implementation with explicit fail-closed error/empty state | API contract + Browser empty/error state + DB readback |
| Admin missing live endpoints: approvals, attempts, students, order mutation, solutions | Admin parity and operations incomplete | Yes | Route/API auth + DB integration |
| Retry/refund/solution Live lifecycle | Paid history/access correctness risk | Mostly yes; gateway-specific refund confirmation needs provider decision | Transaction/idempotency + end-to-end test |
| Catalog readiness inconsistency and checkout UI parity | Purchasable state may differ across Admin/public/checkout | Yes | Domain table-driven tests + Browser state matrix |
| Durable production artifact backend/retention | Development/local storage cannot establish production durability | Technical backend interface yes; vendor/bucket/retention details require ops decision | Storage contract, security, backup and restore test |
| Legacy reconciliation and non-cascade retention | Risk to old purchases/results and new FK constraints | Read-only inventory/policy preparation yes; writes require reviewed migration approval | Legacy report + pre/post checks + approval |
| CS2 Live Draft→Review→Publish with content | No proof that the full authored flow works with actual content | **No**, content approval required for final gate | External Content Gate (separate) |
| Full Student/Admin Live Browser E2E and WebA regression | Production claim unsupported | Yes after APIs/adapters; requires approved content for exam attempt/results | Verification Gate D5 |

## G. Consolidated Change Sets by Dependency

Change sets below consolidate Phase 2A–2E, CS1/2/3+, D1–D5, and Phase 3 into one sequence. D1 and completed portions are explicitly excluded from reimplementation. They may be independently verified only if a later changed dependency invalidates their evidence.

| Order | Change Set | Depends on | Independent work? | Starts next when |
|---:|---|---|---|---|
| 0 | **CS-00 Baseline, contracts and boundary freeze** | None | Can be done once, before implementation; read-only | Scope map, current dirty-tree baseline, repo contracts, endpoint matrix and decisions recorded; no source changes. |
| 1 | **CS-01 Live adapters and failure boundary / parity policy** | CS-00 | Some API-client and UI work can proceed in parallel by domain but merge sequentially | Live cannot read/write mock; Mock stays behavior-compatible; readiness uses one shared service; shared WebA behavior is unchanged. |
| 2 | **CS-02 Dynamic D2/D3 authoring APIs** | CS-00; CS-01 adapter contract | Question and Review API work can proceed independently within separate modules; schema changes serialized | Parts + Questions + Key + Scoring + Review CRUD/import contract, authorization and DB tests pass. |
| 3 | **CS-03 Artifact production backend and publication completion** | CS-02; storage/vendor decision | API/manifest validation independent of importing real content | Durable bytes/version references, hash verification, immutable publish/revision tests; test with non-production fixture environment, no real-content claim. |
| 4 | **CS-04 Live Student flow integration** | CS-01, CS-02, CS-03 contracts | Auth/catalog screens can be wired earlier, but full attempt journey is sequential | Browse→checkout→payment→entitlement→attempt→submit→result reads only Live repositories in Live mode, and old Mock path remains intact. |
| 5 | **CS-05 Admin lifecycle and Student history operations** | CS-01; CS-04 API contracts | Admin approvals/students/orders can be implemented concurrently by isolated repositories; migration and merge ordered | Live orders/payments/attempts/retry/refund/solutions CRUD and projections, with authorization/idempotency/history tests. |
| 6 | **CS-06 Additive schema / legacy retention closeout** | Final contracts from CS-02–05; explicit migration approval | Read-only SQL review can start earlier; apply must be serialized | DDL approved, target proven Development, backup/rollback plan accepted, pre/post checks clean, DB integration passes. If no schema gap, document “no new migration required.” |
| 7 | **CS-07 Content approval/import and CS2 Live gate** | CS-02/03/06 technical path; external package | Blocked independently; does not block technical sets 0–6 | Approved source import is idempotent and auditable; Live publish, artifact readback/hash, immutable revision and DB evidence pass. |
| 8 | **CS-08 Complete parity, security, E2E and production readiness** | CS-04–07; CS-06 where DB changed | Some static/security checks parallel; final E2E/production sign-off strictly ordered | All Final Verification Requirements pass; critical blockers closed; user/ops approvals recorded. |

## H. Implementation Details per Change Set

### CS-00 — Baseline, contracts and boundary freeze

1. **Current status:** **PASS — baseline captured** in the Execution Ledger. Working tree remains dirty and contains prior candidate implementation.
2. **Dependencies:** None.
3. **Scope:** Preserve all present source; inventory current Live/Mock selectors, APIs, schema/migrations, current tests and dated evidence. Decide unresolved contracts listed in K before dependent implementation.
4. **Exact source/modules:** `src/app/api/webb/**`; `src/server/webb/**`; `src/components/webb/admin/webb-admin-api.ts`; `src/components/webb/admin/useAdminMockData.ts`; `src/components/webb/admin/useAdminExamContent.ts`; `src/components/webb/student/**`; `prisma/schema.prisma`; `prisma/migrations/**`; the referenced audit/evidence docs.
5. **Database/API impact:** None; read-only mapping.
6. **Parity risks:** Mistaking current uncommitted candidate source for deployed/verified capability; repeating completed 2A/2B/D1 work.
7. **Acceptance:** Endpoint matrix marks active, prototype-only and 503 routes; dependency map identifies mock storage owners; all known IDs/defaults/labels and legacy records listed; no source mutation.
8. **Automated tests:** None; this is planning/baseline only.
9. **Browser/API/DB evidence:** Reuse dated records; do not rerun full flows solely for audit. Record evidence date and mode.
10. **Rollback:** No mutation; retain a read-only status snapshot/checkpoint in plan.
11. **Complexity:** S.
12. **External input/approval:** None for inventory; product decisions in K remain outstanding.
13. **Next condition:** Satisfied; execution authorized and CS-01 started.

### CS-01 — Live repository adapters, explicit mode, and WebB parity policy

1. **Current status:** **TECHNICAL ACCEPTANCE PASS; BROWSER EVIDENCE PENDING.** Covered Live-configured Admin stores do not read/write Mock storage; Mock-only Student exam/checkout/history routes fail closed; session chrome uses WebB session APIs; Student adapters reject HTTP/application errors in Live and preserve Mock null fallback. The technical no-fallback criterion has targeted coverage and Mock regression evidence. Browser verification is tracked separately and is not represented as PASS; see CS-01D in the Execution Ledger.
2. **Dependencies:** CS-00.
3. **Implementation scope:** Add narrow domain repository interfaces and explicit Mock/Postgres adapters for each migrated domain; route current API calls through those. Make live errors typed/visible; forbid implicit mock fallback in Live. Preserve old localStorage/IndexedDB keys in Mock adapter. Do not rewrite large state owners wholesale. Ensure existing central readiness contract is the shared policy for Admin/public/checkout/API.
4. **Exact modules:** `src/components/webb/admin/webb-admin-api.ts` (notably `fetchAdminOrdersApi`/`updateAdminOrderStatusApi`/approval helpers around lines 68–120); `useAdminMockData.ts`; `useAdminExamContent.ts`; `demo-store.ts`; `mock-storage.ts`; `student/catalog-readiness.ts`; `student/enrollment-model.ts`; `WebBSubjectPurchaseFlow.tsx`; `WebBCheckout.tsx`; `WebBMyPurchases.tsx`; `WebBExam.tsx`; `student/ExamRoom.tsx`; `src/server/webb/**`.
5. **Database/API impact:** No schema change expected; calls existing endpoints. If adapters require new endpoint contracts, document them before implementation.
6. **Parity risks:** Defaults and persisted browser keys; empty Live state could hide an action; catalog and student sale status disagree; shared Auth/Layout files currently depend on WebB code per architecture audit.
7. **Acceptance:** Live API failures never write/read mock as success; Mock records and flows remain compatible; stable IDs join UI; readiness function identical across routes; no change to shared WebA login semantics.
8. **Automated tests:** Adapter contract tests in both modes; no-fallback failure tests; readiness matrix; legacy-key compatibility; action/label/default snapshot checks.
9. **Evidence:** Browser tests for Live empty/error/readback and Mock reload; API asserts mode selection; no database write required for adapter-only work.
10. **Rollback:** Keep previous Mock adapter path behind explicit mode flag; revert only the isolated domain adapter; never clear storage.
11. **Complexity:** L.
12. **External input/approval:** No DB migration. Approve any WebA/shared-auth boundary adjustment only if necessary; preserve existing auth contract.
13. **Next condition:** Every Live-configured module fails closed and no longer falls through to Mock; Mock regression checks pass.

### CS-02 — Dynamic D2/D3 Live exam authoring and structured import

1. **Current status:** **PARTIAL / IN PROGRESS.** Dynamic Part CRUD/order and Version Part snapshots exist. Structured Question validation, Draft-only version-bound Question persistence, manual authoring, structured import preview/error report/hash-bound commit, question-aware content hashing, and Structured-only publication contract are implemented. Existing Answer Key/Scoring/Review transaction is now covered for version-bound records and authenticated reviewer identity. Explicit persisted PDF Answer Slots, Browser verification, and broader authoring acceptance remain outstanding; see CS-02B/CS-02C in the Execution Ledger.
2. **Dependencies:** CS-00 domain contract; CS-01 Live adapter/no-fallback contract.
3. **Implementation scope:** Generalize authored data by arbitrary Set/Version/Part, not TGAT product IDs. Add server-side Question CRUD and schema-versioned structured import: validate envelope, stable keys, part ownership, choice/response types, uniqueness and bounds; provide preview, row-level error report, dry-run and idempotent commit. Persist AnswerKeyRevision and ScoringRevision bound to Version and exact Question keys; persist reviewer/decision/evidence tied to exact manifest/content hash. Validate only explicitly authored answer slots; never derive slots/questions from PDF page count, question count or fixtures. Retain TGAT Set A as an explicit legacy preset adapter with the old contract.
4. **Exact modules:** `src/app/api/webb/admin/exam-sets/[id]/parts/route.ts`; `src/app/api/webb/admin/exam-versions/route.ts`; `src/app/api/webb/admin/exam-versions/[id]/publish/route.ts`; new `/questions`, `/answer-keys`, `/scoring`, `/reviews`, `/imports` routes under `src/app/api/webb/admin/`; `src/server/webb/`; `src/components/webb/admin/AdminExamVersionPanel.tsx`; `WebBAdminContentScreen.tsx`; `useAdminExamContent.ts`; `exam-version-contract.ts`; `admin-domain-types.ts`; Prisma models `WebbExamQuestion`, `WebbAnswerKeyRevision`, `WebbScoringRevision`, `WebbReviewRecord`, `WebbExamVersionPart`.
5. **Database/API impact:** Prefer existing model fields. Additive `webb_` migration only if API contract exposes a demonstrated schema gap (e.g. import journal/audit metadata), after SQL review. Validate JSON content at boundary; enforce compound FK/version ownership and unique constraints.
6. **Parity risks:** Thai validation labels and legacy preset defaults; publish readiness; preserve question order and scoring semantics; prevent answer-key leakage to Student APIs; no mock reviewer identities in Live.
7. **Acceptance:** Arbitrary Set has 0..N admin-defined Parts; PDF mode may have zero Questions but must have explicit admin-configured answer slots/key if scored; Structured requires authored Questions and keys; import preview has no writes; commit is idempotent; all revisions pin exact Version; published data rejects mutation; unknown legacy stays unknown.
8. **Automated tests:** Contract/schema validation; import preview/errors/duplicates/idempotency; RBAC and ownership; Version/Part mismatch; published immutability; no generated questions/slots; TGAT3 algorithm regression; Student response omits key/scoring secrets.
9. **Evidence:** API integration with transaction rollback on confirmed Development DB; admin Browser create/edit/import preview/commit/reload; DB readback; do not use fabricated exam as Live Publication evidence.
10. **Rollback:** Additive tables/columns only; roll application back to prior API version, retain new schema/data; no destructive down migration. Disable incomplete import route while preserving draft data.
11. **Complexity:** XL.
12. **External input/approval:** Structured import format and reviewer role policy must be approved before stable contract. Real content approval is not required to build the generic feature.
13. **Next condition:** CRUD/import APIs and persistence tests pass; Live authoring screen no longer relies on mock defaults; publish validator accepts only explicit complete draft data.

### CS-03 — Artifact storage, manifest and publication completion

1. **Current status:** PARTIAL. Hashing, D1 binding, immutable Development filesystem storage, and readback verification exist. CS-03B now binds uploaded bytes to an owned Draft PDF Version Part and atomically persists artifact metadata plus manifest hash; publication checks Version-Part ownership. Candidate PDF Answer Slot model/migration 009 is prepared but not applied. Production durable storage/provider, Browser upload, Live PostgreSQL readback, and Approved Content publication remain unverified; see CS-03B in the Execution Ledger.
2. **Dependencies:** CS-02 artifact/part/version contract; storage operator choice.
3. **Implementation scope:** Use `ExamArtifactStorage` with production object-store adapter (or approved content-addressed storage), immutable object version/key, SHA-256 recomputation, size/media validation, retention and authenticated read path. Keep IndexedDB/local development adapter for Mock/dev. Publication verifies exact Version/Part artifact, explicit answer slots, key/rubric revisions, review record, manifest hash, and all required Part bindings. Revision copies immutable parent refs without altering parent.
4. **Exact modules:** `src/components/webb/exam-artifact-storage.ts`; `src/components/webb/exam-artifact-core.mjs`; `src/server/webb/artifact-storage.ts`; `src/app/api/webb/admin/exam-artifacts/route.ts`; publish route; version contract/store; `AdminExamVersionPanel.tsx`; `WebBAdminContentScreen.tsx`.
5. **Database/API impact:** Artifact metadata in existing `webb_exam_version_artifacts`; object backend and credentials/config are operational changes. Additive DB fields only if immutable version metadata cannot be represented.
6. **Parity risks:** Existing Set A sourceSet `04` mapping; hash/byte count; no aliasing a new Set to legacy PDF; source solution visibility; upload validation before any byte or metadata write.
7. **Acceptance:** Hash computed from stored bytes equals manifest; object version immutable/readable after restart/reload; rejected mapping performs zero writes; published parent unchanged after revision; no Question/AnswerSlot auto-generation from PDF.
8. **Automated tests:** Storage adapter contract, tampered bytes/hash, wrong part/version, oversize/type, retry/idempotency, revision immutability, access-control for download.
9. **Evidence:** Mock Browser D1 evidence retained; production-adapter integration and Browser readback in isolated environment; Live DB metadata readback; never mark content publication PASS with synthetic rows.
10. **Rollback:** Switch storage adapter/config back only for new uploads; retain objects and metadata; do not delete old artifacts; restore pointer to prior immutable version only via new draft/publication policy.
11. **Complexity:** L/XL depending on storage choice.
12. **External input/approval:** Storage provider, encryption, retention, backup, size policy. Real PDF/Part mapping and source approval belongs to CS-07.
13. **Next condition:** Durable storage, hash, publish and revision gates pass with non-production content; real publication remains separately blocked until CS-07.

### CS-04 — Student Live browse-to-result integration

1. **Current status:** PARTIAL. Student auth, catalog, order/pay, entitlement, attempt, submit and result endpoints exist. CS-04A provides Live server-catalog Offer selection and server-priced order creation; CS-04B restores pending Orders from the authenticated API and reads Live purchase history. Payment simulator is Development-only. Student exam runtime/result UI, cross-tab attempt coordination, Browser and PostgreSQL verification remain; see Execution Ledger CS-04A/B.
2. **Dependencies:** CS-01 repositories; CS-02 authoring response contract; CS-03 artifact/version payload.
3. **Implementation scope:** Connect browse → selected Offer/Set → server-priced checkout → payment simulator → entitlement → start exam → save/recover answers → submit → result/solution visibility. Server owns price, purchase ownership, version pin and scoring. Student payload excludes keys/rules. Ensure replayed submissions and simultaneous tabs are safe. Keep legacy unbound rows readable and block ambiguous new attempts according to approved policy.
4. **Exact modules:** `src/app/api/webb/catalog/route.ts`; `orders/route.ts`; `orders/[id]/pay/route.ts`; `exam/entitlements/route.ts`; `exam/attempts/route.ts`; `exam/attempts/[id]/submit/route.ts`; `student/results/route.ts`; Student account routes; `WebBSubjectPurchaseFlow.tsx`; `WebBCheckout.tsx`; `WebBPaymentQrModal.tsx`; `WebBMyPurchases.tsx`; `WebBExam.tsx`; `student/ExamRoom.tsx`; `StudentResults.tsx`; `result-model.ts`.
5. **Database/API impact:** Existing transaction/pinning fields; add only after CS-00 schema reconciliation. Add stable API contracts and ownership predicates.
6. **Parity risks:** 4 payment statuses (pending/paid/failed/cancelled/expired as existing UI model dictates); amount/pay price; retry allowance; timer behavior; reload/legacy storage; solution timing.
7. **Acceptance:** New order pins exact Offer/Set/Version/manifest and server amount; payment replay creates one entitlement; wrong student/version rejected; attempt snapshots match pinned version; duplicate submit returns same result; result readback is deterministic; Mock flows remain as before.
8. **Automated tests:** API contract, ownership/authorization, transaction rollback, concurrent payment/submit, multi-tab idempotency, scoring matrix incl. TGAT3, no secrets in payload, legacy unknown behavior.
9. **Evidence:** Browser critical journey against Live configured DB and approved version (final gate CS-07); API+DB readback assertions; reload and two isolated tabs; Mock 4-state regression.
10. **Rollback:** Feature-flag Live UI per domain; preserve committed orders/attempts/results; route read-only if write path disabled; no fallback writes to Mock.
11. **Complexity:** XL.
12. **External input/approval:** Legacy retry policy and payment-provider decision; content needed for full exam journey, not for API/UI wiring.
13. **Next condition:** API and UI agree on IDs and version snapshots; all non-content error/empty flows pass; CS-07 supplies content for the full journey.

### CS-05 — Admin orders, students, attempts, retry, refund and solutions

1. **Current status:** PARTIAL. Live Admin Orders now reads the RBAC-protected API projection with refresh/error handling and hides unsafe mutation controls. Admin order PATCH, approvals, attempts, students, retry/refund and solutions remain incomplete or unavailable; business/privacy policy gates remain. See Execution Ledger CS-05A.
2. **Dependencies:** CS-01 adapter model; CS-04 student/order contracts; CS-02 version/reviewer contracts.
3. **Implementation scope:** Add server-side Admin list/detail/actions with permission checks; audit all mutations; implement idempotent payment-state administrative transition policy; student anonymization that preserves history; attempt support actions with immutable result snapshots; retry request/approve/reject/create reattempt; refund and access revocation; solution CRUD/version publication and visibility. No generic deletion of history.
4. **Exact modules:** `src/app/api/webb/admin/approvals/route.ts`; `attempts/route.ts`; `students/route.ts`; `orders/route.ts`; new solution route if absent; `src/server/webb/permissions.ts`; `admin/AdminApprovalsScreen.tsx`; `AdminAttemptsScreen.tsx`; `AdminStudentsScreen.tsx`; `AdminOrdersScreen.tsx`; `AdminSolutionsScreen`/`WebBAdminSolutionsScreen.tsx`; `admin/mock-order-actions.ts`; `student/retry-command.ts`; `student/retry-request-store.ts`; schema `WebbTicket`/history relations.
5. **Database/API impact:** Existing `WebbTicket` may need version/purchase references and lifecycle state; if so additive `webb_` migration with FK constraints. Refund/payment audit record may need new WebB table. Never edit WebA data tables.
6. **Parity risks:** role-by-action matrix; Admin labels and existing order state transitions; fixture vs canonical IDs; no student name/display-name join as identity; preserve refunds and old attempts.
7. **Acceptance:** Server denies direct unauthorized requests; each action is ownership- and state-validated; duplicate decisions/refunds are idempotent; refund blocks new access but keeps order/purchase/attempt/result; retries preserve prior attempt/results and obey limit; solution access only for correct version/status.
8. **Automated tests:** route auth matrix, transition state machine, duplicate event/replay, refund/retry integration, anonymization retention assertions, canonical identity/projection, no-cascade constraints.
9. **Evidence:** Admin Browser critical workflows, Student access after refund, Admin/Student history comparison, DB readback. Use rollback transaction test data, never seed source content as real.
10. **Rollback:** Disable affected mutation endpoint/feature flag; retain all records; no hard delete or reverse refund without explicit compensating event.
11. **Complexity:** XL.
12. **External input/approval:** Refund provider/financial authority, retry rules, privacy retention/anonymization and solution release policy.
13. **Next condition:** All admin operations have server authorization, immutable history and UI/API parity; outstanding policy approvals resolved.

### CS-06 — Additive Prisma/migration and legacy data protection

1. **Current status:** Eight additive WebB migration directories exist; latest dated evidence says 008 applied to verified Development DB. Current DB status is **not freshly verified** in this read-only audit. New migration need is conditional.
2. **Dependencies:** Final model contracts from CS-02 through CS-05; no apply until explicit approval.
3. **Implementation scope:** Review existing schema vs API requirements first. Avoid duplicating migrations for fields already present. If gaps exist, write additive SQL only to `webb_` objects; enforce unique/version ownership and Restrict delete. Prepare read-only legacy reconciliation; preserve unknown bindings. Create pre/post-check SQL, rollback-forward strategy, backup/restore plan and environment identity verification.
4. **Exact modules:** `prisma/schema.prisma`; existing `prisma/migrations/202611010001_webb_versioned_core` through `202611010008_webb_dynamic_exam_parts`; relevant tests `prisma-webb-schema.test.mjs`, `published-version-guard-migration.test.mjs`, Postgres tests under `tests/webb/`.
5. **Database/API impact:** Conditional additive DDL, WebB only. Shared `User` may be referenced but not altered unless separately approved; no WebA model/table/data mutation.
6. **Parity risks:** Existing rows and old nullable bindings; FK validation can fail on historic inconsistencies; PostgreSQL enums/constraints and Prisma generated client must match; never map unknown versions to latest.
7. **Acceptance:** SQL reviewed line-by-line; `DATABASE_URL` points to the verified isolated Development database; pre-check output captured; backup confirmed; only expected `webb_` tables/indexes/constraints changed; post-check and rollback plan recorded; migration applied once with logs; readback/integration pass; WebA schema/table counts unaffected.
8. **Automated tests:** Prisma validate/generate; migration static contract; Postgres migration/readback in rollback transaction where possible; FK restrict/immutability tests; legacy unknown preservation.
9. **Evidence:** DB metadata plus row counts before/after; migration status; transaction rollback evidence; never rely on a test file alone.
10. **Rollback:** Prefer roll-forward. Revert app to previous code while keeping additive schema. No destructive down migration, reset, truncate, or restore. Restore backup only under a separately approved recovery event.
11. **Complexity:** L/XL depending on required schema gap.
12. **External input/approval:** **Explicit user approval to apply any migration** and identification of Development DB; DBA/owner backup confirmation. Source/SQL preparation may happen before approval; application may not.
13. **Next condition:** Schema is current and safe, or documented evidence shows no new migration is required; target verification and approvals are attached.

### CS-07 — External content import and CS2 Live Publication Gate

1. **Current status:** **BLOCKED BY EXTERNAL DATA / CONTENT APPROVAL.** Latest evidence inventory was empty for live Product/Offer/Set/Version/Question/Key/Scoring/Review/Artifact tables. Candidate PDFs and mock fixtures are explicitly not approved imports.
2. **Dependencies:** CS-02 authoring/import; CS-03 artifact/publication; CS-06 approved DB path.
3. **Implementation scope:** Outside content owners provide a signed/approved manifest: product/offer/set IDs and prices/status; version/part map and order; actual question content or PDF-only mode; explicit admin-authored answer slots; answer key; scoring/TGAT3 algorithm and parameters; reviewer identity/evidence; exam/solution PDF mapping and hashes; learner visibility and effective dates. Stage and validate; preview diffs and counts; approve; import transactionally/idempotently; publish; verify exact rows, object bytes/hash and immutable parent/revision.
4. **Exact modules:** Import API/UI from CS-02; artifact API/storage and publish API from CS-03; `catalog-service.ts`; Admin Version panel; approved manifest artifacts under a separately controlled content package (no package presently identified).
5. **Database/API impact:** Only approved WebB rows and artifact object writes; no synthetic seed data, no shared/WebA data.
6. **Parity risks:** Incorrect Set A vs source set 04 mapping, prices, answer key, TGAT3 rules, reviewer actor, solution policy; accidental duplicate import; publishing unapproved/incorrect material.
7. **Acceptance:** Content owner approval recorded; dry-run diff matches approved package; import idempotent; no unintended rows; Live Admin Browser Draft→Review→Publish→Revision; DB and artifact readback hashes match; published parent unchanged; Live Student checkout/attempt/result journey succeeds on approved content.
8. **Automated tests:** Import schema/idempotency and rollback; publication completeness; data-to-manifest consistency; Student version pinning and scoring; content-specific golden tests supplied by owner.
9. **Evidence:** Browser + API + PostgreSQL row/object readback; evidence includes actual version IDs, counts and hashes; retain approval reference. Do not convert missing content to a pass using fake rows.
10. **Rollback:** Before publication, transaction rollback import and remove only newly staged objects under approved runbook. After publication, retire/close via new audited state/revision; never mutate published version or erase buyer history.
11. **Complexity:** L (execution); external content prep may be XL.
12. **External input/approval:** **Required**: content owner, academic reviewer, product/pricing owner, and authorization to import/publish. No implementation approval can substitute.
13. **Next condition:** CS2 gate has genuine approved data and proven Live readback; then final CS-08 can claim content-backed E2E.

### CS-08 — Final parity, security, E2E and production readiness

1. **Current status:** NOT COMPLETE. Historic scoped passes exist; no current all-domain run or production sign-off.
2. **Dependencies:** CS-04/05, CS-06 if schema changed, CS-07 for content-backed exam flow.
3. **Implementation scope:** Close remaining feature parity differences and run the final gates in section J. Add observability, error dashboards, backups/restore drill, rate limits, privacy/security review and production configuration validation. Payment gateway integration is a separate release prerequisite if production sales are intended.
4. **Exact modules:** `tests/webb/**`; `scripts/test-webb.sh`; `scripts/webb-payment-browser.mjs`; `scripts/production-build-check.sh`; all touched API/UI modules; shared auth/layout regression surface; deployment/ops documentation (not yet identified in this audit).
5. **Database/API impact:** Read-only production-readiness checks; no migration unless separately approved.
6. **Parity risks:** Test code may encode mock-only assumptions; stale dev server/build output; testing can write business rows; WebA regressions through shared boundary.
7. **Acceptance:** Every final requirement in J reports explicit PASS/FAIL/BLOCKED/NOT APPLICABLE with environment and evidence; no hidden blockers; rollback/recovery and operator ownership documented; no Mock PASS represented as Live PASS.
8. **Automated tests:** Full list in J; execute only after incremental focused tests are green.
9. **Evidence:** Browser/API/DB artifacts retained in a dated evidence report; no secrets in outputs; production build isolated from active dev server output.
10. **Rollback:** Release rollback uses prior application build; preserve additive DB schema and business history; documented restore is tested before Production use.
11. **Complexity:** XL.
12. **External input/approval:** Product/content/security/DBA/operations sign-offs; production gateway and privacy policy if applicable.
13. **Next condition:** All production checklist entries pass or are explicitly waived by authorized owner; only then recommend deployment (deployment itself is outside this plan).

## I. Migration / Data Protection Plan

### Existing migration history

| Migration | Source-level purpose from name/checkpoints | Status in plan |
|---|---|---|
| `202611010001_webb_versioned_core` | Initial WebB versioned core tables | Present; historical checkpoint says applied in Development. |
| `202611010002_webb_published_version_guards` | Published-version DB guards | Present; historical checkpoint says applied. |
| `202611010003_webb_revision_pins` | Revision/pin fields and relations | Present; historical checkpoint says applied. |
| `202611010004_webb_student_accounts` | WebB student account persistence | Present; checkpoint says applied to local Development. |
| `202611010005_webb_offer_pay_price` | Nullable Offer `payPrice` | Present; checkpoint says applied. |
| `202611010006_webb_catalog_admin_fields` | Trial and legacy set metadata fields | Present; checkpoint says applied. |
| `202611010007_webb_exam_version_history` | Version history/dynamic scoring fields | Present; checkpoint says applied. |
| `202611010008_webb_dynamic_exam_parts` | `webb_exam_parts`, `webb_exam_version_parts`, nullable Part bindings | Present; latest checkpoint says applied to verified isolated Development DB, with transaction readback and test rows rolled back. |
| `202611010009_webb_pdf_answer_slots` | Explicit PDF Answer Slots | Candidate present; approval/readback gate remains unresolved. |
| `202611010010_webb_exam_taxonomy` | Family, Subject Group, Subject and optional Exam Set subject binding | Candidate present; approval/readback gate remains unresolved. |
| `202611020001_webb_admin_settings` | WebB-only settings with shared User updater FK (`RESTRICT`) | Candidate prepared and unapplied; target DB status, affected-row/FK checks and backup/restore are unverified. |

No migration should be presumed applied from source presence. Reconcile current Prisma schema, SQL 001–011, generated client and endpoint contracts against the verified Development database. Migration 011 was prepared for Admin Settings only and must be applied only after explicit approval. Potential later additions (import journal, richer retry/refund audit fields, idempotency keys, soft-delete metadata) remain conditional.

### Mandatory migration safety runbook

1. Verify environment label, host, port, database name, schema, and owner from a safe connection; establish that it is the intended **isolated Development DB**, not Production/Staging. Do not print secrets.
2. Run read-only inventory: migration status, affected `webb_` table/column/index/FK definitions, counts, null/duplicate/orphan checks, and legacy `LEGACY_UNKNOWN` counts. Save timestamped before snapshot.
3. Generate SQL from the exact schema change; inspect every statement. Reject any unexpected `DROP`, broad table rewrite, WebA/shared-auth DDL, cascade delete on history, or implicit data backfill.
4. Confirm backup and restore point; prepare rollback as application rollback plus additive schema retention. No reset/restore/cleanup and no destructive down migration.
5. Obtain explicit migration approval before applying. Development scope only. Apply once; capture command, target identity, result, and migration status.
6. Run post-checks: expected objects only, no lost rows, FK/unique/immutability constraints, history counts and unknown bindings unchanged, WebA table/model inventory unchanged. Run transactional readback and roll back only the test transaction.
7. If any mismatch occurs, stop writes and follow the approved recovery plan; do not improvise a reset or reverse migration.

## J. Testing & Acceptance Gates

Do not run tests/build just for planning. During execution, run focused checks at each change set; then the following final matrix. Mock and Live are separate columns in the evidence record.

| Gate | Required proof | Completion rule |
|---|---|---|
| Unit/domain | Readiness, authoring, version binding, import validation, scoring/TGAT3, payment states, retry/refund, legacy identity | All deterministic domain cases pass; approved scoring source provides golden expectations. |
| API/authorization | Every active route: unauthenticated, insufficient permission, wrong owner/version, invalid schema, state conflict, same-origin, DB unavailable | Correct 400/401/403/404/409/503 semantics; no mock fallback or secret leakage. |
| Integration/PostgreSQL | Transactions, idempotency/concurrency, product→offer→set→version constraints, attempt/result snapshots, migration checks | Live Postgres readback matches committed writes; test fixtures roll back; history remains. |
| TypeScript/Prisma | TypeScript no emit; Prisma validate/generate; schema/migration contract | Clean with current generated client; no source-wide unrelated changes. |
| Build | Production build using isolated build output or approved script | Pass without deleting dependencies or colliding with active dev server; retain build log. |
| Browser Admin | Auth/RBAC; Product/Offer/Set/Part; Question import preview/commit; key/scoring/review; PDF hash; draft/publish/revision; orders/refund/retry/solutions | Critical actions and reloads work in both explicit Mock and Live modes; no fixture leakage. |
| Browser Student | Registration/login, catalog, checkout, payment states, entitlement, attempt, reload/multi-tab, submit, results, solutions, retry/refund access | Student sees own records only; version and scoring history stable after reload. |
| Payment simulator | All four existing simulator result states and any separate expired/cancelled UI state | UI status and server order/entitlement side effects consistent, idempotent; Mock PASS not substituted for Live. |
| Immutability/history | Publish version A, create/publish B, compare A; legacy unknown records; account anonymization/refund | A and historical orders/attempts/results unchanged; no auto-latest assignment; no cascade delete. |
| Artifact | Upload→stored-byte readback→hash→reload; wrong binding/no partial write | Actual SHA-256 and length match; production storage object version durable. |
| Route/deep link | All `/webb` route aliases, query/hash, direct access by role, refresh/back/forward | Preserved routes/defaults; unauthorized routes deny server-side. |
| WebA non-regression | Existing WebA login/navigation/permission critical flows and read-only data comparison | No changed WebA behavior or data; shared Auth changes are covered. |
| Operations | Backup/restore drill, logs/alerts, environment secret validation, rate limit and incident rollback | Named owner signs; no unresolved P0/P1 risk. |

### Verification sequencing

1. Focused unit/contract/API tests for the changed domain.
2. TypeScript + Prisma validation/generation if relevant.
3. Postgres rollback integration on the confirmed Development target; migration apply only after approval.
4. Touched-flow Browser in isolated contexts; keep Mock and Live evidence separate.
5. Full `scripts/test-webb.sh`, production build isolated from dev server, then complete critical Browser journeys.
6. WebA non-regression and backup/restore/security operational gate.

If a gate fails, record blocker and stop dependent change sets. Keep independent work moving. Do not rerun unrelated previously passing gates unless the changed dependency invalidates their evidence.

## K. External Content / Approval Blockers

### External Content Gate (CS2 Live Publication)

Requires real approved exam content, not merely files in `public/` or mock fixtures. Required package: product/offer/set identity and price/sale policy; version ID/label and effective date; Part membership/order and mode; structured Questions or explicit PDF artifact; admin-confirmed answer slots; exact Answer Key; scoring contract and TGAT3 dynamic rules; reviewer identity and approval evidence; solution mapping/release rules; PDF byte hashes. Current source inventory lists TGAT Set 04 PDFs as candidates but explicitly says Set A/source set 04 mapping and content approval are not authoritative. No import is authorized by their presence.

**Do not change BLOCKED to PASS until** the authorized source package is supplied, imported via the approved process, and Live Admin Browser + PostgreSQL + artifact readback + immutability checks pass. This gate blocks content-backed publication/E2E only; it does not block CS-01/02 engineering or safe API verification.

### Decisions / approvals before dependent implementation

| Decision | Needed by | Current default safe behavior |
|---|---|---|
| Structured import schema and preview error format | CS-02 | No import writes until contract approved. |
| Reviewer roles/count and review evidence | CS-02/07 | No mock reviewer or self-approval assumption. |
| Storage vendor, encryption, retention and restore owner | CS-03 | Keep Development adapter; do not claim production durability. |
| Legacy buyer retry/start behavior with unknown version | CS-04/05 | Keep binding unknown; do not assign latest or regrade. |
| Refund provider/financial authority and retry policy | CS-05 | No production refund mutation absent policy. |
| Privacy/anonymization and retention schedule | CS-05/06/08 | Restrict deletion; preserve history. |
| DB migration target and apply approval | CS-06 | Prepare/review only; do not apply. |
| Real content/product/pricing approval | CS-07 | Gate remains BLOCKED; no seed/fabrication. |
| Production payment gateway, monitoring and on-call owner | CS-08 | Simulator only; no production sales claim. |

## L. Token-efficient Execution Strategy

- Use this document and current checkpoint docs as the execution index. Before each Change Set, read only its source modules plus `AGENTS.md`, this plan, and latest relevant checkpoint. Do not reread all audits unless a contradiction appears.
- Run `graphify query` before first source search/read in each fresh codebase question; use `graphify path`/`explain` for relationships, and `graphify update .` after source changes. Do not refresh graph for document-only updates.
- Keep one execution agent as coordinator. Delegate only truly independent, non-overlapping modules if the user explicitly requests it; no automatic subagents for duplicate audits or shared schema edits.
- Work in small domain slices: catalog, exam authoring, checkout/runtime, lifecycle. For each slice capture baseline behavior, edit, focused tests, then checkpoint exact files/tests/evidence/status. Never broad-rewrite `WebBAdminDemo.tsx` or `demo-store.ts` without a scoped need.
- Do not rerun full Browser/build after every isolated server helper change. Run focused checks then the final matrix once dependencies settle; isolate build output from any running Dev Server.
- Keep an append-only execution ledger: CS ID, commit/tree state, changed paths, command and result, Browser mode, DB target label (never credentials), evidence paths, blocker, next step. Resume from first incomplete gate, not from project start.
- Cache decisions: copy completed criteria/evidence forward as PASS with date/scope; invalidate only when dependent code changed. Never treat a changed source file as verified solely because old tests once passed.
- Content blocker handling: continue technical CS-01–06 where independent; maintain a separate CS-07 blocked row. Ask for content approval only when import/publication is next; do not spend calls repeatedly checking an empty DB.
- Migrations are serialized single-owner work; source/API/test slices can be parallelized only after contracts are stable. Do not parallelize shared Prisma schema, migration SQL, or overlapping Admin state owners.

## M. Production Readiness Checklist

Production readiness stays **NOT READY** until all critical entries are checked with current evidence:

- [ ] WebA and WebB shared login contract documented and WebA critical-flow regression passes.
- [ ] WebB Student identity, Admin RBAC and resource ownership enforced server-side on every active API.
- [ ] No Live path reads/writes Mock storage on success or failure; operationally tested fail-closed behavior.
- [ ] Complete Admin/Student/API feature parity, including order actions, approvals, attempts, students, retry, refund and solutions.
- [ ] Dynamic Set/Part/Version authoring and structured import support arbitrary exam structure; Set A is only explicit legacy preset.
- [ ] Approved Questions/slots/keys/scoring/reviewer/artifacts bind to immutable versions; published revisions cannot change.
- [ ] New orders, entitlements, attempts, results pin exact version and content/scoring hashes; legacy unknown remains unknown.
- [ ] PostgreSQL transaction/idempotency/concurrency and retention constraints pass; no destructive cascades.
- [ ] Migration SQL reviewed/applied only to verified Development first; pre/post checks, backup, rollback and WebA unchanged evidence complete.
- [ ] Production artifact store encryption, access, versioning, integrity, retention, backup and restore verified.
- [ ] Checkout/payment provider, refund reconciliation, secrets, webhook/idempotency and monitoring defined; mock simulator is not production payment.
- [ ] Full Admin/Student Live Browser critical flows pass with approved content, DB readback and multiple tabs/reload.
- [ ] Full automated checks, TypeScript, Prisma, production build and security review pass.
- [ ] Observability, alerting, rate limits, incident rollback and named operational owners documented.
- [ ] CS2 Live Content gate is PASS based on genuine approved materials and not synthetic content.

## N. Suggested One-shot Execution Order

The eventual coding agent may receive one Master Prompt, but must execute with checkpoints and pause only for genuine external approvals:

1. Read current Git status, this plan, `AGENTS.md`, and latest checkpoint; do not reset or assume clean tree. Mark CS-00 baseline.
2. Close contract questions that block engineering. Begin CS-01 adapters/readiness policy; use one domain at a time and preserve existing IDs/storage.
3. Implement CS-02 Live Questions, Answer Key, Scoring, Review, and structured import. Run contract/API/DB rollback tests. If schema gap emerges, prepare CS-06 SQL for review but do not apply.
4. Implement CS-03 durable artifact adapter and publication checks. Keep Development storage path and legacy Set A behavior.
5. Wire Student APIs/UI in CS-04; prove Live failures fail closed and Mock remains behavior-compatible. Do not require real content for these tests.
6. Implement CS-05 Admin read/write lifecycle APIs and history-safe retry/refund/solution operations.
7. Complete CS-06 read-only reconciliation and SQL/backup/target review. **Stop before migration apply until explicit approval**; then apply only to confirmed Development DB.
8. Wait at CS-07 for real approved content. When supplied, preview, approve, import, publish and collect Browser/API/DB/hash evidence. Missing data stays BLOCKED.
9. Run CS-08 final gates in the order in J; fix failures in narrow change sets and rerun only invalidated gates. Complete Production checklist and deliver readiness report.

Strict sequence: final data contracts → schema/API → adapter integration → populated end-to-end flow. Independently executable after contracts: Admin missing endpoint domains, unit validators, security tests, documentation and operational planning. Migration apply, content import, publication, and final end-to-end are serialized approval gates.

## O. Risks, Rollback and Recovery

| Risk | Severity | Prevention | Recovery |
|---|---|---|---|
| Dirty tree contains unrelated or user work | Critical | Capture status/diff before edits; touch only CS-specific files; no reset/clean/restore. | Revert only the agent's own isolated patch by path after review; preserve all pre-existing changes. |
| Live failure silently falls back to Mock | Critical | Explicit adapter selection and contract tests for API errors. | Disable Live feature; retain DB records; never write Mock as compensation. |
| Wrong version or content attached to purchase/attempt | Critical | Server pinning, ownership constraints, immutable manifest hashes and idempotency. | Stop new sales/attempts; preserve records; correct via audited new version/refund policy, never rewrite old snapshot. |
| Published data mutated | Critical | DB guards, service checks and revision-only edits. | Halt publishing, retain evidence, restore only through approved new immutable revision. |
| Invalid migration target or accidental WebA changes | Critical | Verify host/database/schema; inspect SQL; backup; only `webb_` DDL; explicit approval. | Stop writes; follow DBA restore/roll-forward plan; no autonomous reset. |
| Cascade/history loss or privacy conflict | Critical | Restrict FK, soft-delete/anonymize policy, retention tests. | Disable destructive action; recover from backup only with owner approval; preserve audit. |
| Unapproved/fabricated content published | Critical | External content gate; approved source manifest and signatures; never seed to pass. | Close sales/retire via audited policy, notify content owner, preserve purchaser/version history. |
| Local PDF storage mistaken for durable production storage | High | Separate adapter and production storage acceptance gate. | Keep publication disabled until object storage readback/restore passes. |
| Large state owner causes parity regressions | High | Incremental seams, characterization tests, one domain per change set. | Revert only isolated change; retain prior UI and stable IDs. |
| Stale evidence mistaken as current | High | Date/mode/scope in every gate; revalidate changed dependency only. | Downgrade to NOT VERIFIED and rerun targeted evidence. |

No rollback strategy permits dropping new data, clearing user storage, database reset, or rewriting legacy records. Database rollback is primarily application rollback with additive schema retained. Post-publication correction is a new revision or approved retirement; history stays immutable.

## P. Final Definition of Done

WebB is **Technical Complete** when every non-content technical Change Set is implemented, source/API contracts are coherent, no application Mock runtime/fallback remains (Payment Simulator excluded), automated tests and scoped Live DB verification pass, and no production history or WebA boundary is violated.

WebB is **Live Data Verified** only when approved real products/offers/sets/exams are persisted and the full Live Admin author→review→publish and Student purchase→payment→entitlement→attempt→submission→scoring→result journey passes Browser, API and PostgreSQL/artifact readback. Mock evidence cannot satisfy this condition.

WebB is **Production Ready** only when Technical Complete and Live Data Verified are true, plus security, migration/backup, durable artifact, payment-provider/refund, monitoring, recovery, privacy/retention, WebA regression and operational ownership gates all pass. A blocker in one readiness class cannot be hidden by a blended completion percentage.

### Agent-executable Change Set table

| ID | Agent instruction after approval | Status now | Dependency / stop condition |
|---|---|---|---|
| CS-00 | Reconcile current tree and evidence; refresh endpoint/schema matrix only; do not repeat completed audits. | Plan baseline complete; current repo dirty | Start every execution session; preserve working tree. |
| CS-01 | Retire application Mock runtime; require Real API/PostgreSQL for all WebB business data, with Payment Simulator as the only runtime simulation; preserve test fixtures and WebA behavior. | Technical PASS; Browser evidence pending | Completed technical gate; revalidate only on related regression. |
| CS-02 | Implement dynamic Live Question, Answer Key, Scoring, Review authoring and validated structured import/preview; retain explicit TGAT Set A legacy preset. | PARTIAL (Parts exist; core authoring missing) | CS-01 contracts; stop if content fields imply unapproved inferred slots. |
| CS-03 | Complete immutable artifact storage, hash/readback and publication/revision verification. | PARTIAL | CS-02 contract + storage decision; no production-durability claim before restore evidence. |
| CS-04 | Connect Student browse/checkout/payment/entitlement/exam/submit/result UI to Live APIs with version pin, idempotency and reload/multi-tab safety. | PARTIAL | CS-01–03; full exam E2E waits for CS-07 content. |
| CS-05 | Replace 503 Admin lifecycle routes and connect students/orders/attempts/retry/refund/solutions with server RBAC and history retention. | PARTIAL | CS-01 and API contracts; policy approvals for refund/retry/privacy. |
| CS-06 | Reconcile migrations/legacy rows; prepare reviewed additive `webb_` SQL, pre/post checks, backup and rollback; apply only to verified Development after explicit approval. | Read-only status confirms 001–008 applied; 009/010/011 pending; none applied | Final contracts; pause before any migration apply absent per-migration approval and backup/restore proof. |
| CS-07 | Import approved real content transactionally; run CS2 Live Draft→Review→Publish, revision, hash/readback and Student journey. | **BLOCKED BY EXTERNAL DATA / APPROVAL** | Requires signed/approved source package; never fabricate/seed content. |
| CS-08 | Run full final automated, Browser/API/DB, WebA and Production Readiness gates; resolve only evidence-backed failures. | NOT COMPLETE | CS-04–07; cannot call Production Ready with any critical gate blocked. |

## Owner Direction Addendum — Full Dynamic Exam Platform (2026-11-01)

This approved direction extends the existing CS-02/03/04/05/08 contracts; it does not create a parallel phase or authorize repeating passed CS-00/01 work. Classification, content authoring, publication, commerce, entitlements and runtime must be data-driven. No generic business rule may branch on names such as `tgat1`, `tpat3`, `math1` or `netsat`.

### Required hierarchy and capabilities

`Exam Family → optional Subject Group → Subject → Exam Set/Collection → immutable Exam Version → Version Parts → Sections → Questions or explicit PDF Answer Slots → version-bound Answer Keys, Scoring Algorithm, Solutions and Review`. Products, Offers and Bundles reference selected Subjects/Sets/Parts/Published Versions with explicit entitlements. Admin-managed Publication/Sale states support Coming Soon without hardcoded family pages. TGAT is a Legacy Preset/configuration; the family catalog must also allow Admin-created TPAT (5 subjects), A-Level (16), NETSAT (7) and arbitrary future families. Counts, durations, prices, policies and ordering are configuration, not engine constants.

### CS scope extensions and order

- **CS-02:** add family/group/subject/set/section administration and Live persistence; versioned structured content blocks and response definitions; registry-backed render/validate/score capability versions; explicit unsupported-capability publication errors; Question Bank, key/scoring/solution revisions, import preview/errors/idempotency, and PDF Slots (migration-gated). Mixed response types within a Part are supported. Do not publish a question unless its renderer, validator, scoring handler and required media capabilities are registered and version-pinned.
- **CS-03:** bind all media/PDF/solution artifacts to version/part/section/purpose; hash manifest and atomic upload; distinct student vs reviewer/admin visibility; rights/source metadata and immutable revision. No production storage PASS before durable-provider backup/restore proof.
- **CS-04:** generic catalog→commercial selection→checkout→entitlement→version-pinned exam→save/resume/submit→score/manual-review/result/solution/history. Support part/full exam and cross-subject Bundle plans with explicit time and entitlement allocation; keep Live fail-closed and secrets server-side.
- **CS-05:** Live Admin management for classification, blueprint, content, scoring, review, publication, commerce/access, exam settings, student progress/results/reporting and lifecycle. Enforce WebB RBAC, ownership, approved state transitions, idempotency and audit history server-side; leave policy-sensitive mutation disabled until approved.
- **CS-08:** compatibility matrix: TGAT composite and TGAT3 scoring; TPAT five subjects and part-only entitlement; TPAT4 image prompts/options; A-Level 16 subjects and mixed choice/numeric Math; NETSAT seven subjects and grouped results; future-family Admin creation; Full Exam/Bundle allocation; Draft-change isolation from Published/History. Use isolated fixtures for technical proof only, never CS-07 live content proof.

### Contract decisions

1. Use stable IDs and additive `webb_` schema; foreign-key ownership and `RESTRICT` retention preserve WebA and legacy history. Published Version snapshots and algorithm versions are immutable.
2. Generic response types: single/multiple choice, numeric with precision/tolerance, short text, linked/grouped, and manual grading. Content types require explicit renderer/rights validation (rich text, image, table, formula, shared stimulus/diagram; audio/media only after capability/security validation). Unknown type or algorithm fails validation and blocks publication; never defaults to auto-score.
3. Scoring supports exact/partial/weighted/ranked/linked and section/part/exam aggregation, but must be defined by version-bound schemas and policies. New families cannot change old algorithms or historical results. Solutions and keys are separately authorized and excluded from student pre-submit projections.
4. Composite exams reference existing Published Versions/Parts instead of copying their Questions. A reviewed Blueprint determines counts/durations; server validates configured totals and entitlement coverage.
5. Schema changes require reviewed SQL diff, verified Development target, pre/post checks, restorable backup, rollback/forward-repair decision and explicit migration approval before apply. Existing candidate Answer Slot migration 009 remains unapplied. Candidate taxonomy migration 010 adds only WebB family/group/subject tables and a nullable subject FK on existing WebB Exam Sets; it performs no backfill.

### First implementation checkpoint

On 2026-11-01, CS-02 introduced schema-versioned structured content while preserving schemaVersion 1. SchemaVersion 2 accepts explicit rich-text, math, image, table, choice-set and shared-stimulus references; response definitions include choice, numeric, short-text, linked and manual. Admin Question Draft form authors v2 basic response types; advanced content blocks use the validated import path. The versioned scoring registry includes exact-match, numeric-tolerance, weighted-multiple and manual-review handlers. Schema-v2 response validation and registered scoring are wired into Attempt submission, and Publication validates registered algorithm/version. Unknown algorithms fail closed. Manual grading publication remains blocked because persisted Pending Review result-state is not modeled. V2 key/scoring authoring, Student renderer, Live API/DB/browser proof remain incomplete. Candidate migrations 009/010/011 are pending. Read-only database checks succeeded outside the sandbox and confirmed DB identity/status/row counts; backup/restore and authenticated API/Browser readback remain unverified. These contracts are not evidence of a complete dynamic platform or approved live content.

### Dynamic-platform acceptance matrix (technical status at latest checkpoint)

| Requirement | Current evidence | Status |
|---|---|---|
| TGAT Full: 3 Parts and aggregate score | Existing TGAT legacy scoring and version pins; no fresh full runtime verification | IMPLEMENTED + NOT VERIFIED |
| TGAT3 multi-answer / partial / graded / linked | Existing TGAT3 rules and versioned legacy scorer; no regression from v2 branch targeted; full browser not run | PARTIAL |
| TPAT 5 Subjects / dynamic Parts; TPAT2 subtest and TPAT4 images | taxonomy schema candidate only; no Admin CRUD/runtime | BLOCKED BY MIGRATION / NOT IMPLEMENTED |
| A-Level 16 Subjects and mixed choice/numeric | v2 numeric/choice contracts and scoring tests; no Admin CRUD or complete mixed runtime | PARTIAL |
| NETSAT 7 Subjects/grouping/results | taxonomy schema candidate only | BLOCKED BY MIGRATION / NOT IMPLEMENTED |
| Custom new Family without code branches | schema candidate has no hardcoded names; no Admin CRUD | NOT IMPLEMENTED |
| PDF explicit Answer Slot mode | migration 009 candidate; no runtime/API slot read/write integration | BLOCKED BY MIGRATION |
| Structured rich content | v2 strict contract + basic Admin Draft form + scoring submission; advanced blocks use import; Student renderer incomplete | PARTIAL |
| Versioned scoring / historical isolation | score revision is persisted and attempt-pinned; v2 scorer uses pinned rows; only domain tests, no DB E2E | PARTIAL |
| Product/Offer/Bundle/Entitlement | existing Product/Offer/Set and student entitlement flows; Subject/Part/Version bundle targeting not complete | PARTIAL |
| Live vs Mock failure boundary | CS-01 technical PASS; browser pending | IMPLEMENTED + VERIFIED (technical) |

### Migration approval package summary

| Candidate | Scope / order | Read-only checks and current disposition | Recommendation |
|---|---|---|---|
| 009 PDF Answer Slots | Depends on applied 008 `webb_exam_version_parts` unique `(examVersionId, partId)`; adds only `webb_exam_answer_slots`, checks, indexes and WebB guards; no inferred/backfilled slots | SQL reviewed against Prisma model. Read-only query confirms local Development target `studyunith_gatpat_a_next`, PostgreSQL 17.4, 008 applied, 009 absent, and relevant existing WebB rows/FKs. Backup/restore verification remains NOT VERIFIED. Rollback only while no slots have been authored; otherwise forward repair. | **Approval required, NOT APPLIED.** Apply only after backup/restore proof and explicit 009 approval. |
| 010 Family/Group/Subject | Depends on existing `webb_exam_sets`; independent of 009 at SQL level | Read-only status confirms absent. Additive WebB taxonomy tables plus nullable `webb_exam_sets.subjectId` and restrictive FK; no backfill/WebA DDL. Backup/restore remains unverified. | **Approval required, NOT APPLIED.** Recommend after 009 to preserve prepared order; rollback only before taxonomy rows/subject links, otherwise forward repair. |
| 011 System Settings | Independent of 009/010; requires existing shared `User` table | Read-only status confirms absent. Creates only `webb_system_settings` with JSONB value and restrictive `updatedBy` FK to existing User; no User DDL or seed. Backup/restore remains unverified. | **Separate approval required, NOT APPLIED.** Can be applied independently after its own backup/restore and precheck approval; rollback only while no settings exist, otherwise forward repair. |
| 010 Exam Taxonomy | Strict migration order follows 009; adds Family/Group/Subject, enum and nullable `webb_exam_sets.subjectId`, Restrict FKs; no backfill | Prisma SQL reviewed against model. No WebA tables or existing rows changed by SQL. Same DB identity/status/count/backup checks unavailable. Rollback only before taxonomy rows/mappings; otherwise forward repair. | Apply after 009 and its post-checks, once the same DB/backup/SQL gates pass. No seed or TGAT/TPAT/A-Level/NETSAT rows are included. |

No candidate migration has been applied. Approval must identify the Development DB and explicitly approve the reviewed 009 then 010 sequence. No migration command that writes is authorized by this package.

Read-only approval queries to run only after the owner identifies the Development target:

```sql
SELECT current_database(), inet_server_addr(), inet_server_port();
SELECT migration_name, finished_at, rolled_back_at, logs
FROM public._prisma_migrations ORDER BY migration_name;
SELECT to_regclass('public.webb_exam_answer_slots') AS answer_slots,
       to_regclass('public.webb_exam_version_parts') AS version_parts,
       to_regclass('public.webb_exam_sets') AS exam_sets,
       to_regclass('public.webb_exam_versions') AS exam_versions;
SELECT 'webb_exam_sets' AS table_name, count(*) FROM public.webb_exam_sets
UNION ALL SELECT 'webb_exam_versions', count(*) FROM public.webb_exam_versions
UNION ALL SELECT 'webb_exam_version_parts', count(*) FROM public.webb_exam_version_parts
UNION ALL SELECT 'webb_exam_questions', count(*) FROM public.webb_exam_questions
UNION ALL SELECT 'webb_exam_version_artifacts', count(*) FROM public.webb_exam_version_artifacts
UNION ALL SELECT 'webb_answer_key_revisions', count(*) FROM public.webb_answer_key_revisions
UNION ALL SELECT 'webb_scoring_revisions', count(*) FROM public.webb_scoring_revisions
UNION ALL SELECT 'webb_attempts', count(*) FROM public.webb_attempts
UNION ALL SELECT 'webb_exam_results', count(*) FROM public.webb_exam_results;
```

Before approval, capture the same counts and relevant FK/unique-index definitions before and after a custom-format WebB-only backup; restore that backup into an isolated scratch database and compare counts. After 009, verify the new table/constraints/triggers and that every prior count is identical. After 010, verify the new taxonomy tables/FKs, `subjectId` remains NULL for pre-existing sets, and every prior count remains identical. A backup file without a successful isolated restore is not backup verification. Stop if the actual host/database is not the owner-approved Development target or any predecessor migration is missing/unexpected.

