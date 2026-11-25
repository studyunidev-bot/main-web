# WebB Master API Completion — Owner Approval Packet

> **Status note (2026-11-03):** the 85/107 baseline and disposable-container environment below are historical. The active execution/status source is [WebB API + Browser Runtime Closeout](../../superpowers/plans/แผนหลักปิดงาน.md). Security/session freshness and Exact SQL + Exact Target approval gates remain in force unless the Owner explicitly closes or changes them.

**Prepared:** 2026-11-02
**Purpose:** Collect the security, environment, business-policy, schema, consumer, and test decisions needed to execute the existing WebB 107-capability acceptance scope continuously. This packet does not implement changes or authorize Production activity.

## 1. Current verified baseline

| Gate | Latest supported state | Evidence and limit |
|---|---|---|
| API Source | **85/107 (79.4%)** | Tracker and API-CLOSEOUT-38. The 84/107 baseline in the request is superseded by this later recorded checkpoint. Source completion is not runtime completion. |
| Formal Runtime | **0/107** | No feature is formally closed across all required runtime criteria. |
| Historical authenticated API/DB reads | **Scoped PASS** | RUNTIME-READ-03 and later RUNTIME-READ-05/06/07/08/10 records cover only named read endpoints, responses and PostgreSQL parity. They do not prove writes, CRUD, full flow, or all 107 capabilities. Reuse these records; do not repeat their already-passed reads absent a regression reason. |
| Browser | **Partial, historical, scope-limited** | Admin screens/routes were inspected in named checkpoints. API-CLOSEOUT-38 records that this execution context could not verify access to `localhost:3003`; Student protected screens lack an authorized Student session. Historical browser evidence remains scoped to its recorded build/session. |
| Database | **Historical shared Development DB reads only** | RUNTIME-READ-03 names `studyunith_gatpat_a_next.public`; Tracker identifies the WebA/WebB shared PostgreSQL service. This is not an approved write-test target. |
| Migrations | **009, 010, 011 historically applied and post-checked** | Ledger migration register; do not reapply. Current migration inventory also contains later drafts/source changes; confirm applied status by read-only migration-history/precondition checks on the eventual isolated target before any migration. |
| Production | **NOT READY** | No production deployment or production test is included in this approval scope. |

Source tests and TypeScript results recorded in API-CLOSEOUT-38 are source evidence only. They do not increase the Formal Runtime count.

## 2. Evidence already available — do not resend

- `WEBB_0_TO_100_TRACKER.md` is the current capability scorecard; `WEBB_SCREEN_API_CLOSURE.md` remains the existing screen/action checklist; `WEBB_MASTER_EXECUTION_LEDGER.md` remains the historical evidence log.
- RUNTIME-READ-03 recorded HTTP 200 for six authenticated Admin GETs and read-only PostgreSQL parity for the named rows/projections. Later checkpoints cover specific Audit, Students, Settings, Dashboard, Taxonomy, Orders and Results reads. Each remains limited to its own tested request/rows/build.
- RUNTIME-BROWSER-04 records the historical session/header exposure concern and the earlier Owner decision not to reuse the affected session. RUNTIME-READ-05 and subsequent entries record isolated fresh Admin browser state for scoped read-only tests; **state files are evidence history, not permission to reuse a stored session now**.
- RUNTIME-READ-03 and Tracker document a verified backup plus isolated restore for the named shared Development DB at that time. This is not a backup/restore verification of a future disposable test target.
- Migrations 202611010009, 202611010010 and 202611020001 are recorded as separately approved, applied and post-checked. They must not be applied again.
- The existing Catalog draft is [`WEBB_EXAM_CATALOG_MIGRATION_DRAFT.sql`](WEBB_EXAM_CATALOG_MIGRATION_DRAFT.sql). It is still marked DRAFT / DO NOT APPLY and has pre/post checks plus rollback/forward-repair notes.
- The current working tree has many pre-existing modified and untracked files. Preserve them; do not clean, reset, overwrite, or treat them as part of this packet.

## 3. Security and session requirements

### REQUIRED BEFORE EXECUTION

