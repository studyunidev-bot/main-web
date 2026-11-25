import type { DemoOrder } from "./admin-types";

export type PaysoFeeBreakdown = {
  feeBeforeVat: number;
  vat: number;
  totalDeduction: number;
};

export function paysoFeeBreakdown(order: DemoOrder): PaysoFeeBreakdown {
  if (order.status !== "สำเร็จ") {
    return { feeBeforeVat: 0, vat: 0, totalDeduction: 0 };
  }
  const feeBeforeVat = Math.max(5, Math.round(order.charged * 0.0135 * 100) / 100);
  const vat = Math.round(feeBeforeVat * 0.07 * 100) / 100;
  return { feeBeforeVat, vat, totalDeduction: feeBeforeVat + vat };
}

export function normalizeOrders(value: DemoOrder[]): DemoOrder[] {
  return value.map((order) => ({ ...order, method: "PromptPay QR" }));
}
