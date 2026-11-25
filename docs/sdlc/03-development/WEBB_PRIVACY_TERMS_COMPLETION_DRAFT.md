# WebB Privacy Notice and Terms — Readiness Draft

**Status:** INTERNAL REVIEW DRAFT — not approved for publication or customer use
**Prepared:** 2026-11-04
**Scope:** WebB customer-facing Privacy Notice, Cookie Notice, registration acceptance, and Terms of Service. This document does not change any page or UI.

## Decision

- **Customer launch / real personal data:** HOLD until the notices match actual operations, required company details and processing facts are confirmed, and the final text is reviewed by the responsible legal/privacy owner.
- **Internal UAT:** May continue with synthetic accounts and data only, provided no real learner/student information or real payment is entered.
- This is a readiness recommendation, not a legal opinion or compliance certification.

## Verified from the current source

1. `src/app/webb/policies/[policy]/page.tsx` serves Privacy, Cookie, and Terms pages and labels them “ฉบับร่างสำหรับระบบสาธิต — ยังไม่ใช่ประกาศสำหรับบริการจริง”. It asks the owner to verify company identity/contact, processors, retention, and cookie behavior.
2. The Privacy and Cookie text describes a demo that stores account/exam/order information in browser `localStorage`. Current Live registration instead posts student data to `/api/webb/auth/student/register`, persists a student profile/account in PostgreSQL, hashes the password, and issues an HttpOnly `webb_student_session` cookie.
3. Registration fields currently include username, password, national ID, name, email, phone, province, school, and education. The service also handles order, entitlement, attempt, answer, result, and audit records.
4. Registration shows an in-flow Terms checkbox. The API validates `termsAccepted: true`, but the current registration route does not persist a Terms version or acceptance timestamp, and the in-flow text does not link to the Privacy Notice.
5. The Terms page says the service is a demo with no real payment or email. These statements must be reconciled with the actual customer launch scope and the Payment Simulator before publication.

## Facts that must be confirmed — do not infer

### Controller and contact

- Full legal entity name: **[OWNER TO CONFIRM]**
- Registration number / legal form, if needed in customer materials: **[OWNER TO CONFIRM]**
- Registered and service contact address: **[OWNER TO CONFIRM]**
- Privacy request contact/email and responsible team: **[OWNER TO CONFIRM]**
- DPO contact, if one is appointed or legally required: **[OWNER TO CONFIRM]**

### Data map and processing

- Confirm whether the national ID is required, why it is needed, and its applicable lawful basis: **[OWNER + PRIVACY REVIEW]**
- Purpose and lawful basis for each category: account/security; registration; purchases/payments; exam delivery and scoring; results/ranking; support/retry/refund; service notices; optional marketing: **[OWNER + PRIVACY REVIEW]**
- Required versus optional fields and the consequence of not providing required data: **[OWNER TO CONFIRM]**
- Actual processors/recipients and locations: hosting, PostgreSQL, authentication/session infrastructure, email/SMS, analytics, payment provider, support tooling, backups: **[OPS TO INVENTORY]**
- Retention period or a defensible retention rule for profiles, identity data, orders, payment evidence, attempts, answers, results, audit records, support requests, logs, and backups: **[OWNER + PRIVACY REVIEW]**
- Cross-border transfers, sub-processors, data export, deletion and backup expiry behavior: **[OPS + PRIVACY REVIEW]**
- Rights request workflow, identity verification, response owner, and escalation path: **[OWNER TO CONFIRM]**
- Learner age range and the guardian process for minors where consent is the applicable basis: **[OWNER + PRIVACY REVIEW]**

### Commercial terms

- Actual seller/provider identity, service scope, prices, taxes/fees, payment methods, receipt/tax document handling, and whether any real payment provider is used: **[OWNER TO CONFIRM]**
- What each product grants, access duration, number of attempts, timing/expiry, result visibility, and answer/solution release: **[PRODUCT OWNER TO CONFIRM]**
- What happens after interruption, platform failure, user-device/network failure, or a disputed result: **[PRODUCT OWNER TO CONFIRM]**
- Cancellation, refund eligibility/process/timing, retry requests, complaint channel, and support hours: **[OWNER TO CONFIRM]**
- Rules for account suspension/termination, exam integrity, intellectual property, service changes, effective date, and governing dispute process: **[OWNER + LEGAL REVIEW]**

## Draft structure for final documents

### Privacy Notice

1. Controller identity and privacy contact.
2. Personal data collected, source, and required/optional status.
3. Purpose and lawful basis per processing activity; distinguish contract/service processing from optional consent-based processing.
4. Consequences of not providing required information.
5. Recipients/processors and international transfers, if any.
6. Retention periods or criteria by record type.
7. Data-subject rights and how to submit a request.
8. Security summary, incident contact, and complaint channel.
9. Minor/guardian handling where applicable.
10. Notice version, effective date, and change history.

### Cookie / device-storage notice

Inventory the actual deployed site first. For each cookie or browser-storage key, record its name, purpose, provider, duration, and whether it is necessary. Document how users can manage optional categories if any are used. Do not claim “localStorage only” until the production host, authentication, analytics, and embedded third-party resources have been checked.

### Terms of Service

1. Provider identity, service scope, eligibility, and account rules.
2. Product contents, price/fees, payment flow, and when an order is accepted.
3. Entitlement/access period, exam attempts, timing, interruption and result rules.
4. Cancellation/refund/retry/complaint process.
5. Acceptable use, exam integrity, and intellectual property.
6. Service availability, changes, suspension/termination, and support.
7. Effective date, version, and how changes are communicated.

## Acceptance and evidence requirement

- Present the Privacy Notice at or before collection of personal data; do not treat a Terms checkbox as a substitute for a privacy notice or for any separate consent that is actually required.
- Keep necessary service terms acceptance distinct from optional processing consent.
- Before customer launch, record the accepted Terms version and timestamp against the account/registration event. If notice acknowledgement or consent is required for a specific purpose, record that purpose, notice/consent version, timestamp, and withdrawal state separately. Determine the exact schema and evidence requirements with the privacy owner before implementing them.
- Ensure an existing account can retrieve the current policy versions after sign-in.

## Legal reference for review

- Thailand Personal Data Protection Act B.E. 2562, Sections 19–23: consent conditions, minors, purpose limitation, data minimization, and notice before or at collection. Official government-hosted statute: <https://www.epad.go.th/fileupload/3589927270.pdf>.
- Office of the Consumer Protection Board guidance on online price/service-detail display: <https://www.ocpb.go.th/news_view.php?nid=13430>.

## Ready-to-send customer update

“ตรวจแล้วค่ะ Privacy Notice และ Terms มีหน้าในระบบแล้ว แต่ยังเป็นฉบับ Demo และไม่ตรงกับการเก็บข้อมูลจริงของ WebB จึงควรปิดก่อนเปิดรับลูกค้าหรือใช้ข้อมูลจริง ระหว่างนี้ทำ UAT ภายในด้วยข้อมูลสมมติได้ เรากำลังรวบรวมข้อมูลบริษัท ผู้ให้บริการที่เกี่ยวข้อง ระยะเวลาเก็บข้อมูล และเงื่อนไขบริการจริง เพื่อให้เอกสารฉบับสุดท้ายตรงกับระบบก่อนเผยแพร่ค่ะ”

## Next owner inputs

Provide or assign an owner for the unresolved facts above, especially (1) legal entity name/address and privacy contact, (2) data processors/regions and retention, (3) whether national ID is genuinely required and the user age/guardian process, and (4) final product/payment/access/refund terms. Until confirmed, keep this draft internal and keep customer UAT on synthetic data.
