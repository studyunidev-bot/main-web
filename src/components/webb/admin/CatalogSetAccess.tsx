"use client";

import Link from "next/link";
import { useContext, useRef, useState } from "react";
import { LuBan, LuRotateCcw } from "react-icons/lu";
import { toast } from "react-toastify";
import AdminSelect from "@/components/ui/AdminSelect";
import { hasWebbPermission } from "@/server/webb/permission-rules";
import { WebBAdminPermissionsContext, WebBAdminRoleKeyContext } from "../WebBAdminAccess";
import { Button } from "../WebBAdminPrimitives";
import WebBAdminTable from "../WebBAdminTable";
import { confirmWebBAction, inputWebBValue } from "../confirm";
import { formatThaiDateTimeValue } from "../data";
import {
  createAdminRetryCaseApi,
  decideAdminRetryRequestApi,
  revokeAdminEntitlementApi,
  type AdminEntitlement,
} from "./webb-admin-api";

const statusLabels = {
  available: "ยังไม่เริ่มสอบ",
  "in-progress": "กำลังสอบ",
  interrupted: "ผิดปกติ / สอบสะดุด",
  submitted: "ส่งข้อสอบแล้ว",
  cancelled: "ยกเลิก Attempt",
  refunded: "คืนเงินแล้ว · ไม่มีสิทธิ์",
  revoked: "ถูกเพิกถอน · ไม่มีสิทธิ์",
  "bill-cancelled": "ยกเลิกบิลแล้ว",
} as const;

function participantStatus(purchase: AdminEntitlement): keyof typeof statusLabels {
  if (purchase.billCancelled) return "bill-cancelled";
  if (purchase.revoked) return "revoked";
  if (purchase.paymentStatus === "refunded") return "refunded";
  if (purchase.latestAttempt?.status === "cancelled" && purchase.examStatus !== "available") return "cancelled";
  return purchase.examStatus;
}

const statusOptions = [
  { value: "all", label: "ทุกสถานะ" },
  { value: "pending", label: "มีคำร้องรอตรวจ" },
  ...Object.entries(statusLabels).map(([value, label]) => ({ value, label })),
];
const cell = "px-2 py-3 align-top sm:px-4 [overflow-wrap:anywhere]";
const actionClass = "min-h-8 max-w-full gap-1.5 rounded-lg px-2 py-1 text-xs text-left whitespace-normal";
type PendingRetry = NonNullable<AdminEntitlement["pendingRetries"]>[number];

