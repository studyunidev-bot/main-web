# WebB E2E local run

- Default Playwright config is `playwright.config.ts`; it delegates to `playwright.webb.config.ts` and discovers tests under `tests/e2e`.
- The VS Code extension `ms-playwright.playwright` is recommended in `.vscode/extensions.json`.
- Browser tests target `http://127.0.0.1:3003` by default and require the local development server plus PostgreSQL from `.env.local` to be available.
- Copy `.env.e2e.example` to ignored `.env.e2e.local` and configure a dedicated authorized WebB test identity locally. Do not commit credentials or paste them into chat. Set `WEBB_E2E_MANUAL_LOGIN=1` to use a visible fresh sign-in instead.
- Every auth setup deletes its previous storage state before login/skip. Authenticated test projects are included only when fresh credentials or manual login are configured. Anonymous access checks run without credentials.
- Run `npx playwright test` from the workspace or use Playwright Test for VS Code. Authenticated test evidence requires a successful fresh login; skipped or undiscovered tests do not count as passed.
- Current local DB target is `studyunith_gatpat_a_next` on the owner's existing local PostgreSQL. As of 2026-11-03, 22/22 migrations are applied and the database has 36 WebB tables aligned with all 36 Prisma WebB models. Migrations 003/004 and readback evidence are recorded in the active plan/ledger. Test-data writes remain limited to the suite's transaction/rollback contract.
- The connected Browser policy currently denies agent access to `localhost:3003`. If this remains unavailable, the owner can run the tests in Playwright Test for VS Code with `WEBB_E2E_MANUAL_LOGIN=1`, complete a fresh sign-in in the headed test browser, and share the pass/fail/skip summary without sharing credentials or storage-state files.
- WebB PostgreSQL write tests require the exact opt-in `WEBB_RUN_LOCAL_DB_TESTS=1`; unset or `0` skips them and TAP reports them as skipped. Use only a disposable Development database for this opt-in suite. The tests use transaction rollback, but that does not substitute for a committed end-to-end persistence journey.
