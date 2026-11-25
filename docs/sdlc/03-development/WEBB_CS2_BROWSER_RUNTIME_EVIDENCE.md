# WebB CS2 Browser Runtime Verification Evidence

**Checked:** 2026-11-01
**Scope:** Three CS2 critical Browser flows only.
**Result:** All three earlier critical flows **PASS in Mock Admin mode**. Live Shared Login, WebB Membership, Catalog API, and unauthorized 401 checks now **PASS** against the Development DB. Live authoring/publication remain **NOT TESTED** because the DB has no Product, Exam Set, or question content; CS2 Live Runtime is not complete.

## Runtime availability checks

| Check | Observed result |
|---|---|
| In-app Browser instance list | `[]`; used the user's provided Local Playwright runtime instead |
| Local Playwright runtime | `/tmp/webb-browser-e2e/node_modules/playwright`, version 1.64.1 |
| Chrome executable | `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`, launched headless by Playwright |
| Dev Server | HTTP 200 at `http://localhost:3003/webb/admin/real-exams?...` |
| Host behavior | `127.0.0.1:3003` served HTML but returned 403 for Next.js chunks; the same server worked at `localhost:3003`. No project config was changed. |
| Browser data | Fresh isolated BrowserContext; mock Admin session only; context discarded after the run |

The existing payment harness depends on an unavailable CDP endpoint and does not cover CS2. The targeted Playwright script was run from `/tmp/webb-browser-e2e/cs2-runtime-verification.mjs`; no project dependency changed. It used the existing repository PDF `public/exams/tgat/tgat1-set-04.pdf`, not a fabricated exam artifact. The first test attempt exposed a harness race: polling IndexedDB created an empty database before the application initialized its object store. The harness was corrected to wait for the upload UI to finish before reading IndexedDB; the successful run below made no application-source changes.

## Critical flows

| Flow | Status | Evidence |
|---|---|---|
| Draft → Review → Publish | **PASS** | Created Draft `e115f3e3-f5aa-4761-b694-05dcf0f7d4fb`; same ID and Draft reloaded. Captured 60 questions, version-bound Answer Keys/Scoring and the uploaded artifact; selected existing eligible reviewer `ADM-001`; Admin Publish action succeeded. Canonical Manifest SHA-256 verified from the stored manifest. |
| IndexedDB PDF Readback / Reload / SHA-256 | **PASS** | Stored and read back 627,393 PDF bytes through IndexedDB before and after page reload. Declared and recomputed SHA-256 both equal `f3124293f25d806db7f45a056ff8d517251605c7941460f68262c226ecc5cd8b`; the published manifest references the artifact ID. |
| Published Version Immutability / Revision | **PASS** | After reload, the published manifest remained byte-for-byte unchanged; the published editor was absent and the Revision action was available. Created Draft revision `cfdf6b1e-c7c7-4fe5-9056-c76144d6f656`, linked to the published parent, with the next revision number; parent manifest remained unchanged. |

## Disposition

## Earlier Live Admin Attempt — 2026-11-01

The same three Mock Admin flows were rerun after the Live API work and **PASS**. Current run created Draft `491b000f-3992-4eeb-af11-66f6267842c5` and Revision `d4af7109-2410-44c4-8186-d49414cc50ab` inside an isolated BrowserContext; IndexedDB bytes were 627,393 and declared/recomputed SHA-256 matched `f3124293f25d806db7f45a056ff8d517251605c7941460f68262c226ecc5cd8b`. Screenshots: `/tmp/webb-browser-e2e/cs2-published.png` and `/tmp/webb-browser-e2e/cs2-revision.png`.

Live Admin verification was attempted against a separate Live-Adapter Development runtime on port 3013. Production compilation passed. Staff Demo sign-in did not authenticate (the Browser remained at `/auth/sign-in`); a read-only DB query found **0 active WebB Admin memberships**. Browser requests without a session received HTTP **401** from both Admin Session and Exam Version APIs. No role bootstrap, user/permission change, or catalog/version data write was performed. Therefore Live Draft CRUD and Live Publication are **NOT TESTED**, unauthenticated access remains denied, and **CS2 is PARTIAL, not COMPLETE** pending an authorized shared Staff Super Admin session. Compact evidence: `/tmp/webb-browser-e2e/cs2-live-admin-access.json`.

