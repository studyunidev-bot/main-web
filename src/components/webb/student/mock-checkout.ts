type PurchasedSets = Record<string, string[] | boolean>;
type OrderSummary = { ref: string; product: string; amount: number; payment: string; date?: string; status: string };
export function readPurchasedSets(): PurchasedSets | null {
  try {
    const saved = window.localStorage.getItem("webb-demo-purchased-sets");
    return saved ? JSON.parse(saved) as PurchasedSets : null;
  } catch { return null; }
}
export function savePurchasedSets(sets: PurchasedSets): void {
  window.localStorage.setItem("webb-demo-purchased-sets", JSON.stringify(sets));
}
export function saveOrderSummary(order: OrderSummary): void {
  window.localStorage.setItem("webb-demo-order", JSON.stringify(order));
}