1. Confirm in this response that the credential-handling incident recorded as SEC-001 has been remediated: rotate the affected Development DB credential through the local approved secret process and update dependent local secret configuration. Do not send the credential or secret file in chat. No value was read for this packet.
2. Confirm that a **fresh authorized WebB Admin session** can be established locally for Development, and that Owner-side containment/remediation for the old exposed session is complete. Do not provide a cookie, JWT, header, password, storage-state file, or token. The agent must not reuse historical `.auth` files.
3. Confirm that a **fresh authorized WebB Student test session/account** can be established locally. Student routes and cross-role flows remain blocked without it. Do not provide credentials in chat.
4. At execution start, verify session freshness and role in the local browser without printing secrets. If local browser-control policy still blocks `localhost:3003`, stop only browser-dependent work, record the blocker, and continue source/API work that is independently authorized.

### REQUIRED BEFORE SPECIFIC CHANGE SET

- Read-only Admin Browser scope may reuse the previously granted Development read-only authorization, subject to fresh local Admin session and current browser-policy access.
- Full write/E2E testing requires role-correct local sessions: Admin author, Admin reviewer/publisher if separate roles are approved, Student, and Super Admin only for role/permission operations. No role escalation or RBAC bypass is allowed.
- Shared Login/WebA session invalidation is out of scope unless separately approved. Current WebB credential-version behavior does not establish Shared NextAuth JWT invalidation. Keep WebA and Shared Login unchanged.

## 4. Database and test environment requirements

### REQUIRED BEFORE EXECUTION

1. Name and approve a **disposable isolated Development PostgreSQL target** for all write tests. It must be a separate database/container/isolated clone, not `studyunith_gatpat_a_next`, not a shared WebA/WebB database, and never Production. State the target identifier (not the connection string) and confirm it contains no valuable user data.
2. Approve local provisioning/restoration of this disposable target from a verified schema-only or sanitized seed source, plus local configuration of its connection secret. Secrets stay in local environment/secret management and never in chat or evidence artifacts.
3. Authorize only the DB privileges needed for that target: schema inspection, approved migration, CRUD/E2E writes, readback, and cleanup of test-created rows **inside that disposable target only**. No cleanup/reset of repository state or shared databases.
4. Require a target-specific pre-test backup/snapshot and a restore verification before migration or broad writes. Existing shared-DB backup evidence does not satisfy this target-specific check.
5. Before any approved migration, inspect migration history and preconditions read-only; confirm the target identity; export named table counts/IDs; preserve Orders, Purchases, Attempts, Results, review/version history, audit, and immutable Published manifests. Never reapply MIG-009/010/011 or any migration already present.

### REQUIRED BEFORE SPECIFIC CHANGE SET

- **Exam Catalog draft:** the current SQL draft proposes family home fields, direct Set→Family ownership, ordering, indexes/FK/check constraints, and deterministic ordering backfill. Its preconditions expect existing columns/tables and it preserves NULL/NULL legacy Sets; it changes ownership/order projection but does not rewrite Orders, Purchases, Versions, Attempts, Results, or published manifests. Before this exact migration can be authorized, Owner must approve the exact committed SQL file and confirm that its named disposable target satisfies the preconditions. The draft also needs a review against current `schema.prisma` and actual target migration history before execution; no assumption is made that draft/schema/database are synchronized.
- Other schema candidates (Bundle composition, version-bound Solutions/release metadata, version-pinned timing/expiry, expanded review/approval/refund history, payment-event reconciliation, ranking snapshots, or settings/assets) depend on the decisions in section 5. There is no complete SQL draft for these yet. Approve the requirements and permit draft preparation; **a future exact SQL draft and target-specific approval are still required before any apply**.
- Durable PDF/artifact delivery requires a selected non-local provider and retention/backup policy before its storage/schema implementation; Development filesystem storage is not a production durability plan.

### Test data and data integrity

- Use synthetic, clearly namespaced rows generated only in the approved disposable database for CRUD, retries, failures and concurrency tests.
- Do not import fixtures, localStorage/demo content, mock questions, mock keys/scoring, PDFs, or reviewer identities as authoritative production business data. They may be test doubles only in automated unit/contract tests. Real publication acceptance also needs Owner-supplied approved content, mapping, answer keys/scoring and rights.
- Keep every test row linked to a test account/version/order/attempt; record IDs in a sanitized evidence file. Delete only test-created rows inside the disposable target if cleanup is explicitly part of its approved lifecycle.
- Verify FK/history preservation and restore procedure after each migration batch. Never mutate or delete historical shared/Production rows.

