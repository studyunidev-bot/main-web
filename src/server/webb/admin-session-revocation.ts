export function isWebbAdminSessionRevoked(issuedAt: number | null | undefined, revokedBefore: number | null | undefined) {
  if (revokedBefore === null || revokedBefore === undefined) return false;
  return !Number.isSafeInteger(issuedAt) || (issuedAt as number) < revokedBefore;
}

export function canUseWebbAdminAuthBeforeRevocationMigration(error: unknown, featureEnabled: boolean) {
  return !featureEnabled && typeof error === "object" && error !== null && "code" in error && error.code === "P2021";
}
