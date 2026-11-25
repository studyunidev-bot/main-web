export function isWebbLocalDbTestEnabled(value = process.env.WEBB_RUN_LOCAL_DB_TESTS) {
  return value === "1";
}
