"use client";

import { useInputsChanged } from "@/hooks/use-inputs-changed";
import { withMockBusinessLock } from "../mock-business-lock";
import { clearExamState } from "./mock-exam-state";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LuRotateCcw, LuX } from "react-icons/lu";
import { confirmWebBAction } from "../confirm";
import { examAnswersStorageKey, examResultStorageKey, setPurchaseExamStatusUnlocked } from "../demo-store";
import { getExamPlan } from "../exam-documents";
import { useEnrolledExamState, type EnrolledExam } from "./enrollment-model";
import { fetchWebbTrialCatalogApi, isLiveWebbApi, sortWebbTrialOfferings, type WebbTrialOffering } from "../webb-client-api";
import { buildTrialRulesHref } from "./TrialOfferingList";
import { studentEnrollmentGroupKey, studentRouteHref } from "./student-view-model";

export default function ExamRoom({ onOpenResult, enrollmentGroup }: { onOpenResult: (resultId: string) => void; enrollmentGroup?: string }) {
  const [rulesOpen, setRulesOpen] = useState(true);
  const { items, loading: examsLoading, error: examsError, reload: reloadExams } = useEnrolledExamState();
  const examItems = enrollmentGroup ? items.filter((item) => studentEnrollmentGroupKey(item) === enrollmentGroup) : items;
  const [trialOfferings, setTrialOfferings] = useState<WebbTrialOffering[]>([]);
  const [trialCatalogLoading, setTrialCatalogLoading] = useState<boolean>(Boolean(isLiveWebbApi()));
  const [trialCatalogError, setTrialCatalogError] = useState("");
  const [trialCatalogReload, setTrialCatalogReload] = useState(0);

  if (useInputsChanged(trialCatalogReload) && (isLiveWebbApi())) {
    setTrialCatalogLoading(true);
    setTrialCatalogError("");
  }
  useEffect(() => {
    if (!isLiveWebbApi()) return;
    let active = true;

    void fetchWebbTrialCatalogApi().then((items) => {
      if (!active) return;
      setTrialOfferings(sortWebbTrialOfferings(items));
      setTrialCatalogLoading(false);
    }).catch((error) => {
      if (!active) return;
      setTrialOfferings([]);
      setTrialCatalogError(error instanceof Error ? error.message : "โหลดรายการทดลองสอบไม่สำเร็จ");
      setTrialCatalogLoading(false);
    });
    return () => { active = false; };
  }, [trialCatalogReload]);

  useEffect(() => {
    if (!isLiveWebbApi()) return;
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") setTrialCatalogReload((value) => value + 1);
    };
    window.addEventListener("focus", refreshWhenVisible);
    return () => {
      window.removeEventListener("focus", refreshWhenVisible);
    };
  }, []);

  async function resetExam(item: EnrolledExam) {
    if (isLiveWebbApi()) return;
    const confirmed = await confirmWebBAction({
      title: "เริ่มสอบชุดนี้ใหม่หรือไม่",
      text: `${item.title} ชุด ${item.set} · คำตอบเดิมจะถูกลบ`,
      confirmText: "เริ่มสอบใหม่",
    });
    if (!confirmed) return;
    try {
      await withMockBusinessLock(() => {
        if (!setPurchaseExamStatusUnlocked(item.productId, "available", false, item.purchaseRef, item.purchaseId)) throw new Error("ไม่สามารถบันทึกสิทธิ์สอบได้");
        clearExamState(
          examResultStorageKey(item.productId, "purchased", undefined, item.set, item.purchaseId),
        );
        clearExamState(
          examAnswersStorageKey(item.productId, "purchased", undefined, item.set, item.purchaseId),
        );
        clearExamState(
          item.purchaseId ? `webb-demo-started:purchase:${encodeURIComponent(item.purchaseId)}` : `webb-demo-started:${item.productId}:purchased:${item.set}`,
        );
        if (!item.purchaseId) {
          clearExamState(examResultStorageKey(item.productId, "purchased"));
          clearExamState(examAnswersStorageKey(item.productId, "purchased"));
          clearExamState(`webb-demo-started:${item.productId}:purchased`);
        }
      });
    } catch {
      window.alert("ไม่สามารถบันทึกสิทธิ์สอบได้ กรุณาลองอีกครั้ง");
    }
  }

  return (
    <div className="wb-dashboard-view">
      {rulesOpen && (
        <section className="wb-dashboard-card wb-exam-rules">
          <button
            type="button"
            className="wb-exam-rules-close"
            aria-label="ปิดกล่องเงื่อนไขสำคัญ"
            onClick={() => setRulesOpen(false)}
          >
            <LuX aria-hidden="true" />
          </button>
          <div className="wb-exam-rules-content">
            <h2>⚠️ เงื่อนไขสำคัญก่อนเข้าสอบ</h2>
            <ol>
              <li>
                <span className="wb-exam-rule-num">1</span>
                <span>เวลาจะเริ่มนับถอยหลังทันทีที่กด “เริ่มทำข้อสอบ”</span>
              </li>
              <li>
                <span className="wb-exam-rule-num">2</span>
                <span>
                  ระบบบันทึกคำตอบอัตโนมัติ (Auto-save) ทุกครั้งที่เลือกคำตอบ
                </span>
              </li>
              <li>
                <span className="wb-exam-rule-num">3</span>
                <span>
                  หากการเชื่อมต่อขัดข้อง สามารถกลับมาทำต่อได้ก่อนหมดเวลา เวลาสอบจะนับต่อเนื่อง
                </span>
              </li>
              <li>
                <span className="wb-exam-rule-num">4</span>
                <span>
                  ระบบจะแจ้งเตือนตามเวลาที่กำหนดสำหรับข้อสอบ
                  และส่งคำตอบอัตโนมัติเมื่อหมดเวลา
                </span>
              </li>
            </ol>
          </div>
          <div className="wb-exam-trial">
            <h3>ยังไม่พร้อม? ลองก่อนได้!</h3>
            <p>ทดลองหน้าจอทำข้อสอบและระบบจับเวลา ฟรี</p>
            {trialCatalogLoading ? <p role="status">กำลังโหลดชุดทดลองสอบ…</p> : trialCatalogError ? (
              <p role="alert">{trialCatalogError} <button type="button" onClick={() => setTrialCatalogReload((value) => value + 1)}>ลองอีกครั้ง</button></p>
            ) : trialOfferings.length ? (
              <Link href={buildTrialRulesHref(trialOfferings[0], "exam")}>ทดลองสอบ</Link>
            ) : <p>ขณะนี้ยังไม่มีชุดทดลองสอบที่พร้อมเริ่มจากระบบ</p>}
          </div>
        </section>
      )}
      <section id="exam-list" className="wb-dashboard-card wb-exam-table">
        <h2>📋 รายการสอบของคุณ</h2>
        <div className="wb-exam-table-head">
          <span>วิชาที่สอบ</span>
          <span className="wb-col-center">ชุดข้อสอบ</span>
          <span className="wb-col-center">เวลาสอบ</span>
          <span className="wb-col-center">จำนวนข้อ</span>
          <span>สถานะ</span>
        </div>
        {examsLoading ? (
          <p className="wb-empty-state text-center pt-5" role="status">กำลังโหลดรายการสอบ…</p>
        ) : examsError ? (
          <p className="wb-empty-state text-center pt-5" role="alert">
            {examsError} <button type="button" onClick={reloadExams}>ลองอีกครั้ง</button>
          </p>
        ) : examItems.length ? (
          examItems.map((item) => (
            <article key={item.purchaseId || `${item.subjectId}-${item.set}`}>
              <div className="wb-exam-subject-col">
                <b>{item.title}</b>
                <small>{item.detail}</small>
              </div>
              <span className="wb-mobile-table-label wb-exam-set-col wb-col-center">
                <strong className="wb-mobile-label-tag">ชุดข้อสอบ</strong>
                <b>{item.set}</b>
              </span>
              <span className="wb-mobile-table-label wb-exam-time-col wb-col-center">
                <strong className="wb-mobile-label-tag">เวลาสอบ</strong>
                <b>{item.duration}</b>
              </span>
              <span className="wb-mobile-table-label wb-exam-count-col wb-col-center">
                <strong className="wb-mobile-label-tag">จำนวนข้อ</strong>
                <b>{item.questions}</b>
              </span>
              <div className="wb-exam-status-col">
                <em>
                  {item.status === "submitted"
                    ? "สอบเสร็จแล้ว"
                    : item.status === "in-progress"
                      ? "กำลังสอบ"
                      : item.status === "interrupted"
                        ? "รอผู้ดูแลตรวจสอบ"
                        : "ยังไม่ได้สอบ"}
                </em>
                <div className="wb-exam-actions">
                  {item.status === "submitted" ? (
                    item.resultId ? (
                      <Link
                        className="wb-exam-result-link"
                        href={studentRouteHref("results", undefined, item.resultId)}
                        onNavigate={(event) => {
                          if (!item.resultId) return;
                          event.preventDefault();
                          onOpenResult(item.resultId);
                        }}
                      >
                        ดูผลสอบ
                      </Link>
                    ) : (
                      <span className="wb-exam-unavailable-label">ยังไม่เผยแพร่ผลสอบ</span>
                    )
                  ) : item.status === "interrupted" ? (
                    <span className="wb-exam-unavailable-label">รอผู้ดูแลอนุมัติเปิดสอบใหม่</span>
                  ) : (isLiveWebbApi() ? Boolean(item.purchaseId) : getExamPlan(item.productId, item.set).hasSuppliedExam) ? (
                    <Link
                      href={`/webb/rules?product=${encodeURIComponent(item.productId)}&title=${encodeURIComponent(item.title)}&set=${encodeURIComponent(item.set)}&ref=${encodeURIComponent(item.purchaseRef || "")}&purchaseId=${encodeURIComponent(item.purchaseId || "")}&type=purchased&back=exam`}
                    >
                      {item.status === "in-progress"
                        ? "ทำข้อสอบต่อ"
                        : "เริ่มสอบ"}
                    </Link>
                  ) : (
                    <span className="wb-exam-unavailable-label">
                      ไฟล์ข้อสอบยังไม่พร้อม
                    </span>
                  )}
                  {!isLiveWebbApi() && getExamPlan(item.productId, item.set).hasSuppliedExam && (
                    <button
                      type="button"
                      className="wb-exam-reset-btn"
                      onClick={() => resetExam(item)}
                    >
                      <LuRotateCcw aria-hidden="true" /> รีเซ็ตสอบใหม่
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))
        ) : (
          <p className="wb-empty-state text-center pt-5">
            ยังไม่มีชุดข้อสอบที่สมัคร เมื่อเลือกซื้อแล้วรายการสอบจะแสดงที่นี่
          </p>
        )}
      </section>
    </div>
  );
}
