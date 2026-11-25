# WebB Live API Readiness — LIVE-API-READINESS-01

**Inspection date:** 2026-11-02  
**Initial inspection baseline:** API Source 80/107 (74.8%)
**Latest source checkpoint:** API-CLOSEOUT-30, API Source 84/107 (78.5%)
**Formal Runtime:** 0/107  
**Security Gate:** CLOSED. No authenticated sessions or runtime tests were used in this inspection.

## Runtime data-source configuration

- `src/components/webb/webb-runtime-mode.ts` returns `true` unconditionally. There is no WebB live/mock environment flag. This selects Live branches where a component has one; it does not connect every feature. Screens still reading local mock stores/fixture projections remain non-live even while this function returns true.
- `webbAdminRequest` and the Student request helper use same-origin fetch, `cache: "no-store"`, and throw on HTTP/body failures when the unconditional Live mode is active. A mock fallback branch exists in source but is unreachable with the current mode function. Do not enable a mock fallback.
- `Payment Simulator` is the sole business simulation exception. The source checks `NODE_ENV`, `WEBB_PAYMENT_SIMULATOR_ENABLED`, and `WEBB_PAYMENT_SIMULATOR_STUDENT_IDS`; production is rejected. Actual environment values were not read.
- Other source-read environment names: `DATABASE_URL`, `DB_POOL_MAX`, `DB_IDLE_TIMEOUT`, `WEBB_GLOBAL_SALES_OPEN`, `WEBB_DEVELOPMENT_ARTIFACTS_DIR`, `WEBB_STUDENT_SESSION_SECRET`, `NEXTAUTH_SECRET`, `AUTH_SECRET`, and `NODE_ENV`. Values were not inspected. Proxy source has a template fallback when shared auth secrets are absent; confirm secure environment configuration before Production.
- These are observed source names only. No flag was changed or inferred as enabled.

## Feature Matrix (24 Admin + 9 Student)

Codes: **API** A=active source route, P=partial/incomplete, M=missing. **UI** C=consumer found, P=partial/indirect consumer, N=no consumer identified. **DB** R03=read-only API/DB evidence in `RUNTIME-READ-03`; S=source only/no runtime read or write evidence; N/A=no API. **Browser** P=prior limited evidence, H=historical evidence only, U=unverified. These are independent gates; source/API existence is not formal completion.