## Latest Live Login and API Run — 2026-11-01

- Development target: `studyunith_gatpat_a_next` on loopback. It contains 21 `webb_` tables; no non-WebB table was modified.
- Created the requested development identity in shared `User` with base role `USER`, plus one `webb_admin_roles` role and one `webb_admin_memberships` row. No `SiteMembership` or WebA membership was created.
- Playwright login through the Live-mode NextAuth UI **PASS** at both `http://127.0.0.1:3013` and `http://localhost:3013`. Session role is `USER`, `siteKey` is `webb`; `/api/webb/admin/session` returns `200` and WebB role `Super Admin`.
- Authenticated `/api/webb/admin/catalog` returns `200`; unauthenticated Admin Session and Exam Version API requests return `401`.
- Mutation requests with nonexistent Product/Exam Set IDs return `409` with the relationship validation error and create no row. Same-origin validation now passes on both loopback hostnames.
- Read-only row counts: `webb_products=0`, `webb_exam_sets=0`, `webb_exam_versions=0`, `webb_exam_questions=0`, `webb_answer_key_revisions=0`, `webb_scoring_revisions=0`, `webb_review_records=0`, `webb_exam_version_artifacts=0`. Therefore live Draft → Review → Publish, Revision, Artifact readback, and Published immutability are **BLOCKED/NOT TESTED** until real exam catalog/content is present; no sample content was inserted.
- Auth State is stored with mode `0600` at `/tmp/webb-browser-e2e/live-admin-localhost.json` and `/tmp/webb-browser-e2e/live-admin-loopback.json`. Compact run evidence: `/tmp/webb-browser-e2e/live-auth-api-evidence.json`.

## Dev Server CS2 Browser Run — 2026-11-01

- Target: `http://localhost:3003` (the active Next.js Dev Server). The focused Playwright harness ran in a fresh BrowserContext with only the WebB demo Admin local session; its writes were isolated to that browser profile.
- Draft → Review → Publish: **PASS**. Created and reloaded stable Draft `000dc82f-6116-4144-a462-6a513a1e65ca`, bound 60 existing questions, selected existing reviewer `ADM-001`, published, and verified the canonical manifest SHA-256.
- IndexedDB PDF Readback / Reload / SHA-256: **PASS**. Read back 627,393 bytes after reload; actual and declared SHA-256 matched `f3124293f25d806db7f45a056ff8d517251605c7941460f68262c226ecc5cd8b`.
- Published Version Immutability / Revision: **PASS**. Published manifest remained unchanged after reload; created Draft revision `0946f925-c7f0-41e3-90d7-e29e8af8316f` without mutating the parent.
- Browser screenshots: `/tmp/webb-browser-e2e/cs2-published.png`, `/tmp/webb-browser-e2e/cs2-revision.png`; executable assertions: `/tmp/webb-browser-e2e/cs2-runtime-verification.mjs`.
- Focused Webb regression script: **128 passed, 0 failed, 3 skipped**; compiled core/domain tests: **43 passed**. The script's targeted TypeScript compilation completed before the core tests. Production Build was not rerun because the active Dev Server uses the shared `.next` output directory.
- Live API read-only check on the same server: Admin Session and Catalog returned HTTP 200, but the UI runtime remains in Mock mode and the Live Catalog has **0 Products / 0 Exam Sets**. The saved Live Auth State reached `/auth/sign-in` when opening Admin UI in this Mock-mode Dev Server. Consequently, Live Admin Draft/Review/Publication is **NOT TESTED**; no catalog/version rows were written and no CS2 Live PASS is claimed.

### Gate disposition

