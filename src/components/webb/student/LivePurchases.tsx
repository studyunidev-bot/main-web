"use client";

import { useCallback } from "react";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { safeRandomUUID } from "@/lib/safe-uuid";
import { isRetryTicketEligible } from "@/server/webb/retry-request-policy";
import { createWebbStudentRequestApi, fetchWebbEntitlementsApi, fetchWebbOrdersApi, fetchWebbStudentRequestsApi } from "../webb-client-api";
import { PublicShell } from "../PublicShell";
import { formatThaiDateTimeValue } from "../data";
import { labelWebbOrderStatus, labelWebbPurchaseStatus, mapLiveWebbOrders } from "./live-purchases-contract";

type Orders = ReturnType<typeof mapLiveWebbOrders>;
type RetryAttempt = { id: string; status: string; expiredAt: string | null; examVersionId: string | null; manifestHash: string | null; versionBindingStatus: string; completionReason?: string | null };
type Entitlement = {
  id: string; examVersionId: string | null; manifestHash: string | null; versionBindingStatus: string;
  examStatus: string; attemptsUsed: number; attemptsLimit: number;
  examVersion?: { status?: string } | null; attempts: RetryAttempt[];
};
type StudentRequest = { requestRef: string; type: string; status: string; purchaseId: string | null; attemptId: string | null; reason: string; createdAt: string };

function asEntitlements(value: unknown): Entitlement[] {
  if (!Array.isArray(value)) throw new Error("รูปแบบสิทธิ์สอบไม่ถูกต้อง");
  return value.filter((row): row is Entitlement => Boolean(row) && typeof row === "object" && !Array.isArray(row))
    .map((row) => row as Entitlement);
}

function asRequests(value: unknown[]): StudentRequest[] {
  return value.map((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("รูปแบบประวัติคำร้องไม่ถูกต้อง");
    const row = value as Record<string, unknown>;
    if (typeof row.requestRef !== "string" || typeof row.type !== "string" || typeof row.status !== "string" ||
      (row.purchaseId !== null && typeof row.purchaseId !== "string") ||
      (row.attemptId !== null && typeof row.attemptId !== "string") || typeof row.reason !== "string" || typeof row.createdAt !== "string") {
      throw new Error("รูปแบบประวัติคำร้องไม่ถูกต้อง");
    }
    return row as StudentRequest;
  });
}

function eligibleRetryAttempt(purchase: Entitlement, orderStatus: string): RetryAttempt | null {
  const attempt = purchase.attempts[0];
  if (!attempt) return null;
  return isRetryTicketEligible({
    orderStatus,
    purchaseBindingStatus: purchase.versionBindingStatus,
    attemptBindingStatus: attempt.versionBindingStatus,
    purchaseVersionId: purchase.examVersionId,
    attemptVersionId: attempt.examVersionId,
    attemptVersionStatus: purchase.examVersion?.status ?? "",
    purchaseManifestHash: purchase.manifestHash,
    attemptManifestHash: attempt.manifestHash,
    purchaseStatus: purchase.examStatus,
    attemptStatus: attempt.status,
    attemptsUsed: purchase.attemptsUsed,
    attemptsLimit: purchase.attemptsLimit,
    attemptExpiredAt: attempt.expiredAt ? new Date(attempt.expiredAt) : null,
    completionReason: attempt.completionReason,
  }) ? attempt : null;
}

function requestStatusLabel(status: string) {
  return ({ PENDING: "รอพิจารณา", APPROVED: "อนุมัติแล้ว", REJECTED: "ไม่อนุมัติ" } as Record<string, string>)[status] || "ไม่ทราบสถานะ";
}

