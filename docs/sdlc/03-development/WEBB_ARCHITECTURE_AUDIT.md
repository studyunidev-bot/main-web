# WebB Full Project Architecture Audit (0–100)

**Audit date:** 2026-11-01  
**Scope:** WebB current source and its direct shared boundaries. Read-only except for this report.  
**Recommendation:** **NOT READY** for Phase 3 API/PostgreSQL implementation without boundary, server authorization, persistence, and versioned data model work.

## Executive summary

**Architecture Quality: 52/100.** This score describes the architecture visible in the current source. It is separate from Production Readiness: **Production Readiness is NOT READY** because the active API routes return HTTP 503, WebB authentication/roles are client-side demo state, the Prisma schema does not bind catalog or exam history to versions, and important history relations cascade delete.

There is a useful start to a domain boundary: catalog readiness, exam version contracts, version authoring, artifact hashing, scoring validation, and several Admin projections are in focused modules. Those modules are not yet the system-wide source of truth. Student/Admin flows still read and write browser storage through several separate paths; API clients fall back to mock data; API route handlers are placeholders; and the Admin shell plus core store remain large state owners.

The audit did not edit source, Prisma, API routes, tests, or runtime data. No tests, build, database, or Browser E2E were run for this audit. Previously recorded test results in the Feature Parity/Route Audit are historical evidence only, not a fresh verification. Graphify output was used to locate modules and dependency relationships, then checked against source. A separate static import scan examined 192 TypeScript files inside the WebB route, component, API, and server roots; it found no static import cycles among those files. It did not include every shared module imported from outside those roots and does not rule out cycles crossing those modules or dynamic/runtime cycles.

## 1. Current architecture map

```text
Next App Router (/webb/**)
  ├─ Student pages → Student screens/flows
  │    ├─ demo-store.ts and separate mock-* helpers
  │    ├─ catalog-readiness.ts / exam commands / scoring helpers
  │    └─ localStorage (orders, profiles, attempts, results, settings)
  └─ Admin pages/layout → WebBAdminDemo and focused Admin screens
       ├─ useAdminMockData + admin mutations/projections
       ├─ catalog-store + exam-version-store
       ├─ localStorage (Admin entities and Version manifests)
       └─ IndexedDB adapter (local Development PDF bytes)

WebB API route handlers → currently HTTP 503 placeholders
  └─ separate *.prototype.ts files (not the active route handlers)

Prisma server client → PostgreSQL-capable configuration exists
  └─ current WebB schema covers Student/Order/Purchase/Attempt/Result,
     but not Offers or immutable Exam Versions and their revision data
```