At the time of the prior run, the three CS2 critical flows were verified **PASS in Dev Server Mock Admin runtime** and Live Admin Publication remained **PARTIAL/BLOCKED**. The later Live Gate review below switched the Dev Server UI to Live mode; genuine Product/Exam Set content is still required. Do not seed invented exam data to manufacture a passing publication.

## Live Publication Gate — Runtime and Source Inventory — 2026-11-01

### Runtime mode and database

- The Admin UI selects Live mode only when `NEXT_PUBLIC_WEBB_DATA_SOURCE === "live"` in `src/components/webb/admin/webb-admin-api.ts`. It was unset for the previous Dev Server run, which is why the Mock Browser harness passed while the real API remained independently available.
- Set `NEXT_PUBLIC_WEBB_DATA_SOURCE=live` in the local `.env.local` Development configuration. Playwright with the existing Live Auth State now remains on `/webb/admin/real-exams`; `/api/webb/admin/session` and `/api/webb/admin/catalog` both return **200**. No credentials are recorded here.
- Read-only database inspection validated loopback host and database `studyunith_gatpat_a_next`. Counts: products **0**, offers **0**, exam sets **0**, versions **0**, questions **0**, artifacts **0**, answer-key revisions **0**, scoring revisions **0**, review records **0**. No database rows were written.

### Candidate source mapping (not imported)

| Existing source | Candidate `webb_` destination / contract binding | Evidence and limitation |
|---|---|---|
| `src/components/webb/data.ts` (`WEBB_PRODUCTS`) | `webb_products` | Static catalog definitions, including TGAT1/2/3, TGAT2+3, Full TGAT; not an approved import manifest or complete offer/set policy. |
| `src/components/webb/webb-exam-catalog-data.ts` (`initialCatalog`, local mock storage) and `src/components/webb/admin/admin-domain-fixtures.ts` (`initialProducts`, `initialExamSets`) | `webb_offers`, `webb_offer_sets`, `webb_exam_sets` | Demo fixtures. Set `A` and source PDF set `04` are not authoritatively mapped; fixture sale states/prices cannot be assumed as production values. |
| `src/components/webb/mock-exam-questions.ts` (`MOCK_EXAM_PAGES`, 60 questions) | `webb_exam_questions` under `webb_exam_versions.id` | Explicitly mock questions; not eligible for Live publication. |
| `public/exams/tgat/{tgat1,tgat2,tgat3}-set-04.pdf` | immutable artifact referenced by `webb_exam_version_artifacts`, then by the version manifest | Actual repository bytes exist and hashes are recorded below, but no approved mapping to a Live Exam Set/Version or evidence that these are the authorized current publication sources. |
| `public/solutions/tgat/{tgat1,tgat2,tgat3}-set-04.pdf` | solution publication/artifact reference, separately from answer-key readiness | Files exist, but learner visibility/version policy and approved mapping are not established by the files alone. |
| `src/components/webb/admin/useAdminExamContent.ts` mock keys and `defaultAnswerScoringRules()` in `admin-domain-fixtures.ts` | `webb_answer_key_revisions`, `webb_scoring_revisions` | Local mock state/default scoring shapes are not an authoritative keyed Answer Key or approved scoring revision. TGAT3 dynamic scoring must be supplied/reviewed for the exact source version. |
| Mock reviewer `ADM-001` and local review state | `webb_review_records` bound to the exact version and real reviewer `User.id` | Mock identity is not a database reviewer record. Live Review Evidence is absent. |