export function LivePurchases() {
  const [orders, setOrders] = useState<Orders>([]);
  const [entitlements, setEntitlements] = useState<Entitlement[]>([]);
  const [requests, setRequests] = useState<StudentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [requestError, setRequestError] = useState("");
  const [busyAttemptId, setBusyAttemptId] = useState("");

  async function loadPurchases() {
    const [orderPayload, entitlementPayload, requestPayload] = await Promise.all([
      fetchWebbOrdersApi(), fetchWebbEntitlementsApi(), fetchWebbStudentRequestsApi(),
    ]);
    return { orderPayload, entitlementPayload, requestPayload };
  }

  const applyPurchases = useCallback(({ orderPayload, entitlementPayload, requestPayload }: Awaited<ReturnType<typeof loadPurchases>>) => {
    setOrders(mapLiveWebbOrders(orderPayload));
    setEntitlements(asEntitlements(entitlementPayload));
    setRequests(asRequests(requestPayload));
  }, []);

  useEffect(() => {
    let active = true;
    void loadPurchases().then((data) => { if (active) applyPurchases(data); }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "โหลดข้อมูลรายการซื้อไม่สำเร็จ");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [applyPurchases]);

  async function submitRetry(event: FormEvent<HTMLFormElement>, purchase: Entitlement, attempt: RetryAttempt) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const reason = String(formData.get("reason") || "").trim();
    if (reason.length < 3) { setRequestError("กรุณาระบุเหตุผลอย่างน้อย 3 ตัวอักษร"); return; }
    setBusyAttemptId(attempt.id); setRequestError("");
    try {
      await createWebbStudentRequestApi({ type: "RETRY", purchaseId: purchase.id, attemptId: attempt.id, reason }, safeRandomUUID());
      applyPurchases(await loadPurchases());
    } catch (cause) {
      setRequestError(cause instanceof Error ? cause.message : "ส่งคำร้องไม่สำเร็จ");
      try { applyPurchases(await loadPurchases()); } catch { /* keep the original mutation error visible */ }
    } finally { setBusyAttemptId(""); }
  }

  const entitlementsById = new Map(entitlements.map((purchase) => [purchase.id, purchase]));

  return <PublicShell><main className="webb-inner-page"><div className="webb-container">
    <section className="webb-card" aria-labelledby="webb-live-purchases-title">
      <h1 id="webb-live-purchases-title">รายการซื้อและสิทธิ์สอบ</h1>
      {loading && <p role="status">กำลังโหลดประวัติจากบัญชีของคุณ…</p>}
      {error && <p role="alert">{error}</p>}
      {!loading && !error && orders.length === 0 && <p role="status">ยังไม่มีรายการซื้อ</p>}
      {!loading && !error && orders.map((order) => <article className="border-b py-4" key={order.id}>
        <h2 className="break-words">{order.orderRef}</h2>
        <p>{labelWebbOrderStatus(order.status)} · {order.chargedAmount.toLocaleString("th-TH")} บาท</p>
        <p>วันที่สั่งซื้อ {formatThaiDateTimeValue(order.createdAt)}</p>
        {order.paidAt && <p>วันที่บันทึกการชำระ {formatThaiDateTimeValue(order.paidAt)}</p>}
        {order.paymentMethod && <p>ช่องทาง {order.paymentMethod}</p>}
        <ul>{order.items.map((item) => <li key={item.id}>
          {item.title}{item.setId && item.setId !== "BUNDLE" && !item.title.includes(`ชุด ${item.setId}`) ? ` · ชุด ${item.setId}` : ""}
        </li>)}</ul>
        {order.status === "PENDING" && order.simulatorEnabled && <Link className="webb-button webb-button-primary" href={`/webb/checkout?orderRef=${encodeURIComponent(order.orderRef)}`}>ดำเนินการชำระเงินจำลองต่อ</Link>}
        {order.purchases.length > 0 && <div><h3>สิทธิ์สอบ</h3><ul>{order.purchases.map((purchase) => {
          const entitlement = entitlementsById.get(purchase.id);
          const retryAttempt = entitlement ? eligibleRetryAttempt(entitlement, order.status) : null;
          const requestHistory = requests.filter((request) => request.purchaseId === purchase.id && request.type === "RETRY");
          const pendingForAttempt = retryAttempt && requestHistory.some((request) => request.attemptId === retryAttempt.id && request.status === "PENDING");
          return <li key={purchase.id || `${order.id}:${purchase.examStatus}`}>
            {purchase.revoked ? "สิทธิ์สอบถูกยกเลิก" : labelWebbPurchaseStatus(purchase.examStatus)}
            {retryAttempt && !pendingForAttempt && <details className="mt-2">
              <summary className="cursor-pointer">ยื่นคำร้องขอสอบใหม่</summary>
              <form className="mt-2 grid gap-2" onSubmit={(event) => void submitRetry(event, entitlement!, retryAttempt)}>
                <label htmlFor={`retry-reason-${retryAttempt.id}`}>เหตุผลที่ขอสอบใหม่</label>
                <textarea id={`retry-reason-${retryAttempt.id}`} name="reason" minLength={3} maxLength={1000} required className="w-full rounded border p-2" />
                {requestError && <p role="alert">{requestError}</p>}
                <button type="submit" disabled={busyAttemptId === retryAttempt.id} className="webb-button webb-button-primary">
                  {busyAttemptId === retryAttempt.id ? "กำลังส่ง…" : "ยื่นคำร้องขอสอบใหม่"}
                </button>
              </form>
            </details>}
            {requestHistory.filter((request) => request.attemptId === retryAttempt?.id || !retryAttempt).map((request) => <p key={request.requestRef} role="status">
              คำร้องขอสอบใหม่: {requestStatusLabel(request.status)} · {new Date(request.createdAt).toLocaleString("th-TH")}
            </p>)}
          </li>;
        })}</ul></div>}
      </article>)}
    </section>
  </div></main></PublicShell>;
}
