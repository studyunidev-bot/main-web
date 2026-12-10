export function expectedWebbE2eDatabaseName() {
  const configured = process.env.WEBB_E2E_DATABASE_NAME;
  if (!configured) return "studyunith_webb_closeout_20261104";
  if (!/^webb_(?:e2e|uat_test)_[a-z0-9_]+$/.test(configured)) {
    throw new Error("WEBB_E2E_DATABASE_NAME must identify an isolated local WebB test database");
  }
  return configured;
}