| Repository PDF | SHA-256 of current file bytes |
|---|---|
| `public/exams/tgat/tgat1-set-04.pdf` | `f3124293f25d806db7f45a056ff8d517251605c7941460f68262c226ecc5cd8b` |
| `public/exams/tgat/tgat2-set-04.pdf` | `c1e8c0e30a6fc8110ae7789d05456f1f7182d3ae9c27ee7b29b99e5dd1ece120` |
| `public/exams/tgat/tgat3-set-04.pdf` | `9e15527075ecf96d046467a8836ab5828f63d3fa73d7a92b3dd5c6e13aff499c` |
| `public/solutions/tgat/tgat1-set-04.pdf` | `bb3583c5461d922a3cfad0fbad7dbb7a51c313ec95f66c4737ee1d1009a6df5a` |
| `public/solutions/tgat/tgat2-set-04.pdf` | `b87215e6c77d92960b28a5734a03d7aab176487cd824f4631db4c4214cc2e365` |
| `public/solutions/tgat/tgat3-set-04.pdf` | `945fda4d144f5b12412e3197cac03435c9f64c9e68cdac46eaf04f985af625bf` |

### Development identity verification

The current row for `demo-web-b@studyunith.local` exists in shared `User` with ID `bd74bb52-b316-4043-899f-a83d12fdc360`, base role `USER`, active status, and one active WebB `super-admin` membership. It has **no SiteMembership**, so this provisioning did not grant WebA access. The guarded script `scripts/provision-webb-dev-admin.mjs` refuses to create the identity if it already exists and scopes its writes to `User`, `webb_admin_roles`, and `webb_admin_memberships`. This audit created no account or membership.

### Disposition

- Mock Admin Browser flows: **PASS** (see previous Dev Server run).
- Live Admin UI selection and authenticated Admin APIs: **PASS** after the local Development mode change.
- Live unauthorized API denial: **PASS** after the mode change; unauthenticated `/api/webb/admin/session` and `/api/webb/admin/catalog` both returned **401**. No auth bypass was added.
- Live Draft/Review/Publish, Revision, database readback, and immutable artifact verification: **NOT TESTED / DATA BLOCKED**. No Products, Exam Sets, Questions, Answer Keys, Scoring Revisions, or Review Records exist in the verified Development database. The PDFs are candidates only; their authoritative set/version mapping and source-content approval are missing.
- Import: **NOT PERFORMED**. Before a safe import, an authorized source package must provide product/offer/set IDs and policy, actual versioned question content, answer keys, scoring revision (including TGAT3 policy), reviewer identity/evidence, and explicit mapping of the existing exam PDFs to parts and set/version. Then prepare an idempotent, transactional import with pre/post counts and rollback before writing.
- CS2 remains **PARTIAL**, not complete; do not start CS3 until the Live Publication Gate has real approved content and passes Browser plus database readback/immutability assertions.
- Login redirect and the shared WebB origin guard were corrected and covered by targeted regressions. Tests: `8/8` auth/origin tests PASS; TypeScript and Live-mode Production Build PASS.

## Dynamic Exam D1 — Set / Part / PDF Binding Safety — 2026-11-01