| ID / Feature | API | UI consumer (source) | DB read/write evidence | Browser evidence |
|---|---:|---|---|---|
| ADM-01 Dashboard | A | P — pending-ticket and pending-payment KPIs read Dashboard GET; other metrics still use Orders/Students/Attempts | RUNTIME-READ-08 aggregate read only | U — current consumer reload pending |
| ADM-02 Students | A | C — `WebBAdminDemo` sends current filters/page; existing screen consumes API rows and pagination | R03 GET; current query parity/write untested | P — earlier Students E2E; current query/reload not reverified |
| ADM-03 Taxonomy | A | N — `AdminTaxonomyScreen` exists but is not wired into the restored Exam Catalog route | R03 GET; writes untested | H — prior taxonomy result does not represent current restored screen |
| ADM-04 Catalog/products/offers | A | P — catalog hook feeds Products/Trial/Real screens; restored `/exam-catalog` still uses nested local `CatalogFamily`, and current flattened API omits existing family/part content fields | Prior scoped read only; no write test | P — Products screen only |
| ADM-05 Sets/parts | A | C — `AdminExamVersionPanel` uses parts APIs | S | U |
| ADM-06 Versions | A | C — version store used by authoring panel | S | U |
| ADM-07 Questions | A | C — authoring panel loads/saves questions | S | U |
| ADM-08 Structured Import | A | C — authoring panel calls Preview/Commit | S | U |
| ADM-09 PDF artifacts | A | C — Live Admin Draft artifact row opens the existing protected Draft-only PDF GET; Student delivery remains policy-blocked | S | U |
| ADM-10 Answer Slots | A | N — no active UI consumer identified | S | U |
| ADM-11 Answer Keys/Scoring | A | C — version content save/load path | S | U |
| ADM-12 Review/Publish | P | P — publish path exists; independent Review lifecycle/decision policy is incomplete | S | U |
| ADM-13 Bundles | M | N | N/A | U |
| ADM-14 Orders | A | C — screen sends Search/Status/Date/Page and consumes GET pagination | R03 + RUNTIME-READ-10 are historical; current query parity pending | U — post-integration Browser verification pending |
| ADM-15 Payments | A | N — Payments screen still uses local webhook/provider projections; no payments GET consumer identified | S | U |
| ADM-16 Attempts | A | C — attempts screen reads and uses the existing hide-result action | S | U |
| ADM-17 Approvals/retry | P | C — global list sends Search/Status/Page to API; Product/Set detail filter mapping is unavailable | S | U |
| ADM-18 Refund/revoke | M/P | N — no complete refund/revoke contract | N/A | U |
| ADM-19 Results/reports | A | C — standalone Results screen consumes `/api/webb/admin/results`; embedded authoring flow remains separate | R03 + RUNTIME-READ-10 GET are historical; new query parity pending | U — Security Gate closed; post-change reload pending |
| ADM-20 Solutions | M | N — no active solution API identified | N/A | U |
| ADM-21 Finance | A | P — view derives from Orders projection; Finance aggregation GET has no consumer identified | S | U |
| ADM-22 Admin roles | A | C — Admin Users screen now reads persisted role/membership projection and uses access PATCH | S; writes untested | U — post-integration Browser verification pending |
| ADM-23 Settings | A | C — Live Settings screen loads/saves existing allowlisted keys | R03 GET; writes untested | P — prior read/reload only |
| ADM-24 Audit | A | C — `WebBAdminDemo` loads audit API for the screen | R03 GET; writes not exercised | U |
| STD-01 Auth/profile | A | P — login/register/session/logout/password/profile APIs have consumers; local mock-session bridge remains in guards/navigation | S | U |
| STD-02 Browse/catalog | A | P — catalog API is consumed by Live Checkout; main browse/catalog projection still includes fixture/mock sources | S | U |
| STD-03 Orders/checkout | A | C — Live Checkout creates and reads orders | S | U |
| STD-04 Payment Simulator | A | C — Live Checkout calls the Development-only simulator | S; mutation flow not tested | U |
| STD-05 Entitlements | A | C — enrollment/purchases uses entitlements and orders APIs | S | U |
| STD-06 Attempts/runtime | A | C — Live Exam Entry/Runtime use load/start/save/submit APIs | S | U |
| STD-07 Submit/scoring/results | A | C | S | U |
| STD-08 History/ranking/solutions | P | P — Student Overview now consumes persisted Attempt history; result/rank fields are consumed; Live Ranking/Solutions remain restricted/placeholder | S | U |
| STD-09 Retry/refund request | M/P | N — no complete Student retry/refund API | N/A | U |

**Runtime evidence carried forward:** RUNTIME-READ-03 verified authenticated GET 200 and PostgreSQL parity for Students, Taxonomy, Orders, Results, Settings and Audit. Orders and Results each had zero rows; real-record filters and non-empty pagination are unproven. No DB writes were tested for any of the 33 features. Formal Runtime remains 0/107. Browser test execution remains blocked by the Security Gate.

## Dependency-led execution batches

Each batch is gated independently. Development write verification requires an Owner-approved, isolated disposable database restored from an accepted backup; do not use the shared WebA/WebB Development database for mutation tests. Prefer immutable fixtures in that isolated DB. Rollback is to discard the isolated clone and recreate it from backup; do not delete or rewrite historical rows in the shared/original DB. If isolation, authorized identities, or policy acceptance is unavailable, keep that batch blocked.

