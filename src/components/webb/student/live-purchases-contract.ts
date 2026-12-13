type LivePurchase = Readonly<{ id: string; examStatus: string; versionBindingStatus: string; revoked: boolean }>;
type LiveOrder = Readonly<{
  id: string;
  orderRef: string;
  status: string;
  chargedAmount: number;
  createdAt: string;
  paidAt: string | null;
  paymentMethod: string | null;
  simulatorEnabled: boolean;
  items: readonly Readonly<{ id: string; productId: string; title: string; setId: string }>[];
  purchases: readonly LivePurchase[];
}>;

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

export function mapLiveWebbOrders(payload: unknown): LiveOrder[] {
  const envelope = record(payload);
  if (envelope.ok !== true || !Array.isArray(envelope.data)) throw new Error("WebB Live Orders response is invalid");
  return envelope.data.map((value) => {
    const row = record(value);
    if (typeof row.id !== "string" || typeof row.orderRef !== "string" || typeof row.status !== "string" ||
      typeof row.chargedAmount !== "number" || !Number.isFinite(row.chargedAmount) || typeof row.createdAt !== "string" ||
      !Number.isFinite(Date.parse(row.createdAt)) || !Array.isArray(row.items) || !Array.isArray(row.purchases)) {
      throw new Error("WebB Live Orders response is invalid");
    }
    const items = row.items.map((value) => {
      const item = record(value);
      if (typeof item.id !== "string" || typeof item.productId !== "string" || typeof item.title !== "string" || typeof item.setId !== "string") {
        throw new Error("WebB Live Order item is invalid");
      }
      return { id: item.id, productId: item.productId, title: item.title, setId: item.setId };
    });
    const purchases = row.purchases.map((value) => {
      const purchase = record(value);
      return {
        id: typeof purchase.id === "string" ? purchase.id : "",
        examStatus: typeof purchase.examStatus === "string" ? purchase.examStatus : "unknown",
        versionBindingStatus: typeof purchase.versionBindingStatus === "string" ? purchase.versionBindingStatus : "UNKNOWN",
        revoked: Boolean(purchase.revocation),
      };
    });
    return { id: row.id, orderRef: row.orderRef, status: row.status, chargedAmount: row.chargedAmount,
      createdAt: row.createdAt,
      paidAt: typeof row.paidAt === "string" && Number.isFinite(Date.parse(row.paidAt)) ? row.paidAt : null,
      paymentMethod: typeof row.paymentMethod === "string" ? row.paymentMethod : null,
      simulatorEnabled: typeof row.simulatorEnabled === "boolean" ? row.simulatorEnabled : envelope.simulatorEnabled === true,
      items, purchases };
  });
}

export function labelWebbOrderStatus(status: string): string {
  return ({ PENDING: "รอชำระ", PAID: "สำเร็จ", FAILED: "ไม่สำเร็จ", CANCELLED: "ยกเลิก", EXPIRED: "หมดอายุ", REFUNDED: "คืนเงินแล้ว" } as Record<string, string>)[status] || "ไม่ทราบ";
}

export function labelWebbPurchaseStatus(status: string): string {
  return ({ available: "พร้อมสอบ", started: "กำลังสอบ", submitted: "ใช้สิทธิ์สอบแล้ว", interrupted: "การสอบหยุดชะงัก" } as Record<string, string>)[status] || "ไม่ทราบสถานะ";
}
