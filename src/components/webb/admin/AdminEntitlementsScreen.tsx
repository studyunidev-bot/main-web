"use client";

import { useContext } from "react";
import { toast } from "react-toastify";
import AdminSelect from "@/components/ui/AdminSelect";
import { LuTrash2 } from "react-icons/lu";
import { formatThaiDateTimeValue } from "../data";
import { productsOverlap, type DemoPurchase } from "../demo-store";
import WebBAdminTable, { adminTableCellClass as td, adminTableHeadClass as th } from "../WebBAdminTable";
import { Badge, Button, Panel } from "../WebBAdminPrimitives";
import { Section } from "./AdminSection";
import type { DemoStudent } from "./admin-types";
import { WebBAdminRoleContext } from "../WebBAdminAccess";

export default function AdminEntitlementsScreen({
  isExamManagement, selectedExamProduct, selectedExamSet, demoPurchases,
  entitlementStatusFilter, setEntitlementStatusFilter, students,
  onAddEntitlement, onRevoke, liveMode = false, liveLoading = false, liveError = "",
}: {
  isExamManagement: boolean;
  selectedExamProduct?: { id: string };
  selectedExamSet?: { name: string } | null;
  demoPurchases: DemoPurchase[];
  entitlementStatusFilter: string;
  setEntitlementStatusFilter: (value: string) => void;
  students: DemoStudent[];
  onAddEntitlement: () => void;
  onRevoke: (student: DemoStudent, productId: string, examSet: string) => void | Promise<void>;
  liveMode?: boolean;
  liveLoading?: boolean;
  liveError?: string;
}) {
  const role = useContext(WebBAdminRoleContext);
  async function revokePaidPurchase(purchase: DemoPurchase) {
    if (!purchase.id || !window.confirm(`ถอนสิทธิ์สอบของ ${purchase.subjectTitle || purchase.productId} โดยคงบิลและประวัติเดิมไว้?`)) return;
    try {
      const response = await fetch("/api/webb/admin/entitlements/revoke", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purchaseId: purchase.id, note: "ผู้ดูแลถอนสิทธิ์สอบเพื่อให้นักเรียนซื้อรอบใหม่" }),
      });
      const result = await response.json();
      if (!response.ok || !result?.ok) throw new Error(result?.error || "ถอนสิทธิ์สอบไม่สำเร็จ");
      toast.success("ถอนสิทธิ์สอบแล้ว บิลและประวัติเดิมยังอยู่");
      window.location.reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "ถอนสิทธิ์สอบไม่สำเร็จ");
    }
  }
  return (
        <Section
          id="entitlements"
          title={
            isExamManagement
              ? "1 · สิทธิ์สอบจากรายการซื้อ"
              : "สิทธิ์สอบ"
          }
          detail={
            isExamManagement
              ? "ตรวจว่าผู้เรียนชำระเงินสำเร็จและมีสิทธิ์เข้าสอบหรือไม่ · รายการคืนเงินจะแสดงสถานะไว้ในตาราง"
              : liveMode ? "สิทธิ์จากรายการซื้อและสถานะการสอบในระบบ" : "ดูสิทธิ์ที่ซื้อและจำลองการเพิ่ม/ถอนสิทธิ์โดยผู้ดูแล"
          }
        >
          <Panel>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h3 className="font-bold">รายการสิทธิ์ของผู้เข้าสอบ</h3>
              </div>
              <Button
                disabled={!selectedExamProduct || liveMode}
                onClick={onAddEntitlement}
                title={liveMode ? "สิทธิ์จริงเกิดจากรายการซื้อที่ชำระสำเร็จ" : undefined}
              >
                {liveMode ? "สิทธิ์จากรายการซื้อ" : `＋ เพิ่มสิทธิ์ชุด ${selectedExamSet?.name || "A"}`}
              </Button>
            </div>
            {liveMode && <p className="mb-3 text-xs text-slate-500">ข้อมูลนี้อ่านจากรายการซื้อที่ชำระแล้ว/คืนเงินแล้ว · การถอนสิทธิ์แสดงแยกจากการคืนเงิน</p>}
            {liveError && <p role="alert" className="mb-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{liveError}</p>}
            {liveMode && liveLoading && <p role="status" className="mb-3 text-sm text-slate-500">กำลังโหลดสิทธิ์สอบ…</p>}
            <WebBAdminTable
              rows={demoPurchases.filter(
                (purchase) =>
                  selectedExamProduct &&
                  productsOverlap(selectedExamProduct.id, purchase.productId) &&
                  (entitlementStatusFilter === "ทั้งหมด" ||
                    (entitlementStatusFilter === "คืนเงินแล้ว"
                      ? purchase.paymentStatus === "refunded"
                      : entitlementStatusFilter === "ถอนสิทธิ์แล้ว"
                        ? purchase.revoked === true
                      : entitlementStatusFilter === "พร้อมสอบ"
                        ? purchase.paymentStatus !== "refunded" &&
                          !purchase.revoked &&
                          purchase.examStatus === "available"
                        : purchase.paymentStatus !== "refunded" &&
                          !purchase.revoked &&
                          purchase.examStatus === entitlementStatusFilter)),
              )}
              getSearchText={(purchase) =>
                [
                  purchase.ref,
                  purchase.productId,
                  purchase.examSet,
                  purchase.profileSnapshot.firstName,
                  purchase.profileSnapshot.lastName,
                  purchase.profileSnapshot.username,
                  purchase.profileSnapshot.email,
                  purchase.payment,
                ].join(" ")
              }
              searchPlaceholder="ค้นหาผู้เรียน เลขสิทธิ์ หรือรายการซื้อ"
              ariaLabel="ตารางสิทธิ์สอบ"
              emptyMessage="ยังไม่มีรายการสิทธิ์สำหรับชุดข้อสอบนี้"
              resetKey={entitlementStatusFilter}
              toolbar={
                <div className="min-w-44">
                  <AdminSelect
                    value={entitlementStatusFilter}
                    onChange={setEntitlementStatusFilter}
                    ariaLabel="กรองสถานะสิทธิ์สอบ"
                    options={[
                      "ทั้งหมด",
                      "พร้อมสอบ",
                      "in-progress",
                      "submitted",
                      "interrupted",
                      "คืนเงินแล้ว",
                      ...(liveMode ? ["ถอนสิทธิ์แล้ว"] : []),
                    ].map((value) => ({
                      value,
                      label:
                        value === "in-progress"
                          ? "กำลังสอบ"
                          : value === "submitted"
                            ? "ส่งข้อสอบแล้ว"
                            : value === "interrupted"
                              ? "รอตรวจสอบ"
                              : value,
                    }))}
                  />
                </div>
              }
            >
              {(pagePurchases) => (
                <table className="w-full min-w-[1000px] text-left">
                  <thead>
                    <tr>
                      {[
                        "รายการ / ซื้อเมื่อ",
                        "ผู้เรียน",
                        "ชุดข้อสอบ",
                        "ช่องทาง",
                        "สถานะสิทธิ์",
                        "จำนวนรอบ",
                        "การทำงาน",
                      ].map((heading) => (
                        <th className={th} key={heading}>
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {pagePurchases.map((purchase) => {
                      const student = students.find(
                        (row) =>
                          (
                            row.username || row.email.split("@")[0]
                          ).toLowerCase() ===
                          purchase.profileSnapshot.username.toLowerCase(),
                      );
                      const studentName =
                        purchase.profileSnapshot.firstName +
                        " " +
                        purchase.profileSnapshot.lastName;
                      const examState = purchase.revoked ? "ถอนสิทธิ์แล้ว" :
                        purchase.paymentStatus === "refunded"
                          ? "คืนเงินแล้ว"
                          : purchase.examStatus === "available"
                            ? "พร้อมสอบ"
                            : purchase.examStatus === "in-progress"
                              ? "กำลังสอบ"
                              : purchase.examStatus === "submitted"
                                ? "ส่งข้อสอบแล้ว"
                                : "รอตรวจสอบ";
                      return (
                        <tr key={purchase.ref}>
                          <td className={td}>
                            <b className="block max-w-[180px] truncate font-mono text-xs" title={purchase.ref}>{purchase.ref}</b>
                            <small className="mt-1 block text-xs text-slate-400">
                              {formatThaiDateTimeValue(
                                purchase.purchasedAtIso || purchase.purchasedAt,
                              )}
                            </small>
                          </td>
                          <td className={td}>
                            <b>
                              {studentName.trim() ||
                                student?.name ||
                                "ผู้เรียน"}
                            </b>
                            <small className="mt-1 block text-xs text-slate-400">
                              {purchase.profileSnapshot.username} ·{" "}
                              {purchase.profileSnapshot.email}
                            </small>
                          </td>
                          <td className={td}>
                            {purchase.subjectTitle || purchase.productId} · ชุด {purchase.examSet || "A"}
                          </td>
                          <td className={td}>{purchase.payment}</td>
                          <td className={td}>
                            <Badge
                              tone={
                                examState === "พร้อมสอบ"
                                  ? "green"
                                  : examState === "คืนเงินแล้ว" || examState === "ถอนสิทธิ์แล้ว"
                                    ? "red"
                                    : examState === "ส่งข้อสอบแล้ว"
                                      ? "blue"
                                      : "amber"
                              }
                            >
                              {examState}
                            </Badge>
                          </td>
                          <td className={td}>{purchase.attempts}</td>
                          <td className={td}>
                            {purchase.revoked ? <span className="text-xs text-slate-500">ถอนสิทธิ์แล้ว</span> : liveMode && role === "Super Admin" && purchase.payment !== "Manual Grant" && purchase.paymentStatus !== "refunded" && purchase.examStatus === "submitted" && purchase.id ? (
                              <Button variant="danger" ariaLabel={`ถอนสิทธิ์สอบ ${purchase.subjectTitle || purchase.productId}`} title={`ถอนสิทธิ์สอบ ${purchase.subjectTitle || purchase.productId}`} onClick={() => void revokePaidPurchase(purchase)}>
                                <LuTrash2 aria-hidden="true" className="size-4" />
                                <span>ถอนสิทธิ์สอบ</span>
                              </Button>
                            ) : purchase.payment === "Manual Grant" &&
                            student &&
                            purchase.paymentStatus !== "refunded" ? (
                              <Button
                                variant="danger"
                                ariaLabel={`ถอนสิทธิ์ ${purchase.productId}`}
                                title={`ถอนสิทธิ์ ${purchase.productId}`}
                                onClick={() => onRevoke(student, purchase.productId, purchase.examSet || "A")}
                              >
                                <LuTrash2
                                  aria-hidden="true"
                                  className="size-4"
                                />
                              </Button>
                            ) : (
                              <span className="text-xs text-slate-500">
                                {purchase.payment === "Manual Grant"
                                  ? "ถอนแล้ว"
                                  : "จากรายการซื้อ"}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </WebBAdminTable>
          </Panel>
        </Section>

  );
}