| Batch | Scope / dependency | Acceptance | Test data | Owner approval / rollback |
|---|---|---|---|---|
| 0. Security + environment gate | Before any authenticated test | Owner confirms remediation; a fresh local session is available without sharing secrets; verify Development target and sanitized diagnostics | No data | Owner confirms chosen session containment; do not modify Shared Login/secrets. No runtime test before approval. |
| 1. Identity + read foundations | STD-01, ADM-02, ADM-03, ADM-04, STD-02 | Auth/session ownership; Student read/profile contract; taxonomy/catalog GETs populate existing consumers while preserving UI; ownership/RBAC; API/DB/read/reload parity | Existing read-only rows; no new data needed | Owner approves local API-consumer wiring where screen behavior changes. For writes, dedicated disposable account and isolated DB; discard clone on rollback. |
| 2. Orders + Payment Simulator | STD-03 → STD-04 → ADM-14/15/21 | Create order from persisted catalog; simulator outcome and replay contract; Admin read projections; no settlement claims; DB readback of Order/Purchase/Audit | Dedicated Student, known catalog Offer/Set, disposable pending order | Confirm simulator policy/outcomes, allowed test identity env, no production; isolated DB clone. Discard clone; never reverse by mutating historical shared rows. |
| 3. Entitlement + Exam Runtime | STD-05 → STD-06 → STD-07 | Paid order grants persisted entitlement; ownership; version-pinned attempt load/start/save/submit; scoring/result snapshots and reload parity | Dedicated account + paid test order + approved Published version with valid content | Approve attempt duration/expiry, retry, publication/scoring expectations. Isolated DB and immutable Published fixture; discard clone. |
| 4. Exam Authoring | ADM-05–12, plus ADM-03/04 data dependency | Draft Parts/Versions/Questions/Import/Answer Slots/Key/Scoring; validation, RBAC, preview hash, commit/readback; review/publish only under approved lifecycle | Disposable Draft Version/Part and import payload; artifact fixture | Approve Reviewer roles/decision lifecycle, artifact storage/retention/release. Published fixtures are immutable; discard clone. Schema approval required if current model/API is insufficient. |
| 5. Admin operations + reporting | ADM-01, ADM-16/17/19/22/23/24 | Connect actual Dashboard/Results/Finance/Payments/Approvals/Roles/Audit consumers; exact filters and safe projections; supported actions and audit readback | Read-only fixtures first; per-action disposable rows only in isolated DB | Approve action/state matrix, approval/retry binding, Finance basis/formula, settings keys, role scope. No inferred policy; discard clone. |
| 6. Remaining policy/schema domains | ADM-13/18/20 and STD-08/09 plus remaining ADM/STD gaps | Implement only after explicit acceptance and separate schema approval | Isolated fixtures matching approved model | Owner decides Bundles, refund/revoke, Solutions release/access, ranking/ties/privacy, retries. No work before decision. |

## Readiness separation and first safe implementation

- **Development:** Source exists broadly; the six Admin GETs have historical authenticated/API/DB evidence. Full Live readiness is **not ready**: five screen Browser gates remain open, many API consumers are missing/partial, all write readbacks are pending, and Orders/Results lack populated rows for meaningful filtering/pagination evidence. Security Gate is CLOSED.
- **Production:** **NOT READY.** No full 33-feature production evidence, operational backup/restore and incident gate for this runtime, role matrix, write/replay verification, approved content/release policies, or WebA regression evidence. Payment Simulator is source-disabled in production. Do not infer env values from local source.
- **First safe implementation candidate after this inspection:** connect the existing Admin Results read API to its existing Results data model without changing markup/layout, then add source/consumer contract tests. This is not authorized in the current Source Inspection Only round; get explicit Owner approval for this component/data-source change first. A tests-only source step can be done sooner, but cannot claim a Live feature or promote Runtime without security remediation and authorized runtime evidence.

## Source references inspected

`WEBB_0_TO_100_TRACKER.md` Capability Audit/Remaining Gaps; `webb-runtime-mode.ts`; `webb-client-api.ts`; `admin/webb-admin-api.ts`; `WebBAdminDemo.tsx`; `WebBAdminContentScreen.tsx`; `AdminExamVersionPanel.tsx`; `AdminSettingsScreen.tsx`; `AdminSettingsLiveScreen.tsx`; `AdminTaxonomyScreen.tsx`; `useWebbAdminCatalog.ts`; Student `LiveCheckout`, `LivePurchases`, `LiveExamEntry`, `LiveExamRuntime`, `StudentProfile`, `StudentResults`; active `src/app/api/webb` route inventory; `catalog-service.ts`, `artifact-storage.ts`, `student-session-core.ts`, payment route, and `proxy.ts`. No runtime or session files were read.
