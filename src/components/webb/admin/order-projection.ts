import type { ClientOrder } from "../demo-store";
import type { AdminOrderRow } from "./admin-types";
/** Only identified Client orders are projected; old Admin fixtures stay independent. */
export function projectClientOrders(orders: ClientOrder[], productName: (id: string) => string): AdminOrderRow[] {
  return orders.filter((order) => !!order.id).map((order) => ({
    canonicalId: order.id,
    ref: order.ref,
    student: `${order.profileSnapshot.firstName} ${order.profileSnapshot.lastName}`.trim(),
    username: order.profileSnapshot.username,
    product: order.items.map((item) => productName(item.productId) + (item.examSet ? ` · ชุด ${item.examSet}` : "")).join(", "),
    base: order.items.reduce((sum, item) => sum + item.baseAmount, 0),
    charged: order.amount, method: order.method, day: order.createdAt.slice(0, 10), status: order.status,
  }));
}
