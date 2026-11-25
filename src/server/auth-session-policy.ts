type SessionTokenTimes = { authIssuedAt?: unknown; iat?: unknown };

/** Keep the original login time stable while NextAuth reissues JWT cookies. */
export function getStableAuthIssuedAt(token: SessionTokenTimes, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (Number.isSafeInteger(token.authIssuedAt)) return token.authIssuedAt as number;
  if (Number.isSafeInteger(token.iat)) return token.iat as number;
  return nowSeconds;
}