## 5. Consolidated Business Policy Decisions

For every row, choose the recommended option or state an alternative. A policy choice authorizes implementation of that behavior in source/tests, not a migration apply. Any new migration still requires exact SQL and target approval.

| ID / scope | Current behavior and missing acceptance | Recommended default | Alternatives / exact Owner decision | Likely impact / risk |
|---|---|---|---|---|
| P-01 Catalog family, subject, set, visibility | Taxonomy exists; catalog source has legacy/local family content and mapping gaps. Public catalog reports readiness but does not consistently filter inactive/unpublished/hidden taxonomy/product/offer/set states. | Keep persisted Family→Subject/Set ownership; unavailability remains explicitly marked with readiness reasons; public purchase is permitted only when existing server purchase checks pass. Never infer mappings for legacy NULL/NULL Sets. | Choose whether each `DRAFT`, `COMING_SOON`, `AVAILABLE`, `HIDDEN`, `RETIRED`, inactive, unpublished, off-sale and future/legacy state is hidden, listed non-purchasable, or purchasable; give page-specific rules for Catalog, family, subject, detail. | Consumer projections; possibly Catalog migration/mapping. Wrong choice can expose unreleased content or hide sale items. |
| P-02 Product, Offer, Set, Bundle | Product/Offer/Set are persisted; an Offer can bind several Sets but Bundle semantics/model do not exist. | Keep Product/Offer/Set as current charge units; defer Bundle unless explicitly needed. | Is Bundle in scope? If yes: composition cardinality, price owner (fixed Bundle price vs sum of Offers), discounts, per-Set entitlement, version pin per Set, availability/inventory, editing after sale. | New API and likely schema; incorrect policy causes over/undercharging or entitlements. |
| P-03 Image references, descriptions, ordering, flow, Part settings | Some taxonomy/catalog copy and images are local/legacy; Part settings live in version-bound `metadataSnapshot`; some data lacks persisted authoritative field/consumer. | Use current schema and version-bound metadata. Persist only fields with an exact current field/meaning; no duplicate Set-level copy of Part configuration. New family/set/image fields only via reviewed additive migration. | Identify authoritative copy/image source, asset key vs URL rules, ordering scope/stability, exam flow enum/shape, per-Part fields and defaults; choose migration or supported derivation for each missing field. | Catalog SQL draft, consumer/API extensions, or additional migration; bad mapping can corrupt display or published versions. |
| P-04 Exam duration, expiry, retry/resume | Attempt has `startedAt`, no confirmed durable Version-bound duration/expiry contract or enforced expiry. Retry policy remains incomplete. | No client-only timer as authority; server owns deadline. Keep attempt fail-closed until duration, time source and expiry effect are approved. | Duration source (Version/Part/Offer); start event; timezone/clock; pause/resume; refresh/multi-tab; expiry submit vs interrupt vs reject; grace period; retry count/cooldown and reset scope. | Attempt schema/API, concurrency tests; incorrect behavior affects fairness and results. |
| P-05 Answer key, scoring, review lifecycle | Draft answer/scoring revisions and immutable Published pins exist; review currently records same-editor APPROVED in one path; no full reviewer lifecycle contract. | Published Version, manifest, answer key and scoring revisions stay immutable. Require reviewer separation for production content; no self-approval unless Owner explicitly chooses it. | Reviewer roles; decision vocabulary (approve/reject/request changes); terminal/revisable states; required evidence; invalidation on hash/content change; manual grading/appeal and rescore policy. | Review/API and possibly schema extension; risk of unreviewed or retroactively altered scores. |
| P-06 Publication and version integrity | Publish requires current hash/evidence but reviewer separation/lifecycle not defined; visible controls must be preserved. | Keep immutable revision model and exact hash binding; never mutate Published snapshots. | Who may create/review/publish/unpublish/retire; whether rollback means repointing future sales only; treatment of existing OfferSet bindings and student attempts. | RBAC/API, consumer wiring, maybe status history schema; risks learner version drift. |
| P-07 PDF artifacts, storage, release | Admin Draft upload/preview uses Development filesystem; no student delivery or lifecycle/delete contract. | Select durable object storage for real release; default private, immutable, version/checksum bound, least privilege; do not equate Published with Student release. | Provider; upload/download roles; release trigger; whether Student reads PDF or question JSON; retention, deletion/legal hold, backup/restore, malware/content validation. | Storage adapter, access API, configuration and possible artifact metadata migration; data exposure/loss risk. |
| P-08 Checkout and Order idempotency | Student order API now has student-scoped key mapped to unique orderRef; same payload replays, mismatch returns 409. Runtime replay not verified. | Preserve current replay/conflict semantics. | Approve key scope, maximum length/retention, behavior after order terminal state, cross-tab reuse, expiry and whether duplicate request returns current order or original response. | Usually source/tests; may need idempotency record only if current unique orderRef cannot satisfy chosen lifetime. |
| P-09 Payment Simulator and payment events | Simulator is the only allowed runtime simulation; Order/Purchase history is persisted. No provider settlement/event contract. | Keep simulator Development/test-only, persist intent/outcome/events through real API/DB; never call simulated status “settled” by a real provider. | Event vocabulary, duplicate/out-of-order callback semantics, signature validation for any real provider, amount/currency source, reconciliation, simulator toggle and allowed test accounts. | Payment event API/schema if events must be durable; financial and fraud risk. |
| P-10 Entitlement, refund, revoke | Purchase/access and order states exist; refund/revoke, post-attempt behavior, and provider settlement are not fully defined. | Fail closed; preserve existing entitlements/history; no automatic revoke on order status change without a defined transition. | Refundable states; full/partial; fee treatment; entitlement revocation timing; submitted/in-progress attempts; access after refund; replay/idempotency; audit and who approves. | Potential schema/provider contract and Admin/Student APIs; irreversible access/history risk. |
| P-11 Attempts, Results, Solutions, history | Attempt/result persistence and Student history exist; timer, version-bound solution release, and history row semantics were partly missing/decided in prior checkpoints. | Keep student-owned, version-pinned records; show only published result/solution projections authorized for that student; preserve current one-row-per-submitted-Attempt history behavior already wired. | Confirm visibility timing, score/regrade lifecycle, solution release relative to publication/attempt, whether ranking appears, and if historical result changes are ever allowed. | Consumer/API plus possible Solution schema; privacy and historical integrity risk. |
| P-12 Ranking | Persisted rank fields may be read, but cohort eligibility, tie handling and privacy are undefined; aggregate endpoint is absent. | Do not expose a cohort ranking until scope/consent/privacy is approved; never reveal identities by default. | Cohort (version/set/date); eligible statuses; anonymized vs named; minimum cohort size; ties; late submissions; hidden results; refresh timing. | New aggregate/API/schema possibly; privacy/re-identification risk. |
| P-13 Admin Roles / permissions / audit | Persisted WebB roles/memberships and access API exist; exact full editable vocabulary and session invalidation expectation remain open. | Preserve WebB-only RBAC; least privilege; Super Admin-only permission changes as existing API requires; every write auditable. | Exact role-permission matrix, who can assign/deactivate roles, whether self-change allowed, cache/session effect, membership disable scope, audit retention/export. | RBAC and session tests; accidental privilege escalation or WebA impact. |
| P-14 Dashboard / reports | Existing metrics mix persisted API data and legacy/local projections; Dashboard source offers partial aggregates; CSV/page scope and metric semantics unresolved. | Only show metrics with named DB source and exact filter window; no estimate/fixture values; CSV explicitly represents the filtered dataset. | GMV status and amount (`PAID` + `chargedAmount`?), sold-item unit (Orders vs OrderItems), SKU identity, family mapping, comparison windows, timezone, CSV all filtered rows vs current page, trend aggregation. | API contract/consumer and export; misleading financial/operational decisions. |
| P-15 Payments / Finance | Payments UI expects provider/webhook rows and Finance UI expects detailed local metrics; current API is Order/Purchase operational history and neutral Order aggregates. | Do not map Orders to provider events or describe gross/retained amounts as settlement. | Keep screens operational-order history or add actual provider events; define Finance period/timezone, currency, rounding, status treatment, discounts, tax/fees/refunds, gross/net labels, pagination/export. | Consumer/API and likely event/schema/provider work; financial reporting risk. |
| P-16 Approvals / retry / refund requests | Approvals GET exists; decision POST is stub; ticket→Purchase/Attempt binding and decision vocabulary absent. | Keep decisions fail-closed until one action/state matrix is approved; append immutable decision/audit evidence. | Request types, statuses, allowed transitions, roles, binding to Purchase/Attempt, duplicate/replay, evidence, retry limit, refund interaction and notification. | API/business logic and possibly schema; can grant exam access or money. |
| P-17 Settings / data retention | Existing persisted allowlist is exactly `sales`/`social`; homepage/assets, Payso/webhook and reset are not supported by current contract. | Keep existing keys only and no destructive reset; retention should be explicit per record/artifact, preserve audit/history. | Which extra settings are required; value schema/secret handling; reset semantics; retention duration/legal hold/export/deletion for student, audit, payment and artifact data. | Settings/schema/storage changes; secret exposure or unlawful data deletion risk. |
| P-18 Student account / Shared Login | WebB account/profile flow exists; shared NextAuth session invalidation is not established. | Keep WebA/shared auth unchanged; WebB-only controls cannot claim to revoke shared sessions. | Whether password change must invalidate WebB only or shared JWT too; recovery, deletion/anonymization, duplicate identity, account lock and role scopes. | Auth/security policy; shared-session change requires separate WebA/Shared Login approval. |

