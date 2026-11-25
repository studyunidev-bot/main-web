# WebB Phase 1 Policy-Gated Contracts — Draft

**Status:** Engineering proposal only; not an Owner business-policy approval, SQL approval, migration apply, or DB-write authorization.
**Authority:** Owner's consolidated Phase 1 decisions dated 2026-11-03. Preserve UI, WebA, Shared Login, historical records, and fail-closed behavior.

## 1. ADM-13 — Bundle Composition, Price, Entitlement, Version Pin

### Existing persisted building blocks

- `WebbOffer` owns the sale price and `requiredParts`.
- `WebbOfferSet` maps an Offer to one or more stable `WebbExamSet` IDs and has optional `examVersionId` / `versionBindingStatus`.
- `WebbOrderItem` and `WebbPurchase` can each retain one Set, Product, Version, and manifest hash. `WebbPurchase` is the per-Set Student entitlement.
- Public Catalog currently blocks sale for multi-Set Offers until this contract is accepted.

### Proposed contract

1. A Bundle is a normal Product/Offer relationship whose persisted Offer has at least two ordered `WebbOfferSet` members. The membership set is the composition; do not infer membership from names, Product aliases, or legacy groupings.
2. The Offer `price` / `payPrice` is the whole-Bundle amount. It must be explicit and positive. Do not sum child prices, derive a discount, add tax, or assign currency unless the Offer contract explicitly stores those values.
3. Each member must point to an active, public Set and an exact Published Version. The Offer membership's `examVersionId` and `versionBindingStatus=KNOWN` are the pin for a new sale. No “latest version” lookup at purchase time.
4. One checkout selection creates one Order with one `WebbOrderItem` per Bundle member and one `WebbPurchase` entitlement per member. All rows carry the same Order and Bundle Offer identity; each child stores its own Set, pinned Version and manifest hash. A purchase is all-or-nothing in one transaction.
5. Snapshot the aggregate Bundle amount once on the Order. Do not copy the full amount onto each member or treat child entitlements as separately paid Orders. If the current item model cannot represent an unambiguous allocation, do not invent allocations; add a nullable shared-Bundle reference/revision only after exact SQL approval.
6. Editing Bundle membership or pinned Versions affects future checkouts only. Existing OrderItems, Purchases, Attempts and Results retain their saved composition/version pins.
7. Refund/revoke of any or all child entitlements is blocked until the refund contract below defines partial Bundle treatment.

### Owner decisions before implementation/sale

- Confirm single total price belongs to the Offer and specify whether tax/fees are already included; define currency per Order.
- Confirm all-or-nothing purchase and entitlement creation, or specify partial purchase behavior.
- Choose whether Bundle revision snapshots are required beyond existing OrderItem/Purchase pins.
- Confirm a Bundle Offer is distinguishable in the existing UI without changing approved markup, or approve a specific UI Change Request.
- Approve the exact additive schema/API contract before applying any required migration. Sale stays blocked until accepted.

## 2. STD-08 — Ranking and privacy contract

### Existing persisted facts

- `WebbExamResult` stores `rankPosition`, `rankTotal`, `isPublished`, `examVersionId`, `manifestHash`, and `versionBindingStatus`.
- Student Results can expose only the authenticated Student's authorized published Results and stored rank fields. This is not a computed eligible Cohort Ranking contract.

### Proposed source boundary

- Keep the Ranking capability in scope. A future aggregate is scoped to one exact Published Version and an explicitly defined cohort; never combine different Version IDs or manifests.
- Exclude unpublished Results, Results without a matching published Version/hash pin, and Students without the approved eligibility basis.
- Public response should contain aggregate rank/score/participant counts only; never expose student names, emails, usernames, account IDs, or stable pseudonyms by default.
- Do not derive eligibility from purchase/order status alone. Do not recalculate or overwrite historical `rankPosition`/`rankTotal` as a side effect of reading.

### Owner decisions before aggregate/API release

- Define cohort key and eligibility time (purchase, attempt, or result publication), treatment of retakes, duplicate attempts, hidden/unpublished results and legacy unknown bindings.
- Define tie handling, score normalization, minimum cohort size, suppression rules and whether any rank/score becomes public.
- Confirm whether rankings are per Version, per Set, or across an explicitly versioned group.
- Public cohort release remains blocked until the privacy and eligibility contract is approved; no name-bearing ranking is enabled.

