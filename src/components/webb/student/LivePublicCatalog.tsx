"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { safeRandomUUID } from "@/lib/safe-uuid";
import {
  createWebbOrderApi,
  fetchWebbCatalog,
  fetchWebbOrdersApi,
  isLiveWebbApi,
  payWebbOrderApi,
  WebbStudentRequestError,
} from "../webb-client-api";
import WebBPaymentSuccess from "../WebBPaymentSuccess";
import WebBPaymentQrModal from "../WebBPaymentQrModal";
import { SUBJECT_CATALOG_FAMILY_CODES } from "../catalog-family-list";
import { fetchPublicHomeCatalog, type PublicHomeFamily, type PublicHomeSubject } from "../home-catalog-client";
import { ownsWebbExam, paymentOrderFromResponse, readActiveWebbPurchases, readWebbPaymentOrder, type LiveWebbPaymentOrder, type PaymentOutcome } from "./live-payment-order";
import { labelWebbOrderStatus } from "./live-purchases-contract";
import { useWebbPaymentCountdown } from "./useWebbPaymentCountdown";
import {
  parseLivePublicCatalog,
  retainLiveCatalogOrderAttempt,
  type LiveCatalogOrderAttempt,
  type LivePublicCatalogEntry,
} from "./live-public-catalog";

const money = (value: number) => `${value.toLocaleString("th-TH")} บาท`;
const selectionKey = (entry: Pick<LivePublicCatalogEntry, "offerId" | "examSetId">) => `${entry.offerId}\0${entry.examSetId}`;
const normalizedFamilyCode = (code: string | null) => code?.toUpperCase().replaceAll("-", "") ?? "";

type DisplaySubject = Pick<PublicHomeSubject, "id" | "code" | "name" | "durationMinutes" | "questionCount"> & { children?: PublicHomeSubject[] };
type PurchaseSubjectSection = { id: string; title?: string; subjects: DisplaySubject[] };

const compareSubjectCodes = (left: DisplaySubject, right: DisplaySubject) =>
  left.code.localeCompare(right.code, "en", { numeric: true });

function purchaseSubjectSections(family: PublicHomeFamily): PurchaseSubjectSection[] {
  const code = normalizedFamilyCode(family.code);
  if (code === "ALEVEL") return [{ id: family.id, subjects: [...family.subjects].sort(compareSubjectCodes) }];

  const ungrouped: DisplaySubject[] = [];
  const groups = new Map<string, { group: NonNullable<PublicHomeSubject["group"]>; subjects: PublicHomeSubject[] }>();
  for (const subject of family.subjects) {
    if (!subject.group) {
      ungrouped.push(subject);
      continue;
    }
    const entry = groups.get(subject.group.id);
    if (entry) entry.subjects.push(subject);
    else groups.set(subject.group.id, { group: subject.group, subjects: [subject] });
  }

  if (code === "TPAT") {
    for (const { group, subjects } of groups.values()) {
      const parent = subjects.find((subject) => group.rootSubjectId
        ? subject.id === group.rootSubjectId : subject.code.toUpperCase() === group.code.toUpperCase());
      ungrouped.push({
        id: parent?.id ?? group.id,
        code: parent?.code ?? group.code,
        name: parent?.name ?? group.name,
        durationMinutes: parent?.durationMinutes,
        questionCount: parent?.questionCount,
        children: subjects.filter((subject) => subject.id !== parent?.id),
      });
    }
    return [{ id: family.id, subjects: ungrouped.sort(compareSubjectCodes) }];
  }
  return [
    ...Array.from(groups.values())
      .sort((left, right) => left.group.position - right.group.position || left.group.name.localeCompare(right.group.name, "th"))
      .map(({ group, subjects }) => ({ id: group.id, title: group.name, subjects })),
    ...(ungrouped.length ? [{ id: family.id, subjects: ungrouped }] : []),
  ];
}