## 6. Schema and migration inventory

### Existing schema reuse

Current Prisma source already has persisted Product, Family, SubjectGroup, Subject, ExamSet, Offer/OfferSet, Version/VersionPart, Question, Artifact, AnswerSlot, AnswerKeyRevision, ScoringRevision, ReviewRecord, Order/OrderItem, Purchase, Attempt, Result, AdminRole/Membership, AuditLog and Settings concepts. Migrations 009/010/011 are historically recorded applied. Reuse these where policy permits; do not duplicate existing concepts.

### Exact draft already present

- File: [`WEBB_EXAM_CATALOG_MIGRATION_DRAFT.sql`](WEBB_EXAM_CATALOG_MIGRATION_DRAFT.sql) (DRAFT ONLY).
- Proposed additions: `WebbExamFamily.homeSubtitle/homeCoverImage`; `WebbExamSet.familyId/position`; `WebbOfferSet.position`; FK/check/indexes; deterministic zero-based ordering backfill.
- Preconditions: named tables/columns and no prior application; inspect target migration history/catalog; export before counts/IDs. Preserve subject-linked Sets; leave ambiguous NULL/NULL Sets unmapped; never infer Family ownership.
- Integrity: no intended delete/rewrite of Orders, Purchases, Versions, Attempts, Results or Published manifests. New display fields remain NULL until content is supplied.
- Risk/compatibility: migration changes catalog ownership/order projection; existing rows can remain unmapped. Migration rollback is safe only if no post-apply values/content have been written; otherwise use forward repair. Draft contains its own post-check and repair plan.
- **Decision required:** approve or reject this exact file **only for the separately named disposable DB target** after source/schema-vs-target preflight. Do not authorize applying it to the shared Development DB or Production.