export default function CatalogSetAccess({
  purchases, familyName, setName, onChanged,
}: {
  purchases: AdminEntitlement[];
  familyName: string;
  setName: string;
  onChanged: () => Promise<void>;
}) {
  const isSuperAdmin = useContext(WebBAdminRoleKeyContext) === "super-admin";
  const permissions = useContext(WebBAdminPermissionsContext);
  const canDecide = isSuperAdmin || hasWebbPermission(permissions, "approvals.write");
  const [status, setStatus] = useState("all");
  const [busy, setBusy] = useState(false);
  const processing = useRef(false);
  const packageLabel = (purchase: AdminEntitlement) =>
    `${purchase.subjectTitle || familyName} · ชุด ${purchase.examSet || setName}`;

  async function manage(action: () => Promise<string | undefined>) {
    if (processing.current) return;
    processing.current = true;
    setBusy(true);
    try {
      const message = await action();
      if (!message) return;
      await onChanged();
      toast.success(message);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "ดำเนินการไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      processing.current = false;
      setBusy(false);
    }
  }

  function retryRound(purchase: AdminEntitlement, pendingRetry?: PendingRetry) {
    const { id, studentId, latestAttempt } = purchase;
    if (!id || !studentId || !latestAttempt) return;
    void manage(async () => {
      const resetMessage = `รอบ ${latestAttempt.attemptRef} จะถูกยกเลิก คำตอบเดิมจะถูกล้าง และนักเรียนจะได้เริ่มรอบใหม่ด้วยเวลาเต็ม`;
      if (pendingRetry) {
        const confirmed = await confirmWebBAction({
          title: "ยืนยันให้สอบใหม่",
          text: `คำร้อง ${pendingRetry.requestRef}\nเหตุผล ${pendingRetry.reason}\n\n${resetMessage}`,
          confirmText: "ให้สอบใหม่",
          danger: false,
        });
        if (!confirmed) return;
        await decideAdminRetryRequestApi(pendingRetry.requestRef, "APPROVE");
        return "อนุมัติคำร้องและเปิดสิทธิ์สอบใหม่แล้ว";
      }

      const reason = await inputWebBValue({
        title: "ให้สอบใหม่",
        text: resetMessage,
        placeholder: "ระบุเหตุผลที่ให้สอบใหม่", minLength: 3, maxLength: 1000,
      });
      if (!reason) return;
      await createAdminRetryCaseApi({
        studentId, purchaseId: id, attemptRef: latestAttempt.attemptRef, reason,
        decision: "reset",
      });
      return "เปิดสิทธิ์สอบใหม่แล้ว";
    });
  }

  function revoke(purchase: AdminEntitlement) {
    const { id, ref } = purchase;
    if (!id) return;
    void manage(async () => {
      const note = await inputWebBValue({
        title: "ถอนสิทธิ์สอบ",
        text: `ถอนเฉพาะสิทธิ์สอบรายการนี้และเก็บบิล ${ref} กับประวัติเดิมไว้`,
        placeholder: "ระบุเหตุผลที่ถอนสิทธิ์", minLength: 3, maxLength: 1000,
      });
      if (!note) return;
      await revokeAdminEntitlementApi(id, note);
      return "ถอนสิทธิ์สอบแล้ว";
    });
  }

  return (
    <WebBAdminTable
      rows={purchases.filter((purchase) => status === "all" ||
        (status === "pending" ? Boolean(purchase.pendingRetries?.length) : participantStatus(purchase) === status))}
      getSearchText={({ profileSnapshot, ref, subjectTitle, latestAttempt, payment }) =>
        [profileSnapshot.firstName, profileSnapshot.lastName, profileSnapshot.username, profileSnapshot.email, ref, subjectTitle, latestAttempt?.attemptRef, payment].join(" ")}
      searchPlaceholder="ค้นหาผู้เข้าสอบหรือเลขบิล"
      ariaLabel="รายการสิทธิ์ของผู้เข้าสอบ"
      emptyMessage="ไม่พบรายการสิทธิ์ของชุดนี้"
      resetKey={status}
      exportCsvColumns={[
        { header: "เลขบิล", getValue: (purchase) => purchase.ref },
        { header: "ซื้อเมื่อ", getValue: (purchase) => purchase.purchasedAt },
        { header: "ผู้เข้าสอบ", getValue: ({ profileSnapshot }) => `${profileSnapshot.firstName} ${profileSnapshot.lastName}` },
        { header: "ชุดข้อสอบ", getValue: packageLabel },
        { header: "ช่องทาง", getValue: (purchase) => purchase.payment },
        { header: "สถานะ", getValue: (purchase) => statusLabels[participantStatus(purchase)] },
        { header: "จำนวนรอบ", getValue: (purchase) => purchase.attempts },
      ]}
      toolbar={(
        <>
          <AdminSelect ariaLabel="กรองสถานะสิทธิ์และการสอบ" value={status} onChange={setStatus} options={statusOptions} />
          <Link href="/webb/admin/approvals" className="text-sm font-semibold text-indigo-700 hover:underline">คำร้องทุกชุดสอบ</Link>
        </>
      )}
    >
      {(pageRows) => (
        <table aria-label="รายการสิทธิ์ของผู้เข้าสอบ" className="w-full table-fixed text-left text-xs sm:text-sm">
          <thead className="bg-slate-50 text-xs text-slate-600">
            <tr>
              <th scope="col" className={`${cell} w-[33%] sm:w-[28%]`}>ผู้ซื้อ</th>
              <th scope="col" className={`${cell} hidden w-[20%] sm:table-cell`}>แพ็กเกจ / ชุด</th>
              <th scope="col" className={`${cell} w-[33%] sm:w-[26%]`}>สิทธิ์สอบ / สถานะล่าสุด</th>
              <th scope="col" className={cell}>จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pageRows.map((purchase) => {
              const { latestAttempt, pendingRetries = [] } = purchase;
              const currentStatus = participantStatus(purchase);
              const paid = purchase.paymentStatus === "paid" && !purchase.billCancelled;
              const pack = packageLabel(purchase);
              const pendingRetry = latestAttempt && pendingRetries.find(({ attemptRef }) => attemptRef === latestAttempt.attemptRef);
              const showRetry = paid && canDecide &&
                (pendingRetry ? pendingRetry.canApprove : isSuperAdmin ? purchase.canResetRound : purchase.canApproveRetry);
              return (
                <tr key={purchase.id || purchase.ref}>
                  <td className={cell}>
                    <span className="font-semibold">{purchase.profileSnapshot.firstName || "ผู้เรียน"} {purchase.profileSnapshot.lastName}</span>
                    <span className="block text-slate-600">{purchase.profileSnapshot.username}</span>
                    <span className="mt-1 block text-xs text-slate-600">{purchase.ref}</span>
                    <span className="block text-xs text-slate-600">{formatThaiDateTimeValue(purchase.purchasedAtIso || purchase.purchasedAt)}</span>
                    <span className="mt-1 block text-xs text-slate-600 sm:hidden">{pack}</span>
                  </td>
                  <td className={`${cell} hidden sm:table-cell`}>
                    {pack}
                    <span className="block text-xs text-slate-600">{purchase.payment}</span>
                  </td>
                  <td className={cell}>
                    <span className="font-semibold">{statusLabels[currentStatus]}</span>
                    <span className="block text-xs text-slate-600">ใช้ไป {purchase.attempts} รอบ</span>
                    {latestAttempt && (
                      <div className="mt-1 space-y-1 text-xs text-slate-600">
                        <p>รอบ {latestAttempt.attemptRef}</p>
                        <p>เริ่ม {formatThaiDateTimeValue(latestAttempt.startedAt)}</p>
                        {currentStatus === "in-progress" && latestAttempt.deadlineAt &&
                          <p>หมดเวลา {formatThaiDateTimeValue(latestAttempt.deadlineAt)}</p>}
                        {currentStatus === "submitted" && latestAttempt.completionReason === "TIMEOUT" &&
                          <p>ระบบส่งข้อสอบเมื่อหมดเวลา</p>}
                      </div>
                    )}
                  </td>
                  <td className={cell}>
                    <div className="flex flex-wrap items-start gap-1.5">
                      {showRetry && (
                        <Button variant="outline" className={actionClass} disabled={busy} onClick={() => retryRound(purchase, pendingRetry)}>
                          <LuRotateCcw aria-hidden="true" className="shrink-0" />ให้สอบใหม่
                        </Button>
                      )}
                      {isSuperAdmin && paid && currentStatus === "submitted" && (
                        <Button variant="outline" className={actionClass} disabled={busy} onClick={() => revoke(purchase)}>
                          <LuBan aria-hidden="true" className="shrink-0" />ถอนสิทธิ์สอบ
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </WebBAdminTable>
  );
}