function PurchaseSubjectGroup({
  family,
  expanded,
  onToggle,
  offersBySet,
  selected,
  isOwned,
  onSelect,
  pickCheck,
}: {
  family: PublicHomeFamily;
  expanded: boolean;
  onToggle: () => void;
  offersBySet: ReadonlyMap<string, LivePublicCatalogEntry>;
  selected: readonly string[];
  isOwned: (entry: LivePublicCatalogEntry) => boolean;
  onSelect: (entry: LivePublicCatalogEntry) => void;
  pickCheck: (on: boolean, disabled?: boolean) => ReactNode;
}) {
  const sections = purchaseSubjectSections(family);
  const count = sections.reduce((total, section) => total + section.subjects.length, 0);
  const display = family.purchaseDisplay;
  const familyOffers = family.sets.flatMap(({ id }) => offersBySet.get(id) ?? []);
  const selectedOffers = familyOffers.filter((entry) => entry.purchasable && selected.includes(selectionKey(entry)) && !isOwned(entry));
  const available = familyOffers.some((entry) => entry.purchasable);

  function renderSets(subjectId: string, subjectName: string) {
    const sets = family.sets.filter((set) => set.subjectId === subjectId);
    if (!sets.length) return null;
    return (
      <div className="wb-pick-subject-sets">
        <p className="wb-pick-hint">
          เลือกชุดข้อสอบ <span>(เลือกได้มากกว่า 1 ชุดข้อสอบ)</span>
        </p>
        <div className="wb-pick-pills" role="group" aria-label={`ชุดข้อสอบ ${subjectName}`}>
          {sets.map((set) => {
            const entry = offersBySet.get(set.id);
            const owned = !!entry && isOwned(entry);
            const disabled = !entry?.purchasable || owned;
            const active = !disabled && selected.includes(selectionKey(entry));
            return (
              <button
                key={set.id}
                type="button"
                className={`wb-pick-pill${active ? " is-on" : ""}${disabled ? " is-unavailable" : ""}`}
                disabled={disabled}
                aria-pressed={active}
                onClick={entry ? () => onSelect(entry) : undefined}
              >
                ชุด {set.name}{owned && <small> (มีสิทธิ์สอบแล้ว)</small>}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <section className={`wb-pick-card wb-pick-subject-catalog${available ? "" : " wb-pick-unavailable-card"}${selectedOffers.length ? " is-on" : ""}`}>
      <button
        type="button"
        className="wb-pick-group-toggle"
        aria-expanded={expanded}
        onClick={onToggle}
      >
        {pickCheck(selectedOffers.length > 0, !available)}
        <span>
          <strong>{[family.name, family.homeSubtitle].filter(Boolean).join(" ")}</strong>
          <small>{count} วิชา</small>
        </span>
        <b aria-hidden="true">{expanded ? "⌃" : "⌄"}</b>
      </button>
      {expanded && (
        <div className="wb-pick-subject-details wb-pick-purchase-subjects">
          {sections.map((section) => (
            <div key={section.id} role={section.title ? "group" : undefined} aria-label={section.title}>
              {section.title && <h3 className="wb-pick-subject-group-title">{section.title}</h3>}
              {section.subjects.map(({ id: subjectId, name, durationMinutes, questionCount, children }) => {
                const displayCount = questionCount ?? display?.questionCount;
                const subjectIds = new Set([subjectId, ...(children ?? []).map(({ id }) => id)]);
                const subjectSets = family.sets.filter((set) => set.subjectId && subjectIds.has(set.subjectId));
                const subjectAvailable = subjectSets.some((set) => offersBySet.get(set.id)?.purchasable);
                const subjectSelected = selectedOffers.some((entry) => subjectSets.some((set) => set.id === entry.examSetId));
                return (
                  <article key={subjectId} className="wb-pick-sub">
                    {pickCheck(subjectSelected, !subjectAvailable)}
                    <strong>{name}</strong>
                    <span>⏱ {durationMinutes != null ? `${durationMinutes} นาที` : "—"} · 📝 {displayCount != null ? `${displayCount} ข้อ` : "—"}</span>
                    {renderSets(subjectId, name)}
                    {!!children?.length && (
                      <details className="wb-pick-subject-children">
                        <summary aria-label={`ดูวิชาย่อยของ ${name}`}>ดูวิชาย่อย</summary>
                        <ul>{children.map((child) => {
                          const childCount = child.questionCount ?? display?.questionCount;
                          return <li key={child.id}>
                            <span>{child.name}{child.durationMinutes != null ? ` · ${child.durationMinutes} นาที` : ""}{childCount != null ? ` · ${childCount} ข้อ` : ""}</span>
                            {renderSets(child.id, child.name)}
                          </li>;
                        })}</ul>
                      </details>
                    )}
                  </article>
                );
              })}
            </div>
          ))}
          {!!selectedOffers.length && (
            <div className="wb-pick-detail" aria-label="รายละเอียดชุดข้อสอบที่เลือก">
              <strong>รายละเอียดข้อสอบ</strong>
              {selectedOffers.map((entry) => (
                <div className="wb-pick-detail-entry" key={selectionKey(entry)}>
                  <span>{entry.offerName}</span>
                  <span>{money(entry.payPrice)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export function LivePublicCatalog({
  isExistingUser = true,
  onBackToSignupStep,
  onProgressChange,
}: {
  isExistingUser?: boolean;
  onBackToSignupStep?: () => void;
  onProgressChange?: (percent: number) => void;
}) {
  const [entries, setEntries] = useState<LivePublicCatalogEntry[]>([]);
  const [tgatDisplay, setTgatDisplay] = useState<{ durationMinutes: number; questionCount: number } | null>(null);
  const [tgatDisplayError, setTgatDisplayError] = useState(false);
  const [tgatFamily, setTgatFamily] = useState<PublicHomeFamily | null>(null);
  const [otherFamilies, setOtherFamilies] = useState<PublicHomeFamily[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [tgatGroupSelected, setTgatGroupSelected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [subStep, setSubStep] = useState<3 | 5 | 6>(3);
  const [order, setOrder] = useState<LiveWebbPaymentOrder | null>(null);
  const [pendingOrders, setPendingOrders] = useState<LiveWebbPaymentOrder[]>([]);
  const [activePurchases, setActivePurchases] = useState<ReturnType<typeof readActiveWebbPurchases>>([]);
  const [signedIn, setSignedIn] = useState(false);
  const [simulatorEnabled, setSimulatorEnabled] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectionError, setSelectionError] = useState(false);
  const [showPaymentQR, setShowPaymentQR] = useState(false);
  const paymentSecondsRemaining = useWebbPaymentCountdown(showPaymentQR ? order?.deadline ?? null : null);
  const [expandedDetails, setExpandedDetails] = useState<string[]>([]);
  const [expandedReviews, setExpandedReviews] = useState<string[]>([]);
  const orderAttemptRef = useRef<LiveCatalogOrderAttempt | null>(null);
  const inFlight = useRef(false);

  useEffect(() => {
    let active = true;
    void fetchPublicHomeCatalog(undefined, { includeTutors: "names" }).then((result) => {
      if (!active) return;
      if (!result.ok) { setError("โหลดข้อมูลประเภทข้อสอบไม่สำเร็จ"); return; }
      const tgat = result.data.find((family) => family.code.toUpperCase() === "TGAT");
      setTgatFamily(tgat ?? null);
      const order = SUBJECT_CATALOG_FAMILY_CODES;
      setOtherFamilies(result.data.filter((family) => order.includes(normalizedFamilyCode(family.code)))
        .sort((a, b) => order.indexOf(normalizedFamilyCode(a.code)) - order.indexOf(normalizedFamilyCode(b.code))));
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.all([fetchWebbCatalog(), fetchWebbOrdersApi({ allowGuest: true })]).then(([payload, orderPayload]) => {
      const catalog = parseLivePublicCatalog(payload);
      const purchases = orderPayload ? readActiveWebbPurchases(orderPayload) : [];
      const pending = orderPayload ? orderPayload.data.filter((row: { status: string }) => row.status === "PENDING")
        .map((row: unknown) => readWebbPaymentOrder(row, orderPayload)) : [];
      if (!active) return;
      setEntries(catalog);
      setActivePurchases(purchases);
      setPendingOrders(pending);
      setSignedIn(Boolean(orderPayload));
      setSimulatorEnabled(orderPayload?.simulatorEnabled === true);
      const requestedSetId = new URLSearchParams(window.location.search).get("setId");
      const requestedSet = requestedSetId && catalog.find((entry) => entry.examSetId === requestedSetId && entry.isPrimary !== false &&
        entry.familyCode?.toUpperCase() === "TGAT" && entry.purchasable && !ownsWebbExam(purchases, { ...entry, setName: entry.examSetName }));
      if (requestedSet) {
        setTgatGroupSelected(true);
        setSelected([selectionKey(requestedSet)]);
      }
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "โหลด Catalog จาก WebB ไม่สำเร็จ");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    void fetch("/api/webb/catalog/tgat-display", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error("TGAT settings unavailable");
        if (active) setTgatDisplay(result.data);
      })
      .catch(() => { if (active) setTgatDisplayError(true); });
    return () => { active = false; };
  }, []);

  const selectedEntries = entries.filter((entry) => entry.purchasable && selected.includes(selectionKey(entry)) && !isOwned(entry));
  const tgatName = tgatFamily ? [tgatFamily.name, tgatFamily.homeSubtitle].filter(Boolean).join(" ") : "";
  const selectedAmount = selectedEntries.reduce((sum, entry) => sum + entry.payPrice, 0);

  const tgatSets = useMemo(() => {
    const raw = entries.filter((entry) => entry.visibility === "AVAILABLE" && entry.isPrimary !== false && entry.familyCode?.toUpperCase() === "TGAT");
    const bySet = new Map<string, LivePublicCatalogEntry>();
    for (const entry of raw) {
      const existing = bySet.get(entry.examSetId);
      if (!existing || (!existing.purchasable && entry.purchasable)) {
        bySet.set(entry.examSetId, entry);
      }
    }
    return Array.from(bySet.values()).sort((a, b) => a.examSetPosition - b.examSetPosition || a.examSetName.localeCompare(b.examSetName) || a.examSetId.localeCompare(b.examSetId));
  }, [entries]);

  const subjectOffersBySet = useMemo(() => {
    const candidates = new Map(entries.filter((entry) => entry.isPrimary === true).map((entry) => [entry.examSetId, entry]));
    return new Map(otherFamilies.flatMap((family) => family.sets.flatMap((set) => {
      const entry = candidates.get(set.id);
      return set.subjectId && entry && normalizedFamilyCode(entry.familyCode) === normalizedFamilyCode(family.code)
        ? [[set.id, entry] as const] : [];
    })));
  }, [entries, otherFamilies]);

  const selectedTgatEntries = tgatSets.filter((entry) => selected.includes(selectionKey(entry)));
  const selectedTgatAmount = selectedTgatEntries.reduce((sum, entry) => sum + entry.payPrice, 0);
  function isOwned(entry: LivePublicCatalogEntry) {
    return ownsWebbExam(activePurchases, { ...entry, setName: entry.examSetName });
  }
  const tgatAvailable = tgatSets.some((entry) => entry.purchasable && !isOwned(entry));
  const subjectAvailable = Array.from(subjectOffersBySet.values()).some((entry) => entry.purchasable && !isOwned(entry));
  const tgatMetricText = tgatDisplay
    ? `⏱ ${tgatDisplay.durationMinutes} นาที · 📝 ${tgatDisplay.questionCount} ข้อ`
    : tgatDisplayError ? "โหลดเวลาและจำนวนข้อไม่สำเร็จ"
      : tgatAvailable ? "ยังไม่ได้ตั้งค่าเวลาและจำนวนข้อกลาง" : "";

  function pickCheck(on: boolean, disabled = false) {
    return (
      <span className={`wb-pick-check${on ? " is-on" : ""}${disabled ? " is-disabled" : ""}`} aria-hidden="true">
        {on && (
          <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3.5 8.5l3 3 6-7" />
          </svg>
        )}
      </span>
    );
  }

  function toggleSet(entry: LivePublicCatalogEntry) {
    if (!entry.purchasable || isOwned(entry) || (entry.familyCode?.toUpperCase() === "TGAT" && !tgatGroupSelected)) return;
    setNotice("");
    setSelectionError(false);
    const key = selectionKey(entry);
    setSelected((current) => current.includes(key)
      ? current.filter((value) => value !== key)
      : current.length >= 10 ? current : [...current, key]);
    setError("");
  }

  function toggleTgatGroup() {
    if (!tgatAvailable) return;
    if (tgatGroupSelected) {
      const tgatKeys = new Set(tgatSets.map(selectionKey));
      setSelected((current) => current.filter((key) => !tgatKeys.has(key)));
      setTgatGroupSelected(false);
      return;
    }
    setTgatGroupSelected(true);
  }

  function toggleDetails(id: string) {
    setExpandedDetails((prev) => prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]);
  }

  function toggleReview(id: string) {
    setExpandedReviews((prev) => prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]);
  }

  async function refreshPurchaseScope(cause: unknown) {
    if (!(cause instanceof WebbStudentRequestError) || cause.code !== "ORDER_PART_SCOPE_CHANGED") return;
    orderAttemptRef.current = null;
    setShowPaymentQR(false);
    if (order) setPendingOrders((current) => current.filter((entry) => entry.orderRef !== order.orderRef));
    setOrder(null);
    try {
      const catalog = parseLivePublicCatalog(await fetchWebbCatalog());
      setEntries(catalog);
      setExpandedReviews(selectedEntries.map(selectionKey));
      setSelected((current) => current.filter((key) => catalog.some((entry) => entry.purchasable && selectionKey(entry) === key)));
    } catch {
      setSelected([]);
    }
  }

  async function createOrder() {
    if (!selectedEntries.length || !signedIn || !isLiveWebbApi() || inFlight.current) return;
    const pending = pendingOrders.find((entry) => entry.itemCount === selectedEntries.length && entry.items.every((item) =>
      selectedEntries.some((selection) => {
        if (selection.offerId !== item.offerId || selection.examSetId !== item.examSetId) return false;
        const savedParts = Array.isArray(item.requiredPartIds) ? item.requiredPartIds : [];
        return savedParts.length
          ? savedParts.length === selection.parts.length && selection.parts.every(({ id }) => savedParts.includes(id))
          : !selection.hasClosedParts;
      })));
    setError("");
    setNotice("");
    if (pending) {
      setOrder(pending);
      if (pending.simulatorEnabled && pending.deadline !== null) setShowPaymentQR(true);
      else setNotice(`สร้างคำสั่งซื้อ ${pending.orderRef} แล้ว · ยังไม่มีช่องทางชำระเงินสำหรับบัญชีนี้`);
      return;
    }
    inFlight.current = true;
    setBusy(true);
    try {
      const items = selectedEntries.map(({ offerId, examSetId, quote }) => ({ offerId, examSetId, quote }));
      const attempt = retainLiveCatalogOrderAttempt(orderAttemptRef.current, items, () => safeRandomUUID());
      orderAttemptRef.current = attempt;
      const payload = await createWebbOrderApi({ items }, attempt.idempotencyKey);
      const createdOrder = paymentOrderFromResponse(payload);
      setOrder(createdOrder);
      setPendingOrders((current) => createdOrder.status === "PENDING" ? [createdOrder, ...current] : current);
      if (createdOrder.status === "PAID") setSubStep(6);
      else if (createdOrder.status === "PENDING" && createdOrder.simulatorEnabled && createdOrder.deadline !== null) setShowPaymentQR(true);
      else setNotice(`คำสั่งซื้อ ${createdOrder.orderRef} · ${labelWebbOrderStatus(createdOrder.status)}`);
      orderAttemptRef.current = null;
    } catch (cause) {
      await refreshPurchaseScope(cause);
      setError(cause instanceof Error ? cause.message : "สร้างคำสั่งซื้อไม่สำเร็จ");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function handlePaymentTestOutcome(outcome: "สำเร็จ" | "ไม่สำเร็จ" | "ยกเลิก" | "หมดอายุ") {
    if (!order?.simulatorEnabled || inFlight.current) return;
    const outcomeMap: Record<typeof outcome, PaymentOutcome> = {
      "สำเร็จ": "success",
      "ไม่สำเร็จ": "failed",
      "ยกเลิก": "cancelled",
      "หมดอายุ": "timeout",
    };
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const updated = paymentOrderFromResponse(await payWebbOrderApi(order.orderRef, outcomeMap[outcome]));
      setOrder(updated);
      setPendingOrders((current) => current.filter((entry) => entry.orderRef !== updated.orderRef));
      setShowPaymentQR(false);
      if (updated.status === "PAID") {
        setSubStep(6);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        setNotice(`ผลการชำระเงินจำลอง ${labelWebbOrderStatus(updated.status)} · ${updated.orderRef}`);
      }
    } catch (cause) {
      await refreshPurchaseScope(cause);
      setError(cause instanceof Error ? cause.message : "บันทึกผลการชำระเงินไม่สำเร็จ");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function downloadQr() {
    const svg = document.getElementById("webb-demo-order-qr");
    if (!svg) return;
    const url = URL.createObjectURL(new Blob([svg.outerHTML], { type: "image/svg+xml;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${order?.orderRef || "order"}-qr.svg`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  if (subStep === 6 && order && order.status === "PAID") {
    return (
      <div className="wb-subject-purchase-success-wrap">
        <WebBPaymentSuccess
          orderRef={order.orderRef}
          paidDate={order.paidAt}
          paymentMethod={order.paymentMethod}
          subjectsSummary={`${order.itemCount} ชุด`}
          totalAmount={order.chargedAmount}
          homeHref="/webb"
          examHref="/webb/student?view=exam"
        />
      </div>
    );
  }

  return (
    <div className="wb-pick-wrap wb-live-purchase-selection">
      {/* STEP 3: Select Subjects and Sets */}
      {subStep === 3 && (
        <div className="wb-pick">
          <div className="wb-pick-icon">
            <svg width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden="true">
              <circle cx="9" cy="9" r="4" fill="#ffce00" stroke="#111" strokeWidth="1.3" />
              <path d="M7.4 9l1.2 1.2 2-2.4" stroke="#111" strokeWidth="1.2" strokeLinecap="round" />
              <circle cx="9" cy="20" r="3.6" stroke="#111" strokeWidth="1.3" />
              <circle cx="9" cy="31" r="3.6" stroke="#111" strokeWidth="1.3" />
              <line x1="17" y1="9" x2="35" y2="9" stroke="#bbb" strokeWidth="1.3" />
              <line x1="17" y1="20" x2="35" y2="20" stroke="#bbb" strokeWidth="1.3" />
              <line x1="17" y1="31" x2="35" y2="31" stroke="#bbb" strokeWidth="1.3" />
            </svg>
          </div>
          <h1 className="wb-pick-title">{isExistingUser ? "เลือกซื้อข้อสอบเพิ่ม" : "เลือกวิชาที่ต้องการสอบ"}</h1>
          <p className="wb-pick-lead">
            {loading ? "กำลังโหลดชุดข้อสอบ…" : `เลือกได้มากกว่า 1 วิชา · เลือกแล้ว ${selectedEntries.length} ชุด`}
          </p>

          {error && <p className="wb-pick-notice" role="alert">{error}</p>}

          <div className="wb-pick-list" role="group" aria-label="ชุดข้อสอบ" aria-describedby={selectionError ? "webb-subject-selection-error" : undefined}>
            {/* TGAT Card */}
            <section className={`wb-pick-card${tgatGroupSelected || selectedEntries.some((e) => tgatSets.includes(e)) ? " is-on" : ""}${selectionError ? " wb-pick-selection-invalid" : ""}`}>
              <div
                className={`wb-pick-head${!tgatAvailable ? " is-unavailable" : ""}`}
                role={tgatAvailable ? "checkbox" : undefined}
                aria-checked={tgatGroupSelected}
                aria-disabled={!tgatAvailable}
                tabIndex={tgatAvailable ? 0 : -1}
                onClick={toggleTgatGroup}
                onKeyDown={(event) => {
                  if (event.key === " " || event.key === "Enter") {
                    event.preventDefault();
                    toggleTgatGroup();
                  }
                }}
              >
                {pickCheck(tgatGroupSelected)}
                <div className="wb-pick-head-text">
                  <strong>{tgatName || "—"}</strong>
                  {tgatMetricText && <span>{tgatMetricText}</span>}
                </div>
                <b className="wb-pick-price">
                  {selectedTgatEntries.length ? money(selectedTgatAmount) : tgatAvailable ? "เลือกชุด" : ""}
                </b>
              </div>

              {tgatSets.length > 0 && (
                <>
                  <hr className="wb-pick-divider" />
                  <p className="wb-pick-hint">
                    เลือกชุดข้อสอบ <span>(เลือกได้มากกว่า 1 ชุดข้อสอบ)</span>
                  </p>
                  <div className="wb-pick-pills">
                    {tgatSets.map((entry) => {
                      const key = selectionKey(entry);
                      const owned = isOwned(entry);
                      const unavailable = !entry.purchasable || owned;
                      const isSelected = !unavailable && selected.includes(key);
                      return (
                        <button
                          type="button"
                          key={key}
                          disabled={!tgatGroupSelected || unavailable}
                          aria-pressed={isSelected}
                          title={owned ? "คุณมีสิทธิ์สอบชุดนี้แล้ว" : !unavailable && !tgatGroupSelected ? "เลือกหัวข้อ TGAT ก่อนเลือกชุดข้อสอบ" : undefined}
                          className={`wb-pick-pill${isSelected ? " is-on" : ""}${unavailable ? " is-unavailable" : ""}`}
                          onClick={() => toggleSet(entry)}
                        >
                          ชุด {entry.examSetName}
                          {owned && <small> (มีสิทธิ์สอบแล้ว)</small>}
                        </button>
                      );
                    })}
                  </div>
                  {selectedTgatEntries.length > 0 && (
                    <div className="wb-pick-detail" aria-label="รายละเอียดชุดข้อสอบที่เลือก">
                      <strong>รายละเอียดข้อสอบ</strong>
                      {selectedTgatEntries.map((entry) => {
                        const setLabel = `ชุด ${entry.examSetName}`;
                        return (
                          <article className="wb-pick-detail-entry" key={selectionKey(entry)}>
                            <span>{entry.offerName.includes(setLabel) ? entry.offerName : `${entry.offerName} · ${setLabel}`}</span>
                            <span>{money(entry.payPrice)}</span>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </section>

            {otherFamilies.map((family) => (
              <PurchaseSubjectGroup
                key={family.id}
                family={family}
                expanded={expandedDetails.includes(family.id)}
                onToggle={() => toggleDetails(family.id)}
                offersBySet={subjectOffersBySet}
                selected={selected}
                isOwned={isOwned}
                onSelect={toggleSet}
                pickCheck={pickCheck}
              />
            ))}
          </div>

          {selectionError && (
            <p className="wb-pick-notice wb-form-error" id="webb-subject-selection-error" role="alert">
              กรุณาเลือกวิชาและชุดข้อสอบอย่างน้อย 1 ชุด
            </p>
          )}
          {notice && <p className="wb-pick-notice" role="alert">{notice}</p>}

          <div className="wb-pick-actions">
            <button
              type="button"
              className="wb-pick-back"
              onClick={() => {
                if (onBackToSignupStep) onBackToSignupStep();
                else window.location.href = "/webb";
              }}
            >
              {isExistingUser ? "กลับสู่หน้าหลัก" : "ย้อนกลับ"}
            </button>
            <button
              type="button"
              className="wb-pick-next"
              disabled={loading || !(tgatAvailable || subjectAvailable)}
              onClick={() => {
                if (selectedEntries.length > 0) {
                  setSubStep(5);
                  onProgressChange?.(100);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                } else {
                  setSelectionError(true);
                }
              }}
            >
              ถัดไป <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      )}

      {/* STEP 5: Review */}
      {subStep === 5 && (
        <div className="wb-registration-step-extra wb-live-purchase-review">
          <div style={{ textAlign: "center", marginBottom: 20 }}>
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none" style={{ display: "inline-block" }}>
              <rect x="4" y="4" width="10" height="10" rx="2" fill="#ffce00" />
              <rect x="18" y="4" width="10" height="10" rx="2" fill="#ffce00" />
              <rect x="4" y="18" width="10" height="10" rx="2" stroke="#111" strokeWidth="1.5" />
              <rect x="18" y="18" width="10" height="10" rx="2" stroke="#ccc" strokeWidth="1.5" strokeDasharray="2 2" />
            </svg>
          </div>
          <h1 style={{ textAlign: "center", fontSize: "26px", fontWeight: 800, margin: "0 0 8px" }}>
            ตรวจสอบความถูกต้องและยอดชำระ
          </h1>
          <p className="wb-registration-lead" style={{ textAlign: "center", marginBottom: "28px" }}>
            {simulatorEnabled
              ? "ตรวจสอบรายการก่อนทดลองชำระเงิน ระบบจะบันทึกผล Demo โดยไม่มีการตัดเงินจริง"
              : "โปรดตรวจสอบรายการก่อนสร้างคำสั่งซื้อ"}
          </p>

          <div className="wb-order-review">
            <div className="wb-review-table">
              <div className="wb-review-heading">
                <span>รายการ</span>
                <span>ยอดชำระ</span>
              </div>
              {selectedEntries.map((entry) => {
                const key = selectionKey(entry);
                const expanded = expandedReviews.includes(key);
                const detailsId = `set-details-${encodeURIComponent(key)}`;
                const family = entry.familyCode?.toUpperCase() === "TGAT" ? tgatFamily
                  : otherFamilies.find((family) => normalizedFamilyCode(family.code) === normalizedFamilyCode(entry.familyCode));
                const setParts = family?.sets.find((set) => set.id === entry.examSetId)?.parts;
                return (
                  <div className="wb-review-line" key={key}>
                    <div className="wb-live-review-item">
                      <div>
                        <strong>{entry.offerName}</strong>
                        <div className="wb-live-review-meta">
                          {entry.durationMinutes && (entry.questionCount || SUBJECT_CATALOG_FAMILY_CODES.includes(normalizedFamilyCode(entry.familyCode)))
                            ? `⏱ ${entry.durationMinutes} นาที${entry.questionCount ? ` 📝 ${entry.questionCount} ข้อ` : ""}` : "—"}
                        </div>
                      </div>
                      <div className="wb-live-review-amount">
                        <b>{money(entry.payPrice)}</b>
                      </div>
                    </div>
                    <div className="wb-live-review-details">
                      <button
                        type="button"
                        className="wb-review-detail-toggle"
                        aria-expanded={expanded}
                        aria-controls={detailsId}
                        onClick={() => toggleReview(key)}
                      >
                        <span>รายละเอียดข้อสอบ</span>
                        <span aria-hidden="true">{expanded ? "⌃" : "⌄"}</span>
                      </button>
                      <div id={detailsId} className="wb-live-review-detail-body" hidden={!expanded}>
                        <strong>ชุดข้อสอบ {entry.examSetName}</strong>
                        {entry.description && <div className="wb-live-review-description">{entry.description}</div>}
                        {entry.parts.length > 0 && <ul>
                          {entry.parts.map((part) => {
                            const tutor = setParts?.find((item) => item.id === part.id)?.tutor?.tutor?.trim();
                            return <li key={part.id}>{part.title}{tutor ? ` · ${tutor}` : ""}</li>;
                          })}
                        </ul>}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div className="wb-review-total">
                <b>ยอดชำระทั้งหมด ({selectedEntries.length} ชุด)</b>
                <strong>{money(selectedAmount)}</strong>
              </div>
            </div>
          </div>

          <p className="wb-payment-note">{simulatorEnabled ? "การชำระเงินอยู่ในโหมดทดสอบ (Demo)" : signedIn ? "บัญชีนี้ยังไม่มีช่องทางชำระเงิน" : "กรุณาเข้าสู่ระบบก่อนสร้างคำสั่งซื้อ"}</p>

          {error && <p className="wb-pick-notice mt-4" role="alert">{error}</p>}
          {notice && <p className="wb-pick-notice mt-4" role="status">{notice}</p>}

          <div className="wb-registration-actions">
            <button
              type="button"
              className="wb-registration-back"
              onClick={() => {
                setSubStep(3);
                onProgressChange?.(75);
              }}
            >
              ย้อนกลับ
            </button>
            {signedIn ? <button
              type="button"
              className="wb-registration-next"
              disabled={busy || !selectedEntries.length}
              onClick={() => void createOrder()}
            >
              {busy ? "กำลังบันทึก…" : simulatorEnabled ? `ทดลองชำระเงิน ${money(selectedAmount)} →` : "สร้างคำสั่งซื้อ →"}
            </button> : <Link className="wb-registration-next" href="/webb/login">เข้าสู่ระบบเพื่อชำระเงิน</Link>}
          </div>
        </div>
      )}

      {/* QR Payment Modal */}
      {showPaymentQR && order && paymentSecondsRemaining !== null && (
        <WebBPaymentQrModal
          checkoutRef={order.orderRef}
          totalPrice={order.chargedAmount}
          remainingSeconds={paymentSecondsRemaining}
          busy={busy}
          error={error}
          onClose={() => setShowPaymentQR(false)}
          onDownload={downloadQr}
          onTestOutcome={handlePaymentTestOutcome}
        />
      )}
    </div>
  );
}