### Policy-dependent schema candidates; exact SQL not yet defined

These are requirements to decide and draft if selected, not approval to add every model:

1. Bundle composition/price/version/entitlement relations (only if P-02 keeps Bundle in scope and current OfferSet cannot represent it).
2. Version-pinned duration/deadline and expiry transition (P-04, if current manifest/metadata does not already provide an authoritative persisted value).
3. Review decision/lifecycle/reviewer evidence and approval/ticket transition history (P-05/P-06/P-16 if current ReviewRecord/Ticket cannot represent the approved states immutably).
4. Solution content/artifact binding and release/access state (P-07/P-11).
5. Provider payment-event/idempotency/reconciliation records (P-09/P-15 only if provider events are in scope; simulator remains exception).
6. Refund/revocation and retry request/decision history (P-10/P-16).
7. Ranking snapshots/cohort eligibility (P-12 only if durable snapshots are required; compute-only may avoid schema).
8. Additional Settings/asset metadata/retention (P-03/P-07/P-17 only if current models are insufficient).

For each selected candidate, first produce one additive migration draft with exact SQL, Prisma diff, target preconditions, compatibility/FK/history checks, pre/post SQL, backup/restore evidence requirement and rollback/forward-repair plan. Owner must approve that exact draft and target before apply. No migration is applied under this packet alone.

