# WebB Student / Payment Demo Readiness

**Updated:** 2026-11-09
**Decision:** **NOT READY for a Payso-connected demo**. The local Payment Simulator and Trial/Paid Student journeys have targeted E2E evidence, but asynchronous provider callbacks, refund settlement, paid-order cancellation policy, Password Recovery, and several Student/Admin acceptance matrices remain open.

All database E2E evidence below targets `studyunith_webb_closeout_20261104` on local PostgreSQL: `.env.e2e.local` equals `.env.local`, host `localhost`, port `5432`. No Production/Staging migration, seed, reset, or deployment was run.

## Student Feature/API Coverage

| Checklist | Status | Current evidence | Remaining gap |
|---|---|---|---|
| 1. Account, session, recovery | OPEN | Profile persistence/reload passed previously; targeted Admin Session, anonymous probe, Student IDOR, fresh Student session/logout, and invalid credential/no-session checks **5/5 PASS** against isolated E2E | Password Recovery BLOCKER: no verified Email/SMS channel or recovery endpoint |
| 2. Catalog | PASS | `webb-catalog-route-regressions.spec.ts` directly compared Student catalog results with persisted Product/Exam Version publication state in isolated PostgreSQL; active unpublished/Draft bindings are excluded and every returned row is published. Catalog route tests **3/3 PASS**, Student Catalog/Trial **1/1 PASS** | Full Admin publication workflow coverage remains in the Admin cross-feature item |
| 3. Purchase, payment | PARTIAL | Payment matrix 4/4; Order and Purchase readback from PostgreSQL | Provider callback, refund settlement, paid cancellation policy, and full payment lifecycle remain |
| 4. Entitlement | PARTIAL | Payment creates exactly one persisted Purchase; `student-revoked-entitlement.spec.ts` confirms Admin REVOKE hides Student entitlement while preserving Order/Purchase/Request/Revocation history; previous cross-Student denial passed | Broader runtime and cross-Student denial matrix remains |
| 5. Trial/Paid runtime | PASS | `student-trial-runtime.spec.ts` plus `student-paid-attempt-errors.spec.ts`: persisted start/save/reconnect/reload/submit/result/deadline/error/ownership coverage | None for the recorded runtime acceptance; preserve the tested behavior |
| 6. Scoring/results | PARTIAL | Prior result score/readback and history reload passed | Full publication visibility, private result, and print-output matrix remain |
| 7. Ranking | PARTIAL | Prior Student/Admin parity and revocation suppression passed | Broader privacy/reload/cohort matrix remains |
| 8. Solutions/feedback | PARTIAL | Prior feedback persistence and Admin solution draft CRUD/audit passed | Positive authorized-release-to-Student journey and complete Admin feedback consumer remain |
| 9. Student requests | PARTIAL | RETRY-only UI on `/webb/my-purchases`; UI submit, 503/no-write, PostgreSQL/API readback after reload, and cross-Student isolation passed. Prior REVOKE decision/readback journey passed | REFUND/REVOKE UI remains out of scope; broader Admin queue/pagination coverage remains |
| 10. Admin/cross-feature | PARTIAL | Current Admin smoke **2/2 PASS** including approval UI/API row parity and real Solutions API state; Catalog/Part Settings regressions **3/3 PASS**; Orders/CSV/Finance/Dashboard GET **1/1 PASS** | Complete current role/IDOR and all-feature browser/API/DB write/readback matrix remains open; historic full-suite runs are not a substitute |

## Payment Simulator Test Matrix

| # | Scenario | Expected persisted behavior | Status / evidence |
|---|---|---|---|
| 1 | Payment Success | PENDING → PAID; one Purchase/Entitlement and one audit event | **PASS** — `student-payment-simulator-matrix.spec.ts`, DB readback |
| 2 | Payment Failed | PENDING → FAILED; no Purchase | **PASS** — same E2E matrix |
| 3 | Payment Cancelled | PENDING → CANCELLED; no Purchase | **PASS** — same E2E matrix |
| 4 | Payment Timeout | PENDING → EXPIRED; no Purchase | **PASS** — same E2E matrix |
| 5 | Retry Payment | Terminal failed order stays terminal; Student starts a new Order without deleting history | **PASS** — `student-payment-simulator-matrix.spec.ts` reloads the FAILED Order, invokes Checkout retry UI, succeeds on a new Order, and confirms one new Purchase |
| 6 | Duplicate callback | Same outcome replays without duplicate Purchase/audit; conflicting outcome rejected | **PASS** — same E2E matrix; current simulator route models replay, not a provider webhook |
| 7 | Delayed callback | Order remains PENDING until a provider callback is accepted; then settles once | **PARTIAL** — E2E proves pending state survives UI reload and settles via a later Simulator action. No asynchronous provider callback endpoint exists |
| 8 | Invalid callback / amount | Invalid signature/event/amount rejected without state change | **PARTIAL** — invalid simulator outcome and extra amount rejected with 400/no DB transition. Provider callback signature validation cannot be tested because no webhook route exists |
| 9 | Duplicate Purchase | Reject new checkout for an already-paid same exam set | **PASS** — same E2E matrix; 409 and existing Purchase count stays one |
| 10 | Refund | Provider refund settlement and audit; keep Order/Entitlement consistent with approved policy | **BLOCKER** — no refund Simulator/provider settlement. Admin refund API creates `AUTHORIZED_PENDING_SETTLEMENT`; do not equate authorization with completed refund |
| 11 | Cancel Paid Order | Follow explicit policy for entitlement revocation and active Attempts | **BLOCKER** — Payment Simulator rejects PAID→CANCELLED (409). Admin Order route currently permits it, revokes all Purchases, and interrupts active Attempts; owner must confirm this policy before calling the flow correct |
| 12 | Payment Expiry | Timeout expires pending Order without entitlement | **PASS** for Simulator `timeout` → `EXPIRED`; automatic time-based expiry job remains unverified |
| 13 | Reload / Reconnect | Pending Order survives reload; later settlement and Purchase visible after reload | **PASS** — UI-driven checkout reload → simulator success → `/webb/my-purchases` reload, with PostgreSQL state readback |
| 14 | Ownership / Authorization | Only order owner may pay; unauthenticated/cross-origin denied | **PASS** — other Student sees empty order list and receives 404 on foreign Order; anonymous 401; cross-origin 403 |

