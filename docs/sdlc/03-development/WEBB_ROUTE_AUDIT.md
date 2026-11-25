# WebB Page and Route Audit — Phase 2A

**Scope:** WebB App Router pages, navigation state, refresh/deep-link behavior, and source-level auth/permission gates. WebA excluded. The matrix was compiled before the fixes below; the implementation status is updated at the end.

**Evidence limits:** Inventory is from the current route files (32 `page.tsx` files) and their current destination components. `HEAD` is used as the pre-refactor baseline where route/component code exists; new untracked destination components are included in current evidence. Source inspection cannot prove browser Back/Forward, session redirects, or every role’s runtime rendering. Those are marked pending rather than PASS.

## Route matrix

| Screen / subpage | Current URL | Component / navigation | Refresh and direct URL | Proposed URL | Feature risk | Status / evidence |
|---|---|---|---|---|---|---|
| Public home | `/webb` | `WebBHome`; Next `Link` navigation | Route is addressable; home state is page-local | Keep | Low | Preserved by route; runtime pending |
| Login | `/webb/login` | `WebBAccount`; form state local | Direct route; session redirect behavior needs runtime check | Keep | Medium | Route exists; redirect/runtime pending |
| Registration | `/webb/register?step=N` | `WebBRegistrationFlow`; step encoded in query | Initial step is parsed from URL; step changes now push history and restore on `popstate` | Keep | Medium | Source fix done; runtime pending |
| TGAT details | `/webb/tgat` | `WebBSubjectDetails(kind="tgat")`; links to purchase | Route is addressable; selected package uses query/local state | Keep | Low | Route exists; runtime pending |
| A-Level details | `/webb/a-level` | `WebBSubjectDetails(kind="a-level")` | Route is addressable | Keep | Low | Route exists; runtime pending |
| Product catalog | `/webb/products` | `WebBProductCatalog` / purchase flow | Route is addressable; chosen item is local/query-backed | Keep | High | Route exists; readiness behavior covered by broken catalog rule; runtime pending |
| Checkout | `/webb/checkout?product=ID` | `WebBCheckout`; order context from query and mock persistence | Direct product URL supported; order state is persisted in mock storage | Keep | High | Route exists; runtime pending |
| Exam rules | `/webb/rules?...` | `WebBFlow` rules mode; URL carries product/set/ref/type/back | Direct context supported by search params | Keep | Medium | Route exists; runtime pending |
| Exam session | `/webb/exam?...` | `WebBExam`; URL carries product/set/ref/type | Direct context supported; attempt/session persistence is separate | Keep | Critical | Route exists; attempt recovery/back-forward pending |
| Success/result handoff | `/webb/success?...` | `WebBFlow` success mode; URL carries product/set/ref/type | Direct context supported by search params | Keep | High | Route exists; runtime pending |
| Error handoff | `/webb/error?product=ID&reason=...` | `WebBFlow` error mode | Direct context supported by search params | Keep | Medium | Route exists; runtime pending |
| Student profile | `/webb/profile` | `WebBStudentArea(mode="profile")` | Separate direct route; auth redirect handled client-side | Keep | Medium | Route exists; auth runtime pending |
| Student overview | `/webb/student?view=overview` | `WebBStudentArea`; view selected from URL then local state | Refresh restores view; view navigation now pushes browser history and syncs `popstate` | Keep | Medium | Source fix done; runtime pending |
| Student exam list | `/webb/student?view=exam` | Same StudentArea view switch | Refresh and history restoration are source-supported after fix | Keep | High | Source fix done; runtime pending |
| Student results list | `/webb/student?view=results` or `/webb/results` | StudentArea results view | Both paths exist; direct `/webb/results` retained; in-page view now pushes history | Keep both for compatibility | Medium | Source fix done; runtime pending |
| Student result detail | `/webb/results/[part]` | `WebBResultDetail`; dynamic `part` | ID/path parameter survives refresh; ownership/runtime check pending | Keep | High | Route exists; runtime pending |
| Student sub-result | `/webb/student?view=subresults&part=ID` | StudentArea; selected part in query | Query restores part; selecting a result part now pushes history and restores on Back/Forward | Keep | Medium | Source fix done; runtime pending |
| Student solutions | `/webb/solutions` or `/webb/student?view=solutions` | StudentArea solutions view | Direct route and query view exist | Keep both for compatibility | High | Route exists; access/runtime pending |
| Student ranking | `/webb/ranking` or `/webb/student?view=ranking` | StudentArea ranking view/overlay | Query restores overlay; direct `/ranking` retains its mode fallback; entering from Student now pushes history | Keep both for compatibility | Low | Source fix done; runtime pending |
| Student purchases | `/webb/student?view=overview` (purchase panel within overview) | StudentArea; local sub-view/section | Parent URL survives; section anchor/state runtime not proven | Keep existing URL; no separate route justified by source | Medium | Unverified runtime; avoid unnecessary route split |
| Policy page | `/webb/policies/[policy]` | Dynamic policy page | Slug in URL; refresh supported by route shape | Keep | Low | Route exists; runtime pending |
| Status compatibility redirect | `/webb/status` → `/webb/student?view=exam#exam-list` | Server `redirect()` | Redirect is deterministic | Keep redirect | Low | Source-preserved; runtime pending |
| Sitemap | `/webb/sitemap` | Static link list | Direct route | Keep | Low | Route exists; runtime pending |
| Admin dashboard | `/webb/admin/dashboard` | Admin layout guard + `WebBAdminDemo(activeScreen="overview")` | Direct route; unauthenticated login now returns to originally requested route context | Keep | High | Source fix done; auth runtime pending |
| Admin members | `/webb/admin/students` | `WebBAdminDemo(activeScreen="students")` | Direct route; filters/table local state resets on refresh | Keep | Medium | Route exists; filter persistence not defined in source; runtime pending |
| Admin admins/permissions | `/webb/admin/admins` | `WebBAdminDemo(activeScreen="admins")` | Direct route; role state is mock persisted, selected view direct | Keep | High | Route exists; permission enforcement/runtime pending |
| Admin approvals | `/webb/admin/approvals` | `WebBExamApprovals` | Direct route | Keep | High | Route exists; action/permission runtime pending |
| Admin audit log | `/webb/admin/audit` | `WebBAdminDemo(activeScreen="audit")` | Direct route | Keep | Medium | Route exists; runtime pending |
| Admin finance | `/webb/admin/finance` | `WebBAdminDemo(activeScreen="finance")` | Direct route | Keep | High | Route exists; runtime pending |
| Admin manual/help | `/webb/admin/manual` | `WebBAdminManual` | Direct route | Keep | Low | Route exists; runtime pending |
| Admin orders | `/webb/admin/orders` | `WebBAdminDemo(activeScreen="orders")`; Link tabs to payments | Direct route; order tab is URL-backed by screen | Keep | High | Route exists; runtime pending |
| Admin payments | `/webb/admin/payments` | Dynamic `/admin/[screen]` → `WebBAdminDemo`; payment tab URL-backed by screen | Direct route through dynamic segment | Keep | High | Route exists; runtime pending |
| Admin real exam list | `/webb/admin/real-exams?product=ID&set=ID&family=ID&tab=TAB&view=VIEW` | Explicit page → `WebBAdminDemo(activeScreen="real-exams")`; selectors and tabs were local state | Screen route is direct; selected exam context reset on refresh and was not in URL | Keep route; query identifies selected exam context | High | Source issue; query parsing/push/popstate now implemented; runtime pending |
| Admin trial exam list/detail | `/webb/admin/trial-exams?product=ID&set=ID&tab=TAB&view=VIEW` | Explicit page → `WebBAdminDemo(activeScreen="trial-exams")`; selectors and view were local state | Screen route is direct; selected context reset on refresh | Keep route; query identifies selected exam context | High | Source issue; query parsing/push/popstate now implemented; runtime pending |
| Admin exam management and catalog alias | `/webb/admin/exam-management?tab=TAB&product=ID` and `/webb/admin/exam-catalog` | Dynamic route → `WebBExamCatalog`; selected-set view tabs call `openManagementTab` | `tab` initializes direct load; clicks now push query state and restore on `popstate` | Keep both URLs; persist selected tab in query | High | Source fix done; `solutions` is accepted; runtime pending |
| Admin exam management set detail | `/webb/admin/exam-catalog/[familyId]/[setId]?tab=TAB&product=ID` | Dynamic page → `WebBExamCatalog(focusFamilyId, focusSetId)` | Family/set path and optional tab/product query initialize the detail view on refresh | Keep path and optional query context | High | Source fix done; invalid IDs/runtime pending |
| Admin product/content/payment/result aliases | `/webb/admin/[screen]` where screen is one of `products`, `content`, `payments`, `entitlements`, `attempts`, `results`, `solutions`, `finance`, `admins`, `audit`, `settings`, `students`, `orders`, `trial-exams`, `real-exams`, `exam-management`, `exam-catalog` | Dynamic route validates an allowlist; screen and several query contexts select the existing UI | Addressable for allowlisted aliases; unknown values call `notFound()` | Keep all allowlisted aliases; do not invent `/admin/catalog` | High | Source mapping exists; runtime/role/action checks pending |
| Admin settings | `/webb/admin/settings` | `WebBAdminDemo(activeScreen="settings")`; internal Link to admins | Direct route | Keep | High | Route exists; runtime pending |