## 7. UI and API Consumer Change Sets

All changes below preserve existing WebB markup/layout/CSS, labels and controls. The owner’s earlier Real API + PostgreSQL approval covers **data-consumer wiring that does not alter visible behavior**. The explicit checkboxes below identify any behavior or contract expansion that needs separate approval.

| Change Set | Scope from existing checklist/evidence | Classification | Extra decision needed |
|---|---|---|---|
| CS-01 Exam Catalog / Management | Replace local business persistence and stale seeds with persisted Family/Subject/Set/Product/Offer projections; connect existing create/edit controls; bind Set/Part/Version/Question/AnswerSlot/scoring/artifact consumers to existing IDs and APIs; reload from server; preserve published immutability. | Consumer wiring + API contract + catalog migration where fields are absent. | P-01/P-03/P-05/P-06/P-07; exact migration approval. Do not drop controls or turn page read-only. |
| CS-02 Admin taxonomy, products, sets, parts, versions, questions, slots, scoring, review/publish | Use current authenticated endpoints and Prisma relations; fill missing consumers/APIs, validation and errors without replacing screen sections. | Consumer wiring + missing API/business logic; possible policy/schema. | P-03/P-05/P-06/P-07; reviewer/publisher policy. |
| CS-03 Student public catalog/details/readiness | Use public persisted catalog and family/subject detail projections; no fixtures/local fallback. | Consumer wiring/API contract. | P-01/P-03 visibility and availability decision. |
| CS-04 Student account/profile/checkout/orders/payment simulator | Connect to existing Student APIs; simulator remains the sole runtime simulation and persists Order/Purchase/payment outcome. | Consumer/API wiring + existing business contracts. | P-08/P-09/P-18; Student local session. |
| CS-05 Student exam runtime/autosave/submit/results/history | Use pinned Version/Part/question/answer APIs; server-owned validation and persistence; reload/readback; prevent answer/key leakage. | Consumer/API/business logic; timer/retry/solution policies may need schema. | P-04/P-05/P-11/P-12/P-16. |
| CS-06 Admin Students, Orders, Attempts, Approvals, Results | Wire existing filters/search/pagination and supported read/transitions; no unapproved mutations. | Consumer/API contract. | P-11/P-13/P-16; write tests require target approval. |
| CS-07 Admin Roles, Settings, Audit | Persisted existing API contracts and exact supported fields; visible failures instead of fake success. | Consumer wiring/API. | P-13/P-17 for expanded permissions/settings/retention. |
| CS-08 Dashboard, Payments, Finance, Reports | Replace local/fixture metrics only after each value has an authoritative matching DB contract; do not reinterpret provider events or finance labels. | Consumer/API contract and potentially new provider/aggregation backend. | P-14/P-15. |
| CS-09 Bundles, Solutions, refund/revoke, retry requests | Implement only after policy/schema contracts; preserve current controls and RBAC. | Backend/API/schema plus consumers. | P-02/P-07/P-10/P-11/P-12/P-16. |

No UI redesign, removal/disablement, layout/style change, WebA/Shared Login change, fake success, or Mock business fallback is authorized. A visible behavior change requires a separate, screen-specific written approval.

## 8. Test data and authorized roles

### REQUIRED BEFORE EXECUTION

- Confirm local provisioning of role-correct test identities: Admin author, reviewer/publisher (separate identity if P-05 chooses separation), Super Admin for permission-specific tests, and Student. The Student must be a dedicated test identity, not a real learner.
- Confirm local fresh-session setup for each role after target/environment verification; do not send credentials/session state in chat.
- Approve generating disposable synthetic test rows only in the named target: Family/Subject/Set, Product/Offer, Draft Version, Parts, Questions, answer slots/key/scoring revisions, review/publish evidence, Student, Orders, simulator outcome, Purchase/Entitlement, Attempts/answers/Results, audit and any policy-selected retry/refund/bundle/solution rows.
- For real-content publication acceptance, Owner must provide/identify approved canonical product/set/version mapping, actual exam content/PDF rights, answer keys/scoring (including dynamic scoring rules), and authorized reviewer evidence. Synthetic rows prove technical flow only; they do not prove learner-ready content.