## 3. ADM-20 / STD-08 — Version-bound Solutions

### Proposed data/access contract

- Every Solution is bound to one Published `examVersionId`, manifest hash, and optional version-owned Part/Artifact. It cannot follow “latest” content.
- Student read requires authenticated ownership of a Purchase/Entitlement pinned to that same Version and a persisted explicit release state. Attempt/Result visibility does not itself release a Solution.
- Admin authoring is Draft-only. Release and retirement are privileged audited mutations; neither alters historical Attempt/Result data.
- Artifact bytes remain in private storage; production uses a separately approved durable private provider. Student download checks entitlement and release before issuing a short-lived access path.
- No automatic release time, retention deletion, public URL, or inferred license is introduced.

### Owner decisions before implementation

- Approve content representation (structured text, private Artifact, or both), release trigger/role, and whether release is per Version or Part.
- Select Production storage provider and retention/deletion terms; confirm rights for real content.
- Approve required schema and exact additive SQL/target before Apply. Until then, preserve Results/History and return no Solution content.

## 4. ADM-18 / STD-09 — Refund, Revoke, Retry Requests

### Existing limitation

- `WebbTicket` is a generic request record with free-text reason/status and optional `attemptRef`; it does not provide stable `purchaseId` / `attemptId` foreign keys, typed request kind, decision actor, idempotency key, or append-only decision history.
- `WebbOrder.status=REFUNDED` is not proof of provider settlement and must not silently revoke a `WebbPurchase` entitlement.

### Fail-closed request model proposal

- Persist a typed request with immutable requester and stable target IDs: refund targets an Order/Purchase; retry targets a Purchase and, where required, a prior Attempt; no target is resolved by display text.
- Record decisions as append-only audit events with authenticated WebB actor, role, previous/new state, request ID, timestamp and reason. Replaying the same decision returns its recorded result; a conflicting second decision returns 409.
- A decision never deletes Order, Purchase, Attempt, Result, Answer, or audit history. Entitlement effects are explicit fields/transitions, not a projection of Order status.
- Keep all mutation endpoints disabled/fail-closed until the exact eligibility and transition matrix is approved. The generic ticket `status` field is not sufficient authority for a refund or retry.

### Owner decisions before mutation

- Define eligible Order/Purchase/Attempt states, request limits, duplicate-request behavior, requester cancellation (if any), and allowed decision states.
- Define refund basis (full/partial), provider confirmation requirement, effect on each Bundle member, active Attempts, submitted Results and future access.
- Define Retry eligibility, attempt limit changes, cooldown/grace, and whether an existing Result is preserved.
- Define authorized request/decision roles, replay/idempotency scope, audit fields, retention period and any schema additions.
- Provider settlement/webhook integration remains deferred; Payment Simulator outcomes are not settlement evidence.

## 5. ADM-21 — Operational Finance data contract

- Existing `WebbOrder` persists `baseAmount`, `chargedAmount`, status, and `day`; it has **no currency column**. Current group totals across Orders could therefore combine unlike currencies.
- Until currency is stored and the legacy rows are classified without guessing, use only non-monetary counts by persisted status/day in cross-row reporting. Do not label raw amounts as Baht or call them Gross, Net, revenue, settled, refunded amount, fee, VAT, or tax.
- Owner must define how new Orders select/store currency, how existing Orders with no currency are handled, precision/rounding by currency, report timezone/date basis, and formulas for Gross/Net/refunds/fees/tax. If a schema change is needed, draft additive SQL and require separate exact SQL/target approval before Apply.

## 6. ADM-12 / STD-06 — Remaining policy gates

- Review author attribution and self-review rejection are implemented, but the remaining Review State/Transition Matrix (including allowed decision vocabulary and re-review after content change) must be exact before expanding source transitions.
- Attempt start/deadline is server-authoritative. Define version-bound duration, start boundary, pause/resume, timeout submit behavior, retry and grace before adding persisted deadline behavior. Do not infer duration from Client UI or permit automatic retry.