## Source findings and completed route changes

1. Student views and registration steps originally used `replaceState`, so URL/refresh worked but history entries were replaced. `WebBStudentArea` and `WebBRegistrationFlow` now push entries and sync state on `popstate`.
2. `WebBSubjectDetails` only accepts set A and normalizes other set values; this is a constrained selector, not a lost subpage. The product family and set-detail Admin navigation use existing links/routes.
3. `/admin/exam-management` resolves to `WebBExamCatalog` (not `WebBAdminDemo`). Its tab previously lived only in `managementTab`; it now updates `tab` in the URL and restores on `popstate`. Dynamic and set-detail pages parse the tab/product context.
4. Real/trial Admin exam selection and view were local state; their route pages now parse product/set/tab/view query values and the component synchronizes browser history.
5. Admin auth guard originally hard-coded the dashboard callback. It now returns to the originally requested WebB Admin pathname/query/hash. Permission/runtime behavior remains pending.
5. Modal, dropdown, menu-open state, toast, unsaved form draft, and other transient UI state remain ephemeral by design; they do not need independent routes unless existing behavior establishes otherwise.

## Catalog / Offer / Publication source contract

The existing parity audit identified that Admin writes family/set/offer state to `webb-admin-mock:exam-catalog-v2`, while Student availability combines global sales, an aggregate product projection, and a separate version-scoped content publication flag. `admin/catalog-store.ts` projects open family+offer to product sales status but preserves an existing `contentStatus`; `WebBSubjectPurchaseFlow.tsx` gates TGAT with `productAvailability()` and `isDemoContentPublished()` and checks supplied exam files by set. This permits an open offer to remain unavailable to Student due to stale aggregate product/publication state. No Order, Purchase, Entitlement, Attempt, Result, or version snapshot data should be rewritten by a readiness fix.