### Read-only vs write tests

- **Read-only:** public catalog/detail; Admin lists/filters/reports/roles/settings/audit; Student owned purchase/attempt/result/history; reload and server readback; RBAC denial/error cases. Do not repeat already passed GETs absent changed contract/build.
- **Write/mutation:** taxonomy/catalog CRUD, version/question/slot/scoring edits, review/publish, settings/role changes, Student registration/profile, checkout/order/payment-simulator outcome, entitlement transitions, attempt start/autosave/submit, retry/refund/approval, artifact upload/release, audit creation. Every such test is `WRITE_PENDING` until the isolated target and exact applicable policies are approved.
- Do not invoke real payment, provider settlement, refund, approval, publish, role grant, or destructive cleanup outside the approved disposable target. Automated unit tests may use test doubles; runtime/business behavior may not use mock fallback.

## 9. Required permissions

| Permission | Required scope | Status / boundary |
|---|---|---|
| Read repository/docs/schema/Tracker/evidence | Focused Preflight | Used for this packet only. |
| Edit this new Approval Packet | Documentation | Used; no other source/docs changed in Phase 0. |
| Edit API/service/Prisma consumer/tests | Approved Change Sets only | The prior owner instruction already authorizes Real API data wiring with UI preserved. Policy-dependent items wait on section 5. |
| Read-only Browser/API checks | Development, fresh authorized role sessions, no secrets captured | Prior Admin read-only scope exists; browser tool access must work and session freshness must be checked locally. |
| Write-test DB access | Named disposable isolated Development DB only | **Not yet authorized by target identity.** |
| Apply migration | Exact approved SQL file + exact named disposable target | Not authorized by this packet; MIG-009/010/011 must not be repeated. |
| WebA / Shared Login / Production | None | Excluded. Any required cross-boundary change needs separate approval. |

## 10. Recommended defaults

1. Preserve the latest verified baseline and reuse historical evidence only for its exact endpoint/build/rows; keep Formal Runtime at 0 until full acceptance evidence exists.
2. Use a disposable DB restored from schema-only plus sanitized seed; never use the named shared DB for write tests.
3. Preserve Family/Subject visibility and readiness reasons; block purchase for anything not explicitly ready/available, while Owner chooses whether it is displayed.
4. Require a distinct authorized reviewer before publication; bind decisions to immutable content hash and version.
5. Keep Published versions and their keys/scoring/manifests immutable; new content produces a new revision.
6. Keep simulator outcomes persisted and clearly labeled simulated; do not infer provider settlement.
7. Fail closed for refund/revoke, retry, self-approval, public visibility, timer, ranking, solutions and unmodeled settings until explicit policy applies.
8. Keep history/audit append-only; retain restrictive foreign keys and avoid cascading deletes across purchased or attempted content.
9. Use existing controls and data contracts wherever exact; ask for a separate screen-specific approval only where behavior must visibly change.

These defaults are recommendations, not current business policy. Check the adoption box for each policy row or provide an alternative.

## 11. Risks and potential impact

- The database is shared with WebA in the existing Development setup; a mistaken target can mutate unrelated users/orders. The isolated target check is a hard prerequisite.
- Prior session diagnostics and a DB credential handling issue are recorded in the documents. Stale browser state or unrotated DB credentials could expose an authorized session/data; secrets must be remediated locally and never copied into chat/logs.
- Incorrect visibility/publication/reviewer rules can expose draft or unauthorized exam content; incorrect timer/scoring/version rules can invalidate learner results.
- Incorrect payment/refund/entitlement/finance semantics can grant/revoke access or misstate money. The simulator does not establish provider settlement.
- Existing demo files are not approved business data. Importing them as production content would create fabricated questions, keys, prices, versions or entitlements.
- Additive schema fields can still affect projection/order semantics. The Catalog draft leaves ambiguous legacy ownership unresolved; target migration history and data prechecks must match before apply.
- Browser policy may still block localhost in this execution context; this blocks only Browser evidence, not independently safe source work.