**Simulator boundary:** `payment-simulator-policy.ts` now requires an explicit enable flag, Development/Test runtime, local PostgreSQL with an E2E/Test/Closeout database name, and a matching Student allowlist. Policy unit tests passed **4/4**; live Payment E2E passed **4/4**. Production and remote databases are denied by the policy tests. This is a local demo Simulator only, not Payso integration.

## Admin Regression Summary

- Current regression: `tests/e2e/admin-orders.spec.ts` — **1/1 PASS** for Admin Orders, CSV export, Finance, and Dashboard reads; `webb-admin-seven-smoke.spec.ts` — **2/2 PASS** for persisted approvals API/UI row parity and live Solutions response; catalog route regressions — **3/3 PASS** including Published metadata/answer-slot preservation.
- Auth/role boundary regression: `admin-session.spec.ts`, anonymous and Student IDOR cases in `security.spec.ts`, and fresh Student/invalid login cases in `student-auth.spec.ts` — **5/5 PASS**. Student E2E accounts are registered through the real API in isolated PostgreSQL, avoiding an unconfigured seeded account dependency.
- Existing historical browser evidence: **25/25** and **27/27** runs as recorded in the checklist; these runs were not repeated in this round.
- This round made one Admin behavior correction without changing UI/UX: an Exam Set’s persisted related Product is now passed into its Solutions consumer, preventing a mismatched default Product from blocking the live Solutions API. No Admin handler or layout was changed.
- **Policy risk:** `src/app/api/webb/admin/orders/route.ts` permits Admin cancellation of a PAID Order, interrupts active attempts, and creates Purchase revocations. This remains unapproved business behavior pending policy confirmation.

## Demo Scenario (not yet end-to-end Payso-ready)

1. Register/login an E2E Student and load persisted published Catalog.
2. Create a pending Order from a persisted Offer/Exam Set; verify the row through Student Orders and Admin Orders API.
3. Use Payment Simulator success; reload `/webb/my-purchases`; verify one Purchase/Entitlement and the Payment audit entry.
4. Start the Paid Exam, save/reconnect, submit, then reload Student Results and verify the persisted score/result.
5. In Admin, inspect Order, Purchase/Entitlement, Attempt, Result and Audit through existing read APIs/UI.

Steps 2–4 are supported by prior isolated browser journeys plus the current payment and paid-runtime targeted E2E, but the complete cross-role sequence is **PARTIAL**, not a single current passing demo test. Do not present this as a Payso integration demo until provider callback/refund cases and the full Admin cross-feature matrix pass.

## Password Recovery

**BLOCKER:** No verified Email OTP/SMS OTP provider or recovery endpoint was found in the focused Student auth sources/dependencies. Keep the existing LINE contact route. Safe follow-up design: (1) verify ownership through a configured email/SMS provider without revealing account existence; (2) store only a hashed, single-use recovery token; (3) expire it quickly (e.g. 15 minutes) and invalidate after use/password change; (4) rate-limit by account, IP and channel with abuse monitoring; (5) revoke existing sessions after reset; (6) audit request, verification, completion, denial and throttling without logging secrets. Choose and configure the real verified channel before implementation.

## Current follow-up — 2026-11-09

