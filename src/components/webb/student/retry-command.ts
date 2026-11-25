/** Only a paid, canonically identified purchase may be changed across mock screens. */
export function authorizeCanonicalRetry<T extends { id?: string; paymentStatus?: string; examStatus: string }>(purchases: T[], purchaseId: string): T[] | null {
  const purchase = purchases.find((row) => row.id === purchaseId && row.paymentStatus === "paid");
  if (!purchase) return null;
  return purchases.map((row) => row.id === purchaseId ? { ...row, examStatus: "available" } : row);
}
