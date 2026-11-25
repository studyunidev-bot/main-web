# WebB Unfinished Attempt Version Rollover

## Intent

When an administrator publishes a newer exam version while a paid student's attempt is still in progress, the student should be able to restart with the new version using the same purchase entitlement. Submitted attempts and results stay attached to their original version.

## Approaches

- **Keep the current attempt pinned until submission:** preserves uninterrupted work, but does not meet the requested update behavior.
- **Replace the version inside the active attempt:** risks mixing question IDs, answers, answer keys, scoring, and deadlines within one attempt.
- **Interrupt and replace at publication:** selected. Keep the original attempt as an audit record and start a new attempt from the newly published version through the existing purchase.

## Design

- Run rollover in the same serializable transaction that publishes a valid successor version and updates matching Offer bindings.
- Affect only paid, non-revoked purchases for the same exam set that have an `in_progress` attempt on an older version at commit time.
- Mark each affected old attempt `interrupted`; keep its answers, timestamps, scoring snapshot, and version binding for history.
- Rebind the purchase to the new published version, mark it available, and return only the attempt slot consumed by the forced interruption. The replacement attempt uses the new published version's answer key, scoring, and duration.
- Do not transfer answers between versions. Do not alter submitted attempts/results, purchases without an active attempt, orders, or any existing score.
- On the student's next answer save or page load, identify the forced version rollover and direct them back to the existing purchase entry so they can start the new version. Keep the current page styling; show a clear explanation using the existing status flow.
- If submission wins the race with publication, keep the submitted result on the old version. If publication wins, the interrupted attempt cannot save or submit against the new purchase binding.

## Non-goals

- No repurchase or additional exam entitlement is required for a forced replacement attempt.
- Do not bind a purchase or Offer directly to an incomplete Draft.
- Do not change already submitted results, the answer/scoring rules, or the normal retry approval process.
- Do not migrate or rewrite database history.

## Acceptance

1. Publishing a complete successor while one paid purchase has an active old-version attempt preserves the old attempt as interrupted, rebinds that purchase to the new version, and permits one replacement attempt under the same entitlement.
2. Starting that replacement attempt loads the new version's question set, answer key, scoring, and duration.
3. A previously submitted attempt/result and purchases without an active attempt remain unchanged.
4. The student is guided out of the interrupted session to the existing entry flow with a clear version-update message.
5. Publishing with no matching active attempts behaves as it does today.
