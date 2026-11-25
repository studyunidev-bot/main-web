"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { safeRandomUUID } from "@/lib/safe-uuid";
import WebBSelect from "../WebBSelect";
import { createWebbOrderApi, fetchWebbCatalog, fetchWebbOrdersApi, isLiveWebbApi, payWebbOrderApi, WebbStudentRequestError } from "../webb-client-api";
import { PublicShell } from "../PublicShell";
import { matchingLiveProductIds, readWebbOrderByRef, selectLatestWebbOrder, selectPurchasableWebbOffers, selectRecoverableWebbOrder, type PurchasableWebbOffer } from "./live-checkout-contract";
import { retainWebbCheckoutAttempt, type WebbCheckoutAttempt } from "./live-checkout-idempotency";
import { ownsWebbExam, paymentOrderFromResponse, readActiveWebbPurchases, type LiveWebbPaymentOrder, type PaymentOutcome } from "./live-payment-order";
import { labelWebbOrderStatus } from "./live-purchases-contract";
import { formatWebbPaymentCountdown, useWebbPaymentCountdown } from "./useWebbPaymentCountdown";

export function LiveCheckout({ productId, set, orderRef }: { productId: string; set?: string; orderRef?: string }) {
  const [offers, setOffers] = useState<PurchasableWebbOffer[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [order, setOrder] = useState<LiveWebbPaymentOrder | null>(null);
  const [alreadyOwned, setAlreadyOwned] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const idempotencyAttemptRef = useRef<WebbCheckoutAttempt | null>(null);
  const inFlight = useRef(false);
  const selected = useMemo(() => offers.find((offer) => offer.offerId === selectedId) ?? offers[0], [offers, selectedId]);
  const remainingSeconds = useWebbPaymentCountdown(order?.status === "PENDING" ? order.deadline : null);

  useEffect(() => {
    let active = true;
    async function load() {
      if (orderRef) {
        const saved = readWebbOrderByRef(await fetchWebbOrdersApi({ orderRef }), orderRef);
        if (!saved) throw new Error("ไม่พบคำสั่งซื้อในบัญชีของคุณ");
        if (active) setOrder(saved);
        return;
      }
      const [catalog, orders] = await Promise.all([fetchWebbCatalog(), fetchWebbOrdersApi()]);
      const next = selectPurchasableWebbOffers(catalog, productId, set);
      const productIds = matchingLiveProductIds(catalog, productId);
      const setIds = set ? [set, ...next.map((offer) => offer.examSetId)] : undefined;
      const activePurchases = readActiveWebbPurchases(orders);
      const availableOffers = next.filter((offer) => !ownsWebbExam(activePurchases, offer));
      if (active) {
        setOffers(availableOffers); setSelectedId(availableOffers[0]?.offerId || "");
        setOrder(selectRecoverableWebbOrder(orders, productIds, setIds) ?? selectLatestWebbOrder(orders, productIds, setIds));
        setAlreadyOwned(next.length > 0 && availableOffers.length === 0);
      }
    }
    void load().catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "โหลด Live Catalog/Orders ไม่สำเร็จ");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [productId, set, orderRef]);

  useEffect(() => {
    if (!order || order.status !== "PENDING") return;
    let active = true;
    const refresh = async () => {
      try {
        const latest = readWebbOrderByRef(await fetchWebbOrdersApi({ orderRef: order.orderRef }), order.orderRef);
        if (active && latest) setOrder((current) => current?.status === "PENDING" ? latest : current);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "ตรวจสอบสถานะ Order ไม่สำเร็จ");
      }
    };
    const timer = window.setInterval(() => void refresh(), 10_000);
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [order?.orderRef, order?.status]);

  async function refreshPurchaseScope(cause: unknown) {
    if (!(cause instanceof WebbStudentRequestError) || cause.code !== "ORDER_PART_SCOPE_CHANGED") return;
    idempotencyAttemptRef.current = null;
    setOrder(null);
    if (orderRef) return;
    try {
      setOffers(selectPurchasableWebbOffers(await fetchWebbCatalog(), productId, set));
    } catch {
      setOffers([]);
    }
  }

  async function createOrder() {
    if (!selected || !isLiveWebbApi() || inFlight.current) return;
    inFlight.current = true;
    setBusy(true); setError("");
    try {
      const attempt = retainWebbCheckoutAttempt(idempotencyAttemptRef.current, selected, () => safeRandomUUID());
      idempotencyAttemptRef.current = attempt;
      const createdOrder = paymentOrderFromResponse(await createWebbOrderApi({ items: [{ offerId: selected.offerId, examSetId: selected.examSetId, quote: selected.quote }] }, attempt.idempotencyKey));
      setOrder(createdOrder);
      idempotencyAttemptRef.current = null;
    } catch (cause) {
      await refreshPurchaseScope(cause);
      setError(cause instanceof Error ? cause.message : "สร้างคำสั่งซื้อไม่สำเร็จ");
    } finally { inFlight.current = false; setBusy(false); }
  }

  async function simulatePayment(outcome: PaymentOutcome) {
    if (!order?.simulatorEnabled || inFlight.current) return;
    inFlight.current = true;
    setBusy(true); setError("");
    try {
      const result = await payWebbOrderApi(order.orderRef, outcome);
      setOrder(paymentOrderFromResponse(result));
    } catch (cause) {
      await refreshPurchaseScope(cause);
      setError(cause instanceof Error ? cause.message : "บันทึกสถานะการชำระเงินไม่สำเร็จ");
    } finally { inFlight.current = false; setBusy(false); }
  }

  return <PublicShell><main className="wb-container">
    <section className="wb-dashboard-card" aria-labelledby="webb-live-checkout-title">
      <h1 id="webb-live-checkout-title">ชำระเงินค่าข้อสอบ</h1>
      {loading && <p role="status">กำลังโหลด Catalog…</p>}
      {error && <p role="alert">{error} {orderRef && !order && <Link href="/webb/products">กลับไปเลือกข้อสอบ</Link>}</p>}
      {!loading && !error && !orderRef && !alreadyOwned && offers.length === 0 && <p role="status">ยังไม่มีชุดข้อสอบที่พร้อมขายสำหรับรายการนี้</p>}
      {alreadyOwned && (
        <div className="wb-checkout-warning my-4 p-4 rounded-xl border border-amber-300 bg-amber-50 text-amber-900">
          <p className="font-semibold">คุณมีสิทธิ์สอบในรายการนี้แล้ว ไม่สามารถซื้อซ้ำได้</p>
          <p className="text-sm mt-1">
            สามารถเข้าทำข้อสอบได้ทันทีที่ห้องสอบ หรือตรวจสอบรายการในสิทธิ์สอบของฉัน
          </p>
          <div className="mt-3 flex gap-3">
            <Link href="/webb/student?view=exam#exam-list" className="inline-block px-4 py-2 bg-amber-600 text-white rounded-lg text-sm font-semibold hover:bg-amber-700">
              ไปที่ห้องสอบ →
            </Link>
            <Link href="/webb/student?view=purchases" className="inline-block px-4 py-2 bg-white border border-amber-400 text-amber-900 rounded-lg text-sm font-semibold hover:bg-amber-100">
              ดูสิทธิ์สอบของฉัน
            </Link>
          </div>
        </div>
      )}
      {!alreadyOwned && (!order || (order.status === "PAID" && !orderRef)) && offers.length > 0 && <>
        <label htmlFor="webb-live-offer">เลือกชุดข้อสอบ</label>
        <div className="my-2">
          <WebBSelect
            inputId="webb-live-offer"
            value={selected?.offerId || ""}
            onChange={(val) => setSelectedId(val)}
            options={offers.map((offer) => ({
              value: offer.offerId,
              label: `${offer.offerName} · ชุด ${offer.setName} · ${offer.payPrice.toLocaleString("th-TH")} บาท`,
            }))}
            placeholder="เลือกชุดข้อสอบ"
          />
        </div>
        {Boolean(selected?.partTitles?.length) && <ul className="my-2 list-disc pl-5">
          {selected?.partTitles?.map((title, index) => <li key={index}>{title}</li>)}
        </ul>}
        <p className="text-xs text-slate-500 my-2">
          การสั่งซื้อถือว่าท่านยอมรับ{" "}
          <Link href="/webb/policies/terms" target="_blank" className="underline hover:text-slate-800">ข้อกำหนด</Link>,{" "}
          <Link href="/webb/policies/privacy" target="_blank" className="underline hover:text-slate-800">ความเป็นส่วนตัว</Link> และ{" "}
          <Link href="/webb/policies/refund" target="_blank" className="underline hover:text-slate-800">นโยบายการยกเลิกและคืนเงิน</Link>
        </p>
        <button type="button" disabled={busy || !selected} onClick={() => void createOrder()}>สร้างคำสั่งซื้อ</button>
      </>}
      {order && <div aria-live="polite">
        <p>คำสั่งซื้อ {order.orderRef} · {order.chargedAmount.toLocaleString("th-TH")} บาท · สถานะ {labelWebbOrderStatus(order.status)}</p>
        {order.status === "PENDING" && <>
          {!order.simulatorEnabled ? <p>บัญชีนี้ยังไม่มีช่องทางชำระเงิน</p> : <><p>ตัวจำลองการชำระเงินสำหรับทดสอบ ไม่ใช่การชำระเงินจริง</p>
          {remainingSeconds !== null && <p role="timer" aria-live="off">{remainingSeconds > 0 ? `เหลือเวลา ${formatWebbPaymentCountdown(remainingSeconds)}` : "หมดเวลาชำระเงิน"}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy || remainingSeconds === 0} onClick={() => void simulatePayment("success")}>จำลองชำระสำเร็จ</button>
            <button type="button" disabled={busy || remainingSeconds === 0} onClick={() => void simulatePayment("failed")}>จำลองชำระไม่สำเร็จ</button>
            <button type="button" disabled={busy || remainingSeconds === 0} onClick={() => void simulatePayment("cancelled")}>จำลองยกเลิก</button>
            <button type="button" disabled={busy} onClick={() => void simulatePayment("timeout")}>{remainingSeconds === 0 ? "บันทึกสถานะหมดเวลา" : "จำลองหมดอายุ"}</button>
          </div>
          </>}
        </>}
        {order.status === "PAID" && <p role="status">{order.paymentMethod?.includes("Demo") ? "ทดสอบชำระสำเร็จแล้ว" : "ชำระสำเร็จแล้ว"} · <Link href="/webb/my-purchases">ดูสิทธิ์สอบ</Link></p>}
        {["FAILED", "CANCELLED", "EXPIRED"].includes(order.status) && (orderRef ? <Link href="/webb/products">กลับไปเลือกข้อสอบ</Link> : <button type="button" disabled={busy || !selected} onClick={() => {
          setOrder(null); setError(""); idempotencyAttemptRef.current = null; void createOrder();
        }}>ลองชำระอีกครั้ง</button>)}
      </div>}
    </section>
  </main></PublicShell>;
}