- **Automated evidence:** `node --experimental-strip-types --test tests/webb/exam-document-binding.test.mjs` — 9/9 PASS. Covers the confirmed Set A mapping (including Admin's explicit legacy mapping), unknown Set rejection, explicit mapped Part, Product/Set/Part/Version mismatch, non-Draft rejection, no storage call on rejection, and refusal to synthesize Question references from counts.
- **Regression evidence:** `bash scripts/test-webb.sh` — 134 PASS / 3 SKIP, core 8/8, domain integration 43/43. `tsc --noEmit --incremental false` PASS. `graphify update .` completed. `git diff --check` PASS.
- **Behavior:** Set A legacy mapping remains sourceSet `04`. Unknown Set has no Part, source PDF, count, or duration fallback. A new mapped Set binds the selected Part to the selected Draft Version after checking stable Product/Set/Version IDs. Published Versions cannot receive new upload bindings. New Sets carry zero assumed question count/duration and no PDF alias; authoring/import must supply real Question records. Validation runs before either IndexedDB storage or Live upload. Older document records remain readable with no automatic Version assignment.
- **Runtime limits:** Browser Admin upload was NOT TESTED. The verified Development DB inventory still has no Product/Exam Set/content rows, so no live row was used and no data was written. No WebA source/table, Prisma schema, migration, or Production data was changed.
- **Gate:** D1 is **PARTIAL** pending Browser verification with an authorized Development Set mapping. D2 has not started.

## D1 Browser Safety and D2 Contract Checkpoint — 2026-11-01

- **D1 Browser evidence:** `/tmp/webb-browser-e2e/d1-browser-safety.json`; isolated Mock Development Runtime with actual UI interactions. PASS: confirmed legacy Set A PDF mapping; Published Version rejected a new binding; synthetic Unknown Set rejected with metadata/artifact counts unchanged; Admin displayed a clear validation error. This does not represent Live Content or Live Publication.
- **D1 Technical Gate: PASS / COMPLETE.** Browser assertions plus targeted binding regressions, full TypeScript, WebB regression runner, and diff checks establish the technical gate. The earlier D1 `PARTIAL` entry above records the status before this browser run and is superseded by this checkpoint.
- **CS2 Live Content Gate: BLOCKED / NOT TESTED.** The previously verified Development database had no approved Product/Offer/Exam Set/Version/Question/Answer Key/Scoring/Review content. The isolated synthetic Set was not written to that database. Do not mark CS2 Live complete.
- **D2 implementation evidence:** Generic Part/Version-Part contract and additive Prisma models/migration were added. Focused contract tests **11/11 PASS**, Prisma schema contract tests **17/17 PASS**, `prisma validate` **PASS**, TypeScript **PASS**. Migration `202611010008_webb_dynamic_exam_parts` is prepared only and has not been applied.
- **D2 boundary finding:** `WebBAdminDemo.tsx` and `useAdminExamContent.ts` still read some Exam Set/content state through `useAdminMockData`; the dynamic contract/schema is not yet a Live authoring adapter. Keep D2 **PARTIAL** until existing Live repositories/APIs own those reads and writes, without hiding Admin actions or substituting empty data silently.
- **Limit:** D2 Admin dynamic Part CRUD/runtime integration and approved source content import are outstanding. No Live Publication claim is made.

## D2 Live Admin Persistence Update — 2026-11-01

- **Live Parts/Version persistence:** WebB Admin Part API supports authorized read/create/update/reorder; Draft and Revision APIs persist stable Version Part snapshots and validate Set ownership. The additive migration `202611010008_webb_dynamic_exam_parts` was applied to the verified isolated Development database; transaction readback test passed and rolled test rows back. No exam content was seeded.
- **Mock fallback removed for exam content in Live UI:** Exam Set/Section Settings, Answer Key, Scoring, Review and TGAT3 Mock rules now initialize empty and are not read from or written to Mock Storage. Legacy TGAT plan defaults are not used in Live mode. Pending document metadata is ephemeral; artifact bytes use the existing storage/API path. The screen labels unavailable Live content APIs; mock Admin records are not accepted as reviewers.
- **Automated evidence:** `node --test tests/webb/admin-live-no-mock-fallback.test.mjs tests/webb/admin-exam-parts-api.test.mjs tests/webb/admin-version-api.test.mjs` — **8/8 PASS**. `npx tsc --noEmit --incremental false` — **PASS** after fixing the empty ExamPlan's `sourceSet`; `git diff --check` — **PASS**. The direct Node run of `.mjs` tests importing `.ts` was not supported by Node 22.14 and is not counted as a product failure. PostgreSQL rollback test from this D2 work — **1/1 PASS**.
- **Browser:** **NOT TESTED for this update.** The 3013 Live runtime was unavailable; 3003 answered HTTP 200 but its running process was not verified as Live mode. No Mock runtime evidence is represented as Live evidence.
- **Gate:** **D2 TECHNICAL PARTIAL.** Dynamic catalog/Parts/Version persistence and Live no-mock fail-closed state are implemented. Live Questions, Answer Key, Scoring and Review persistence/authoring are still outstanding. **CS2 LIVE CONTENT remains BLOCKED** until approved source content exists and Live Draft → Review → Publish plus database readback/immutability is verified.
