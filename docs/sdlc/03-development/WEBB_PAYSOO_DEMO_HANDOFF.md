# WebB demo payment handoff for Paysoo API request

## Current demo boundary

- Checkout creates a persisted `PENDING` WebB order with a pinned published exam version.
- `POST /api/webb/orders/[id]/pay` simulates success, failure, cancellation, or expiry. It runs only outside production, requires `WEBB_PAYMENT_SIMULATOR_ENABLED=true`, an allowlisted student ID, same-origin request, and ownership of the order. It makes no Paysoo call and charges no money.
- Simulated success changes the order to `PAID`, creates exam purchases, and writes a WebB audit entry. Repeating the same outcome returns a replay response; other transitions from a paid order are rejected.
- The admin payment API reports persisted order state, not provider settlement. Refund authorization remains `AUTHORIZED_PENDING_SETTLEMENT`; it does not transfer money or revoke entitlement.

## Information needed from Paysoo before live integration

1. Sandbox and production base URLs, account onboarding steps, test credentials, and credential rotation procedure.
2. Payment creation API: amount/currency units, reference and idempotency fields, supported methods, expiry, redirect/QR data, and error format.
3. Callback protocol: delivery URL, event types, signature algorithm, signed payload bytes, replay window, retries, event IDs, and IP policy.
4. Status inquiry API for missed callbacks and reconciliation, including pagination and settlement timestamps.
5. Refund API: full/partial eligibility, request idempotency, asynchronous states, webhook events, settlement references, and fees.
6. Commercial and operational documents: test approval criteria, settlement schedule, fee/tax definitions, dispute handling, and go-live checklist.

## Integration acceptance gate

Live charging stays disabled until Paysoo provides the contract above. Then implement and test verified callbacks, idempotent settlement, reconciliation, refund completion, and role-restricted operations in a dedicated environment. Demo order totals must never be described as settled Paysoo revenue.
