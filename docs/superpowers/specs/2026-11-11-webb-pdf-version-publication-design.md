# WebB PDF Version Publication Design

## Intent

Make the existing Full TGAT PDF authoring flow produce a complete, reviewable successor Version so the Published Offer can move from Revision 10's 9/39/10 settings to the saved 9/2/3 settings. Keep all visible UI unchanged. Stop before a separate Reviewer approves or an Admin publishes.

## Current evidence

- `Full TGAT` is bound to Published Revision 10 (9/39/10). New orders snapshot that binding.
- The current TGAT1/TGAT2/TGAT3 settings are saved in separate Drafts. Full TGAT needs all three Parts in one Version.
- Creating a PDF Draft without a parent creates no Question rows or Answer/Scoring revisions, so it cannot pass the existing review/publish lifecycle.
- PDF settings and category assignments are stored on Version Parts, but the current Version content hash does not cover them. PDF publication validation also does not verify each configured answer/category/slot.
- The current TGAT1 and TGAT2 Draft artifacts have the same SHA-256 and size. A successor must require correct per-Part PDF artifacts before publication.

## Approaches

1. **Backend-only successor from a published parent (chosen):** For a complete PDF Part set, seed a Draft from the current Published Version's question/key/scoring structure, refresh Part settings from the saved WebB settings, require fresh artifacts for every PDF Part, and bind settings into Version integrity and publication validation. Keep the existing independent review and publish gates.
2. Add or change Admin UI to assemble and review the full version: not selected because the user requires no UI changes. The current review component is not mounted, so work will stop before Reviewer approval.
3. Bind the newest mutable settings directly at checkout or auto-publish: rejected because it bypasses immutable Version snapshots and reviewer separation.

## Scope and behavior

- Change only server/API and server-side contract/test files. Do not edit React components, page markup, styles, routes visible to users, or browser behavior.
- When the existing Admin API creates a complete PDF Draft without an explicit source Version, seed it from the latest verified Published parent. Keep the new Draft's artifact list empty so old/misbound PDFs cannot silently carry forward. Preserve cloned question/key/scoring identities as version-scoped records and snapshot current Part settings.
- Include the PDF Part settings and per-question answer/category data in a backward-compatible Version integrity hash. A settings edit invalidates any stale review evidence.
- Before a Draft can enter review/publish, validate every required PDF Part: settings are valid; answer count matches question count; values, scores, and category IDs are valid; answer slots match configured ordinals/response types; and exactly one stored PDF artifact is attached to the correct Part and passes storage integrity checks.
- Keep Reviewer separation and all existing answer/scoring, manifest, artifact, and publication checks. Publishing remains the only operation that changes Offer bindings. Existing rollover remains inside the publication transaction; submitted history remains unchanged.
- Do not write database rows directly, migrate, deploy, cancel orders, or submit the active student attempt. Stop with the complete Draft ready for a separate Reviewer; do not approve or publish it in this phase.

## Verification

- Focused unit tests cover complete/incomplete PDF settings, per-question category/answer validation, slot mismatches, missing/wrong-Part artifacts, and backward compatibility for old content hashes.
- Focused API tests verify a complete PDF Draft is seeded from the latest Published parent while artifacts are cleared, and that incomplete or mismatched Drafts cannot enter review/publish.
- Inspect diffs to confirm no UI files changed. Read back Draft and Offer through read-only Local E2E queries; verify the Offer remains on Revision 10 until a Reviewer-approved publication.

## Open limitation

The current UI has no active Reviewer control. This work will therefore stop before approval and publication, as requested. The existing Full TGAT PDF upload flow must upload the correct PDF for each Part; the current TGAT1/TGAT2 Draft artifacts are duplicated and will not be inherited.