## Route implementation plan

1. Fix new-sale readiness from the canonical Catalog family/set/offer plus the existing global sale toggle and required content/version readiness. Keep existing purchased access independent of new-sale status.
2. Add focused domain regression coverage for the readiness combinations and existing entitlement preservation.
3. Make Student in-page navigation use browser history entries and synchronize on `popstate`, retaining current paths/query aliases.
4. Make Admin exam-management tab/product/set/detail context URL-backed; preserve existing `/webb/admin/*` URLs and query conventions.
5. Verify only affected Student and Admin routes through targeted tests and, where the existing browser context is available, focused runtime navigation. Full E2E and production build are outside this route-focused verification unless targeted type checking requires them.

## Route inventory coverage

All 32 current `page.tsx` route files were inventoried. Dynamic Admin aliases are enumerated in the matrix row for `/webb/admin/[screen]`; explicitly matched pages keep their explicit route wrapper. Inventory: `/webb`, `/webb/login`, `/webb/register`, `/webb/tgat`, `/webb/a-level`, `/webb/products`, `/webb/checkout`, `/webb/rules`, `/webb/exam`, `/webb/success`, `/webb/error`, `/webb/profile`, `/webb/student`, `/webb/results`, `/webb/results/[part]`, `/webb/solutions`, `/webb/ranking`, `/webb/policies/[policy]`, `/webb/status`, `/webb/sitemap`, `/webb/admin/approvals`, `/webb/admin/orders`, `/webb/admin/finance`, `/webb/admin/admins`, `/webb/admin/real-exams`, `/webb/admin/settings`, `/webb/admin/audit`, `/webb/admin/trial-exams`, `/webb/admin/[screen]`, `/webb/admin/manual`, `/webb/admin/students`, `/webb/admin/dashboard`, `/webb/admin/exam-catalog/[familyId]/[setId]`.

