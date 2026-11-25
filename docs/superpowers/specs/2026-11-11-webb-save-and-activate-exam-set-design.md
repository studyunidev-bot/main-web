# WebB save and apply exam content design

## Intent

For an Exam Set already in use, each existing Admin **Save** action for exam content applies a complete new exam revision immediately. No new button, visible Draft step, separate Reviewer, or manual Publish action is required. New purchases and unfinished exams use the latest complete revision. Attempts that were submitted or closed before the edit keep their original revision and results. The first acceptance case is Full TGAT Set A moving from 9/39/10 to the saved 9/2/3.

## Current cause

Admin Preview reads current mutable Part settings. Checkout and Student exams read the immutable Published Version bound to the Offer. Full TGAT Set A still binds Revision 10 with 9/39/10. Canceling and repurchasing therefore does not change its question counts. PDF files and settings are currently spread across separate Draft Versions; TGAT2 has more than one candidate PDF.

## Approaches

1. **Chosen: automatic activation on an existing Save action.** Treat a Save click as the commit boundary. Validate the complete Exam Set, create an immutable successor, and atomically switch matching active Offers and eligible unfinished purchases. Internal staging may still exist to safely assemble PDFs; Admin does not operate a Draft/Review/Publish workflow.
2. Add a final **บันทึกและใช้ทั้งชุด** button: rejected by the user; it adds an extra step after Save.
3. Read mutable settings directly during purchase or exam: rejected because a running exam could change under the student and submitted results would no longer be reproducible.

## Save boundary and readiness

- Apply this to exam content saves: Part question structure, answer key/scoring/category assignment, PDF upload, score categories, and Exam Set total duration. Preserve existing Save controls and Preview. Price, order, and unrelated catalog edits are outside this behavior.
- Where the current UI performs multiple API calls for one Save click, combine them into one server command or make the final call commit the full payload. The client must not report success after only the first call. No Student binding changes between the first and final operation.
- For an already active Exam Set, an incomplete or conflicting edit fails that Save with a Part-specific message. The previous live Version and persisted authoring content remain intact; a successful Save means the new complete revision is live. A new unsold Exam Set may be authored incrementally, but cannot be sold or started until all required content is complete.
- Every activation validates the exact Product/Exam Set/Offer Part relationship; question count/start, answer count and values, response types, score categories and scoring; real PDF bytes/hash and one verified PDF source for every PDF Part. A previously stored source can be reused only when it is the sole verified candidate for that exact Part. Never fall back to another Part's PDF or choose among ambiguous files by recency. The existing PDF upload control explicitly selects a new source; if TGAT2 has competing stored sources and none is selected, Save fails and asks Admin to upload the intended file.
- Snapshot all required Parts consistently. A PDF Part uses validated Answer Slots and its selected PDF; a structured Part uses authored Questions. Preserve manifest/content hashing, immutable revisions, and per-Version scoring. The current two active Full TGAT Offers for Set A have the same required Part set and switch together. Inactive/unbound subset Offers do not silently go live.

## Activation and student behavior

- Replace the independent Reviewer requirement with an audited automatic activation performed by the Save command. Keep the existing `exam.publish` permission for a Save that changes live exam content; an account with only `exams.add` cannot change a Student exam. This permission decision must be visible as a clear authorization error, not a false Save success.
- Stage/verify immutable PDF content before committing. A serializable database transaction publishes the new Version, switches exact matching active Offer bindings, rebinds eligible purchases, interrupts active unfinished attempts, restores only the attempt slots consumed by those interrupted attempts, and writes the audit record. A concurrent edit or repeated Save cannot partially switch bindings or consume slots twice.
- New purchases after Save bind the new Version. A paid purchase not yet started also moves to it. A paid purchase with an active unfinished attempt keeps the old attempt and answers as interrupted history, receives the new entitlement with the same purchase, and starts a fresh attempt on the new Version. Submitted, timed-out/closed, canceled, revoked, and unpaid records are not rewritten; submitted/closed results keep their old Version.
- The Student exam, answer sheet, timer, and result breakdown all read the one bound Version snapshot. No 9/2/3 Preview versus 9/39/10 Student mismatch after a successful Save.

## Verification and rollback

- Focused tests cover complete/incomplete saves, Part/PDF mismatch, ambiguous TGAT2 PDF, concurrent/repeated saves, exact Offer matching, new purchase, not-started purchase, active attempt rollover, closed/submitted history, and authorization.
- Verify on localhost with TGAT A: after a successful existing Save click, read back the active Offer Version and check 9/2/3, PDFs, answer sheets, timer, and results in Admin Preview and Student. Confirm the currently paid unfinished purchase rebinding only after success and historical results staying unchanged.
- Rollback is an audited new activation of the previous known-good immutable Version. Do not delete submitted attempts or results. No migration, deployment, Production access, order cancellation, or manual student answer submission is part of implementation.

## Decisions confirmed

- A Save that changes the live exam requires the existing `exam.publish` permission. Accounts with edit permission alone do not activate Student content.
- The already-saved 9/2/3 is not activated by deployment. After the flow is installed, Admin chooses or reuploads the intended TGAT2 PDF through the existing file control and clicks Save again. No old artifact is selected by recency.
