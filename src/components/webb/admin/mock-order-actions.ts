import type { Dispatch, SetStateAction } from "react";
import type { DemoOrder, DemoStudent } from "./admin-types";

type OrderSetter = Dispatch<SetStateAction<DemoOrder[]>>;
type StudentSetter = Dispatch<SetStateAction<DemoStudent[]>>;
type Audit = (action: string, target: string) => void;

export function setMockOrderStatus(order: DemoOrder, status: DemoOrder["status"], setOrders: OrderSetter, logAction: Audit): void {
  setOrders((current) => current.map((row) => row.ref === order.ref ? { ...row, status } : row));
  logAction(status === "หมดอายุ" ? "จำลองหมดเวลาชำระเงิน" : status === "ยกเลิก" ? "ยกเลิกคำสั่งซื้อ" : "จำลองการชำระไม่สำเร็จ", order.ref);
}

export function refundMockOrder(order: DemoOrder, operations: {
  updatePurchase: (order: DemoOrder, status: DemoOrder["status"]) => void;
  setOrders: OrderSetter;
  setStudents: StudentSetter;
  logAction: Audit;
}): void {
  operations.updatePurchase(order, "คืนเงินแล้ว");
  operations.setOrders((current) => current.map((row) => row.ref === order.ref ? { ...row, status: "คืนเงินแล้ว" as const } : row));
  operations.setStudents((current) => current.map((student) => student.name === order.student ? { ...student, entitlements: Math.max(0, student.entitlements - 1) } : student));
  operations.logAction("คืนเงินและถอนสิทธิ์สอบ", order.ref);
}