## Implementation and verification status

- Source-level route audit: 32 page files inventoried; transient modal/dropdown/form states remain transient.
- Catalog readiness fix: one shared new-sale predicate now combines family status, matching offer status, global sales toggle, product override, content publication and supplied exam readiness. Student selector, Checkout, and Admin Catalog summary use it. It does not mutate historical orders, purchases, entitlements, attempts, results, or snapshots.
- Route fixes: Student view/part and registration-step changes now push browser history and restore on `popstate`; Admin exam tabs and selected product/set/view are URL-backed; set detail reads query state; Admin login callback retains the requested path.
- Runtime status from the original Phase 2A pass was pending. See the Phase 2B runtime verification below for checks now completed and route behaviors that remain unverified.
- Targeted tests: 7 passed (catalog readiness 4, registration persistence 3); an additional targeted run including route guards passed 19 tests. TypeScript `npx tsc --noEmit --incremental false` passed. Production Build and Full E2E were intentionally not run.

## Phase 2B Runtime Verification — 2026-11-01

- Reused Chrome CDP on `127.0.0.1:9223` and the existing WebB dev server on `127.0.0.1:3003`. Each harness run used a disposable isolated BrowserContext; no existing browser storage, API, database, or real payment was used.
- `scripts/webb-payment-browser.mjs` completed 52 route/auth/history/permission checks with 0 Browser console errors. This covered Registration step URLs and wizard history, Student overview/exam/results view URLs and refresh/back/forward, the unauthenticated Admin callback, 18 Admin route screens, Admin catalog detail/tab history, the exam-management solutions deep link, sidebar active state, and Support/Finance menu visibility.
- Login page direct load, Registration step 3 refresh, Student results refresh, and Admin catalog content-tab refresh stayed on their requested URL/context. Registration, Student view, and Admin catalog tab Back/Forward checks passed. Real/trial exam query context loaded by direct URL, but its refresh/back-forward persistence was not exercised.
- Support role hid Finance and showed Students; Finance role showed Finance and hid Students. Direct Support navigation to Finance kept the URL but rendered no Finance main content. The test did not verify a server-side authorization boundary or a redirect/denial message.
- Student Registration showed TGAT Set A as enabled. Admin catalog detail loaded and showed the `Full TGAT` offer. The harness did not read the persisted Offer/Product/Publication records by stable ID across both views; exact status projection parity remains pending.
- The initial route harness run stopped on an invalid test assumption (`/webb/admin/exam-sets` is not an App Router page or linked screen) and a Node-side `document` assertion in the harness. The harness was corrected; the final run completed. No application route was added for that invalid URL.
- Verification commands: targeted WebB Node tests passed 25/25 using the repository's `--experimental-strip-types` loader; `npx tsc --noEmit --incremental false --pretty false` passed; `npm run build` passed. The production build included the whole application as a build check; no API was enabled.

### Remaining route/runtime checks

- Direct URL/refresh/history still need checks for Student result-part and ranking contexts, real/trial Admin selected-set query persistence, and legacy credential/session behavior. Browser testing covered route rendering and role-aware navigation but not unsaved form drafts or every filter/tab state.
- Do not infer full permission security from hidden menus or empty UI; server/API enforcement is outside this mock-only verification.