- A read-only query on isolated PostgreSQL found an active `tgat-full` binding with `Product.isPublished=false` and no bound Published Exam Version while its taxonomy was AVAILABLE. The public API was returning the item as AVAILABLE but not purchasable. `readWebbCatalog` now filters unpublished Products and non-PUBLISHED bound versions; the new E2E failed before the fix and passed after it, then checked each remaining row against PostgreSQL flags.
- Admin Exam Set → Solutions had a separate Product mapping issue: catalog adapter Set offers carried the correct persisted Product, but the page passed the unrelated `tgat-full` default. The page now uses the persisted bound offer Product for that Set. Targeted Admin E2E confirms the real Solutions API is called and rendered; visual layout and copy are unchanged.
- Current targeted verification: Catalog route regressions **3/3 PASS**, Admin smoke **2/2 PASS**, Student Catalog/Trial **1/1 PASS**, Payment Simulator matrix **4/4 PASS**, TypeScript **PASS**, scoped `git diff --check` **PASS**.
- Auth/authorization verification: **5/5 PASS** for Admin session/logout, anonymous protected-endpoint rejection, Student IDOR probes, real Student register/login/session/logout, and invalid credentials/no session.
- Feedback persistence regression: **1/1 PASS** with a newly registered E2E Student; the existing feedback dialog stored through the live API and authenticated readback after navigation returned the persisted message.
- Checklist total at report authoring time: **2 PASS / 7 PARTIAL / 1 OPEN**. Password Recovery remains OPEN/BLOCKER; WebB is not ready for Payso-connected demo, and Provider Webhook/Settlement/Refund plus paid-order cancellation policy remain pending. See latest acceptance review below for current totals.
- Targeted follow-up (2026-11-09): `webb-live-api-regressions.spec.ts` + `student-results-error-state.spec.ts` **6/6 PASS** against isolated PostgreSQL `studyunith_webb_closeout_20261104`. Verified valid Product–Exam Set mapping, unrelated persisted IDs rejected with 409, Admin canonical-code requests return 200, and Student Results API failures are shown separately from empty/unpublished results. Only test locators/assumptions changed; application code and UI were not changed. This did not close full item 6 or 10 matrices at that point.
- Student profile actions follow-up (2026-11-09): `student-profile-persistence.spec.ts` **1/1 PASS** on the same isolated PostgreSQL. Avatar persisted and survived profile reload; password changed through the existing UI/API, old login returned 401, new login returned 200, and profile/avatar read back after relogin. This closes those menu actions only; Password Recovery remains OPEN. See latest acceptance review below for aggregate totals.
- Acceptance review (2026-11-09): Payment Simulator item #3 is now **PASS within Simulator scope** from its existing 4/4 isolated-PostgreSQL matrix. Payso Webhook/Settlement/Refund remain Integration/UAT Pending; paid-order cancellation/refund policy remains unresolved. Current Checklist total is **3 PASS / 6 PARTIAL / 1 OPEN**. This does not make WebB Payso-demo ready; Password Recovery and Admin/Student evidence gaps remain.
- Targeted acceptance follow-up (2026-11-09): #4 Ownership/IDOR E2E and #6 Results visibility/reload E2E passed on the verified isolated PostgreSQL database; both checklist items are now PASS. Latest total: **5 PASS / 4 PARTIAL / 1 OPEN**. The remaining ranking, solutions/feedback, requests, and Admin evidence is still open/partial.
- Targeted acceptance follow-up (2026-11-09): #7 Student ranking privacy, suppression semantics and browser reload E2E passed against the same isolated PostgreSQL database. Latest Checklist total: **6 PASS / 3 PARTIAL / 1 OPEN**.
- Targeted acceptance follow-up (2026-11-09): #10 Admin role denial/allow matrix and Requests API-to-PostgreSQL parity E2E passed against isolated PostgreSQL. Existing Admin regression evidence covers the remaining listed operations. Latest Checklist total: **7 PASS / 2 PARTIAL / 1 OPEN**.

## Payso Integration API Contract (future)

Existing contract to preserve:

- `POST /api/webb/orders` — authenticated Student; server prices persisted Offer/Exam Set; requires `Idempotency-Key`; creates PENDING Order.
- `GET /api/webb/orders` — authenticated Student, owner-filtered Order history.
- `POST /api/webb/orders/[id]/pay` — **development-only Simulator contract**, values `success|failed|cancelled|timeout`; must never be used as a Production provider callback.

Proposed Payso boundary (not implemented):

- Authenticated server endpoint to create a provider payment session from the persisted Order; never accept client-supplied amount/currency as authority.
- Separate provider webhook endpoint with signature verification, provider event ID deduplication, timestamp/replay protection, and strict Order reference/amount/currency matching.
- Persist provider transaction/event identifiers and callback outcome under an idempotent transaction; only a valid first success grants Purchase/Entitlement. Duplicate and delayed events must be safe and monotonic.
- Separate refund authorization from provider refund submission and settlement; define partial/full refund, entitlement effect, active Attempt effect, retries, and audit/history before enabling it.
- Return a generic failure for invalid signatures/unknown Orders and do not mutate Order, Purchase, Entitlement, Attempt, or Result on invalid input.

## Blockers / decisions

1. Select and configure a real verified Password Recovery channel.
2. Confirm Admin PAID Order cancellation policy, including active Attempt interruption and Purchase revocation.
3. Define full/partial refund policy and settlement/idempotency behavior with Payso.
4. Implement and test real Payso session/webhook contracts; Simulator results do not count as provider integration.
5. Close checklist items 1–4, 6–10 gaps before claiming all Student/Admin workflows or Demo Readiness PASS.

No Production deployment, migration outside the isolated E2E database, reset, or seed was performed.
