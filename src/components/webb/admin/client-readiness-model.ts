import { WEBB_PRODUCTS } from "../data";
import { getExamPlan } from "../exam-documents";
import type { DemoProduct } from "./admin-domain-types";

export function getClientReadiness(product: DemoProduct, salesOpen: boolean) {
  if (product.trial && product.offerStatus) {
    return product.offerStatus === "ACTIVE"
      ? { tone: "green" as const, label: "เปิดใช้งานชุดทดลอง" }
      : { tone: "gray" as const, label: "ปิดใช้งานชุดทดลอง" };
  }
  if (product.saleReadiness) {
    if (product.saleReadiness.purchasable) return { tone: "green" as const, label: "เปิดรับสมัครสอบ" };
    return { tone: "amber" as const, label: product.saleReadiness.reasons[0] || "ยังสั่งซื้อไม่ได้" };
  }
  if (product.saleBlockedByPart) {
    return { tone: "gray" as const, label: "พักขายใน Client · ปิดทุกพาร์ทในแพ็กเกจ" };
  }
  if (!WEBB_PRODUCTS.some((item) => item.id === product.id)) {
    return {
      tone: "amber" as const,
      label: "ยังไม่อยู่ในรายการซื้อของ Client",
    };
  }
  if (product.trial && product.id !== "tgat1") {
    return { tone: "amber" as const, label: "ยังไม่รองรับใน Client" };
  }
  if (!getExamPlan(product.id, "A").hasSuppliedExam) {
    return { tone: "amber" as const, label: "ยังไม่มีข้อสอบใน Client" };
  }
  if (
    product.trial &&
    product.id === "tgat1" &&
    (!salesOpen ||
      product.status === "ปิดขาย" ||
      product.contentStatus !== "เผยแพร่")
  ) {
    return {
      tone: "blue" as const,
      label: "ทดลอง TGAT1 ได้ · การซื้อชุดนี้ยังไม่พร้อม",
    };
  }
  if (!salesOpen || product.status === "ปิดขาย") {
    return { tone: "gray" as const, label: "ปิดขายใน Client" };
  }
  if (product.contentStatus !== "เผยแพร่") {
    return { tone: "amber" as const, label: "Client ยังซื้อ/สอบไม่ได้" };
  }
  return {
    tone: "green" as const,
    label:
      product.trial && product.id === "tgat1"
        ? "ซื้อได้ · ทดลองฟรีใช้โจทย์คงที่"
        : "พร้อมซื้อและสอบใน Client",
  };
}