## 12. Exact Owner approval checklist — reply once

Copy this checklist into one response; fill identifiers/choices but never include secrets. “Approve all recommended defaults” may be used for policy rows, except where explicitly marked as requiring an identifier or exact-SQL approval.

### REQUIRED BEFORE EXECUTION

- [ ] **SEC-001:** I completed local rotation/remediation of the Development DB credential handling incident and updated dependent local secret configuration. No credential is included here.
- [ ] **Session:** Old exposed Admin state is contained; I will establish fresh local WebB Admin and dedicated Student test sessions after execution begins. I authorize only these role-correct Development identities; no `.auth` file is supplied or reused.
- [ ] **Database target:** Disposable isolated Development PostgreSQL target identifier: `________________`. I confirm it is separate from `studyunith_gatpat_a_next` / shared WebA-WebB data and is not Production.
- [ ] **DB lifecycle:** I authorize local provision/restore, target-specific backup/restore verification, writes/readback and test-row cleanup only in the named disposable target, subject to preflight identity checks. I authorize no writes to shared or Production DB.
- [ ] **Test identities/data:** I authorize creation of synthetic, clearly namespaced test identities/rows in that target for role-correct E2E. Student test account will be dedicated and non-real. Actual content/PDF/answer-key rights will be supplied separately for learner-ready publication acceptance.
- [ ] **Continuous work:** I authorize source/API/service/schema-draft/test/documentation work for the approved Change Sets, with targeted verification, preserving UI and all working-tree changes. No repeated “start?” confirmation is needed.

### REQUIRED BEFORE SPECIFIC CHANGE SET

- [ ] **Policies P-01 through P-18:** Approve all recommended defaults in section 10 and accept each row’s stated semantics; exceptions/alternatives: `________________`. If not approving all, list policy IDs and chosen options: `________________`.
- [ ] **Exam Catalog SQL:** I approve/reject the exact current [`WEBB_EXAM_CATALOG_MIGRATION_DRAFT.sql`](WEBB_EXAM_CATALOG_MIGRATION_DRAFT.sql) for target `________________`, conditional on a fresh target/schema/migration-history preflight matching its preconditions. I understand this is additive and will not be applied to shared/Production DB. Choice: `APPROVE DRAFT FOR THAT TARGET / REJECT / REVISE`.
- [ ] **Future SQL drafts:** I authorize drafting additive migrations for only the policy-selected candidates in section 6. I understand each exact SQL and target still requires a specific Owner approval before apply: `YES / NO`.
- [ ] **Content/storage:** Artifact provider: `________________`; retention/backup/deletion policy: `________________`; authorized test content/PDF source and rights: `________________`; reviewer role/identity is separate from author: `YES / NO / policy alternative`.
- [ ] **Dashboard/Payments/Finance:** Approve exact P-14/P-15 formulas, date/time zone, status/currency/rounding and CSV scope, or identify approved operational-only projections: `________________`.
- [ ] **Roles/Shared auth boundary:** Approve exact P-13 WebB role-permission matrix and session behavior; confirm no WebA/Shared Login change is authorized here: `CONFIRMED / exception requiring separate approval`.
- [ ] **Browser scope:** I authorize Development Browser checks with fresh local role sessions and sanitized evidence, read-only unless the action is explicitly part of an approved write test in the isolated target: `YES / NO`.

### OPTIONAL / DEFERRED

- [ ] Defer Bundle (ADM-13): `YES / NO`.
- [ ] Defer cohort Ranking until separate privacy/eligibility approval: `YES / NO`.
- [ ] Defer provider settlement/webhook integration; keep Payment Simulator as the only implemented payment outcome for this execution: `YES / NO`.
- [ ] Defer Production readiness/deployment and any WebA/Shared Login changes: `CONFIRMED`.

**Approval boundary:** This one-time response can authorize the listed source/consumer/test scopes and policy choices. It cannot pre-approve unspecified SQL, a different database target, Production activity, UI behavior changes, WebA/Shared Login changes, or permissions that contradict repository/managed-browser controls. Exact migration application remains gated by the selected draft and target-specific preflight.
