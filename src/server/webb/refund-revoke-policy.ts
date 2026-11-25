type RefundOrder = { status: string; chargedAmount: number; currencyCode: string | null };
type RefundPurchase = { attemptsUsed: number; attempts: { status: string }[] };
type RefundEntitlementBinding = { productId: string; examSetId: string | null; examVersionId: string | null; manifestHash: string | null };

function canonicalBindings(bindings: readonly RefundEntitlementBinding[]): string[] | null {
  const normalized: string[] = [];
  for (const binding of bindings) {
    if (!binding.productId || !binding.examSetId || !binding.examVersionId || !binding.manifestHash) return null;
    normalized.push(JSON.stringify([binding.productId, binding.examSetId, binding.examVersionId, binding.manifestHash]));
  }
  return normalized.sort();
}

export function hasExactWebbRefundEntitlementMapping(expected: readonly RefundEntitlementBinding[], items: readonly RefundEntitlementBinding[], purchases: readonly RefundEntitlementBinding[]) {
  if (!expected.length || expected.length !== items.length || expected.length !== purchases.length) return false;
  const expectedRows = canonicalBindings(expected);
  const itemRows = canonicalBindings(items);
  const purchaseRows = canonicalBindings(purchases);
  return Boolean(expectedRows && itemRows && purchaseRows &&
    expectedRows.every((row, index) => row === itemRows[index] && row === purchaseRows[index]));
}

export function evaluateWebbRefundEligibility(input: { order: RefundOrder; purchases: readonly RefundPurchase[]; alreadyAuthorized: boolean; entitlementMappingValid: boolean }) {
  const { order, purchases } = input;
  const amountValid = Number.isFinite(order.chargedAmount) && order.chargedAmount > 0 &&
    Number(order.chargedAmount.toFixed(2)) === order.chargedAmount;
  const currencyValid = typeof order.currencyCode === "string" && /^[A-Z]{3}$/.test(order.currencyCode);
  const untouched = purchases.length > 0 && purchases.every((purchase) => purchase.attemptsUsed === 0 && purchase.attempts.length === 0);
  if (order.status !== "PAID" || !amountValid || !currencyValid || !untouched || input.alreadyAuthorized || !input.entitlementMappingValid) return { allowed: false as const };
  return { allowed: true as const, amount: order.chargedAmount, currencyCode: order.currencyCode! };
}

export function evaluateWebbRevokeEligibility(input: { paid: boolean; alreadyRevoked: boolean; attempts: readonly { status: string }[] }) {
  const activeAttempt = input.attempts.some((attempt) => attempt.status === "in_progress");
  return { allowed: input.paid && !input.alreadyRevoked && !activeAttempt, activeAttempt };
}
