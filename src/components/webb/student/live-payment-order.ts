const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

export type PaymentOutcome = "success" | "failed" | "cancelled" | "timeout";

export function readWebbPaymentOrder(value: unknown, payload: unknown) {
  const row = record(value);
  const envelope = record(payload);
  if (typeof row.orderRef !== "string" || typeof row.chargedAmount !== "number" || !Number.isFinite(row.chargedAmount) ||
    typeof row.status !== "string" || !Array.isArray(row.items)) throw new Error("รูปแบบข้อมูลคำสั่งซื้อไม่ถูกต้อง");

  const expiresAt = typeof row.expiresAt === "string" ? Date.parse(row.expiresAt) : NaN;
  const serverTime = typeof envelope.serverTime === "string" ? Date.parse(envelope.serverTime) : NaN;
  return {
    orderRef: row.orderRef,
    chargedAmount: row.chargedAmount,
    status: row.status,
    paidAt: typeof row.paidAt === "string" ? row.paidAt : undefined,
    paymentMethod: typeof row.paymentMethod === "string" ? row.paymentMethod : undefined,
    simulatorEnabled: typeof row.simulatorEnabled === "boolean" ? row.simulatorEnabled : envelope.simulatorEnabled === true,
    deadline: Number.isFinite(expiresAt) && Number.isFinite(serverTime) ? Date.now() + expiresAt - serverTime : null,
    itemCount: row.items.length,
    items: row.items.map(record),
  };
}

export type LiveWebbPaymentOrder = ReturnType<typeof readWebbPaymentOrder>;

export function paymentOrderFromResponse(payload: unknown) {
  return readWebbPaymentOrder(record(payload).data, payload);
}

export function readActiveWebbPurchases(payload: unknown) {
  const envelope = record(payload);
  if (envelope.ok !== true || !Array.isArray(envelope.data)) throw new Error("รูปแบบข้อมูลคำสั่งซื้อไม่ถูกต้อง");
  return envelope.data.flatMap((value) => {
    const order = record(value);
    if (order.status !== "PAID" || !Array.isArray(order.purchases)) return [];
    return order.purchases.map(record).filter((purchase) => purchase.revocation === null);
  });
}

export function ownsWebbExam(
  purchases: ReturnType<typeof readActiveWebbPurchases>,
  offer: { examSetId: string; examVersionId?: string; productId: string; setName: string },
) {
  return purchases.some((purchase) => purchase.examSetId === offer.examSetId ||
    (offer.examVersionId && purchase.examVersionId === offer.examVersionId) ||
    (purchase.productId === offer.productId && purchase.setName === offer.setName));
}