Evidence: the route inventory contains Student and Admin pages under `src/app/webb/**` and active route handlers under `src/app/api/webb/**` (`WEBB_ROUTE_AUDIT.md`, Route Matrix). `WebBAdminDemo` owns many Admin collections and screens ([WebBAdminDemo.tsx:132](../../../src/components/webb/WebBAdminDemo.tsx#L132)); `demo-store.ts` owns canonical mock order/purchase operations ([demo-store.ts:400](../../../src/components/webb/demo-store.ts#L400)). Catalog readiness is a focused domain module ([catalog-readiness.ts:47](../../../src/components/webb/student/catalog-readiness.ts#L47)); Version validation and authoring are in `exam-version-contract.ts` and `admin/exam-version-store.ts` ([exam-version-contract.ts:137](../../../src/components/webb/student/exam-version-contract.ts#L137), [exam-version-store.ts:74](../../../src/components/webb/admin/exam-version-store.ts#L74)).

## 2. Dependency graph and circular dependencies

### Main dependency paths

| Entry/consumer | Domain or state dependency | Persistence/runtime boundary |
|---|---|---|
| Student catalog and checkout | `demo-store.ts` → `catalog-readiness.ts`, catalog data, Product/Set state | Browser mock storage; API helpers exist but active routes return 503 |
| Student exam | `WebBExam.tsx` → demo purchase/attempt state and exam-state helpers | Browser localStorage; score/result snapshots are mock-owned |
| Admin catalog/content | `WebBAdminDemo.tsx` → `useAdminMockData`, mutations, catalog store, screen components | Browser localStorage and IndexedDB for artifacts |
| Admin Version publication | `WebBAdminContentScreen.tsx` → `exam-version-store.ts` → Version contract + artifact adapter | Version metadata in localStorage; PDF bytes in local IndexedDB |
| API/Database | API client helpers → `/api/webb/**`; `src/server/webb/prisma.ts` → Prisma/PostgreSQL | Active handlers are unavailable placeholders; Prisma models lack the Version/catalog graph |

### Cycles

**No static import cycle was found** among the 192 TypeScript files within the WebB route/component/API/server roots. Graphify's relationship output was consistent with one-way references among the examined Version modules, but it is heuristic and did not provide a complete cycle proof by itself. The scan did not include shared modules outside those roots; dynamic imports, runtime event/listener loops, and shared-storage coupling are outside this static result.

### Coupling and oversized owners

- `WebBAdminDemo.tsx` is 1,407 lines and owns route state, permissions presentation, many Admin collections, filters, and screen composition.
- `WebBAdminContentScreen.tsx` is 1,317 lines and combines content forms, publication UI, and Version panel integration.
- `demo-store.ts` is 1,334 lines and combines profiles, orders, purchases, attempts, scoring/result helpers, and storage operations.
- Some decomposition exists (`admin/*Screen`, projections, mutations, catalog readiness), so the path forward is extracting one state/domain owner at a time while retaining current screens and behavior.

Severity: **High** for change coupling and review cost; **Medium** for static cycle risk (no cycle observed).

## 3. Architecture score (52/100)

| Category | Score | Status | Evidence and finding | Severity / impact / minimal direction |
|---|---:|---|---|---|
| 1. Project Structure & WebA/WebB Isolation | **6/10** | PARTIAL | WebB has route and component namespaces. However shared `SigninWithPassword.tsx` imports `webb/admin/mock-access.ts`; shared Header and Sidebar also import WebB helpers ([SigninWithPassword.tsx:3](../../../src/components/Auth/SigninWithPassword.tsx#L3), [header/index.tsx:3](../../../src/components/Layouts/header/index.tsx#L3), [sidebar/index.tsx:3](../../../src/components/Layouts/sidebar/index.tsx#L3)). These files are modified in the current tree. | **High** boundary risk; no WebA regression is established by this source audit. Move the WebB callback behavior behind a route-scoped adapter so shared components do not depend on WebB modules. |
| 2. Component Architecture & Reusability | **6/10** | PARTIAL | Admin uses focused screen/table/select primitives, but the three large owners identified above still combine state, actions, and rendering. `WebBAdminContentScreen.tsx` directly wires Version Store and artifact storage to its UI ([line 15–17](../../../src/components/webb/WebBAdminContentScreen.tsx#L15), [line 211](../../../src/components/webb/WebBAdminContentScreen.tsx#L211)). | **Medium** feature maintenance cost; extract application operations incrementally, preserve existing screen and UI primitives. |
| 3. Domain Services & Single Source of Truth | **10/15** | PARTIAL | Offer readiness is centralized in `catalog-readiness.ts` and called from `demo-store.ts` ([catalog-readiness.ts:47](../../../src/components/webb/student/catalog-readiness.ts#L47), [demo-store.ts:921](../../../src/components/webb/demo-store.ts#L921)). Version contract and publication validation are also focused modules. Yet order/attempt lifecycle, Admin mutations, and mock persistence are still concentrated in `demo-store.ts`; API services do not provide the same domain behavior. | **High** consistency risk as adapters are added; keep domain operations adapter-independent and make both mock/API paths call them. |
| 4. State Management & Data Consistency | **5/10** | PARTIAL | State is split across `useAdminMockData`, `demo-store`, `mock-storage`, and direct Student `localStorage` helpers; 13 WebB files reference localStorage/IndexedDB. Version metadata is stored in localStorage ([exam-version-store.ts:45](../../../src/components/webb/admin/exam-version-store.ts#L45)); artifact bytes use IndexedDB ([exam-artifact-storage.ts:54](../../../src/components/webb/exam-artifact-storage.ts#L54)). | **High** data consistency and multi-tab durability risk; introduce repository interfaces per domain and retain a Mock adapter, rather than adding another store. |
| 5. Versioning, Manifest & Historical Data Integrity | **8/15** | PARTIAL | Manifest includes version identity, revision references and hash; publication revalidates the manifest and artifacts ([exam-version-contract.ts:15](../../../src/components/webb/student/exam-version-contract.ts#L15), [exam-version-store.ts:202](../../../src/components/webb/admin/exam-version-store.ts#L202)). This is Development browser storage. Prisma order items have Product/Set only, and purchase/attempt/result models have no Exam Version, answer-key, scoring, or snapshot fields ([schema.prisma:463](../../../prisma/schema.prisma#L463), [schema.prisma:476](../../../prisma/schema.prisma#L476), [schema.prisma:498](../../../prisma/schema.prisma#L498), [schema.prisma:515](../../../prisma/schema.prisma#L515)). | **Critical** historical correctness risk for production persistence; define additive relations and immutable snapshots before migrating. Keep legacy records `legacy-unknown`. |
| 6. API, Prisma, Repository & Database Architecture | **4/15** | FAIL | Prisma client/pool abstraction exists ([prisma.ts:1](../../../src/server/webb/prisma.ts#L1)), but active Student/Admin handlers return 503 (for example [catalog route:3](../../../src/app/api/webb/catalog/route.ts#L3), [orders route:3](../../../src/app/api/webb/orders/route.ts#L3)). API prototypes are separate files. `NEXT_PUBLIC_WEBB_DATA_SOURCE` checks and API client functions exist, but helpers return `null` on failures ([webb-client-api.ts:6](../../../src/components/webb/webb-client-api.ts#L6), [webb-client-api.ts:17](../../../src/components/webb/webb-client-api.ts#L17)); no repository interface currently unifies these paths. | **Critical** production data path is absent; finish contracts, real handlers, server validation, transactions, and integration tests before production use. |
| 7. Authentication, Authorization & Security | **3/10** | FAIL | Student session and Admin identity/role are localStorage demo flags ([mock-session.ts:2](../../../src/components/webb/student/mock-session.ts#L2), [mock-access.ts:1](../../../src/components/webb/admin/mock-access.ts#L1)). `AdminSection` applies role-based UI visibility, but it is client-side ([AdminSection.tsx:133](../../../src/components/webb/admin/AdminSection.tsx#L133)); current API routes are unavailable, so no server-side permission enforcement is present in the active WebB path. | **Critical** unauthorized direct API access once handlers become active; add server-side authentication, resource ownership, and role/action checks before exposing mutations. |
| 8. Routing, Navigation & Feature Parity | **4/5** | PARTIAL | Route Audit identifies 32 WebB page files and records prior Browser evidence for selected routes/history, but explicitly lists route contexts and session behaviors still pending. Current route structure keeps Student/Admin URLs under `/webb`. | **Medium** parity risk; retain route aliases and URL state; verify the remaining deep links when Browser harness is available. |
| 9. Unit, Integration, E2E & Regression Coverage | **4/7** | PARTIAL | Focused WebB unit/domain test files exist, including `tests/webb/domain-integration.cjs`, `admin-exam-version-authoring.test.mjs`, and `exam-artifact-storage.test.mjs`. Feature/Route audit records earlier automated passes. CS2 Browser evidence remains outstanding, and this audit did not rerun tests. | **High** persistence/runtime confidence gap; keep domain tests and add real-browser storage/publication tests plus API/database integration tests as adapters arrive. |
| 10. Maintainability, Dependency Cycles & Extensibility | **2/3** | PARTIAL | No static import cycles in the scoped scan. Domain/UI modules are increasingly separated, but large state owners and direct browser persistence remain. | **Medium** change cost; extract only along stable ownership seams, avoid a broad rewrite. |

**Total: 52/100.** The score rewards existing focused domain modules and route decomposition, but does not award production-readiness credit for inactive API prototypes or browser-only persistence.

## 4. Production Readiness Gaps

1. **Active WebB API is not implemented.** All current `/api/webb/**` route handlers examined return 503; prototype files do not make the routes live.
2. **No server authorization boundary for WebB mutations.** Current Student/Admin identity and role flags are browser-controlled demo state. UI permissions are not a substitute for server checks.
3. **No persistent version contract in Prisma.** The schema has no Offer or Exam Version entities/references, nor version-bound Answer Key, Scoring, Review, Manifest, or Artifact records.
4. **History can cascade-delete.** Student → Order/Purchase, Order → OrderItem/Purchase, Purchase → Attempt/Result, and Attempt → Result include `onDelete: Cascade` in the Webb models ([schema.prisma:446](../../../prisma/schema.prisma#L446), [schema.prisma:466](../../../prisma/schema.prisma#L466), [schema.prisma:479](../../../prisma/schema.prisma#L479), [schema.prisma:502](../../../prisma/schema.prisma#L502), [schema.prisma:518](../../../prisma/schema.prisma#L518)). This conflicts with the stated retention requirement unless deletion is restricted or history is retained independently.
5. **Mock-to-live selection is incomplete.** API helper functions catch all failures and return `null`, enabling fallback paths; active routes currently return 503. A live-mode failure must not silently create mock orders or diverge data ownership.
6. **Browser data is not production durability.** localStorage is used for orders, profiles, attempts, and Admin state; IndexedDB is explicitly local Development artifact storage. Neither supplies server-side access control or cross-device persistence.
7. **Server-side price/ownership/idempotency are unverified/unimplemented in active routes.** Checkout rules must use authoritative Product/Offer data and transactionally pin version and price.
8. **No database or critical-journey E2E evidence is current in this audit.** No Database or Browser run was performed here.

## 5. Top 10 architecture risks

| Rank | Risk | Severity | Consequence |
|---:|---|---|---|
| 1 | Admin authentication/permissions exist only in client-controlled demo state | Critical | API mutations could be called directly once endpoints are implemented. |
| 2 | Webb history relations cascade delete | Critical | Account/catalog deletion could remove Orders, Attempts, or Results. |
| 3 | Order/Entitlement/Attempt/Result lack persistent Exam Version references | Critical | Wrong-version exam or scoring and unreproducible results after updates. |
| 4 | Active API endpoints return 503 while prototypes sit outside route handlers | Critical | No live data path; UI fallback risks mock/live divergence. |
| 5 | Multiple browser storage owners and stores | High | Cross-tab, reload, corruption, and multi-device consistency differs by feature. |
| 6 | Shared Sign-in/Header/Sidebar import WebB modules | High | WebA/WebB boundaries are coupled; future changes can affect shared consumers. |
| 7 | `demo-store.ts` and Admin screen components are large orchestration owners | High | Small feature changes require broad review and risk unintended parity regressions. |
| 8 | Mock/API fallback returns `null` without a typed mode/result boundary | High | A failed live request may be confused with an empty/mock result. |
| 9 | Artifact and manifest data are local-only | High | Stable development hashes do not establish durable server storage or publication audit history. |
| 10 | Browser/API/Database coverage is incomplete for critical flows | High | Readiness, permissions, and data-integrity regressions can escape unit tests. |

## 6. Architecture to preserve

- Keep the `/webb/**` route namespace and WebB-specific page/screen modules.
- Keep the shared catalog readiness function as the single rule for offer sale eligibility; do not duplicate it in components or API handlers.
- Keep the existing Version Contract and publication validator; extend their data source rather than creating a second contract.
- Keep the content-addressed PDF identity and byte-hash verification behind the `ExamArtifactStorage` interface. IndexedDB remains a Development adapter, not production storage.
- Keep focused Admin projections/actions and shared table/select primitives. Preserve all current Admin actions and Student routes while moving ownership behind services.
- Keep Mock Payment Simulator states and legacy snapshot compatibility; do not auto-map legacy records to the latest version.
- Keep the current static import graph acyclic as modules are moved. Current audit scan found no cycles.

## 7. Refactor before Phase 3

These are prerequisites to safe Phase 3 work, not a request for a broad rewrite:

1. **Define WebB boundary from shared UI.** Move WebB-specific login/session actions into route-scoped integration so shared Auth/Layout components do not import WebB modules. Verify both `/webb` and WebA flows.
2. **Finalize repository and service contracts for core transactions.** Start with Catalog/Offer/Version, Checkout/Order/Entitlement, Attempt/Scoring/Result. The same domain functions must serve Mock and API adapters.
3. **Specify persistent Version graph and retention policy.** Include Offer→Set/Version, immutable manifest/artifact, key/scoring/review revisions, purchase pinning, attempt/result snapshots, unknown legacy and delete restrictions.
4. **Define live-mode failure behavior.** In live mode, API failure must fail visibly and safely; it must never silently write to Mock storage. Keep explicit development Mock mode.
5. **Establish server authorization/data ownership contracts before activating mutation APIs.** Client role switches are demo UX only.

## 8. Refactors that can proceed alongside Phase 3

- Split `WebBAdminDemo`, `WebBAdminContentScreen`, and `demo-store.ts` one domain at a time, with behavior-preserving tests around each extraction.
- Move direct Student `localStorage` helpers behind Mock repositories while preserving existing keys through an adapter/migration reader.
- Improve table/form reuse where an existing shared primitive is insufficient; do not replace functioning screens as a shortcut.
- Add observability and structured error results to API adapters without changing existing mock payment behavior.
- Add browser, API, and database test harnesses incrementally as the implementation becomes available.

## 9. Implementation priorities and dependencies

1. **Boundary + security contract** → route-scoped shared Auth integration; server session and authorization design.
2. **Persistent domain contract** → entity IDs, Version/revision references, retention/soft-delete and legacy-unknown policy.
3. **Repository interfaces + explicit adapters** → preserve Mock mode; ensure Live mode cannot fall back to Mock on error.
4. **Additive Prisma schema/migrations** → foreign keys, unique constraints, transactions and history-safe deletion policy. Only after the target is confirmed as isolated Development DB.
5. **Server APIs** → validate identity, ownership, current price, readiness, version, permissions, idempotency and transaction boundaries.
6. **UI adapter wiring** → migrate one Student/Admin domain at a time, retaining routes/actions/forms/filters.
7. **Versioned exam lifecycle** → purchase pin → attempt snapshot → exact key/scoring revision → immutable result, with legacy unknown handling.
8. **Verification gates** → unit/integration → TypeScript/build → Browser critical journeys → Development DB/API E2E. Do not claim Production readiness without these.
9. **Focused component extraction** alongside the above, not as a prerequisite broad rewrite.
10. **Re-score parity and architecture** after all critical flows have evidence.

## 10. Audit evidence and limitations

- Graphify was queried for WebB service, state, API, Prisma, and Version relationships; results were treated as navigation evidence and verified in source. The graph contains partially extracted Admin TSX nodes, so TSX relationships were not treated as complete.
- Static import-cycle scan: 192 `.ts`/`.tsx` files inside WebB route/component/API/server roots, no cycles found among those files. Imports crossing outside those roots, dynamic and runtime dependency cycles were not evaluated.
- Source inventory confirmed 13 WebB files referencing `localStorage` or `indexedDB`.
- Route/feature status was supplemented by `WEBB_FEATURE_PARITY_AUDIT.md`, `WEBB_ROUTE_AUDIT.md`, and `WEBB_VERSION_BINDING_AUDIT.md`; historical PASS entries remain historical, not fresh test results.
- Tests, TypeScript, Build, Browser, API, and Database were not run for this audit. Browser/Database current status: **NOT VERIFIED**.
- No direct token/cost meter was used; no token savings/cost claim is made.

## Final recommendation

**NOT READY** for Phase 3 API/PostgreSQL integration until the shared-boundary/security contract, persistent Version/history model, non-fallback Live mode, and safe delete policy are designed and implemented. The project has a viable WebB domain foundation and can reach readiness through incremental, behavior-preserving Change Sets. Do not close the CS2 runtime gate based on this architecture audit; the audit did not supply the outstanding Browser evidence.
